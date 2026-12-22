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

function expandIpv6ToHextets(ip: string): string[] | null {
  const clean = ip.split('%')[0].toLowerCase();
  if (!clean.includes(':')) return null;
  const parts = clean.split('::');
  if (parts.length > 2) return null;
  const left = parts[0] ? parts[0].split(':').filter(Boolean) : [];
  const right = parts.length === 2 && parts[1] ? parts[1].split(':').filter(Boolean) : [];
  const missing = 8 - (left.length + right.length);
  if (missing < 0) return null;
  const full = [...left, ...Array(missing).fill('0'), ...right];
  if (full.length !== 8) return null;
  return full.map((h) => h.padStart(4, '0'));
}

function isPrivateOrLocalIp(ip: string): boolean {
  if (!ip || ip === 'unknown') return true;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip)) {
    const [a, b] = ip.split('.').map(Number);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  const hextets = expandIpv6ToHextets(ip);
  if (!hextets) return true;
  const first = parseInt(hextets[0], 16);
  if (hextets.every((h) => h === '0000') || (hextets.slice(0, 7).every((h) => h === '0000') && hextets[7] === '0001')) {
    return true;
  }
  if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
  if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  return false;
}

function cleanSingleIp(raw: string): string {
  let clean = raw.trim().toLowerCase().replace(/^::ffff:/, '').split('%')[0];
  if (!clean) return '';
  if (clean === '::1' || clean === '0:0:0:0:0:0:0:1') return '127.0.0.1';
  if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(clean)) {
    clean = clean.split(':')[0];
  }
  return clean;
}

function extractClientIp(req: any): string {
  const headers = req?.headers || {};
  const candidates: string[] = [];
  const pushHeader = (val: unknown) => {
    if (typeof val === 'string' && val.trim()) {
      for (const part of val.split(',')) {
        const cleaned = cleanSingleIp(part);
        if (cleaned) candidates.push(cleaned);
      }
    }
  };

  pushHeader(headers['cf-connecting-ip']);
  pushHeader(headers['x-vercel-forwarded-for']);
  pushHeader(headers['x-real-ip']);
  pushHeader(headers['x-forwarded-for']);
  pushHeader(String(req?.socket?.remoteAddress || ''));

  const publicIp = candidates.find((ip) => !isPrivateOrLocalIp(ip));
  if (!publicIp) return 'unknown';

  // Normalize IPv6 to /64 network prefix so mobile/WiFi SLAAC privacy address rotation stays deduped
  const hextets = expandIpv6ToHextets(publicIp);
  if (hextets) {
    return `${hextets.slice(0, 4).join(':')}::/64`;
  }
  return publicIp;
}

function isLikelyBot(ua: string, req?: any): boolean {
  const cleanUa = String(ua || '').trim();
  if (cleanUa.length < 15) return true;
  const headers = req?.headers || {};
  const purpose = String(headers['sec-purpose'] || headers['purpose'] || headers['x-moz'] || '').toLowerCase();
  if (purpose.includes('prefetch') || purpose.includes('preview')) return true;

  return /bot|crawl|spider|slurp|mediapartners|adsbot|storebot|inspectiontool|google-read-aloud|googleweblight|apis-google|duplexweb|feedfetcher|facebookexternalhit|facebot|pinterest|telegrambot|whatsapp|viber|zalo|discordbot|slackbot|linkedinbot|twitterbot|applebot|bingpreview|yandex|baidu|sogou|duckduck|petal|semrush|ahrefs|mj12|dotbot|bytespider|gptbot|oai-searchbot|chatgpt|claudebot|anthropic|perplexity|ccbot|lighthouse|chrome-lighthouse|pagespeed|gtmetrix|headless|puppeteer|playwright|selenium|phantomjs|webdriver|prerender|vercel|pingdom|uptimerobot|statuscake|datadog|newrelic|curl\/|wget\/|python|go-http-client|java\/|okhttp|axios|node-fetch|undici|postman|insomnia|http_request|libwww|scrapy/i.test(
    cleanUa
  );
}

function isLiveProductionHost(req: any): boolean {
  const headers = req?.headers || {};
  const rawHost = String(headers['x-forwarded-host'] || headers['host'] || '').split(',')[0].trim().toLowerCase().split(':')[0];
  return rawHost === 'angigio.com' || rawHost === 'www.angigio.com';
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

    if (!isLiveProductionHost(req)) {
      const current = await readCounter(cfg, false);
      if (!current.ok || current.count === null) {
        return res.status(200).json(buildUnavailablePayload(false));
      }
      return res.status(200).json({ total: current.count, isNew: false });
    }

    const ua = String(req?.headers?.['user-agent'] || '');
    if (isLikelyBot(ua, req)) {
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
