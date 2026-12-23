/**
 * Shared SEO formatting & date helpers for Blog posts across client, SSR, and prerender scripts.
 */

export function formatBlogSeoTitle(post: { seoTitle?: string; title?: string } | null | undefined): string {
  const explicit = String(post?.seoTitle || '').trim();
  if (explicit) return explicit;

  const rawTitle = String(post?.title || '').trim();
  if (!rawTitle) return 'Blog Ẩm Thực | Hôm Nay Ăn Gì';

  const shortCandidate = `${rawTitle} | Ăn Gì Giờ`;
  if (shortCandidate.length <= 60) {
    return shortCandidate;
  }

  if (rawTitle.length <= 65) {
    return rawTitle;
  }

  return `${rawTitle.slice(0, 62).trimEnd()}...`;
}

export function parseBlogPublishedIso(
  publishDate?: string,
  updatedAt?: string,
  fallbackIso = '2026-09-28T08:00:00+07:00'
): string {
  const raw = String(publishDate || '').trim();
  const dmyMatch = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (year >= 2020 && year <= 2035 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const mm = String(month).padStart(2, '0');
      const dd = String(day).padStart(2, '0');
      return `${year}-${mm}-${dd}T08:00:00+07:00`;
    }
  }

  const ymdMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymdMatch) {
    return `${ymdMatch[1]}-${ymdMatch[2]}-${ymdMatch[3]}T08:00:00+07:00`;
  }

  const rawUpdated = String(updatedAt || '').trim();
  if (rawUpdated && !Number.isNaN(Date.parse(rawUpdated))) {
    return rawUpdated;
  }

  return fallbackIso;
}

export function resolveBlogModifiedIso(
  publishedIso: string,
  updatedAt?: string,
  lastmod?: string
): string {
  const rawMod = String(updatedAt || '').trim() || (lastmod ? `${lastmod}T09:00:00+07:00` : '');
  if (!rawMod) return publishedIso;

  const modTime = Date.parse(rawMod);
  const pubTime = Date.parse(publishedIso);
  if (Number.isNaN(modTime)) return publishedIso;
  if (!Number.isNaN(pubTime) && modTime < pubTime) return publishedIso;
  return rawMod;
}
