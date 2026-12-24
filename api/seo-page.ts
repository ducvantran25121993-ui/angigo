import fs from 'node:fs';
import path from 'node:path';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

let cachedConfig: FirebaseAppletConfig | null = null;
let cachedBaseHtml: string | null = null;
let cachedBlogBaseHtml: string | null = null;
let cachedRedirectAliases: Record<string, string> | null = null;

interface SeoBlogCategoryCfg {
  name: string;
  slug: string;
  path: string;
  seoTitle: string;
  h1: string;
  seoDescription: string;
  keywords: string;
  intro: string;
}

const BLOG_CATEGORY_CONFIGS: readonly SeoBlogCategoryCfg[] = [
  {
    name: 'Quán Cafe',
    slug: 'quan-cafe',
    path: '/blog/quan-cafe',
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
    seoTitle: 'Quán Ăn Ngon Đáng Thử & Review Thực Tế | Ăn Gì Giờ',
    h1: 'Review Quán Ăn Ngon, Địa Chỉ Ăn Uống Đáng Trải Nghiệm',
    seoDescription:
      'Khám phá các quán ăn ngon, quán ăn gia đình và địa chỉ ăn uống chuẩn vị được đánh giá chi tiết theo khu vực, kèm giá tham khảo và gợi ý món đặc sắc.',
    keywords: 'quán ăn ngon, review quán ăn, địa chỉ ăn uống ngon, quán ăn gia đình, quán ngon sài gòn, hôm nay ăn gì',
    intro:
      'Tổng hợp địa chỉ quán ăn ngon từ bình dân đến quán ăn gia đình ấm cúng, đánh giá thực tế món đặc sắc, không gian và mức giá tham khảo.',
  },
  {
    name: 'Quán Nhậu',
    slug: 'quan-nhau',
    path: '/blog/quan-nhau',
    seoTitle: 'Quán Nhậu Ngon, Mồi Bén & Chill Hội Bạn | Ăn Gì Giờ',
    h1: 'Quán Nhậu Ngon, Mồi Bén & Không Gian Tụ Họp Đáng Ghé',
    seoDescription:
      'Gợi ý các quán nhậu ngon, quán nướng lẩu vỉa hè đến sân vườn thoáng mát cho hội bạn tụ họp, kèm thực đơn mồi bén, giá tham khảo và giờ mở cửa.',
    keywords: 'quán nhậu ngon, review quán nhậu, quán nhậu chill, mồi nhậu ngon, quán nhậu bình dân, quán nướng lẩu',
    intro:
      'Danh sách quán nhậu ngon, mồi bén, không gian vỉa hè bình dân đến sân vườn thoáng mát phù hợp tụ họp bạn bè và đồng nghiệp cuối tuần.',
  },
  {
    name: 'Gợi Ý Thực Đơn',
    slug: 'goi-y-thuc-don',
    path: '/blog/goi-y-thuc-don',
    seoTitle: 'Gợi Ý Thực Đơn & Mâm Cơm Hàng Ngày | Ăn Gì Giờ',
    h1: 'Gợi Ý Thực Đơn Hàng Ngày & Mâm Cơm Gia Đình Đủ Chất',
    seoDescription:
      'Tổng hợp gợi ý thực đơn ăn trưa, bữa tối, mâm cơm gia đình tiết kiệm và thực đơn cuối tuần đa dạng giúp bạn hết băn khoăn hôm nay ăn gì.',
    keywords: 'gợi ý thực đơn, hôm nay ăn gì, mâm cơm gia đình, thực đơn hàng ngày, bữa cơm ngon tiết kiệm',
    intro:
      'Giải quyết nhanh câu hỏi hôm nay ăn gì với hàng loạt gợi ý thực đơn trưa, tối, mâm cơm 4 người đủ dinh dưỡng và bữa ăn tiết kiệm dễ làm mỗi ngày.',
  },
  {
    name: 'Bí Quyết Nấu Ăn',
    slug: 'bi-quyet-nau-an',
    path: '/blog/bi-quyet-nau-an',
    seoTitle: 'Bí Quyết Nấu Ăn & Công Thức Món Ngon | Ăn Gì Giờ',
    h1: 'Bí Quyết Nấu Ăn Ngon & Công Thức Chế Biến Tại Nhà',
    seoDescription:
      'Chia sẻ công thức chế biến món ngon từ thịt heo, gà, bò, cá, trứng và bí quyết nấu ăn chuẩn vị đậm đà, dễ làm ngay tại gian bếp gia đình.',
    keywords: 'bí quyết nấu ăn, công thức nấu ăn ngon, món ngon mỗi ngày, cách chế biến món ăn, nấu ăn tại nhà',
    intro:
      'Tổng hợp công thức và bí quyết biến tấu đa dạng từ các nguyên liệu quen thuộc như thịt heo, thịt gà, bò, cá, trứng cho bữa cơm gia đình thêm đưa cơm.',
  },
  {
    name: 'Mẹo Nhà Bếp',
    slug: 'meo-nha-bep',
    path: '/blog/meo-nha-bep',
    seoTitle: 'Mẹo Vặt Nhà Bếp & Cách Sơ Chế Sạch Ngon | Ăn Gì Giờ',
    h1: 'Mẹo Vặt Nhà Bếp, Sơ Chế & Bảo Quản Thực Phẩm Chuẩn',
    seoDescription:
      'Tuyển tập mẹo vặt nhà bếp hữu ích: cách sơ chế khử mùi hôi thịt cá, mẹo luộc thịt rau giòn ngon và cách bảo quản thực phẩm tươi lâu.',
    keywords: 'mẹo nhà bếp, mẹo vặt nấu ăn, cách sơ chế thực phẩm, khử mùi hôi thịt heo, bảo quản thực phẩm',
    intro:
      'Những mẹo nhỏ nhưng cực kỳ hiệu quả giúp sơ chế sạch mùi, giữ trọn hương vị giòn ngọt và bảo quản thực phẩm an toàn trong gian bếp gia đình.',
  },
  {
    name: 'Văn Hóa Ẩm Thực',
    slug: 'van-hoa-am-thuc',
    path: '/blog/van-hoa-am-thuc',
    seoTitle: 'Văn Hóa Ẩm Thực & Đặc Sản Vùng Miền | Ăn Gì Giờ',
    h1: 'Văn Hóa Ẩm Thực Việt Nam & Câu Chuyện Món Ngon',
    seoDescription:
      'Khám phá nét đẹp văn hóa ẩm thực Việt Nam, nguồn gốc món ăn truyền thống và những trải nghiệm ẩm thực đặc sắc khắp ba miền Bắc Trung Nam.',
    keywords: 'văn hóa ẩm thực, ẩm thực việt nam, đặc sản vùng miền, món ăn truyền thống',
    intro:
      'Khám phá chiều sâu văn hóa ẩm thực, phong vị đặc trưng vùng miền và những câu chuyện thú vị đằng sau từng món ăn quen thuộc.',
  },
  {
    name: 'Dinh Dưỡng & Sức Khỏe',
    slug: 'dinh-duong-suc-khoe',
    path: '/blog/dinh-duong-suc-khoe',
    seoTitle: 'Dinh Dưỡng & Sức Khỏe Ăn Uống Lành Mạnh | Ăn Gì Giờ',
    h1: 'Kiến Thức Dinh Dưỡng & Ăn Uống Lành Mạnh Mỗi Ngày',
    seoDescription:
      'Tìm hiểu kiến thức dinh dưỡng, cách cân bằng dưỡng chất trong bữa ăn hằng ngày và thực đơn ăn uống khoa học tốt cho sức khỏe cả gia đình.',
    keywords: 'dinh dưỡng, sức khỏe ăn uống, thực đơn lành mạnh, cân bằng dinh dưỡng gia đình',
    intro:
      'Kiến thức dinh dưỡng thiết thực giúp cân đối nhóm chất, lựa chọn thực phẩm lành mạnh và xây dựng thói quen ăn uống khoa học cho cả nhà.',
  },
];

const BLOG_CATEGORY_BY_SLUG: Record<string, SeoBlogCategoryCfg> = Object.fromEntries(
  BLOG_CATEGORY_CONFIGS.map((c) => [c.slug, c])
);
const BLOG_CATEGORY_BY_NAME: Record<string, SeoBlogCategoryCfg> = Object.fromEntries(
  BLOG_CATEGORY_CONFIGS.map((c) => [c.name, c])
);
const BLOG_CATEGORY_ALIASES: Record<string, string> = {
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

function getBlogCategoryBySlug(rawSlugOrPath: string): SeoBlogCategoryCfg | null {
  const cleaned = String(rawSlugOrPath || '')
    .toLowerCase()
    .trim()
    .replace(/^\/?blog\//i, '')
    .replace(/^\/+|\/+$/g, '');
  if (!cleaned) return null;
  return BLOG_CATEGORY_BY_SLUG[cleaned] || null;
}

function getBlogCategoryByName(rawName: string): SeoBlogCategoryCfg | null {
  const trimmed = String(rawName || '').trim();
  if (!trimmed) return null;
  if (BLOG_CATEGORY_BY_NAME[trimmed]) return BLOG_CATEGORY_BY_NAME[trimmed];
  const alias = BLOG_CATEGORY_ALIASES[trimmed.toLowerCase()];
  return alias ? BLOG_CATEGORY_BY_NAME[alias] : null;
}

function resolveEffectiveBlogCategory(raw: {
  slug?: string;
  id?: string;
  title?: string;
  category?: string;
  categoryExplicit?: boolean;
}): string {
  const direct = getBlogCategoryByName(String(raw.category || ''));
  const resolved = direct ? direct.name : 'Bí Quyết Nấu Ăn';
  if (
    !raw.categoryExplicit &&
    (resolved === 'Văn Hóa Ẩm Thực' || resolved === 'Gợi Ý Thực Đơn') &&
    /\b(quan-cafe|quan-ca-phe|cafe|ca-phe|cà phê)\b/i.test(`${String(raw.slug || raw.id || '')} ${String(raw.title || '')}`)
  ) {
    return 'Quán Cafe';
  }
  return resolved;
}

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

async function getBaseHtml(req: any): Promise<string> {
  if (cachedBaseHtml) return cachedBaseHtml;
  const candidates = [
    path.join(process.cwd(), 'dist', 'index.html'),
    path.join(process.cwd(), 'index.html'),
    path.resolve('dist', 'index.html'),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        cachedBaseHtml = fs.readFileSync(p, 'utf-8');
        return cachedBaseHtml;
      }
    } catch {}
  }

  try {
    const host = req?.headers?.['x-forwarded-host'] || req?.headers?.host || 'angigio.com';
    const proto = req?.headers?.['x-forwarded-proto'] || 'https';
    const fallbackRes = await fetch(`${proto}://${host}/index.html`);
    if (fallbackRes.ok) {
      const html = await fallbackRes.text();
      if (html.includes('<div id="root">')) {
        cachedBaseHtml = html;
        return html;
      }
    }
  } catch {}

  return '<!doctype html><html lang="vi"><head><meta charset="UTF-8" /><title>Hôm Nay Ăn Gì</title></head><body><div id="root"></div></body></html>';
}

async function getBlogBaseHtml(): Promise<string | null> {
  if (cachedBlogBaseHtml) return cachedBlogBaseHtml;
  const candidates = [
    path.join(process.cwd(), 'dist', 'blog-base.html'),
    path.join(process.cwd(), 'dist', 'blog.html'),
    path.resolve('dist', 'blog-base.html'),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        cachedBlogBaseHtml = fs.readFileSync(p, 'utf-8');
        return cachedBlogBaseHtml;
      }
    } catch {}
  }
  return null;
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

function escapeHtml(unsafe: string): string {
  if (!unsafe) return '';
  return String(unsafe)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getRedirectAliases(): Record<string, string> {
  if (cachedRedirectAliases) return cachedRedirectAliases;
  const candidates = [
    path.join(process.cwd(), 'dist', 'redirect-aliases.json'),
    path.resolve('dist', 'redirect-aliases.json'),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        const parsed = JSON.parse(fs.readFileSync(p, 'utf-8'));
        if (parsed && typeof parsed === 'object') {
          cachedRedirectAliases = parsed as Record<string, string>;
          return cachedRedirectAliases;
        }
      }
    } catch {}
  }
  cachedRedirectAliases = {};
  return cachedRedirectAliases;
}

const INTERNAL_LINK_REWRITES: Record<string, string> = {
  '/mon-ngon-tu-thit-ba-chi': '/thit-ba-chi-lam-mon-gi-ngon',
  '/blog/mon-ngon-tu-thit-ba-chi': '/thit-ba-chi-lam-mon-gi-ngon',
  '/mon-ngon-tu-thit-bam': '/thit-bam-lam-mon-gi-ngon',
  '/blog/mon-ngon-tu-thit-bam': '/thit-bam-lam-mon-gi-ngon',
  '/cach-nau-com-bo-xao-can-toi': '/cach-lam-com-bo-xao-can-toi',
  '/cach-nau-kem-bo-da-lat': '/cach-lam-kem-bo-da-lat',
  '/cach-nau-khoai-lang-lac-pho-mai': '/cach-lam-khoai-lang-lac-pho-mai',
  '/cach-nau-bap-xao-bo-tep-mo-hanh': '/cach-lam-bap-xao-bo-tep-mo-hanh',
  '/cach-nau-trung-cut-lon-xao-me': '/cach-lam-trung-cut-lon-xao-me',
  '/cach-nau-banh-flan-caramen-cafe': '/cach-lam-banh-flan-caramen-cafe',
  '/cach-nau-bingsu-dau-tay-tuyet': '/cach-lam-bingsu-dau-tay-tuyet',
  '/cach-nau-xoai-non-lac-muoi-tom': '/cach-lam-xoai-non-lac-muoi-tom',
  '/cach-lam-banh-chuoi-nuong': '/cach-lam-banh-chuoi-nuong-nuoc-cot-dua',
  '/cach-nau-banh-chuoi-nuong': '/cach-lam-banh-chuoi-nuong-nuoc-cot-dua',
  '/cach-nau-banh-chuoi-nuong-nuoc-cot-dua': '/cach-lam-banh-chuoi-nuong-nuoc-cot-dua',
  '/cach-nau-che-thap-cam-ba-mien': '/cach-nau-che-thap-cam-thom-ngon',
  '/cach-lam-che-thap-cam-ba-mien': '/cach-nau-che-thap-cam-thom-ngon',
  '/cach-lam-che-thap-cam-thom-ngon': '/cach-nau-che-thap-cam-thom-ngon',
  '/cach-nau-che-thap-cam': '/cach-nau-che-thap-cam-thom-ngon',
  '/cach-lam-che-thap-cam': '/cach-nau-che-thap-cam-thom-ngon',
  '/cach-nau-tra-sua-tran-chau-duong-den': '/cach-lam-tra-sua-tran-chau-duong-den',
  '/cach-nau-tra-sua-duong-den': '/cach-lam-tra-sua-tran-chau-duong-den',
  '/cach-lam-tra-sua-duong-den': '/cach-lam-tra-sua-tran-chau-duong-den',
  '/cach-nau-ca-phe-muoi': '/cach-lam-ca-phe-muoi',
  '/cach-nau-ca-phe-muoi-hue': '/cach-lam-ca-phe-muoi',
  '/cach-lam-ca-phe-muoi-hue': '/cach-lam-ca-phe-muoi',
  '/cach-nau-ca-phe-sua-da-sai-gon': '/cach-lam-ca-phe-sua-da-thom-ngon',
  '/cach-lam-ca-phe-sua-da-sai-gon': '/cach-lam-ca-phe-sua-da-thom-ngon',
  '/cach-nau-ca-phe-sua-da-thom-ngon': '/cach-lam-ca-phe-sua-da-thom-ngon',
  '/cach-lam-ca-phe-sua-da': '/cach-lam-ca-phe-sua-da-thom-ngon',
  '/cach-nau-ca-phe-sua-da': '/cach-lam-ca-phe-sua-da-thom-ngon',
  '/cach-nau-tra-dao-cam-sa': '/cach-lam-tra-dao-cam-sa',
  '/cach-lam-tra-dao': '/cach-lam-tra-dao-cam-sa',
  '/cach-nau-tra-dao': '/cach-lam-tra-dao-cam-sa',
  '/cach-nau-tra-sen-vang-kem-cheese': '/cach-lam-tra-sen-vang-macchiato',
  '/cach-lam-tra-sen-vang-kem-cheese': '/cach-lam-tra-sen-vang-macchiato',
  '/cach-nau-tra-sen-vang-macchiato': '/cach-lam-tra-sen-vang-macchiato',
  '/cach-lam-tra-sen-vang': '/cach-lam-tra-sen-vang-macchiato',
  '/cach-nau-tra-sen-vang': '/cach-lam-tra-sen-vang-macchiato',
  '/cach-nau-tra-mang-cau-xiem': '/cach-lam-tra-mang-cau-xiem',
  '/cach-lam-tra-mang-cau': '/cach-lam-tra-mang-cau-xiem',
  '/cach-nau-tra-mang-cau': '/cach-lam-tra-mang-cau-xiem',
  '/cach-nau-sinh-to-bo-dak-lak': '/cach-lam-sinh-to-bo-thom-deo',
  '/cach-lam-sinh-to-bo-dak-lak': '/cach-lam-sinh-to-bo-thom-deo',
  '/cach-lam-sinh-to-bo': '/cach-lam-sinh-to-bo-thom-deo',
  '/cach-nau-sinh-to-bo': '/cach-lam-sinh-to-bo-thom-deo',
  '/cach-lam-sinh-to-bo-sap': '/cach-lam-sinh-to-bo-thom-deo',
  '/cach-nau-sinh-to-bo-sap': '/cach-lam-sinh-to-bo-thom-deo',
  '/cach-nau-nuoc-mia-sau-rieng': '/cach-lam-nuoc-mia-sau-rieng',
  '/cach-lam-nuoc-mia': '/cach-lam-nuoc-mia-sau-rieng',
  '/cach-nau-nuoc-mia': '/cach-lam-nuoc-mia-sau-rieng',
  '/cach-nau-nuoc-dua-xiem-tac': '/cach-lam-nuoc-dua-xiem-tac',
  '/cach-lam-nuoc-dua-tac': '/cach-lam-nuoc-dua-xiem-tac',
  '/cach-nau-nuoc-dua-tac': '/cach-lam-nuoc-dua-xiem-tac',
  '/cach-lam-nuoc-dua': '/cach-lam-nuoc-dua-xiem-tac',
  '/cach-nau-nuoc-dua': '/cach-lam-nuoc-dua-xiem-tac',
  '/cach-nau-tra-o-long-sua-nuong': '/cach-lam-tra-o-long-sieu-ngon',
  '/cach-lam-tra-o-long-sua-nuong': '/cach-lam-tra-o-long-sieu-ngon',
  '/cach-lam-tra-o-long': '/cach-lam-tra-o-long-sieu-ngon',
  '/cach-nau-tra-o-long': '/cach-lam-tra-o-long-sieu-ngon',
  '/cach-lam-tra-sua-o-long-nuong': '/cach-lam-tra-o-long-sieu-ngon',
  '/cach-nau-tra-sua-o-long-nuong': '/cach-lam-tra-o-long-sieu-ngon',
  '/cach-nau-rau-ma-dau-xanh-sua-dua': '/cach-lam-rau-ma-dau-xanh-sua-dua',
  '/cach-lam-rau-ma-dau-xanh': '/cach-lam-rau-ma-dau-xanh-sua-dua',
  '/cach-nau-rau-ma-dau-xanh': '/cach-lam-rau-ma-dau-xanh-sua-dua',
  '/cach-lam-rau-ma': '/cach-lam-rau-ma-dau-xanh-sua-dua',
  '/cach-nau-rau-ma': '/cach-lam-rau-ma-dau-xanh-sua-dua',
  '/cach-nau-nuoc-ep-dua-hau-bac-ha': '/cach-lam-nuoc-ep-dua-hau-bac-ha',
  '/cach-lam-nuoc-ep-dua-hau': '/cach-lam-nuoc-ep-dua-hau-bac-ha',
  '/cach-nau-nuoc-ep-dua-hau': '/cach-lam-nuoc-ep-dua-hau-bac-ha',
  '/nuoc-ep-dua-hau-bac-ha': '/cach-lam-nuoc-ep-dua-hau-bac-ha',
  '/nuoc-ep-dua-hau': '/cach-lam-nuoc-ep-dua-hau-bac-ha',
  '/cach-nau-tra-dau-tam-tuyet': '/cach-lam-tra-dau-tam-tuyet',
  '/cach-lam-tra-dau-tam': '/cach-lam-tra-dau-tam-tuyet',
  '/cach-nau-tra-dau-tam': '/cach-lam-tra-dau-tam-tuyet',
  '/tra-dau-tam-tuyet': '/cach-lam-tra-dau-tam-tuyet',
  '/tra-dau-tam': '/cach-lam-tra-dau-tam-tuyet',
};

function normalizeInternalHref(raw: string): string {
  const trimmed = String(raw || '').trim();
  const absMatch = trimmed.match(/^(https?:\/\/angigio\.com)(\/[^?#]*)(.*)$/i);
  if (absMatch) {
    const cleanPath = absMatch[2].replace(/\/+$/, '').toLowerCase();
    const mapped = INTERNAL_LINK_REWRITES[cleanPath];
    if (mapped) return `${absMatch[1]}${mapped}${absMatch[3] || ''}`;
  } else if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    const qIdx = trimmed.search(/[?#]/);
    const pathPart = (qIdx >= 0 ? trimmed.slice(0, qIdx) : trimmed).replace(/\/+$/, '').toLowerCase();
    const suffix = qIdx >= 0 ? trimmed.slice(qIdx) : '';
    const mapped = INTERNAL_LINK_REWRITES[pathPart];
    if (mapped) return `${mapped}${suffix}`;
  }
  return trimmed;
}

function sanitizeSafeUrl(rawUrl: string, allowDataImage = false): string {
  const trimmed = String(rawUrl || '')
    .replace(/&amp;/gi, '&')
    .trim();
  if (!trimmed) return '#';
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('vbscript:')) {
    return allowDataImage ? '' : '#';
  }
  if (lower.startsWith('data:')) {
    if (allowDataImage && /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(trimmed)) {
      return trimmed;
    }
    return allowDataImage ? '' : '#';
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return allowDataImage ? trimmed : normalizeInternalHref(trimmed);
  }
  if (
    trimmed.startsWith('#') ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('../') ||
    lower.startsWith('https://') ||
    lower.startsWith('http://')
  ) {
    return allowDataImage ? trimmed : normalizeInternalHref(trimmed);
  }
  return allowDataImage ? '' : '#';
}

function renderInlineMarkdown(text: string, fallbackAlt: string): string {
  const placeholders: string[] = [];
  let work = String(text || '');

  work = work.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_m, alt, url) => {
    const safeSrc = sanitizeSafeUrl(url, true);
    if (!safeSrc) return '';
    const safeAlt = escapeHtml(String(alt || '').trim() || fallbackAlt);
    const idx = placeholders.length;
    placeholders.push(`<img src="${escapeHtml(safeSrc)}" alt="${safeAlt}" loading="lazy" decoding="async" />`);
    return `\u0000PH_${idx}\u0000`;
  });

  work = work.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_m, label, url) => {
    const safeHref = sanitizeSafeUrl(url, false);
    const formattedLabel = escapeHtml(String(label || ''))
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');
    const idx = placeholders.length;
    placeholders.push(`<a href="${escapeHtml(safeHref)}">${formattedLabel}</a>`);
    return `\u0000PH_${idx}\u0000`;
  });

  let escaped = escapeHtml(work)
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>')
    .replace(/`([^`\n]+)`/g, '<code>$1</code>');

  return escaped.replace(/\u0000PH_(\d+)\u0000/g, (_m, idx) => placeholders[Number(idx)] || '');
}

const ALLOWED_HTML_TAGS = new Set([
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'br',
  'hr',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'ul',
  'ol',
  'li',
  'blockquote',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'figure',
  'figcaption',
  'section',
  'article',
  'aside',
  'div',
  'span',
  'code',
  'pre',
  'a',
  'img',
]);

function extractHtmlAttr(attrs: string, name: string): string | null {
  const re = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = attrs.match(re);
  if (!m) return null;
  return m[1] ?? m[2] ?? m[3] ?? '';
}

function sanitizeHtmlFragment(rawHtml: string, fallbackAlt: string): string {
  let work = String(rawHtml || '')
    .replace(/<(script|style|iframe|object|embed|form|noscript|svg|math)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|form|input|textarea|button|meta|link|base)[^>]*\/?>/gi, '')
    .replace(/^>\s+(.*)$/gm, '<blockquote>$1</blockquote>')
    .replace(/^###\s+(.*)$/gm, '<h3>$1</h3>')
    .replace(/^##\s+(.*)$/gm, '<h2>$1</h2>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, '<img src="$2" alt="$1" />')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>')
    .replace(
      /<h([1-6])\b[^>]*>(?:\s|&nbsp;|&#160;|<p\b[^>]*>(?:\s|&nbsp;|&#160;|<br\s*\/?>)*<\/p>|<div\b[^>]*>(?:\s|&nbsp;|&#160;|<br\s*\/?>)*<\/div>|<span\b[^>]*>(?:\s|&nbsp;|&#160;|<br\s*\/?>)*<\/span>|<br\s*\/?>)*<\/h\1>/gi,
      ''
    )
    .replace(/<h1(\b[^>]*)>/gi, '<h2$1>')
    .replace(/<\/h1>/gi, '</h2>');

  work = work.replace(/<\/?([a-zA-Z0-9-]+)([^>]*)>/g, (full, rawTag, attrs) => {
    const tag = String(rawTag).toLowerCase();
    const isClosing = full.startsWith('</');
    if (!ALLOWED_HTML_TAGS.has(tag)) return '';
    if (isClosing) {
      if (tag === 'br' || tag === 'hr' || tag === 'img') return '';
      return `</${tag}>`;
    }
    if (tag === 'br') return '<br />';
    if (tag === 'hr') return '<hr />';
    if (tag === 'img') {
      const src = sanitizeSafeUrl(extractHtmlAttr(attrs, 'src') || '', true);
      if (!src) return '';
      const altVal = (extractHtmlAttr(attrs, 'alt') || '').trim() || fallbackAlt;
      const titleVal = (extractHtmlAttr(attrs, 'title') || '').trim();
      const titleAttr = titleVal ? ` title="${escapeHtml(titleVal)}"` : '';
      return `<img src="${escapeHtml(src)}" alt="${escapeHtml(altVal)}"${titleAttr} loading="lazy" decoding="async" />`;
    }
    if (tag === 'a') {
      const href = sanitizeSafeUrl(extractHtmlAttr(attrs, 'href') || '', false);
      const titleVal = (extractHtmlAttr(attrs, 'title') || '').trim();
      const targetVal = (extractHtmlAttr(attrs, 'target') || '').trim();
      const relVal = (extractHtmlAttr(attrs, 'rel') || '').trim();
      let out = `<a href="${escapeHtml(href)}"`;
      if (titleVal) out += ` title="${escapeHtml(titleVal)}"`;
      if (targetVal === '_blank') {
        out += ` target="_blank" rel="${escapeHtml(relVal || 'noopener noreferrer')}"`;
      } else if (relVal) {
        out += ` rel="${escapeHtml(relVal)}"`;
      }
      return `${out}>`;
    }
    return `<${tag}>`;
  });

  return work.trim();
}

function markdownToSemanticHtml(markdown: string, fallbackAlt: string): string {
  const normalized = String(markdown || '').replace(/\u00a0/g, ' ').replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const chunks: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith(':::tip') || trimmed.startsWith(':::callout')) {
      const tipLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(':::')) {
        if (lines[i].trim()) tipLines.push(lines[i].trim());
        i++;
      }
      chunks.push(
        `<aside><p><strong>💡 Mẹo Nấu Ngon Từ Bếp Trưởng:</strong></p>${tipLines
          .map((tl) => `<p>${renderInlineMarkdown(tl, fallbackAlt)}</p>`)
          .join('')}</aside>`
      );
      continue;
    }

    if (trimmed.startsWith('|') && trimmed.includes('|')) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().includes('|')) {
        tableLines.push(lines[i].trim());
        i++;
      }
      i--;
      const parseCells = (row: string) =>
        row
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const firstCells = parseCells(tableLines[0]);
      const hasSep = tableLines.length > 1 && /^\|?(\s*[-:]+\s*\|?)+$/.test(tableLines[1]);
      const headRow = hasSep ? firstCells : [];
      const bodyRows = (hasSep ? tableLines.slice(2) : tableLines).map(parseCells);
      const thead =
        headRow.length > 0
          ? `<thead><tr>${headRow.map((h) => `<th>${renderInlineMarkdown(h, fallbackAlt)}</th>`).join('')}</tr></thead>`
          : '';
      const tbody = `<tbody>${bodyRows
        .map((r) => `<tr>${r.map((c) => `<td>${renderInlineMarkdown(c, fallbackAlt)}</td>`).join('')}</tr>`)
        .join('')}</tbody>`;
      chunks.push(`<table>${thead}${tbody}</table>`);
      continue;
    }

    if (trimmed === '---' || trimmed === '***') {
      chunks.push('<hr />');
      continue;
    }

    if (trimmed.startsWith('#### ')) {
      chunks.push(`<h4>${renderInlineMarkdown(trimmed.slice(5), fallbackAlt)}</h4>`);
      continue;
    }
    if (trimmed.startsWith('### ')) {
      chunks.push(`<h3>${renderInlineMarkdown(trimmed.slice(4), fallbackAlt)}</h3>`);
      continue;
    }
    if (trimmed.startsWith('## ')) {
      chunks.push(`<h2>${renderInlineMarkdown(trimmed.slice(3), fallbackAlt)}</h2>`);
      continue;
    }
    if (trimmed.startsWith('# ')) {
      chunks.push(`<h2>${renderInlineMarkdown(trimmed.slice(2), fallbackAlt)}</h2>`);
      continue;
    }

    if (trimmed.startsWith('> ')) {
      const bqLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        bqLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      i--;
      chunks.push(
        `<blockquote>${bqLines.map((l) => `<p>${renderInlineMarkdown(l, fallbackAlt)}</p>`).join('')}</blockquote>`
      );
      continue;
    }

    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
        i++;
      }
      i--;
      chunks.push(`<ul>${items.map((it) => `<li>${renderInlineMarkdown(it, fallbackAlt)}</li>`).join('')}</ul>`);
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      i--;
      chunks.push(`<ol>${items.map((it) => `<li>${renderInlineMarkdown(it, fallbackAlt)}</li>`).join('')}</ol>`);
      continue;
    }

    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)$/);
    if (imgMatch) {
      const safeSrc = sanitizeSafeUrl(imgMatch[2], true);
      if (safeSrc) {
        const alt = imgMatch[1].trim() || fallbackAlt;
        chunks.push(
          `<figure><img src="${escapeHtml(safeSrc)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async" />${
            imgMatch[1].trim() ? `<figcaption>${escapeHtml(imgMatch[1].trim())}</figcaption>` : ''
          }</figure>`
        );
      }
      continue;
    }

    if (/^<(?:div|table|blockquote|ul|ol|h[1-6]|p|figure|section|aside)\b/i.test(trimmed)) {
      const htmlLines = [line];
      while (i + 1 < lines.length && lines[i + 1].trim() !== '' && !lines[i + 1].trim().startsWith('#')) {
        i++;
        htmlLines.push(lines[i]);
      }
      const sanitized = sanitizeHtmlFragment(htmlLines.join('\n'), fallbackAlt);
      if (sanitized) chunks.push(sanitized);
      continue;
    }

    const pLines: string[] = [trimmed];
    while (
      i + 1 < lines.length &&
      lines[i + 1].trim() !== '' &&
      !/^(?:#{1,4}\s|>\s|[-*+]\s|\d+\.\s|---|\*\*\*|\||:::|<)/.test(lines[i + 1].trim())
    ) {
      i++;
      pLines.push(lines[i].trim());
    }
    chunks.push(`<p>${renderInlineMarkdown(pLines.join(' '), fallbackAlt)}</p>`);
  }

  return chunks.join('\n');
}

function buildFullArticleSsrHtml(
  post: Record<string, any>,
  fullImageUrl: string,
  relatedPosts?: Array<{ slug: string; title: string; category?: string }>
): string {
  const cleanTitle = String(post.title || 'Blog Ẩm Thực Hôm Nay Ăn Gì').trim();
  const desc = String(post.excerpt || '').trim();
  const hasRichHtml =
    Boolean(post.htmlContent && String(post.htmlContent).trim()) ||
    Boolean(post.content && /<[a-z][\s\S]*>/i.test(post.content) && !post.content.trim().startsWith('#'));

  const bodyHtml = hasRichHtml
    ? sanitizeHtmlFragment(String(post.htmlContent || post.content || ''), cleanTitle)
    : markdownToSemanticHtml(String(post.content || ''), cleanTitle);

  const rawImg = String(post.coverImage || '').trim();
  const showCoverImg = Boolean(rawImg && !rawImg.startsWith('data:'));
  const tags = Array.isArray(post.tags) ? post.tags.filter(Boolean) : [];
  const effectiveCategory = resolveEffectiveBlogCategory({
    slug: post.slug,
    id: post.id,
    title: cleanTitle,
    category: post.category,
    categoryExplicit: post.categoryExplicit,
  });
  const catCfg = getBlogCategoryByName(effectiveCategory);
  const metaBits = [
    catCfg
      ? `<a href="${escapeHtml(catCfg.path)}" style="color: #ea580c; font-weight: 600; text-decoration: none;">${escapeHtml(effectiveCategory)}</a>`
      : `<span>${escapeHtml(effectiveCategory)}</span>`,
    post.author?.name ? `<span>Tác giả: ${escapeHtml(post.author.name)}</span>` : '',
    post.publishDate ? `<span>${escapeHtml(post.publishDate)}</span>` : '',
    post.readTime ? `<span>${escapeHtml(post.readTime)}</span>` : '',
  ]
    .filter(Boolean)
    .join(' • ');

  const safeRelated = Array.isArray(relatedPosts)
    ? relatedPosts.filter((rp) => rp && rp.slug && rp.title).slice(0, 6)
    : [];
  const relatedHtml =
    safeRelated.length > 0
      ? `<aside aria-label="Bài viết liên quan" style="margin-top: 2rem; padding: 1.25rem; background: #fafaf9; border: 1px solid #e7e5e4; border-radius: 0.85rem;">
          <h2 style="font-size: 1.15rem; font-weight: 800; margin: 0 0 0.75rem 0; color: #0c0a09;">Bài viết cùng chủ đề nên xem</h2>
          <ul style="list-style: none; padding: 0; margin: 0; display: grid; gap: 0.5rem;">
            ${safeRelated
              .map(
                (rp) =>
                  `<li><a href="/${escapeHtml(String(rp.slug).replace(/^\//, ''))}" style="color: #ea580c; font-weight: 600; text-decoration: none;">${escapeHtml(rp.title)}</a></li>`
              )
              .join('\n            ')}
          </ul>
        </aside>`
      : '';

  return `<article id="prerender-content" style="max-width: 56rem; margin: 2rem auto; padding: 0 1rem; font-family: 'Be Vietnam Pro', system-ui, sans-serif; color: #1c1917; line-height: 1.7;">
        <nav aria-label="Breadcrumb" style="font-size: 0.85rem; color: #78716c; margin-bottom: 1rem;">
          <a href="/" style="color: #ea580c; text-decoration: none;">Trang chủ</a> &rsaquo;
          <a href="/blog" style="color: #ea580c; text-decoration: none;">Blog Ẩm Thực</a> &rsaquo;
          ${catCfg ? `<a href="${escapeHtml(catCfg.path)}" style="color: #ea580c; text-decoration: none;">${escapeHtml(effectiveCategory)}</a> &rsaquo;` : ''}
          <span>${escapeHtml(cleanTitle)}</span>
        </nav>
        <header style="margin-bottom: 1.5rem;">
          ${metaBits ? `<div style="font-size: 0.85rem; color: #78716c; margin-bottom: 0.5rem;">${metaBits}</div>` : ''}
          <h1 style="font-size: 1.85rem; font-weight: 800; line-height: 1.3; margin: 0 0 0.75rem 0; color: #0c0a09;">${escapeHtml(cleanTitle)}</h1>
          ${desc ? `<p style="color: #57534e; font-size: 1rem; line-height: 1.65; margin: 0 0 1.25rem 0;">${escapeHtml(desc)}</p>` : ''}
          ${
            showCoverImg && fullImageUrl
              ? `<figure style="margin: 0 0 1.5rem 0;"><img src="${escapeHtml(fullImageUrl)}" alt="${escapeHtml(cleanTitle)}" fetchpriority="high" decoding="async" style="width: 100%; max-height: 480px; object-fit: cover; border-radius: 1rem;" /></figure>`
              : ''
          }
        </header>
        <section class="article-body">
          ${bodyHtml}
        </section>
        ${relatedHtml}
        <footer style="margin-top: 2rem; padding-top: 1rem; border-top: 1px solid #e7e5e4; font-size: 0.9rem; color: #57534e;">
          ${tags.length > 0 ? `<p>Chủ đề: ${tags.map((t: string) => `#${escapeHtml(t)}`).join(', ')}</p>` : ''}
          <p><a href="/blog" style="color: #ea580c;">Xem thêm bài viết Blog Ẩm Thực</a> | <a href="/" style="color: #ea580c;">Gợi ý Hôm Nay Ăn Gì</a></p>
          <nav aria-label="Liên kết chân trang" style="display: flex; flex-wrap: wrap; gap: 0.5rem 1rem; margin-top: 0.5rem; font-size: 0.85rem;">
            <a href="/gioi-thieu" style="color: #57534e;">Giới Thiệu</a>
            <a href="/lien-he" style="color: #57534e;">Liên Hệ</a>
            <a href="/chinh-sach-bao-mat" style="color: #57534e;">Chính Sách Bảo Mật</a>
            <a href="/dieu-khoan-su-dung" style="color: #57534e;">Điều Khoản Sử Dụng</a>
            <a href="/chinh-sach-bien-tap" style="color: #57534e;">Chính Sách Biên Tập</a>
          </nav>
        </footer>
      </article>`;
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

function mapFirestorePost(docId: string, fields: Record<string, any>): Record<string, any> {
  const data: Record<string, any> = {};
  for (const [k, v] of Object.entries(fields || {})) {
    data[k] = decodeFirestoreValue(v);
  }
  const slug = String(data.slug || docId)
    .toLowerCase()
    .trim()
    .replace(/^\//, '')
    .replace(/\/$/, '');

  return {
    id: data.id || docId,
    slug,
    title: data.title || '',
    excerpt: data.excerpt || '',
    content: data.content || '',
    htmlContent: data.htmlContent || data.contentHtml || undefined,
    coverImage:
      data.coverImage ||
      'https://images.unsplash.com/photo-1498837167922-ddd27525d352?w=1200&auto=format&fit=crop&q=80',
    category: resolveEffectiveBlogCategory({
      slug,
      id: data.id || docId,
      title: data.title,
      category: data.category,
      categoryExplicit: data.categoryExplicit,
    }),
    categoryExplicit: Boolean(data.categoryExplicit),
    tags:
      typeof data.tags === 'string'
        ? data.tags
            .split(',')
            .map((t: string) => t.trim())
            .filter(Boolean)
        : Array.isArray(data.tags)
          ? data.tags
          : [],
    author: {
      name: data.authorName || 'Bếp Trưởng Hôm Nay Ăn Gì',
      role: data.authorRole || 'Chuyên gia Ẩm thực & Dinh dưỡng',
      avatar:
        data.authorAvatar ||
        'https://images.unsplash.com/photo-1577219491135-ce391730fb2c?w=160&auto=format&fit=crop&q=80',
    },
    publishDate: data.publishDate || '',
    readTime: data.readTime || '5 phút đọc',
    featured: Boolean(data.featured),
    relatedDishIds: Array.isArray(data.relatedDishIds) ? data.relatedDishIds : [],
    updatedAt: data.updatedAt || new Date().toISOString(),
    revision: Number(data.revision || 1),
    adminSaved: true,
    seoTitle: data.seoTitle ? String(data.seoTitle) : undefined,
    seoDescription: data.seoDescription ? String(data.seoDescription) : undefined,
    focusKeyword: data.focusKeyword ? String(data.focusKeyword) : undefined,
    noIndex: Boolean(data.noIndex),
    faqs: Array.isArray(data.faqs)
      ? data.faqs
          .filter((f: any) => f && f.question && f.answer)
          .map((f: any) => ({ question: String(f.question), answer: String(f.answer) }))
      : undefined,
  };
}

type FirestorePostLookupResult =
  | { status: 'found'; post: Record<string, any> }
  | { status: 'not_found' }
  | { status: 'unavailable' };

const KNOWN_APP_ROUTES = new Set([
  '/',
  '/vong-quay',
  '/lich-an-theo-tuan',
  '/ai-goi-y-mon-an',
  '/mon-ngon',
  '/do-uong-an-vat',
  '/am-thuc-vung-mien',
  '/thuc-don-moi-ngay',
  '/cach-nau-mon-ngon',
  '/am-thuc-mien-bac',
  '/am-thuc-mien-trung',
  '/am-thuc-mien-nam',
  '/am-thuc-mien-tay',
  '/gioi-thieu',
  '/lien-he',
  '/chinh-sach-bao-mat',
  '/dieu-khoan-su-dung',
  '/chinh-sach-bien-tap',
  '/blog',
  '/quan-ngon',
]);

const APP_ROUTE_FALLBACK_META: Record<string, { title: string; h1: string; description: string; pageType: string }> = {
  '/lien-he': {
    title: 'Liên Hệ Đội Ngũ Hôm Nay Ăn Gì - Góp Ý & Hợp Tác | Angigio.com',
    h1: 'Liên Hệ Đội Ngũ Hôm Nay Ăn Gì (Angigio.com)',
    description: 'Kết nối trực tiếp cùng đội ngũ Hôm Nay Ăn Gì (Angigio.com): Góp ý món ngon mới, đặt suất quán ngon đề xuất, hợp tác truyền thông và đối tác nhà hàng toàn quốc.',
    pageType: 'ContactPage',
  },
  '/gioi-thieu': {
    title: 'Giới Thiệu Hôm Nay Ăn Gì - Nền Tảng Gợi Ý Ẩm Thực | Angigio.com',
    h1: 'Giới Thiệu Hôm Nay Ăn Gì - Nền Tảng Gợi Ý Ẩm Thực Hàng Đầu',
    description: 'Khám phá câu chuyện Hôm Nay Ăn Gì (Angigio.com) – người bạn đồng hành giúp bạn chọn món ngon mỗi bữa nhanh chóng, chuẩn vị 3 miền.',
    pageType: 'AboutPage',
  },
  '/chinh-sach-bao-mat': {
    title: 'Chính Sách Bảo Mật - Bảo Vệ Quyền Riêng Tư & An Toàn Dữ Liệu | Ăn Gì Giờ',
    h1: 'Chính Sách Bảo Mật',
    description: 'Chính sách bảo mật minh bạch của Hôm Nay Ăn Gì: tối giản thu thập dữ liệu, tôn trọng quyền riêng tư người dùng.',
    pageType: 'WebPage',
  },
  '/dieu-khoan-su-dung': {
    title: 'Điều Khoản Sử Dụng - Thỏa Thuận Người Dùng & Quy Định Dịch Vụ | Ăn Gì Giờ',
    h1: 'Điều Khoản Sử Dụng',
    description: 'Điều khoản sử dụng dịch vụ Hôm Nay Ăn Gì: quy định trải nghiệm gợi ý món ăn, công thức và liên kết đối tác.',
    pageType: 'WebPage',
  },
  '/chinh-sach-bien-tap': {
    title: 'Chính Sách Biên Tập & Nội Dung Hỗ Trợ AI | Hôm Nay Ăn Gì',
    h1: 'Chính Sách Biên Tập & Nội Dung Hỗ Trợ AI',
    description: 'Minh bạch quy trình biên tập tại Hôm Nay Ăn Gì (angigio.com): AI chỉ hỗ trợ phác thảo, mọi bài viết đều được con người kiểm duyệt và chỉnh sửa trước khi đăng.',
    pageType: 'WebPage',
  },
  '/vong-quay': {
    title: 'Vòng Quay Ăn Gì - Chọn Món Ngẫu Nhiên 3 Giây | Ăn Gì Giờ',
    h1: 'Vòng Quay Ăn Gì - Chọn Món Ngẫu Nhiên Trong 3 Giây',
    description: 'Quay vòng quay ăn gì ngẫu nhiên giúp bạn chốt món chỉ trong 3 giây và đặt ship giao ngay.',
    pageType: 'WebPage',
  },
  '/lich-an-theo-tuan': {
    title: 'Lịch Ăn Theo Tuần - Thực Đơn 7 Ngày Tiết Kiệm | Ăn Gì Giờ',
    h1: 'Lịch Ăn Theo Tuần - Thực Đơn 7 Ngày Chuẩn Ngon & Tiết Kiệm',
    description: 'Lên lịch ăn theo tuần từ Thứ 2 đến Chủ Nhật tự động chống trùng món, tính calo và chi phí.',
    pageType: 'WebPage',
  },
  '/mon-ngon': {
    title: 'Thực Đơn 160+ Món Ngon Việt Nam Đủ 3 Miền | Ăn Gì Giờ',
    h1: 'Thực Đơn 160+ Món Ngon Việt Nam Chuẩn Vị 3 Miền',
    description: 'Khám phá thực đơn hơn 160 món ngon Việt Nam 3 miền Bắc - Trung - Nam kèm calo, mức giá và công thức nấu.',
    pageType: 'CollectionPage',
  },
  '/do-uong-an-vat': {
    title: 'Đồ Uống & Ăn Vặt - Trà Sữa, Cà Phê Xế Chiều | Ăn Gì Giờ',
    h1: 'Đồ Uống & Ăn Vặt - Trà Sữa, Cà Phê & Món Ăn Vặt Xế Chiều',
    description: 'Khám phá 35+ đồ uống và món ăn vặt xế chiều hot trend kèm đặt ship nhanh.',
    pageType: 'CollectionPage',
  },
  '/am-thuc-vung-mien': {
    title: 'Ẩm Thực Vùng Miền - Tinh Hoa Món Ngon 3 Miền | Ăn Gì Giờ',
    h1: 'Ẩm Thực Vùng Miền - Tinh Hoa Hương Vị 3 Miền Bắc, Trung, Nam',
    description: 'Khám phá bản đồ ẩm thực 3 miền Việt Nam: miền Bắc, miền Trung, miền Nam và miền Tây sông nước.',
    pageType: 'WebPage',
  },
  '/thuc-don-moi-ngay': {
    title: 'Thực Đơn Mỗi Ngày - Gợi Ý Cơm Nhà Chuẩn Vị | Ăn Gì Giờ',
    h1: 'Thực Đơn Mỗi Ngày - Gợi Ý Bữa Cơm Gia Đình Chuẩn Vị & Đủ Chất',
    description: 'Gợi ý thực đơn mỗi ngày từ Thứ 2 đến Chủ Nhật cho mâm cơm gia đình Việt.',
    pageType: 'WebPage',
  },
  '/cach-nau-mon-ngon': {
    title: 'Cách Nấu Món Ngon - 210+ Công Thức Chuẩn Vị | Ăn Gì Giờ',
    h1: 'Cách Nấu Món Ngon - Công Thức Chuẩn Xác & Bí Quyết Bếp Trưởng',
    description: 'Tổng hợp hơn 210+ công thức nấu món ngon chuẩn vị gia đình Việt chi tiết từng bước.',
    pageType: 'CollectionPage',
  },
  '/quan-ngon': {
    title: 'Top Quán Ngon Gần Bạn - Quán Ăn Ngon 3 Miền | Ăn Gì Giờ',
    h1: 'Top Quán Ngon Gần Bạn - Địa Chỉ Ẩm Thực Chuẩn Vị 3 Miền',
    description: 'Khám phá top quán ngon gần bạn tại Hà Nội, TP.HCM, Đà Nẵng, Cần Thơ.',
    pageType: 'WebPage',
  },
};

function getPrerenderedStaticHtml(normalizedRoute: string): string | null {
  if (!normalizedRoute || normalizedRoute === '/' || normalizedRoute === '/blog' || normalizedRoute === '/admin') {
    return null;
  }
  const rel = normalizedRoute.replace(/^\/+/, '').replace(/\/+$/, '');
  if (!rel || rel.includes('..') || rel.includes('\\')) return null;

  const distRoot = path.resolve(process.cwd(), 'dist');
  const candidates = [
    path.resolve(distRoot, `${rel}.html`),
    path.resolve(distRoot, rel, 'index.html'),
  ];
  for (const candidate of candidates) {
    if (!candidate.startsWith(distRoot + path.sep)) continue;
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const html = fs.readFileSync(candidate, 'utf-8');
        if (html && html.includes('<div id="root">')) {
          return html;
        }
      }
    } catch {}
  }
  return null;
}

function renderFallbackAppRouteHtml(baseHtml: string, normalizedRoute: string): string {
  const canonicalUrl = `https://angigio.com${normalizedRoute}`;
  const info = APP_ROUTE_FALLBACK_META[normalizedRoute] || {
    title: 'Hôm Nay Ăn Gì - Khám Phá Ẩm Thực Việt Nam | Angigio.com',
    h1: 'Hôm Nay Ăn Gì - Khám Phá Ẩm Thực Việt Nam',
    description: 'Nền tảng gợi ý món ngon mỗi ngày, công thức nấu ăn chuẩn vị và địa chỉ quán ngon 3 miền.',
    pageType: 'WebPage',
  };

  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': info.pageType,
        '@id': `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: info.title,
        description: info.description,
        inLanguage: 'vi-VN',
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${canonicalUrl}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Trang Chủ', item: 'https://angigio.com/' },
          { '@type': 'ListItem', position: 2, name: info.h1, item: canonicalUrl },
        ],
      },
    ],
  };

  const bodyHtml = `<main id="prerender-content" style="max-width: 58rem; margin: 2rem auto; padding: 0 1rem; font-family: 'Be Vietnam Pro', system-ui, sans-serif; color: #1c1917; line-height: 1.7;">
        <nav aria-label="Breadcrumb" style="font-size: 0.85rem; color: #78716c; margin-bottom: 1rem;">
          <a href="/" style="color: #ea580c; text-decoration: none;">Trang chủ</a> &rsaquo;
          <span>${escapeHtml(info.h1)}</span>
        </nav>
        <header style="margin-bottom: 1.5rem; padding-bottom: 1.25rem; border-bottom: 1px solid #e7e5e4;">
          <h1 style="font-size: 1.9rem; font-weight: 800; line-height: 1.3; margin: 0 0 0.75rem 0; color: #0c0a09;">${escapeHtml(info.h1)}</h1>
          <p style="color: #44403c; font-size: 1rem; margin: 0;">${escapeHtml(info.description)}</p>
        </header>
        <footer style="padding-top: 1rem; border-top: 1px solid #e7e5e4; font-size: 0.88rem; color: #57534e;">
          <nav aria-label="Liên kết chân trang" style="display: flex; flex-wrap: wrap; gap: 0.65rem 1.25rem;">
            <a href="/" style="color: #ea580c;">Trang Chủ</a>
            <a href="/cach-nau-mon-ngon" style="color: #ea580c;">Cách Nấu Món Ngon</a>
            <a href="/blog" style="color: #ea580c;">Blog Ẩm Thực</a>
            <a href="/gioi-thieu" style="color: #57534e;">Giới Thiệu</a>
            <a href="/lien-he" style="color: #57534e;">Liên Hệ</a>
            <a href="/chinh-sach-bao-mat" style="color: #57534e;">Chính Sách Bảo Mật</a>
            <a href="/dieu-khoan-su-dung" style="color: #57534e;">Điều Khoản Sử Dụng</a>
            <a href="/chinh-sach-bien-tap" style="color: #57534e;">Chính Sách Biên Tập</a>
          </nav>
        </footer>
      </main>`;

  let html = replaceHomepageGraphWithSiteIdentity(baseHtml)
    .replace(/<title>.*?<\/title>/i, `<title>${escapeXml(info.title)}</title>`)
    .replace(/<meta\s+name="title"\s+content=".*?"\s*\/?>/i, `<meta name="title" content="${escapeXml(info.title)}" />`)
    .replace(/<meta\s+name="description"\s+content=".*?"\s*\/?>/i, `<meta name="description" content="${escapeXml(info.description)}" />`)
    .replace(/<link\s+rel="canonical"\s+href=".*?"\s*\/?>/i, `<link rel="canonical" href="${canonicalUrl}" />`)
    .replace(/<meta\s+property="og:title"\s+content=".*?"\s*\/?>/i, `<meta property="og:title" content="${escapeXml(info.title)}" />`)
    .replace(/<meta\s+property="og:description"\s+content=".*?"\s*\/?>/i, `<meta property="og:description" content="${escapeXml(info.description)}" />`)
    .replace(/<meta\s+property="og:url"\s+content=".*?"\s*\/?>/i, `<meta property="og:url" content="${canonicalUrl}" />`)
    .replace(/<meta\s+name="twitter:title"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:title" content="${escapeXml(info.title)}" />`)
    .replace(/<meta\s+name="twitter:description"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:description" content="${escapeXml(info.description)}" />`)
    .replace(/<meta\s+name="twitter:url"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:url" content="${canonicalUrl}" />`)
    .replace('</head>', `    <script id="webpage-jsonld" type="application/ld+json">\n${JSON.stringify(schema, null, 2)}\n    </script>\n  </head>`);

  if (html.includes('<div id="root">')) {
    html = html.replace(/<div id="root">[\s\S]*?<\/div>/, `<div id="root">\n      ${bodyHtml}\n    </div>`);
  }
  return html;
}

function replaceHomepageGraphWithSiteIdentity(html: string): string {
  const siteIdentityGraph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': 'https://angigio.com/#organization',
        name: 'Hôm Nay Ăn Gì',
        url: 'https://angigio.com/',
        email: 'tranduc474@gmail.com',
        sameAs: [
          'https://www.facebook.com/homnayanmongigio/',
          'https://www.tiktok.com/@gocnhacuaduc',
          'https://www.pinterest.com/homnayangigio/',
          'https://www.instagram.com/homnayangigio/',
        ],
        contactPoint: {
          '@type': 'ContactPoint',
          telephone: '+84-385-522-474',
          contactType: 'customer service',
          areaServed: 'VN',
          availableLanguage: ['Vietnamese', 'vi'],
        },
        logo: {
          '@type': 'ImageObject',
          '@id': 'https://angigio.com/#logo',
          url: 'https://angigio.com/logo.png',
          width: 1024,
          height: 1024,
        },
      },
      {
        '@type': 'WebSite',
        '@id': 'https://angigio.com/#website',
        url: 'https://angigio.com/',
        name: 'Hôm Nay Ăn Gì',
        publisher: {
          '@id': 'https://angigio.com/#organization',
        },
      },
    ],
  };

  return html.replace(
    /<script(?:\s+id="home-seo-jsonld")?\s+type="application\/ld\+json">[\s\S]*?<\/script>/i,
    `<script id="site-identity-jsonld" type="application/ld+json">\n${JSON.stringify(siteIdentityGraph, null, 2)}\n    </script>`
  );
}

const SEO_WARM_CACHE_TTL_MS = 10 * 60 * 1000;
const SEO_QUOTA_COOLDOWN_MS = 15 * 60 * 1000;
const _warmSinglePostCache = new Map<string, { ts: number; result: FirestorePostLookupResult }>();
let _warmManifestCache: { ts: number; data: { ok: boolean; posts: Array<Record<string, any>>; deletedSlugs: string[] } } | null = null;
let _seoFirestoreQuotaUntil = 0;

async function fetchSinglePostFromFirestore(slug: string): Promise<FirestorePostLookupResult> {
  const cfg = getFirebaseConfig();
  if (!cfg || !slug) return { status: 'unavailable' };

  const now = Date.now();
  const cached = _warmSinglePostCache.get(slug);
  if (cached && now - cached.ts < SEO_WARM_CACHE_TTL_MS) {
    return cached.result;
  }
  if (now < _seoFirestoreQuotaUntil) {
    return { status: 'unavailable' };
  }

  const base = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents`;
  const docId = slug.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 120);
  const candidates = docId !== slug ? [docId, slug] : [docId];

  const remember = (res: FirestorePostLookupResult): FirestorePostLookupResult => {
    if (_warmSinglePostCache.size >= 250) {
      const oldestKey = _warmSinglePostCache.keys().next().value;
      if (oldestKey) _warmSinglePostCache.delete(oldestKey);
    }
    _warmSinglePostCache.set(slug, { ts: Date.now(), result: res });
    return res;
  };

  let sawNotFound = false;
  for (const id of candidates) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const url = `${base}/posts/${encodeURIComponent(id)}?key=${encodeURIComponent(cfg.apiKey)}`;
      const res = await fetch(url, { signal: controller.signal });
      if (res.status === 429 || res.status === 403) {
        _seoFirestoreQuotaUntil = Date.now() + SEO_QUOTA_COOLDOWN_MS;
        return { status: 'unavailable' };
      }
      if (res.status === 404) {
        sawNotFound = true;
        continue;
      }
      if (res.ok) {
        const json = await res.json();
        if (json?.fields) {
          const nameParts = String(json.name || '').split('/');
          const resolvedId = nameParts[nameParts.length - 1] || id;
          return remember({ status: 'found', post: mapFirestorePost(resolvedId, json.fields) });
        }
      }
    } catch {
      return { status: 'unavailable' };
    } finally {
      clearTimeout(timer);
    }
  }
  return sawNotFound ? remember({ status: 'not_found' }) : { status: 'unavailable' };
}

function formatBlogSeoTitle(post: Record<string, any> | null | undefined): string {
  const explicit = String(post?.seoTitle || '').trim();
  if (explicit) return explicit;
  const rawTitle = String(post?.title || '').trim();
  if (!rawTitle) return 'Blog Ẩm Thực | Hôm Nay Ăn Gì';
  const shortCandidate = `${rawTitle} | Ăn Gì Giờ`;
  if (shortCandidate.length <= 60) return shortCandidate;
  if (rawTitle.length <= 65) return rawTitle;
  return `${rawTitle.slice(0, 62).trimEnd()}...`;
}

function parseBlogPublishedIso(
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
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T08:00:00+07:00`;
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

function resolveBlogModifiedIso(publishedIso: string, updatedAt?: string): string {
  const rawMod = String(updatedAt || '').trim();
  if (!rawMod) return publishedIso;
  const modTime = Date.parse(rawMod);
  const pubTime = Date.parse(publishedIso);
  if (Number.isNaN(modTime)) return publishedIso;
  if (!Number.isNaN(pubTime) && modTime < pubTime) return publishedIso;
  return rawMod;
}

function resolveLocalImageMeta(
  rawImage: string
): { width: number; height: number; mimeType: string } | null {
  try {
    let relPath = String(rawImage || '').trim();
    if (!relPath || relPath.startsWith('data:') || relPath.startsWith('/api/')) return null;
    if (relPath.startsWith('http://') || relPath.startsWith('https://')) {
      try {
        const parsed = new URL(relPath);
        if (!parsed.hostname.includes('angigio.com')) return null;
        relPath = parsed.pathname;
      } catch {
        return null;
      }
    }
    relPath = relPath.split('?')[0].replace(/^\/+/, '');
    if (!relPath || relPath.includes('..') || relPath.includes('\\')) return null;

    const candidates = [
      path.join(process.cwd(), 'dist', relPath),
      path.join(process.cwd(), 'public', relPath),
    ];
    const targetFile = candidates.find((p) => fs.existsSync(p) && fs.statSync(p).isFile());
    if (!targetFile) return null;

    const fd = fs.openSync(targetFile, 'r');
    const buf = Buffer.alloc(65536);
    const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0);
    fs.closeSync(fd);
    if (bytesRead < 24) return null;

    // PNG: 89 50 4E 47 ... IHDR width@16, height@20
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
      const width = buf.readUInt32BE(16);
      const height = buf.readUInt32BE(20);
      if (width > 0 && height > 0) return { width, height, mimeType: 'image/png' };
    }

    // WEBP: RIFF....WEBP
    if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
      const chunk = buf.toString('ascii', 12, 16);
      if (chunk === 'VP8X' && bytesRead >= 30) {
        const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
        const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
        if (width > 0 && height > 0) return { width, height, mimeType: 'image/webp' };
      } else if (chunk === 'VP8 ' && bytesRead >= 30) {
        const width = buf.readUInt16LE(26) & 0x3fff;
        const height = buf.readUInt16LE(28) & 0x3fff;
        if (width > 0 && height > 0) return { width, height, mimeType: 'image/webp' };
      } else if (chunk === 'VP8L' && bytesRead >= 25) {
        const b1 = buf[21], b2 = buf[22], b3 = buf[23], b4 = buf[24];
        const width = 1 + (((b2 & 0x3f) << 8) | b1);
        const height = 1 + (((b4 & 0x0f) << 10) | (b3 << 2) | ((b2 & 0xc0) >> 6));
        if (width > 0 && height > 0) return { width, height, mimeType: 'image/webp' };
      }
    }

    // JPEG: FF D8 ... SOF0/SOF1/SOF2/etc.
    if (buf[0] === 0xff && buf[1] === 0xd8) {
      let offset = 2;
      while (offset + 8 < bytesRead) {
        if (buf[offset] !== 0xff) break;
        const marker = buf[offset + 1];
        if (marker === 0xd9 || marker === 0xda) break;
        if (
          (marker >= 0xc0 && marker <= 0xc3) ||
          (marker >= 0xc5 && marker <= 0xc7) ||
          (marker >= 0xc9 && marker <= 0xcb) ||
          (marker >= 0xcd && marker <= 0xcf)
        ) {
          const height = buf.readUInt16BE(offset + 5);
          const width = buf.readUInt16BE(offset + 7);
          if (width > 0 && height > 0) return { width, height, mimeType: 'image/jpeg' };
          break;
        }
        const segLen = buf.readUInt16BE(offset + 2);
        if (segLen < 2) break;
        offset += 2 + segLen;
      }
    }
  } catch {}
  return null;
}

function computeRelatedBlogPosts(
  post: Record<string, any>,
  candidates: Array<Record<string, any>>
): Array<{ slug: string; title: string; category?: string }> {
  if (!Array.isArray(candidates) || candidates.length === 0) return [];
  const curSlug = String(post.slug || '').toLowerCase().trim();
  const curTokens = new Set(
    `${post.slug || ''} ${post.title || ''} ${Array.isArray(post.tags) ? post.tags.join(' ') : ''}`
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 3 && !['mon', 'ngon', 'lam', 'cho', 'voi', 'cac', 'cach', 'nha', 'gia', 'dinh'].includes(w))
  );
  return candidates
    .filter((cand) => {
      const cs = String(cand?.slug || '').toLowerCase().trim();
      return Boolean(cs && cs !== curSlug && !cand.noIndex && cand.title);
    })
    .map((cand) => {
      const candText = `${cand.slug || ''} ${cand.title || ''}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      let score = cand.category && post.category && cand.category === post.category ? 2 : 0;
      for (const tok of curTokens) {
        if (candText.includes(tok)) score += 3;
      }
      return { cand, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((x) => ({
      slug: String(x.cand.slug),
      title: String(x.cand.title),
      category: x.cand.category ? String(x.cand.category) : undefined,
    }));
}

function injectPostSeo(
  baseHtml: string,
  post: Record<string, any>,
  relatedPosts?: Array<{ slug: string; title: string; category?: string }>
): string {
  const canonicalPath = `/${post.slug}`;
  const canonicalUrl = `https://angigio.com${canonicalPath}`;
  const effectiveTitle = formatBlogSeoTitle(post);
  const effectiveDesc = (post.seoDescription && post.seoDescription.trim()) || post.excerpt || '';
  const tagsList: string[] = Array.isArray(post.tags) ? [...post.tags] : [];
  if (post.focusKeyword && !tagsList.some((t) => t.toLowerCase() === String(post.focusKeyword).toLowerCase())) {
    tagsList.unshift(String(post.focusKeyword));
  }
  const effectiveKeywords = tagsList.join(', ');
  const rawImage = String(post.coverImage || '/images/default-dish.jpg');
  const fullImageUrl = rawImage.startsWith('http')
    ? rawImage
    : rawImage.startsWith('data:')
      ? 'https://angigio.com/images/default-dish.jpg'
      : `https://angigio.com${rawImage.startsWith('/') ? '' : '/'}${rawImage}`;

  const safeTitle = escapeXml(effectiveTitle);
  const safeDesc = escapeXml(effectiveDesc);
  const safeKeywords = escapeXml(effectiveKeywords);
  const safeImageAlt = escapeXml(post.title || effectiveTitle);

  const publishedTime = parseBlogPublishedIso(post.publishDate, post.updatedAt);
  const modifiedTime = resolveBlogModifiedIso(publishedTime, post.updatedAt);
  const cleanArtTitle = String(post.title || effectiveTitle).replace(/\s*\|\s*(?:Hôm Nay Ăn Gì|Ăn Gì Giờ|Blog.*)$/i, '').trim();

  const localImgMeta = resolveLocalImageMeta(rawImage);
  const lowerImg = fullImageUrl.toLowerCase();
  const inferredImgType =
    localImgMeta?.mimeType ||
    (lowerImg.endsWith('.png') ? 'image/png' : lowerImg.endsWith('.webp') ? 'image/webp' : 'image/jpeg');

  const plainBodyWords = String(post.htmlContent || post.content || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  let html = replaceHomepageGraphWithSiteIdentity(baseHtml)
    .replace(/<title>.*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(/<meta\s+name="title"\s+content=".*?"\s*\/?>/i, `<meta name="title" content="${safeTitle}" />`)
    .replace(/<meta\s+name="description"\s+content=".*?"\s*\/?>/i, `<meta name="description" content="${safeDesc}" />`)
    .replace(/<meta\s+name="keywords"\s+content=".*?"\s*\/?>/i, `<meta name="keywords" content="${safeKeywords}" />`)
    .replace(/<link\s+rel="canonical"\s+href=".*?"\s*\/?>/i, `<link rel="canonical" href="${canonicalUrl}" />`)
    .replace(/<link\s+rel="image_src"\s+href=".*?"\s*\/?>/i, `<link rel="image_src" href="${escapeXml(fullImageUrl)}" />`)
    .replace(/<meta\s+property="og:title"\s+content=".*?"\s*\/?>/i, `<meta property="og:title" content="${safeTitle}" />`)
    .replace(/<meta\s+property="og:description"\s+content=".*?"\s*\/?>/i, `<meta property="og:description" content="${safeDesc}" />`)
    .replace(/<meta\s+property="og:url"\s+content=".*?"\s*\/?>/i, `<meta property="og:url" content="${canonicalUrl}" />`)
    .replace(/<meta\s+property="og:image"\s+content=".*?"\s*\/?>/i, `<meta property="og:image" content="${escapeXml(fullImageUrl)}" />`)
    .replace(/<meta\s+property="og:image:alt"\s+content=".*?"\s*\/?>/i, `<meta property="og:image:alt" content="${safeImageAlt}" />`)
    .replace(/<meta\s+name="twitter:title"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:title" content="${safeTitle}" />`)
    .replace(/<meta\s+name="twitter:description"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:description" content="${safeDesc}" />`)
    .replace(/<meta\s+name="twitter:url"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:url" content="${canonicalUrl}" />`)
    .replace(/<meta\s+name="twitter:image"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:image" content="${escapeXml(fullImageUrl)}" />`)
    .replace(/<meta\s+name="twitter:image:alt"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:image:alt" content="${safeImageAlt}" />`)
    .replace(
      /<meta\s+property="og:type"\s+content=".*?"\s*\/?>/i,
      `<meta property="og:type" content="article" />\n    <meta property="article:published_time" content="${escapeXml(publishedTime)}" />\n    <meta property="article:modified_time" content="${escapeXml(modifiedTime)}" />\n    <meta property="article:author" content="${escapeXml(post.author?.name || 'Hôm Nay Ăn Gì')}" />\n    <meta property="article:section" content="${escapeXml(post.category || 'Bí quyết ẩm thực')}" />${tagsList
        .slice(0, 6)
        .map((t) => `\n    <meta property="article:tag" content="${escapeXml(t)}" />`)
        .join('')}`
    );

  if (localImgMeta) {
    html = html
      .replace(/<meta\s+property="og:image:type"\s+content=".*?"\s*\/?>/i, `<meta property="og:image:type" content="${inferredImgType}" />`)
      .replace(/<meta\s+property="og:image:width"\s+content=".*?"\s*\/?>/i, `<meta property="og:image:width" content="${localImgMeta.width}" />`)
      .replace(/<meta\s+property="og:image:height"\s+content=".*?"\s*\/?>/i, `<meta property="og:image:height" content="${localImgMeta.height}" />`);
  } else {
    html = html
      .replace(/\s*<meta\s+property="og:image:(?:type|width|height)"\s+content=".*?"\s*\/?>/gi, '');
  }

  if (post.noIndex) {
    html = html
      .replace(/<meta\s+name="robots"\s+content=".*?"\s*\/?>/i, `<meta name="robots" content="noindex, nofollow" />`)
      .replace(/<meta\s+name="googlebot"\s+content=".*?"\s*\/?>/i, `<meta name="googlebot" content="noindex, nofollow" />`)
      .replace(/<meta\s+name="bingbot"\s+content=".*?"\s*\/?>/i, `<meta name="bingbot" content="noindex, nofollow" />`);
  }

  const effectiveArticleCat = resolveEffectiveBlogCategory({
    slug: post.slug,
    id: post.id,
    title: cleanArtTitle,
    category: post.category,
    categoryExplicit: post.categoryExplicit,
  });
  const artCatCfg = getBlogCategoryByName(effectiveArticleCat);

  const breadcrumbItems: Array<Record<string, any>> = [
    {
      '@type': 'ListItem',
      position: 1,
      name: 'Trang chủ',
      item: 'https://angigio.com/',
    },
    {
      '@type': 'ListItem',
      position: 2,
      name: 'Blog Ẩm Thực',
      item: 'https://angigio.com/blog',
    },
  ];
  if (artCatCfg) {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: breadcrumbItems.length + 1,
      name: artCatCfg.name,
      item: `https://angigio.com${artCatCfg.path}`,
    });
  }
  breadcrumbItems.push({
    '@type': 'ListItem',
    position: breadcrumbItems.length + 1,
    name: cleanArtTitle,
    item: canonicalUrl,
  });

  const graphNodes: Record<string, any>[] = [
    {
      '@type': 'BlogPosting',
      '@id': `${canonicalUrl}#article`,
      isPartOf: {
        '@type': 'WebSite',
        '@id': 'https://angigio.com/#website',
        name: 'Hôm Nay Ăn Gì',
        url: 'https://angigio.com/',
      },
      inLanguage: 'vi-VN',
      headline: cleanArtTitle,
      description: effectiveDesc,
      image: [fullImageUrl],
      datePublished: publishedTime,
      dateModified: modifiedTime,
      wordCount: plainBodyWords > 0 ? plainBodyWords : undefined,
      keywords: effectiveKeywords || undefined,
      articleSection: effectiveArticleCat || 'Bí quyết ẩm thực',
      author: {
        '@type': 'Person',
        name: post.author?.name || 'Bếp Trưởng Hôm Nay Ăn Gì',
        jobTitle: post.author?.role || 'Chuyên gia ẩm thực',
      },
      publisher: {
        '@type': 'Organization',
        name: 'Hôm Nay Ăn Gì',
        url: 'https://angigio.com/',
        logo: {
          '@type': 'ImageObject',
          url: 'https://angigio.com/logo.png',
        },
      },
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': canonicalUrl,
      },
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      itemListElement: breadcrumbItems,
    },
  ];

  if (Array.isArray(post.faqs) && post.faqs.length > 0) {
    graphNodes.push({
      '@type': 'FAQPage',
      '@id': `${canonicalUrl}#faq`,
      mainEntity: post.faqs
        .filter((f: any) => f && f.question && f.answer)
        .map((f: any) => ({
          '@type': 'Question',
          name: String(f.question),
          acceptedAnswer: {
            '@type': 'Answer',
            text: String(f.answer),
          },
        })),
    });
  }

  const articleSchema = {
    '@context': 'https://schema.org',
    '@graph': graphNodes,
  };

  html = html.replace(/\s*<script>window\.__INITIAL_CUSTOM_POSTS__\s*=[\s\S]*?<\/script>/g, '');
  const singlePostScript = JSON.stringify([post]).replace(/</g, '\\u003c');
  html = html.replace(
    '</head>',
    `    <script id="blog-post-jsonld" type="application/ld+json">\n${JSON.stringify(articleSchema, null, 2)}\n    </script>\n    <script>window.__INITIAL_CUSTOM_POSTS__ = ${singlePostScript};</script>\n  </head>`
  );

  // Full WordPress-grade semantic article HTML (<h1>, <h2>, <h3>, <p>, <ul>, <ol>, <blockquote>, <table>, <img>, <a>)
  const fullSemanticArticleHtml = buildFullArticleSsrHtml(post, fullImageUrl, relatedPosts);
  if (html.includes('<div id="root">')) {
    html = html.replace(/<div id="root">[\s\S]*?<\/div>/, `<div id="root">\n      ${fullSemanticArticleHtml}\n    </div>`);
  }

  return html;
}

function buildNotFoundHtml(baseHtml: string): string {
  const title = 'Không tìm thấy trang (404) | Hôm Nay Ăn Gì';
  const desc = 'Món này hôm nay tạm hết rồi! Có vẻ đường dẫn bạn vừa mở đã được chuyển sang địa chỉ khác, gõ nhầm chính tả hoặc bài viết đã ngừng phục vụ.';
  let html = replaceHomepageGraphWithSiteIdentity(baseHtml)
    .replace(/<title>.*?<\/title>/i, `<title>${escapeXml(title)}</title>`)
    .replace(/<meta\s+name="title"\s+content=".*?"\s*\/?>/i, `<meta name="title" content="${escapeXml(title)}" />`)
    .replace(/<meta\s+name="description"\s+content=".*?"\s*\/?>/i, `<meta name="description" content="${escapeXml(desc)}" />`)
    .replace(/<meta\s+name="robots"\s+content=".*?"\s*\/?>/i, `<meta name="robots" content="noindex, nofollow" />`)
    .replace(/<meta\s+name="googlebot"\s+content=".*?"\s*\/?>/i, `<meta name="googlebot" content="noindex, nofollow" />`)
    .replace(/<meta\s+name="bingbot"\s+content=".*?"\s*\/?>/i, `<meta name="bingbot" content="noindex, nofollow" />`)
    .replace(/\s*<link\s+rel="canonical"\s+href=".*?"\s*\/?>/i, '');

  const notFoundBody = `<main id="prerender-content" style="max-width:76rem;margin:2.5rem auto;padding:0 1rem;font-family:'Be Vietnam Pro',system-ui,-apple-system,sans-serif;color:#1c1917;">
        <div style="background:#ffffff;border:1px solid #e7e5e4;border-radius:1.5rem;padding:2rem;">
          <div style="display:flex;flex-wrap:wrap;gap:2rem;align-items:center;">
            <div style="flex:1 1 320px;min-width:260px;">
              <img src="/images/not-found-404.jpg" alt="Tô gốm trống cùng đôi đũa gỗ trên bàn ăn nắng ấm tại quán Việt" width="640" height="480" style="width:100%;height:auto;display:block;border-radius:1rem;object-fit:cover;" />
            </div>
            <div style="flex:1 1 320px;min-width:260px;">
              <p style="font-size:0.75rem;font-weight:600;color:#78716c;margin:0 0 0.5rem 0;">Lỗi 404 · Không tìm thấy trang</p>
              <p style="font-size:3.25rem;font-weight:900;color:#ea580c;line-height:1;margin:0 0 0.75rem 0;">404</p>
              <h1 style="font-size:1.75rem;font-weight:800;margin:0 0 0.75rem 0;color:#1c1917;line-height:1.25;">Món này hôm nay tạm hết rồi!</h1>
              <p style="color:#57534e;line-height:1.6;margin:0 0 1.25rem 0;">${escapeHtml(desc)}</p>
              <p style="display:flex;flex-wrap:wrap;gap:0.75rem;margin:0;">
                <a href="/" style="display:inline-block;padding:0.65rem 1.5rem;border-radius:0.75rem;background:#ea580c;color:#ffffff;font-weight:700;text-decoration:none;">Về trang chủ</a>
                <a href="/blog" style="display:inline-block;padding:0.65rem 1.5rem;border-radius:0.75rem;border:1px solid #e7e5e4;color:#292524;font-weight:600;text-decoration:none;">Khám phá Blog Ẩm Thực</a>
              </p>
            </div>
          </div>
          <nav aria-label="Điều hướng nhanh" style="margin-top:2rem;padding-top:1.5rem;border-top:1px solid #f5f5f4;display:flex;flex-wrap:wrap;gap:0.75rem 1.75rem;font-size:0.9rem;">
            <a href="/" style="color:#57534e;text-decoration:none;font-weight:600;">Tarot Ẩm Thực</a>
            <a href="/vong-quay" style="color:#57534e;text-decoration:none;font-weight:600;">Vòng Quay Ăn Gì</a>
            <a href="/mon-ngon" style="color:#57534e;text-decoration:none;font-weight:600;">160+ Món Ngon</a>
            <a href="/cach-nau-mon-ngon" style="color:#57534e;text-decoration:none;font-weight:600;">210+ Công Thức</a>
          </nav>
        </div>
      </main>`;

  if (html.includes('<div id="root">')) {
    html = html.replace(/<div id="root">[\s\S]*?<\/div>/, `<div id="root">\n      ${notFoundBody}\n    </div>`);
  }

  return html;
}

const EXPLICIT_301_REDIRECTS: Record<string, string> = {
  '/kham-pha-15-quan-cafe-tan-binh-dep-chill-hien-nay': '/kham-pha-23-quan-cafe-tan-binh-dep-chill-hien-nay',
  '/blog/kham-pha-15-quan-cafe-tan-binh-dep-chill-hien-nay': '/kham-pha-23-quan-cafe-tan-binh-dep-chill-hien-nay',
  '/cac-mon-canh-thit-heo-thanh-mat': '/thit-heo-nau-canh-gi-ngon-goi-y-12-mon-canh-de-nau',
  '/thit-heo-nau-canh-gi-ngon': '/thit-heo-nau-canh-gi-ngon-goi-y-12-mon-canh-de-nau',
  '/canh-thit-heo-ngon': '/thit-heo-nau-canh-gi-ngon-goi-y-12-mon-canh-de-nau',
  '/blog/cac-mon-canh-thit-heo-thanh-mat': '/thit-heo-nau-canh-gi-ngon-goi-y-12-mon-canh-de-nau',
  '/blog/thit-heo-nau-canh-gi-ngon': '/thit-heo-nau-canh-gi-ngon-goi-y-12-mon-canh-de-nau',
  '/blog/canh-thit-heo-ngon': '/thit-heo-nau-canh-gi-ngon-goi-y-12-mon-canh-de-nau',
  '/blog/thit-heo-nau-canh-gi-ngon-goi-y-12-mon-canh-de-nau': '/thit-heo-nau-canh-gi-ngon-goi-y-12-mon-canh-de-nau',
  '/mon-ngon-tu-thit-ba-chi': '/thit-ba-chi-lam-mon-gi-ngon',
  '/thit-ba-chi-lam-mon-gi-ngon-10-mon-ngon-tu-thit-ba-chi': '/thit-ba-chi-lam-mon-gi-ngon',
  '/thit-ba-roi-lam-mon-gi-ngon': '/thit-ba-chi-lam-mon-gi-ngon',
  '/mon-ngon-tu-thit-ba-roi': '/thit-ba-chi-lam-mon-gi-ngon',
  '/blog/mon-ngon-tu-thit-ba-chi': '/thit-ba-chi-lam-mon-gi-ngon',
  '/blog/thit-ba-chi-lam-mon-gi-ngon': '/thit-ba-chi-lam-mon-gi-ngon',
  '/mon-ngon-tu-thit-bam': '/thit-bam-lam-mon-gi-ngon',
  '/thit-heo-xay-lam-mon-gi-ngon': '/thit-bam-lam-mon-gi-ngon',
  '/mon-ngon-tu-thit-heo-xay': '/thit-bam-lam-mon-gi-ngon',
  '/blog/mon-ngon-tu-thit-bam': '/thit-bam-lam-mon-gi-ngon',
  '/blog/thit-bam-lam-mon-gi-ngon': '/thit-bam-lam-mon-gi-ngon',
  '/cach-nau-com-bo-xao-can-toi': '/cach-lam-com-bo-xao-can-toi',
  '/cach-nau-com-bo-xao-can-toi-thom-ngon-dam-da-chuan-quan': '/cach-lam-com-bo-xao-can-toi',
  '/cach-lam-com-bo-xao-can-toi-thom-ngon-dam-da-chuan-quan': '/cach-lam-com-bo-xao-can-toi',
  '/com-bo-xao-can-toi': '/cach-lam-com-bo-xao-can-toi',
  '/cach-nau-kem-bo-da-lat': '/cach-lam-kem-bo-da-lat',
  '/kem-bo-da-lat': '/cach-lam-kem-bo-da-lat',
  '/kem-bo': '/cach-lam-kem-bo-da-lat',
  '/kem-bo-sap-da-lat': '/cach-lam-kem-bo-da-lat',
  '/cach-lam-kem-bo': '/cach-lam-kem-bo-da-lat',
  '/cach-nau-kem-bo': '/cach-lam-kem-bo-da-lat',
  '/cach-lam-kem-bo-sap-da-lat': '/cach-lam-kem-bo-da-lat',
  '/cach-nau-kem-bo-sap-da-lat': '/cach-lam-kem-bo-da-lat',
  '/cach-lam-kem-bo-da-lat-sieu-ngon-tai-nha': '/cach-lam-kem-bo-da-lat',
  '/cach-nau-kem-bo-da-lat-sieu-ngon-tai-nha': '/cach-lam-kem-bo-da-lat',
  '/cach-lam-kem-bo-sap-da-lat-dam-da-cay-nong-ben-moi-chuan-quan': '/cach-lam-kem-bo-da-lat',
  '/cach-nau-kem-bo-sap-da-lat-dam-da-cay-nong-ben-moi-chuan-quan': '/cach-lam-kem-bo-da-lat',
  '/cach-nau-khoai-lang-lac-pho-mai': '/cach-lam-khoai-lang-lac-pho-mai',
  '/khoai-lang-lac-pho-mai': '/cach-lam-khoai-lang-lac-pho-mai',
  '/khoai-lang-chien-pho-mai': '/cach-lam-khoai-lang-lac-pho-mai',
  '/cach-lam-khoai-lang-chien-pho-mai': '/cach-lam-khoai-lang-lac-pho-mai',
  '/cach-nau-khoai-lang-chien-pho-mai': '/cach-lam-khoai-lang-lac-pho-mai',
  '/cach-lam-khoai-lang-lac-pho-mai-don-gian-sieu-ngon': '/cach-lam-khoai-lang-lac-pho-mai',
  '/cach-nau-khoai-lang-lac-pho-mai-don-gian-sieu-ngon': '/cach-lam-khoai-lang-lac-pho-mai',
  '/cach-lam-khoai-lang-lac-pho-mai-dam-da-mem-mong-chuan-vi-me-nau': '/cach-lam-khoai-lang-lac-pho-mai',
  '/cach-nau-khoai-lang-lac-pho-mai-dam-da-mem-mong-chuan-vi-me-nau': '/cach-lam-khoai-lang-lac-pho-mai',
  '/cach-nau-bap-xao-bo-tep-mo-hanh': '/cach-lam-bap-xao-bo-tep-mo-hanh',
  '/bap-xao-bo-tep-mo-hanh': '/cach-lam-bap-xao-bo-tep-mo-hanh',
  '/bap-xao-bo-tep': '/cach-lam-bap-xao-bo-tep-mo-hanh',
  '/bap-xao-bo': '/cach-lam-bap-xao-bo-tep-mo-hanh',
  '/cach-lam-bap-xao-bo-tep': '/cach-lam-bap-xao-bo-tep-mo-hanh',
  '/cach-nau-bap-xao-bo-tep': '/cach-lam-bap-xao-bo-tep-mo-hanh',
  '/cach-lam-bap-xao-bo': '/cach-lam-bap-xao-bo-tep-mo-hanh',
  '/cach-nau-bap-xao-bo': '/cach-lam-bap-xao-bo-tep-mo-hanh',
  '/cach-lam-bap-xao-bo-tep-mo-hanh-thom-ngon': '/cach-lam-bap-xao-bo-tep-mo-hanh',
  '/cach-nau-bap-xao-bo-tep-mo-hanh-thom-ngon': '/cach-lam-bap-xao-bo-tep-mo-hanh',
  '/cach-lam-bap-xao-bo-tep-mo-hanh-gion-ngon-xanh-muot-chuan-bep-truong': '/cach-lam-bap-xao-bo-tep-mo-hanh',
  '/cach-nau-bap-xao-bo-tep-mo-hanh-gion-ngon-xanh-muot-chuan-bep-truong': '/cach-lam-bap-xao-bo-tep-mo-hanh',
  '/cach-nau-trung-cut-lon-xao-me': '/cach-lam-trung-cut-lon-xao-me',
  '/trung-cut-lon-xao-me': '/cach-lam-trung-cut-lon-xao-me',
  '/cut-lon-xao-me': '/cach-lam-trung-cut-lon-xao-me',
  '/cach-lam-cut-lon-xao-me': '/cach-lam-trung-cut-lon-xao-me',
  '/cach-nau-cut-lon-xao-me': '/cach-lam-trung-cut-lon-xao-me',
  '/cach-lam-cut-lon-xao-me-sieu-ngon-tai-nha': '/cach-lam-trung-cut-lon-xao-me',
  '/cach-nau-cut-lon-xao-me-sieu-ngon-tai-nha': '/cach-lam-trung-cut-lon-xao-me',
  '/cach-lam-cut-lon-xao-me-gion-ngon-xanh-muot-chuan-bep-truong': '/cach-lam-trung-cut-lon-xao-me',
  '/cach-nau-cut-lon-xao-me-gion-ngon-xanh-muot-chuan-bep-truong': '/cach-lam-trung-cut-lon-xao-me',
  '/cach-nau-banh-flan-caramen-cafe': '/cach-lam-banh-flan-caramen-cafe',
  '/banh-flan-caramen-cafe': '/cach-lam-banh-flan-caramen-cafe',
  '/banh-flan-caramen': '/cach-lam-banh-flan-caramen-cafe',
  '/banh-flan-ca-phe': '/cach-lam-banh-flan-caramen-cafe',
  '/banh-flan': '/cach-lam-banh-flan-caramen-cafe',
  '/cach-lam-banh-flan-caramen': '/cach-lam-banh-flan-caramen-cafe',
  '/cach-nau-banh-flan-caramen': '/cach-lam-banh-flan-caramen-cafe',
  '/cach-lam-banh-flan': '/cach-lam-banh-flan-caramen-cafe',
  '/cach-nau-banh-flan': '/cach-lam-banh-flan-caramen-cafe',
  '/cach-lam-banh-flan-caramen-ca-phe-thom-ngon': '/cach-lam-banh-flan-caramen-cafe',
  '/cach-nau-banh-flan-caramen-ca-phe-thom-ngon': '/cach-lam-banh-flan-caramen-cafe',
  '/cach-lam-banh-flan-caramen-ca-phe-thom-ngon-don-gian-de-lam-tai-nha': '/cach-lam-banh-flan-caramen-cafe',
  '/cach-nau-banh-flan-caramen-ca-phe-thom-ngon-don-gian-de-lam-tai-nha': '/cach-lam-banh-flan-caramen-cafe',
  '/cach-nau-bingsu-dau-tay-tuyet': '/cach-lam-bingsu-dau-tay-tuyet',
  '/bingsu-dau-tay-tuyet': '/cach-lam-bingsu-dau-tay-tuyet',
  '/bingsu-dau-tay': '/cach-lam-bingsu-dau-tay-tuyet',
  '/bingsu-dau': '/cach-lam-bingsu-dau-tay-tuyet',
  '/cach-lam-bingsu-dau-tay': '/cach-lam-bingsu-dau-tay-tuyet',
  '/cach-nau-bingsu-dau-tay': '/cach-lam-bingsu-dau-tay-tuyet',
  '/cach-lam-bingsu-dau': '/cach-lam-bingsu-dau-tay-tuyet',
  '/cach-nau-bingsu-dau': '/cach-lam-bingsu-dau-tay-tuyet',
  '/cach-lam-bingsu-dau-tay-tuyet-sieu-ngon-tai-nha': '/cach-lam-bingsu-dau-tay-tuyet',
  '/cach-nau-bingsu-dau-tay-tuyet-sieu-ngon-tai-nha': '/cach-lam-bingsu-dau-tay-tuyet',
  '/cach-lam-bingsu-dau-tay-tuyet-dam-da-cay-nong-ben-moi-chuan-quan': '/cach-lam-bingsu-dau-tay-tuyet',
  '/cach-nau-bingsu-dau-tay-tuyet-dam-da-cay-nong-ben-moi-chuan-quan': '/cach-lam-bingsu-dau-tay-tuyet',
  '/ca-vien-chien-nuoc-mam': '/cach-lam-ca-vien-chien-nuoc-mam',
  '/ca-vien-chien': '/cach-lam-ca-vien-chien-nuoc-mam',
  '/cach-nau-ca-vien-chien-nuoc-mam': '/cach-lam-ca-vien-chien-nuoc-mam',
  '/cach-lam-ca-vien-chien': '/cach-lam-ca-vien-chien-nuoc-mam',
  '/cach-nau-ca-vien-chien': '/cach-lam-ca-vien-chien-nuoc-mam',
  '/cach-lam-ca-vien-chien-nuoc-mam-toi-ot': '/cach-lam-ca-vien-chien-nuoc-mam',
  '/cach-nau-ca-vien-chien-nuoc-mam-toi-ot': '/cach-lam-ca-vien-chien-nuoc-mam',
  '/cach-lam-ca-vien-chien-nuoc-mam-toi-ot-sieu-cuon': '/cach-lam-ca-vien-chien-nuoc-mam',
  '/cach-nau-ca-vien-chien-nuoc-mam-toi-ot-sieu-cuon': '/cach-lam-ca-vien-chien-nuoc-mam',
  '/cach-lam-ca-vien-chien-nuoc-mam-vang-gion-rum-thom-ngon-bat-bai': '/cach-lam-ca-vien-chien-nuoc-mam',
  '/cach-nau-ca-vien-chien-nuoc-mam-vang-gion-rum-thom-ngon-bat-bai': '/cach-lam-ca-vien-chien-nuoc-mam',
  '/cach-nau-xoai-non-lac-muoi-tom': '/cach-lam-xoai-non-lac-muoi-tom',
  '/xoai-non-lac-muoi-tom': '/cach-lam-xoai-non-lac-muoi-tom',
  '/xoai-lac-muoi-tom': '/cach-lam-xoai-non-lac-muoi-tom',
  '/xoai-non-lac': '/cach-lam-xoai-non-lac-muoi-tom',
  '/xoai-lac': '/cach-lam-xoai-non-lac-muoi-tom',
  '/cach-lam-xoai-lac-muoi-tom': '/cach-lam-xoai-non-lac-muoi-tom',
  '/cach-nau-xoai-lac-muoi-tom': '/cach-lam-xoai-non-lac-muoi-tom',
  '/cach-lam-xoai-non-lac': '/cach-lam-xoai-non-lac-muoi-tom',
  '/cach-nau-xoai-non-lac': '/cach-lam-xoai-non-lac-muoi-tom',
  '/cach-lam-xoai-lac': '/cach-lam-xoai-non-lac-muoi-tom',
  '/cach-nau-xoai-lac': '/cach-lam-xoai-non-lac-muoi-tom',
  '/cach-lam-xoai-non-lac-muoi-tom-gion-ngon': '/cach-lam-xoai-non-lac-muoi-tom',
  '/cach-nau-xoai-non-lac-muoi-tom-gion-ngon': '/cach-lam-xoai-non-lac-muoi-tom',
  '/cach-lam-xoai-non-lac-muoi-tom-dam-da-cay-nong-ben-moi-chuan-quan': '/cach-lam-xoai-non-lac-muoi-tom',
  '/cach-nau-xoai-non-lac-muoi-tom-dam-da-cay-nong-ben-moi-chuan-quan': '/cach-lam-xoai-non-lac-muoi-tom',
  '/banh-chuoi-nuong': '/cach-lam-banh-chuoi-nuong-nuoc-cot-dua',
  '/banh-chuoi-nuong-nuoc-cot-dua': '/cach-lam-banh-chuoi-nuong-nuoc-cot-dua',
  '/banh-chuoi-nuong-cot-dua': '/cach-lam-banh-chuoi-nuong-nuoc-cot-dua',
  '/cach-lam-banh-chuoi-nuong': '/cach-lam-banh-chuoi-nuong-nuoc-cot-dua',
  '/cach-nau-banh-chuoi-nuong': '/cach-lam-banh-chuoi-nuong-nuoc-cot-dua',
  '/cach-nau-banh-chuoi-nuong-nuoc-cot-dua': '/cach-lam-banh-chuoi-nuong-nuoc-cot-dua',
  '/cach-lam-banh-chuoi-nuong-cot-dua': '/cach-lam-banh-chuoi-nuong-nuoc-cot-dua',
  '/cach-nau-banh-chuoi-nuong-cot-dua': '/cach-lam-banh-chuoi-nuong-nuoc-cot-dua',
  '/cach-lam-banh-chuoi-nuong-cot-dua-thom-ngon': '/cach-lam-banh-chuoi-nuong-nuoc-cot-dua',
  '/cach-nau-banh-chuoi-nuong-cot-dua-thom-ngon': '/cach-lam-banh-chuoi-nuong-nuoc-cot-dua',
  '/cach-lam-banh-chuoi-nuong-cot-dua-thom-ngon-do-dep-deo-mem-de-lam': '/cach-lam-banh-chuoi-nuong-nuoc-cot-dua',
  '/cach-nau-banh-chuoi-nuong-cot-dua-thom-ngon-do-dep-deo-mem-de-lam': '/cach-lam-banh-chuoi-nuong-nuoc-cot-dua',
  '/che-thap-cam-ba-mien': '/cach-nau-che-thap-cam-thom-ngon',
  '/che-thap-cam': '/cach-nau-che-thap-cam-thom-ngon',
  '/cach-lam-che-thap-cam-thom-ngon': '/cach-nau-che-thap-cam-thom-ngon',
  '/cach-nau-che-thap-cam-ba-mien': '/cach-nau-che-thap-cam-thom-ngon',
  '/cach-lam-che-thap-cam-ba-mien': '/cach-nau-che-thap-cam-thom-ngon',
  '/cach-nau-che-thap-cam': '/cach-nau-che-thap-cam-thom-ngon',
  '/cach-lam-che-thap-cam': '/cach-nau-che-thap-cam-thom-ngon',
  '/cach-lam-che-thap-cam-dam-da-cay-nong-ben-moi-chuan-quan': '/cach-nau-che-thap-cam-thom-ngon',
  '/cach-nau-che-thap-cam-dam-da-cay-nong-ben-moi-chuan-quan': '/cach-nau-che-thap-cam-thom-ngon',
  '/tra-sua-tran-chau-duong-den': '/cach-lam-tra-sua-tran-chau-duong-den',
  '/tra-sua-duong-den': '/cach-lam-tra-sua-tran-chau-duong-den',
  '/cach-nau-tra-sua-tran-chau-duong-den': '/cach-lam-tra-sua-tran-chau-duong-den',
  '/cach-lam-tra-sua-duong-den': '/cach-lam-tra-sua-tran-chau-duong-den',
  '/cach-nau-tra-sua-duong-den': '/cach-lam-tra-sua-tran-chau-duong-den',
  '/cach-lam-tra-sua-tran-chau-duong-den-sieu-ngon-tai-nha': '/cach-lam-tra-sua-tran-chau-duong-den',
  '/cach-lam-tra-sua-tran-chau-duong-den-thom-mat-giai-nhiet-don-gian-tai-nha': '/cach-lam-tra-sua-tran-chau-duong-den',
  '/ca-phe-muoi-hue': '/cach-lam-ca-phe-muoi',
  '/ca-phe-muoi': '/cach-lam-ca-phe-muoi',
  '/cach-nau-ca-phe-muoi': '/cach-lam-ca-phe-muoi',
  '/cach-lam-ca-phe-muoi-hue': '/cach-lam-ca-phe-muoi',
  '/cach-nau-ca-phe-muoi-hue': '/cach-lam-ca-phe-muoi',
  '/cach-lam-ca-phe-muoi-thom-beo-sieu-ngon': '/cach-lam-ca-phe-muoi',
  '/cach-lam-ca-phe-muoi-beo-man-kem-sua-thom-mat-giai-nhiet-don-gian-tai-nha': '/cach-lam-ca-phe-muoi',
  '/ca-phe-sua-da-sai-gon': '/cach-lam-ca-phe-sua-da-thom-ngon',
  '/ca-phe-sua-da': '/cach-lam-ca-phe-sua-da-thom-ngon',
  '/cach-nau-ca-phe-sua-da-thom-ngon': '/cach-lam-ca-phe-sua-da-thom-ngon',
  '/cach-nau-ca-phe-sua-da-sai-gon': '/cach-lam-ca-phe-sua-da-thom-ngon',
  '/cach-lam-ca-phe-sua-da-sai-gon': '/cach-lam-ca-phe-sua-da-thom-ngon',
  '/cach-lam-ca-phe-sua-da': '/cach-lam-ca-phe-sua-da-thom-ngon',
  '/cach-nau-ca-phe-sua-da': '/cach-lam-ca-phe-sua-da-thom-ngon',
  '/cach-lam-ca-phe-sua-da-sai-gon-thom-mat-giai-nhiet-don-gian-tai-nha': '/cach-lam-ca-phe-sua-da-thom-ngon',
  '/tra-dao-cam-sa': '/cach-lam-tra-dao-cam-sa',
  '/tra-dao': '/cach-lam-tra-dao-cam-sa',
  '/cach-nau-tra-dao-cam-sa': '/cach-lam-tra-dao-cam-sa',
  '/cach-lam-tra-dao': '/cach-lam-tra-dao-cam-sa',
  '/cach-nau-tra-dao': '/cach-lam-tra-dao-cam-sa',
  '/cach-lam-tra-dao-cam-sa-thom-mat': '/cach-lam-tra-dao-cam-sa',
  '/cach-lam-tra-dao-cam-sa-thom-mat-giai-nhiet-don-gian-tai-nha': '/cach-lam-tra-dao-cam-sa',
  '/tra-sen-vang-kem-cheese': '/cach-lam-tra-sen-vang-macchiato',
  '/tra-sen-vang-macchiato': '/cach-lam-tra-sen-vang-macchiato',
  '/tra-sen-vang': '/cach-lam-tra-sen-vang-macchiato',
  '/cach-nau-tra-sen-vang-macchiato': '/cach-lam-tra-sen-vang-macchiato',
  '/cach-nau-tra-sen-vang-kem-cheese': '/cach-lam-tra-sen-vang-macchiato',
  '/cach-lam-tra-sen-vang-kem-cheese': '/cach-lam-tra-sen-vang-macchiato',
  '/cach-lam-tra-sen-vang': '/cach-lam-tra-sen-vang-macchiato',
  '/cach-nau-tra-sen-vang': '/cach-lam-tra-sen-vang-macchiato',
  '/cach-lam-tra-sen-vang-macchiato-thanh-mat-thom-ngon': '/cach-lam-tra-sen-vang-macchiato',
  '/cach-lam-tra-sen-vang-macchiato-thom-mat-giai-nhiet-don-gian-tai-nha': '/cach-lam-tra-sen-vang-macchiato',
  '/tra-mang-cau-xiem': '/cach-lam-tra-mang-cau-xiem',
  '/tra-mang-cau': '/cach-lam-tra-mang-cau-xiem',
  '/cach-nau-tra-mang-cau-xiem': '/cach-lam-tra-mang-cau-xiem',
  '/cach-lam-tra-mang-cau': '/cach-lam-tra-mang-cau-xiem',
  '/cach-nau-tra-mang-cau': '/cach-lam-tra-mang-cau-xiem',
  '/cach-lam-tra-mang-cau-xiem-thom-ngon-thanh-mat': '/cach-lam-tra-mang-cau-xiem',
  '/cach-lam-tra-mang-cau-xiem-thom-mat-giai-nhiet-don-gian-tai-nha': '/cach-lam-tra-mang-cau-xiem',
  '/sinh-to-bo-dak-lak': '/cach-lam-sinh-to-bo-thom-deo',
  '/sinh-to-bo': '/cach-lam-sinh-to-bo-thom-deo',
  '/cach-nau-sinh-to-bo-dak-lak': '/cach-lam-sinh-to-bo-thom-deo',
  '/cach-lam-sinh-to-bo-dak-lak': '/cach-lam-sinh-to-bo-thom-deo',
  '/cach-lam-sinh-to-bo': '/cach-lam-sinh-to-bo-thom-deo',
  '/cach-nau-sinh-to-bo': '/cach-lam-sinh-to-bo-thom-deo',
  '/cach-lam-sinh-to-bo-sap': '/cach-lam-sinh-to-bo-thom-deo',
  '/cach-nau-sinh-to-bo-sap': '/cach-lam-sinh-to-bo-thom-deo',
  '/cach-lam-sinh-to-bo-thom-deo-beo-ngay': '/cach-lam-sinh-to-bo-thom-deo',
  '/cach-lam-sinh-to-bo-sap-thom-mat-giai-nhiet-don-gian-tai-nha': '/cach-lam-sinh-to-bo-thom-deo',
  '/nuoc-mia-sau-rieng': '/cach-lam-nuoc-mia-sau-rieng',
  '/cach-nau-nuoc-mia-sau-rieng': '/cach-lam-nuoc-mia-sau-rieng',
  '/cach-lam-nuoc-mia': '/cach-lam-nuoc-mia-sau-rieng',
  '/cach-nau-nuoc-mia': '/cach-lam-nuoc-mia-sau-rieng',
  '/cach-lam-nuoc-mia-sau-rieng-thom-mat-giai-nhiet': '/cach-lam-nuoc-mia-sau-rieng',
  '/cach-lam-nuoc-mia-sau-rieng-thom-mat-giai-nhiet-don-gian-tai-nha': '/cach-lam-nuoc-mia-sau-rieng',
  '/nuoc-dua-xiem-tac': '/cach-lam-nuoc-dua-xiem-tac',
  '/nuoc-dua-tac': '/cach-lam-nuoc-dua-xiem-tac',
  '/cach-nau-nuoc-dua-xiem-tac': '/cach-lam-nuoc-dua-xiem-tac',
  '/cach-lam-nuoc-dua-tac': '/cach-lam-nuoc-dua-xiem-tac',
  '/cach-nau-nuoc-dua-tac': '/cach-lam-nuoc-dua-xiem-tac',
  '/cach-lam-nuoc-dua': '/cach-lam-nuoc-dua-xiem-tac',
  '/cach-nau-nuoc-dua': '/cach-lam-nuoc-dua-xiem-tac',
  '/cach-lam-nuoc-dua-xiem-tac-thom-mat-giai-nhiet': '/cach-lam-nuoc-dua-xiem-tac',
  '/cach-lam-nuoc-dua-xiem-tac-thom-mat-giai-nhiet-don-gian-tai-nha': '/cach-lam-nuoc-dua-xiem-tac',
  '/tra-o-long-sua-nuong': '/cach-lam-tra-o-long-sieu-ngon',
  '/tra-o-long': '/cach-lam-tra-o-long-sieu-ngon',
  '/cach-nau-tra-o-long-sua-nuong': '/cach-lam-tra-o-long-sieu-ngon',
  '/cach-lam-tra-o-long-sua-nuong': '/cach-lam-tra-o-long-sieu-ngon',
  '/cach-lam-tra-o-long': '/cach-lam-tra-o-long-sieu-ngon',
  '/cach-nau-tra-o-long': '/cach-lam-tra-o-long-sieu-ngon',
  '/cach-lam-tra-sua-o-long-nuong': '/cach-lam-tra-o-long-sieu-ngon',
  '/cach-nau-tra-sua-o-long-nuong': '/cach-lam-tra-o-long-sieu-ngon',
  '/cach-lam-tra-o-long-sua-nuong-da-gion-thit-mem-thom-lung-khoi-than': '/cach-lam-tra-o-long-sieu-ngon',
  '/cach-lam-tra-o-long-sieu-ngon-tai-nha': '/cach-lam-tra-o-long-sieu-ngon',
  '/rau-ma-dau-xanh-sua-dua': '/cach-lam-rau-ma-dau-xanh-sua-dua',
  '/rau-ma-dau-xanh': '/cach-lam-rau-ma-dau-xanh-sua-dua',
  '/cach-nau-rau-ma-dau-xanh-sua-dua': '/cach-lam-rau-ma-dau-xanh-sua-dua',
  '/cach-lam-rau-ma-dau-xanh': '/cach-lam-rau-ma-dau-xanh-sua-dua',
  '/cach-nau-rau-ma-dau-xanh': '/cach-lam-rau-ma-dau-xanh-sua-dua',
  '/cach-lam-rau-ma': '/cach-lam-rau-ma-dau-xanh-sua-dua',
  '/cach-nau-rau-ma': '/cach-lam-rau-ma-dau-xanh-sua-dua',
  '/cach-lam-rau-ma-dau-xanh-sua-dua-thom-mat-giai-nhiet': '/cach-lam-rau-ma-dau-xanh-sua-dua',
  '/cach-lam-rau-ma-dau-xanh-sua-dua-thom-mat-giai-nhiet-don-gian-tai-nha': '/cach-lam-rau-ma-dau-xanh-sua-dua',
  '/nuoc-ep-dua-hau-bac-ha': '/cach-lam-nuoc-ep-dua-hau-bac-ha',
  '/nuoc-ep-dua-hau': '/cach-lam-nuoc-ep-dua-hau-bac-ha',
  '/cach-nau-nuoc-ep-dua-hau-bac-ha': '/cach-lam-nuoc-ep-dua-hau-bac-ha',
  '/cach-lam-nuoc-ep-dua-hau': '/cach-lam-nuoc-ep-dua-hau-bac-ha',
  '/cach-nau-nuoc-ep-dua-hau': '/cach-lam-nuoc-ep-dua-hau-bac-ha',
  '/cach-lam-nuoc-ep-dua-hau-bac-ha-thom-mat-giai-nhiet': '/cach-lam-nuoc-ep-dua-hau-bac-ha',
  '/cach-lam-nuoc-ep-dua-hau-bac-ha-thom-mat-giai-nhiet-don-gian-tai-nha': '/cach-lam-nuoc-ep-dua-hau-bac-ha',
  '/tra-dau-tam-tuyet': '/cach-lam-tra-dau-tam-tuyet',
  '/tra-dau-tam': '/cach-lam-tra-dau-tam-tuyet',
  '/cach-nau-tra-dau-tam-tuyet': '/cach-lam-tra-dau-tam-tuyet',
  '/cach-lam-tra-dau-tam': '/cach-lam-tra-dau-tam-tuyet',
  '/cach-nau-tra-dau-tam': '/cach-lam-tra-dau-tam-tuyet',
  '/cach-lam-tra-dau-tam-tuyet-thanh-mat-giai-nhiet': '/cach-lam-tra-dau-tam-tuyet',
  '/cach-lam-tra-dau-tam-tuyet-thom-mat-giai-nhiet-don-gian-tai-nha': '/cach-lam-tra-dau-tam-tuyet',
};

const AI_ADVISOR_FAQS: Array<{ question: string; answer: string }> = [
  {
    question: 'Trợ lý gợi ý món ăn dựa vào những thông tin gì?',
    answer:
      'Trợ lý sẽ lắng nghe thời điểm trong ngày (bữa sáng, trưa hay tối), mức tiền bạn muốn chi, cảm xúc hiện tại của bạn, thời tiết bên ngoài và cả những mong muốn riêng như thích ăn thanh đạm, ăn chay hay hạn chế đồ dầu mỡ.',
  },
  {
    question: 'Món ăn được gợi ý có dễ tìm mua trên các app giao hàng không?',
    answer:
      'Rất dễ tìm! Toàn bộ hơn 160 món ăn trong danh sách đều là những món ăn quen thuộc, phổ biến khắp mọi ngõ phố Việt Nam. Kèm theo mỗi món luôn có sẵn nút mở nhanh ShopeeFood, GrabFood hoặc BeFood để bạn đặt ngay.',
  },
  {
    question: 'Dùng trợ lý gợi ý món ăn có mất phí hay bắt buộc đăng ký không?',
    answer:
      'Hoàn toàn miễn phí và không cần đăng ký tài khoản! Bạn có thể thoải mái hỏi và nhận gợi ý món ăn bao nhiêu lần tùy thích mỗi ngày mà không bị làm phiền bởi quảng cáo.',
  },
  {
    question: 'Nếu mình bị dị ứng đồ ăn hay ăn chay thì trợ lý có giúp được không?',
    answer:
      "Chắc chắn có! Bạn chỉ cần gõ yêu cầu như 'mình không ăn được hải sản', 'hôm nay mình ăn chay' hay 'không ăn cay', trợ lý sẽ tự động chọn lọc những món an toàn và thơm ngon nhất cho bạn.",
  },
  {
    question: 'Trợ lý có biết mình ở thành phố nào để gợi ý đúng món địa phương không?',
    answer:
      'Có! Bạn có thể chọn nhanh tỉnh/thành phố trên thanh menu hoặc cho phép định vị. Trợ lý sẽ ưu tiên những món ăn mang nét đặc sắc và các quán ngon đúng điệu quanh nơi bạn sinh sống.',
  },
  {
    question: 'Nếu muốn tự nấu cơm tại nhà thì có xem được nguyên liệu không?',
    answer:
      'Có sẵn luôn! Mỗi món ăn đều có ghi rõ nguyên liệu chính, mức calo ước tính và mẹo nhỏ khi ăn giúp bạn dễ dàng ghé chợ mua đồ và vào bếp nấu bữa cơm ấm cúng cho gia đình.',
  },
];

function injectAiAdvisorSeo(baseHtml: string): string {
  const canonicalUrl = 'https://angigio.com/ai-goi-y-mon-an';
  const title = 'Trợ Lý AI Gợi Ý Món Ăn - Chọn Món Ngon Theo Gu & Đặt Ship Gần Bạn | Ăn Gì Giờ';
  const desc =
    'Gợi ý món ăn thông minh và gần gũi: Chọn món ngon mỗi ngày theo tâm trạng, thời tiết, ngân sách và sở thích ăn uống. Tự động kết nối quán ngon gần bạn.';
  const keywords =
    'trợ lý ai món ăn, ai gợi ý món ăn, hôm nay ăn gì ai, gợi ý món ăn thông minh, tìm món theo thời tiết, tìm món theo tâm trạng, đặt món giao tận nơi';
  const imageUrl = 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&auto=format&fit=crop&q=80';
  const imageAlt = 'Trợ Lý AI Gợi Ý Món Ăn Chuẩn Vị - Hôm Nay Ăn Gì';

  const aiSchema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: title,
        description: desc,
        inLanguage: 'vi-VN',
        isPartOf: {
          '@type': 'WebSite',
          '@id': 'https://angigio.com/#website',
          name: 'Hôm Nay Ăn Gì',
          url: 'https://angigio.com/',
        },
      },
      {
        '@type': 'SoftwareApplication',
        name: 'Trợ Lý Gợi Ý Món Ăn - Hôm Nay Ăn Gì',
        operatingSystem: 'Web, iOS, Android',
        applicationCategory: 'FoodAndDrinkApplication',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'VND',
        },
        description: 'Người bạn đồng hành giải đáp câu hỏi Hôm nay ăn gì mỗi ngày theo tâm trạng, thời tiết và ngân sách.',
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${canonicalUrl}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Trang Chủ', item: 'https://angigio.com/' },
          { '@type': 'ListItem', position: 2, name: 'Trợ Lý Gợi Ý Món Ăn', item: canonicalUrl },
        ],
      },
      {
        '@type': 'FAQPage',
        '@id': `${canonicalUrl}#faq`,
        mainEntity: AI_ADVISOR_FAQS.map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: { '@type': 'Answer', text: faq.answer },
        })),
      },
    ],
  };

  const faqHtml = AI_ADVISOR_FAQS.map(
    (faq, idx) =>
      `<article style="padding: 1rem 1.125rem; background: #fafaf9; border: 1px solid #e7e5e4; border-radius: 0.75rem;">
        <h3 style="font-size: 1rem; font-weight: 700; color: #1c1917; margin: 0 0 0.4rem 0;">${idx + 1}. ${escapeHtml(faq.question)}</h3>
        <p style="font-size: 0.925rem; color: #57534e; margin: 0; line-height: 1.65;">${escapeHtml(faq.answer)}</p>
      </article>`
  ).join('\n');

  const bodyHtml = `<main id="prerender-content" style="max-width: 58rem; margin: 2rem auto; padding: 0 1rem; font-family: 'Be Vietnam Pro', system-ui, sans-serif; color: #1c1917; line-height: 1.7;">
        <nav aria-label="Breadcrumb" style="font-size: 0.85rem; color: #78716c; margin-bottom: 1rem;">
          <a href="/" style="color: #ea580c; text-decoration: none;">Trang chủ</a> &rsaquo;
          <span>Trợ Lý AI Gợi Ý Món Ăn</span>
        </nav>
        <header style="margin-bottom: 2rem; padding-bottom: 1.5rem; border-bottom: 1px solid #e7e5e4;">
          <h1 style="font-size: 1.9rem; font-weight: 800; line-height: 1.3; margin: 0 0 0.9rem 0; color: #0c0a09;">Trợ Lý AI Gợi Ý Món Ăn - Chọn Món Ngon Theo Gu &amp; Đặt Ship Gần Bạn</h1>
          <p style="color: #44403c; font-size: 1rem; line-height: 1.7; margin: 0 0 0.85rem 0;">
            Mỗi ngày cứ đến bữa trưa hay bữa tối, câu hỏi quen thuộc nhất mà ai trong chúng ta cũng từng băn khoăn là: <strong>&ldquo;Hôm nay ăn gì bây giờ?&rdquo;</strong>. Thay vì lướt app giao đồ ăn hàng chục phút mà vẫn chưa chốt được, Trợ Lý AI Gợi Ý Món Ăn của <strong>Hôm Nay Ăn Gì</strong> sẽ lắng nghe đúng tâm trạng, thời tiết, ngân sách và nguyên liệu bạn thích để đề xuất ngay những món Việt chuẩn vị nhất.
          </p>
          <p style="color: #57534e; font-size: 0.95rem; line-height: 1.65; margin: 0 0 1.25rem 0;">
            Hỗ trợ gợi ý nhanh từ kho hơn 160+ món ăn 3 miền Bắc – Trung – Nam, từ cơm nhà bình dân 35.000đ, bún phở nóng hổi ngày mưa, thực đơn Eat Clean ít calo đến lẩu nướng tụ tập bạn bè, kèm liên kết mở nhanh ShopeeFood, GrabFood, BeFood hoặc xem công thức tự nấu tại nhà.
          </p>
        </header>
        <section style="margin-bottom: 2rem;">
          <h2 style="font-size: 1.35rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.75rem 0;">5 Tiêu Chí Giúp Trợ Lý AI Hiểu Đúng Khẩu Vị Của Bạn</h2>
          <ol style="padding-left: 1.25rem; margin: 0; color: #44403c; display: grid; gap: 0.65rem;">
            <li><strong>Tâm trạng &amp; năng lượng hôm nay:</strong> Mệt mỏi cần tô phở bò nóng hổi hồi sức, hay vui vẻ cuối tuần tụ tập cùng bún đậu, lẩu riêu cua bắp bò.</li>
            <li><strong>Tiết trời nắng nóng hay mưa se lạnh:</strong> Trưa hè oi ả ưu tiên canh chua thanh mát, gỏi cuốn; chiều mưa rả rích chọn món kho đậm đà hoặc lẩu ấm bụng.</li>
            <li><strong>Ngân sách chi tiêu thực tế:</strong> Gợi ý chính xác suất cơm bình dân 35.000đ – 55.000đ, combo văn phòng hoặc bữa tiệc gia đình 150.000đ – 300.000đ.</li>
            <li><strong>Chế độ ăn uống &amp; dị ứng riêng:</strong> Dễ dàng lọc món Eat Clean, ăn chay mùng một rằm, ít dầu mỡ, không cay hoặc tránh hải sản.</li>
            <li><strong>Địa điểm quán ngon gần khu vực:</strong> Ưu tiên món phổ biến dễ tìm tại Hà Nội, TP.HCM, Đà Nẵng, Hải Phòng, Cần Thơ để đặt giao nhanh còn nóng hổi.</li>
          </ol>
        </section>
        <section style="margin-bottom: 2rem;">
          <h2 style="font-size: 1.35rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.75rem 0;">6 Kịch Bản &amp; Câu Hỏi Mẫu Bạn Có Thể Nhờ Trợ Lý Tư Vấn</h2>
          <ul style="list-style: none; padding: 0; margin: 0; display: grid; gap: 0.75rem;">
            <li style="padding: 0.9rem 1rem; background: #ffffff; border: 1px solid #e7e5e4; border-radius: 0.75rem;"><strong>Bữa trưa văn phòng ngày mưa (50k–60k):</strong> <em>&ldquo;Trưa nay trời mưa se lạnh, ví còn khoảng 50k–60k, ăn gì cho ấm bụng mà tỉnh táo làm việc chiều?&rdquo;</em> &rarr; Gợi ý Cơm niêu bò sốt tiêu đen hoặc Bún bò Huế.</li>
            <li style="padding: 0.9rem 1rem; background: #ffffff; border: 1px solid #e7e5e4; border-radius: 0.75rem;"><strong>Bữa tối nhẹ bụng, ít dầu mỡ:</strong> <em>&ldquo;Tối nay muốn ăn thanh đạm, nhiều rau xanh, ít calo để dễ tiêu và ngủ ngon.&rdquo;</em> &rarr; Gợi ý Gỏi cuốn tôm thịt, Salad ức gà áp chảo hoặc Canh chua cá lóc.</li>
            <li style="padding: 0.9rem 1rem; background: #ffffff; border: 1px solid #e7e5e4; border-radius: 0.75rem;"><strong>Tụ tập hội bạn 4 người cuối tuần:</strong> <em>&ldquo;Tối thứ 7 nhóm 4 người muốn ăn gì lai rai vui vẻ tầm 120k mỗi người.&rdquo;</em> &rarr; Gợi ý Lẩu riêu cua bắp bò, Lẩu gà lá é hoặc Nướng ngói.</li>
            <li style="padding: 0.9rem 1rem; background: #ffffff; border: 1px solid #e7e5e4; border-radius: 0.75rem;"><strong>Mở tủ lạnh còn thịt heo chưa biết nấu gì:</strong> <em>&ldquo;Trong tủ đang có thịt băm và sườn non, gợi ý giúp mình món canh thanh ngọt dễ nấu.&rdquo;</em> &rarr; Xem ngay bộ <a href="/thit-heo-nau-canh-gi-ngon-goi-y-12-mon-canh-de-nau" style="color: #ea580c;">12 món canh thịt heo dễ nấu</a>.</li>
            <li style="padding: 0.9rem 1rem; background: #ffffff; border: 1px solid #e7e5e4; border-radius: 0.75rem;"><strong>Chống ngán ngày nắng nóng:</strong> <em>&ldquo;Mấy hôm nay ngán đồ chiên kho quá, có món gì chua ngọt đổi vị dễ ăn không?&rdquo;</em> &rarr; Khám phá gợi ý <a href="/an-gi-cho-do-ngan-goi-y-mon-ngon-doi-vi-de-an-cho-ca-nha" style="color: #ea580c;">ăn gì cho đỡ ngán đổi vị cả nhà</a>.</li>
            <li style="padding: 0.9rem 1rem; background: #ffffff; border: 1px solid #e7e5e4; border-radius: 0.75rem;"><strong>Ngày ăn chay / Eat Clean lành mạnh:</strong> <em>&ldquo;Hôm nay mình ăn chay, không ăn hành tỏi, gợi ý 3 món đủ đạm thực vật.&rdquo;</em> &rarr; Đậu hũ sốt cà chua nấm rơm, Bún chả giò chay, Canh chua nấm đậu hũ.</li>
          </ul>
        </section>
        <section style="margin-bottom: 2rem;">
          <h2 style="font-size: 1.35rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.75rem 0;">Hướng Dẫn 3 Bước Dùng Trợ Lý AI Chọn Món Nhanh</h2>
          <ol style="padding-left: 1.25rem; margin: 0; color: #44403c; display: grid; gap: 0.5rem;">
            <li><strong>Bước 1 – Chia sẻ nhu cầu bữa ăn:</strong> Chọn nhanh thẻ gợi ý sẵn (bữa trưa, bữa tối, tiết kiệm, trời mưa, ăn nhẹ) hoặc nhập tự nhiên mong muốn của bạn.</li>
            <li><strong>Bước 2 – Nhận phân tích &amp; 3–5 món chuẩn gu:</strong> Hệ thống gợi ý ngay món phù hợp kèm mô tả hương vị, mức calo tham khảo và lý do hợp bối cảnh.</li>
            <li><strong>Bước 3 – Đặt ship hoặc xem công thức tự nấu:</strong> Nhấn mở quán gần bạn trên ShopeeFood, GrabFood, BeFood hoặc bấm xem công thức nấu tại nhà chi tiết từng bước.</li>
          </ol>
        </section>
        <section style="margin-bottom: 2rem;">
          <h2 style="font-size: 1.35rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.85rem 0;">Câu Hỏi Thường Gặp Về Trợ Lý AI Gợi Ý Món Ăn (FAQ)</h2>
          <section style="display: grid; gap: 0.75rem;">
            ${faqHtml}
          </section>
        </section>
        <footer style="padding-top: 1.25rem; border-top: 1px solid #e7e5e4; font-size: 0.92rem; color: #57534e;">
          <p style="margin: 0 0 0.5rem 0;"><strong>Khám phá thêm trên Hôm Nay Ăn Gì:</strong></p>
          <nav aria-label="Liên kết nội bộ" style="display: flex; flex-wrap: wrap; gap: 0.75rem 1.25rem;">
            <a href="/" style="color: #ea580c;">Tarot Ẩm Thực 12 Cung Hoàng Đạo</a>
            <a href="/vong-quay" style="color: #ea580c;">Vòng Quay Ăn Gì Trong 3 Giây</a>
            <a href="/lich-an-theo-tuan" style="color: #ea580c;">Lịch Ăn Theo Tuần 7 Ngày</a>
            <a href="/mon-ngon" style="color: #ea580c;">Thực Đơn 160+ Món Ngon</a>
            <a href="/cach-nau-mon-ngon" style="color: #ea580c;">Công Thức Nấu Món Ngon</a>
            <a href="/quan-ngon" style="color: #ea580c;">Top Quán Ngon Gần Bạn</a>
            <a href="/blog" style="color: #ea580c;">Blog Ẩm Thực &amp; Mẹo Nhà Bếp</a>
          </nav>
          <nav aria-label="Liên kết chân trang" style="display: flex; flex-wrap: wrap; gap: 0.5rem 1rem; margin-top: 0.75rem; font-size: 0.85rem;">
            <a href="/gioi-thieu" style="color: #57534e;">Giới Thiệu</a>
            <a href="/lien-he" style="color: #57534e;">Liên Hệ</a>
            <a href="/chinh-sach-bao-mat" style="color: #57534e;">Chính Sách Bảo Mật</a>
            <a href="/dieu-khoan-su-dung" style="color: #57534e;">Điều Khoản Sử Dụng</a>
          </nav>
        </footer>
      </main>`;

  let html = replaceHomepageGraphWithSiteIdentity(baseHtml)
    .replace(/<title>.*?<\/title>/i, `<title>${escapeXml(title)}</title>`)
    .replace(/<meta\s+name="title"\s+content=".*?"\s*\/?>/i, `<meta name="title" content="${escapeXml(title)}" />`)
    .replace(/<meta\s+name="description"\s+content=".*?"\s*\/?>/i, `<meta name="description" content="${escapeXml(desc)}" />`)
    .replace(/<meta\s+name="keywords"\s+content=".*?"\s*\/?>/i, `<meta name="keywords" content="${escapeXml(keywords)}" />`)
    .replace(/<link\s+rel="canonical"\s+href=".*?"\s*\/?>/i, `<link rel="canonical" href="${canonicalUrl}" />`)
    .replace(/<link\s+rel="image_src"\s+href=".*?"\s*\/?>/i, `<link rel="image_src" href="${imageUrl}" />`)
    .replace(/<meta\s+property="og:title"\s+content=".*?"\s*\/?>/i, `<meta property="og:title" content="${escapeXml(title)}" />`)
    .replace(/<meta\s+property="og:description"\s+content=".*?"\s*\/?>/i, `<meta property="og:description" content="${escapeXml(desc)}" />`)
    .replace(/<meta\s+property="og:url"\s+content=".*?"\s*\/?>/i, `<meta property="og:url" content="${canonicalUrl}" />`)
    .replace(/<meta\s+property="og:image"\s+content=".*?"\s*\/?>/i, `<meta property="og:image" content="${imageUrl}" />`)
    .replace(/<meta\s+property="og:image:alt"\s+content=".*?"\s*\/?>/i, `<meta property="og:image:alt" content="${escapeXml(imageAlt)}" />`)
    .replace(/<meta\s+name="twitter:title"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:title" content="${escapeXml(title)}" />`)
    .replace(/<meta\s+name="twitter:description"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:description" content="${escapeXml(desc)}" />`)
    .replace(/<meta\s+name="twitter:url"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:url" content="${canonicalUrl}" />`)
    .replace(/<meta\s+name="twitter:image"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:image" content="${imageUrl}" />`)
    .replace(/<meta\s+name="twitter:image:alt"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:image:alt" content="${escapeXml(imageAlt)}" />`);

  html = html.replace(
    '</head>',
    `    <script id="ai-advisor-jsonld" type="application/ld+json">\n${JSON.stringify(aiSchema, null, 2)}\n    </script>\n  </head>`
  );

  if (html.includes('<div id="root">')) {
    html = html.replace(/<div id="root">[\s\S]*?<\/div>/, `<div id="root">\n      ${bodyHtml}\n    </div>`);
  }

  return html;
}

async function fetchManifestFromFirestore(): Promise<{
  ok: boolean;
  posts: Array<Record<string, any>>;
  deletedSlugs: string[];
}> {
  const cfg = getFirebaseConfig();
  if (!cfg) return { ok: false, posts: [], deletedSlugs: [] };

  const now = Date.now();
  if (_warmManifestCache && now - _warmManifestCache.ts < SEO_WARM_CACHE_TTL_MS) {
    return _warmManifestCache.data;
  }
  if (now < _seoFirestoreQuotaUntil) {
    return { ok: false, posts: [], deletedSlugs: [] };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents/meta/blog_sync?key=${encodeURIComponent(cfg.apiKey)}`;
    const res = await fetch(url, { signal: controller.signal });
    if (res.status === 429 || res.status === 403) {
      _seoFirestoreQuotaUntil = Date.now() + SEO_QUOTA_COOLDOWN_MS;
      return { ok: false, posts: [], deletedSlugs: [] };
    }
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

    const data = { ok: true, posts, deletedSlugs };
    _warmManifestCache = { ts: Date.now(), data };
    return data;
  } catch {
    return { ok: false, posts: [], deletedSlugs: [] };
  } finally {
    clearTimeout(timer);
  }
}

function renderBlogCardLi(post: Record<string, any>): string {
  const cleanSlug = String(post.slug || post.id || '')
    .toLowerCase()
    .trim()
    .replace(/^\//, '')
    .replace(/\/$/, '');
  const title = String(post.title || cleanSlug).trim();
  const excerpt = String(post.excerpt || '').trim();
  const category = resolveEffectiveBlogCategory({
    slug: cleanSlug,
    id: post.id,
    title,
    category: post.category,
    categoryExplicit: post.categoryExplicit,
  });
  const catCfg = getBlogCategoryByName(category);
  const publishDate = String(post.publishDate || '').trim();
  const metaHtml = [
    catCfg
      ? `<a href="${escapeHtml(catCfg.path)}" style="color: #ea580c; font-weight: 600; text-decoration: none;">${escapeHtml(category)}</a>`
      : escapeHtml(category),
    publishDate ? escapeHtml(publishDate) : '',
  ]
    .filter(Boolean)
    .join(' • ');

  return `<li data-blog-slug="${escapeHtml(cleanSlug)}" data-blog-category="${escapeHtml(category)}" data-blog-category-slug="${escapeHtml(catCfg?.slug || '')}" style="padding: 1rem 1.125rem; background: #ffffff; border: 1px solid #e7e5e4; border-radius: 0.85rem;">
            <article>
              ${metaHtml ? `<p style="font-size: 0.78rem; color: #78716c; margin: 0 0 0.3rem 0;">${metaHtml}</p>` : ''}
              <h3 style="font-size: 1.08rem; font-weight: 700; margin: 0 0 0.4rem 0; line-height: 1.4;">
                <a href="/${escapeHtml(cleanSlug)}" style="color: #0c0a09; text-decoration: none;">${escapeHtml(title)}</a>
              </h3>
              ${excerpt ? `<p style="font-size: 0.9rem; color: #57534e; margin: 0 0 0.5rem 0; line-height: 1.6;">${escapeHtml(excerpt)}</p>` : ''}
              <p style="font-size: 0.85rem; margin: 0;"><a href="/${escapeHtml(cleanSlug)}" style="color: #ea580c; font-weight: 600; text-decoration: none;">Đọc chi tiết &rarr;</a></p>
            </article>
          </li>`;
}

const BLOG_SSR_PAGE_SIZE = 15;

function buildDynamicBlogPageHref(page: number, basePath = '/blog'): string {
  return page <= 1 ? basePath : `${basePath}?page=${page}`;
}

function decodeBasicEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function extractBlogItemFromLi(liHtml: string): { slug: string; title: string; category: string } | null {
  const slugMatch = liHtml.match(/data-blog-slug="([^"]+)"/i);
  const slug = slugMatch ? slugMatch[1].trim() : '';
  if (!slug) return null;
  const titleMatch = liHtml.match(/<h3[^>]*>\s*<a[^>]*>([\s\S]*?)<\/a>/i);
  const rawTitle = titleMatch ? titleMatch[1].replace(/<[^>]+>/g, '').trim() : slug;
  const title = decodeBasicEntities(rawTitle) || slug;
  const catAttrMatch = liHtml.match(/data-blog-category="([^"]+)"/i);
  const rawCat = catAttrMatch ? decodeBasicEntities(catAttrMatch[1].trim()) : '';
  const category = resolveEffectiveBlogCategory({ slug, title, category: rawCat });
  return { slug, title, category };
}

function buildDynamicBlogIndexJsonLd(
  pageLis: string[],
  safePage: number,
  categoryCfg?: SeoBlogCategoryCfg | null
): string {
  const basePath = categoryCfg ? categoryCfg.path : '/blog';
  const pageHref = buildDynamicBlogPageHref(safePage, basePath);
  const pageCanonical = `https://angigio.com${pageHref}`;
  const baseTitle = categoryCfg
    ? categoryCfg.seoTitle
    : 'Blog Ẩm Thực - Cẩm Nang Món Ngon & Mẹo Bếp | Ăn Gì Giờ';
  const pageName =
    safePage > 1
      ? `${categoryCfg ? categoryCfg.name : 'Blog Ẩm Thực'} - Trang ${safePage} | Ăn Gì Giờ`
      : baseTitle;
  const baseDesc = categoryCfg
    ? categoryCfg.seoDescription
    : 'Khám phá Blog Ẩm Thực chia sẻ cẩm nang nấu ăn chuẩn vị, mẹo vặt nhà bếp, gợi ý thực đơn gia đình, kiến thức dinh dưỡng và văn hóa ẩm thực Việt Nam.';
  const pageDesc = safePage > 1 ? `Trang ${safePage} - ${baseDesc}` : baseDesc;

  const items = pageLis
    .map(extractBlogItemFromLi)
    .filter((item): item is { slug: string; title: string; category: string } => Boolean(item));

  const breadcrumbItems: Array<Record<string, any>> = [
    { '@type': 'ListItem', position: 1, name: 'Trang Chủ', item: 'https://angigio.com/' },
    { '@type': 'ListItem', position: 2, name: 'Blog Ẩm Thực', item: 'https://angigio.com/blog' },
  ];
  if (categoryCfg) {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: breadcrumbItems.length + 1,
      name: categoryCfg.name,
      item: `https://angigio.com${categoryCfg.path}`,
    });
  }
  if (safePage > 1) {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: breadcrumbItems.length + 1,
      name: `Trang ${safePage}`,
      item: pageCanonical,
    });
  }

  const schemaObj = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${pageCanonical}#webpage`,
        url: pageCanonical,
        name: pageName,
        description: pageDesc,
        inLanguage: 'vi-VN',
        isPartOf: {
          '@type': 'WebSite',
          '@id': 'https://angigio.com/#website',
          name: 'Hôm Nay Ăn Gì',
          url: 'https://angigio.com/',
        },
      },
      {
        '@type': 'Blog',
        '@id': 'https://angigio.com/blog#blog',
        url: 'https://angigio.com/blog',
        name: 'Blog Ẩm Thực Hôm Nay Ăn Gì',
        description: 'Cẩm nang món ngon mỗi ngày, bí quyết nấu ăn và thực đơn gia đình Việt.',
        publisher: { '@id': 'https://angigio.com/#organization' },
      },
      {
        '@type': 'ItemList',
        '@id': `${pageCanonical}#itemlist`,
        numberOfItems: items.length,
        itemListElement: items.map((item, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: item.title,
          url: `https://angigio.com/${item.slug}`,
        })),
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${pageCanonical}#breadcrumb`,
        itemListElement: breadcrumbItems,
      },
    ],
  };

  return `<script id="blog-index-jsonld" type="application/ld+json">\n${JSON.stringify(schemaObj, null, 2)}\n    </script>`;
}

function buildDynamicBlogPaginationNav(safePage: number, totalPages: number, basePath = '/blog'): string {
  if (totalPages <= 1) return '';
  const items: Array<number | 'ellipsis'> = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) items.push(i);
  } else {
    items.push(1);
    const left = Math.max(2, safePage - 1);
    const right = Math.min(totalPages - 1, safePage + 1);
    if (left > 2) items.push('ellipsis');
    for (let p = left; p <= right; p++) items.push(p);
    if (right < totalPages - 1) items.push('ellipsis');
    items.push(totalPages);
  }

  const parts: string[] = [];
  if (safePage > 1) {
    parts.push(`<a href="${buildDynamicBlogPageHref(safePage - 1, basePath)}" rel="prev" style="padding: 0.4rem 0.75rem; border: 1px solid #e7e5e4; border-radius: 0.5rem; color: #44403c; text-decoration: none; font-weight: 600;">&larr; Trang trước</a>`);
  }
  for (const item of items) {
    if (item === 'ellipsis') {
      parts.push(`<span style="padding: 0.4rem 0.35rem; color: #78716c;">&hellip;</span>`);
      continue;
    }
    if (item === safePage) {
      parts.push(`<a href="${buildDynamicBlogPageHref(item, basePath)}" aria-current="page" style="padding: 0.4rem 0.75rem; border: 1px solid #ea580c; background: #ea580c; color: #ffffff; border-radius: 0.5rem; text-decoration: none; font-weight: 700;">${item}</a>`);
    } else {
      parts.push(`<a href="${buildDynamicBlogPageHref(item, basePath)}" style="padding: 0.4rem 0.75rem; border: 1px solid #e7e5e4; background: #ffffff; color: #44403c; border-radius: 0.5rem; text-decoration: none; font-weight: 600;">${item}</a>`);
    }
  }
  if (safePage < totalPages) {
    parts.push(`<a href="${buildDynamicBlogPageHref(safePage + 1, basePath)}" rel="next" style="padding: 0.4rem 0.75rem; border: 1px solid #e7e5e4; border-radius: 0.5rem; color: #44403c; text-decoration: none; font-weight: 600;">Trang sau &rarr;</a>`);
  }
  return `<nav id="blog-ssr-pagination" aria-label="Phân trang Blog" style="margin-top: 1.5rem; display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 0.45rem; font-size: 0.9rem;">
            ${parts.join('\n            ')}
          </nav>`;
}

function buildBlogCategoryNavLinksHtml(
  categoryCounts: Map<string, number>,
  totalAllCount: number,
  categoryCfg?: SeoBlogCategoryCfg | null
): string {
  const links: string[] = [
    `<a href="/blog" style="padding: 0.35rem 0.7rem; border-radius: 0.5rem; text-decoration: none; font-weight: 700; ${!categoryCfg ? 'background: #ea580c; color: #ffffff;' : 'background: #f5f5f4; color: #44403c;'}">Tất Cả (${totalAllCount})</a>`,
  ];
  for (const cfg of BLOG_CATEGORY_CONFIGS) {
    const cnt = categoryCounts.get(cfg.name) || 0;
    if (cnt === 0 && cfg.slug !== categoryCfg?.slug) continue;
    const isActive = categoryCfg?.slug === cfg.slug;
    links.push(
      `<a href="${escapeHtml(cfg.path)}" style="padding: 0.35rem 0.7rem; border-radius: 0.5rem; text-decoration: none; font-weight: 700; ${isActive ? 'background: #ea580c; color: #ffffff;' : 'background: #f5f5f4; color: #44403c;'}">${escapeHtml(cfg.name)} (${cnt})</a>`
    );
  }
  return links.join('\n          ');
}

function applyBlogHeadPaginationMeta(
  html: string,
  safePage: number,
  totalPages: number,
  pageLis: string[] = [],
  categoryCfg?: SeoBlogCategoryCfg | null,
  totalCount = 1
): string {
  const basePath = categoryCfg ? categoryCfg.path : '/blog';
  const pageHref = buildDynamicBlogPageHref(safePage, basePath);
  const canonicalUrl = `https://angigio.com${pageHref}`;
  const baseTitle = categoryCfg
    ? categoryCfg.seoTitle
    : 'Blog Ẩm Thực - Cẩm Nang Món Ngon & Mẹo Bếp | Ăn Gì Giờ';
  const baseDesc = categoryCfg
    ? categoryCfg.seoDescription
    : 'Khám phá Blog Ẩm Thực chia sẻ cẩm nang nấu ăn chuẩn vị, mẹo vặt nhà bếp, gợi ý thực đơn gia đình, kiến thức dinh dưỡng và văn hóa ẩm thực Việt Nam.';
  const title =
    safePage > 1
      ? `${categoryCfg ? categoryCfg.name : 'Blog Ẩm Thực'} - Trang ${safePage} | Ăn Gì Giờ`
      : baseTitle;
  const desc = safePage > 1 ? `Trang ${safePage} - ${baseDesc}` : baseDesc;

  let out = html
    .replace(/<link\s+rel="(?:prev|next)"\s+href=".*?"\s*\/?>\s*/gi, '')
    .replace(/<title>.*?<\/title>/i, `<title>${escapeXml(title)}</title>`)
    .replace(/<meta\s+name="title"\s+content=".*?"\s*\/?>/i, `<meta name="title" content="${escapeXml(title)}" />`)
    .replace(/<meta\s+name="description"\s+content=".*?"\s*\/?>/i, `<meta name="description" content="${escapeXml(desc)}" />`)
    .replace(/<meta\s+property="og:title"\s+content=".*?"\s*\/?>/i, `<meta property="og:title" content="${escapeXml(title)}" />`)
    .replace(/<meta\s+property="og:description"\s+content=".*?"\s*\/?>/i, `<meta property="og:description" content="${escapeXml(desc)}" />`)
    .replace(/<meta\s+property="og:url"\s+content=".*?"\s*\/?>/i, `<meta property="og:url" content="${canonicalUrl}" />`)
    .replace(/<meta\s+name="twitter:title"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:title" content="${escapeXml(title)}" />`)
    .replace(/<meta\s+name="twitter:description"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:description" content="${escapeXml(desc)}" />`)
    .replace(/<meta\s+name="twitter:url"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:url" content="${canonicalUrl}" />`)
    .replace(/<link\s+rel="canonical"\s+href=".*?"\s*\/?>/i, `<link rel="canonical" href="${canonicalUrl}" />`);

  if (categoryCfg) {
    out = out.replace(
      /<meta\s+name="keywords"\s+content=".*?"\s*\/?>/i,
      `<meta name="keywords" content="${escapeXml(categoryCfg.keywords)}" />`
    );
  }

  if (categoryCfg && totalCount === 0) {
    out = out
      .replace(/<meta\s+name="robots"\s+content=".*?"\s*\/?>/i, `<meta name="robots" content="noindex, follow" />`)
      .replace(/<meta\s+name="googlebot"\s+content=".*?"\s*\/?>/i, `<meta name="googlebot" content="noindex, follow" />`)
      .replace(/<meta\s+name="bingbot"\s+content=".*?"\s*\/?>/i, `<meta name="bingbot" content="noindex, follow" />`);
  }

  if (totalPages > 1) {
    const prevTag =
      safePage > 1
        ? `    <link rel="prev" href="https://angigio.com${buildDynamicBlogPageHref(safePage - 1, basePath)}" />\n`
        : '';
    const nextTag =
      safePage < totalPages
        ? `    <link rel="next" href="https://angigio.com${buildDynamicBlogPageHref(safePage + 1, basePath)}" />\n`
        : '';
    if (prevTag || nextTag) {
      out = out.replace('</head>', `${prevTag}${nextTag}  </head>`);
    }
  }

  const jsonLdTag = buildDynamicBlogIndexJsonLd(pageLis, safePage, categoryCfg);
  if (/<script\s+id="blog-index-jsonld"[^>]*>[\s\S]*?<\/script>/i.test(out)) {
    out = out.replace(/<script\s+id="blog-index-jsonld"[^>]*>[\s\S]*?<\/script>/i, jsonLdTag);
  } else {
    out = out.replace('</head>', `    ${jsonLdTag}\n  </head>`);
  }

  return out;
}

async function renderDynamicBlogPageHtml(
  baseHtml: string,
  rawPageNum = 1,
  categoryCfg?: SeoBlogCategoryCfg | null
): Promise<string> {
  const [blogBaseHtml, manifest] = await Promise.all([
    getBlogBaseHtml(),
    fetchManifestFromFirestore(),
  ]);

  const basePath = categoryCfg ? categoryCfg.path : '/blog';

  if (blogBaseHtml) {
    const excludedSlugs = new Set<string>(manifest.ok ? manifest.deletedSlugs : []);
    const activeManifestPosts: Array<Record<string, any>> = [];
    const activeManifestBySlug = new Map<string, Record<string, any>>();

    if (manifest.ok) {
      for (const p of manifest.posts) {
        const s = String(p.slug || p.id || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
        if (!s) continue;
        if (p.noIndex) {
          excludedSlugs.add(s);
          continue;
        }
        if (excludedSlugs.has(s) || activeManifestBySlug.has(s)) continue;
        const resolvedCat = resolveEffectiveBlogCategory({
          slug: s,
          id: p.id,
          title: p.title,
          category: p.category,
          categoryExplicit: p.categoryExplicit,
        });
        const normPost = { ...p, slug: s, category: resolvedCat };
        activeManifestBySlug.set(s, normPost);
        activeManifestPosts.push(normPost);
      }
    }

    const listMatch = blogBaseHtml.match(/<ul\s+id="blog-ssr-list"[^>]*>([\s\S]*?)<\/ul>/i);
    if (listMatch) {
      const existingItems: Array<{ slug: string; category: string; html: string }> = [];
      const liRegex = /<li\s+data-blog-slug="([^"]+)"[\s\S]*?<\/li>/gi;
      let m: RegExpExecArray | null;
      while ((m = liRegex.exec(listMatch[1])) !== null) {
        const liSlug = String(m[1] || '').toLowerCase().trim();
        if (!liSlug || excludedSlugs.has(liSlug) || activeManifestBySlug.has(liSlug)) {
          continue;
        }
        const meta = extractBlogItemFromLi(m[0]);
        existingItems.push({
          slug: liSlug,
          category: meta?.category || 'Bí Quyết Nấu Ăn',
          html: m[0],
        });
      }

      const freshItems = activeManifestPosts.map((p) => ({
        slug: p.slug,
        category: String(p.category || 'Bí Quyết Nấu Ăn'),
        html: renderBlogCardLi(p),
      }));
      const allItems = [...freshItems, ...existingItems];

      const categoryCounts = new Map<string, number>();
      for (const item of allItems) {
        categoryCounts.set(item.category, (categoryCounts.get(item.category) || 0) + 1);
      }

      const scopedItems = categoryCfg
        ? allItems.filter((item) => item.category === categoryCfg.name)
        : allItems;
      const totalCount = scopedItems.length;
      const totalGrid = Math.max(0, totalCount - 1);
      const totalPages = totalCount <= 1 ? 1 : Math.max(1, Math.ceil(totalGrid / BLOG_SSR_PAGE_SIZE));
      const safePage = Math.min(Math.max(1, rawPageNum), totalPages);
      const pageLis =
        safePage === 1
          ? scopedItems.slice(0, 1 + BLOG_SSR_PAGE_SIZE).map((i) => i.html)
          : scopedItems.slice(1 + (safePage - 1) * BLOG_SSR_PAGE_SIZE, 1 + safePage * BLOG_SSR_PAGE_SIZE).map((i) => i.html);
      const paginationNav = buildDynamicBlogPaginationNav(safePage, totalPages, basePath);
      const catNavHtml = buildBlogCategoryNavLinksHtml(categoryCounts, allItems.length, categoryCfg);

      const listSectionReplacement =
        pageLis.length > 0
          ? `<ul id="blog-ssr-list" style="list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1rem;">\n            ${pageLis.join('\n')}\n          </ul>${paginationNav ? `\n          ${paginationNav}` : ''}`
          : `<p style="color: #57534e;">Chuyên mục này đang được cập nhật bài viết mới. <a href="/blog" style="color: #ea580c; font-weight: 600;">Xem tất cả bài viết Blog Ẩm Thực &rarr;</a></p>`;

      let updated = blogBaseHtml
        .replace(/<nav\s+id="blog-ssr-pagination"[\s\S]*?<\/nav>\s*/i, '')
        .replace(/<ul\s+id="blog-ssr-list"[^>]*>[\s\S]*?<\/ul>/i, listSectionReplacement)
        .replace(
          /<nav\s+id="blog-ssr-categories"[^>]*>[\s\S]*?<\/nav>/i,
          `<nav id="blog-ssr-categories" aria-label="Chuyên mục Blog" style="display: flex; flex-wrap: wrap; gap: 0.45rem; margin-bottom: 1.5rem; font-size: 0.85rem;">\n          ${catNavHtml}\n        </nav>`
        );

      if (categoryCfg) {
        updated = updated
          .replace(
            /<h1([^>]*)>[\s\S]*?<\/h1>/i,
            `<h1$1>${escapeHtml(categoryCfg.h1)}${safePage > 1 ? ` (Trang ${safePage})` : ''}</h1>`
          )
          .replace(
            /(<header[^>]*>[\s\S]*?<\/h1>\s*<p[^>]*>)[\s\S]*?(<\/p>)/i,
            `$1\n            ${escapeHtml(categoryCfg.intro)}\n          $2`
          )
          .replace(
            /(<nav\s+aria-label="Breadcrumb"[^>]*>)[\s\S]*?(<\/nav>)/i,
            `$1\n          <a href="/" style="color: #ea580c; text-decoration: none;">Trang chủ</a> &rsaquo; <a href="/blog" style="color: #ea580c; text-decoration: none;">Blog Ẩm Thực</a> &rsaquo; ${
              safePage > 1
                ? `<a href="${escapeHtml(categoryCfg.path)}" style="color: #ea580c; text-decoration: none;">${escapeHtml(categoryCfg.name)}</a> &rsaquo; <span>Trang ${safePage}</span>`
                : `<span>${escapeHtml(categoryCfg.name)}</span>`
            }\n        $2`
          )
          .replace(
            /Tất Cả Bài Viết &amp; Cẩm Nang Nấu Ăn \(\d+ bài viết(?:\s*-\s*Trang\s*\d+\/\d+)?\)/,
            `Bài Viết Chuyên Mục ${escapeHtml(categoryCfg.name)} (${totalCount} bài viết${totalPages > 1 ? ` - Trang ${safePage}/${totalPages}` : ''})`
          );
      } else {
        updated = updated.replace(
          /Tất Cả Bài Viết &amp; Cẩm Nang Nấu Ăn \(\d+ bài viết(?:\s*-\s*Trang\s*\d+\/\d+)?\)/,
          `Tất Cả Bài Viết &amp; Cẩm Nang Nấu Ăn (${totalCount} bài viết${totalPages > 1 ? ` - Trang ${safePage}/${totalPages}` : ''})`
        );
        if (safePage > 1) {
          updated = updated
            .replace(
              /(Blog Ẩm Thực - Cẩm Nang Món Ngon &amp; Bí Quyết Nấu Nướng)(<\/h1>)/i,
              `$1 (Trang ${safePage})$2`
            )
            .replace(
              /(<nav\s+aria-label="Breadcrumb"[^>]*>[\s\S]*?)(<span>Blog Ẩm Thực<\/span>)([\s\S]*?<\/nav>)/i,
              `$1<a href="/blog" style="color: #ea580c; text-decoration: none;">Blog Ẩm Thực</a> &rsaquo; <span>Trang ${safePage}</span>$3`
            );
        }
      }
      return applyBlogHeadPaginationMeta(updated, safePage, totalPages, pageLis, categoryCfg, totalCount);
    }

    return applyBlogHeadPaginationMeta(blogBaseHtml, 1, 1, [], categoryCfg, categoryCfg ? 0 : 1);
  }

  // Emergency fallback if dist/blog-base.html wasn't bundled
  const excluded = new Set<string>(manifest.deletedSlugs);
  const allFallbackPosts = manifest.posts
    .filter((p) => {
      const s = String(p.slug || p.id || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
      return Boolean(s && !p.noIndex && !excluded.has(s));
    })
    .map((p) => ({
      ...p,
      category: resolveEffectiveBlogCategory({
        slug: p.slug || p.id,
        id: p.id,
        title: p.title,
        category: p.category,
        categoryExplicit: p.categoryExplicit,
      }),
    }));
  const categoryCounts = new Map<string, number>();
  for (const p of allFallbackPosts) {
    categoryCounts.set(p.category, (categoryCounts.get(p.category) || 0) + 1);
  }
  const scopedFallback = categoryCfg
    ? allFallbackPosts.filter((p) => p.category === categoryCfg.name)
    : allFallbackPosts;
  const allFallbackLis = scopedFallback.map(renderBlogCardLi);
  const totalCount = allFallbackLis.length;
  const totalGrid = Math.max(0, totalCount - 1);
  const totalPages = totalCount <= 1 ? 1 : Math.max(1, Math.ceil(totalGrid / BLOG_SSR_PAGE_SIZE));
  const safePage = Math.min(Math.max(1, rawPageNum), totalPages);
  const pageLis =
    safePage === 1
      ? allFallbackLis.slice(0, 1 + BLOG_SSR_PAGE_SIZE)
      : allFallbackLis.slice(1 + (safePage - 1) * BLOG_SSR_PAGE_SIZE, 1 + safePage * BLOG_SSR_PAGE_SIZE);
  const paginationNav = buildDynamicBlogPaginationNav(safePage, totalPages, basePath);
  const catNavHtml = buildBlogCategoryNavLinksHtml(categoryCounts, allFallbackPosts.length, categoryCfg);
  const h1Text = categoryCfg ? categoryCfg.h1 : 'Blog Ẩm Thực - Cẩm Nang Món Ngon & Bí Quyết Nấu Nướng';
  const desc = categoryCfg
    ? categoryCfg.intro
    : 'Khám phá Blog Ẩm Thực chia sẻ cẩm nang nấu ăn chuẩn vị, mẹo vặt nhà bếp, gợi ý thực đơn gia đình, kiến thức dinh dưỡng và văn hóa ẩm thực Việt Nam.';

  const fallbackBody = `<main id="prerender-content" style="max-width: 60rem; margin: 2rem auto; padding: 0 1rem; font-family: 'Be Vietnam Pro', system-ui, sans-serif; color: #1c1917; line-height: 1.7;">
        <header style="margin-bottom: 1.25rem; padding-bottom: 1.25rem; border-bottom: 1px solid #e7e5e4;">
          <h1 style="font-size: 1.9rem; font-weight: 800; line-height: 1.3; margin: 0 0 0.75rem 0;">${escapeHtml(h1Text)}${safePage > 1 ? ` (Trang ${safePage})` : ''}</h1>
          <p style="color: #57534e; margin: 0;">${escapeHtml(safePage > 1 ? `Trang ${safePage} - ${desc}` : desc)}</p>
        </header>
        <nav id="blog-ssr-categories" aria-label="Chuyên mục Blog" style="display: flex; flex-wrap: wrap; gap: 0.45rem; margin-bottom: 1.5rem; font-size: 0.85rem;">
          ${catNavHtml}
        </nav>
        ${
          pageLis.length > 0
            ? `<ul id="blog-ssr-list" style="list-style: none; padding: 0; margin: 0; display: grid; gap: 1rem;">
          ${pageLis.join('\n')}
        </ul>`
            : `<p style="color: #57534e;">Chuyên mục này đang được cập nhật bài viết mới. <a href="/blog" style="color: #ea580c; font-weight: 600;">Xem tất cả bài viết Blog Ẩm Thực &rarr;</a></p>`
        }
        ${paginationNav}
        <footer style="margin-top: 2rem; padding-top: 1rem; border-top: 1px solid #e7e5e4; font-size: 0.85rem; color: #57534e;">
          <nav aria-label="Liên kết chân trang" style="display: flex; flex-wrap: wrap; gap: 0.5rem 1rem;">
            <a href="/gioi-thieu" style="color: #57534e;">Giới Thiệu</a>
            <a href="/lien-he" style="color: #57534e;">Liên Hệ</a>
            <a href="/chinh-sach-bao-mat" style="color: #57534e;">Chính Sách Bảo Mật</a>
            <a href="/dieu-khoan-su-dung" style="color: #57534e;">Điều Khoản Sử Dụng</a>
            <a href="/chinh-sach-bien-tap" style="color: #57534e;">Chính Sách Biên Tập</a>
          </nav>
        </footer>
      </main>`;

  let html = applyBlogHeadPaginationMeta(
    replaceHomepageGraphWithSiteIdentity(baseHtml),
    safePage,
    totalPages,
    pageLis,
    categoryCfg,
    totalCount
  );

  if (html.includes('<div id="root">')) {
    html = html.replace(/<div id="root">[\s\S]*?<\/div>/, `<div id="root">\n      ${fallbackBody}\n    </div>`);
  }
  return html;
}

export default async function handler(req: any, res: any) {
  const rawQueryPath = Array.isArray(req?.query?.path) ? req.query.path[0] : req?.query?.path;
  let pathname = rawQueryPath ? String(rawQueryPath) : '';
  if (!pathname) {
    try {
      pathname = new URL(req?.url || '/', 'https://angigio.com').pathname;
    } catch {
      pathname = '/';
    }
  }
  const cleanPath = ('/' + pathname.replace(/^\/+/, '')).replace(/\/+$/, '') || '/';
  const normalizedRoute = cleanPath.toLowerCase();

  // Permanently removed legacy URLs from a prior domain owner -> 410 Gone
  if (normalizedRoute === '/huong-dan-cach-lam' || normalizedRoute.startsWith('/huong-dan-cach-lam/')) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return res.status(410).send(
      `<!doctype html><html lang="vi"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><meta name="robots" content="noindex, nofollow" /><title>410 Gone — Nội dung đã bị gỡ vĩnh viễn | Hôm Nay Ăn Gì</title></head><body style="margin:0;background:#fffbf5;color:#1c1917;font-family:system-ui,-apple-system,sans-serif;"><main style="max-width:42rem;margin:5rem auto;padding:0 1.25rem;text-align:center;"><h1 style="font-size:1.875rem;font-weight:800;margin-bottom:0.75rem;">410 — Nội dung không còn tồn tại</h1><p style="color:#57534e;line-height:1.6;margin-bottom:1.5rem;">Đường dẫn này thuộc hệ thống cũ và đã bị gỡ bỏ vĩnh viễn.</p><p><a href="/" style="color:#ea580c;font-weight:600;text-decoration:none;">Về trang chủ Hôm Nay Ăn Gì</a> &bull; <a href="/blog" style="color:#ea580c;font-weight:600;text-decoration:none;">Xem Blog Ẩm Thực</a></p></main></body></html>`
    );
  }

  const catHubCfg = normalizedRoute.startsWith('/blog/') ? getBlogCategoryBySlug(normalizedRoute) : null;

  let rawPageStr = Array.isArray(req?.query?.page) ? req.query.page[0] : req?.query?.page;
  if (rawPageStr === undefined || rawPageStr === '') {
    try {
      const sp = new URL(req?.url || '/', 'https://angigio.com').searchParams;
      if (sp.has('page')) rawPageStr = sp.get('page') || '0';
    } catch {
      rawPageStr = undefined;
    }
  }
  const hasExplicitPageParam = rawPageStr !== undefined && rawPageStr !== '';
  const parsedBlogPage = parseInt(String(rawPageStr || '1'), 10);
  if ((normalizedRoute === '/blog' || Boolean(catHubCfg)) && hasExplicitPageParam && (!Number.isFinite(parsedBlogPage) || parsedBlogPage <= 1)) {
    res.setHeader('Location', catHubCfg ? catHubCfg.path : '/blog');
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(301).end();
  }
  const blogPageNum = Number.isFinite(parsedBlogPage) && parsedBlogPage > 1 ? parsedBlogPage : 1;

  // Explicit 301 consolidation redirects (single-hop even for /blog/* paths)
  const explicitTarget = EXPLICIT_301_REDIRECTS[normalizedRoute];
  if (explicitTarget) {
    res.setHeader('Location', explicitTarget);
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(301).end();
  }

  const redirectAliases = getRedirectAliases();

  // 301 Redirect /blog/:slug -> canonical /:slug in a single hop (EXCEPT category hub routes /blog/<catSlug>)
  if (normalizedRoute.startsWith('/blog/') && normalizedRoute.length > 6 && !catHubCfg) {
    const cleanSlug = normalizedRoute.slice(6).replace(/^\/+/, '').replace(/\/$/, '');
    if (cleanSlug) {
      const candidate = `/${cleanSlug}`;
      const target = EXPLICIT_301_REDIRECTS[candidate] || redirectAliases[candidate] || candidate;
      res.setHeader('Location', target);
      res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
      return res.status(301).end();
    }
  }

  // 301 Redirect legacy /cach-nau-mon-ngon/:slug -> canonical /:slug in a single hop
  if (normalizedRoute.startsWith('/cach-nau-mon-ngon/') && normalizedRoute.length > 19) {
    const cleanSlug = normalizedRoute.slice(19).replace(/^\/+/, '').replace(/\/$/, '');
    if (cleanSlug) {
      const candidate = `/${cleanSlug}`;
      const target = EXPLICIT_301_REDIRECTS[candidate] || redirectAliases[candidate] || candidate;
      res.setHeader('Location', target);
      res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
      return res.status(301).end();
    }
  }

  // 301 Redirect all build-time alias routes (replaces <meta http-equiv="refresh">)
  const aliasTarget = redirectAliases[normalizedRoute];
  if (aliasTarget && aliasTarget !== normalizedRoute) {
    res.setHeader('Location', aliasTarget);
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(301).end();
  }

  const baseHtml = await getBaseHtml(req);

  if (normalizedRoute === '/blog' || Boolean(catHubCfg)) {
    const blogHtml = await renderDynamicBlogPageHtml(baseHtml, blogPageNum, catHubCfg);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=3600');
    return res.status(200).send(blogHtml);
  }

  if (normalizedRoute === '/ai-goi-y-mon-an') {
    const aiHtml = getPrerenderedStaticHtml('/ai-goi-y-mon-an') || injectAiAdvisorSeo(baseHtml);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).send(aiHtml);
  }

  if (cleanPath === '/admin' || cleanPath.startsWith('/admin/')) {
    const adminHtml = replaceHomepageGraphWithSiteIdentity(baseHtml)
      .replace(/<meta\s+name="robots"\s+content=".*?"\s*\/?>/i, `<meta name="robots" content="noindex, nofollow" />`)
      .replace(/<meta\s+name="googlebot"\s+content=".*?"\s*\/?>/i, `<meta name="googlebot" content="noindex, nofollow" />`)
      .replace(/<meta\s+name="bingbot"\s+content=".*?"\s*\/?>/i, `<meta name="bingbot" content="noindex, nofollow" />`)
      .replace(/<link\s+rel="canonical"\s+href=".*?"\s*\/?>/i, `<link rel="canonical" href="https://angigio.com/admin" />`);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    return res.status(200).send(adminHtml);
  }

  if (normalizedRoute === '/') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).send(baseHtml);
  }

  if (KNOWN_APP_ROUTES.has(normalizedRoute)) {
    const appHtml = getPrerenderedStaticHtml(normalizedRoute) || renderFallbackAppRouteHtml(baseHtml, normalizedRoute);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).send(appHtml);
  }

  const slug = normalizedRoute.replace(/^\//, '').trim();

  if (slug) {
    let localPostsList: Array<Record<string, any>> = [];
    let localMatched: Record<string, any> | null = null;
    const localCandidates = [
      path.join(process.cwd(), 'dist', 'custom_blog_posts.json'),
      path.join(process.cwd(), 'public', 'custom_blog_posts.json'),
    ];
    for (const lp of localCandidates) {
      try {
        if (fs.existsSync(lp)) {
          const arr = JSON.parse(fs.readFileSync(lp, 'utf-8'));
          if (Array.isArray(arr)) {
            localPostsList = arr;
            localMatched =
              arr.find(
                (p: any) =>
                  p &&
                  String(p.slug || p.id || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '') === slug
              ) || null;
          }
          break;
        }
      } catch {}
    }

    const lookup = await fetchSinglePostFromFirestore(slug);
    let resolvedPost: Record<string, any> | null =
      lookup.status === 'found' ? lookup.post : localMatched;

    if (lookup.status === 'found' && localMatched) {
      const cloudRev = Number(lookup.post.revision || (lookup.post.adminSaved ? 1 : 0));
      const localRev = Number(localMatched.revision || (localMatched.adminSaved ? 1 : 0));
      const cloudTime = lookup.post.updatedAt ? new Date(lookup.post.updatedAt).getTime() : 0;
      const localTime = localMatched.updatedAt ? new Date(localMatched.updatedAt).getTime() : 0;
      if (localRev > cloudRev || (localRev === cloudRev && localTime > cloudTime)) {
        resolvedPost = localMatched;
      } else {
        resolvedPost = {
          ...lookup.post,
          seoTitle: lookup.post.seoTitle?.trim() || localMatched.seoTitle,
          seoDescription: lookup.post.seoDescription?.trim() || localMatched.seoDescription,
          focusKeyword: lookup.post.focusKeyword?.trim() || localMatched.focusKeyword,
          faqs: Array.isArray(lookup.post.faqs) && lookup.post.faqs.length > 0 ? lookup.post.faqs : localMatched.faqs,
        };
      }
    }

    if (resolvedPost) {
      const canonicalSlug = String(resolvedPost.slug || '').toLowerCase().trim();
      if (canonicalSlug && canonicalSlug !== slug) {
        res.setHeader('Location', `/${canonicalSlug}`);
        res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=86400');
        return res.status(301).end();
      }
      const candidatePool =
        _warmManifestCache?.data?.posts && _warmManifestCache.data.posts.length > 0
          ? [..._warmManifestCache.data.posts, ...localPostsList]
          : localPostsList;
      const relatedPosts = computeRelatedBlogPosts(resolvedPost, candidatePool);
      const seoHtml = injectPostSeo(baseHtml, resolvedPost, relatedPosts);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=86400');
      return res.status(200).send(seoHtml);
    }

    // Serve static prerendered HTML for all recipe pages (/cach-nau-*, /cach-lam-*) and built-in blog posts
    const prerenderedHtml = getPrerenderedStaticHtml(normalizedRoute);
    if (prerenderedHtml) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
      return res.status(200).send(prerenderedHtml);
    }
  }

  const notFoundHtml = buildNotFoundHtml(baseHtml);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  return res.status(404).send(notFoundHtml);
}
