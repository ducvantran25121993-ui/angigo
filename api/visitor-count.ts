import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

let cachedConfig: FirebaseAppletConfig | null = null;
let cachedSalt: string | null = null;
const seenHashes = new Set<string>();
const MAX_SEEN_CACHE = 20000;
let cachedTotal: number | null = null;
let cachedTotalAt = 0;

function getFirebaseConfig(): FirebaseAppletConfig | null {
  if (cachedConfig) return cachedConfig;
  const candidates = [
    path.join(process.cwd(), 'firebase-applet-config.json'),
    path.resolve('firebase-applet-config.json'),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        const parsed = JSON.parse(fs.readFileSync(p, 'utf-8'));
        if (parsed?.projectId && parsed?.firestoreDatabaseId && parsed?.apiKey) {
          cachedConfig = parsed;
          return cachedConfig;
        }
      }
    } catch {}
  }
  return null;
}

function getVisitorSalt(cfg: FirebaseAppletConfig): string {
  if (cachedSalt) return cachedSalt;
  if (process.env.VISITOR_HASH_SALT && process.env.VISITOR_HASH_SALT.trim().length > 0) {
    cachedSalt = process.env.VISITOR_HASH_SALT.trim();
    return cachedSalt;
  }
  cachedSalt = crypto
    .createHash('sha256')
    .update(`${cfg.projectId}:angigio-visitor-salt-v1`)
    .digest('hex');
  return cachedSalt;
}

function rememberHash(hash: string): void {
  if (seenHashes.has(hash)) return;
  if (seenHashes.size >= MAX_SEEN_CACHE) {
    const first = seenHashes.values().next().value;
    if (first) seenHashes.delete(first);
  }
  seenHashes.add(hash);
}

function extractClientIp(req: any): string {
  const headers = req?.headers || {};
  const vercelIp = headers['x-vercel-forwarded-for'];
  const realIp = headers['x-real-ip'];
  const xff = headers['x-forwarded-for'];
  let raw = '';
  if (typeof vercelIp === 'string' && vercelIp.trim()) {
    raw = vercelIp.split(',')[0].trim();
  } else if (typeof realIp === 'string' && realIp.trim()) {
    raw = realIp.trim();
  } else if (typeof xff === 'string' && xff.trim()) {
    raw = xff.split(',')[0].trim();
  } else {
    raw = String(req?.socket?.remoteAddress || '').trim();
  }
  if (!raw) return 'unknown';
  let clean = raw.toLowerCase().replace(/^::ffff:/, '');
  if (clean === '::1' || clean === '0:0:0:0:0:0:0:1') {
    clean = '127.0.0.1';
  }
  if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(clean)) {
    clean = clean.split(':')[0];
  }
  return clean;
}

function isLikelyBot(ua: string): boolean {
  if (!ua) return false;
  return /bot|crawl|spider|slurp|mediapartners|facebookexternalhit|pinterest|telegrambot|whatsapp|lighthouse|headlesschrome|curl\/|wget\//i.test(
    ua
  );
}

function parseCountField(doc: any): number {
  const raw = doc?.fields?.count;
  if (!raw) return 0;
  if ('integerValue' in raw) return Math.max(0, Math.floor(Number(raw.integerValue) || 0));
  if ('doubleValue' in raw) return Math.max(0, Math.floor(Number(raw.doubleValue) || 0));
  return 0;
}

function getSafeCachedTotal(): number | null {
  return cachedTotal !== null && cachedTotal > 0 ? cachedTotal : null;
}

function buildUnavailablePayload(isNew = false): {
  total: number | null;
  isNew: boolean;
  unavailable: true;
  stale?: true;
} {
  const safe = getSafeCachedTotal();
  if (safe !== null) {
    return { total: safe, isNew, stale: true, unavailable: true };
  }
  return { total: null, isNew, unavailable: true };
}

async function readCounter(
  cfg: FirebaseAppletConfig,
  forceFresh = false
): Promise<{ ok: boolean; exists: boolean; count: number | null }> {
  const now = Date.now();
  if (!forceFresh && cachedTotal !== null && cachedTotal > 0 && now - cachedTotalAt < 60_000) {
    return { ok: true, exists: true, count: cachedTotal };
  }
  const url = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents/site_stats/visitors?key=${encodeURIComponent(cfg.apiKey)}`;
  try {
    const res = await fetch(url);
    if (res.status === 404) {
      if (cachedTotal === null || cachedTotal <= 0) {
        cachedTotal = 0;
        cachedTotalAt = now;
      }
      return { ok: true, exists: false, count: 0 };
    }
    if (!res.ok) {
      const safe = getSafeCachedTotal();
      return { ok: false, exists: safe !== null, count: safe };
    }
    const doc = await res.json();
    const count = parseCountField(doc);
    if (count > 0 || cachedTotal === null || cachedTotal <= 0) {
      cachedTotal = count;
      cachedTotalAt = now;
    }
    return { ok: true, exists: true, count: cachedTotal ?? count };
  } catch {
    const safe = getSafeCachedTotal();
    return { ok: false, exists: safe !== null, count: safe };
  }
}

export default async function handler(req: any, res: any) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const cfg = getFirebaseConfig();
  if (!cfg) {
    return res.status(200).json(buildUnavailablePayload(false));
  }

  try {
    if (req.method !== 'POST') {
      const current = await readCounter(cfg, false);
      if (!current.ok || current.count === null) {
        return res.status(200).json(buildUnavailablePayload(false));
      }
      return res.status(200).json({ total: current.count });
    }

    const ua = String(req?.headers?.['user-agent'] || '');
    if (isLikelyBot(ua)) {
      const current = await readCounter(cfg, false);
      if (!current.ok || current.count === null) {
        return res.status(200).json(buildUnavailablePayload(false));
      }
      return res.status(200).json({ total: current.count, isNew: false });
    }

    const clientIp = extractClientIp(req);
    if (clientIp === 'unknown') {
      const current = await readCounter(cfg, false);
      if (!current.ok || current.count === null) {
        return res.status(200).json(buildUnavailablePayload(false));
      }
      return res.status(200).json({ total: current.count, isNew: false });
    }

    const ipHash = crypto
      .createHmac('sha256', getVisitorSalt(cfg))
      .update(clientIp)
      .digest('hex');

    if (seenHashes.has(ipHash)) {
      const current = await readCounter(cfg, false);
      if (!current.ok || current.count === null) {
        return res.status(200).json(buildUnavailablePayload(false));
      }
      return res.status(200).json({ total: current.count, isNew: false });
    }

    const current = await readCounter(cfg, true);
    if (!current.ok || current.count === null) {
      return res.status(200).json(buildUnavailablePayload(false));
    }

    const dbBase = `projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents`;
    const commitUrl = `https://firestore.googleapis.com/v1/${dbBase}:commit?key=${encodeURIComponent(cfg.apiKey)}`;

    const writes: any[] = [
      {
        update: {
          name: `${dbBase}/visitor_ips/${ipHash}`,
          fields: {
            ipHash: { stringValue: ipHash },
          },
        },
        updateTransforms: [
          { fieldPath: 'firstSeenAt', setToServerValue: 'REQUEST_TIME' },
        ],
        currentDocument: { exists: false },
      },
    ];

    if (current.exists) {
      writes.push({
        update: {
          name: `${dbBase}/site_stats/visitors`,
          fields: {
            lastHash: { stringValue: ipHash },
          },
        },
        updateMask: { fieldPaths: ['lastHash'] },
        updateTransforms: [
          { fieldPath: 'count', increment: { integerValue: '1' } },
          { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
        ],
        currentDocument: { exists: true },
      });
    } else {
      writes.push({
        update: {
          name: `${dbBase}/site_stats/visitors`,
          fields: {
            count: { integerValue: '1' },
            lastHash: { stringValue: ipHash },
          },
        },
        updateTransforms: [
          { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
        ],
        currentDocument: { exists: false },
      });
    }

    const commitRes = await fetch(commitUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ writes }),
    });

    if (commitRes.ok) {
      const nextCount = current.count + 1;
      cachedTotal = nextCount;
      cachedTotalAt = Date.now();
      rememberHash(ipHash);
      return res.status(200).json({ total: nextCount, isNew: true });
    }

    // 403/409/PERMISSION_DENIED/ALREADY_EXISTS means this IP hash already exists
    if (commitRes.status === 403 || commitRes.status === 409) {
      rememberHash(ipHash);
      const refreshed = await readCounter(cfg, true);
      if (!refreshed.ok || refreshed.count === null) {
        return res.status(200).json(buildUnavailablePayload(false));
      }
      return res.status(200).json({ total: refreshed.count, isNew: false });
    }

    // 429/5xx or other transient failure: avoid wasting an extra read and never return 0
    return res.status(200).json(buildUnavailablePayload(false));
  } catch {
    return res.status(200).json(buildUnavailablePayload(false));
  }
}
