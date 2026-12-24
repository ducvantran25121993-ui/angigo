import {
  BlogCategoryConfig,
  BLOG_CATEGORY_CONFIGS,
  getBlogCategoryByName,
  resolveEffectiveBlogCategory,
} from '../data/blogCategories';

function escapeHtml(unsafe: string): string {
  if (!unsafe) return '';
  return String(unsafe)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const AI_ADVISOR_FAQS: Array<{ question: string; answer: string }> = [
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

export function buildAiAdvisorSchemaJsonLd(): Record<string, any> {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': 'https://angigio.com/ai-goi-y-mon-an#webpage',
        url: 'https://angigio.com/ai-goi-y-mon-an',
        name: 'Trợ Lý AI Gợi Ý Món Ăn Theo Gu & Thời Tiết | Ăn Gì Giờ',
        description:
          'Trợ lý AI gợi ý món ăn thông minh theo tâm trạng, thời tiết, ngân sách và khẩu vị của bạn. Chốt món ngon mỗi ngày trong vài giây và đặt ship gần bạn.',
        inLanguage: 'vi-VN',
        image: 'https://angigio.com/og-ai-goi-y-mon-an.jpg',
        primaryImageOfPage: {
          '@type': 'ImageObject',
          url: 'https://angigio.com/og-ai-goi-y-mon-an.jpg',
          width: 1200,
          height: 630,
        },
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
        '@id': 'https://angigio.com/ai-goi-y-mon-an#breadcrumb',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Trang Chủ',
            item: 'https://angigio.com/',
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Trợ Lý Gợi Ý Món Ăn',
            item: 'https://angigio.com/ai-goi-y-mon-an',
          },
        ],
      },
      {
        '@type': 'FAQPage',
        '@id': 'https://angigio.com/ai-goi-y-mon-an#faq',
        mainEntity: AI_ADVISOR_FAQS.map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: faq.answer,
          },
        })),
      },
    ],
  };
}

export function buildAiAdvisorSsrHtml(): string {
  const faqHtml = AI_ADVISOR_FAQS.map(
    (faq, idx) =>
      `<article style="padding: 1rem 1.125rem; background: #fafaf9; border: 1px solid #e7e5e4; border-radius: 0.75rem;">
        <h3 style="font-size: 1rem; font-weight: 700; color: #1c1917; margin: 0 0 0.4rem 0;">${idx + 1}. ${escapeHtml(faq.question)}</h3>
        <p style="font-size: 0.925rem; color: #57534e; margin: 0; line-height: 1.65;">${escapeHtml(faq.answer)}</p>
      </article>`
  ).join('\n');

  return `<main id="prerender-content" style="max-width: 58rem; margin: 2rem auto; padding: 0 1rem; font-family: 'Be Vietnam Pro', system-ui, sans-serif; color: #1c1917; line-height: 1.7;">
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
          <ul style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 0.75rem; list-style: none; padding: 0; margin: 0;">
            <li style="padding: 0.75rem 1rem; background: #fff7ed; border: 1px solid #fed7aa; border-radius: 0.75rem;"><strong>Chọn món trong vài giây:</strong> Chốt ngay bữa trưa, bữa tối không đắn đo.</li>
            <li style="padding: 0.75rem 1rem; background: #fff7ed; border: 1px solid #fed7aa; border-radius: 0.75rem;"><strong>160+ món thuần Việt:</strong> Cơm văn phòng, món nước, đặc sản 3 miền, đồ chay.</li>
            <li style="padding: 0.75rem 1rem; background: #fff7ed; border: 1px solid #fed7aa; border-radius: 0.75rem;"><strong>Vừa túi tiền 30k–300k:</strong> Linh hoạt theo ví sinh viên hoặc tiệc nhóm.</li>
            <li style="padding: 0.75rem 1rem; background: #fff7ed; border: 1px solid #fed7aa; border-radius: 0.75rem;"><strong>Tìm quán quanh bạn:</strong> Mở nhanh ShopeeFood, GrabFood, BeFood &amp; Google Maps.</li>
          </ul>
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
            <li style="padding: 0.9rem 1rem; background: #ffffff; border: 1px solid #e7e5e4; border-radius: 0.75rem;">
              <strong>Bữa trưa văn phòng ngày mưa (50k–60k):</strong> <em>&ldquo;Trưa nay trời mưa se lạnh, ví còn khoảng 50k–60k, ăn gì cho ấm bụng mà tỉnh táo làm việc chiều?&rdquo;</em> &rarr; Gợi ý Cơm niêu bò sốt tiêu đen hoặc Bún bò Huế.
            </li>
            <li style="padding: 0.9rem 1rem; background: #ffffff; border: 1px solid #e7e5e4; border-radius: 0.75rem;">
              <strong>Bữa tối nhẹ bụng, ít dầu mỡ:</strong> <em>&ldquo;Tối nay muốn ăn thanh đạm, nhiều rau xanh, ít calo để dễ tiêu và ngủ ngon.&rdquo;</em> &rarr; Gợi ý Gỏi cuốn tôm thịt, Salad ức gà áp chảo hoặc Canh chua cá lóc.
            </li>
            <li style="padding: 0.9rem 1rem; background: #ffffff; border: 1px solid #e7e5e4; border-radius: 0.75rem;">
              <strong>Tụ tập hội bạn 4 người cuối tuần:</strong> <em>&ldquo;Tối thứ 7 nhóm 4 người muốn ăn gì lai rai vui vẻ tầm 120k mỗi người.&rdquo;</em> &rarr; Gợi ý Lẩu riêu cua bắp bò, Lẩu gà lá é hoặc Nướng ngói.
            </li>
            <li style="padding: 0.9rem 1rem; background: #ffffff; border: 1px solid #e7e5e4; border-radius: 0.75rem;">
              <strong>Mở tủ lạnh còn thịt heo chưa biết nấu gì:</strong> <em>&ldquo;Trong tủ đang có thịt băm, thịt ba chỉ và sườn non, gợi ý giúp mình món ngon dễ nấu.&rdquo;</em> &rarr; Xem ngay bộ <a href="/thit-ba-chi-lam-mon-gi-ngon" style="color: #ea580c;">10 món ngon từ thịt ba chỉ</a>, <a href="/thit-bam-lam-mon-gi-ngon" style="color: #ea580c;">10 món ngon từ thịt băm</a> và <a href="/thit-heo-nau-canh-gi-ngon-goi-y-12-mon-canh-de-nau" style="color: #ea580c;">12 món canh thịt heo dễ nấu</a>.
            </li>
            <li style="padding: 0.9rem 1rem; background: #ffffff; border: 1px solid #e7e5e4; border-radius: 0.75rem;">
              <strong>Chống ngán ngày nắng nóng:</strong> <em>&ldquo;Mấy hôm nay ngán đồ chiên kho quá, có món gì chua ngọt đổi vị dễ ăn không?&rdquo;</em> &rarr; Khám phá gợi ý <a href="/an-gi-cho-do-ngan-goi-y-mon-ngon-doi-vi-de-an-cho-ca-nha" style="color: #ea580c;">ăn gì cho đỡ ngán đổi vị cả nhà</a>.
            </li>
            <li style="padding: 0.9rem 1rem; background: #ffffff; border: 1px solid #e7e5e4; border-radius: 0.75rem;">
              <strong>Ngày ăn chay / Eat Clean lành mạnh:</strong> <em>&ldquo;Hôm nay mình ăn chay, không ăn hành tỏi, gợi ý 3 món đủ đạm thực vật.&rdquo;</em> &rarr; Đậu hũ sốt cà chua nấm rơm, Bún chả giò chay, Canh chua nấm đậu hũ.
            </li>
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
}

export interface BlogSsrCardItem {
  slug: string;
  title: string;
  excerpt?: string;
  category?: string;
  publishDate?: string;
  updatedAt?: string;
}

export function renderBlogSsrCardLi(post: BlogSsrCardItem): string {
  const cleanSlug = String(post.slug || '')
    .toLowerCase()
    .trim()
    .replace(/^\//, '')
    .replace(/\/$/, '');
  const title = String(post.title || cleanSlug).trim();
  const excerpt = String(post.excerpt || '').trim();
  const category = resolveEffectiveBlogCategory({ slug: cleanSlug, title, category: post.category });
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

export const BLOG_POSTS_PER_PAGE = 15;

export function buildBlogPageHref(page: number, basePath = '/blog'): string {
  return page <= 1 ? basePath : `${basePath}?page=${page}`;
}

export function renderBlogSsrPaginationNav(safePage: number, totalPages: number, basePath = '/blog'): string {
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
    parts.push(`<a href="${buildBlogPageHref(safePage - 1, basePath)}" rel="prev" style="padding: 0.4rem 0.75rem; border: 1px solid #e7e5e4; border-radius: 0.5rem; color: #44403c; text-decoration: none; font-weight: 600;">&larr; Trang trước</a>`);
  }
  for (const item of items) {
    if (item === 'ellipsis') {
      parts.push(`<span style="padding: 0.4rem 0.35rem; color: #78716c;">&hellip;</span>`);
      continue;
    }
    if (item === safePage) {
      parts.push(`<a href="${buildBlogPageHref(item, basePath)}" aria-current="page" style="padding: 0.4rem 0.75rem; border: 1px solid #ea580c; background: #ea580c; color: #ffffff; border-radius: 0.5rem; text-decoration: none; font-weight: 700;">${item}</a>`);
    } else {
      parts.push(`<a href="${buildBlogPageHref(item, basePath)}" style="padding: 0.4rem 0.75rem; border: 1px solid #e7e5e4; background: #ffffff; color: #44403c; border-radius: 0.5rem; text-decoration: none; font-weight: 600;">${item}</a>`);
    }
  }
  if (safePage < totalPages) {
    parts.push(`<a href="${buildBlogPageHref(safePage + 1, basePath)}" rel="next" style="padding: 0.4rem 0.75rem; border: 1px solid #e7e5e4; border-radius: 0.5rem; color: #44403c; text-decoration: none; font-weight: 600;">Trang sau &rarr;</a>`);
  }

  return `<nav id="blog-ssr-pagination" aria-label="Phân trang Blog" style="margin-top: 1.5rem; display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 0.45rem; font-size: 0.9rem;">
            ${parts.join('\n            ')}
          </nav>`;
}

function dedupeBlogSsrPosts(posts: BlogSsrCardItem[]): BlogSsrCardItem[] {
  const seen = new Set<string>();
  const uniquePosts: BlogSsrCardItem[] = [];
  for (const post of posts) {
    const cleanSlug = String(post.slug || '')
      .toLowerCase()
      .trim()
      .replace(/^\//, '')
      .replace(/\/$/, '');
    if (!cleanSlug || seen.has(cleanSlug)) continue;
    seen.add(cleanSlug);
    uniquePosts.push({ ...post, slug: cleanSlug });
  }
  return uniquePosts;
}

export function sliceBlogSsrPage(
  uniquePosts: BlogSsrCardItem[],
  pageNum = 1
): { pagePosts: BlogSsrCardItem[]; safePage: number; totalPages: number } {
  const totalGridPosts = Math.max(0, uniquePosts.length - 1);
  const totalPages = uniquePosts.length <= 1 ? 1 : Math.max(1, Math.ceil(totalGridPosts / BLOG_POSTS_PER_PAGE));
  const safePage = Math.min(Math.max(1, pageNum), totalPages);
  const pagePosts =
    safePage === 1
      ? uniquePosts.slice(0, 1 + BLOG_POSTS_PER_PAGE)
      : uniquePosts.slice(1 + (safePage - 1) * BLOG_POSTS_PER_PAGE, 1 + safePage * BLOG_POSTS_PER_PAGE);
  return { pagePosts, safePage, totalPages };
}

export function buildBlogIndexSchemaJsonLd(
  posts: BlogSsrCardItem[],
  pageNum = 1,
  categoryCfg?: BlogCategoryConfig | null
): Record<string, any> {
  const uniqueAll = dedupeBlogSsrPosts(posts);
  const scopedPosts = categoryCfg
    ? uniqueAll.filter(
        (p) =>
          resolveEffectiveBlogCategory({ slug: p.slug, title: p.title, category: p.category }) ===
          categoryCfg.name
      )
    : uniqueAll;
  const basePath = categoryCfg ? categoryCfg.path : '/blog';
  const { pagePosts, safePage } = sliceBlogSsrPage(scopedPosts, pageNum);
  const pageHref = buildBlogPageHref(safePage, basePath);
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

  const breadcrumbItems: Array<Record<string, any>> = [
    {
      '@type': 'ListItem',
      position: 1,
      name: 'Trang Chủ',
      item: 'https://angigio.com/',
    },
    {
      '@type': 'ListItem',
      position: 2,
      name: 'Blog Ẩm Thực',
      item: 'https://angigio.com/blog',
    },
  ];
  if (categoryCfg) {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 3,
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

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${pageCanonical}#webpage`,
        url: pageCanonical,
        name: pageName,
        description: pageDesc,
        inLanguage: 'vi-VN',
        image: 'https://angigio.com/og-blog.jpg',
        primaryImageOfPage: {
          '@type': 'ImageObject',
          url: 'https://angigio.com/og-blog.jpg',
          width: 1200,
          height: 630,
        },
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
        publisher: {
          '@id': 'https://angigio.com/#organization',
        },
      },
      {
        '@type': 'ItemList',
        '@id': `${pageCanonical}#itemlist`,
        numberOfItems: pagePosts.length,
        itemListElement: pagePosts.map((post, idx) => {
          const cleanSlug = String(post.slug).toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
          return {
            '@type': 'ListItem',
            position: idx + 1,
            name: post.title || cleanSlug,
            url: `https://angigio.com/${cleanSlug}`,
          };
        }),
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${pageCanonical}#breadcrumb`,
        itemListElement: breadcrumbItems,
      },
    ],
  };
}

export function buildBlogIndexSsrHtml(
  posts: BlogSsrCardItem[],
  pageNum?: number,
  categoryCfg?: BlogCategoryConfig | null
): string {
  const uniqueAll = dedupeBlogSsrPosts(posts);
  const categoryCounts = new Map<string, number>();
  for (const p of uniqueAll) {
    const c = resolveEffectiveBlogCategory({ slug: p.slug, title: p.title, category: p.category });
    categoryCounts.set(c, (categoryCounts.get(c) || 0) + 1);
  }

  const scopedPosts = categoryCfg
    ? uniqueAll.filter(
        (p) =>
          resolveEffectiveBlogCategory({ slug: p.slug, title: p.title, category: p.category }) ===
          categoryCfg.name
      )
    : uniqueAll;
  const basePath = categoryCfg ? categoryCfg.path : '/blog';
  const isPaginatedRender = typeof pageNum === 'number';
  const { pagePosts, safePage, totalPages } = sliceBlogSsrPage(scopedPosts, pageNum || 1);
  // Keep full list when building dist/blog-base.html (pageNum omitted & no category) so api/seo-page.ts has every static post
  const listPosts = isPaginatedRender || categoryCfg ? pagePosts : scopedPosts;
  const listItemsHtml = listPosts.map(renderBlogSsrCardLi).join('\n');
  const paginationNavHtml = renderBlogSsrPaginationNav(safePage, totalPages, basePath);

  const navLinks: string[] = [
    `<a href="/blog" style="padding: 0.35rem 0.7rem; border-radius: 0.5rem; text-decoration: none; font-weight: 700; ${!categoryCfg ? 'background: #ea580c; color: #ffffff;' : 'background: #f5f5f4; color: #44403c;'}">Tất Cả (${uniqueAll.length})</a>`,
  ];
  for (const cfg of BLOG_CATEGORY_CONFIGS) {
    const cnt = categoryCounts.get(cfg.name) || 0;
    if (cnt === 0 && cfg.slug !== categoryCfg?.slug) continue;
    const isActive = categoryCfg?.slug === cfg.slug;
    navLinks.push(
      `<a href="${escapeHtml(cfg.path)}" style="padding: 0.35rem 0.7rem; border-radius: 0.5rem; text-decoration: none; font-weight: 700; ${isActive ? 'background: #ea580c; color: #ffffff;' : 'background: #f5f5f4; color: #44403c;'}">${escapeHtml(cfg.name)} (${cnt})</a>`
    );
  }

  const h1Text = categoryCfg ? categoryCfg.h1 : 'Blog Ẩm Thực - Cẩm Nang Món Ngon & Bí Quyết Nấu Nướng';
  const introText = categoryCfg
    ? categoryCfg.intro
    : 'Chuyên trang chia sẻ kiến thức ẩm thực Việt Nam, review quán cafe & địa điểm ăn uống đáng thử, gợi ý thực đơn cơm nhà hằng ngày và bí quyết nấu ăn gia đình.';
  const sectionHeading = categoryCfg
    ? `Bài Viết Chuyên Mục ${categoryCfg.name} (${scopedPosts.length} bài viết${totalPages > 1 && isPaginatedRender ? ` - Trang ${safePage}/${totalPages}` : ''})`
    : `Tất Cả Bài Viết &amp; Cẩm Nang Nấu Ăn (${scopedPosts.length} bài viết${totalPages > 1 && isPaginatedRender ? ` - Trang ${safePage}/${totalPages}` : ''})`;

  const breadcrumbHtml = categoryCfg
    ? `<a href="/" style="color: #ea580c; text-decoration: none;">Trang chủ</a> &rsaquo; <a href="/blog" style="color: #ea580c; text-decoration: none;">Blog Ẩm Thực</a> &rsaquo; ${
        safePage > 1
          ? `<a href="${escapeHtml(categoryCfg.path)}" style="color: #ea580c; text-decoration: none;">${escapeHtml(categoryCfg.name)}</a> &rsaquo; <span>Trang ${safePage}</span>`
          : `<span>${escapeHtml(categoryCfg.name)}</span>`
      }`
    : `<a href="/" style="color: #ea580c; text-decoration: none;">Trang chủ</a> &rsaquo; ${
        safePage > 1
          ? `<a href="/blog" style="color: #ea580c; text-decoration: none;">Blog Ẩm Thực</a> &rsaquo; <span>Trang ${safePage}</span>`
          : `<span>Blog Ẩm Thực</span>`
      }`;

  return `<main id="prerender-content" style="max-width: 60rem; margin: 2rem auto; padding: 0 1rem; font-family: 'Be Vietnam Pro', system-ui, sans-serif; color: #1c1917; line-height: 1.7;">
        <nav aria-label="Breadcrumb" style="font-size: 0.85rem; color: #78716c; margin-bottom: 1rem;">
          ${breadcrumbHtml}
        </nav>

        <header style="margin-bottom: 1.25rem; padding-bottom: 1.25rem; border-bottom: 1px solid #e7e5e4;">
          <h1 style="font-size: 1.9rem; font-weight: 800; line-height: 1.3; margin: 0 0 0.75rem 0; color: #0c0a09;">${escapeHtml(h1Text)}${safePage > 1 ? ` (Trang ${safePage})` : ''}</h1>
          <p style="color: #57534e; font-size: 0.98rem; line-height: 1.65; margin: 0;">
            ${escapeHtml(introText)}
          </p>
        </header>

        <nav id="blog-ssr-categories" aria-label="Chuyên mục Blog" style="display: flex; flex-wrap: wrap; gap: 0.45rem; margin-bottom: 1.5rem; font-size: 0.85rem;">
          ${navLinks.join('\n          ')}
        </nav>

        <section aria-label="${escapeHtml(categoryCfg ? `Danh sách bài viết ${categoryCfg.name}` : 'Danh sách bài viết Blog Ẩm Thực')}">
          <h2 style="font-size: 1.3rem; font-weight: 800; margin: 0 0 1rem 0; color: #0c0a09;">${sectionHeading}</h2>
          ${
            listItemsHtml
              ? `<ul id="blog-ssr-list" style="list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1rem;">
            ${listItemsHtml}
          </ul>`
              : `<p style="color: #57534e;">Chuyên mục này đang được cập nhật bài viết mới. <a href="/blog" style="color: #ea580c; font-weight: 600;">Xem tất cả bài viết Blog Ẩm Thực &rarr;</a></p>`
          }
          ${paginationNavHtml}
        </section>

        <footer style="margin-top: 2rem; padding-top: 1.25rem; border-top: 1px solid #e7e5e4; font-size: 0.92rem; color: #57534e;">
          <nav aria-label="Khám phá công cụ" style="display: flex; flex-wrap: wrap; gap: 0.75rem 1.25rem;">
            <a href="/" style="color: #ea580c;">Trang chủ Hôm Nay Ăn Gì</a>
            <a href="/vong-quay" style="color: #ea580c;">Vòng Quay Ăn Gì</a>
            <a href="/ai-goi-y-mon-an" style="color: #ea580c;">Trợ Lý AI Gợi Ý Món Ăn</a>
            <a href="/lich-an-theo-tuan" style="color: #ea580c;">Lịch Ăn Theo Tuần</a>
            <a href="/cach-nau-mon-ngon" style="color: #ea580c;">Công Thức Món Ngon</a>
          </nav>
          <nav aria-label="Liên kết chân trang" style="display: flex; flex-wrap: wrap; gap: 0.5rem 1rem; margin-top: 0.75rem; font-size: 0.85rem;">
            <a href="/gioi-thieu" style="color: #57534e;">Giới Thiệu</a>
            <a href="/lien-he" style="color: #57534e;">Liên Hệ</a>
            <a href="/chinh-sach-bao-mat" style="color: #57534e;">Chính Sách Bảo Mật</a>
            <a href="/dieu-khoan-su-dung" style="color: #57534e;">Điều Khoản Sử Dụng</a>
          </nav>
        </footer>
      </main>`;
}

export interface RecipeSsrRelatedItem {
  path: string;
  name: string;
  calories?: string;
  image?: string;
}

export interface RecipeSsrInput {
  h1: string;
  description: string;
  dishName: string;
  calories?: string;
  categoryLabel: string;
  imageUrl: string;
  imageAlt: string;
  imageWidth?: number;
  imageHeight?: number;
  ratingValue: string;
  reviewCount: string;
  prepTime: string;
  cookTime: string;
  difficulty: string;
  servings: string;
  ingredients: Array<{ category: string; items: string[] }>;
  steps: Array<{
    step: number;
    title: string;
    description: string;
    time?: string;
    heat?: string;
    goal?: string;
    actionPoints?: string[];
    tip?: string;
  }>;
  chefSecret?: string;
  recommendedSauce?: string;
  relatedDishes: RecipeSsrRelatedItem[];
}

export function buildRecipeSsrHtml(input: RecipeSsrInput): string {
  const dimAttrs =
    input.imageWidth && input.imageHeight
      ? ` width="${input.imageWidth}" height="${input.imageHeight}"`
      : '';

  const ingredientsHtml = (input.ingredients || [])
    .map(
      (group) => `<div style="margin-bottom: 1rem;">
        <h3 style="font-size: 0.92rem; font-weight: 700; color: #c2410c; background: #fff7ed; padding: 0.25rem 0.65rem; border-radius: 0.5rem; display: inline-block; margin: 0 0 0.5rem 0;">${escapeHtml(group.category)}</h3>
        <ul style="padding-left: 1.25rem; margin: 0; color: #44403c; font-size: 0.94rem;">
          ${(group.items || []).map((item) => `<li style="margin-bottom: 0.3rem;">${escapeHtml(item)}</li>`).join('')}
        </ul>
      </div>`
    )
    .join('\n');

  const stepsHtml = (input.steps || [])
    .map((st) => {
      const metaBadges = [st.time ? `Thời gian: ${st.time}` : '', st.heat ? `Mức lửa: ${st.heat}` : '']
        .filter(Boolean)
        .map((m) => `<span style="display: inline-block; font-size: 0.8rem; font-weight: 600; background: #fff7ed; color: #9a3412; border: 1px solid #fed7aa; padding: 0.15rem 0.5rem; border-radius: 0.5rem; margin-right: 0.4rem;">${escapeHtml(m)}</span>`)
        .join('');

      const actionHtml =
        st.actionPoints && st.actionPoints.length > 0
          ? `<ul style="padding-left: 1.25rem; margin: 0.5rem 0; color: #292524;">${st.actionPoints
              .map((ap) => `<li style="margin-bottom: 0.3rem;">${escapeHtml(ap)}</li>`)
              .join('')}</ul>`
          : `<p style="margin: 0.4rem 0; color: #44403c;">${escapeHtml(st.description)}</p>`;

      return `<li id="step-${st.step}" style="padding: 1rem 1.125rem; background: #ffffff; border: 1px solid #e7e5e4; border-radius: 0.85rem; margin-bottom: 0.85rem;">
        <h3 style="font-size: 1.05rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.45rem 0;">Bước ${st.step}: ${escapeHtml(st.title)}</h3>
        ${metaBadges ? `<p style="margin: 0 0 0.45rem 0;">${metaBadges}</p>` : ''}
        ${st.goal ? `<p style="font-size: 0.9rem; background: #fffbeb; border: 1px solid #fde68a; padding: 0.5rem 0.75rem; border-radius: 0.6rem; color: #78350f; margin: 0 0 0.5rem 0;"><strong>Mục tiêu bước này:</strong> ${escapeHtml(st.goal)}</p>` : ''}
        ${actionHtml}
        ${st.tip ? `<p style="font-size: 0.88rem; color: #9a3412; background: #fff7ed; padding: 0.5rem 0.75rem; border-radius: 0.6rem; margin: 0.5rem 0 0 0;"><strong>Mẹo bếp:</strong> ${escapeHtml(st.tip)}</p>` : ''}
      </li>`;
    })
    .join('\n');

  const relatedHtml =
    input.relatedDishes && input.relatedDishes.length > 0
      ? `<section style="margin-top: 2rem; padding-top: 1.5rem; border-top: 1px solid #e7e5e4;">
          <h2 style="font-size: 1.2rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.85rem 0;">Gợi Ý Các Món Ngon Khác Có Thể Bạn Thích</h2>
          <ul style="list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 0.85rem;">
            ${input.relatedDishes
              .map(
                (rel) => `<li style="background: #ffffff; border: 1px solid #e7e5e4; border-radius: 0.85rem; padding: 0.75rem;">
                  <a href="${escapeHtml(rel.path)}" style="color: #0c0a09; text-decoration: none; font-weight: 700; display: block;">
                    <span>${escapeHtml(rel.name)}</span>
                    ${rel.calories ? `<span style="display: block; font-size: 0.82rem; font-weight: 400; color: #78716c; margin-top: 0.25rem;">${escapeHtml(rel.calories)}</span>` : ''}
                  </a>
                </li>`
              )
              .join('\n')}
          </ul>
        </section>`
      : '';

  return `<main id="prerender-content" style="max-width: 60rem; margin: 2rem auto; padding: 0 1rem; font-family: 'Be Vietnam Pro', system-ui, sans-serif; color: #1c1917; line-height: 1.7;">
        <nav aria-label="Breadcrumb" style="font-size: 0.85rem; color: #78716c; margin-bottom: 1rem;">
          <a href="/" style="color: #ea580c; text-decoration: none;">Trang chủ</a> &rsaquo;
          <a href="/cach-nau-mon-ngon" style="color: #ea580c; text-decoration: none;">Cách Nấu Món Ngon</a> &rsaquo;
          <span>${escapeHtml(input.categoryLabel)}</span> &rsaquo;
          <span>${escapeHtml(input.h1)}</span>
        </nav>

        <article>
          <header style="margin-bottom: 1.75rem; padding-bottom: 1.5rem; border-bottom: 1px solid #e7e5e4;">
            <figure style="margin: 0 0 1.25rem 0;">
              <img src="${escapeHtml(input.imageUrl)}" alt="${escapeHtml(input.imageAlt)}"${dimAttrs} fetchpriority="high" decoding="async" style="width: 100%; max-width: 680px; height: auto; border-radius: 1rem; object-fit: cover;" />
            </figure>
            <p style="font-size: 0.88rem; color: #9a3412; font-weight: 700; margin: 0 0 0.65rem 0;">
              ${escapeHtml(input.categoryLabel)}${input.calories ? ` • ${escapeHtml(input.calories)}` : ''} • &#9733; ${escapeHtml(input.ratingValue)}/5 (${escapeHtml(input.reviewCount)} đánh giá)
            </p>
            <h1 style="font-size: 1.9rem; font-weight: 800; line-height: 1.3; margin: 0 0 0.75rem 0; color: #0c0a09;">${escapeHtml(input.h1)}</h1>
            <p style="color: #44403c; font-size: 0.98rem; line-height: 1.65; margin: 0 0 1rem 0;">${escapeHtml(input.description)}</p>
            <dl style="display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 0.65rem; margin: 0;">
              <div style="background: #fafaf9; border: 1px solid #e7e5e4; border-radius: 0.75rem; padding: 0.6rem 0.75rem;"><dt style="font-size: 0.75rem; color: #78716c; font-weight: 700;">Sơ chế</dt><dd style="margin: 0; font-weight: 800;">${escapeHtml(input.prepTime)}</dd></div>
              <div style="background: #fafaf9; border: 1px solid #e7e5e4; border-radius: 0.75rem; padding: 0.6rem 0.75rem;"><dt style="font-size: 0.75rem; color: #78716c; font-weight: 700;">Nấu chín</dt><dd style="margin: 0; font-weight: 800;">${escapeHtml(input.cookTime)}</dd></div>
              <div style="background: #fafaf9; border: 1px solid #e7e5e4; border-radius: 0.75rem; padding: 0.6rem 0.75rem;"><dt style="font-size: 0.75rem; color: #78716c; font-weight: 700;">Độ khó</dt><dd style="margin: 0; font-weight: 800;">${escapeHtml(input.difficulty)}</dd></div>
              <div style="background: #fafaf9; border: 1px solid #e7e5e4; border-radius: 0.75rem; padding: 0.6rem 0.75rem;"><dt style="font-size: 0.75rem; color: #78716c; font-weight: 700;">Khẩu phần</dt><dd style="margin: 0; font-weight: 800;">${escapeHtml(input.servings)}</dd></div>
            </dl>
          </header>

          <section style="margin-bottom: 1.75rem;">
            <h2 style="font-size: 1.35rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.85rem 0;">Nguyên Liệu Chuẩn Bị (${escapeHtml(input.dishName)})</h2>
            ${ingredientsHtml}
            ${input.recommendedSauce ? `<div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 0.85rem; padding: 0.85rem 1rem; margin-top: 0.75rem;"><strong>Đồ chấm &amp; Ăn kèm:</strong> ${escapeHtml(input.recommendedSauce)}</div>` : ''}
          </section>

          <section style="margin-bottom: 1.75rem;">
            <h2 style="font-size: 1.35rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.85rem 0;">Các Bước Nấu Từng Bước Chi Tiết</h2>
            <ol style="list-style: none; padding: 0; margin: 0;">
              ${stepsHtml}
            </ol>
          </section>

          ${input.chefSecret ? `<section style="background: #fff7ed; border: 1px solid #fdba74; border-radius: 0.9rem; padding: 1rem 1.15rem; margin-bottom: 1.5rem;">
            <h2 style="font-size: 1.1rem; font-weight: 800; color: #9a3412; margin: 0 0 0.45rem 0;">Bí Quyết Gia Truyền Của Bếp Trưởng</h2>
            <p style="margin: 0; color: #292524;">${escapeHtml(input.chefSecret)}</p>
          </section>` : ''}
        </article>

        ${relatedHtml}

        <footer style="margin-top: 2rem; padding-top: 1.25rem; border-top: 1px solid #e7e5e4; font-size: 0.88rem; color: #57534e;">
          <nav aria-label="Liên kết công cụ và chân trang" style="display: flex; flex-wrap: wrap; gap: 0.65rem 1.15rem;">
            <a href="/" style="color: #ea580c;">Trang Chủ Hôm Nay Ăn Gì</a>
            <a href="/cach-nau-mon-ngon" style="color: #ea580c;">210+ Cách Nấu Món Ngon</a>
            <a href="/mon-ngon" style="color: #ea580c;">Thực Đơn 160+ Món Ngon</a>
            <a href="/blog" style="color: #ea580c;">Blog Ẩm Thực</a>
            <a href="/gioi-thieu" style="color: #57534e;">Giới Thiệu</a>
            <a href="/lien-he" style="color: #57534e;">Liên Hệ</a>
            <a href="/chinh-sach-bao-mat" style="color: #57534e;">Chính Sách Bảo Mật</a>
            <a href="/dieu-khoan-su-dung" style="color: #57534e;">Điều Khoản Sử Dụng</a>
          </nav>
        </footer>
      </main>`;
}

export function buildWebPageBreadcrumbJsonLd(
  canonicalUrl: string,
  title: string,
  description: string,
  breadcrumbName: string,
  pageType: 'WebPage' | 'AboutPage' | 'ContactPage' | 'CollectionPage' = 'WebPage',
  options?: {
    imageUrl?: string;
    parentBreadcrumb?: { name: string; item: string };
  }
): Record<string, any> {
  const breadcrumbElements: Array<Record<string, any>> = [
    {
      '@type': 'ListItem',
      position: 1,
      name: 'Trang Chủ',
      item: 'https://angigio.com/',
    },
  ];
  if (options?.parentBreadcrumb) {
    breadcrumbElements.push({
      '@type': 'ListItem',
      position: 2,
      name: options.parentBreadcrumb.name,
      item: options.parentBreadcrumb.item,
    });
  }
  breadcrumbElements.push({
    '@type': 'ListItem',
    position: breadcrumbElements.length + 1,
    name: breadcrumbName,
    item: canonicalUrl,
  });

  const pageNode: Record<string, any> = {
    '@type': pageType,
    '@id': `${canonicalUrl}#webpage`,
    url: canonicalUrl,
    name: title,
    description,
    inLanguage: 'vi-VN',
    isPartOf: {
      '@type': 'WebSite',
      '@id': 'https://angigio.com/#website',
      name: 'Hôm Nay Ăn Gì',
      url: 'https://angigio.com/',
    },
    publisher: {
      '@id': 'https://angigio.com/#organization',
    },
  };

  if (pageType === 'AboutPage') {
    pageNode.mainEntity = {
      '@id': 'https://angigio.com/#organization',
    };
  }

  if (options?.imageUrl) {
    pageNode.image = options.imageUrl;
    pageNode.primaryImageOfPage = {
      '@type': 'ImageObject',
      url: options.imageUrl,
      width: 1200,
      height: 630,
    };
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [
      pageNode,
      {
        '@type': 'BreadcrumbList',
        '@id': `${canonicalUrl}#breadcrumb`,
        itemListElement: breadcrumbElements,
      },
    ],
  };
}

export function buildContactSchemaJsonLd(): Record<string, any> {
  const baseSchema = buildWebPageBreadcrumbJsonLd(
    'https://angigio.com/lien-he',
    'Liên Hệ Hôm Nay Ăn Gì - Góp Ý, Hợp Tác | Ăn Gì Giờ',
    'Kết nối đội ngũ Hôm Nay Ăn Gì qua Email, Zalo, Hotline: góp ý món ngon mới, đăng ký Quán Ngon Đề Xuất và hợp tác truyền thông toàn quốc. Liên hệ ngay!',
    'Liên Hệ',
    'ContactPage',
    { imageUrl: 'https://angigio.com/og-lien-he.jpg' }
  );

  const contactGraphNode = baseSchema['@graph'][0];
  contactGraphNode.mainEntity = {
    '@type': 'Organization',
    '@id': 'https://angigio.com/#organization',
    name: 'Hôm Nay Ăn Gì',
    url: 'https://angigio.com/',
    email: 'tranduc474@gmail.com',
    telephone: '+84-385-522-474',
    sameAs: [
      'https://www.facebook.com/homnayanmongigio/',
      'https://www.tiktok.com/@gocnhacuaduc',
      'https://www.pinterest.com/homnayangigio/',
      'https://www.instagram.com/homnayangigio/',
    ],
    contactPoint: [
      {
        '@type': 'ContactPoint',
        contactType: 'customer support',
        telephone: '+84-385-522-474',
        email: 'tranduc474@gmail.com',
        areaServed: 'VN',
        availableLanguage: ['Vietnamese'],
        hoursAvailable: {
          '@type': 'OpeningHoursSpecification',
          dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
          opens: '08:00',
          closes: '18:00',
        },
      },
    ],
  };

  return baseSchema;
}

export function buildContactSsrHtml(): string {
  return `<main id="prerender-content" style="max-width: 58rem; margin: 2rem auto; padding: 0 1rem; font-family: 'Be Vietnam Pro', system-ui, sans-serif; color: #1c1917; line-height: 1.7;">
        <nav aria-label="Breadcrumb" style="font-size: 0.85rem; color: #78716c; margin-bottom: 1rem;">
          <a href="/" style="color: #ea580c; text-decoration: none;">Trang chủ</a> &rsaquo;
          <span>Liên Hệ</span>
        </nav>

        <header style="margin-bottom: 1.75rem; padding-bottom: 1.25rem; border-bottom: 1px solid #e7e5e4;">
          <h1 style="font-size: 1.9rem; font-weight: 800; line-height: 1.3; margin: 0 0 0.75rem 0; color: #0c0a09;">Liên Hệ Đội Ngũ Hôm Nay Ăn Gì (Angigio.com)</h1>
          <p style="color: #44403c; font-size: 1rem; margin: 0 0 1rem 0;">
            Bạn có đề xuất món ăn mới, muốn hợp tác truyền thông quán ăn, đăng ký vị trí <strong>Quán Ngon Đề Xuất (Theo Món)</strong> hoặc cần hỗ trợ kỹ thuật? Đội ngũ <strong>Hôm Nay Ăn Gì</strong> luôn sẵn sàng lắng nghe và phản hồi nhanh chóng trong vòng 2 – 4 giờ làm việc.
          </p>
          <figure style="margin: 0;">
            <img src="https://angigio.com/og-lien-he.jpg" alt="Liên Hệ Đội Ngũ Hôm Nay Ăn Gì - Góp Ý Món Ngon &amp; Hợp Tác Nhà Hàng Toàn Quốc" width="1200" height="630" style="width: 100%; max-width: 760px; height: auto; border-radius: 1rem; object-fit: cover; border: 1px solid #e7e5e4;" />
          </figure>
        </header>

        <section style="margin-bottom: 1.75rem;">
          <h2 style="font-size: 1.35rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.85rem 0;">Thông Tin Liên Lạc Trực Tiếp</h2>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 0.85rem;">
            <div style="padding: 1rem; background: #fff7ed; border: 1px solid #fed7aa; border-radius: 0.85rem;">
              <h3 style="font-size: 0.95rem; font-weight: 800; margin: 0 0 0.35rem 0;">Hòm Thư Điện Tử (24/7)</h3>
              <p style="margin: 0 0 0.25rem 0;"><a href="mailto:tranduc474@gmail.com" style="color: #c2410c; font-weight: 700;">tranduc474@gmail.com</a></p>
              <p style="font-size: 0.85rem; color: #57534e; margin: 0;">Tiếp nhận thư góp ý công thức món mới, khiếu nại bản quyền và hợp tác nhà hàng toàn quốc.</p>
            </div>
            <div style="padding: 1rem; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 0.85rem;">
              <h3 style="font-size: 0.95rem; font-weight: 800; margin: 0 0 0.35rem 0;">Hotline Hỗ Trợ (8h00 – 18h00)</h3>
              <p style="margin: 0 0 0.25rem 0;"><a href="tel:0385522474" style="color: #047857; font-weight: 700;">038 5522 474</a></p>
              <p style="font-size: 0.85rem; color: #57534e; margin: 0;">Trao đổi trực tiếp qua điện thoại trong giờ hành chính từ Thứ Hai đến Chủ Nhật.</p>
            </div>
            <div style="padding: 1rem; background: #f0f9ff; border: 1px solid #bae6fd; border-radius: 0.85rem;">
              <h3 style="font-size: 0.95rem; font-weight: 800; margin: 0 0 0.35rem 0;">Zalo Hỗ Trợ &amp; Hợp Tác (24/7)</h3>
              <p style="margin: 0 0 0.25rem 0;"><a href="https://zalo.me/0385522474" rel="noopener noreferrer" style="color: #0369a1; font-weight: 700;">Chat Zalo 038 5522 474</a></p>
              <p style="font-size: 0.85rem; color: #57534e; margin: 0;">Gửi ảnh thực đơn quán ăn, trao đổi chiến dịch truyền thông ẩm thực nhanh gọn.</p>
            </div>
          </div>
        </section>

        <section style="margin-bottom: 1.75rem;">
          <h2 style="font-size: 1.35rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.75rem 0;">Các Chủ Đề Tiếp Nhận &amp; Hỗ Trợ</h2>
          <ul style="padding-left: 1.25rem; margin: 0; color: #44403c; display: grid; gap: 0.5rem;">
            <li><strong>Góp ý món mới &amp; cải tiến tính năng:</strong> Đề xuất đặc sản địa phương, công thức gia truyền hoặc phản hồi định lượng nấu ăn.</li>
            <li><strong>Đặt suất xuất hiện Quán Ngon Đề Xuất (Theo Món):</strong> Giới thiệu quán ăn ngon uy tín tại Hà Nội, TP.HCM, Đà Nẵng, Hải Phòng, Cần Thơ và 63 tỉnh thành.</li>
            <li><strong>Hợp tác quảng cáo nhà hàng &amp; thương hiệu F&amp;B:</strong> Đồng hành quảng bá thực đơn, voucher ưu đãi tới cộng đồng yêu ẩm thực Việt.</li>
            <li><strong>Hợp tác đối tác giao đồ ăn (ShopeeFood, GrabFood, BeFood):</strong> Tối ưu kết nối đặt món nhanh tại địa phương.</li>
            <li><strong>Báo cáo lỗi kỹ thuật hoặc chỉnh sửa thông tin quán:</strong> Cập nhật địa chỉ, giờ mở cửa, khoảng giá hoặc hình ảnh món ăn.</li>
          </ul>
        </section>

        <section style="margin-bottom: 1.75rem;">
          <h2 style="font-size: 1.35rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.75rem 0;">Phạm Vi Hoạt Động &amp; Kênh Kết Nối Chính Thức</h2>
          <p style="color: #44403c; margin: 0 0 0.6rem 0;">
            <strong>Phạm vi phủ sóng:</strong> Toàn quốc tại Việt Nam (Hà Nội, TP. Hồ Chí Minh, Đà Nẵng, Hải Phòng, Cần Thơ, Nha Trang, Đà Lạt, Huế và toàn bộ các tỉnh thành). Thời gian phản hồi tiêu chuẩn: <strong>2 – 4 giờ làm việc</strong> tất cả các ngày trong tuần.
          </p>
          <p style="color: #57534e; font-size: 0.92rem; margin: 0;">
            Kênh mạng xã hội chính thức: <a href="https://www.facebook.com/homnayanmongigio/" rel="noopener noreferrer" style="color: #ea580c;">Facebook</a> • <a href="https://www.tiktok.com/@gocnhacuaduc" rel="noopener noreferrer" style="color: #ea580c;">TikTok</a> • <a href="https://www.pinterest.com/homnayangigio/" rel="noopener noreferrer" style="color: #ea580c;">Pinterest</a> • <a href="https://www.instagram.com/homnayangigio/" rel="noopener noreferrer" style="color: #ea580c;">Instagram</a>.
          </p>
        </section>

        <footer style="padding-top: 1.25rem; border-top: 1px solid #e7e5e4; font-size: 0.88rem; color: #57534e;">
          <nav aria-label="Liên kết chân trang" style="display: flex; flex-wrap: wrap; gap: 0.65rem 1.25rem;">
            <a href="/" style="color: #ea580c;">Trang Chủ Hôm Nay Ăn Gì</a>
            <a href="/quan-ngon" style="color: #ea580c;">Top Quán Ngon Gần Bạn</a>
            <a href="/cach-nau-mon-ngon" style="color: #ea580c;">Cách Nấu Món Ngon</a>
            <a href="/blog" style="color: #ea580c;">Blog Ẩm Thực</a>
            <a href="/gioi-thieu" style="color: #57534e;">Giới Thiệu</a>
            <a href="/chinh-sach-bao-mat" style="color: #57534e;">Chính Sách Bảo Mật</a>
            <a href="/dieu-khoan-su-dung" style="color: #57534e;">Điều Khoản Sử Dụng</a>
          </nav>
        </footer>
      </main>`;
}

export function buildAboutSsrHtml(): string {
  return `<main id="prerender-content" style="max-width: 58rem; margin: 2rem auto; padding: 0 1rem; font-family: 'Be Vietnam Pro', system-ui, sans-serif; color: #1c1917; line-height: 1.7;">
        <nav aria-label="Breadcrumb" style="font-size: 0.85rem; color: #78716c; margin-bottom: 1rem;">
          <a href="/" style="color: #ea580c; text-decoration: none;">Trang chủ</a> &rsaquo;
          <span>Giới Thiệu</span>
        </nav>

        <header style="margin-bottom: 1.75rem; padding-bottom: 1.25rem; border-bottom: 1px solid #e7e5e4;">
          <h1 style="font-size: 1.9rem; font-weight: 800; line-height: 1.3; margin: 0 0 0.75rem 0; color: #0c0a09;">Giới Thiệu Hôm Nay Ăn Gì - Nền Tảng Gợi Ý Ẩm Thực Hàng Đầu</h1>
          <p style="color: #44403c; font-size: 1rem; margin: 0 0 1rem 0;">
            <strong>Hôm Nay Ăn Gì (Angigio.com)</strong> ra đời nhằm giải quyết dứt điểm câu hỏi quen thuộc mỗi ngày: <em>&ldquo;Hôm nay ăn gì?&rdquo;</em>, biến việc chọn bữa sáng, bữa trưa văn phòng hay cơm tối gia đình thành trải nghiệm nhanh chóng, thú vị và đậm bản sắc ẩm thực Việt Nam.
          </p>
          <figure style="margin: 0;">
            <img src="https://angigio.com/og-gioi-thieu.jpg" alt="Giới Thiệu Hôm Nay Ăn Gì - Câu Chuyện Ẩm Thực Việt &amp; Hành Trình Chọn Món Nhanh" width="1200" height="630" style="width: 100%; max-width: 760px; height: auto; border-radius: 1rem; object-fit: cover; border: 1px solid #e7e5e4;" />
          </figure>
        </header>

        <section style="margin-bottom: 1.75rem;">
          <h2 style="font-size: 1.35rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.75rem 0;">Câu Chuyện Khởi Nguồn &amp; Sứ Mệnh</h2>
          <p style="color: #44403c; margin: 0 0 0.75rem 0;">
            Mỗi ngày, hàng triệu bạn trẻ, nhân viên văn phòng và gia đình mất từ 15 đến 30 phút chỉ để suy nghĩ xem trưa nay hay tối nay ăn món gì. Hôm Nay Ăn Gì tổng hợp hơn 160+ món ăn chuẩn vị 3 miền Bắc – Trung – Nam cùng hơn 210+ công thức nấu ăn chi tiết và công cụ kết nối trực tiếp tới ShopeeFood, GrabFood, BeFood, Google Maps.
          </p>
        </section>

        <section style="margin-bottom: 1.75rem;">
          <h2 style="font-size: 1.35rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.75rem 0;">4 Trụ Cột Tính Năng Độc Đáo Trên Angigio.com</h2>
          <ul style="padding-left: 1.25rem; margin: 0; color: #44403c; display: grid; gap: 0.65rem;">
            <li><strong><a href="/" style="color: #ea580c;">Tarot Ẩm Thực Chiêm Tinh 12 Cung Hoàng Đạo</a>:</strong> Trải bài Tarot chọn món định mệnh theo 4 cõi Thực Cảnh, Đồ Miên, Thủy Dược, Túy Vị kèm thông điệp vị giác.</li>
            <li><strong><a href="/vong-quay" style="color: #ea580c;">Vòng Quay Ăn Gì Trong 3 Giây</a>:</strong> Bánh xe ngẫu nhiên chốt món nhanh cho cá nhân và nhóm bạn, hỗ trợ tùy chỉnh danh sách món yêu thích.</li>
            <li><strong><a href="/lich-an-theo-tuan" style="color: #ea580c;">Lịch Ăn Theo Tuần &amp; Trợ Lý AI Gợi Ý Món Ăn</a>:</strong> Gợi ý thực đơn 7 ngày từ Thứ 2 đến Chủ Nhật, tính toán ngân sách, lượng calo tham khảo và khẩu vị theo thời tiết.</li>
            <li><strong><a href="/am-thuc-vung-mien" style="color: #ea580c;">Cẩm Nang Ẩm Thực 3 Miền &amp; 210+ Cách Nấu Món Ngon</a>:</strong> Hướng dẫn sơ chế, tỷ lệ gia vị, mẹo bếp trưởng từ các đầu bếp giàu kinh nghiệm.</li>
          </ul>
        </section>

        <footer style="padding-top: 1.25rem; border-top: 1px solid #e7e5e4; font-size: 0.88rem; color: #57534e;">
          <nav aria-label="Liên kết chân trang" style="display: flex; flex-wrap: wrap; gap: 0.65rem 1.25rem;">
            <a href="/" style="color: #ea580c;">Trang Chủ</a>
            <a href="/mon-ngon" style="color: #ea580c;">Thực Đơn 160+ Món Ngon</a>
            <a href="/cach-nau-mon-ngon" style="color: #ea580c;">Cách Nấu Món Ngon</a>
            <a href="/blog" style="color: #ea580c;">Blog Ẩm Thực</a>
            <a href="/lien-he" style="color: #57534e;">Liên Hệ</a>
            <a href="/chinh-sach-bao-mat" style="color: #57534e;">Chính Sách Bảo Mật</a>
            <a href="/dieu-khoan-su-dung" style="color: #57534e;">Điều Khoản Sử Dụng</a>
          </nav>
        </footer>
      </main>`;
}

export function buildPrivacySsrHtml(): string {
  return `<main id="prerender-content" style="max-width: 58rem; margin: 2rem auto; padding: 0 1rem; font-family: 'Be Vietnam Pro', system-ui, sans-serif; color: #1c1917; line-height: 1.7;">
        <nav aria-label="Breadcrumb" style="font-size: 0.85rem; color: #78716c; margin-bottom: 1rem;">
          <a href="/" style="color: #ea580c; text-decoration: none;">Trang chủ</a> &rsaquo;
          <span>Chính Sách Bảo Mật</span>
        </nav>

        <header style="margin-bottom: 1.75rem; padding-bottom: 1.25rem; border-bottom: 1px solid #e7e5e4;">
          <h1 style="font-size: 1.9rem; font-weight: 800; line-height: 1.3; margin: 0 0 0.75rem 0; color: #0c0a09;">Chính Sách Bảo Mật</h1>
          <p style="color: #44403c; font-size: 1rem; margin: 0;">
            Hôm Nay Ăn Gì (angigio.com) coi trọng việc bảo vệ dữ liệu cá nhân và quyền riêng tư của người dùng. Bản chính sách này giải thích minh bạch cách thông tin được xử lý khi bạn trải nghiệm gợi ý món ăn, vòng quay, lịch ăn tuần và biểu mẫu liên hệ.
          </p>
        </header>

        <section style="margin-bottom: 1.5rem;">
          <h2 style="font-size: 1.3rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.6rem 0;">1. Nguyên Tắc Bảo Mật Quyền Riêng Tư Cốt Lõi</h2>
          <p style="color: #44403c; margin: 0 0 0.6rem 0;">Chúng tôi xây dựng nền tảng theo nguyên tắc tối giản thu thập dữ liệu: không yêu cầu đăng ký tài khoản bắt buộc, không lưu mật khẩu cá nhân và không mua bán hoặc chia sẻ thông tin cá nhân cho bên thứ ba vì mục đích thương mại.</p>
        </section>

        <section style="margin-bottom: 1.5rem;">
          <h2 style="font-size: 1.3rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.6rem 0;">2. Thông Tin Được Xử Lý Khi Bạn Sử Dụng</h2>
          <ul style="padding-left: 1.25rem; margin: 0; color: #44403c; display: grid; gap: 0.5rem;">
            <li><strong>Vị trí địa lý (Tùy chọn):</strong> Khi bạn cấp quyền vị trí để tìm quán ngon gần bạn, tọa độ chỉ dùng trong phiên làm việc để xác định Tỉnh/Thành phố hoặc Quận/Huyện nhằm gợi ý quán phù hợp trên ShopeeFood, GrabFood, BeFood hoặc Google Maps.</li>
            <li><strong>Dữ liệu lưu cục bộ trên trình duyệt (Local Storage):</strong> Lịch ăn theo tuần, món yêu thích và thiết lập khu vực được lưu trực tiếp trên thiết bị của bạn để tăng tốc độ trải nghiệm.</li>
            <li><strong>Thông tin gửi qua biểu mẫu Liên hệ:</strong> Họ tên, email, số điện thoại và nội dung lời nhắn được dùng duy nhất để đội ngũ hỗ trợ phản hồi yêu cầu góp ý hoặc hợp tác của bạn.</li>
          </ul>
        </section>

        <section style="margin-bottom: 1.5rem;">
          <h2 style="font-size: 1.3rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.6rem 0;">3. Liên Kết Ứng Dụng Đối Tác &amp; Quyền Kiểm Soát Dữ Liệu</h2>
          <p style="color: #44403c; margin: 0;">Khi bạn nhấn mở ShopeeFood, GrabFood, BeFood hoặc Google Maps, các thao tác đặt món và thanh toán tuân theo chính sách bảo mật riêng của nền tảng đối tác. Bạn có thể tắt quyền định vị hoặc xóa bộ nhớ trình duyệt bất cứ lúc nào.</p>
        </section>

        <footer style="padding-top: 1.25rem; border-top: 1px solid #e7e5e4; font-size: 0.88rem; color: #57534e;">
          <nav aria-label="Liên kết chân trang" style="display: flex; flex-wrap: wrap; gap: 0.65rem 1.25rem;">
            <a href="/" style="color: #ea580c;">Trang Chủ</a>
            <a href="/gioi-thieu" style="color: #57534e;">Giới Thiệu</a>
            <a href="/lien-he" style="color: #57534e;">Liên Hệ</a>
            <a href="/dieu-khoan-su-dung" style="color: #57534e;">Điều Khoản Sử Dụng</a>
            <a href="/chinh-sach-bien-tap" style="color: #57534e;">Chính Sách Biên Tập</a>
          </nav>
        </footer>
      </main>`;
}

export function buildTermsSsrHtml(): string {
  return `<main id="prerender-content" style="max-width: 58rem; margin: 2rem auto; padding: 0 1rem; font-family: 'Be Vietnam Pro', system-ui, sans-serif; color: #1c1917; line-height: 1.7;">
        <nav aria-label="Breadcrumb" style="font-size: 0.85rem; color: #78716c; margin-bottom: 1rem;">
          <a href="/" style="color: #ea580c; text-decoration: none;">Trang chủ</a> &rsaquo;
          <span>Điều Khoản Sử Dụng</span>
        </nav>

        <header style="margin-bottom: 1.75rem; padding-bottom: 1.25rem; border-bottom: 1px solid #e7e5e4;">
          <h1 style="font-size: 1.9rem; font-weight: 800; line-height: 1.3; margin: 0 0 0.75rem 0; color: #0c0a09;">Điều Khoản Sử Dụng</h1>
          <p style="color: #44403c; font-size: 1rem; margin: 0;">
            Chào mừng bạn đến với Hôm Nay Ăn Gì (angigio.com). Khi truy cập và sử dụng các công cụ gợi ý ẩm thực, công thức nấu ăn và danh mục quán ngon của chúng tôi, bạn đồng ý tuân thủ các quy định minh bạch dưới đây.
          </p>
        </header>

        <section style="margin-bottom: 1.5rem;">
          <h2 style="font-size: 1.3rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.6rem 0;">1. Bản Chất Dịch Vụ Của Hôm Nay Ăn Gì</h2>
          <p style="color: #44403c; margin: 0 0 0.6rem 0;">Hôm Nay Ăn Gì là nền tảng hỗ trợ ra quyết định ẩm thực miễn phí với các tiện ích: Tarot Ẩm Thực 12 cung hoàng đạo, Vòng Quay Ăn Gì ngẫu nhiên, Lịch Ăn Theo Tuần, Trợ Lý AI Gợi Ý Món Ăn, Cẩm Nang Ẩm Thực 3 Miền và hơn 210+ công thức nấu món ngon.</p>
        </section>

        <section style="margin-bottom: 1.5rem;">
          <h2 style="font-size: 1.3rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.6rem 0;">2. Tính Năng Đặt Món &amp; Liên Kết Đối Tác Giao Hàng</h2>
          <p style="color: #44403c; margin: 0;">Angigio.com không trực tiếp chế biến thực phẩm hoặc vận chuyển đơn hàng. Các mức giá, calo tham khảo và nút mở nhanh ShopeeFood, GrabFood, BeFood, Google Maps đóng vai trò cầu nối tiện ích giúp thực khách tìm đúng quán ngon quanh mình.</p>
        </section>

        <section style="margin-bottom: 1.5rem;">
          <h2 style="font-size: 1.3rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.6rem 0;">3. Quyền Sở Hữu Trí Tuệ &amp; Quy Định Sử Dụng Nội Dung</h2>
          <p style="color: #44403c; margin: 0;">Toàn bộ hệ thống nội dung công thức, bài viết cẩm nang ẩm thực, giao diện thiết kế, thuật toán gợi ý và hình ảnh minh họa trên angigio.com thuộc quyền sở hữu của đội ngũ Hôm Nay Ăn Gì. Nghiêm cấm hành vi sao chép hàng loạt, thu thập dữ liệu trái phép hoặc tái phân phối vì mục đích thương mại khi chưa có chấp thuận bằng văn bản.</p>
        </section>

        <footer style="padding-top: 1.25rem; border-top: 1px solid #e7e5e4; font-size: 0.88rem; color: #57534e;">
          <nav aria-label="Liên kết chân trang" style="display: flex; flex-wrap: wrap; gap: 0.65rem 1.25rem;">
            <a href="/" style="color: #ea580c;">Trang Chủ</a>
            <a href="/gioi-thieu" style="color: #57534e;">Giới Thiệu</a>
            <a href="/lien-he" style="color: #57534e;">Liên Hệ</a>
            <a href="/chinh-sach-bao-mat" style="color: #57534e;">Chính Sách Bảo Mật</a>
            <a href="/chinh-sach-bien-tap" style="color: #57534e;">Chính Sách Biên Tập</a>
          </nav>
        </footer>
      </main>`;
}

export function buildEditorialPolicySsrHtml(): string {
  return `<main id="prerender-content" style="max-width: 58rem; margin: 2rem auto; padding: 0 1rem; font-family: 'Be Vietnam Pro', system-ui, sans-serif; color: #1c1917; line-height: 1.7;">
        <nav aria-label="Breadcrumb" style="font-size: 0.85rem; color: #78716c; margin-bottom: 1rem;">
          <a href="/" style="color: #ea580c; text-decoration: none;">Trang chủ</a> &rsaquo;
          <span>Chính Sách Biên Tập</span>
        </nav>

        <header style="margin-bottom: 1.75rem; padding-bottom: 1.25rem; border-bottom: 1px solid #e7e5e4;">
          <h1 style="font-size: 1.9rem; font-weight: 800; line-height: 1.3; margin: 0 0 0.75rem 0; color: #0c0a09;">Chính Sách Biên Tập &amp; Nội Dung Hỗ Trợ AI</h1>
          <p style="color: #44403c; font-size: 1rem; margin: 0;">
            Tại Hôm Nay Ăn Gì (angigio.com), công cụ AI chỉ hỗ trợ phác thảo và sắp xếp thông tin. Mọi bài viết công thức, cẩm nang ẩm thực và review quán ăn đều được biên tập viên kiểm duyệt, đối chiếu và chỉnh sửa trước khi đăng tải.
          </p>
        </header>

        <section style="margin-bottom: 1.5rem;">
          <h2 style="font-size: 1.3rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.6rem 0;">1. Cam Kết Minh Bạch Cốt Lõi</h2>
          <p style="color: #44403c; margin: 0;">Chúng tôi không xuất bản tự động nội dung AI thiếu kiểm soát. 100% bài viết đều được con người rà soát lại tính hợp lý, câu chữ và độ chính xác trước khi phát hành.</p>
        </section>

        <section style="margin-bottom: 1.5rem;">
          <h2 style="font-size: 1.3rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.6rem 0;">2. Vai Trò Của AI Và Con Người</h2>
          <p style="color: #44403c; margin: 0;">AI hỗ trợ lên dàn ý, tổng hợp bản nháp, rà lỗi chính tả và ước tính thông tin tham khảo. Con người trực tiếp kiểm tra công thức, đối chiếu địa chỉ/giờ mở cửa/giá tham khảo quán ăn, chọn lọc hình ảnh đúng món không watermark và phê duyệt xuất bản.</p>
        </section>

        <section style="margin-bottom: 1.5rem;">
          <h2 style="font-size: 1.3rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.6rem 0;">3. Quy Trình Kiểm Duyệt 4 Bước</h2>
          <ol style="color: #44403c; margin: 0; padding-left: 1.25rem;">
            <li>Chọn chủ đề &amp; nghiên cứu thông tin liên quan.</li>
            <li>Phác thảo bản nháp có hỗ trợ AI.</li>
            <li>Kiểm duyệt thực tế &amp; chỉnh sửa bởi con người.</li>
            <li>Cập nhật, gộp bài trùng lặp và bảo trì định kỳ.</li>
          </ol>
        </section>

        <section style="margin-bottom: 1.5rem;">
          <h2 style="font-size: 1.3rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.6rem 0;">4. Tính Tham Khảo, Bản Quyền &amp; Liên Hệ Báo Lỗi</h2>
          <p style="color: #44403c; margin: 0;">Các chỉ số calo, giá cả, thực đơn và giờ mở cửa chỉ mang tính tham khảo và có thể thay đổi theo thực tế. Để báo lỗi nội dung, góp ý chỉnh sửa hoặc yêu cầu xử lý bản quyền hình ảnh, vui lòng gửi email về <a href="mailto:tranduc474@gmail.com" style="color: #ea580c;">tranduc474@gmail.com</a> hoặc truy cập trang <a href="/lien-he" style="color: #ea580c;">Liên Hệ</a>.</p>
        </section>

        <footer style="padding-top: 1.25rem; border-top: 1px solid #e7e5e4; font-size: 0.88rem; color: #57534e;">
          <nav aria-label="Liên kết chân trang" style="display: flex; flex-wrap: wrap; gap: 0.65rem 1.25rem;">
            <a href="/" style="color: #ea580c;">Trang Chủ</a>
            <a href="/gioi-thieu" style="color: #57534e;">Giới Thiệu</a>
            <a href="/lien-he" style="color: #57534e;">Liên Hệ</a>
            <a href="/chinh-sach-bao-mat" style="color: #57534e;">Chính Sách Bảo Mật</a>
            <a href="/dieu-khoan-su-dung" style="color: #57534e;">Điều Khoản Sử Dụng</a>
          </nav>
        </footer>
      </main>`;
}

export interface AppHubSsrInput {
  path: string;
  breadcrumbName: string;
  h1: string;
  description: string;
  imageUrl?: string;
  imageAlt?: string;
  parentBreadcrumb?: { name: string; href: string };
  highlights?: string[];
  links?: Array<{ href: string; label: string; desc?: string }>;
  extraHtml?: string;
}

export function buildAppHubSsrHtml(input: AppHubSsrInput): string {
  const highlightsHtml =
    input.highlights && input.highlights.length > 0
      ? `<section style="margin-bottom: 1.75rem;">
          <h2 style="font-size: 1.3rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.75rem 0;">Điểm Nổi Bật &amp; Tính Năng Chính</h2>
          <ul style="padding-left: 1.25rem; margin: 0; color: #44403c; display: grid; gap: 0.5rem;">
            ${input.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('\n')}
          </ul>
        </section>`
      : '';

  const linksHtml =
    input.links && input.links.length > 0
      ? `<section style="margin-bottom: 1.75rem;">
          <h2 style="font-size: 1.3rem; font-weight: 800; color: #0c0a09; margin: 0 0 0.85rem 0;">Khám Phá Nội Dung &amp; Công Thức Tiêu Biểu</h2>
          <ul style="list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 0.85rem;">
            ${input.links
              .map(
                (l) => `<li style="padding: 0.85rem 1rem; background: #ffffff; border: 1px solid #e7e5e4; border-radius: 0.85rem;">
                  <a href="${escapeHtml(l.href)}" style="color: #c2410c; font-weight: 700; text-decoration: none; display: block;">${escapeHtml(l.label)}</a>
                  ${l.desc ? `<p style="font-size: 0.85rem; color: #57534e; margin: 0.3rem 0 0 0; line-height: 1.5;">${escapeHtml(l.desc)}</p>` : ''}
                </li>`
              )
              .join('\n')}
          </ul>
        </section>`
      : '';

  const parentCrumbHtml = input.parentBreadcrumb
    ? `<a href="${escapeHtml(input.parentBreadcrumb.href)}" style="color: #ea580c; text-decoration: none;">${escapeHtml(input.parentBreadcrumb.name)}</a> &rsaquo;\n          `
    : '';

  const heroImageHtml = input.imageUrl
    ? `<figure style="margin: 0 0 1.25rem 0;">
            <img src="${escapeHtml(input.imageUrl)}" alt="${escapeHtml(input.imageAlt || input.h1)}" width="1200" height="630" fetchpriority="high" decoding="async" style="width: 100%; height: auto; border-radius: 1rem; object-fit: cover;" />
          </figure>`
    : '';

  return `<main id="prerender-content" style="max-width: 60rem; margin: 2rem auto; padding: 0 1rem; font-family: 'Be Vietnam Pro', system-ui, sans-serif; color: #1c1917; line-height: 1.7;">
        <nav aria-label="Breadcrumb" style="font-size: 0.85rem; color: #78716c; margin-bottom: 1rem;">
          <a href="/" style="color: #ea580c; text-decoration: none;">Trang chủ</a> &rsaquo;
          ${parentCrumbHtml}<span>${escapeHtml(input.breadcrumbName)}</span>
        </nav>

        <header style="margin-bottom: 1.75rem; padding-bottom: 1.25rem; border-bottom: 1px solid #e7e5e4;">
          ${heroImageHtml}
          <h1 style="font-size: 1.9rem; font-weight: 800; line-height: 1.3; margin: 0 0 0.75rem 0; color: #0c0a09;">${escapeHtml(input.h1)}</h1>
          <p style="color: #44403c; font-size: 1rem; margin: 0;">${escapeHtml(input.description)}</p>
        </header>

        ${highlightsHtml}
        ${input.extraHtml || ''}
        ${linksHtml}

        <footer style="margin-top: 2rem; padding-top: 1.25rem; border-top: 1px solid #e7e5e4; font-size: 0.88rem; color: #57534e;">
          <nav aria-label="Liên kết chân trang" style="display: flex; flex-wrap: wrap; gap: 0.65rem 1.25rem;">
            <a href="/" style="color: #ea580c;">Trang Chủ Hôm Nay Ăn Gì</a>
            <a href="/vong-quay" style="color: #ea580c;">Vòng Quay Ăn Gì</a>
            <a href="/lich-an-theo-tuan" style="color: #ea580c;">Lịch Ăn Theo Tuần</a>
            <a href="/ai-goi-y-mon-an" style="color: #ea580c;">Trợ Lý AI Gợi Ý Món Ăn</a>
            <a href="/mon-ngon" style="color: #ea580c;">160+ Món Ngon</a>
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
}

