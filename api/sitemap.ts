import fs from 'node:fs';
import path from 'node:path';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

type SitemapKind = 'index' | 'pages' | 'recipes' | 'blog';

let cachedConfig: FirebaseAppletConfig | null = null;
const cachedBaseFiles = new Map<string, string>();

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

function readBaseXml(kind: SitemapKind): string {
  const cached = cachedBaseFiles.get(kind);
  if (cached) return cached;

  const names =
    kind === 'index'
      ? ['dist/sitemap-base.xml', 'public/sitemap.xml']
      : [`dist/sitemap-${kind}-base.xml`, `public/sitemap-${kind}.xml`];

  for (const rel of names) {
    for (const p of [path.join(process.cwd(), rel), path.resolve(rel)]) {
      try {
        if (fs.existsSync(p)) {
          const content = fs.readFileSync(p, 'utf-8');
          if (content && content.trim().startsWith('<?xml')) {
            cachedBaseFiles.set(kind, content);
            return content;
          }
        }
      } catch {}
    }
  }

  if (kind === 'index') {
    return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap><loc>https://angigio.com/sitemap-pages.xml</loc></sitemap>
  <sitemap><loc>https://angigio.com/sitemap-recipes.xml</loc></sitemap>
  <sitemap><loc>https://angigio.com/sitemap-blog.xml</loc></sitemap>
</sitemapindex>
`;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
</urlset>
`;
}

function escapeXml(unsafe: string): string {
  if (!unsafe) return '';
  return String(unsafe)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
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

function resolvePostLastmod(post: Record<string, any>): string {
  const rawUpdated = post?.updatedAt ? String(post.updatedAt).trim() : '';
  const updMatch = rawUpdated.match(/^(\d{4}-\d{2}-\d{2})/);
  if (updMatch) return updMatch[1];

  const rawPub = post?.publishDate ? String(post.publishDate).trim() : '';
  const dmy = rawPub.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${String(dmy[2]).padStart(2, '0')}-${String(dmy[1]).padStart(2, '0')}`;
  }
  const ymd = rawPub.match(/^(\d{4}-\d{2}-\d{2})/);
  if (ymd) return ymd[1];

  return '2026-10-09';
}

function extractMaxLastmod(xml: string): string {
  let max = '';
  const re = /<lastmod>\s*(\d{4}-\d{2}-\d{2})\s*<\/lastmod>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    if (m[1] > max) max = m[1];
  }
  return max;
}

function stripLegacyTagsAndPagination(xml: string): string {
  return xml
    .replace(/<url>[\s\S]*?<\/url>\s*/g, (block) => {
      if (/<loc>[^<]*[?&]page=/i.test(block)) return '';
      return block
        .replace(/\s*<changefreq>[^<]*<\/changefreq>/gi, '')
        .replace(/\s*<priority>[^<]*<\/priority>/gi, '');
    })
    .replace(/\s*xmlns:xhtml="[^"]*"/i, '');
}

async function fetchManifestFromFirestore(): Promise<{
  ok: boolean;
  posts: Array<Record<string, any>>;
  deletedSlugs: string[];
}> {
  const cfg = getFirebaseConfig();
  if (!cfg) return { ok: false, posts: [], deletedSlugs: [] };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents/meta/blog_sync?key=${encodeURIComponent(cfg.apiKey)}`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      return { ok: false, posts: [], deletedSlugs: [] };
    }
    const rawDoc = await res.json();
    const fields = rawDoc?.fields || {};
    const rawDeleted = decodeFirestoreValue(fields.deletedSlugs);
    const rawPosts = decodeFirestoreValue(fields.posts);

    const deletedSlugs: string[] = Array.isArray(rawDeleted)
      ? rawDeleted
          .map((s) => String(s || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, ''))
          .filter(Boolean)
      : [];

    const posts: Array<Record<string, any>> = Array.isArray(rawPosts)
      ? rawPosts.filter((p) => p && typeof p === 'object')
      : [];

    return { ok: true, posts, deletedSlugs };
  } catch {
    return { ok: false, posts: [], deletedSlugs: [] };
  } finally {
    clearTimeout(timer);
  }
}

const SITEMAP_BLOG_CATEGORIES: ReadonlyArray<{ name: string; slug: string; title: string }> = [
  { name: 'Quán Cafe', slug: 'quan-cafe', title: 'Quán Cafe - Blog Ẩm Thực Hôm Nay Ăn Gì' },
  { name: 'Quán Ăn', slug: 'quan-an', title: 'Quán Ăn - Blog Ẩm Thực Hôm Nay Ăn Gì' },
  { name: 'Quán Nhậu', slug: 'quan-nhau', title: 'Quán Nhậu - Blog Ẩm Thực Hôm Nay Ăn Gì' },
  { name: 'Gợi Ý Thực Đơn', slug: 'goi-y-thuc-don', title: 'Gợi Ý Thực Đơn - Blog Ẩm Thực Hôm Nay Ăn Gì' },
  { name: 'Bí Quyết Nấu Ăn', slug: 'bi-quyet-nau-an', title: 'Bí Quyết Nấu Ăn - Blog Ẩm Thực Hôm Nay Ăn Gì' },
  { name: 'Mẹo Nhà Bếp', slug: 'meo-nha-bep', title: 'Mẹo Nhà Bếp - Blog Ẩm Thực Hôm Nay Ăn Gì' },
  { name: 'Văn Hóa Ẩm Thực', slug: 'van-hoa-am-thuc', title: 'Văn Hóa Ẩm Thực - Blog Ẩm Thực Hôm Nay Ăn Gì' },
  { name: 'Dinh Dưỡng & Sức Khỏe', slug: 'dinh-duong-suc-khoe', title: 'Dinh Dưỡng & Sức Khỏe - Blog Ẩm Thực Hôm Nay Ăn Gì' },
];

function resolveSitemapBlogCategory(p: Record<string, any>): string {
  const raw = String(p.category || '').trim().toLowerCase();
  const matched = SITEMAP_BLOG_CATEGORIES.find(
    (c) => c.name.toLowerCase() === raw || c.slug === raw
  );
  const name = matched ? matched.name : 'Bí Quyết Nấu Ăn';
  if (
    !p.categoryExplicit &&
    (name === 'Văn Hóa Ẩm Thực' || name === 'Gợi Ý Thực Đơn') &&
    /\b(quan-cafe|quan-ca-phe|cafe|ca-phe|cà phê)\b/i.test(`${String(p.slug || p.id || '')} ${String(p.title || '')}`)
  ) {
    return 'Quán Cafe';
  }
  return name;
}

function mergeManifestIntoBlogSitemap(
  baseXml: string,
  manifestPosts: Array<Record<string, any>>,
  deletedSlugs: string[]
): string {
  const excludedSlugs = new Set<string>(deletedSlugs);
  const manifestBySlug = new Map<string, Record<string, any>>();
  const activeCategoryLatestDate = new Map<string, string>();
  let blogLatestDate = '';

  for (const p of manifestPosts) {
    const s = String(p.slug || p.id || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
    if (!s) continue;
    if (p.noIndex) {
      excludedSlugs.add(s);
      continue;
    }
    if (excludedSlugs.has(s)) continue;
    manifestBySlug.set(s, p);

    const postDate = resolvePostLastmod(p);
    if (!blogLatestDate || postDate > blogLatestDate) blogLatestDate = postDate;

    const catName = resolveSitemapBlogCategory(p);
    const prevCatDate = activeCategoryLatestDate.get(catName) || '';
    if (!prevCatDate || postDate > prevCatDate) activeCategoryLatestDate.set(catName, postDate);
  }

  let xml = stripLegacyTagsAndPagination(baseXml);

  // Strip deleted / noIndex posts and update <lastmod> for existing entries when Firestore has a newer real date
  xml = xml.replace(/<url>[\s\S]*?<\/url>\s*/g, (urlBlock) => {
    const locMatch = urlBlock.match(/<loc>\s*https:\/\/angigio\.com\/([^<\s]+)\s*<\/loc>/i);
    if (!locMatch) return urlBlock;
    const pathPart = locMatch[1].toLowerCase().trim().replace(/\/$/, '');

    // Keep /blog hub lastmod synced to real latest post date
    if (pathPart === 'blog') {
      if (blogLatestDate) {
        return urlBlock.replace(/<lastmod>[^<]*<\/lastmod>/i, `<lastmod>${blogLatestDate}</lastmod>`);
      }
      return urlBlock;
    }

    // Keep /blog/<category> hub lastmod synced to real latest post date in that category
    if (pathPart.startsWith('blog/')) {
      const catSlug = pathPart.slice('blog/'.length);
      const catCfg = SITEMAP_BLOG_CATEGORIES.find((c) => c.slug === catSlug);
      if (catCfg) {
        const catDate = activeCategoryLatestDate.get(catCfg.name);
        if (!catDate) return urlBlock;
        return urlBlock.replace(/<lastmod>[^<]*<\/lastmod>/i, `<lastmod>${catDate}</lastmod>`);
      }
    }

    if (excludedSlugs.has(pathPart)) {
      return '';
    }

    const cloudPost = manifestBySlug.get(pathPart);
    if (cloudPost) {
      const cloudDate = resolvePostLastmod(cloudPost);
      const baseDateMatch = urlBlock.match(/<lastmod>\s*(\d{4}-\d{2}-\d{2})\s*<\/lastmod>/i);
      if (!baseDateMatch || cloudDate > baseDateMatch[1]) {
        if (baseDateMatch) {
          return urlBlock.replace(/<lastmod>[^<]*<\/lastmod>/i, `<lastmod>${cloudDate}</lastmod>`);
        }
        return urlBlock.replace('</loc>', `</loc>\n    <lastmod>${cloudDate}</lastmod>`);
      }
    }

    return urlBlock;
  });

  // Collect existing <loc> URLs to avoid duplicates
  const existingLocs = new Set<string>();
  const locRegex = /<loc>\s*([^<\s]+)\s*<\/loc>/gi;
  let match: RegExpExecArray | null;
  while ((match = locRegex.exec(xml)) !== null) {
    existingLocs.add(match[1].trim().replace(/\/+$/, ''));
  }

  // Append active manifest posts not yet in base XML (including newly un-noIndexed posts)
  const appendedEntries: string[] = [];
  for (const [cleanSlug, p] of manifestBySlug.entries()) {
    const loc = `https://angigio.com/${cleanSlug}`;
    if (existingLocs.has(loc)) continue;
    existingLocs.add(loc);

    const lastmod = resolvePostLastmod(p);
    const rawImage = String(
      p.coverImage || 'https://angigio.com/og-blog.jpg'
    );
    const imageLoc = rawImage.startsWith('http')
      ? rawImage
      : `https://angigio.com${rawImage.startsWith('/') ? '' : '/'}${rawImage}`;
    const imageTitle = escapeXml(String(p.title || cleanSlug));

    appendedEntries.push(`  <url>
    <loc>${escapeXml(loc)}</loc>
    <lastmod>${lastmod}</lastmod>
    <image:image>
      <image:loc>${escapeXml(imageLoc)}</image:loc>
      <image:title>${imageTitle}</image:title>
    </image:image>
  </url>`);
  }

  // Append newly active category hubs (if a category previously had 0 posts and now has >= 1)
  for (const cat of SITEMAP_BLOG_CATEGORIES) {
    const catDate = activeCategoryLatestDate.get(cat.name);
    if (!catDate) continue;
    const catLoc = `https://angigio.com/blog/${cat.slug}`;
    if (existingLocs.has(catLoc)) continue;
    existingLocs.add(catLoc);
    appendedEntries.push(`  <url>
    <loc>${escapeXml(catLoc)}</loc>
    <lastmod>${catDate}</lastmod>
    <image:image>
      <image:loc>https://angigio.com/og-blog.jpg</image:loc>
      <image:title>${escapeXml(cat.title)}</image:title>
    </image:image>
  </url>`);
  }

  if (appendedEntries.length > 0 && xml.includes('</urlset>')) {
    xml = xml.replace('</urlset>', `${appendedEntries.join('\n')}\n</urlset>`);
  }

  return xml;
}

function buildSitemapIndexXml(pagesLastmod: string, recipesLastmod: string, blogLastmod: string): string {
  const entry = (loc: string, lastmod: string) =>
    lastmod
      ? `  <sitemap>\n    <loc>${loc}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </sitemap>`
      : `  <sitemap>\n    <loc>${loc}</loc>\n  </sitemap>`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entry('https://angigio.com/sitemap-pages.xml', pagesLastmod)}
${entry('https://angigio.com/sitemap-recipes.xml', recipesLastmod)}
${entry('https://angigio.com/sitemap-blog.xml', blogLastmod)}
</sitemapindex>
`;
}

function resolveKind(req: any): SitemapKind {
  const qType = String(req?.query?.type || '').toLowerCase().trim();
  if (qType === 'pages' || qType === 'recipes' || qType === 'blog' || qType === 'index') {
    return qType;
  }
  const urlPath = String(req?.url || '').split('?')[0].toLowerCase();
  if (urlPath.endsWith('/sitemap-pages.xml')) return 'pages';
  if (urlPath.endsWith('/sitemap-recipes.xml')) return 'recipes';
  if (urlPath.endsWith('/sitemap-blog.xml')) return 'blog';
  return 'index';
}

export default async function handler(req: any, res: any) {
  const kind = resolveKind(req);
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');

  if (kind === 'pages') {
    const xml = stripLegacyTagsAndPagination(readBaseXml('pages'));
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).send(xml);
  }

  if (kind === 'recipes') {
    const xml = stripLegacyTagsAndPagination(readBaseXml('recipes'));
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).send(xml);
  }

  const baseBlogXml = readBaseXml('blog');
  const manifest = await fetchManifestFromFirestore();
  const blogXml = manifest.ok
    ? mergeManifestIntoBlogSitemap(baseBlogXml, manifest.posts, manifest.deletedSlugs)
    : stripLegacyTagsAndPagination(baseBlogXml);

  if (kind === 'blog') {
    res.setHeader(
      'Cache-Control',
      manifest.ok
        ? 'public, s-maxage=1800, stale-while-revalidate=86400'
        : 'public, s-maxage=300, stale-while-revalidate=3600'
    );
    return res.status(200).send(blogXml);
  }

  // kind === 'index'
  const pagesLastmod = extractMaxLastmod(readBaseXml('pages'));
  const recipesLastmod = extractMaxLastmod(readBaseXml('recipes'));
  const blogLastmod = extractMaxLastmod(blogXml);
  const indexXml = buildSitemapIndexXml(pagesLastmod, recipesLastmod, blogLastmod);
  res.setHeader(
    'Cache-Control',
    manifest.ok
      ? 'public, s-maxage=1800, stale-while-revalidate=86400'
      : 'public, s-maxage=300, stale-while-revalidate=3600'
  );
  return res.status(200).send(indexXml);
}
