import React, { useEffect, useState } from 'react';
import {
  Home,
  BookOpen,
  Compass,
  RotateCw,
  UtensilsCrossed,
  ChefHat,
  ArrowRight,
} from 'lucide-react';
import { BlogPost } from '../data/blogPosts';
import { TabType } from '../utils/navigation';

interface NotFoundPageProps {
  onNavigate?: (tab: TabType) => void;
  suggestedPosts?: BlogPost[];
  onSelectPost?: (post: BlogPost) => void;
  requestedPath?: string;
}

const DEFAULT_ROBOTS_CONTENT =
  'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

function setMetaTag(
  selector: string,
  attrName: 'name' | 'property',
  attrValue: string,
  content: string
): void {
  let el = document.querySelector(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

const SuggestedPostThumb: React.FC<{ post: BlogPost }> = ({ post }) => {
  const [imgError, setImgError] = useState(false);
  const src = post.coverImage ? String(post.coverImage).trim() : '';

  if (!src || imgError) {
    return (
      <div className="aspect-[16/10] w-full rounded-xl bg-gradient-to-br from-orange-50 via-amber-50 to-stone-100 flex items-center justify-center text-orange-400">
        <UtensilsCrossed className="w-7 h-7" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="aspect-[16/10] w-full overflow-hidden rounded-xl bg-stone-100">
      <img
        src={src}
        alt={post.title}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
      />
    </div>
  );
};

export const NotFoundPage: React.FC<NotFoundPageProps> = ({
  onNavigate,
  suggestedPosts = [],
  onSelectPost,
  requestedPath,
}) => {
  const currentPath =
    requestedPath || (typeof window !== 'undefined' ? window.location.pathname : '');

  // Keep client-side 404 strictly non-indexable and free of stale canonical/schema
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const title = 'Không tìm thấy trang (404) | Hôm Nay Ăn Gì';
    const description =
      'Trang bạn tìm kiếm không tồn tại, đã được di chuyển hoặc gỡ bỏ. Khám phá thực đơn 160+ món ngon, vòng quay ăn gì và công thức chuẩn vị tại Hôm Nay Ăn Gì.';

    document.title = title;
    setMetaTag('meta[name="title"]', 'name', 'title', title);
    setMetaTag('meta[name="description"]', 'name', 'description', description);
    setMetaTag('meta[property="og:title"]', 'property', 'og:title', title);
    setMetaTag('meta[property="og:description"]', 'property', 'og:description', description);
    setMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', title);
    setMetaTag('meta[name="twitter:description"]', 'name', 'twitter:description', description);

    setMetaTag('meta[name="robots"]', 'name', 'robots', 'noindex, nofollow');
    setMetaTag('meta[name="googlebot"]', 'name', 'googlebot', 'noindex, nofollow');
    setMetaTag('meta[name="bingbot"]', 'name', 'bingbot', 'noindex, nofollow');

    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.remove();

    ['article-jsonld', 'webpage-jsonld', 'recipe-jsonld', 'breadcrumb-jsonld'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.remove();
    });

    return () => {
      setMetaTag('meta[name="robots"]', 'name', 'robots', DEFAULT_ROBOTS_CONTENT);
      setMetaTag('meta[name="googlebot"]', 'name', 'googlebot', DEFAULT_ROBOTS_CONTENT);
      setMetaTag('meta[name="bingbot"]', 'name', 'bingbot', DEFAULT_ROBOTS_CONTENT);
    };
  }, []);

  const handleLinkClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    tab: TabType,
    fallbackHref: string
  ) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button === 1) return;
    if (onNavigate) {
      e.preventDefault();
      onNavigate(tab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (typeof window !== 'undefined') {
      e.preventDefault();
      window.history.pushState({}, '', fallbackHref);
      window.dispatchEvent(new Event('popstate'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const quickLinks: Array<{
    title: string;
    subtitle: string;
    href: string;
    tab: TabType;
    icon: React.ReactNode;
  }> = [
    {
      title: 'Tarot Ẩm Thực',
      subtitle: 'Bốc quẻ món ăn hợp tâm trạng',
      href: '/',
      tab: 'tarot',
      icon: <Compass className="w-4 h-4 text-orange-600" aria-hidden="true" />,
    },
    {
      title: 'Vòng Quay Ăn Gì',
      subtitle: 'Chốt món ngẫu nhiên trong 3 giây',
      href: '/vong-quay',
      tab: 'wheel',
      icon: <RotateCw className="w-4 h-4 text-orange-600" aria-hidden="true" />,
    },
    {
      title: '160+ Món Ngon',
      subtitle: 'Thực đơn Bắc, Trung, Nam đủ vị',
      href: '/mon-ngon',
      tab: 'catalog',
      icon: <UtensilsCrossed className="w-4 h-4 text-orange-600" aria-hidden="true" />,
    },
    {
      title: '210+ Công Thức',
      subtitle: 'Hướng dẫn nấu ăn từng bước dễ làm',
      href: '/cach-nau-mon-ngon',
      tab: 'discover',
      icon: <ChefHat className="w-4 h-4 text-orange-600" aria-hidden="true" />,
    },
  ];

  const topPosts = suggestedPosts.slice(0, 3);

  return (
    <section
      aria-labelledby="not-found-title"
      className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-14"
    >
      <div className="bg-white rounded-3xl border border-stone-200/80 shadow-xs px-6 py-10 sm:px-12 sm:py-14">
        {/* Hero: Culinary SVG + Clear 404 Message */}
        <div className="max-w-xl mx-auto text-center">
          <div className="w-32 h-28 mx-auto mb-5" aria-hidden="true">
            <svg
              viewBox="0 0 160 140"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="w-full h-full"
            >
              {/* Soft warm halo */}
              <ellipse cx="80" cy="116" rx="54" ry="8" fill="#fed7aa" fillOpacity="0.45" />
              {/* Steam curls forming subtle question mark vibe */}
              <path
                d="M64 46C64 38 72 36 72 28C72 22 66 20 66 14"
                stroke="#f97316"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <path
                d="M84 44C84 36 93 34 93 25C93 17 85 13 78 16"
                stroke="#fb923c"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <circle cx="84" cy="52" r="2.6" fill="#ea580c" />
              {/* Chopsticks resting across rim */}
              <line
                x1="98"
                y1="66"
                x2="138"
                y2="34"
                stroke="#78350f"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              <line
                x1="106"
                y1="71"
                x2="144"
                y2="46"
                stroke="#b45309"
                strokeWidth="4"
                strokeLinecap="round"
              />
              {/* Bowl rim & body */}
              <ellipse cx="80" cy="70" rx="52" ry="12" fill="#fff7ed" stroke="#ea580c" strokeWidth="3.5" />
              <ellipse cx="80" cy="71" rx="44" ry="7" fill="#ffedd5" />
              <path
                d="M28 70C28 97 50 112 80 112C110 112 132 97 132 70C120 79 101 82 80 82C59 82 40 79 28 70Z"
                fill="#ea580c"
              />
              {/* Ceramic stripe */}
              <path
                d="M36 86C49 94 64 97 80 97C96 97 111 94 124 86"
                stroke="#fed7aa"
                strokeWidth="3"
                strokeLinecap="round"
                strokeOpacity="0.85"
              />
              {/* Bowl foot */}
              <path d="M62 111H98L94 118H66L62 111Z" fill="#c2410c" />
            </svg>
          </div>

          <p className="text-5xl sm:text-6xl font-black tracking-tight text-orange-600 tabular-nums leading-none mb-3">
            404
          </p>

          <h1
            id="not-found-title"
            className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight text-balance mb-3"
          >
            Món này đã hết hoặc không có trong thực đơn
          </h1>

          <p className="text-sm sm:text-base text-stone-600 leading-relaxed mb-4">
            Đường dẫn bạn vừa mở có thể bị gõ nhầm, đã được đổi địa chỉ hoặc bài viết đã ngừng hiển thị.
          </p>

          {currentPath && currentPath !== '/' && (
            <p className="text-xs text-stone-400 mb-7 break-all">
              Đường dẫn: <span className="font-medium text-stone-500">{currentPath}</span>
            </p>
          )}

          {/* Primary & Secondary Actions */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href="/"
              onClick={(e) => handleLinkClick(e, 'tarot', '/')}
              className="inline-flex items-center justify-center gap-2 py-2.5 px-6 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 whitespace-nowrap"
            >
              <Home className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Về trang chủ</span>
            </a>

            <a
              href="/blog"
              onClick={(e) => handleLinkClick(e, 'blog', '/blog')}
              className="inline-flex items-center justify-center gap-2 py-2.5 px-6 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-800 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 text-orange-600 shrink-0" aria-hidden="true" />
              <span>Khám phá Blog Ẩm Thực</span>
            </a>
          </div>
        </div>

        {/* Quick Destinations */}
        <div className="mt-10 pt-8 border-t border-stone-100">
          <h2 className="text-sm font-bold text-stone-900 text-center mb-5">
            Chọn nhanh bữa ngon hôm nay
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {quickLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={(e) => {
                  if (item.href === '/cach-nau-mon-ngon') {
                    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button === 1) return;
                    e.preventDefault();
                    window.history.pushState({}, '', '/cach-nau-mon-ngon');
                    window.dispatchEvent(new Event('popstate'));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                    return;
                  }
                  handleLinkClick(e, item.tab, item.href);
                }}
                className="group flex flex-col gap-1 p-4 rounded-2xl bg-stone-50/70 hover:bg-orange-50/60 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-sm font-bold text-stone-900 group-hover:text-orange-700 transition-colors whitespace-nowrap">
                    {item.icon}
                    <span>{item.title}</span>
                  </span>
                  <ArrowRight
                    className="w-3.5 h-3.5 text-stone-400 group-hover:text-orange-600 group-hover:translate-x-0.5 transition-all shrink-0"
                    aria-hidden="true"
                  />
                </div>
                <p className="text-xs text-stone-500 leading-snug">{item.subtitle}</p>
              </a>
            ))}
          </div>
        </div>

        {/* Suggested Articles */}
        {topPosts.length > 0 && (
          <div className="mt-10 pt-8 border-t border-stone-100">
            <div className="flex items-center justify-between gap-4 mb-5">
              <h2 className="text-sm font-bold text-stone-900">
                Bài viết nổi bật gợi ý cho bạn
              </h2>
              <a
                href="/blog"
                onClick={(e) => handleLinkClick(e, 'blog', '/blog')}
                className="text-xs font-semibold text-orange-600 hover:text-orange-700 hover:underline whitespace-nowrap"
              >
                Xem tất cả
              </a>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              {topPosts.map((post) => (
                <a
                  key={post.id}
                  href={`/${post.slug}`}
                  onClick={(e) => {
                    if (
                      onSelectPost &&
                      !e.ctrlKey &&
                      !e.metaKey &&
                      !e.shiftKey &&
                      !e.altKey &&
                      (e.button === 0 || e.button === undefined)
                    ) {
                      e.preventDefault();
                      onSelectPost(post);
                    }
                  }}
                  className="group flex flex-col gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 rounded-xl"
                >
                  <SuggestedPostThumb post={post} />
                  <div className="space-y-1">
                    <div className="text-[11px] text-stone-500 flex items-center gap-1.5">
                      <span>{post.category || 'Blog Ẩm Thực'}</span>
                      {post.publishDate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{post.publishDate}</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-stone-900 group-hover:text-orange-600 transition-colors line-clamp-2 leading-snug">
                      {post.title}
                    </h3>
                  </div>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
