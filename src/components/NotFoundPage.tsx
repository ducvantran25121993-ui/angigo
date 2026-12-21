import React, { useEffect, useMemo, useState } from 'react';
import {
  Home,
  BookOpen,
  Compass,
  RotateCw,
  UtensilsCrossed,
  ChefHat,
  ArrowRight,
  Search,
  X,
} from 'lucide-react';
import { BlogPost } from '../data/blogPosts';
import { INITIAL_DISHES } from '../data/dishes';
import { getRecipePath } from '../data/recipeSlugs';
import { Dish } from '../types';
import { TabType } from '../utils/navigation';

interface NotFoundPageProps {
  onNavigate?: (tab: TabType) => void;
  allPosts?: BlogPost[];
  suggestedPosts?: BlogPost[];
  onSelectPost?: (post: BlogPost) => void;
  onSelectDish?: (dish: Dish) => void;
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

function normalizeVietnamese(str: string): string {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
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
  allPosts = [],
  suggestedPosts = [],
  onSelectPost,
  onSelectDish,
  requestedPath,
}) => {
  const [heroImgError, setHeroImgError] = useState(false);
  const [query, setQuery] = useState('');

  const currentPath =
    requestedPath || (typeof window !== 'undefined' ? window.location.pathname : '');

  // Keep client-side 404 strictly non-indexable and free of stale canonical/schema
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const title = 'Không tìm thấy trang (404) | Hôm Nay Ăn Gì';
    const description =
      'Món này hôm nay tạm hết rồi! Đường dẫn bạn mở không tồn tại hoặc đã thay đổi. Tìm kiếm món ngon, công thức chuẩn vị hoặc quay về trang chủ Hôm Nay Ăn Gì.';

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

  const searchPool = useMemo(
    () => (allPosts.length > 0 ? allPosts : suggestedPosts),
    [allPosts, suggestedPosts]
  );

  const normalizedQuery = useMemo(() => normalizeVietnamese(query), [query]);

  const matchingPosts = useMemo(() => {
    if (!normalizedQuery) return [];
    return searchPool
      .filter((post) => {
        const hay = normalizeVietnamese(
          `${post.title || ''} ${post.category || ''} ${(post.tags || []).join(' ')}`
        );
        return hay.includes(normalizedQuery);
      })
      .slice(0, 3);
  }, [normalizedQuery, searchPool]);

  const matchingDishes = useMemo(() => {
    if (!normalizedQuery) return [];
    return INITIAL_DISHES.filter((dish) => {
      const hay = normalizeVietnamese(`${dish.vietnameseName || ''} ${dish.name || ''}`);
      return hay.includes(normalizedQuery);
    }).slice(0, 3);
  }, [normalizedQuery]);

  const hasResults = matchingPosts.length > 0 || matchingDishes.length > 0;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (matchingPosts.length > 0 && onSelectPost) {
      onSelectPost(matchingPosts[0]);
      return;
    }
    if (matchingDishes.length > 0) {
      const dish = matchingDishes[0];
      if (onSelectDish) {
        onSelectDish(dish);
        return;
      }
      const recipePath = getRecipePath(dish);
      window.history.pushState({}, '', recipePath);
      window.dispatchEvent(new Event('popstate'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (onNavigate) {
      onNavigate('blog');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/blog');
      window.dispatchEvent(new Event('popstate'));
    }
  };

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
    cta: string;
    href: string;
    tab: TabType;
    icon: React.ReactNode;
    cardClass: string;
    iconWrapClass: string;
    titleHoverClass: string;
    ctaClass: string;
  }> = [
    {
      title: 'Tarot Ẩm Thực',
      subtitle: 'Bốc quẻ món ăn hợp tâm trạng',
      cta: 'Bốc quẻ ngay',
      href: '/',
      tab: 'tarot',
      icon: <Compass className="w-5 h-5 text-white" aria-hidden="true" />,
      cardClass:
        'bg-gradient-to-br from-purple-50 via-white to-fuchsia-50/70 border-purple-200/80 hover:border-purple-400 hover:shadow-purple-100',
      iconWrapClass: 'bg-purple-600 shadow-sm shadow-purple-200',
      titleHoverClass: 'group-hover:text-purple-700',
      ctaClass: 'text-purple-700 group-hover:text-purple-800',
    },
    {
      title: 'Vòng Quay Ăn Gì',
      subtitle: 'Chốt món ngẫu nhiên trong 3 giây',
      cta: 'Quay chọn món',
      href: '/vong-quay',
      tab: 'wheel',
      icon: <RotateCw className="w-5 h-5 text-white" aria-hidden="true" />,
      cardClass:
        'bg-gradient-to-br from-orange-50 via-white to-amber-50/80 border-orange-200/90 hover:border-orange-400 hover:shadow-orange-100',
      iconWrapClass: 'bg-orange-600 shadow-sm shadow-orange-200',
      titleHoverClass: 'group-hover:text-orange-700',
      ctaClass: 'text-orange-700 group-hover:text-orange-800',
    },
    {
      title: '160+ Món Ngon',
      subtitle: 'Thực đơn Bắc, Trung, Nam đủ vị',
      cta: 'Xem thực đơn',
      href: '/mon-ngon',
      tab: 'catalog',
      icon: <UtensilsCrossed className="w-5 h-5 text-white" aria-hidden="true" />,
      cardClass:
        'bg-gradient-to-br from-rose-50 via-white to-orange-50/60 border-rose-200/80 hover:border-rose-400 hover:shadow-rose-100',
      iconWrapClass: 'bg-rose-600 shadow-sm shadow-rose-200',
      titleHoverClass: 'group-hover:text-rose-700',
      ctaClass: 'text-rose-700 group-hover:text-rose-800',
    },
    {
      title: '210+ Công Thức',
      subtitle: 'Hướng dẫn nấu ăn từng bước dễ làm',
      cta: 'Vào bếp ngay',
      href: '/cach-nau-mon-ngon',
      tab: 'discover',
      icon: <ChefHat className="w-5 h-5 text-white" aria-hidden="true" />,
      cardClass:
        'bg-gradient-to-br from-emerald-50 via-white to-teal-50/70 border-emerald-200/80 hover:border-emerald-400 hover:shadow-emerald-100',
      iconWrapClass: 'bg-emerald-600 shadow-sm shadow-emerald-200',
      titleHoverClass: 'group-hover:text-emerald-700',
      ctaClass: 'text-emerald-700 group-hover:text-emerald-800',
    },
  ];

  const topPosts = (suggestedPosts.length > 0 ? suggestedPosts : allPosts).slice(0, 3);

  return (
    <section
      aria-labelledby="not-found-title"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12"
    >
      <div className="bg-white rounded-3xl border border-stone-200/80 shadow-xs p-5 sm:p-8 lg:p-10">
        {/* 2-Column Editorial Hero Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-stretch">
          {/* Left: Sunlit Empty Vietnamese Bowl Photo */}
          <div className="lg:col-span-6 flex">
            {heroImgError ? (
              <div className="w-full aspect-[4/3] lg:aspect-auto lg:h-full min-h-[260px] rounded-2xl bg-gradient-to-br from-orange-50 via-amber-50 to-stone-100 flex flex-col items-center justify-center gap-3 text-orange-500 p-8 text-center">
                <UtensilsCrossed className="w-12 h-12" aria-hidden="true" />
                <span className="text-sm font-semibold text-stone-600">
                  Hôm Nay Ăn Gì · Góc Bếp Trống
                </span>
              </div>
            ) : (
              <div className="w-full aspect-[4/3] lg:aspect-auto lg:h-full min-h-[260px] overflow-hidden rounded-2xl bg-stone-100">
                <img
                  src="/images/not-found-404.jpg"
                  alt="Tô gốm trống cùng đôi đũa gỗ trên bàn ăn nắng ấm tại quán Việt"
                  fetchPriority="high"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgError(true)}
                  className="w-full h-full object-cover object-center"
                />
              </div>
            )}
          </div>

          {/* Right: Warm Editorial Copy + Inline Search + Actions */}
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-semibold text-stone-500 mb-2">
              Lỗi 404 <span aria-hidden="true">·</span> Không tìm thấy trang
            </p>

            <p className="text-5xl sm:text-6xl font-black tracking-tight text-orange-600 tabular-nums leading-none mb-3">
              404
            </p>

            <h1
              id="not-found-title"
              className="text-2xl sm:text-3xl lg:text-[34px] font-black text-stone-900 tracking-tight leading-tight text-balance mb-3"
            >
              Món này hôm nay tạm hết rồi!
            </h1>

            <p className="text-sm sm:text-base text-stone-600 leading-relaxed mb-2 max-w-xl">
              Có vẻ đường dẫn bạn vừa mở đã được chuyển sang địa chỉ khác, gõ nhầm chính tả hoặc bài viết đã ngừng phục vụ.
            </p>

            {currentPath && currentPath !== '/' && (
              <p className="text-xs text-stone-400 mb-6 break-all">
                Đường dẫn: <span className="font-medium text-stone-500">{currentPath}</span>
              </p>
            )}

            {/* Inline Live Search */}
            <div className="relative mb-6 max-w-xl">
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search
                    className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Tìm nhanh món ngon, công thức hoặc bài viết..."
                    aria-label="Tìm nhanh món ngon, công thức hoặc bài viết"
                    className="w-full h-11 pl-10 pr-9 rounded-xl bg-stone-50 border border-stone-200 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-orange-500 focus:bg-white transition-colors"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Xóa từ khóa tìm kiếm"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-600 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  className="h-11 px-5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Tìm
                </button>
              </form>

              {normalizedQuery && (
                <div
                  role="region"
                  aria-label="Kết quả gợi ý tìm kiếm"
                  className="mt-2 rounded-2xl bg-stone-50 border border-stone-200/80 p-3 space-y-2"
                >
                  {hasResults ? (
                    <>
                      {matchingDishes.map((dish) => {
                        const dishTitle = dish.vietnameseName || dish.name;
                        const recipePath = getRecipePath(dish);
                        return (
                          <a
                            key={`dish-${dish.id}`}
                            href={recipePath}
                            onClick={(e) => {
                              if (
                                onSelectDish &&
                                !e.ctrlKey &&
                                !e.metaKey &&
                                !e.shiftKey &&
                                !e.altKey &&
                                e.button === 0
                              ) {
                                e.preventDefault();
                                onSelectDish(dish);
                              }
                            }}
                            className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl hover:bg-white transition-colors text-sm text-stone-800"
                          >
                            <span className="truncate font-semibold">{dishTitle}</span>
                            <span className="text-xs text-stone-400 whitespace-nowrap shrink-0">
                              Món ngon
                            </span>
                          </a>
                        );
                      })}
                      {matchingPosts.map((post) => (
                        <a
                          key={`post-${post.id}`}
                          href={`/${post.slug}`}
                          onClick={(e) => {
                            if (
                              onSelectPost &&
                              !e.ctrlKey &&
                              !e.metaKey &&
                              !e.shiftKey &&
                              !e.altKey &&
                              e.button === 0
                            ) {
                              e.preventDefault();
                              onSelectPost(post);
                            }
                          }}
                          className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl hover:bg-white transition-colors text-sm text-stone-800"
                        >
                          <span className="truncate font-semibold">{post.title}</span>
                          <span className="text-xs text-stone-400 whitespace-nowrap shrink-0">
                            Bài viết
                          </span>
                        </a>
                      ))}
                    </>
                  ) : (
                    <p className="text-xs text-stone-500 px-2 py-1">
                      Không tìm thấy kết quả khớp với “{query}”. Hãy thử từ khóa ngắn hơn như “phở”, “bún”, “cà phê” hoặc “cơm”.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Primary & Secondary Actions */}
            <div className="flex flex-wrap items-center gap-3">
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
        </div>

        {/* Quick Destinations Strip */}
        <div className="mt-10 pt-8 border-t border-stone-100">
          <div className="mb-5">
            <h2 className="text-lg sm:text-xl font-extrabold text-stone-900">
              Chọn nhanh bữa ngon hôm nay
            </h2>
            <p className="text-sm text-stone-500 mt-1">
              Chọn một cách gợi ý bên dưới để chốt món ngon ngay trong tích tắc
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
                className={`group flex flex-col justify-between gap-4 p-5 rounded-2xl border shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 ${item.cardClass}`}
              >
                <div className="space-y-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center transition-transform duration-200 group-hover:scale-105 ${item.iconWrapClass}`}
                  >
                    {item.icon}
                  </div>
                  <div className="space-y-1">
                    <h3
                      className={`text-base font-extrabold text-stone-900 transition-colors whitespace-nowrap ${item.titleHoverClass}`}
                    >
                      {item.title}
                    </h3>
                    <p className="text-sm text-stone-600 leading-snug">{item.subtitle}</p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 text-sm font-bold whitespace-nowrap ${item.ctaClass}`}
                >
                  <span>{item.cta}</span>
                  <ArrowRight
                    className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1 shrink-0"
                    aria-hidden="true"
                  />
                </span>
              </a>
            ))}
          </div>
        </div>

        {/* Suggested Popular Articles */}
        {topPosts.length > 0 && (
          <div className="mt-10 pt-8 border-t border-stone-100">
            <div className="flex items-center justify-between gap-4 mb-5">
              <h2 className="text-base font-bold text-stone-900">
                Bài viết nổi bật gợi ý cho bạn
              </h2>
              <a
                href="/blog"
                onClick={(e) => handleLinkClick(e, 'blog', '/blog')}
                className="text-xs sm:text-sm font-semibold text-orange-600 hover:text-orange-700 hover:underline whitespace-nowrap"
              >
                Xem tất cả
              </a>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 lg:gap-6">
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
                    <div className="text-xs text-stone-500 flex items-center gap-1.5">
                      <span>{post.category || 'Blog Ẩm Thực'}</span>
                      {post.publishDate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{post.publishDate}</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-stone-900 group-hover:text-orange-600 transition-colors line-clamp-2 leading-snug">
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
