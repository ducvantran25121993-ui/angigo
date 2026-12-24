import { Dish, DishRecipe, RegionId } from '../types';
import { getRegionById, isRegionPath } from '../data/regionalCuisine';
import { KNOWN_BLOG_SLUGS } from '../data/blogSlugs';
import { getDeletedPostSlugs } from '../data/deletedPosts';
import { INITIAL_DISHES } from '../data/dishes';
import { findDishByRecipeSlug } from '../data/recipeSlugs';
import { BlogCategoryConfig, getBlogCategoryBySlug } from '../data/blogCategories';

export function isBlogCategoryHubPath(pathname: string): boolean {
  const clean = String(pathname || '').toLowerCase().trim().replace(/\/+$/, '') || '/';
  return clean.startsWith('/blog/') && Boolean(getBlogCategoryBySlug(clean));
}

export function getBlogCategoryHubFromUrl(): BlogCategoryConfig | null {
  if (typeof window === 'undefined') return null;
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  if (!pathname.toLowerCase().startsWith('/blog/')) return null;
  return getBlogCategoryBySlug(pathname);
}

export function isBlogPostSlug(slug: string): boolean {
  if (!slug) return false;
  if (isBlogCategoryHubPath(slug)) return false;
  let clean = slug.replace(/^\/?blog\//, '').replace(/^\//, '').replace(/\/$/, '').toLowerCase();
  try {
    clean = decodeURIComponent(clean);
  } catch {}
  clean = clean.trim();
  if (!clean || clean === '/' || clean === 'index' || clean === 'index.html') return false;

  const deleted = getDeletedPostSlugs();
  if (deleted.has(clean)) return false;
  if (KNOWN_BLOG_SLUGS.has(clean)) return true;

  // Check window.__INITIAL_CUSTOM_POSTS__ or localStorage for custom admin posts
  if (typeof window !== 'undefined') {
    try {
      const matchPost = (p: any) => {
        if (!p) return false;
        const cleanP = String(p.slug || p.id || '').toLowerCase().trim().replace(/^\/?blog\//i, '').replace(/^\/+/, '').replace(/\/+$/, '');
        const cleanId = String(p.id || '').toLowerCase().trim().replace(/^\/?blog\//i, '').replace(/^\/+/, '').replace(/\/+$/, '');
        const cleanOld = String(p.oldSlug || p.previousSlug || '').toLowerCase().trim().replace(/^\/?blog\//i, '').replace(/^\/+/, '').replace(/\/+$/, '');
        return Boolean(
          (cleanP && cleanP === clean) ||
          (cleanId && cleanId === clean) ||
          (cleanOld && cleanOld === clean)
        );
      };

      const initialCustom = (window as any).__INITIAL_CUSTOM_POSTS__;
      if (Array.isArray(initialCustom) && initialCustom.some(matchPost)) {
        return true;
      }
      const raw = localStorage.getItem('angigio_custom_blog_posts');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.some(matchPost)) {
          return true;
        }
      }
    } catch {}
  }
  return false;
}

export type TabType = 'tarot' | 'wheel' | 'planner' | 'ai' | 'catalog' | 'snacks' | 'discover' | 'about' | 'contact' | 'privacy' | 'terms' | 'editorial' | 'blog' | 'restaurants' | 'admin';

export type DiscoverSubSection = 'region' | 'daily' | 'recipe';

export interface TabMeta {
  path: string;
  title: string;
  description: string;
  label: string;
  shortLabel: string;
  keywords?: string;
  ogImage?: string;
  ogImageAlt?: string;
}

const DEFAULT_OG_IMAGE = 'https://angigio.com/og-home.jpg';

export const DISCOVER_SUB_CONFIG: Record<DiscoverSubSection, TabMeta> = {
  region: {
    path: '/am-thuc-vung-mien',
    title: 'Ẩm Thực Vùng Miền - Tinh Hoa Món Ngon 3 Miền | Ăn Gì Giờ',
    description: 'Khám phá bản đồ ẩm thực 3 miền Việt Nam: hương vị thanh tao miền Bắc, đậm đà cay nồng miền Trung, phóng khoáng miền Nam và đặc sản miền Tây sông nước.',
    label: 'Ẩm Thực Vùng Miền',
    shortLabel: 'Vùng Miền',
    keywords: 'ẩm thực vùng miền, ẩm thực 3 miền, ẩm thực việt nam, món ngon miền bắc, món ngon miền trung, món ngon miền nam, ẩm thực miền tây, đặc sản vùng miền việt nam',
    ogImage: 'https://angigio.com/og-am-thuc-vung-mien.jpg',
    ogImageAlt: 'Ẩm Thực Vùng Miền - Tinh Hoa Ẩm Thực 3 Miền Bắc Trung Nam & Miền Tây',
  },
  daily: {
    path: '/thuc-don-moi-ngay',
    title: 'Thực Đơn Mỗi Ngày - Gợi Ý Cơm Nhà Chuẩn Vị | Ăn Gì Giờ',
    description: 'Gợi ý thực đơn mỗi ngày từ Thứ 2 đến Chủ Nhật: mâm cơm nhà mẹ nấu, bữa trưa văn phòng, thực đơn eat clean giảm cân và tiệc lẩu nướng cuối tuần chuẩn vị.',
    label: 'Thực Đơn Mỗi Ngày',
    shortLabel: 'Thực Đơn',
    keywords: 'thực đơn mỗi ngày, thực đơn hôm nay, gợi ý thực đơn, cơm nhà mẹ nấu, thực đơn trưa văn phòng, eat clean giảm cân, thực đơn gia đình, món ngon mỗi ngày',
    ogImage: 'https://angigio.com/og-thuc-don-moi-ngay.jpg',
    ogImageAlt: 'Thực Đơn Mỗi Ngày - Bữa Cơm Gia Đình Đủ Dinh Dưỡng',
  },
  recipe: {
    path: '/cach-nau-mon-ngon',
    title: 'Cách Nấu Món Ngon - 210+ Công Thức Chuẩn Vị | Ăn Gì Giờ',
    description: 'Tổng hợp cách nấu hơn 210+ món ngon chuẩn vị gia đình Việt: định lượng nguyên liệu chi tiết, từng bước dễ làm cùng bí quyết bếp trưởng cho bữa ăn đậm đà.',
    label: 'Cách Nấu Món Ngon',
    shortLabel: 'Cách Nấu',
    keywords: 'cách nấu món ngon, công thức nấu ăn, hướng dẫn nấu ăn, bí quyết nấu ăn ngon, cách nấu phở, cách nấu bún bò huế, món ngon mỗi ngày, công thức chuẩn vị',
    ogImage: 'https://angigio.com/og-cach-nau-mon-ngon.jpg',
    ogImageAlt: 'Cách Nấu Món Ngon - 210+ Công Thức Nấu Ăn Chuẩn Vị Gia Đình',
  },
};

export const TAB_CONFIG: Record<TabType, TabMeta> = {
  tarot: {
    path: '/',
    title: 'Hôm Nay Ăn Gì - Tarot Ẩm Thực 12 Cung Hoàng Đạo Chuẩn Vị',
    description: 'Hôm nay Vũ Trụ mách bạn ăn gì? Trải bài Tarot ẩm thực 12 cung hoàng đạo, khám phá quẻ bói món ăn định mệnh, quay vòng chọn món ngon và đặt ship ngay.',
    label: 'Tarot Ẩm Thực',
    shortLabel: 'Tarot',
    keywords: 'hôm nay ăn gì, tarot ẩm thực, quẻ bói món ăn, bói bài ăn gì, 12 cung hoàng đạo, vòng quay ăn gì, trưa nay ăn gì, tối nay ăn gì, món ngon mỗi ngày, ẩm thực việt nam, gợi ý món ăn, đặt món shopeefood, grabfood, befood',
    ogImage: 'https://angigio.com/og-home.jpg',
    ogImageAlt: 'Hôm Nay Ăn Gì - Tarot Ẩm Thực 12 Cung Hoàng Đạo & Gợi Ý Món Chuẩn Vị',
  },
  wheel: {
    path: '/vong-quay',
    title: 'Vòng Quay Ăn Gì - Chọn Món Ngẫu Nhiên 3 Giây | Ăn Gì Giờ',
    description: 'Quay vòng quay ăn gì ngẫu nhiên giúp bạn chốt món chỉ trong 3 giây. Tùy chỉnh thực đơn cơm trưa, bún phở, lẩu nướng chuẩn vị và đặt ship giao ngay!',
    label: 'Vòng Quay',
    shortLabel: 'Vòng Quay',
    keywords: 'vòng quay ăn gì, vòng quay món ăn, bánh xe món ăn, hôm nay ăn gì, trưa nay ăn gì, vòng quay may mắn, chọn món ngẫu nhiên, quyết định món ăn, đặt món shopeefood, grabfood, befood',
    ogImage: 'https://angigio.com/og-vong-quay.jpg',
    ogImageAlt: 'Vòng Quay Ăn Gì - Quyết Định Bữa Ăn Nhanh 3 Giây',
  },
  planner: {
    path: '/lich-an-theo-tuan',
    title: 'Lịch Ăn Theo Tuần - Thực Đơn 7 Ngày Tiết Kiệm | Ăn Gì Giờ',
    description: 'Lên lịch ăn theo tuần từ Thứ 2 đến Chủ Nhật: tự động chống trùng món, tính calo & chi phí, đổi món linh hoạt cho đủ bữa sáng trưa tối chuẩn ngon.',
    label: 'Lịch Ăn Tuần',
    shortLabel: 'Lịch Ăn Tuần',
    keywords: 'lịch ăn theo tuần, lịch ăn tuần, thực đơn theo tuần, thực đơn 7 ngày, lên lịch ăn, thực đơn gia đình theo tuần, thực đơn giảm cân theo tuần, ăn gì hôm nay',
    ogImage: 'https://angigio.com/og-lich-an-theo-tuan.jpg',
    ogImageAlt: 'Lịch Ăn Theo Tuần - Thực Đơn 7 Ngày Chuẩn Vị',
  },
  ai: {
    path: '/ai-goi-y-mon-an',
    title: 'Trợ Lý AI Gợi Ý Món Ăn Theo Gu & Thời Tiết | Ăn Gì Giờ',
    description: 'Trợ lý AI gợi ý món ăn thông minh theo tâm trạng, thời tiết, ngân sách và khẩu vị của bạn. Chốt món ngon mỗi ngày trong vài giây và đặt ship gần bạn.',
    label: 'Trợ Lý AI',
    shortLabel: 'Trợ Lý AI',
    keywords: 'trợ lý ai món ăn, ai gợi ý món ăn, hôm nay ăn gì ai, gợi ý món ăn thông minh, tìm món theo thời tiết, tìm món theo tâm trạng, đặt món giao tận nơi',
    ogImage: 'https://angigio.com/og-ai-goi-y-mon-an.jpg',
    ogImageAlt: 'Trợ Lý AI Gợi Ý Món Ăn Chuẩn Vị - Hôm Nay Ăn Gì',
  },
  catalog: {
    path: '/mon-ngon',
    title: 'Thực Đơn 160+ Món Ngon Việt Nam Đủ 3 Miền | Ăn Gì Giờ',
    description: 'Khám phá thực đơn 160+ món ngon Việt Nam 3 miền Bắc, Trung, Nam: cơm, bún, phở, lẩu nướng, đồ chay kèm ước tính calo, giá bán và đặt ship nhanh!',
    label: 'Món Ngon',
    shortLabel: 'Món Ngon',
    keywords: 'món ngon việt nam, thực đơn món ngon, 160 món ngon, món ngon 3 miền, món ăn bắc trung nam, danh sách món ngon, đặt món online, tra cứu món ăn',
    ogImage: 'https://angigio.com/og-mon-ngon.jpg',
    ogImageAlt: 'Thực Đơn 160+ Món Ngon Việt Nam 3 Miền Bắc Trung Nam - Hôm Nay Ăn Gì',
  },
  snacks: {
    path: '/do-uong-an-vat',
    title: 'Đồ Uống & Ăn Vặt - Trà Sữa, Cà Phê Xế Chiều | Ăn Gì Giờ',
    description: 'Khám phá 35+ đồ uống & món ăn vặt xế chiều hot trend: trà sữa trân châu, cà phê muối, trà trái cây, bánh tráng trộn, nem chua rán kèm đặt ship nhanh.',
    label: 'Đồ Uống & Ăn Vặt',
    shortLabel: 'Đồ Uống & Ăn Vặt',
    keywords: 'đồ uống ăn vặt, trà sữa ăn vặt, trà sữa trân châu, đồ ăn vặt, ăn vặt đường phố, trà đào cam sả, cà phê muối, bánh tráng trộn, bánh tráng nướng, ăn xế chiều',
    ogImage: 'https://angigio.com/og-do-uong-an-vat.jpg',
    ogImageAlt: 'Đồ Uống & Ăn Vặt - Trà Sữa & Đồ Ăn Xế Chiều Hot Trend',
  },
  discover: {
    path: '/am-thuc-vung-mien',
    title: 'Ẩm Thực Vùng Miền - Tinh Hoa Món Ngon 3 Miền | Ăn Gì Giờ',
    description: 'Khám phá bản đồ ẩm thực 3 miền Việt Nam: hương vị thanh tao miền Bắc, đậm đà cay nồng miền Trung, phóng khoáng miền Nam và đặc sản miền Tây sông nước.',
    label: 'Ẩm Thực Vùng Miền',
    shortLabel: 'Ẩm Thực',
    keywords: 'ẩm thực vùng miền, ẩm thực 3 miền, ẩm thực việt nam, món ngon miền bắc, món ngon miền trung, món ngon miền nam, ẩm thực miền tây, đặc sản vùng miền việt nam',
    ogImage: 'https://angigio.com/og-am-thuc-vung-mien.jpg',
    ogImageAlt: 'Ẩm Thực Vùng Miền - Tinh Hoa Ẩm Thực 3 Miền Bắc Trung Nam & Miền Tây',
  },
  about: {
    path: '/gioi-thieu',
    title: 'Giới Thiệu Hôm Nay Ăn Gì - Gợi Ý Ẩm Thực Việt | Ăn Gì Giờ',
    description: 'Khám phá câu chuyện Hôm Nay Ăn Gì (Angigio.com): Kho 160+ món ngon 3 miền, 210+ công thức chuẩn vị và AI gợi ý món trong 3 giây. Trải nghiệm ngay!',
    label: 'Giới Thiệu',
    shortLabel: 'Giới Thiệu',
    keywords: 'giới thiệu hôm nay ăn gì, câu chuyện hôm nay ăn gì, về chúng tôi, sứ mệnh ẩm thực việt nam, bạn đồng hành bữa ăn, angigio',
    ogImage: 'https://angigio.com/og-gioi-thieu.jpg',
    ogImageAlt: 'Giới Thiệu Hôm Nay Ăn Gì - Câu Chuyện Ẩm Thực Việt & Hành Trình Chọn Món Nhanh',
  },
  contact: {
    path: '/lien-he',
    title: 'Liên Hệ Hôm Nay Ăn Gì - Góp Ý, Hợp Tác | Ăn Gì Giờ',
    description: 'Kết nối đội ngũ Hôm Nay Ăn Gì qua Email, Zalo, Hotline: góp ý món ngon mới, đăng ký Quán Ngon Đề Xuất và hợp tác truyền thông toàn quốc. Liên hệ ngay!',
    label: 'Liên Hệ',
    shortLabel: 'Liên Hệ',
    keywords: 'liên hệ hôm nay ăn gì, góp ý món ngon, hợp tác nhà hàng, quảng cáo ẩm thực, đối tác ẩm thực angigio',
    ogImage: 'https://angigio.com/og-lien-he.jpg',
    ogImageAlt: 'Liên Hệ Đội Ngũ Hôm Nay Ăn Gì - Góp Ý Món Ngon & Hợp Tác Nhà Hàng Toàn Quốc',
  },
  privacy: {
    path: '/chinh-sach-bao-mat',
    title: 'Chính Sách Bảo Mật - Bảo Vệ Quyền Riêng Tư & An Toàn Dữ Liệu | Ăn Gì Giờ',
    description: 'Chính sách bảo mật minh bạch của Hôm Nay Ăn Gì: Tối giản thu thập dữ liệu, tôn trọng quyền riêng tư, an toàn khi trải nghiệm gợi ý ẩm thực và liên kết đặt món.',
    label: 'Chính Sách Bảo Mật',
    shortLabel: 'Bảo Mật',
    keywords: 'chính sách bảo mật, bảo mật hôm nay ăn gì, quyền riêng tư, an toàn thông tin angigio',
    ogImage: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&auto=format&fit=crop&q=80',
    ogImageAlt: 'Chính Sách Bảo Mật - Hôm Nay Ăn Gì',
  },
  terms: {
    path: '/dieu-khoan-su-dung',
    title: 'Điều Khoản Sử Dụng - Thỏa Thuận Người Dùng & Quy Định Dịch Vụ | Ăn Gì Giờ',
    description: 'Điều khoản sử dụng dịch vụ Hôm Nay Ăn Gì: Quy định về trải nghiệm gợi ý món ăn, bách khoa ẩm thực, tính năng liên kết đối tác và quyền sở hữu trí tuệ.',
    label: 'Điều Khoản Sử Dụng',
    shortLabel: 'Điều Khoản',
    keywords: 'điều khoản sử dụng, quy định hôm nay ăn gì, thỏa thuận dịch vụ, điều khoản angigio',
    ogImage: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&auto=format&fit=crop&q=80',
    ogImageAlt: 'Điều Khoản Sử Dụng - Hôm Nay Ăn Gì',
  },
  editorial: {
    path: '/chinh-sach-bien-tap',
    title: 'Chính Sách Biên Tập & Nội Dung Hỗ Trợ AI | Hôm Nay Ăn Gì',
    description: 'Minh bạch quy trình biên tập tại Hôm Nay Ăn Gì (angigio.com): AI chỉ hỗ trợ phác thảo, mọi bài viết đều được con người kiểm duyệt và chỉnh sửa trước khi đăng.',
    label: 'Chính Sách Biên Tập',
    shortLabel: 'Biên Tập',
    keywords: 'chính sách biên tập, quy trình kiểm duyệt nội dung, nội dung hỗ trợ ai, hôm nay ăn gì, angigio',
    ogImage: 'https://angigio.com/og-home.jpg',
    ogImageAlt: 'Chính Sách Biên Tập & Nội Dung Hỗ Trợ AI - Hôm Nay Ăn Gì',
  },
  blog: {
    path: '/blog',
    title: 'Blog Ẩm Thực - Cẩm Nang Món Ngon & Mẹo Bếp | Ăn Gì Giờ',
    description: 'Khám phá Blog Ẩm Thực chia sẻ cẩm nang nấu ăn chuẩn vị, mẹo vặt nhà bếp, gợi ý thực đơn gia đình, kiến thức dinh dưỡng và văn hóa ẩm thực Việt Nam.',
    label: 'Blog Ẩm Thực',
    shortLabel: 'Blog',
    keywords: 'blog ẩm thực, cẩm nang nấu ăn, mẹo nấu ăn ngon, văn hóa ẩm thực việt nam, kiến thức dinh dưỡng, công thức món ngon, hôm nay ăn gì',
    ogImage: 'https://angigio.com/og-blog.jpg',
    ogImageAlt: 'Blog Ẩm Thực - Cẩm Nang Món Ngon & Bí Quyết Nấu Nướng',
  },
  restaurants: {
    path: '/quan-ngon',
    title: 'Top Quán Ngon Gần Bạn - Quán Ăn Ngon 3 Miền | Ăn Gì Giờ',
    description: 'Khám phá top quán ngon gần bạn, quán ăn lâu đời và địa chỉ ẩm thực uy tín 3 miền. Đặt món nhanh qua ShopeeFood, GrabFood, BeFood kèm chỉ đường Maps.',
    label: 'Quán Ngon',
    shortLabel: 'Quán Ngon',
    keywords: 'quán ngon, quán ăn ngon, top quán ngon gần đây, địa chỉ ẩm thực, quán ngon hà nội, quán ngon sài gòn, quán ngon đà nẵng, quán ngon việt nam, đặt món shopeefood, grabfood, befood',
    ogImage: 'https://angigio.com/og-quan-ngon.jpg',
    ogImageAlt: 'Top Quán Ngon Gần Bạn - Địa Chỉ Ẩm Thực Chuẩn Vị 3 Miền',
  },
  admin: {
    path: '/admin',
    title: 'Trang Quản Trị Bài Viết & Soạn Thảo WordPress | Ăn Gì Giờ',
    description: 'Bảng điều khiển quản trị bài viết ẩm thực, soạn thảo trực quan phong cách WordPress & Word.',
    label: 'Quản Trị',
    shortLabel: 'Admin',
    keywords: 'quản trị bài viết, admin ẩm thực, soạn thảo bài viết, hôm nay ăn gì',
  },
};

/**
 * Get Discover Sub-Section from pathname
 */
export function getDiscoverSubSectionFromUrl(): DiscoverSubSection {
  if (typeof window === 'undefined') return 'region';
  const pathname = window.location.pathname.replace(/\/$/, '') || '/';
  if (pathname === '/thuc-don-moi-ngay' || pathname === '/kham-pha-am-thuc/thuc-don-moi-ngay') return 'daily';
  if (
    pathname === '/cach-nau-mon-ngon' ||
    pathname === '/kham-pha-am-thuc/cach-nau-mon-ngon' ||
    pathname.startsWith('/cach-nau-') ||
    pathname.startsWith('/cach-lam-') ||
    pathname.startsWith('/cach-nau-mon-ngon/')
  ) {
    return 'recipe';
  }
  return 'region';
}

/**
 * Get Tab from current pathname or search parameters
 */
export function getTabFromUrl(): TabType {
  if (typeof window === 'undefined') return 'tarot';

  const pathname = window.location.pathname.replace(/\/$/, '') || '/';
  
  // 1. Root / homepage MUST always take priority over blog catch-all
  if (pathname === '/') {
    // Check fallback query param ?tab=
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    if (tabParam === 'admin' || tabParam === 'quan-tri') return 'admin';
    if (tabParam === 'vong-quay' || tabParam === 'wheel') return 'wheel';
    if (tabParam === 'lich-an-theo-tuan' || tabParam === 'mon-ngon/lich-an-theo-tuan' || tabParam === 'len-lich-an' || tabParam === 'planner' || tabParam === 'lich-an' || tabParam === 'thuc-don-tuan') return 'planner';
    if (tabParam === 'ai-goi-y-mon-an' || tabParam === 'ai' || tabParam === 'tro-ly-ai' || tabParam === 'goi-y-mon') return 'ai';
    if (tabParam === 'quan-ngon' || tabParam === 'restaurants' || tabParam === 'dia-diem') return 'restaurants';
    if (tabParam === 'mon-ngon' || tabParam === 'catalog') return 'catalog';
    if (tabParam === 'do-uong-an-vat' || tabParam === 'tra-sua-an-vat' || tabParam === 'snacks' || tabParam === 'do-uong' || tabParam === 'tra-sua' || tabParam === 'an-vat') return 'snacks';
    if (tabParam === 'am-thuc-vung-mien' || tabParam === 'thuc-don-moi-ngay' || tabParam === 'cach-nau-mon-ngon' || tabParam === 'kham-pha-am-thuc' || tabParam === 'kham-pha' || tabParam === 'discover' || tabParam === 'cam-nang') return 'discover';
    if (tabParam === 'gioi-thieu' || tabParam === 'about') return 'about';
    if (tabParam === 'lien-he' || tabParam === 'contact') return 'contact';
    if (tabParam === 'chinh-sach-bao-mat' || tabParam === 'privacy' || tabParam === 'bao-mat') return 'privacy';
    if (tabParam === 'dieu-khoan-su-dung' || tabParam === 'terms' || tabParam === 'dieu-khoan') return 'terms';
    if (tabParam === 'chinh-sach-bien-tap' || tabParam === 'editorial' || tabParam === 'bien-tap') return 'editorial';
    if (tabParam === 'blog') return 'blog';
    return 'tarot';
  }

  if (pathname === '/vong-quay') return 'wheel';
  if (pathname === '/lich-an-theo-tuan' || pathname === '/mon-ngon/lich-an-theo-tuan' || pathname === '/len-lich-an' || pathname === '/lich-an' || pathname === '/thuc-don-tuan' || pathname === '/meal-planner') return 'planner';
  if (pathname === '/ai-goi-y-mon-an') return 'ai';
  if (pathname === '/mon-ngon') return 'catalog';
  if (pathname === '/tra-sua-an-vat' || pathname === '/tra-sua' || pathname === '/an-vat' || pathname === '/do-uong-an-vat') return 'snacks';
  if (
    pathname === '/blog' ||
    pathname.startsWith('/blog/') ||
    isBlogPostSlug(pathname)
  ) return 'blog';
  if (
    pathname === '/am-thuc-vung-mien' ||
    pathname === '/thuc-don-moi-ngay' ||
    pathname === '/cach-nau-mon-ngon' ||
    pathname === '/kham-pha-am-thuc' ||
    pathname.startsWith('/kham-pha-am-thuc/') ||
    pathname === '/kham-pha' ||
    pathname === '/cam-nang' ||
    pathname === '/cam-nang-am-thuc' ||
    (pathname.startsWith('/am-thuc-') && isRegionPath(pathname)) ||
    ((pathname.startsWith('/cach-nau-') || pathname.startsWith('/cach-lam-')) &&
      Boolean(findDishByRecipeSlug(pathname, INITIAL_DISHES)))
  ) return 'discover';
  if (pathname === '/gioi-thieu' || pathname === '/about') return 'about';
  if (pathname === '/lien-he' || pathname === '/contact') return 'contact';
  if (pathname === '/chinh-sach-bao-mat' || pathname === '/privacy' || pathname === '/bao-mat') return 'privacy';
  if (pathname === '/dieu-khoan-su-dung' || pathname === '/terms' || pathname === '/dieu-khoan') return 'terms';
  if (pathname === '/chinh-sach-bien-tap' || pathname === '/editorial' || pathname === '/bien-tap') return 'editorial';
  if (pathname === '/admin' || pathname === '/quan-tri' || pathname.startsWith('/admin/')) return 'admin';
  if (pathname === '/quan-ngon' || pathname === '/quan-ngon-gan-ban' || pathname === '/dia-diem-an-uong' || pathname === '/nha-hang-quan-an') return 'restaurants';

  // Any non-root path that isn't a known system route is a blog post (including newly created admin posts)
  return 'blog';
}

/**
 * Helper to set or create a meta tag
 */
function setOrCreateMeta(selector: string, attributeName: 'name' | 'property', attributeValue: string, content: string): void {
  let el = document.querySelector(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attributeName, attributeValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

/**
 * Apply metadata to DOM tags
 */
function applyMetaToDOM(meta: TabMeta): void {
  if (typeof document === 'undefined') return;

  const fullUrl = 'https://angigio.com' + meta.path;
  const image = meta.ogImage || DEFAULT_OG_IMAGE;
  const imageAlt = meta.ogImageAlt || meta.title;

  // 1. Title & meta[name="title"]
  document.title = meta.title;
  setOrCreateMeta('meta[name="title"]', 'name', 'title', meta.title);

  // 2. Meta description & keywords
  setOrCreateMeta('meta[name="description"]', 'name', 'description', meta.description);
  if (meta.keywords) {
    setOrCreateMeta('meta[name="keywords"]', 'name', 'keywords', meta.keywords);
  }

  // 3. Open Graph
  setOrCreateMeta('meta[property="og:type"]', 'property', 'og:type', 'website');
  document
    .querySelectorAll('meta[property^="article:"]')
    .forEach((node) => node.remove());
  setOrCreateMeta('meta[property="og:site_name"]', 'property', 'og:site_name', 'Hôm Nay Ăn Gì');
  setOrCreateMeta('meta[property="og:locale"]', 'property', 'og:locale', 'vi_VN');
  setOrCreateMeta('meta[property="og:title"]', 'property', 'og:title', meta.title);
  setOrCreateMeta('meta[property="og:description"]', 'property', 'og:description', meta.description);
  setOrCreateMeta('meta[property="og:url"]', 'property', 'og:url', fullUrl);
  setOrCreateMeta('meta[property="og:image"]', 'property', 'og:image', image);
  setOrCreateMeta('meta[property="og:image:width"]', 'property', 'og:image:width', '1200');
  setOrCreateMeta('meta[property="og:image:height"]', 'property', 'og:image:height', '630');
  setOrCreateMeta('meta[property="og:image:alt"]', 'property', 'og:image:alt', imageAlt);

  // 4. Twitter Cards
  setOrCreateMeta('meta[name="twitter:card"]', 'name', 'twitter:card', 'summary_large_image');
  setOrCreateMeta('meta[name="twitter:title"]', 'name', 'twitter:title', meta.title);
  setOrCreateMeta('meta[name="twitter:description"]', 'name', 'twitter:description', meta.description);
  setOrCreateMeta('meta[name="twitter:url"]', 'name', 'twitter:url', fullUrl);
  setOrCreateMeta('meta[name="twitter:image"]', 'name', 'twitter:image', image);
  setOrCreateMeta('meta[name="twitter:image:alt"]', 'name', 'twitter:image:alt', imageAlt);

  // 5. Image src link & Canonical link
  let imageSrc = document.querySelector('link[rel="image_src"]');
  if (!imageSrc) {
    imageSrc = document.createElement('link');
    imageSrc.setAttribute('rel', 'image_src');
    document.head.appendChild(imageSrc);
  }
  imageSrc.setAttribute('href', image);

  let canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', fullUrl);
}

/**
 * Set or remove rel="prev" / rel="next" pagination links in <head>
 */
export function setBlogPaginationHeadLinks(prevUrl: string | null, nextUrl: string | null): void {
  if (typeof document === 'undefined') return;
  const updateRel = (rel: 'prev' | 'next', href: string | null) => {
    const existing = document.querySelector(`link[rel="${rel}"]`);
    if (href) {
      if (existing) {
        existing.setAttribute('href', href);
      } else {
        const el = document.createElement('link');
        el.setAttribute('rel', rel);
        el.setAttribute('href', href);
        document.head.appendChild(el);
      }
    } else if (existing) {
      existing.remove();
    }
  };
  updateRel('prev', prevUrl);
  updateRel('next', nextUrl);
}

/**
 * Update document title, meta tags, and canonical link for SEO on tab change
 */
export function updateTabSEO(tab: TabType): void {
  if (typeof document === 'undefined') return;

  if (tab !== 'blog') {
    setBlogPaginationHeadLinks(null, null);
  }

  if (tab === 'discover') {
    const currentPath =
      typeof window !== 'undefined' ? window.location.pathname.replace(/\/$/, '') || '/' : '/';
    const isIndividualRecipePath =
      currentPath !== '/cach-nau-mon-ngon' &&
      (currentPath.startsWith('/cach-nau-') ||
        currentPath.startsWith('/cach-lam-') ||
        currentPath.startsWith('/cach-nau-mon-ngon/'));
    if (isIndividualRecipePath) {
      return;
    }

    const sub = getDiscoverSubSectionFromUrl();
    const subMeta = DISCOVER_SUB_CONFIG[sub];
    if (subMeta) {
      applyMetaToDOM(subMeta);
      return;
    }
  }

  const meta = TAB_CONFIG[tab];
  if (!meta) return;

  if (tab === 'blog' && typeof window !== 'undefined') {
    const currentPath = window.location.pathname.replace(/\/$/, '') || '/';
    const catCfg = getBlogCategoryHubFromUrl();
    if (catCfg) {
      const params = new URLSearchParams(window.location.search);
      const parsedPage = parseInt(params.get('page') || '1', 10);
      const pageNum = Number.isFinite(parsedPage) && parsedPage > 1 ? parsedPage : 1;
      applyMetaToDOM({
        path: pageNum > 1 ? `${catCfg.path}?page=${pageNum}` : catCfg.path,
        title: pageNum > 1 ? `${catCfg.name} - Trang ${pageNum} | Blog Ăn Gì Giờ` : catCfg.seoTitle,
        description: pageNum > 1 ? `Trang ${pageNum} - ${catCfg.seoDescription}` : catCfg.seoDescription,
        label: catCfg.name,
        shortLabel: catCfg.name,
        keywords: catCfg.keywords,
        ogImage: 'https://angigio.com/og-blog.jpg',
        ogImageAlt: `${catCfg.name} - Blog Ẩm Thực Hôm Nay Ăn Gì`,
      });
      return;
    }
    if (currentPath !== '/blog' && currentPath !== '/') {
      return;
    }
    if (currentPath === '/blog') {
      const params = new URLSearchParams(window.location.search);
      const parsedPage = parseInt(params.get('page') || '1', 10);
      const pageNum = Number.isFinite(parsedPage) && parsedPage > 1 ? parsedPage : 1;
      if (pageNum > 1) {
        applyMetaToDOM({
          ...meta,
          path: `/blog?page=${pageNum}`,
          title: `Blog Ẩm Thực - Trang ${pageNum} | Ăn Gì Giờ`,
          description: `Trang ${pageNum} - ${meta.description}`,
        });
        return;
      }
    }
  }

  applyMetaToDOM(meta);
}

/**
 * Update document title, meta tags, and canonical link specifically for Discover Sub-Section
 */
export function updateDiscoverSubSEO(sub: DiscoverSubSection): void {
  const meta = DISCOVER_SUB_CONFIG[sub];
  if (meta) {
    applyMetaToDOM(meta);
  }
}

/**
 * Update document title, meta tags, and canonical link specifically for Regional Cuisine
 */
export function updateRegionSEO(regionId: RegionId): void {
  if (typeof document === 'undefined') return;
  const region = getRegionById(regionId);
  if (!region) return;

  const image =
    regionId === 'bac'
      ? 'https://angigio.com/og-am-thuc-mien-bac.jpg'
      : regionId === 'trung'
      ? 'https://angigio.com/og-am-thuc-mien-trung.jpg'
      : regionId === 'nam'
      ? 'https://angigio.com/og-am-thuc-mien-nam.jpg'
      : 'https://angigio.com/og-am-thuc-mien-tay.jpg';

  applyMetaToDOM({
    path: region.path,
    title: region.metaTitle,
    description: region.metaDescription,
    label: region.name,
    shortLabel: region.name,
    keywords: `${region.name.toLowerCase()}, món ngon ${region.name.toLowerCase()}, đặc sản ${region.name.toLowerCase()}`,
    ogImage: image,
    ogImageAlt: `${region.name} - ${region.title}`,
  });
}

/**
 * Update document title, meta tags, and canonical link specifically for Recipe Article
 */
export async function updateRecipeArticleSEO(dish: Dish, recipe?: DishRecipe): Promise<void> {
  if (typeof document === 'undefined') return;
  const { getRecipePath, getRecipeArticleTitle, formatRecipeSeoTitle } = await import('../data/recipeSlugs');
  const recipePath = getRecipePath(dish);
  const articleTitle = getRecipeArticleTitle(dish, recipe);
  const title = formatRecipeSeoTitle(articleTitle);
  const description =
    recipe?.description ||
    dish.description ||
    `Hướng dẫn chi tiết ${articleTitle.toLowerCase()}. Công thức định lượng nguyên liệu chuẩn xác, các bước nấu đơn giản và mẹo bí quyết giúp món ăn thơm ngon chuẩn vị.`;
  const image = dish.image?.startsWith('http') ? dish.image : `https://angigio.com${dish.image}`;

  const baseName = (dish.vietnameseName || dish.name).toLowerCase();
  const isMakeRoute = dish.category === 'pizza_pasta' || recipePath.startsWith('/cach-lam-');
  const keywords = Array.from(
    new Set([
      articleTitle.toLowerCase(),
      isMakeRoute ? `cách làm ${baseName}` : `cách nấu ${baseName}`,
      `công thức ${baseName}`,
      isMakeRoute ? `hướng dẫn làm ${baseName}` : `hướng dẫn nấu ${baseName}`,
      'món ngon mỗi ngày',
    ])
  ).join(', ');

  applyMetaToDOM({
    path: recipePath,
    title,
    description,
    label: dish.name,
    shortLabel: dish.name,
    keywords,
    ogImage: image,
    ogImageAlt: articleTitle,
  });
}
