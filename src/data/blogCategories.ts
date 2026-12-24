export type BlogCategoryName =
  | 'Quán Cafe'
  | 'Quán Ăn'
  | 'Quán Nhậu'
  | 'Gợi Ý Thực Đơn'
  | 'Bí Quyết Nấu Ăn'
  | 'Mẹo Nhà Bếp'
  | 'Văn Hóa Ẩm Thực'
  | 'Dinh Dưỡng & Sức Khỏe';

export interface BlogCategoryConfig {
  name: BlogCategoryName;
  slug: string;
  path: string;
  coverImage: string;
  seoTitle: string;
  h1: string;
  seoDescription: string;
  keywords: string;
  intro: string;
}

export const BLOG_CATEGORY_CONFIGS: readonly BlogCategoryConfig[] = [
  {
    name: 'Quán Cafe',
    slug: 'quan-cafe',
    path: '/blog/quan-cafe',
    coverImage: '/images/review-cafe-quan-1-dep-chill.jpg',
    seoTitle: 'Quán Cafe Đẹp & View Chill TP.HCM | Ăn Gì Giờ',
    h1: 'Quán Cafe Đẹp, View Chill & Góc Làm Việc Đáng Thử',
    seoDescription:
      'Tổng hợp review quán cafe đẹp, view chill, sân vườn và góc làm việc yên tĩnh theo từng quận tại TP.HCM, kèm địa chỉ, giờ mở cửa và giá tham khảo.',
    keywords:
      'quán cafe đẹp, quán cafe chill, review quán cafe sài gòn, quán cafe sân vườn, quán cafe làm việc yên tĩnh, hôm nay ăn gì',
    intro:
      'Tuyển tập đánh giá các quán cafe đẹp, view chill, không gian sân vườn xanh mát và quán cà phê làm việc yên tĩnh khắp các quận TP.HCM kèm địa chỉ, giờ mở cửa và giá tham khảo.',
  },
  {
    name: 'Quán Ăn',
    slug: 'quan-an',
    path: '/blog/quan-an',
    coverImage: '/images/com_tam_suon_bi_cha.jpg',
    seoTitle: 'Quán Ăn Ngon Đáng Thử & Review Thực Tế | Ăn Gì Giờ',
    h1: 'Review Quán Ăn Ngon, Địa Chỉ Ăn Uống Đáng Trải Nghiệm',
    seoDescription:
      'Khám phá các quán ăn ngon, quán ăn gia đình và địa chỉ ăn uống chuẩn vị được đánh giá chi tiết theo khu vực, kèm giá tham khảo và gợi ý món đặc sắc.',
    keywords:
      'quán ăn ngon, review quán ăn, địa chỉ ăn uống ngon, quán ăn gia đình, quán ngon sài gòn, hôm nay ăn gì',
    intro:
      'Tổng hợp địa chỉ quán ăn ngon từ bình dân đến quán ăn gia đình ấm cúng, đánh giá thực tế món đặc sắc, không gian và mức giá tham khảo.',
  },
  {
    name: 'Quán Nhậu',
    slug: 'quan-nhau',
    path: '/blog/quan-nhau',
    coverImage: '/images/bo_to_nuong_ngoi.jpg',
    seoTitle: 'Quán Nhậu Ngon, Mồi Bén & Chill Hội Bạn | Ăn Gì Giờ',
    h1: 'Quán Nhậu Ngon, Mồi Bén & Không Gian Tụ Họp Đáng Ghé',
    seoDescription:
      'Gợi ý các quán nhậu ngon, quán nướng lẩu vỉa hè đến sân vườn thoáng mát cho hội bạn tụ họp, kèm thực đơn mồi bén, giá tham khảo và giờ mở cửa.',
    keywords:
      'quán nhậu ngon, review quán nhậu, quán nhậu chill, mồi nhậu ngon, quán nhậu bình dân, quán nướng lẩu',
    intro:
      'Danh sách quán nhậu ngon, mồi bén, không gian vỉa hè bình dân đến sân vườn thoáng mát phù hợp tụ họp bạn bè và đồng nghiệp cuối tuần.',
  },
  {
    name: 'Gợi Ý Thực Đơn',
    slug: 'goi-y-thuc-don',
    path: '/blog/goi-y-thuc-don',
    coverImage: '/images/mam_com_gia_dinh_moi.jpg',
    seoTitle: 'Gợi Ý Thực Đơn & Mâm Cơm Hàng Ngày | Ăn Gì Giờ',
    h1: 'Gợi Ý Thực Đơn Hàng Ngày & Mâm Cơm Gia Đình Đủ Chất',
    seoDescription:
      'Tổng hợp gợi ý thực đơn ăn trưa, bữa tối, mâm cơm gia đình tiết kiệm và thực đơn cuối tuần đa dạng giúp bạn hết băn khoăn hôm nay ăn gì.',
    keywords:
      'gợi ý thực đơn, hôm nay ăn gì, mâm cơm gia đình, thực đơn hàng ngày, bữa cơm ngon tiết kiệm',
    intro:
      'Giải quyết nhanh câu hỏi hôm nay ăn gì với hàng loạt gợi ý thực đơn trưa, tối, mâm cơm 4 người đủ dinh dưỡng và bữa ăn tiết kiệm dễ làm mỗi ngày.',
  },
  {
    name: 'Bí Quyết Nấu Ăn',
    slug: 'bi-quyet-nau-an',
    path: '/blog/bi-quyet-nau-an',
    coverImage: '/images/suon_heo_rim_man_ngot.jpg',
    seoTitle: 'Bí Quyết Nấu Ăn & Công Thức Món Ngon | Ăn Gì Giờ',
    h1: 'Bí Quyết Nấu Ăn Ngon & Công Thức Chế Biến Tại Nhà',
    seoDescription:
      'Chia sẻ công thức chế biến món ngon từ thịt heo, gà, bò, cá, trứng và bí quyết nấu ăn chuẩn vị đậm đà, dễ làm ngay tại gian bếp gia đình.',
    keywords:
      'bí quyết nấu ăn, công thức nấu ăn ngon, món ngon mỗi ngày, cách chế biến món ăn, nấu ăn tại nhà',
    intro:
      'Tổng hợp công thức và bí quyết biến tấu đa dạng từ các nguyên liệu quen thuộc như thịt heo, thịt gà, bò, cá, trứng cho bữa cơm gia đình thêm đưa cơm.',
  },
  {
    name: 'Mẹo Nhà Bếp',
    slug: 'meo-nha-bep',
    path: '/blog/meo-nha-bep',
    coverImage: '/images/meo-khu-mui-hoi-thit-heo.jpg',
    seoTitle: 'Mẹo Vặt Nhà Bếp & Cách Sơ Chế Sạch Ngon | Ăn Gì Giờ',
    h1: 'Mẹo Vặt Nhà Bếp, Sơ Chế & Bảo Quản Thực Phẩm Chuẩn',
    seoDescription:
      'Tuyển tập mẹo vặt nhà bếp hữu ích: cách sơ chế khử mùi hôi thịt cá, mẹo luộc thịt rau giòn ngon và cách bảo quản thực phẩm tươi lâu.',
    keywords:
      'mẹo nhà bếp, mẹo vặt nấu ăn, cách sơ chế thực phẩm, khử mùi hôi thịt heo, bảo quản thực phẩm',
    intro:
      'Những mẹo nhỏ nhưng cực kỳ hiệu quả giúp sơ chế sạch mùi, giữ trọn hương vị giòn ngọt và bảo quản thực phẩm an toàn trong gian bếp gia đình.',
  },
  {
    name: 'Văn Hóa Ẩm Thực',
    slug: 'van-hoa-am-thuc',
    path: '/blog/van-hoa-am-thuc',
    coverImage: '/images/pho_bo_tai_lan.jpg',
    seoTitle: 'Văn Hóa Ẩm Thực & Đặc Sản Vùng Miền | Ăn Gì Giờ',
    h1: 'Văn Hóa Ẩm Thực Việt Nam & Câu Chuyện Món Ngon',
    seoDescription:
      'Khám phá nét đẹp văn hóa ẩm thực Việt Nam, nguồn gốc món ăn truyền thống và những trải nghiệm ẩm thực đặc sắc khắp ba miền Bắc Trung Nam.',
    keywords:
      'văn hóa ẩm thực, ẩm thực việt nam, đặc sản vùng miền, món ăn truyền thống',
    intro:
      'Khám phá chiều sâu văn hóa ẩm thực, phong vị đặc trưng vùng miền và những câu chuyện thú vị đằng sau từng món ăn quen thuộc.',
  },
  {
    name: 'Dinh Dưỡng & Sức Khỏe',
    slug: 'dinh-duong-suc-khoe',
    path: '/blog/dinh-duong-suc-khoe',
    coverImage: '/images/salad_bo_trung_long_dao.jpg',
    seoTitle: 'Dinh Dưỡng & Sức Khỏe Ăn Uống Lành Mạnh | Ăn Gì Giờ',
    h1: 'Kiến Thức Dinh Dưỡng & Ăn Uống Lành Mạnh Mỗi Ngày',
    seoDescription:
      'Tìm hiểu kiến thức dinh dưỡng, cách cân bằng dưỡng chất trong bữa ăn hằng ngày và thực đơn ăn uống khoa học tốt cho sức khỏe cả gia đình.',
    keywords:
      'dinh dưỡng, sức khỏe ăn uống, thực đơn lành mạnh, cân bằng dinh dưỡng gia đình',
    intro:
      'Kiến thức dinh dưỡng thiết thực giúp cân đối nhóm chất, lựa chọn thực phẩm lành mạnh và xây dựng thói quen ăn uống khoa học cho cả nhà.',
  },
] as const;

export const BLOG_CATEGORY_BY_SLUG: Record<string, BlogCategoryConfig> = Object.fromEntries(
  BLOG_CATEGORY_CONFIGS.map((cfg) => [cfg.slug, cfg])
);

export const BLOG_CATEGORY_BY_NAME: Record<string, BlogCategoryConfig> = Object.fromEntries(
  BLOG_CATEGORY_CONFIGS.map((cfg) => [cfg.name, cfg])
);

export const BLOG_CATEGORY_SLUGS = new Set(BLOG_CATEGORY_CONFIGS.map((c) => c.slug));

const CATEGORY_ALIAS_MAP: Record<string, BlogCategoryName> = {
  'quán cafe': 'Quán Cafe',
  'quan cafe': 'Quán Cafe',
  'quán cà phê': 'Quán Cafe',
  'quan ca phe': 'Quán Cafe',
  'cafe': 'Quán Cafe',
  'quán ăn': 'Quán Ăn',
  'quan an': 'Quán Ăn',
  'quán ăn ngon': 'Quán Ăn',
  'quán nhậu': 'Quán Nhậu',
  'quan nhau': 'Quán Nhậu',
  'gợi ý thực đơn': 'Gợi Ý Thực Đơn',
  'goi y thuc don': 'Gợi Ý Thực Đơn',
  'bí quyết nấu ăn': 'Bí Quyết Nấu Ăn',
  'bi quyet nau an': 'Bí Quyết Nấu Ăn',
  'mẹo nhà bếp': 'Mẹo Nhà Bếp',
  'meo nha bep': 'Mẹo Nhà Bếp',
  'văn hóa ẩm thực': 'Văn Hóa Ẩm Thực',
  'van hoa am thuc': 'Văn Hóa Ẩm Thực',
  'dinh dưỡng & sức khỏe': 'Dinh Dưỡng & Sức Khỏe',
  'dinh duong & suc khoe': 'Dinh Dưỡng & Sức Khỏe',
  'dinh dưỡng': 'Dinh Dưỡng & Sức Khỏe',
};

export function getBlogCategoryBySlug(rawSlugOrPath: string): BlogCategoryConfig | null {
  const cleaned = String(rawSlugOrPath || '')
    .toLowerCase()
    .trim()
    .replace(/^\/?blog\//i, '')
    .replace(/^\/+|\/+$/g, '');
  if (!cleaned) return null;
  return BLOG_CATEGORY_BY_SLUG[cleaned] || null;
}

export function getBlogCategoryByName(rawName: string): BlogCategoryConfig | null {
  const trimmed = String(rawName || '').trim();
  if (!trimmed) return null;
  if (BLOG_CATEGORY_BY_NAME[trimmed]) return BLOG_CATEGORY_BY_NAME[trimmed];
  const alias = CATEGORY_ALIAS_MAP[trimmed.toLowerCase()];
  return alias ? BLOG_CATEGORY_BY_NAME[alias] : null;
}

export function getBlogCategoryPath(rawName: string): string {
  const cfg = getBlogCategoryByName(rawName);
  return cfg ? cfg.path : '/blog';
}

export function isCafePostSignal(slug?: string, title?: string): boolean {
  const combined = `${String(slug || '')} ${String(title || '')}`.toLowerCase();
  return /\b(quan-cafe|quan-ca-phe|cafe|ca-phe|cà phê)\b/i.test(combined);
}

/**
 * Resolves the canonical BlogCategoryName for a post, seamlessly upgrading
 * legacy cafe review posts that were previously stored under broad buckets
 * ("Văn Hóa Ẩm Thực" / "Gợi Ý Thực Đơn") while preserving explicit admin choices.
 */
export function resolveEffectiveBlogCategory(raw: {
  slug?: string;
  id?: string;
  title?: string;
  category?: string;
  categoryExplicit?: boolean;
}): BlogCategoryName {
  const direct = getBlogCategoryByName(String(raw.category || ''));
  const resolvedName: BlogCategoryName = direct ? direct.name : 'Bí Quyết Nấu Ăn';
  if (
    !raw.categoryExplicit &&
    (resolvedName === 'Văn Hóa Ẩm Thực' || resolvedName === 'Gợi Ý Thực Đơn') &&
    isCafePostSignal(raw.slug || raw.id, raw.title)
  ) {
    return 'Quán Cafe';
  }
  return resolvedName;
}
