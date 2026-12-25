import fs from 'fs';
import path from 'path';
import { INITIAL_DISHES } from './dishes';
import { REGIONAL_CUISINES } from './regionalCuisine';
import { getDishRecipe } from './recipes';
import { getRecipeSlug, getRecipeArticleTitle, formatRecipeSeoTitle, RECIPE_SLUG_ALIASES } from './recipeSlugs';
import { INITIAL_BLOG_POSTS, BLOG_SLUG_ALIASES } from './blogPosts';
import { BLOG_CATEGORY_CONFIGS, resolveEffectiveBlogCategory } from './blogCategories';
import { formatBlogSeoTitle } from '../utils/seoHelpers';

export interface RouteSeoMeta {
  path: string;
  title: string;
  description: string;
  keywords: string;
  image: string;
  imageAlt: string;
  changefreq?: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';
  priority?: number;
  lastmod?: string;
  isArticle?: boolean;
  canonicalPath?: string;
  isAlias?: boolean;
  noIndex?: boolean;
  h1?: string;
}

export const BASE_SEO_ROUTES: Record<string, RouteSeoMeta> = {
  '/': {
    path: '/',
    title: 'Hôm Nay Ăn Gì - Tarot Ẩm Thực 12 Cung Hoàng Đạo Chuẩn Vị',
    description: 'Hôm nay Vũ Trụ mách bạn ăn gì? Trải bài Tarot ẩm thực 12 cung hoàng đạo, khám phá quẻ bói món ăn định mệnh, quay vòng chọn món ngon và đặt ship ngay.',
    keywords: 'hôm nay ăn gì, tarot ẩm thực, quẻ bói món ăn, bói bài ăn gì, 12 cung hoàng đạo, vòng quay ăn gì, trưa nay ăn gì, tối nay ăn gì, món ngon mỗi ngày, ẩm thực việt nam, gợi ý món ăn, đặt món shopeefood, grabfood, befood',
    image: 'https://angigio.com/og-home.jpg',
    imageAlt: 'Hôm Nay Ăn Gì - Tarot Ẩm Thực 12 Cung Hoàng Đạo & Gợi Ý Món Chuẩn Vị',
    priority: 1.0,
    changefreq: 'daily',
    lastmod: '2026-11-26',
  },
  '/vong-quay': {
    path: '/vong-quay',
    title: 'Vòng Quay Ăn Gì - Chọn Món Ngẫu Nhiên 3 Giây | Ăn Gì Giờ',
    h1: 'Vòng Quay Ăn Gì - Chọn Món Ngẫu Nhiên Trong 3 Giây',
    description: 'Quay vòng quay ăn gì ngẫu nhiên giúp bạn chốt món chỉ trong 3 giây. Tùy chỉnh thực đơn cơm trưa, bún phở, lẩu nướng chuẩn vị và đặt ship giao ngay!',
    keywords: 'vòng quay ăn gì, vòng quay món ăn, bánh xe món ăn, hôm nay ăn gì, trưa nay ăn gì, vòng quay may mắn, chọn món ngẫu nhiên, quyết định món ăn, đặt món shopeefood, grabfood, befood',
    image: 'https://angigio.com/og-vong-quay.jpg',
    imageAlt: 'Vòng Quay Ăn Gì - Quyết Định Bữa Ăn Nhanh 3 Giây',
    priority: 0.9,
    changefreq: 'daily',
    lastmod: '2026-12-17',
  },
  '/lich-an-theo-tuan': {
    path: '/lich-an-theo-tuan',
    title: 'Lịch Ăn Theo Tuần - Thực Đơn 7 Ngày Tiết Kiệm | Ăn Gì Giờ',
    h1: 'Lịch Ăn Theo Tuần - Thực Đơn 7 Ngày Chuẩn Ngon & Tiết Kiệm',
    description: 'Lên lịch ăn theo tuần từ Thứ 2 đến Chủ Nhật: tự động chống trùng món, tính calo & chi phí, đổi món linh hoạt cho đủ bữa sáng trưa tối chuẩn ngon.',
    keywords: 'lịch ăn theo tuần, lịch ăn tuần, thực đơn theo tuần, thực đơn 7 ngày, lên lịch ăn, thực đơn gia đình theo tuần, thực đơn giảm cân theo tuần, ăn gì hôm nay',
    image: 'https://angigio.com/og-lich-an-theo-tuan.jpg',
    imageAlt: 'Lịch Ăn Theo Tuần - Thực Đơn 7 Ngày Chuẩn Vị',
    priority: 0.95,
    changefreq: 'daily',
    lastmod: '2026-12-17',
  },
  '/ai-goi-y-mon-an': {
    path: '/ai-goi-y-mon-an',
    title: 'Trợ Lý AI Gợi Ý Món Ăn Theo Gu & Thời Tiết | Ăn Gì Giờ',
    h1: 'Trợ Lý AI Gợi Ý Món Ăn - Chọn Món Ngon Theo Gu & Đặt Ship Gần Bạn',
    description: 'Trợ lý AI gợi ý món ăn thông minh theo tâm trạng, thời tiết, ngân sách và khẩu vị của bạn. Chốt món ngon mỗi ngày trong vài giây và đặt ship gần bạn.',
    keywords: 'trợ lý ai món ăn, ai gợi ý món ăn, hôm nay ăn gì ai, gợi ý món ăn thông minh, tìm món theo thời tiết, tìm món theo tâm trạng, đặt món giao tận nơi',
    image: 'https://angigio.com/og-ai-goi-y-mon-an.jpg',
    imageAlt: 'Trợ Lý AI Gợi Ý Món Ăn Chuẩn Vị - Hôm Nay Ăn Gì',
    priority: 0.9,
    changefreq: 'daily',
    lastmod: '2026-12-17',
  },
  '/mon-ngon': {
    path: '/mon-ngon',
    title: 'Thực Đơn 160+ Món Ngon Việt Nam Đủ 3 Miền | Ăn Gì Giờ',
    h1: 'Thực Đơn 160+ Món Ngon Việt Nam Chuẩn Vị 3 Miền',
    description: 'Khám phá thực đơn 160+ món ngon Việt Nam 3 miền Bắc, Trung, Nam: cơm, bún, phở, lẩu nướng, đồ chay kèm ước tính calo, giá bán và đặt ship nhanh!',
    keywords: 'món ngon việt nam, thực đơn món ngon, 160 món ngon, món ngon 3 miền, món ăn bắc trung nam, danh sách món ngon, đặt món online, tra cứu món ăn',
    image: 'https://angigio.com/og-mon-ngon.jpg',
    imageAlt: 'Thực Đơn 160+ Món Ngon Việt Nam 3 Miền Bắc Trung Nam - Hôm Nay Ăn Gì',
    priority: 0.85,
    changefreq: 'weekly',
    lastmod: '2026-12-17',
  },
  '/do-uong-an-vat': {
    path: '/do-uong-an-vat',
    title: 'Đồ Uống & Ăn Vặt - Trà Sữa, Cà Phê Xế Chiều | Ăn Gì Giờ',
    h1: 'Đồ Uống & Ăn Vặt - Trà Sữa, Cà Phê & Món Ăn Vặt Xế Chiều',
    description: 'Khám phá 35+ đồ uống & món ăn vặt xế chiều hot trend: trà sữa trân châu, cà phê muối, trà trái cây, bánh tráng trộn, nem chua rán kèm đặt ship nhanh.',
    keywords: 'đồ uống ăn vặt, trà sữa ăn vặt, trà sữa trân châu, đồ ăn vặt, ăn vặt đường phố, trà đào cam sả, cà phê muối, bánh tráng trộn, bánh tráng nướng, ăn xế chiều',
    image: 'https://angigio.com/og-do-uong-an-vat.jpg',
    imageAlt: 'Đồ Uống & Ăn Vặt - Trà Sữa & Đồ Ăn Xế Chiều Hot Trend',
    priority: 0.9,
    changefreq: 'weekly',
    lastmod: '2026-12-17',
  },
  '/am-thuc-vung-mien': {
    path: '/am-thuc-vung-mien',
    title: 'Ẩm Thực Vùng Miền - Tinh Hoa Món Ngon 3 Miền | Ăn Gì Giờ',
    h1: 'Ẩm Thực Vùng Miền - Tinh Hoa Hương Vị 3 Miền Bắc, Trung, Nam',
    description: 'Khám phá bản đồ ẩm thực 3 miền Việt Nam: hương vị thanh tao miền Bắc, đậm đà cay nồng miền Trung, phóng khoáng miền Nam và đặc sản miền Tây sông nước.',
    keywords: 'ẩm thực vùng miền, ẩm thực 3 miền, ẩm thực việt nam, món ngon miền bắc, món ngon miền trung, món ngon miền nam, ẩm thực miền tây, đặc sản vùng miền việt nam',
    image: 'https://angigio.com/og-am-thuc-vung-mien.jpg',
    imageAlt: 'Ẩm Thực Vùng Miền - Tinh Hoa Ẩm Thực 3 Miền Bắc Trung Nam & Miền Tây',
    priority: 0.95,
    changefreq: 'daily',
    lastmod: '2026-11-26',
  },
  '/thuc-don-moi-ngay': {
    path: '/thuc-don-moi-ngay',
    title: 'Thực Đơn Mỗi Ngày - Gợi Ý Cơm Nhà Chuẩn Vị | Ăn Gì Giờ',
    h1: 'Thực Đơn Mỗi Ngày - Gợi Ý Bữa Cơm Gia Đình Chuẩn Vị & Đủ Chất',
    description: 'Gợi ý thực đơn mỗi ngày từ Thứ 2 đến Chủ Nhật: mâm cơm nhà mẹ nấu, bữa trưa văn phòng, thực đơn eat clean giảm cân và tiệc lẩu nướng cuối tuần chuẩn vị.',
    keywords: 'thực đơn mỗi ngày, thực đơn hôm nay, gợi ý thực đơn, cơm nhà mẹ nấu, thực đơn trưa văn phòng, eat clean giảm cân, thực đơn gia đình, món ngon mỗi ngày',
    image: 'https://angigio.com/og-thuc-don-moi-ngay.jpg',
    imageAlt: 'Thực Đơn Mỗi Ngày - Bữa Cơm Gia Đình Đủ Dinh Dưỡng',
    priority: 0.9,
    changefreq: 'daily',
    lastmod: '2026-12-17',
  },
  '/cach-nau-mon-ngon': {
    path: '/cach-nau-mon-ngon',
    title: 'Cách Nấu Món Ngon - 210+ Công Thức Chuẩn Vị | Ăn Gì Giờ',
    h1: 'Cách Nấu Món Ngon - Công Thức Chuẩn Xác & Bí Quyết Bếp Trưởng',
    description: 'Tổng hợp cách nấu hơn 210+ món ngon chuẩn vị gia đình Việt: định lượng nguyên liệu chi tiết, từng bước dễ làm cùng bí quyết bếp trưởng cho bữa ăn đậm đà.',
    keywords: 'cách nấu món ngon, công thức nấu ăn, hướng dẫn nấu ăn, bí quyết nấu ăn ngon, cách nấu phở, cách nấu bún bò huế, món ngon mỗi ngày, công thức chuẩn vị',
    image: 'https://angigio.com/og-cach-nau-mon-ngon.jpg',
    imageAlt: 'Cách Nấu Món Ngon - 210+ Công Thức Nấu Ăn Chuẩn Vị Gia Đình',
    priority: 0.9,
    changefreq: 'daily',
    lastmod: '2026-12-17',
  },
  '/gioi-thieu': {
    path: '/gioi-thieu',
    title: 'Giới Thiệu Hôm Nay Ăn Gì - Gợi Ý Ẩm Thực Việt | Ăn Gì Giờ',
    h1: 'Giới Thiệu Hôm Nay Ăn Gì - Nền Tảng Gợi Ý Ẩm Thực Hàng Đầu',
    description: 'Khám phá câu chuyện Hôm Nay Ăn Gì (Angigio.com): Kho 160+ món ngon 3 miền, 210+ công thức chuẩn vị và AI gợi ý món trong 3 giây. Trải nghiệm ngay!',
    keywords: 'giới thiệu hôm nay ăn gì, câu chuyện hôm nay ăn gì, về chúng tôi, sứ mệnh ẩm thực việt nam, bạn đồng hành bữa ăn, angigio',
    image: 'https://angigio.com/og-gioi-thieu.jpg',
    imageAlt: 'Giới Thiệu Hôm Nay Ăn Gì - Câu Chuyện Ẩm Thực Việt & Hành Trình Chọn Món Nhanh',
    priority: 0.8,
    changefreq: 'monthly',
    lastmod: '2026-12-17',
  },
  '/lien-he': {
    path: '/lien-he',
    title: 'Liên Hệ Hôm Nay Ăn Gì - Góp Ý, Hợp Tác | Ăn Gì Giờ',
    h1: 'Liên Hệ Đội Ngũ Hôm Nay Ăn Gì (Angigio.com)',
    description: 'Kết nối đội ngũ Hôm Nay Ăn Gì qua Email, Zalo, Hotline: góp ý món ngon mới, đăng ký Quán Ngon Đề Xuất và hợp tác truyền thông toàn quốc. Liên hệ ngay!',
    keywords: 'liên hệ hôm nay ăn gì, góp ý món ngon, hợp tác nhà hàng, quảng cáo ẩm thực, đối tác ẩm thực angigio',
    image: 'https://angigio.com/og-lien-he.jpg',
    imageAlt: 'Liên Hệ Đội Ngũ Hôm Nay Ăn Gì - Góp Ý Món Ngon & Hợp Tác Nhà Hàng Toàn Quốc',
    priority: 0.8,
    changefreq: 'monthly',
    lastmod: '2026-12-17',
  },
  '/chinh-sach-bao-mat': {
    path: '/chinh-sach-bao-mat',
    title: 'Chính Sách Bảo Mật - Bảo Vệ Quyền Riêng Tư & An Toàn Dữ Liệu | Ăn Gì Giờ',
    h1: 'Chính Sách Bảo Mật',
    description: 'Chính sách bảo mật minh bạch của Hôm Nay Ăn Gì: Tối giản thu thập dữ liệu, tôn trọng quyền riêng tư, an toàn khi trải nghiệm gợi ý ẩm thực và liên kết đặt món.',
    keywords: 'chính sách bảo mật, bảo mật hôm nay ăn gì, quyền riêng tư, an toàn thông tin angigio',
    image: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&auto=format&fit=crop&q=80',
    imageAlt: 'Chính Sách Bảo Mật - Hôm Nay Ăn Gì',
    priority: 0.6,
    changefreq: 'monthly',
    lastmod: '2026-12-06',
  },
  '/dieu-khoan-su-dung': {
    path: '/dieu-khoan-su-dung',
    title: 'Điều Khoản Sử Dụng - Thỏa Thuận Người Dùng & Quy Định Dịch Vụ | Ăn Gì Giờ',
    h1: 'Điều Khoản Sử Dụng',
    description: 'Điều khoản sử dụng dịch vụ Hôm Nay Ăn Gì: Quy định về trải nghiệm gợi ý món ăn, bách khoa ẩm thực, tính năng liên kết đối tác và quyền sở hữu trí tuệ.',
    keywords: 'điều khoản sử dụng, quy định hôm nay ăn gì, thỏa thuận dịch vụ, điều khoản angigio',
    image: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&auto=format&fit=crop&q=80',
    imageAlt: 'Điều Khoản Sử Dụng - Hôm Nay Ăn Gì',
    priority: 0.6,
    changefreq: 'monthly',
    lastmod: '2026-12-06',
  },
  '/chinh-sach-bien-tap': {
    path: '/chinh-sach-bien-tap',
    title: 'Chính Sách Biên Tập & Nội Dung Hỗ Trợ AI | Hôm Nay Ăn Gì',
    h1: 'Chính Sách Biên Tập & Nội Dung Hỗ Trợ AI',
    description: 'Minh bạch quy trình biên tập tại Hôm Nay Ăn Gì (angigio.com): AI chỉ hỗ trợ phác thảo, mọi bài viết đều được con người kiểm duyệt và chỉnh sửa trước khi đăng.',
    keywords: 'chính sách biên tập, quy trình kiểm duyệt nội dung, nội dung hỗ trợ ai, hôm nay ăn gì, angigio',
    image: 'https://angigio.com/og-home.jpg',
    imageAlt: 'Chính Sách Biên Tập & Nội Dung Hỗ Trợ AI - Hôm Nay Ăn Gì',
    priority: 0.6,
    changefreq: 'monthly',
    lastmod: '2026-12-20',
  },
  '/blog': {
    path: '/blog',
    title: 'Blog Ẩm Thực - Cẩm Nang Món Ngon & Mẹo Bếp | Ăn Gì Giờ',
    h1: 'Blog Ẩm Thực - Cẩm Nang Món Ngon & Bí Quyết Nấu Nướng',
    description: 'Khám phá Blog Ẩm Thực chia sẻ cẩm nang nấu ăn chuẩn vị, mẹo vặt nhà bếp, gợi ý thực đơn gia đình, kiến thức dinh dưỡng và văn hóa ẩm thực Việt Nam.',
    keywords: 'blog ẩm thực, cẩm nang nấu ăn, mẹo nấu ăn ngon, văn hóa ẩm thực việt nam, kiến thức dinh dưỡng, công thức món ngon, hôm nay ăn gì',
    image: 'https://angigio.com/og-blog.jpg',
    imageAlt: 'Blog Ẩm Thực - Cẩm Nang Món Ngon & Bí Quyết Nấu Nướng',
    priority: 0.9,
    changefreq: 'daily',
    lastmod: '2026-12-17',
  },
  ...Object.fromEntries(
    BLOG_CATEGORY_CONFIGS.map((cat) => [
      cat.path,
      {
        path: cat.path,
        title: cat.seoTitle,
        h1: cat.h1,
        description: cat.seoDescription,
        keywords: cat.keywords,
        image: 'https://angigio.com/og-blog.jpg',
        imageAlt: `${cat.name} - Blog Ẩm Thực Hôm Nay Ăn Gì`,
        priority: 0.85,
        changefreq: 'daily' as const,
        lastmod: '2026-12-23',
      },
    ])
  ),
  '/quan-ngon': {
    path: '/quan-ngon',
    title: 'Top Quán Ngon Gần Bạn - Quán Ăn Ngon 3 Miền | Ăn Gì Giờ',
    h1: 'Top Quán Ngon Gần Bạn - Địa Chỉ Ẩm Thực Chuẩn Vị 3 Miền',
    description: 'Khám phá top quán ngon gần bạn, quán ăn lâu đời và địa chỉ ẩm thực uy tín 3 miền. Đặt món nhanh qua ShopeeFood, GrabFood, BeFood kèm chỉ đường Maps.',
    keywords: 'quán ngon, quán ăn ngon, top quán ngon gần đây, địa chỉ ẩm thực, quán ngon hà nội, quán ngon sài gòn, quán ngon đà nẵng, quán ngon việt nam, đặt món shopeefood, grabfood, befood',
    image: 'https://angigio.com/og-quan-ngon.jpg',
    imageAlt: 'Top Quán Ngon Gần Bạn - Địa Chỉ Ẩm Thực Chuẩn Vị 3 Miền',
    priority: 0.95,
    changefreq: 'daily',
    lastmod: '2026-12-17',
  },
  '/admin': {
    path: '/admin',
    title: 'Trang Quản Trị Bài Viết & Soạn Thảo WordPress | Ăn Gì Giờ',
    description: 'Bảng điều khiển quản trị bài viết ẩm thực, soạn thảo trực quan phong cách WordPress & Word.',
    keywords: 'quản trị bài viết, admin ẩm thực, soạn thảo bài viết, hôm nay ăn gì',
    image: 'https://images.unsplash.com/photo-1498837167922-ddd27525d352?w=1200&auto=format&fit=crop&q=80',
    imageAlt: 'Trang Quản Trị Hôm Nay Ăn Gì',
    priority: 0.1,
    changefreq: 'monthly',
    lastmod: '2026-10-02',
    noIndex: true,
  },
  '/quan-tri': {
    path: '/quan-tri',
    canonicalPath: '/admin',
    isAlias: true,
    noIndex: true,
    title: 'Trang Quản Trị Bài Viết & Soạn Thảo WordPress | Ăn Gì Giờ',
    description: 'Bảng điều khiển quản trị bài viết ẩm thực, soạn thảo trực quan phong cách WordPress & Word.',
    keywords: 'quản trị bài viết, admin ẩm thực, soạn thảo bài viết, hôm nay ăn gì',
    image: 'https://images.unsplash.com/photo-1498837167922-ddd27525d352?w=1200&auto=format&fit=crop&q=80',
    imageAlt: 'Trang Quản Trị Hôm Nay Ăn Gì',
    priority: 0.1,
    changefreq: 'monthly',
    lastmod: '2026-10-02',
  },
};

/**
 * Builds the complete dictionary of SEO routes dynamically:
 * - Base static routes (home, wheel, planner, ai, catalog, snacks, discovery tabs, pages)
 * - 4 Regional cuisine pages (/am-thuc-mien-bac, /am-thuc-mien-trung, /am-thuc-mien-nam, /am-thuc-mien-tay)
 * - All 211 recipe routes (/cach-nau-:id)
 * - Legacy alias routes mapped to canonical
 */
export function getAllSeoRoutes(): Record<string, RouteSeoMeta> {
  const routes: Record<string, RouteSeoMeta> = { ...BASE_SEO_ROUTES };

  // 1. Regional Cuisines
  for (const region of REGIONAL_CUISINES) {
    const image =
      region.id === 'bac'
        ? 'https://angigio.com/og-am-thuc-mien-bac.jpg'
        : region.id === 'trung'
        ? 'https://angigio.com/og-am-thuc-mien-trung.jpg'
        : region.id === 'nam'
        ? 'https://angigio.com/og-am-thuc-mien-nam.jpg'
        : 'https://angigio.com/og-am-thuc-mien-tay.jpg';

    routes[region.path] = {
      path: region.path,
      title: region.metaTitle,
      h1: `${region.name} - ${region.title}`,
      description: region.metaDescription,
      keywords: `${region.name.toLowerCase()}, món ngon ${region.name.toLowerCase()}, đặc sản ${region.name.toLowerCase()}, ẩm thực việt nam`,
      image,
      imageAlt: `${region.name} - ${region.title}`,
      priority: 0.9,
      changefreq: 'weekly',
      lastmod: '2026-12-17',
    };
  }

  // 2. All 211 Dishes & Recipes
  for (const dish of INITIAL_DISHES) {
    const recipe = getDishRecipe(dish);
    const slug = getRecipeSlug(dish);
    const path = `/${slug}`;
    const articleTitle = getRecipeArticleTitle(dish, recipe);
    const title = formatRecipeSeoTitle(articleTitle);
    const description =
      recipe?.description ||
      dish.description ||
      `Hướng dẫn chi tiết cách làm ${dish.name} thơm ngon chuẩn vị gia đình Việt Nam: Định lượng nguyên liệu chuẩn xác, các bước thực hiện dễ hiểu và mẹo bí quyết bếp trưởng.`;
    const image = dish.image?.startsWith('http') ? dish.image : dish.image;
    const baseName = (dish.vietnameseName || dish.name).toLowerCase();
    const isBakingOrWestern = dish.category === 'pizza_pasta' || slug.startsWith('cach-lam-');
    const cuisineKeyword =
      dish.category === 'pizza_pasta'
        ? 'ẩm thực ý'
        : 'ẩm thực việt nam';
    const keywords = Array.from(
      new Set([
        articleTitle.toLowerCase(),
        isBakingOrWestern ? `cách làm ${baseName}` : `cách nấu ${baseName}`,
        `công thức ${baseName}`,
        isBakingOrWestern ? `hướng dẫn làm ${baseName}` : `hướng dẫn nấu ${baseName}`,
        ...(dish.popularTags || []).map((t) => t.toLowerCase()),
        'món ngon mỗi ngày',
        cuisineKeyword,
      ])
    ).join(', ');

    routes[path] = {
      path,
      title,
      description,
      keywords,
      image,
      imageAlt: articleTitle,
      priority: 0.85,
      changefreq: 'weekly',
      lastmod:
        dish.id === 'hu-tieu-mi-hoanh-thanh'
          ? '2026-12-25'
          : dish.id === 'banh-chuoi-nuong-nuoc-cot-dua' ||
        dish.id === 'che-thap-cam-ba-mien' ||
        dish.id === 'tra-sua-tran-chau-duong-den' ||
        dish.id === 'ca-phe-muoi-hue' ||
        dish.id === 'ca-phe-sua-da-sai-gon' ||
        dish.id === 'tra-dao-cam-sa' ||
        dish.id === 'tra-sen-vang-kem-cheese' ||
        dish.id === 'tra-mang-cau-xiem' ||
        dish.id === 'sinh-to-bo-dak-lak' ||
        dish.id === 'nuoc-mia-sau-rieng' ||
        dish.id === 'nuoc-dua-xiem-tac' ||
        dish.id === 'tra-o-long-sua-nuong' ||
        dish.id === 'rau-ma-dau-xanh-sua-dua' ||
        dish.id === 'nuoc-ep-dua-hau-bac-ha' ||
        dish.id === 'tra-dau-tam-tuyet'
          ? '2026-12-14'
          : dish.id === 'kem-bo-da-lat' ||
        dish.id === 'khoai-lang-lac-pho-mai' ||
        dish.id === 'bap-xao-bo-tep-mo-hanh' ||
        dish.id === 'trung-cut-lon-xao-me' ||
        dish.id === 'banh-flan-caramen-cafe' ||
        dish.id === 'bingsu-dau-tay-tuyet' ||
        dish.id === 'ca-vien-chien-nuoc-mam' ||
        dish.id === 'xoai-non-lac-muoi-tom'
          ? '2026-12-13'
          : dish.id === 'bun-cha-gio-chay' ||
        dish.id === 'com-chay-kho-quet' ||
        dish.id === 'banh-xeo-chay' ||
        dish.id === 'lau-nam-chay' ||
        dish.id === 'banh-trang-tron-sa-te' ||
        dish.id === 'banh-trang-nuong-da-lat' ||
        dish.id === 'che-khuc-bach-thanh-mat' ||
        dish.id === 'che-buoi-an-giang' ||
        dish.id === 'tau-hu-tran-chau-duong-den' ||
        dish.id === 'nem-nuong-nha-trang-cuon'
          ? '2026-12-06'
          : dish.id === 'com-chay-suon-non-kho-tieu' ||
            dish.id === 'bun-bo-hue-chay' ||
            dish.id === 'pho-chay-nam-dui-ga' ||
            dish.id === 'bun-rieu-chay' ||
            dish.id === 'hu-tieu-chay-rau-cu'
          ? '2026-12-04'
          : dish.id === 'mi-y-bolognese' ||
            dish.id === 'mi-y-carbonara' ||
            dish.id === 'mi-y-aglio-olio' ||
            dish.id === 'mi-y-cua-sot-kem-ca' ||
            dish.id === 'lasagna-bo-dut-lo' ||
            dish.id === 'nui-xao-bo-sot-ca' ||
            dish.id === 'hamburger-bo-pho-mai'
          ? '2026-12-03'
          : dish.id === 'pizza-hai-san-pesto' ||
            dish.id === 'pizza-pepperoni' ||
            dish.id === 'pizza-4-cheese' ||
            dish.id === 'pizza-hawaiian' ||
            dish.id === 'pizza-ga-nam-bbq'
          ? '2026-11-26'
          : '2026-09-24',
      isArticle: true,
    };
  }

  // 3. Aliases (explicit RECIPE_SLUG_ALIASES + standard variant forms for every dish)
  for (const [aliasSlug, canonicalDishId] of Object.entries(RECIPE_SLUG_ALIASES)) {
    const aliasPath = `/${aliasSlug}`;
    if (!routes[aliasPath]) {
      const targetDish = INITIAL_DISHES.find((d) => d.id === canonicalDishId);
      if (targetDish) {
        const canonicalPath = `/${getRecipeSlug(targetDish)}`;
        if (routes[canonicalPath] && aliasPath !== canonicalPath) {
          routes[aliasPath] = {
            ...routes[canonicalPath],
            path: aliasPath,
            canonicalPath: canonicalPath,
            isAlias: true,
          };
        }
      }
    }
  }

  for (const dish of INITIAL_DISHES) {
    const canonicalSlug = getRecipeSlug(dish);
    const canonicalPath = `/${canonicalSlug}`;
    if (!routes[canonicalPath]) continue;
    const baseId = dish.id.replace(/^(cach-nau-|cach-lam-)/, '');
    const variantPaths = [
      `/${baseId}`,
      `/cach-nau-${baseId}`,
      `/cach-lam-${baseId}`,
    ];
    for (const variantPath of variantPaths) {
      if (variantPath !== canonicalPath && !routes[variantPath]) {
        routes[variantPath] = {
          ...routes[canonicalPath],
          path: variantPath,
          canonicalPath,
          isAlias: true,
        };
      }
    }
  }

  // 4. All Blog Posts (Combine INITIAL_BLOG_POSTS with all custom blog posts, excluding deleted posts)
  const deletedSlugs = new Set<string>();
  try {
    const deletedPath = path.join(process.cwd(), 'public', 'deleted_posts.json');
    if (fs.existsSync(deletedPath)) {
      const delData = JSON.parse(fs.readFileSync(deletedPath, 'utf-8'));
      if (Array.isArray(delData)) {
        delData.forEach((s: any) => deletedSlugs.add(String(s).toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '')));
      }
    }
  } catch {}

  const blogPostMap = new Map<string, any>();

  // Load custom posts from public/custom_blog_posts.json first
  try {
    const customPostsPath = path.join(process.cwd(), 'public', 'custom_blog_posts.json');
    if (fs.existsSync(customPostsPath)) {
      const customData = JSON.parse(fs.readFileSync(customPostsPath, 'utf-8'));
      if (Array.isArray(customData)) {
        customData.forEach((p: any) => {
          if (p && p.slug) {
            const clean = String(p.slug).toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
            const cleanId = String(p.id || '').toLowerCase().trim();
            if (!deletedSlugs.has(clean) && !deletedSlugs.has(cleanId)) {
              blogPostMap.set(p.slug, p);
            }
          }
        });
      }
    }
  } catch {
    // ignore
  }

  // Add initial blog posts if not deleted and not overridden
  INITIAL_BLOG_POSTS.forEach((p) => {
    const clean = String(p.slug).toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
    const cleanId = String(p.id || '').toLowerCase().trim();
    if (!deletedSlugs.has(clean) && !deletedSlugs.has(cleanId)) {
      const isOverridden = Array.from(blogPostMap.values()).some((cp: any) => {
        const cpSlug = (cp.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
        const cpId = (cp.id || '').toLowerCase().trim();
        const cpOldSlug = ((cp as any).oldSlug || (cp as any).previousSlug || '').toLowerCase().trim();
        return Boolean(
          (cpSlug && (cpSlug === clean || cpSlug === cleanId)) ||
          (cpId && (cpId === cleanId || cpId === clean)) ||
          (cpOldSlug && (cpOldSlug === clean || cpOldSlug === cleanId))
        );
      });
      if (!isOverridden && !blogPostMap.has(p.slug)) {
        blogPostMap.set(p.slug, p);
      }
    }
  });

  const allMergedPosts = Array.from(blogPostMap.values());

  // Helper to resolve a post's real YYYY-MM-DD modification date (no blind "today" bump)
  const resolvePostLastmod = (post: any): string => {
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
  };

  // Set noIndex dynamically on empty category hubs & compute real max lastmod per hub
  const categoryPostCounts = new Map<string, number>();
  const categoryLatestDate = new Map<string, string>();
  let blogLatestDate = '';
  for (const post of allMergedPosts) {
    if (post.noIndex) continue;
    const catName = resolveEffectiveBlogCategory(post);
    categoryPostCounts.set(catName, (categoryPostCounts.get(catName) || 0) + 1);
    const postDate = resolvePostLastmod(post);
    if (!blogLatestDate || postDate > blogLatestDate) blogLatestDate = postDate;
    const prevCat = categoryLatestDate.get(catName) || '';
    if (!prevCat || postDate > prevCat) categoryLatestDate.set(catName, postDate);
  }
  if (routes['/blog'] && blogLatestDate) {
    routes['/blog'] = { ...routes['/blog'], lastmod: blogLatestDate };
  }
  for (const cat of BLOG_CATEGORY_CONFIGS) {
    if (routes[cat.path]) {
      const catDate = categoryLatestDate.get(cat.name);
      routes[cat.path] = {
        ...routes[cat.path],
        noIndex: (categoryPostCounts.get(cat.name) || 0) === 0,
        ...(catDate ? { lastmod: catDate } : {}),
      };
    }
  }

  for (const post of allMergedPosts) {
    const postPath = `/${post.slug}`;
    const rawTags = Array.isArray(post.tags) ? post.tags.join(', ') : (post.tags || '');
    const postMeta: RouteSeoMeta = {
      path: postPath,
      title: formatBlogSeoTitle(post),
      description: (post.seoDescription && String(post.seoDescription).trim()) || post.excerpt || post.title,
      keywords: `${rawTags}, ${post.title.toLowerCase()}, blog ẩm thực, mẹo nấu ăn ngon, hôm nay ăn gì`,
      image: post.coverImage || 'https://images.unsplash.com/photo-1498837167922-ddd27525d352?w=1200&auto=format&fit=crop&q=80',
      imageAlt: post.title,
      priority: 0.85,
      changefreq: 'weekly',
      lastmod: resolvePostLastmod(post),
      isArticle: true,
      canonicalPath: postPath,
      noIndex: Boolean(post.noIndex),
    };
    routes[postPath] = postMeta;
    // Also support /blog/:slug as alias pointing to canonical postPath (never overwrite category hubs)
    if (!routes[`/blog/${post.slug}`]) {
      routes[`/blog/${post.slug}`] = {
        ...postMeta,
        path: `/blog/${post.slug}`,
        canonicalPath: postPath,
        isAlias: true,
      };
    }
  }

  // 5. Blog slug aliases pointing to canonical postPath (never overwrite active canonical post routes)
  for (const [aliasSlug, canonicalSlug] of Object.entries(BLOG_SLUG_ALIASES)) {
    const canonicalPath = `/${canonicalSlug}`;
    if (routes[canonicalPath]) {
      if (!routes[`/${aliasSlug}`]) {
        routes[`/${aliasSlug}`] = {
          ...routes[canonicalPath],
          path: `/${aliasSlug}`,
          canonicalPath: canonicalPath,
          isAlias: true,
        };
      }
      if (!routes[`/blog/${aliasSlug}`]) {
        routes[`/blog/${aliasSlug}`] = {
          ...routes[canonicalPath],
          path: `/blog/${aliasSlug}`,
          canonicalPath: canonicalPath,
          isAlias: true,
        };
      }
    }
  }

  return routes;
}
