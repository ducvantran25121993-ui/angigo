import fs from 'node:fs';
import path from 'node:path';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

let cachedConfig: FirebaseAppletConfig | null = null;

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

function decodeFirestoreValue(val: any): any {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    const arr = Array.isArray(val.arrayValue?.values) ? val.arrayValue.values : [];
    return arr.map(decodeFirestoreValue);
  }
  if ('mapValue' in val) {
    const out: Record<string, any> = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

function extractImageId(req: any): string {
  const qImg = req?.query?.img;
  if (typeof qImg === 'string' && qImg.trim()) return qImg.trim();
  if (Array.isArray(qImg) && typeof qImg[0] === 'string' && qImg[0].trim()) return qImg[0].trim();
  if (typeof req?.url === 'string' && req.url.includes('img=')) {
    try {
      const parsed = new URL(req.url, 'https://angigio.com');
      const v = parsed.searchParams.get('img');
      if (v) return v.trim();
    } catch {}
  }
  return '';
}

export default async function handler(req: any, res: any) {
  const cfg = getFirebaseConfig();
  const imgId = extractImageId(req);

  if (imgId) {
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(imgId)) {
      return res.status(400).json({ error: 'Invalid image ID' });
    }
    if (!cfg) {
      return res.status(503).json({ error: 'Firebase configuration missing' });
    }

    const imgController = new AbortController();
    const imgTimer = setTimeout(() => imgController.abort(), 5000);
    try {
      const imgUrl = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents/blog_images/${encodeURIComponent(imgId)}?key=${encodeURIComponent(cfg.apiKey)}`;
      const upstream = await fetch(imgUrl, { signal: imgController.signal });
      if (upstream.status === 404) {
        res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60');
        return res.status(404).send('Image not found');
      }
      if (!upstream.ok) {
        res.setHeader('Cache-Control', 'no-store');
        return res.status(502).send('Upstream error');
      }
      const doc = await upstream.json();
      const fields = doc?.fields || {};
      const dataBase64 = String(decodeFirestoreValue(fields.dataBase64) || '');
      const rawMime = String(decodeFirestoreValue(fields.mimeType) || 'image/jpeg');
      const mimeType =
        rawMime === 'image/png' || rawMime === 'image/webp' || rawMime === 'image/jpeg'
          ? rawMime
          : 'image/jpeg';

      if (!dataBase64) {
        return res.status(404).send('Image data missing');
      }

      const buf = Buffer.from(dataBase64, 'base64');
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Length', String(buf.length));
      res.setHeader('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.status(200).send(buf);
    } catch {
      return res.status(500).send('Failed to fetch image');
    } finally {
      clearTimeout(imgTimer);
    }
  }

  if (!cfg) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
    return res.status(200).json({ exists: false, posts: [], deletedSlugs: [] });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);

  try {
    const url = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents/meta/blog_sync?key=${encodeURIComponent(cfg.apiKey)}`;
    const upstream = await fetch(url, { signal: controller.signal });

    if (upstream.status === 429 || upstream.status === 403) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
      return res.status(200).json({ exists: false, quotaLimited: true, posts: [], deletedSlugs: [] });
    }

    if (upstream.status === 404) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=900, stale-while-revalidate=1800');
      return res.status(200).json({ exists: false, posts: [], deletedSlugs: [] });
    }

    if (!upstream.ok) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=120, stale-while-revalidate=300');
      return res.status(200).json({ exists: false, posts: [], deletedSlugs: [] });
    }

    const doc = await upstream.json();
    const fields = doc?.fields || {};
    const rawDeleted = decodeFirestoreValue(fields.deletedSlugs);
    const rawPosts = decodeFirestoreValue(fields.posts);
    const version = Number(decodeFirestoreValue(fields.version) || 0);
    const updatedAt = String(decodeFirestoreValue(fields.updatedAt) || '');

    const deletedSlugs: string[] = Array.isArray(rawDeleted)
      ? Array.from(
          new Set(
            rawDeleted
              .map((s: any) => String(s || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, ''))
              .filter(Boolean)
          )
        )
      : [];

    const posts = Array.isArray(rawPosts) ? rawPosts.filter((p: any) => p && typeof p === 'object') : [];

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=900, stale-while-revalidate=1800');
    return res.status(200).json({
      exists: true,
      version,
      updatedAt,
      deletedSlugs,
      posts,
    });
  } catch {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=180, stale-while-revalidate=600');
    return res.status(200).json({ exists: false, posts: [], deletedSlugs: [] });
  } finally {
    clearTimeout(timer);
  }
}
