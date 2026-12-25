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

const DEFAULT_BLOG_AUTHOR_NAME = 'Đức Trần';
const DEFAULT_BLOG_AUTHOR_AVATAR =
  'https://images.unsplash.com/photo-1577219491135-ce391730fb2c?w=160&auto=format&fit=crop&q=80';

const GENERIC_AUTHOR_NAMES = new Set([
  '',
  'review',
  'admin',
  'bếp trưởng hôm nay ăn gì',
  'hôm nay ăn gì',
  'biên tập viên',
]);

const GENERIC_AUTHOR_ROLES = new Set([
  '',
  'chuyên gia ẩm thực',
  'chuyên gia ẩm thực & dinh dưỡng',
  'bếp trưởng & chuyên gia ẩm thực',
]);

export function resolveDisplayBlogAuthor(
  author?: { name?: string; role?: string; avatar?: string } | null,
  category?: string
): { name: string; role: string; avatar: string } {
  const rawName = String(author?.name || '').trim();
  const normalizedNameKey = rawName.toLowerCase();
  const name = GENERIC_AUTHOR_NAMES.has(normalizedNameKey)
    ? DEFAULT_BLOG_AUTHOR_NAME
    : rawName;

  const rawRole = String(author?.role || '').trim();
  const normalizedRoleKey = rawRole.toLowerCase();
  const catLower = String(category || '').toLowerCase().trim();
  const isVenueCategory =
    catLower.includes('cafe') ||
    catLower.includes('quán ăn') ||
    catLower.includes('quán nhậu');

  const role = !GENERIC_AUTHOR_ROLES.has(normalizedRoleKey)
    ? rawRole
    : isVenueCategory
      ? 'Biên tập viên Ẩm thực & Điểm đến'
      : 'Biên tập viên Ẩm thực • Hôm Nay Ăn Gì';

  const avatar = String(author?.avatar || '').trim() || DEFAULT_BLOG_AUTHOR_AVATAR;

  return { name, role, avatar };
}

export function formatBlogUpdatedDateVi(publishDate?: string, updatedAt?: string): string {
  const rawPublish = String(publishDate || '').trim();
  const rawUpdated = String(updatedAt || '').trim();
  const isSyntheticBaseline = rawUpdated.startsWith('2020-01-01');
  if (!rawUpdated || isSyntheticBaseline) {
    return rawPublish;
  }

  const publishedIso = parseBlogPublishedIso(rawPublish, rawUpdated);
  const modifiedIso = resolveBlogModifiedIso(publishedIso, rawUpdated);
  const modMs = Date.parse(modifiedIso);
  if (Number.isNaN(modMs)) {
    return rawPublish;
  }

  try {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date(modMs));
  } catch {
    const d = new Date(modMs);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `${dd}/${mm}/${d.getFullYear()}`;
  }
}

