import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  BookOpen,
  Search,
  Calendar,
  Clock,
  ArrowLeft,
  Share2,
  Tag,
  PlusCircle,
  Check,
  Copy,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Utensils,
  ExternalLink,
  X,
  Eye,
  Edit3,
  Home,
  AlertCircle,
  Star,
  MapPin,
} from 'lucide-react';
import {
  BlogPost,
  BLOG_CATEGORIES,
  INITIAL_BLOG_POSTS,
  getBlogPostBySlug,
  getCustomBlogPosts,
  getDeletedPostSlugs,
  fetchAndSyncCustomPosts,
  normalizeBlogPost,
  getPostRatingData,
  getUserLocalPostVote,
  RealPostRatingSummary,
} from '../data/blogPosts';
import {
  getPostRatingFromFirestore,
  submitPostRatingToFirestore,
} from '../firebase';
import {
  BlogCategoryConfig,
  BLOG_CATEGORY_CONFIGS,
  getBlogCategoryBySlug,
  getBlogCategoryByName,
  getBlogCategoryPath,
} from '../data/blogCategories';
import { INITIAL_DISHES } from '../data/dishes';
import { findDishByRecipeSlug, getRecipePath } from '../data/recipeSlugs';
import { Dish } from '../types';
import { NotFoundPage } from './NotFoundPage';
import {
  TabType,
  setBlogPaginationHeadLinks,
  isBlogCategoryHubPath,
  getBlogCategoryHubFromUrl,
} from '../utils/navigation';
import {
  formatBlogSeoTitle,
  parseBlogPublishedIso,
  resolveBlogModifiedIso,
  resolveDisplayBlogAuthor,
  formatBlogUpdatedDateVi,
} from '../utils/seoHelpers';
import {
  getCurrentNavKey,
  getOriginNavKey,
  getOriginUrl,
  getCurrentNavSnapshot,
  saveCurrentViewState,
  setActiveViewPatch,
} from '../utils/navigationHistory';
import { getRelatedDishesForPost, isDrinkFocusedPost } from '../utils/relatedDishes';

interface BlogPageProps {
  onNavigate?: (tab: TabType) => void;
  onSelectDish?: (dish: Dish) => void;
}

const LOCAL_STORAGE_CUSTOM_POSTS = 'angigio_custom_blog_posts';
const POSTS_PER_PAGE = 15;

function parseBlogPageFromLocation(): number {
  if (typeof window === 'undefined') return 1;
  const pathname = window.location.pathname.replace(/\/$/, '') || '/';
  if (pathname !== '/blog' && pathname !== '' && !isBlogCategoryHubPath(pathname)) return 1;
  const params = new URLSearchParams(window.location.search);
  const parsed = parseInt(params.get('page') || '1', 10);
  return Number.isFinite(parsed) && parsed > 1 ? parsed : 1;
}

function buildBlogPageHref(page: number, basePath = '/blog'): string {
  const cleanBase = basePath.replace(/\/$/, '') || '/blog';
  return page <= 1 ? cleanBase : `${cleanBase}?page=${page}`;
}

function getPaginationItems(current: number, total: number): Array<number | 'ellipsis-left' | 'ellipsis-right'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  const items: Array<number | 'ellipsis-left' | 'ellipsis-right'> = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);
  if (left > 2) items.push('ellipsis-left');
  for (let p = left; p <= right; p++) {
    items.push(p);
  }
  if (right < total - 1) items.push('ellipsis-right');
  items.push(total);
  return items;
}

export const BlogPage: React.FC<BlogPageProps> = ({ onNavigate, onSelectDish }) => {
  const initialBlogSnap = typeof window !== 'undefined' ? getCurrentNavSnapshot()?.blog : undefined;
  const initialUrlHub = typeof window !== 'undefined' ? getBlogCategoryHubFromUrl() : null;
  const [selectedCategory, setSelectedCategory] = useState<string>(
    () => initialUrlHub?.name || initialBlogSnap?.category || 'Tất Cả'
  );
  const [searchQuery, setSearchQuery] = useState<string>(() => initialBlogSnap?.search || '');
  const [currentPage, setCurrentPage] = useState<number>(() =>
    initialUrlHub ? parseBlogPageFromLocation() : initialBlogSnap?.page || parseBlogPageFromLocation()
  );
  const postsListRef = useRef<HTMLDivElement>(null);
  const [customPosts, setCustomPosts] = useState<BlogPost[]>(() => {
    return getCustomBlogPosts().map(normalizeBlogPost);
  });
  const [deletedSlugs, setDeletedSlugs] = useState<Set<string>>(() => getDeletedPostSlugs());

  // Current active post when viewing detail
  const [activePost, setActivePost] = useState<BlogPost | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const hash = window.location.hash;
      if (hash && hash.includes('post_data=')) {
        const match = hash.match(/post_data=([^&]+)/);
        if (match && match[1]) {
          const jsonStr = decodeURIComponent(match[1]);
          const postObj = JSON.parse(jsonStr);
          if (postObj && postObj.slug) {
            const normalized = normalizeBlogPost(postObj);
            const existingRaw = localStorage.getItem('angigio_custom_blog_posts');
            const list = existingRaw ? JSON.parse(existingRaw) : [];
            if (!list.some((p: any) => p.slug === normalized.slug)) {
              list.unshift(normalized);
              localStorage.setItem('angigio_custom_blog_posts', JSON.stringify(list));
              (window as any).__INITIAL_CUSTOM_POSTS__ = list;
            }
            return normalized;
          }
        }
      }
    } catch {}

    const pathname = window.location.pathname.replace(/\/$/, '') || '';
    if (pathname === '/blog' || pathname === '' || isBlogCategoryHubPath(pathname)) return null;
    if (pathname.startsWith('/blog/')) {
      const slug = pathname.replace('/blog/', '');
      const found = getBlogPostBySlug(slug);
      return found ? normalizeBlogPost(found) : null;
    }
    const slug = pathname.replace(/^\//, '');
    const found = getBlogPostBySlug(slug);
    return found ? normalizeBlogPost(found) : null;
  });
  const activePostRef = useRef<BlogPost | null>(activePost);
  useEffect(() => {
    activePostRef.current = activePost;
  }, [activePost]);
  const [isSyncingPost, setIsSyncingPost] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const pathname = window.location.pathname.replace(/\/$/, '') || '';
    if (pathname === '/blog' || pathname === '' || pathname === '/' || isBlogCategoryHubPath(pathname)) return false;
    return !activePost;
  });

  // Modal create post state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);

  // Real Star Rating state for active post (persisted in Cloud Firestore)
  const [userRatingScore, setUserRatingScore] = useState<number>(5);
  const [hoverRatingScore, setHoverRatingScore] = useState<number>(0);
  const [hasSubmittedReview, setHasSubmittedReview] = useState<boolean>(false);
  const [livePostRating, setLivePostRating] = useState<RealPostRatingSummary | null>(null);
  const [isSubmittingRating, setIsSubmittingRating] = useState<boolean>(false);
  const [ratingFeedback, setRatingFeedback] = useState<string>('');

  useEffect(() => {
    if (!activePost?.slug) {
      setLivePostRating(null);
      setHasSubmittedReview(false);
      setRatingFeedback('');
      return;
    }
    let cancelled = false;
    const existingVote = getUserLocalPostVote(activePost.slug);
    setHasSubmittedReview(existingVote !== null);
    setUserRatingScore(existingVote ?? 5);
    setHoverRatingScore(0);
    setRatingFeedback('');
    setLivePostRating(null);

    getPostRatingFromFirestore(activePost.slug)
      .then((summary) => {
        if (!cancelled) {
          setLivePostRating(summary);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [activePost?.slug]);

  const handleUserSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePost || isSubmittingRating) return;
    setIsSubmittingRating(true);
    setRatingFeedback('');
    try {
      const { summary, alreadyVoted } = await submitPostRatingToFirestore(
        activePost.slug,
        userRatingScore
      );
      setLivePostRating(summary);
      setHasSubmittedReview(true);
      if (alreadyVoted) {
        setRatingFeedback('Bạn đã đánh giá bài viết này trước đó rồi.');
      }
    } catch {
      setRatingFeedback('Không thể lưu đánh giá lúc này, vui lòng thử lại sau.');
    } finally {
      setIsSubmittingRating(false);
    }
  };

  // Form state for creating new post
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<BlogPost['category']>('Mẹo Nhà Bếp');
  const [newExcerpt, setNewExcerpt] = useState('');
  const [newCoverImage, setNewCoverImage] = useState(
    'https://images.unsplash.com/photo-1498837167922-ddd27525d352?w=1200&auto=format&fit=crop&q=80'
  );
  const [newAuthorName, setNewAuthorName] = useState('Đức Trần');
  const [newAuthorRole, setNewAuthorRole] = useState('Biên tập viên Ẩm thực • Hôm Nay Ăn Gì');
  const [newTags, setNewTags] = useState('Món ngon, Mẹo nhà bếp, Nấu ăn ngon');
  const [newReadTime, setNewReadTime] = useState('5 phút đọc');
  const [newContent, setNewContent] = useState('');
  const [previewMode, setPreviewMode] = useState(false);

  // All posts combined: custom posts come FIRST so newly published posts from admin appear at the very top!
  const allPosts = useMemo(() => {
    const postMap = new Map<string, BlogPost>();
    // 1. Custom posts first (most recently added/edited by admin)
    (customPosts || []).forEach((p) => {
      if (p && (p.slug || p.id)) {
        const s = (p.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
        const id = (p.id || '').toLowerCase().trim();
        if (!deletedSlugs.has(s) && !deletedSlugs.has(id)) {
          const normalized = normalizeBlogPost(p);
          postMap.set(normalized.slug, normalized);
        }
      }
    });
    // 2. Add initial blog posts if not overridden and NOT DELETED
    INITIAL_BLOG_POSTS.forEach((p) => {
      const s = (p.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
      const id = (p.id || '').toLowerCase().trim();
      if (!deletedSlugs.has(s) && !deletedSlugs.has(id)) {
        // Check if overridden by ANY custom post
        const isOverridden = (customPosts || []).some((cp) => {
          const cpSlug = (cp.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
          const cpId = (cp.id || '').toLowerCase().trim();
          const cpOldSlug = ((cp as any).oldSlug || (cp as any).previousSlug || '').toLowerCase().trim();
          return Boolean(
            (cpSlug && (cpSlug === s || cpSlug === id)) ||
            (cpId && (cpId === id || cpId === s)) ||
            (cpOldSlug && (cpOldSlug === s || cpOldSlug === id))
          );
        });
        if (!isOverridden && !postMap.has(p.slug)) {
          postMap.set(p.slug, normalizeBlogPost(p));
        }
      }
    });
    return Array.from(postMap.values());
  }, [customPosts, deletedSlugs]);

  // Featured post for hero section: prioritize the most recently published/edited post at allPosts[0]
  const featuredPost = useMemo(() => {
    return allPosts[0] || allPosts.find((p) => p.featured);
  }, [allPosts]);

  // Filter posts
  const filteredPosts = useMemo(() => {
    return allPosts.filter((post) => {
      const matchCategory =
        selectedCategory === 'Tất Cả' || post.category === selectedCategory;
      const matchSearch =
        searchQuery.trim() === '' ||
        post.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        post.excerpt.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (post.tags || []).some((t) => t.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchCategory && matchSearch;
    });
  }, [allPosts, selectedCategory, searchQuery]);

  const activeCategoryConfig = useMemo<BlogCategoryConfig | null>(() => {
    if (selectedCategory === 'Tất Cả') return null;
    return getBlogCategoryByName(selectedCategory);
  }, [selectedCategory]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { 'Tất Cả': allPosts.length };
    for (const post of allPosts) {
      counts[post.category] = (counts[post.category] || 0) + 1;
    }
    return counts;
  }, [allPosts]);

  // Show 'Tất Cả' + populated categories (plus current selectedCategory if viewing an empty hub directly)
  const visibleCategories = useMemo(() => {
    const populated = Array.from(new Set(BLOG_CATEGORIES))
      .filter((cat) => cat !== 'Tất Cả' && ((categoryCounts[cat] || 0) > 0 || cat === selectedCategory))
      .sort((a, b) => (categoryCounts[b] || 0) - (categoryCounts[a] || 0));
    return ['Tất Cả', ...populated];
  }, [categoryCounts, selectedCategory]);

  const categoryHubCards = useMemo(() => {
    return BLOG_CATEGORY_CONFIGS.map((cfg) => {
      const postsInCat = allPosts.filter((p) => p.category === cfg.name);
      const latestPost = postsInCat[0];
      const shortTags = cfg.keywords
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean)
        .slice(0, 2);
      return {
        cfg,
        count: postsInCat.length,
        coverImage: latestPost?.coverImage || cfg.coverImage,
        latestDate: latestPost?.publishDate || '',
        shortTags,
      };
    });
  }, [allPosts]);

  const currentListingBasePath = activeCategoryConfig ? activeCategoryConfig.path : '/blog';

  const isUnfilteredView = selectedCategory === 'Tất Cả' && searchQuery.trim() === '';

  // Exclude featuredPost from grid when unfiltered & > 1 post so top hero isn't duplicated right below itself
  const gridPosts = useMemo(() => {
    if (isUnfilteredView && featuredPost && filteredPosts.length > 1) {
      return filteredPosts.filter((p) => p.slug !== featuredPost.slug);
    }
    return filteredPosts;
  }, [isUnfilteredView, featuredPost, filteredPosts]);

  const totalPages = Math.max(1, Math.ceil(gridPosts.length / POSTS_PER_PAGE));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const paginatedPosts = useMemo(() => {
    const start = (safePage - 1) * POSTS_PER_PAGE;
    return gridPosts.slice(start, start + POSTS_PER_PAGE);
  }, [gridPosts, safePage]);

  // Continuously sync list state so leaving via ANY link saves exact page/filters
  useEffect(() => {
    if (activePost) return;
    setActiveViewPatch({
      blog: {
        page: safePage,
        category: selectedCategory,
        search: searchQuery,
      },
    });
  }, [activePost, safePage, selectedCategory, searchQuery]);

  const handleCategoryChange = (cat: string) => {
    setSelectedCategory(cat);
    setCurrentPage(1);
    if (typeof window !== 'undefined') {
      const nextCatCfg = cat === 'Tất Cả' ? null : getBlogCategoryByName(cat);
      const targetUrl = nextCatCfg ? nextCatCfg.path : '/blog';
      const curFull = (window.location.pathname.replace(/\/$/, '') || '/') + window.location.search;
      if (curFull !== targetUrl) {
        window.history.pushState({ tab: 'blog', category: cat, page: 1 }, '', targetUrl);
        window.dispatchEvent(new Event('locationchange'));
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSearchChange = (q: string) => {
    setSearchQuery(q);
    setCurrentPage(1);
    if (typeof window !== 'undefined') {
      const curPath = window.location.pathname.replace(/\/$/, '') || '/';
      if ((curPath === '/blog' || isBlogCategoryHubPath(curPath)) && window.location.search) {
        window.history.replaceState({ tab: 'blog', category: selectedCategory }, '', curPath);
      }
    }
  };

  const handlePageChange = (nextPage: number) => {
    const targetPage = Math.max(1, Math.min(totalPages, nextPage));
    setCurrentPage(targetPage);
    if (typeof window !== 'undefined') {
      const curPath = window.location.pathname.replace(/\/$/, '') || '/';
      if (curPath === '/blog' || curPath === '' || isBlogCategoryHubPath(curPath)) {
        const targetUrl =
          searchQuery.trim() === ''
            ? buildBlogPageHref(targetPage, currentListingBasePath)
            : currentListingBasePath;
        if (window.location.pathname + window.location.search !== targetUrl) {
          window.history.pushState(
            { tab: 'blog', category: selectedCategory, page: targetPage },
            '',
            targetUrl
          );
          window.dispatchEvent(new Event('locationchange'));
        }
      }
      requestAnimationFrame(() => {
        if (postsListRef.current) {
          const top = postsListRef.current.getBoundingClientRect().top + window.scrollY - 88;
          window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    }
  };

  // Helper to reliably resolve post across all data sources (always prioritize fresh getBlogPostBySlug & window.__INITIAL_CUSTOM_POSTS__)
  const resolvePostFromPath = useCallback((rawPathname?: string): BlogPost | null => {
    if (typeof window === 'undefined') return null;
    const pathname = (rawPathname ?? window.location.pathname).replace(/\/$/, '') || '';
    if (pathname === '/blog' || pathname === '' || isBlogCategoryHubPath(pathname)) return null;
    let clean = pathname.startsWith('/blog/') ? pathname.replace('/blog/', '') : pathname.replace(/^\//, '');
    try {
      clean = decodeURIComponent(clean);
    } catch {}
    clean = clean.toLowerCase().trim();

    // 1. Try getBlogPostBySlug FIRST (reads live window.__INITIAL_CUSTOM_POSTS__ & localStorage, never stale closure)
    const bySlug = getBlogPostBySlug(clean);
    if (bySlug) return normalizeBlogPost(bySlug);

    // 2. Try in window.__INITIAL_CUSTOM_POSTS__ directly
    if (Array.isArray((window as any).__INITIAL_CUSTOM_POSTS__)) {
      const inInit = (window as any).__INITIAL_CUSTOM_POSTS__.find((p: any) => {
        const s = (p.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
        const id = (p.id || '').toLowerCase().trim();
        return s === clean || id === clean;
      });
      if (inInit) return normalizeBlogPost(inInit);
    }

    // 3. Try in customPosts state
    const inCustom = customPosts.find((p) => {
      const s = (p.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
      const id = (p.id || '').toLowerCase().trim();
      return s === clean || id === clean;
    });
    if (inCustom) return normalizeBlogPost(inCustom);

    // 4. Try in allPosts
    const inAll = allPosts.find((p) => {
      const s = (p.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
      const id = (p.id || '').toLowerCase().trim();
      return s === clean || id === clean;
    });
    if (inAll) return normalizeBlogPost(inAll);

    // 5. Fallback to activePostRef if still matching
    if (activePostRef.current && ((activePostRef.current.slug || '').toLowerCase().trim() === clean || (activePostRef.current.id || '').toLowerCase().trim() === clean)) {
      return activePostRef.current;
    }

    return null;
  }, [customPosts, allPosts]);

  // Load latest posts and deleted posts from server API / Firestore on mount & focus
  useEffect(() => {
    let isMounted = true;
    const fetchLatestPosts = async () => {
      try {
        const raw = localStorage.getItem('angigio_custom_blog_posts');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const cleaned = parsed.filter((p: any) => {
              const s = (p.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
              const id = (p.id || '').toLowerCase().trim();
              return s !== 'cach-lam-com-suon-nuong-mat-ong' && id !== 'cach-lam-com-suon-nuong-mat-ong' && s !== 'com-tam-suon-bi-cha' && id !== 'com-tam-suon-bi-cha';
            });
            localStorage.setItem('angigio_custom_blog_posts', JSON.stringify(cleaned));
          }
        }
      } catch {}

      const synced = await fetchAndSyncCustomPosts(false);
      if (!isMounted) return;
      setDeletedSlugs(getDeletedPostSlugs());
      const latestCustom = (synced && synced.length > 0 ? synced : getCustomBlogPosts()).filter(
        (p) => p.slug !== 'cach-lam-com-suon-nuong-mat-ong' && p.id !== 'cach-lam-com-suon-nuong-mat-ong'
      );
      setCustomPosts(latestCustom);

      const pathname = typeof window !== 'undefined' ? window.location.pathname.replace(/\/$/, '') : '';
      let resolved: BlogPost | null = null;

      if (pathname && pathname !== '/blog' && pathname !== '/') {
        const targetSlug = pathname.replace(/^\/?blog\//, '').replace(/^\//, '').toLowerCase().trim();
        if (targetSlug) {
          // Always check getBlogPostBySlug first (which now has fresh synced data in window.__INITIAL_CUSTOM_POSTS__)
          const freshBySlug = getBlogPostBySlug(targetSlug);
          if (freshBySlug) {
            resolved = normalizeBlogPost(freshBySlug);
            setActivePost(resolved);
            activePostRef.current = resolved;
          }
          const needsRefresh =
            !resolved ||
            Boolean(resolved.isMetadataOnly) ||
            Boolean(resolved.needsBodyRefresh) ||
            (!resolved.content && !resolved.htmlContent);
          if (needsRefresh || Boolean(targetSlug)) {
            const { fetchSinglePost } = await import('../data/blogPosts');
            const singleFresh = await fetchSinglePost(targetSlug, true);
            if (isMounted && singleFresh && (singleFresh.content || singleFresh.htmlContent)) {
              resolved = singleFresh;
              setActivePost(singleFresh);
              activePostRef.current = singleFresh;
              setCustomPosts(getCustomBlogPosts().map(normalizeBlogPost));
            }
          }
        }
      }

      if (isMounted) {
        setIsSyncingPost(false);
      }
    };

    fetchLatestPosts();

    const handleCustomPostsUpdated = () => {
      if (!isMounted) return;
      setDeletedSlugs(getDeletedPostSlugs());
      const latest = getCustomBlogPosts().map(normalizeBlogPost);
      setCustomPosts(latest);
      const pathname = typeof window !== 'undefined' ? window.location.pathname.replace(/\/$/, '') : '';
      if (pathname && pathname !== '/blog' && pathname !== '/') {
        const targetSlug = pathname.replace(/^\/?blog\//, '').replace(/^\//, '').toLowerCase().trim();
        const fresh = getBlogPostBySlug(targetSlug);
        if (fresh) {
          const normalized = normalizeBlogPost(fresh);
          setActivePost(normalized);
          activePostRef.current = normalized;
          setIsSyncingPost(false);
        }
      }
    };

    window.addEventListener('custom-posts-updated', handleCustomPostsUpdated);
    return () => {
      isMounted = false;
      window.removeEventListener('custom-posts-updated', handleCustomPostsUpdated);
    };
  }, []);

  // Sync browser back/forward and URL change
  useEffect(() => {
    const handleUrlChange = (ev: Event) => {
      const pathname = window.location.pathname.replace(/\/$/, '') || '';
      const hubCfg = getBlogCategoryHubFromUrl();
      if (pathname === '/blog' || pathname === '' || hubCfg) {
        setActivePost(null);
        activePostRef.current = null;
        setIsSyncingPost(false);
        const snap = ev.type === 'popstate' ? getCurrentNavSnapshot() : null;
        if (hubCfg) {
          setSelectedCategory(hubCfg.name);
          setSearchQuery(snap?.blog?.category === hubCfg.name ? snap.blog.search || '' : '');
          setCurrentPage(parseBlogPageFromLocation());
        } else if (snap?.blog) {
          setSelectedCategory(snap.blog.category || 'Tất Cả');
          setSearchQuery(snap.blog.search || '');
          setCurrentPage(snap.blog.page || parseBlogPageFromLocation());
        } else {
          setSelectedCategory('Tất Cả');
          setCurrentPage(parseBlogPageFromLocation());
        }
      } else {
        const resolved = resolvePostFromPath(pathname);
        const missingBody =
          !resolved ||
          Boolean(resolved.isMetadataOnly) ||
          Boolean(resolved.needsBodyRefresh) ||
          (!resolved.content && !resolved.htmlContent);
        const targetSlug = pathname.replace(/^\/?blog\//, '').replace(/^\//, '').toLowerCase().trim();
        if (resolved && !missingBody) {
          setActivePost(resolved);
          activePostRef.current = resolved;
          setIsSyncingPost(false);
          if (targetSlug) {
            import('../data/blogPosts').then(async ({ fetchSinglePost }) => {
              const cloudFresh = await fetchSinglePost(targetSlug, true);
              if (cloudFresh) {
                setActivePost(cloudFresh);
                activePostRef.current = cloudFresh;
                setCustomPosts(getCustomBlogPosts().map(normalizeBlogPost));
              }
            }).catch(() => {});
          }
        } else {
          if (resolved) {
            setActivePost(resolved);
            activePostRef.current = resolved;
          }
          setIsSyncingPost(true);
          fetchAndSyncCustomPosts(false).then(async (posts) => {
            if (posts && posts.length > 0) setCustomPosts(posts);
            let secondResolved = resolvePostFromPath(pathname);
            if (targetSlug) {
              const { fetchSinglePost } = await import('../data/blogPosts');
              const fetched = await fetchSinglePost(targetSlug, true);
              if (fetched) secondResolved = fetched;
            }
            if (secondResolved) {
              setActivePost(secondResolved);
              activePostRef.current = secondResolved;
              setCustomPosts(getCustomBlogPosts().map(normalizeBlogPost));
            }
            setIsSyncingPost(false);
          });
        }
      }
    };
    window.addEventListener('popstate', handleUrlChange);
    window.addEventListener('locationchange', handleUrlChange);

    return () => {
      window.removeEventListener('popstate', handleUrlChange);
      window.removeEventListener('locationchange', handleUrlChange);
    };
  }, [resolvePostFromPath]);

  // Auto-resolve active post if allPosts updates (e.g. after API fetch finishes)
  useEffect(() => {
    const pathname = window.location.pathname.replace(/\/$/, '') || '';
    if (pathname !== '/blog' && pathname !== '' && !isBlogCategoryHubPath(pathname)) {
      const resolved = resolvePostFromPath(pathname);
      if (resolved) {
        const cur = activePostRef.current;
        if (
          !cur ||
          cur.id !== resolved.id ||
          cur.slug !== resolved.slug ||
          cur.title !== resolved.title ||
          cur.content !== resolved.content ||
          cur.htmlContent !== resolved.htmlContent ||
          cur.coverImage !== resolved.coverImage ||
          cur.excerpt !== resolved.excerpt ||
          cur.publishDate !== resolved.publishDate ||
          cur.updatedAt !== resolved.updatedAt ||
          cur.revision !== resolved.revision
        ) {
          setActivePost(resolved);
          activePostRef.current = resolved;
        }
      }
    }
  }, [allPosts, resolvePostFromPath]);

  // Update document title, meta tags, and structured JSON-LD schema when activePost changes
  useEffect(() => {
    const robotsMeta = document.querySelector('meta[name="robots"]');
    if (activePost) {
      setBlogPaginationHeadLinks(null, null);
      const setOrCreateMetaTag = (selector: string, attrName: 'name' | 'property', attrVal: string, content: string) => {
        let el = document.querySelector(selector);
        if (!el) {
          el = document.createElement('meta');
          el.setAttribute(attrName, attrVal);
          document.head.appendChild(el);
        }
        el.setAttribute('content', content);
      };

      const staleBlogIndexJsonLd = document.getElementById('blog-index-jsonld');
      if (staleBlogIndexJsonLd) staleBlogIndexJsonLd.remove();
      const effectiveTitle = formatBlogSeoTitle(activePost);
      const effectiveDesc = activePost.seoDescription?.trim() || activePost.excerpt;
      const canonicalUrl = `https://angigio.com/${activePost.slug}`;
      const rawCover = String(activePost.coverImage || '/images/default-dish.jpg').trim();
      const fullCoverUrl = rawCover.startsWith('http')
        ? rawCover
        : rawCover.startsWith('data:')
          ? 'https://angigio.com/images/default-dish.jpg'
          : `https://angigio.com${rawCover.startsWith('/') ? '' : '/'}${rawCover}`;
      const tagsList: string[] = Array.isArray(activePost.tags) ? [...activePost.tags.filter(Boolean)] : [];
      if (
        activePost.focusKeyword &&
        !tagsList.some((t) => t.toLowerCase() === String(activePost.focusKeyword).toLowerCase())
      ) {
        tagsList.unshift(String(activePost.focusKeyword));
      }
      const keywordsStr = tagsList.join(', ');
      const publishedTime = parseBlogPublishedIso(activePost.publishDate, activePost.updatedAt);
      const modifiedTime = resolveBlogModifiedIso(publishedTime, activePost.updatedAt);
      const imageAltText = activePost.title || effectiveTitle;

      document.title = effectiveTitle;
      if (robotsMeta) {
        const robotsVal = activePost.noIndex
          ? 'noindex, nofollow'
          : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
        robotsMeta.setAttribute('content', robotsVal);
        document.querySelector('meta[name="googlebot"]')?.setAttribute('content', robotsVal);
        document.querySelector('meta[name="bingbot"]')?.setAttribute('content', robotsVal);
      }

      const canonical = document.querySelector('link[rel="canonical"]');
      if (canonical) {
        canonical.setAttribute('href', canonicalUrl);
      }
      const imageSrc = document.querySelector('link[rel="image_src"]');
      if (imageSrc) {
        imageSrc.setAttribute('href', fullCoverUrl);
      }

      // Smoothly normalize address bar to canonical URL if opened via an alias
      if (typeof window !== 'undefined') {
        const currentPath = window.location.pathname.replace(/\/$/, '') || '';
        if (currentPath && currentPath !== `/${activePost.slug}` && !currentPath.startsWith('/blog/')) {
          window.history.replaceState({ tab: 'blog', slug: activePost.slug }, '', `/${activePost.slug}`);
        }
      }

      // Update primary meta, keywords & OG/Twitter tags (aligned 1:1 with SSR)
      setOrCreateMetaTag('meta[name="title"]', 'name', 'title', effectiveTitle);
      setOrCreateMetaTag('meta[name="description"]', 'name', 'description', effectiveDesc);
      if (keywordsStr) {
        setOrCreateMetaTag('meta[name="keywords"]', 'name', 'keywords', keywordsStr);
      }

      setOrCreateMetaTag('meta[property="og:type"]', 'property', 'og:type', 'article');
      setOrCreateMetaTag('meta[property="og:title"]', 'property', 'og:title', effectiveTitle);
      setOrCreateMetaTag('meta[property="og:description"]', 'property', 'og:description', effectiveDesc);
      setOrCreateMetaTag('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
      setOrCreateMetaTag('meta[property="og:image"]', 'property', 'og:image', fullCoverUrl);
      setOrCreateMetaTag('meta[property="og:image:alt"]', 'property', 'og:image:alt', imageAltText);
      setOrCreateMetaTag('meta[property="article:published_time"]', 'property', 'article:published_time', publishedTime);
      const resolvedMetaAuthor = resolveDisplayBlogAuthor(activePost.author, activePost.category);
      setOrCreateMetaTag('meta[property="article:modified_time"]', 'property', 'article:modified_time', modifiedTime);
      setOrCreateMetaTag('meta[property="article:author"]', 'property', 'article:author', resolvedMetaAuthor.name);
      setOrCreateMetaTag('meta[property="article:section"]', 'property', 'article:section', activePost.category || 'Bí Quyết Nấu Ăn');

      setOrCreateMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', effectiveTitle);
      setOrCreateMetaTag('meta[name="twitter:description"]', 'name', 'twitter:description', effectiveDesc);
      setOrCreateMetaTag('meta[name="twitter:url"]', 'name', 'twitter:url', canonicalUrl);
      setOrCreateMetaTag('meta[name="twitter:image"]', 'name', 'twitter:image', fullCoverUrl);
      setOrCreateMetaTag('meta[name="twitter:image:alt"]', 'name', 'twitter:image:alt', imageAltText);

      // JSON-LD Schema for Article & Breadcrumbs (aligned 1:1 with SSR)
      const scriptId = 'blog-post-jsonld';
      let script = document.getElementById(scriptId) as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement('script');
        script.id = scriptId;
        script.type = 'application/ld+json';
        document.head.appendChild(script);
      }

      const plainBodyWords = String(activePost.htmlContent || activePost.content || '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean).length;

      const postCatCfg = getBlogCategoryByName(activePost.category || '');
      const articleBreadcrumbs: Array<Record<string, any>> = [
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
      if (postCatCfg) {
        articleBreadcrumbs.push({
          '@type': 'ListItem',
          position: 3,
          name: postCatCfg.name,
          item: `https://angigio.com${postCatCfg.path}`,
        });
        articleBreadcrumbs.push({
          '@type': 'ListItem',
          position: 4,
          name: activePost.title,
          item: canonicalUrl,
        });
      } else {
        articleBreadcrumbs.push({
          '@type': 'ListItem',
          position: 3,
          name: activePost.title,
          item: canonicalUrl,
        });
      }

      const graphNodes: any[] = [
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
          headline: activePost.title,
          description: effectiveDesc,
          image: [fullCoverUrl],
          datePublished: publishedTime,
          dateModified: modifiedTime,
          ...(plainBodyWords > 0 ? { wordCount: plainBodyWords } : {}),
          ...(keywordsStr ? { keywords: keywordsStr } : {}),
          articleSection: activePost.category || 'Bí Quyết Nấu Ăn',
          author: {
            '@type': 'Person',
            name: resolvedMetaAuthor.name,
            jobTitle: resolvedMetaAuthor.role,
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
          itemListElement: articleBreadcrumbs,
        },
      ];

      if (Array.isArray(activePost.faqs) && activePost.faqs.length > 0) {
        graphNodes.push({
          '@type': 'FAQPage',
          '@id': `${canonicalUrl}#faq`,
          mainEntity: activePost.faqs
            .filter((f) => f && f.question && f.answer)
            .map((f) => ({
              '@type': 'Question',
              name: String(f.question),
              acceptedAnswer: {
                '@type': 'Answer',
                text: String(f.answer),
              },
            })),
        });
      }

      script.text = JSON.stringify({
        '@context': 'https://schema.org',
        '@graph': graphNodes,
      });
    } else {
      // Only apply /blog or /blog/<catSlug> metadata when genuinely on a listing route
      const currentPath = typeof window !== 'undefined' ? window.location.pathname.replace(/\/$/, '') : '/blog';
      const curHubCfg = getBlogCategoryHubFromUrl() || (currentPath.startsWith('/blog/') ? getBlogCategoryBySlug(currentPath) : null);
      if (currentPath === '/blog' || currentPath === '' || curHubCfg) {
        const effectiveHubCfg = curHubCfg || activeCategoryConfig;
        const isCleanListing = searchQuery.trim() === '' && Boolean(effectiveHubCfg);
        const seoPage = isCleanListing ? safePage : 1;
        const baseHubPath = effectiveHubCfg ? effectiveHubCfg.path : '/blog';
        const canonicalHref =
          seoPage > 1 ? `https://angigio.com${baseHubPath}?page=${seoPage}` : `https://angigio.com${baseHubPath}`;
        const blogIndexTitle = effectiveHubCfg
          ? seoPage > 1
            ? `${effectiveHubCfg.name} - Trang ${seoPage} | Blog Ăn Gì Giờ`
            : effectiveHubCfg.seoTitle
          : seoPage > 1
            ? `Blog Ẩm Thực - Trang ${seoPage} | Ăn Gì Giờ`
            : 'Blog Ẩm Thực - Cẩm Nang Món Ngon & Mẹo Bếp | Ăn Gì Giờ';
        const baseBlogDesc = effectiveHubCfg
          ? effectiveHubCfg.seoDescription
          : 'Khám phá Blog Ẩm Thực chia sẻ cẩm nang nấu ăn chuẩn vị, mẹo vặt nhà bếp, gợi ý thực đơn gia đình, kiến thức dinh dưỡng và văn hóa ẩm thực Việt Nam.';
        const blogIndexDesc = seoPage > 1 ? `Trang ${seoPage} - ${baseBlogDesc}` : baseBlogDesc;
        const blogKeywords = effectiveHubCfg
          ? effectiveHubCfg.keywords
          : 'blog ẩm thực, cẩm nang nấu ăn, mẹo nấu ăn ngon, văn hóa ẩm thực việt nam, kiến thức dinh dưỡng, công thức món ngon, hôm nay ăn gì';
        const blogIndexImage = 'https://angigio.com/og-blog.jpg';
        const blogIndexImageAlt = effectiveHubCfg
          ? `${effectiveHubCfg.name} - Blog Ẩm Thực Hôm Nay Ăn Gì`
          : 'Blog Ẩm Thực - Cẩm Nang Món Ngon & Bí Quyết Nấu Nướng';
        const isNoIndexCategory = Boolean(effectiveHubCfg && filteredPosts.length === 0);

        // Normalize /blog?page=* or /blog/<cat>?page=1/out-of-bounds cleanly in address bar
        if (typeof window !== 'undefined' && searchQuery.trim() === '' && (currentPath === '/blog' || curHubCfg)) {
          const urlParams = new URLSearchParams(window.location.search);
          if (urlParams.has('page')) {
            const expectedPath = buildBlogPageHref(seoPage, baseHubPath);
            if (window.location.pathname + window.location.search !== expectedPath) {
              window.history.replaceState(
                { tab: 'blog', category: selectedCategory, page: seoPage },
                '',
                expectedPath
              );
            }
          }
        }

        document.title = blogIndexTitle;
        const metaTitle = document.querySelector('meta[name="title"]');
        if (metaTitle) metaTitle.setAttribute('content', blogIndexTitle);
        const metaDesc = document.querySelector('meta[name="description"]');
        if (metaDesc) metaDesc.setAttribute('content', blogIndexDesc);
        const metaKeywords = document.querySelector('meta[name="keywords"]');
        if (metaKeywords) {
          metaKeywords.setAttribute('content', blogKeywords);
        }
        const ogType = document.querySelector('meta[property="og:type"]');
        if (ogType) ogType.setAttribute('content', 'website');
        document
          .querySelectorAll('meta[property^="article:"]')
          .forEach((node) => node.remove());
        const ogTitle = document.querySelector('meta[property="og:title"]');
        if (ogTitle) ogTitle.setAttribute('content', blogIndexTitle);
        const ogDesc = document.querySelector('meta[property="og:description"]');
        if (ogDesc) ogDesc.setAttribute('content', blogIndexDesc);
        const ogUrl = document.querySelector('meta[property="og:url"]');
        if (ogUrl) ogUrl.setAttribute('content', canonicalHref);
        const ogImage = document.querySelector('meta[property="og:image"]');
        if (ogImage) ogImage.setAttribute('content', blogIndexImage);
        const ogImageAlt = document.querySelector('meta[property="og:image:alt"]');
        if (ogImageAlt) ogImageAlt.setAttribute('content', blogIndexImageAlt);
        const imageSrc = document.querySelector('link[rel="image_src"]');
        if (imageSrc) imageSrc.setAttribute('href', blogIndexImage);
        const twTitle = document.querySelector('meta[name="twitter:title"]');
        if (twTitle) twTitle.setAttribute('content', blogIndexTitle);
        const twDesc = document.querySelector('meta[name="twitter:description"]');
        if (twDesc) twDesc.setAttribute('content', blogIndexDesc);
        const twUrl = document.querySelector('meta[name="twitter:url"]');
        if (twUrl) twUrl.setAttribute('content', canonicalHref);
        const twImage = document.querySelector('meta[name="twitter:image"]');
        if (twImage) twImage.setAttribute('content', blogIndexImage);
        const twImageAlt = document.querySelector('meta[name="twitter:image:alt"]');
        if (twImageAlt) twImageAlt.setAttribute('content', blogIndexImageAlt);

        const robotsContent = isNoIndexCategory
          ? 'noindex, follow'
          : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
        if (robotsMeta) {
          robotsMeta.setAttribute('content', robotsContent);
        }
        document.querySelector('meta[name="googlebot"]')?.setAttribute('content', robotsContent);
        document.querySelector('meta[name="bingbot"]')?.setAttribute('content', robotsContent);

        const canonical = document.querySelector('link[rel="canonical"]');
        if (canonical) {
          canonical.setAttribute('href', canonicalHref);
        }

        const prevUrl =
          isCleanListing && seoPage > 1
            ? `https://angigio.com${buildBlogPageHref(seoPage - 1, baseHubPath)}`
            : null;
        const nextUrl =
          isCleanListing && seoPage < totalPages
            ? `https://angigio.com${buildBlogPageHref(seoPage + 1, baseHubPath)}`
            : null;
        setBlogPaginationHeadLinks(prevUrl, nextUrl);

        const existingScript = document.getElementById('blog-post-jsonld');
        if (existingScript) existingScript.remove();

        // Sync #blog-index-jsonld: /blog root lists populated category hubs; /blog/<catSlug> lists its posts
        const populatedCategoryHubs = categoryHubCards.filter((c) => c.count > 0);
        const schemaListItems = effectiveHubCfg
          ? paginatedPosts.map((post, idx) => ({
              '@type': 'ListItem',
              position: idx + 1,
              name: post.title,
              url: `https://angigio.com/${post.slug}`,
            }))
          : populatedCategoryHubs.map((item, idx) => ({
              '@type': 'ListItem',
              position: idx + 1,
              name: item.cfg.name,
              url: `https://angigio.com${item.cfg.path}`,
            }));
        const breadcrumbItems: Array<Record<string, any>> = [
          { '@type': 'ListItem', position: 1, name: 'Trang Chủ', item: 'https://angigio.com/' },
          { '@type': 'ListItem', position: 2, name: 'Blog Ẩm Thực', item: 'https://angigio.com/blog' },
        ];
        if (effectiveHubCfg) {
          breadcrumbItems.push({
            '@type': 'ListItem',
            position: breadcrumbItems.length + 1,
            name: effectiveHubCfg.name,
            item: `https://angigio.com${effectiveHubCfg.path}`,
          });
        }
        if (seoPage > 1) {
          breadcrumbItems.push({
            '@type': 'ListItem',
            position: breadcrumbItems.length + 1,
            name: `Trang ${seoPage}`,
            item: canonicalHref,
          });
        }
        let blogIndexScript = document.getElementById('blog-index-jsonld') as HTMLScriptElement | null;
        if (!blogIndexScript) {
          blogIndexScript = document.createElement('script');
          blogIndexScript.id = 'blog-index-jsonld';
          blogIndexScript.type = 'application/ld+json';
          document.head.appendChild(blogIndexScript);
        }
        blogIndexScript.text = JSON.stringify({
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'CollectionPage',
              '@id': `${canonicalHref}#webpage`,
              url: canonicalHref,
              name: blogIndexTitle,
              description: blogIndexDesc,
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
              '@id': `${canonicalHref}#itemlist`,
              numberOfItems: schemaListItems.length,
              itemListElement: schemaListItems,
            },
            {
              '@type': 'BreadcrumbList',
              '@id': `${canonicalHref}#breadcrumb`,
              itemListElement: breadcrumbItems,
            },
          ],
        });
      }
    }
  }, [
    activePost,
    activeCategoryConfig,
    selectedCategory,
    searchQuery,
    filteredPosts.length,
    safePage,
    totalPages,
    isUnfilteredView,
    categoryHubCards,
    paginatedPosts,
  ]);

  // Open an article detail (Concise root URL without blog/)
  const handleOpenPost = (post: BlogPost, anchorId?: string) => {
    saveCurrentViewState({
      anchorId: anchorId || (!activePost ? `blog-card-${post.slug}` : undefined),
      ...(activePost
        ? {}
        : {
            blog: {
              page: safePage,
              category: selectedCategory,
              search: searchQuery,
            },
          }),
    });
    setActivePost(post);
    activePostRef.current = post;
    const targetUrl = `/${post.slug}`;
    if (window.location.pathname !== targetUrl) {
      window.history.pushState({ tab: 'blog', slug: post.slug }, '', targetUrl);
    }
    window.dispatchEvent(new Event('locationchange'));
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  // Back to exact previous place (list page + filters + scrollY, or previous post/page)
  const handleBackToList = () => {
    const originKey = getOriginNavKey();
    if (originKey) {
      window.history.back();
      return;
    }

    setActivePost(null);
    activePostRef.current = null;
    setSelectedCategory('Tất Cả');
    setCurrentPage(1);
    if (window.location.pathname !== '/blog' || window.location.search) {
      window.history.pushState({ tab: 'blog', category: 'Tất Cả' }, '', '/blog');
    }
    window.dispatchEvent(new Event('locationchange'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const blogBackButtonLabel = useMemo(() => {
    const originKey = getOriginNavKey();
    const originUrl = getOriginUrl();
    if (!originKey || !originUrl) return 'Tất cả bài viết';
    if (originUrl === '/') return 'Quay lại trang chủ';
    if (originUrl.startsWith('/blog')) return 'Quay lại danh sách bài viết';
    return 'Quay lại bài viết trước';
  }, [activePost]);

  // Copy share link
  const handleCopyShareLink = () => {
    if (typeof window !== 'undefined' && activePost) {
      try {
        const payload = encodeURIComponent(JSON.stringify(activePost));
        const shareUrl = `${window.location.origin}/${activePost.slug}#post_data=${payload}`;
        navigator.clipboard.writeText(shareUrl);
        setCopiedShareLink(true);
        setTimeout(() => setCopiedShareLink(false), 2500);
      } catch {
        navigator.clipboard.writeText(window.location.href);
        setCopiedShareLink(true);
        setTimeout(() => setCopiedShareLink(false), 2500);
      }
    }
  };

  // Handle create new post submit
  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) {
      return;
    }

    const slug = newTitle
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-');

    const createdPost: BlogPost = {
      id: slug || `post-${Date.now()}`,
      slug: slug || `post-${Date.now()}`,
      title: newTitle.trim(),
      excerpt:
        newExcerpt.trim() ||
        newContent.replace(/[#*`>]/g, '').slice(0, 160).trim() + '...',
      coverImage: newCoverImage.trim() || '/images/an-gi-cho-do-ngan.jpg',
      category: newCategory,
      categoryExplicit: true,
      tags: newTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      author: {
        name: newAuthorName.trim() || 'Đức Trần',
        role: newAuthorRole.trim() || 'Biên tập viên Ẩm thực • Hôm Nay Ăn Gì',
        avatar:
          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
      },
      publishDate: new Date().toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }),
      readTime: newReadTime.trim() || '5 phút đọc',
      content: newContent.trim(),
    };

    // 1. Sync to server API
    try {
      await fetch('/api/admin/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(createdPost),
      });
    } catch (err) {
      console.warn('API post error:', err);
    }

    // 2. Persist locally
    const updated = [createdPost, ...customPosts.filter((p) => p.slug !== createdPost.slug)];
    setCustomPosts(updated);
    try {
      localStorage.setItem(LOCAL_STORAGE_CUSTOM_POSTS, JSON.stringify(updated));
    } catch {
      // LocalStorage quota fallback
    }

    window.dispatchEvent(new Event('custom-posts-updated'));

    setIsCreateModalOpen(false);
    // Reset form
    setNewTitle('');
    setNewExcerpt('');
    setNewContent('');
    setActivePost(createdPost);
    window.history.pushState({ tab: 'blog', slug: createdPost.slug }, '', `/${createdPost.slug}`);
    window.dispatchEvent(new Event('locationchange'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Generate code snippet to paste into blogPosts.ts
  const generatePostCodeSnippet = () => {
    const slug = newTitle
      ? newTitle
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[đĐ]/g, 'd')
          .replace(/[^a-z0-9\s-]/g, '')
          .trim()
          .replace(/\s+/g, '-')
      : 'tieu-de-bai-viet';

    return `  {
    id: '${slug}',
    slug: '${slug}',
    title: '${newTitle.replace(/'/g, "\\'") || 'Tiêu đề bài viết'}',
    excerpt: '${newExcerpt.replace(/'/g, "\\'") || 'Tóm tắt bài viết...'}',
    coverImage: '${newCoverImage}',
    category: '${newCategory}',
    tags: ${JSON.stringify(newTags.split(',').map((t) => t.trim()).filter(Boolean))},
    author: {
      name: '${newAuthorName}',
      role: '${newAuthorRole}',
      avatar: 'https://images.unsplash.com/photo-1577219491135-ce391730fb2c?w=200&auto=format&fit=crop&q=80',
    },
    publishDate: '${new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })}',
    readTime: '${newReadTime}',
    content: \`
${newContent}
\`,
  },`;
  };

  // Helper to render high-contrast, fully interactive clickable anchor link with SPA routing
  const renderClickableLink = (label: string, href: string, keyIdx: number) => {
    let isInternal = href.startsWith('/');
    let targetPath = href;

    if (!isInternal) {
      try {
        const urlObj = new URL(href, typeof window !== 'undefined' ? window.location.origin : 'https://angigio.com');
        if (urlObj.hostname === 'angigio.com' || (typeof window !== 'undefined' && urlObj.hostname === window.location.hostname)) {
          isInternal = true;
          targetPath = urlObj.pathname + urlObj.search + urlObj.hash;
        }
      } catch {
        if (href.startsWith('angigio.com/')) {
          isInternal = true;
          targetPath = '/' + href.replace(/^angigio\.com\/?/, '');
        }
      }
    }

    const handleClick = (e: React.MouseEvent) => {
      if (e.ctrlKey || e.metaKey || e.button === 1) return;
      if (isInternal) {
        e.preventDefault();

        // 1. Check if this link points to a dish recipe (e.g. /suon-nuong-bbq or /cach-nau-suon-nuong-bbq)
        const matchedDish = findDishByRecipeSlug(targetPath, INITIAL_DISHES);
        if (matchedDish) {
          saveCurrentViewState();
          const originNavKey = getCurrentNavKey();
          const returnPath = `${window.location.pathname}${window.location.search}`;
          const targetRecipePath = getRecipePath(matchedDish);
          window.history.pushState(
            {
              tab: 'discover',
              section: 'recipe',
              dishId: matchedDish.id,
              returnPath,
              returnTab: 'blog',
              returnLabel: activePost ? 'bài viết trước' : 'Blog Ẩm Thực',
              returnNavKey: originNavKey,
            },
            '',
            targetRecipePath
          );
          window.dispatchEvent(new Event('locationchange'));
          if (onSelectDish) onSelectDish(matchedDish);
          if (onNavigate) onNavigate('discover');
          window.scrollTo({ top: 0, behavior: 'instant' });
          return;
        }

        // 2. Check if this link points to a blog post slug
        const cleanSlug = targetPath.replace(/^\//, '').replace(/^blog\//, '').split('?')[0].split('#')[0];
        const matchedPost = allPosts.find((p) => p.slug === cleanSlug || p.id === cleanSlug);
        if (matchedPost) {
          setActivePost(matchedPost);
          window.history.pushState({ tab: 'blog', slug: matchedPost.slug }, '', `/${matchedPost.slug}`);
          window.dispatchEvent(new Event('locationchange'));
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }

        // 3. Homepage
        if (targetPath === '/' || targetPath === '') {
          if (onNavigate) onNavigate('tarot');
          window.history.pushState(null, '', '/');
          window.dispatchEvent(new Event('locationchange'));
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }

        // 4. Any other internal path
        window.history.pushState(null, '', targetPath);
        window.dispatchEvent(new Event('locationchange'));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };

    return (
      <a
        key={`inline-link-${keyIdx}`}
        href={href}
        onClick={handleClick}
        className="text-orange-600 hover:text-orange-700 underline font-bold decoration-orange-300 hover:decoration-orange-600 transition-colors cursor-pointer inline"
        {...(!isInternal ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      >
        {label}
      </a>
    );
  };

  // Helper to parse CSS style string into React.CSSProperties
  const parseInlineCss = (styleStr: string): React.CSSProperties => {
    const res: Record<string, string> = {};
    if (!styleStr) return res;
    styleStr.split(';').forEach((pair) => {
      const idx = pair.indexOf(':');
      if (idx > -1) {
        const prop = pair.slice(0, idx).trim().toLowerCase();
        const val = pair.slice(idx + 1).trim();
        if (prop && val) {
          const camel = prop.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
          res[camel] = val;
        }
      }
    });
    return res as React.CSSProperties;
  };

  // Helper to parse inline markdown & HTML: images, bold, colors, underlines, highlights, and links
  const parseInlineContent = (text: string): React.ReactNode => {
    if (!text) return null;

    // Normalize non-breaking spaces
    let enriched = text.replace(/\u00a0/g, ' ');

    // Auto-enrich any "Xem thêm: <URL/Title>" without markdown link
    const xemThemMatch = enriched.match(/^(?:💡\s*)?(?:Xem thêm|xem thêm)[:\s]+(.+)$/i);
    if (xemThemMatch && !enriched.includes('](') && !enriched.includes('<a')) {
      const targetQuery = xemThemMatch[1].trim();
      for (const p of allPosts) {
        if (
          targetQuery.toLowerCase().includes(p.slug.toLowerCase()) ||
          targetQuery.toLowerCase().includes(p.title.toLowerCase().trim()) ||
          p.title.toLowerCase().includes(targetQuery.toLowerCase())
        ) {
          enriched = `Xem thêm: [${p.title}](https://angigio.com/${p.slug})`;
          break;
        }
      }
    }

    // Tokenizer regex: matches markdown images, links, html styled spans, u, mark, sub, sup, bold, italic, del, or raw URLs
    const TOKEN_REGEX = /(!\[[^\]]*\]\([^)]+\)|\[[^\]]+\]\([^)]+\)|<a\s+[^>]*>.*?<\/a>|<span\s+[^>]*>.*?<\/span>|<mark\s*[^>]*>.*?<\/mark>|<u>.*?<\/u>|<sub>.*?<\/sub>|<sup>.*?<\/sup>|~~[^~]+~~|\*\*[^*]+\*\*|\*[^*]+\*|https?:\/\/[^\s<)"']+|(?:\b)angigio\.com\/[^\s<)"']+)/gi;
    const parts = enriched.split(TOKEN_REGEX);

    return parts.map((part, index) => {
      if (!part) return null;

      // 1. Markdown image: ![alt](src)
      const imgMatch = part.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
      if (imgMatch) {
        const [, alt, src] = imgMatch;
        return (
          <figure
            key={`inline-img-${index}`}
            className="my-8 mx-auto w-full max-w-[420px] sm:max-w-[460px] rounded-2xl overflow-hidden border border-stone-200/90 shadow-xs bg-stone-50 block text-center"
          >
            <div className="w-full aspect-square overflow-hidden bg-stone-100 flex items-center justify-center">
              <img
                src={src}
                alt={alt || 'Hình ảnh minh họa'}
                loading="lazy"
                className="w-full h-full object-cover transition-transform hover:scale-105 duration-300"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            </div>
            {alt && (
              <figcaption className="text-center text-xs sm:text-sm text-stone-600 py-2.5 px-4 bg-stone-100/80 italic font-medium border-t border-stone-200/60">
                {alt}
              </figcaption>
            )}
          </figure>
        );
      }

      // 2. Markdown link: [label](href)
      const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        const [, rawLabel, rawHref] = linkMatch;
        return renderClickableLink(rawLabel.trim(), rawHref.trim(), index);
      }

      // 3. HTML anchor tag: <a ...href="url"...>label</a>
      const htmlLinkMatch = part.match(/^<a\s+(?:[^>]*?\s+)?href=["']([^"']*)["'][^>]*>(.*?)<\/a>$/i);
      if (htmlLinkMatch) {
        const [, rawHref, rawLabel] = htmlLinkMatch;
        return renderClickableLink(rawLabel.trim() || rawHref.trim(), rawHref.trim(), index);
      }

      // 4. HTML Styled span (<span style="...">...</span>)
      const spanMatch = part.match(/^<span\s+[^>]*style=["']([^"']*)["'][^>]*>(.*?)<\/span>$/i);
      if (spanMatch) {
        const [, styleStr, inner] = spanMatch;
        return (
          <span key={`span-${index}`} style={parseInlineCss(styleStr)}>
            {parseInlineContent(inner)}
          </span>
        );
      }

      // 5. HTML Underline (<u>...</u>)
      const uMatch = part.match(/^<u>(.*?)<\/u>$/i);
      if (uMatch) {
        return (
          <u key={`u-${index}`} className="underline underline-offset-2">
            {parseInlineContent(uMatch[1])}
          </u>
        );
      }

      // 6. HTML Mark (<mark style="...">...</mark>)
      const markMatch = part.match(/^<mark(?:\s+[^>]*style=["']([^"']*)["'])?[^>]*>(.*?)<\/mark>$/i);
      if (markMatch) {
        const [, styleStr, inner] = markMatch;
        return (
          <mark
            key={`mark-${index}`}
            className="bg-amber-200/80 px-1 py-0.5 rounded-xs text-stone-900"
            style={styleStr ? parseInlineCss(styleStr) : undefined}
          >
            {parseInlineContent(inner)}
          </mark>
        );
      }

      // 7. HTML sub / sup
      const subMatch = part.match(/^<sub>(.*?)<\/sub>$/i);
      if (subMatch) {
        return <sub key={`sub-${index}`}>{parseInlineContent(subMatch[1])}</sub>;
      }
      const supMatch = part.match(/^<sup>(.*?)<\/sup>$/i);
      if (supMatch) {
        return <sup key={`sup-${index}`}>{parseInlineContent(supMatch[1])}</sup>;
      }

      // 8. Strikethrough ~~text~~
      const delMatch = part.match(/^~~([^~]+)~~$/);
      if (delMatch) {
        return (
          <del key={`del-${index}`} className="line-through text-stone-400">
            {parseInlineContent(delMatch[1])}
          </del>
        );
      }

      // 9. Bare / Raw URL: https://... or angigio.com/...
      if (/^(?:https?:\/\/[^\s<)"']+|(?:\b)angigio\.com\/[^\s<)"']+)$/i.test(part.trim())) {
        const rawUrl = part.trim();
        const fullHref = rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`;
        const slugPart = rawUrl.split('/').filter(Boolean).pop()?.toLowerCase();
        const matchedPost = allPosts.find((p) => p.slug.toLowerCase() === slugPart);
        const displayLabel = matchedPost ? matchedPost.title : rawUrl;
        return renderClickableLink(displayLabel, fullHref, index);
      }

      // 10. Bold: **text** (recursively parse inside so bold links work)
      const boldMatch = part.match(/^\*\*([^*]+)\*\*$/);
      if (boldMatch) {
        return (
          <strong key={`inline-bold-${index}`} className="font-extrabold text-stone-900">
            {parseInlineContent(boldMatch[1])}
          </strong>
        );
      }

      // 11. Italic: *text*
      const italicMatch = part.match(/^\*([^*]+)\*$/);
      if (italicMatch) {
        return (
          <em key={`inline-italic-${index}`} className="italic">
            {parseInlineContent(italicMatch[1])}
          </em>
        );
      }

      return <React.Fragment key={`inline-txt-${index}`}>{part}</React.Fragment>;
    });
  };

  // Render markdown-like text nicely (Headings, Tables, Blockquotes, Callout Tip Boxes, Lists, Links, Paragraphs)
  const renderFormattedContent = (content: string) => {
    // Normalize content
    const normalizedContent = (content || '').replace(/\u00a0/g, ' ');
    const lines = normalizedContent.split('\n');
    const elements: React.ReactNode[] = [];
    let currentKey = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();
      if (!trimmed) continue;
      if (trimmed === '</div>' || trimmed === '</span>' || trimmed === '</p>') continue;

      // 0. Callout Box :::tip ... :::
      if (trimmed.startsWith(':::tip') || trimmed.startsWith(':::callout')) {
        const tipLines: string[] = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith(':::')) {
          if (lines[i].trim()) tipLines.push(lines[i].trim());
          i++;
        }
        let customHeader = 'Mẹo Nấu Ngon Từ Bếp Trưởng:';
        const displayLines: string[] = [];
        for (const tl of tipLines) {
          if (/^(\*\*|\*)?💡?\s*Mẹo/i.test(tl.trim()) && displayLines.length === 0) {
            customHeader = tl.replace(/[*_#]/g, '').trim();
          } else {
            displayLines.push(tl);
          }
        }
        elements.push(
          <div
            key={`tip-box-${currentKey++}`}
            className="my-6 p-5 sm:p-6 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50/80 border-l-4 border-orange-500 text-stone-800 shadow-2xs space-y-2 border border-orange-100/60 not-prose"
          >
            <div className="flex items-center gap-2 font-black text-orange-950 text-base sm:text-lg">
              <span className="text-xl">💡</span>
              <span>{customHeader}</span>
            </div>
            <div className="space-y-1.5 text-stone-700 leading-relaxed text-sm sm:text-base">
              {(displayLines.length > 0 ? displayLines : tipLines).map((tl, tlIdx) => (
                <div key={tlIdx}>{parseInlineContent(tl)}</div>
              ))}
            </div>
          </div>
        );
        continue;
      }

      // 0.5 Raw HTML Callout Box (<div class="...blog-callout-box" or border-orange)
      if (line.includes('blog-callout-box') || (line.includes('<div') && (line.includes('border-orange') || line.includes('bg-orange')))) {
        const divLines: string[] = [line];
        if (!line.includes('</div>')) {
          i++;
          while (i < lines.length && !lines[i].includes('</div>')) {
            divLines.push(lines[i]);
            i++;
          }
          if (i < lines.length) divLines.push(lines[i]);
        }
        const innerText = divLines
          .join('\n')
          .replace(/<div[^>]*>/i, '')
          .replace(/<\/div>/i, '')
          .replace(/<strong[^>]*>(.*?)<\/strong>/gi, '$1\n')
          .replace(/<p[^>]*>(.*?)<\/p>/gi, '$1\n')
          .trim();

        elements.push(
          <div
            key={`html-callout-${currentKey++}`}
            className="my-6 p-5 sm:p-6 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50/80 border-l-4 border-orange-500 text-stone-800 shadow-2xs space-y-2 border border-orange-100/60 not-prose"
          >
            <div className="flex items-center gap-2 font-black text-orange-950 text-base sm:text-lg">
              <span className="text-xl">💡</span>
              <span>Mẹo Nấu Ngon Từ Bếp Trưởng:</span>
            </div>
            <div className="space-y-1.5 text-stone-700 leading-relaxed text-sm sm:text-base">
              {innerText.split('\n').filter(Boolean).map((tl, tlIdx) => (
                <div key={tlIdx}>{parseInlineContent(tl)}</div>
              ))}
            </div>
          </div>
        );
        continue;
      }

      // 0.7 Standalone Chef Tip Box in body (e.g. "**💡 Mẹo nấu ngon từ Bếp Trưởng:**" followed by tip/links)
      if (line.includes('💡 Mẹo nấu ngon từ Bếp Trưởng') || line.includes('💡 Mẹo Hay Từ Bếp Trưởng')) {
        const tipLines: string[] = [];
        i++;
        // Gather following lines until next heading or hr or blank line separator
        while (i < lines.length && !lines[i].startsWith('#') && lines[i].trim() !== '---') {
          if (lines[i].trim()) {
            tipLines.push(lines[i].trim());
          }
          i++;
        }
        i--; // Step back one line

        elements.push(
          <div
            key={`standalone-tip-${currentKey++}`}
            className="my-6 p-5 sm:p-6 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50/80 border-l-4 border-orange-500 text-stone-800 shadow-2xs space-y-2.5 border border-orange-100/60 not-prose"
          >
            <div className="flex items-center gap-2 font-black text-orange-950 text-base sm:text-lg">
              <span className="text-xl">💡</span>
              <span>Mẹo Nấu Ngon Từ Bếp Trưởng:</span>
            </div>
            {tipLines.length > 0 && (
              <div className="space-y-1.5 text-stone-700 leading-relaxed text-sm sm:text-base">
                {tipLines.map((tl, tlIdx) => (
                  <div key={tlIdx}>{parseInlineContent(tl)}</div>
                ))}
              </div>
            )}
          </div>
        );
        continue;
      }

      // 1. Markdown Table Check (Supports standard markdown tables, tables without trailing pipe, and tables with/without separator)
      const isTableRowLine = (l: string) => {
        const trimmed = l.trim();
        return trimmed.startsWith('|') && (trimmed.endsWith('|') || trimmed.includes('|'));
      };

      if (isTableRowLine(line)) {
        const tableLines: string[] = [];
        while (i < lines.length && isTableRowLine(lines[i])) {
          tableLines.push(lines[i].trim());
          i++;
        }
        i--; // Step back one line since loop increments

        if (tableLines.length >= 1) {
          const parseRowCells = (rowText: string): string[] => {
            let trimmed = rowText.trim();
            if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
            if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
            return trimmed.split('|').map((c) => c.trim());
          };

          const firstRowCells = parseRowCells(tableLines[0]);
          let isSeparatorRow = false;
          let bodyStartIdx = 1;

          if (tableLines.length > 1) {
            const row1 = tableLines[1].trim();
            if (/^\|?(\s*[-:]+\s*\|?)+$/.test(row1)) {
              isSeparatorRow = true;
              bodyStartIdx = 2;
            }
          }

          const effectiveHeaders = isSeparatorRow ? firstRowCells : [];
          const effectiveBody = isSeparatorRow ? tableLines.slice(bodyStartIdx).map(parseRowCells) : tableLines.map(parseRowCells);

          elements.push(
            <div
              key={`table-${currentKey++}`}
              className="overflow-x-auto my-6 rounded-2xl border border-stone-200/90 shadow-2xs bg-white not-prose"
            >
              <table className="w-full text-left text-xs sm:text-sm border-collapse min-w-[500px]">
                {effectiveHeaders.length > 0 && (
                  <thead className="bg-orange-50/90 border-b border-orange-200 text-orange-950 font-black">
                    <tr>
                      {effectiveHeaders.map((h, hIdx) => (
                        <th key={hIdx} className="px-4 py-3 font-black text-stone-900 border-r border-orange-100/60 last:border-r-0">
                          {parseInlineContent(h)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                )}
                <tbody className="divide-y divide-stone-100">
                  {effectiveBody.map((r, rIdx) => (
                    <tr
                      key={rIdx}
                      className={rIdx % 2 === 0 ? 'bg-white hover:bg-orange-50/20' : 'bg-stone-50/70 hover:bg-orange-50/30'}
                    >
                      {r.map((c, cIdx) => (
                        <td key={cIdx} className="px-4 py-3 text-stone-700 leading-relaxed font-medium border-r border-stone-100 last:border-r-0">
                          {parseInlineContent(c)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
          continue;
        }
      }

      // 1.2 Raw HTML Table Check (<table>...</table>)
      if (line.includes('<table')) {
        const rawTableLines: string[] = [line];
        if (!line.includes('</table>')) {
          i++;
          while (i < lines.length && !lines[i].includes('</table>')) {
            rawTableLines.push(lines[i]);
            i++;
          }
          if (i < lines.length) rawTableLines.push(lines[i]);
        }
        const fullTableHtml = rawTableLines.join('\n');
        const rowMatches = fullTableHtml.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || [];
        if (rowMatches.length > 0) {
          const rowsData = rowMatches.map((rowHtml) => {
            const cells = (rowHtml.match(/<(th|td)[^>]*>([\s\S]*?)<\/(th|td)>/gi) || []).map((c) =>
              c.replace(/<\/?(th|td)[^>]*>/gi, '').trim()
            );
            const isHead = rowHtml.toLowerCase().includes('<th');
            return { cells, isHead };
          });

          const headRow = rowsData.find((r) => r.isHead) || (rowsData.length > 1 ? rowsData[0] : null);
          const bodyRows = headRow ? rowsData.filter((r) => r !== headRow) : rowsData;

          elements.push(
            <div
              key={`html-table-${currentKey++}`}
              className="overflow-x-auto my-6 rounded-2xl border border-stone-200/90 shadow-2xs bg-white not-prose"
            >
              <table className="w-full text-left text-xs sm:text-sm border-collapse min-w-[500px]">
                {headRow && (
                  <thead className="bg-orange-50/90 border-b border-orange-200 text-orange-950 font-black">
                    <tr>
                      {headRow.cells.map((h, hIdx) => (
                        <th key={hIdx} className="px-4 py-3 font-black text-stone-900 border-r border-orange-100/60 last:border-r-0">
                          {parseInlineContent(h)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                )}
                <tbody className="divide-y divide-stone-100">
                  {bodyRows.map((r, rIdx) => (
                    <tr
                      key={rIdx}
                      className={rIdx % 2 === 0 ? 'bg-white hover:bg-orange-50/20' : 'bg-stone-50/70 hover:bg-orange-50/30'}
                    >
                      {r.cells.map((c, cIdx) => (
                        <td key={cIdx} className="px-4 py-3 text-stone-700 leading-relaxed font-medium border-r border-stone-100 last:border-r-0">
                          {parseInlineContent(c)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
          continue;
        }
      }

      // 1.5 Horizontal Rule (--- or ***)
      if (line.trim() === '---' || line.trim() === '***') {
        elements.push(
          <hr key={`hr-${currentKey++}`} className="my-8 border-t border-stone-200" />
        );
        continue;
      }

      // 2. Headings
      if (line.startsWith('### ')) {
        const headingText = line.replace('### ', '');
        elements.push(
          <h3
            key={`h3-${currentKey++}`}
            className="text-xl sm:text-2xl font-black text-stone-900 mt-8 mb-4 flex items-center gap-2 border-b border-orange-100 pb-2.5"
          >
            <span className="w-2 h-6 bg-orange-500 rounded-full inline-block shrink-0" />
            <span>{parseInlineContent(headingText)}</span>
          </h3>
        );
      } else if (line.startsWith('## ')) {
        const headingText = line.replace('## ', '');
        elements.push(
          <h2
            key={`h2-${currentKey++}`}
            className="text-2xl sm:text-3xl font-black text-stone-900 mt-10 mb-4"
          >
            {parseInlineContent(headingText)}
          </h2>
        );
      } else if (line.startsWith('# ')) {
        const headingText = line.replace('# ', '');
        elements.push(
          <h2
            key={`h1-as-h2-${currentKey++}`}
            className="text-2xl sm:text-3xl font-black text-stone-900 mt-10 mb-4"
          >
            {parseInlineContent(headingText)}
          </h2>
        );
      } else if (line.startsWith('> ')) {
        // Collect consecutive blockquote lines together into a single card!
        const bqLines: string[] = [];
        while (i < lines.length && lines[i].startsWith('> ')) {
          bqLines.push(lines[i].replace(/^>\s?/, ''));
          i++;
        }
        i--; // Step back one line

        const isTipBlock = bqLines.some((l) => l.includes('💡') || /Mẹo\s(nấu|nhỏ|hay|bếp)/i.test(l));

        elements.push(
          <blockquote
            key={`quote-${currentKey++}`}
            style={{
              borderLeft: '4px solid #ea580c',
              borderTop: 'none',
              borderRight: 'none',
              borderBottom: 'none',
              backgroundColor: '#fff7ed',
              padding: '0.625rem 1.25rem',
              margin: '1.25rem 0',
              fontStyle: 'italic',
              color: '#44403c',
              borderRadius: '0 0.5rem 0.5rem 0',
            }}
            className={`my-5 leading-relaxed text-sm sm:text-base border-l-4 border-solid border-orange-600 bg-orange-50/80 text-stone-800 italic rounded-r-lg shadow-2xs space-y-1 ${
              isTipBlock
                ? 'bg-gradient-to-r from-amber-50 to-orange-50/80 border-orange-500 font-normal border-r border-t border-b border-orange-100/60'
                : ''
            }`}
          >
            {isTipBlock && (
              <div className="flex items-center gap-1.5 font-black text-orange-950 text-sm sm:text-base not-italic mb-1">
                <span>💡</span>
                <span>Mẹo Hay & Gợi Ý Thêm:</span>
              </div>
            )}
            {bqLines.map((bql, bqIdx) => (
              <p key={bqIdx} className={isTipBlock ? 'not-italic my-0.5 text-stone-700' : 'my-0.5'}>
                {parseInlineContent(bql)}
              </p>
            ))}
          </blockquote>
        );
      } else if (line.startsWith('- ') || line.startsWith('* ')) {
        const itemText = line.startsWith('- ') ? line.replace('- ', '') : line.replace('* ', '');
        elements.push(
          <li
            key={`li-${currentKey++}`}
            className="ml-5 list-disc text-stone-700 my-2 leading-relaxed text-sm sm:text-base"
          >
            {parseInlineContent(itemText)}
          </li>
        );
      } else if (/^!\[([^\]]*)\]\(([^)]+)\)$/.test(line.trim())) {
        const imgMatch = line.trim().match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
        if (imgMatch) {
          const [, alt, src] = imgMatch;
          elements.push(
            <figure
              key={`img-${currentKey++}`}
              className="my-8 mx-auto w-full max-w-[420px] sm:max-w-[460px] rounded-2xl overflow-hidden border border-stone-200/90 shadow-xs bg-stone-50 text-center"
            >
              <div className="w-full aspect-square overflow-hidden bg-stone-100 flex items-center justify-center">
                <img
                  src={src}
                  alt={alt || 'Hình ảnh món ngon'}
                  loading="lazy"
                  className="w-full h-full object-cover transition-transform hover:scale-105 duration-300"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              </div>
              {alt && (
                <figcaption className="text-center text-xs sm:text-sm text-stone-600 py-2.5 px-4 bg-stone-100/80 font-medium italic border-t border-stone-200/60">
                  {alt}
                </figcaption>
              )}
            </figure>
          );
        }
      } else if (line.trim().match(/^<div\s+[^>]*style=["'][^"']*text-align:\s*(center|right|justify)/i)) {
        const alignMatch = line.match(/text-align:\s*(center|right|justify)/i);
        const alignDir = alignMatch ? alignMatch[1] : 'left';
        let innerHtml = line.replace(/^<div\s+[^>]*style=["'][^"']*text-align:\s*(center|right|justify)[^"']*["'][^>]*>/i, '');
        if (innerHtml.includes('</div>')) {
          innerHtml = innerHtml.replace(/<\/div>.*$/, '');
        } else {
          const innerLines: string[] = [innerHtml];
          while (i + 1 < lines.length && !lines[i + 1].includes('</div>')) {
            i++;
            innerLines.push(lines[i]);
          }
          if (i + 1 < lines.length && lines[i + 1].includes('</div>')) {
            i++;
            innerLines.push(lines[i].replace(/<\/div>.*$/, ''));
          }
          innerHtml = innerLines.join('\n');
        }
        elements.push(
          <div
            key={`aligned-${currentKey++}`}
            className="my-3 leading-relaxed text-sm sm:text-base text-stone-700"
            style={{ textAlign: alignDir as any }}
          >
            {parseInlineContent(innerHtml.trim())}
          </div>
        );
      } else if (line.trim().startsWith('<p') && line.trim().endsWith('</p>')) {
        const innerText = line.trim().replace(/^<p[^>]*>/i, '').replace(/<\/p>$/i, '');
        if (!innerText.trim() || innerText.trim() === '&nbsp;') {
          elements.push(<div key={`spacer-${currentKey++}`} className="h-3" />);
        } else {
          elements.push(
            <p
              key={`p-html-${currentKey++}`}
              className="text-stone-700 my-3 leading-relaxed text-sm sm:text-base"
            >
              {parseInlineContent(innerText)}
            </p>
          );
        }
      } else if (line.trim().length > 0) {
        elements.push(
          <p
            key={`p-${currentKey++}`}
            className="text-stone-700 my-3 leading-relaxed text-sm sm:text-base"
          >
            {parseInlineContent(line)}
          </p>
        );
      }
    }

    return elements;
  };

  // Find topic-matched related dishes / drinks for active post
  const relatedDishes = useMemo(() => {
    return getRelatedDishesForPost(activePost, INITIAL_DISHES);
  }, [activePost]);

  const isDrinkPost = useMemo(() => {
    return activePost ? isDrinkFocusedPost(activePost, relatedDishes) : false;
  }, [activePost, relatedDishes]);

  return (
    <div className="min-h-screen bg-stone-50/60 pb-4 sm:pb-6 overflow-x-clip">
      {/* 1. ARTICLE DETAIL VIEW */}
      {activePost ? (
        <article className="max-w-6xl xl:max-w-7xl mx-auto px-1.5 sm:px-6 lg:px-8 pt-4 sm:pt-8 animate-fade-in min-w-0 overflow-x-clip">
          {/* Action Header: Back button & Share */}
          <div className="flex items-center justify-between gap-3 mb-6">
            <button
              onClick={handleBackToList}
              className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-stone-600 hover:text-orange-600 bg-white hover:bg-orange-50 px-3.5 py-2 rounded-xl border border-stone-200 shadow-2xs transition-all cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{blogBackButtonLabel}</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                onClick={handleCopyShareLink}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-600 hover:text-orange-600 bg-white px-3 py-2 rounded-xl border border-stone-200 shadow-2xs transition-all cursor-pointer"
                title="Sao chép liên kết bài viết"
              >
                {copiedShareLink ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span className="text-emerald-600">Đã chép link!</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-4 h-4" />
                    <span>Chia sẻ</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Article Header + Cover Banner (2-column Split Hero on PC, stacked untouched on Mobile) */}
          <div className="mb-6 sm:mb-8 md:w-full md:bg-white md:rounded-3xl md:border md:border-stone-200/80 md:shadow-xs md:grid md:grid-cols-12 md:items-center md:overflow-hidden">
            {/* Left / Top: Article Header Info */}
            <div className="bg-white md:bg-transparent rounded-2xl sm:rounded-3xl md:rounded-none p-3.5 sm:p-10 md:p-7 lg:p-10 xl:p-11 border border-stone-200/80 md:border-0 shadow-xs md:shadow-none mb-6 sm:mb-8 md:mb-0 md:col-span-7 flex flex-col justify-between min-w-0">
              <div>
                <div className="flex flex-wrap items-center gap-2.5 mb-4">
                  <a
                    href={getBlogCategoryPath(activePost.category)}
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && (e.button === 0 || e.button === undefined)) {
                        e.preventDefault();
                        const catCfg = getBlogCategoryByName(activePost.category);
                        setActivePost(null);
                        activePostRef.current = null;
                        setSelectedCategory(catCfg?.name || activePost.category || 'Tất Cả');
                        setCurrentPage(1);
                        const targetUrl = catCfg ? catCfg.path : '/blog';
                        window.history.pushState({ tab: 'blog', category: catCfg?.name || activePost.category }, '', targetUrl);
                        window.dispatchEvent(new Event('locationchange'));
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }
                    }}
                    className="px-3 py-1 bg-orange-100 hover:bg-orange-200 text-orange-800 text-xs font-black uppercase tracking-wider rounded-lg transition-colors"
                  >
                    {activePost.category}
                  </a>
                  {(() => {
                    const updatedDateText = formatBlogUpdatedDateVi(
                      activePost.publishDate,
                      activePost.updatedAt
                    );
                    const displayDate = updatedDateText || activePost.publishDate;
                    return (
                      <span
                        className="inline-flex items-center gap-1 text-xs font-medium text-stone-600"
                        title={
                          activePost.publishDate &&
                          updatedDateText &&
                          updatedDateText !== activePost.publishDate
                            ? `Đăng ngày ${activePost.publishDate} • Cập nhật ${updatedDateText}`
                            : undefined
                        }
                      >
                        <Calendar className="w-3.5 h-3.5 text-stone-400" />
                        <span>Cập nhật: {displayDate}</span>
                      </span>
                    );
                  })()}
                  <span className="text-stone-300">•</span>
                  <span className="inline-flex items-center gap-1 text-xs text-stone-500">
                    <Clock className="w-3.5 h-3.5" />
                    {activePost.readTime}
                  </span>
                </div>

                <h1 className="text-2xl sm:text-4xl md:text-2xl lg:text-3xl xl:text-[36px] font-black text-stone-900 leading-tight mb-4 tracking-tight">
                  {activePost.title}
                </h1>

                <p className="text-sm sm:text-base lg:text-[17px] text-stone-600 leading-relaxed font-medium mb-6 max-w-5xl">
                  {activePost.excerpt}
                </p>
              </div>

              {/* Author & Real Star Rating Info */}
              {(() => {
                const ratingData = getPostRatingData(
                  activePost.slug,
                  activePost.ratingValue,
                  activePost.reviewCount,
                  livePostRating
                );
                const filledStars = Math.round(Number(ratingData.ratingValue) || 0);
                const displayAuthor = resolveDisplayBlogAuthor(
                  activePost.author,
                  activePost.category
                );
                return (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-stone-100">
                    <div className="flex items-center gap-3.5">
                      <img
                        src={displayAuthor.avatar}
                        alt={displayAuthor.name}
                        width={44}
                        height={44}
                        decoding="async"
                        className="w-11 h-11 rounded-full object-cover ring-2 ring-orange-500/20 shadow-2xs"
                      />
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                          Tác giả &amp; Biên tập
                        </div>
                        <div className="font-extrabold text-stone-900 text-sm">
                          {displayAuthor.name}
                        </div>
                        <div className="text-xs text-stone-500">
                          {displayAuthor.role}
                        </div>
                      </div>
                    </div>

                    {ratingData.hasRatings && (
                      <div className="flex items-center gap-2 bg-amber-50/90 border border-amber-200/90 px-3.5 py-2 rounded-2xl shadow-2xs">
                        <div className="flex items-center text-amber-500 gap-0.5">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              className={`w-4 h-4 ${
                                star <= filledStars
                                  ? 'fill-amber-400 text-amber-500'
                                  : 'text-stone-300'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-xs font-black text-amber-950">
                          {ratingData.ratingValue} / 5.0
                        </span>
                        <span className="text-[11px] text-amber-800/80 font-semibold">
                          ({ratingData.reviewCount} lượt đánh giá)
                        </span>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Right / Below: Cover Image Banner */}
            <div className="md:col-span-5 md:p-5 lg:p-6 md:pl-0">
              <div className="w-full rounded-2xl sm:rounded-3xl md:rounded-2xl overflow-hidden shadow-md border border-stone-200 md:border-stone-200/90 max-h-[520px] md:max-h-none aspect-16/9 sm:aspect-21/9 md:aspect-4/3 bg-stone-100">
                <img
                  src={activePost.coverImage}
                  alt={activePost.title}
                  className="w-full h-full object-cover object-center"
                />
              </div>
            </div>
          </div>

          {/* Main Article Content */}
          <div className="bg-white rounded-2xl sm:rounded-3xl px-3 py-4 sm:p-10 lg:p-12 border border-stone-200/80 shadow-xs mb-6 sm:mb-8 prose prose-stone max-w-none overflow-hidden min-w-0">
            {(() => {
              interface CafeMapConfig {
                ariaLabel: string;
                heading: string;
                subheading: string;
                embedSrc: string;
                iframeTitle: string;
                footerLabel: string;
                searchHref: string;
                inlineBeforeRegex?: RegExp;
              }

              const CAFE_MAP_CONFIGS: Record<string, CafeMapConfig> = {
                'review-quan-ca-phe-tan-phu-dep': {
                  ariaLabel: 'Bản đồ các quán cà phê Tân Phú',
                  heading: 'Bản đồ các quán cà phê Tân Phú',
                  subheading: 'Khám phá những địa điểm cà phê đẹp, chill tại Tân Phú, TP.HCM',
                  embedSrc:
                    'https://www.google.com/maps?q=qu%C3%A1n+c%C3%A0+ph%C3%AA+T%C3%A2n+Ph%C3%BA,+TP.+H%E1%BB%93+Ch%C3%AD+Minh&output=embed',
                  iframeTitle: 'Bản đồ các quán cà phê Tân Phú, TP.HCM',
                  footerLabel: 'Bản đồ các địa điểm cà phê tại Tân Phú',
                  searchHref:
                    'https://www.google.com/maps/search/?api=1&query=qu%C3%A1n+c%C3%A0+ph%C3%AA+T%C3%A2n+Ph%C3%BA+TP.HCM',
                },
                'review-cafe-quan-1-dep-chill': {
                  ariaLabel: 'Bản đồ các quán cà phê Quận 1',
                  heading: 'Bản đồ các quán cà phê Quận 1',
                  subheading: (() => {
                    const countMatch = String(activePost.title || '').match(
                      /(\d+)\s*(?:quán|địa\s*điểm|cà\s*phê|cafe)/i
                    );
                    const countLabel = countMatch ? countMatch[1] : '30';
                    return `Khám phá ${countLabel} địa điểm cà phê đẹp, chill tại Quận 1, TP.HCM`;
                  })(),
                  embedSrc:
                    'https://www.google.com/maps?q=qu%C3%A1n+c%C3%A0+ph%C3%AA+Qu%E1%BA%ADn+1,+TP.+H%E1%BB%93+Ch%C3%AD+Minh&output=embed',
                  iframeTitle: 'Bản đồ các quán cà phê Quận 1, TP.HCM',
                  footerLabel: 'Bản đồ các địa điểm cà phê tại Quận 1',
                  searchHref:
                    'https://www.google.com/maps/search/?api=1&query=qu%C3%A1n+c%C3%A0+ph%C3%AA+Qu%E1%BA%ADn+1,+TP.HCM',
                },
                'hot-nhung-quan-cafe-quan-2-dep-view-chill-dang-ghe': {
                  ariaLabel: 'Bản đồ các quán cà phê Quận 2',
                  heading: 'Bản đồ các quán cà phê Quận 2',
                  subheading:
                    'Khám phá các quán cafe đẹp, view chill tại Thảo Điền, An Phú, Quận 2, TP.HCM',
                  embedSrc:
                    'https://www.google.com/maps?q=qu%C3%A1n+c%C3%A0+ph%C3%AA+Qu%E1%BA%ADn+2,+Th%E1%BA%A3o+%C4%90i%E1%BB%81n,+TP.+H%E1%BB%93+Ch%C3%AD+Minh&output=embed',
                  iframeTitle: 'Bản đồ các quán cà phê Quận 2, TP.HCM',
                  footerLabel: 'Bản đồ các địa điểm cà phê tại Quận 2',
                  searchHref:
                    'https://www.google.com/maps/search/?api=1&query=qu%C3%A1n+c%C3%A0+ph%C3%AA+Qu%E1%BA%ADn+2,+TP.HCM',
                },
                'top-quan-cafe-quan-3-dep-chill-va-dang-trai-nghiem': {
                  ariaLabel: 'Bản đồ các quán cà phê Quận 3',
                  heading: 'Bản đồ các quán cà phê Quận 3',
                  subheading:
                    'Khám phá các quán cafe sân vườn, biệt thự cổ và hẻm yên tĩnh tại Quận 3, TP.HCM',
                  embedSrc:
                    'https://www.google.com/maps?q=qu%C3%A1n+c%C3%A0+ph%C3%AA+Qu%E1%BA%ADn+3,+TP.+H%E1%BB%93+Ch%C3%AD+Minh&output=embed',
                  iframeTitle: 'Bản đồ các quán cà phê Quận 3, TP.HCM',
                  footerLabel: 'Bản đồ các địa điểm cà phê tại Quận 3',
                  searchHref:
                    'https://www.google.com/maps/search/?api=1&query=qu%C3%A1n+c%C3%A0+ph%C3%AA+Qu%E1%BA%ADn+3,+TP.HCM',
                },
                'tong-hop-quan-cafe-quan-4-dang-duoc-nhieu-nguoi-yeu-thich': {
                  ariaLabel: 'Bản đồ các quán cà phê Quận 4',
                  heading: 'Bản đồ các quán cà phê Quận 4',
                  subheading:
                    'Khám phá các quán cafe rooftop, view Bến Vân Đồn và không gian chill tại Quận 4, TP.HCM',
                  embedSrc:
                    'https://www.google.com/maps?q=qu%C3%A1n+c%C3%A0+ph%C3%AA+Qu%E1%BA%ADn+4,+TP.+H%E1%BB%93+Ch%C3%AD+Minh&output=embed',
                  iframeTitle: 'Bản đồ các quán cà phê Quận 4, TP.HCM',
                  footerLabel: 'Bản đồ các địa điểm cà phê tại Quận 4',
                  searchHref:
                    'https://www.google.com/maps/search/?api=1&query=qu%C3%A1n+c%C3%A0+ph%C3%AA+Qu%E1%BA%ADn+4,+TP.HCM',
                },
                '15-quan-cafe-quan-5-cuc-chill-hop-gu-nhat-cho-moi-tam-trang': {
                  ariaLabel: 'Bản đồ các quán cà phê Quận 5',
                  heading: 'Bản đồ các quán cà phê Quận 5',
                  subheading:
                    'Khám phá 15 quán cafe chill, sân vườn, học bài và hẻm yên tĩnh tại Quận 5, TP.HCM',
                  embedSrc:
                    'https://www.google.com/maps?q=qu%C3%A1n+c%C3%A0+ph%C3%AA+Qu%E1%BA%ADn+5,+TP.+H%E1%BB%93+Ch%C3%AD+Minh&output=embed',
                  iframeTitle: 'Bản đồ các quán cà phê Quận 5, TP.HCM',
                  footerLabel: 'Bản đồ các địa điểm cà phê tại Quận 5',
                  searchHref:
                    'https://www.google.com/maps/search/?api=1&query=qu%C3%A1n+c%C3%A0+ph%C3%AA+Qu%E1%BA%ADn+5,+TP.HCM',
                },
                'hot-22-quan-cafe-quan-7-dep-dang-trai-nghiem': {
                  ariaLabel: 'Bản đồ các quán cà phê Quận 7',
                  heading: 'Bản đồ các quán cà phê Quận 7',
                  subheading:
                    'Khám phá 22 quán cafe đẹp, chill tại Phú Mỹ Hưng, khu Him Lam và Quận 7, TP.HCM',
                  embedSrc:
                    'https://www.google.com/maps?q=qu%C3%A1n+c%C3%A0+ph%C3%AA+Qu%E1%BA%ADn+7,+TP.+H%E1%BB%93+Ch%C3%AD+Minh&output=embed',
                  iframeTitle: 'Bản đồ các quán cà phê Quận 7, TP.HCM',
                  footerLabel: 'Bản đồ các địa điểm cà phê tại Quận 7',
                  searchHref:
                    'https://www.google.com/maps/search/?api=1&query=qu%C3%A1n+c%C3%A0+ph%C3%AA+Qu%E1%BA%ADn+7,+TP.HCM',
                },
                'hot-22-cafe-quan-10-dep-chill-san-vuon-va-yen-tinh-dang-thu': {
                  ariaLabel: 'Bản đồ các quán cà phê Quận 10',
                  heading: 'Bản đồ các quán cà phê Quận 10',
                  subheading:
                    'Khám phá 22 quán cafe đẹp, sân vườn và yên tĩnh tại Sư Vạn Hạnh, Tô Hiến Thành và Quận 10, TP.HCM',
                  embedSrc:
                    'https://www.google.com/maps?q=qu%C3%A1n+c%C3%A0+ph%C3%AA+Qu%E1%BA%ADn+10,+TP.+H%E1%BB%93+Ch%C3%AD+Minh&output=embed',
                  iframeTitle: 'Bản đồ các quán cà phê Quận 10, TP.HCM',
                  footerLabel: 'Bản đồ các địa điểm cà phê tại Quận 10',
                  searchHref:
                    'https://www.google.com/maps/search/?api=1&query=qu%C3%A1n+c%C3%A0+ph%C3%AA+Qu%E1%BA%ADn+10,+TP.HCM',
                },
                'review-cafe-quan-9-15-quan-dep-san-vuon-ho-ca-koi': {
                  ariaLabel: 'Bản đồ các quán cà phê Quận 9',
                  heading: 'Bản đồ các quán cà phê Quận 9',
                  subheading:
                    'Khám phá 15 quán cafe đẹp, sân vườn, hồ cá koi và góc chill yên tĩnh tại Quận 9 (TP. Thủ Đức), TP.HCM',
                  embedSrc:
                    'https://www.google.com/maps?q=qu%C3%A1n+c%C3%A0+ph%C3%AA+Qu%E1%BA%ADn+9,+TP.+H%E1%BB%93+Ch%C3%AD+Minh&output=embed',
                  iframeTitle: 'Bản đồ các quán cà phê Quận 9, TP.HCM',
                  footerLabel: 'Bản đồ các địa điểm cà phê tại Quận 9',
                  searchHref:
                    'https://www.google.com/maps/search/?api=1&query=qu%C3%A1n+c%C3%A0+ph%C3%AA+Qu%E1%BA%ADn+9,+TP.HCM',
                },
                'goi-y-nhung-quan-cafe-gan-day-dep-dang-ghe-tai-hcm': {
                  ariaLabel: 'Bản đồ các quán cafe gần đây tại TP.HCM',
                  heading: 'Bản đồ các quán cafe gần đây tại TP.HCM',
                  subheading:
                    'Khám phá nhanh các quán cà phê đẹp, chill, yên tĩnh làm việc khắp TP.HCM',
                  embedSrc:
                    'https://www.google.com/maps?q=qu%C3%A1n+c%C3%A0+ph%C3%AA+TP.+H%E1%BB%93+Ch%C3%AD+Minh&output=embed',
                  iframeTitle: 'Bản đồ các quán cafe gần đây tại TP.HCM',
                  footerLabel: 'Bản đồ các quán cà phê nổi bật tại TP.HCM',
                  searchHref:
                    'https://www.google.com/maps/search/?api=1&query=qu%C3%A1n+c%C3%A0+ph%C3%AA+g%E1%BA%A7n+%C4%91%C3%A2y+TP.HCM',
                  inlineBeforeRegex: /<h2[^>]*>(?:(?!<\/h2>)[\s\S])*?3\.\s*Gợi ý quán cafe/i,
                },
              };

              const mapConfig =
                CAFE_MAP_CONFIGS[activePost.slug] || CAFE_MAP_CONFIGS[activePost.id] || null;

              const renderCafeMapSection = (cfg: CafeMapConfig) => (
                <section
                  aria-label={cfg.ariaLabel}
                  className="not-prose my-6 rounded-2xl border border-stone-200/90 bg-gradient-to-b from-orange-50/40 via-white to-stone-50/70 p-3 sm:p-5 shadow-xs"
                >
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-orange-100/90 border border-orange-200/70 text-orange-600 flex items-center justify-center shrink-0">
                      <MapPin className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base sm:text-lg font-extrabold text-stone-900 leading-snug m-0">
                        {cfg.heading}
                      </h3>
                      <p className="text-xs sm:text-sm text-stone-500 mt-0.5 mb-0 leading-relaxed">
                        {cfg.subheading}
                      </p>
                    </div>
                  </div>

                  <div className="w-full overflow-hidden rounded-xl border border-stone-200/80 bg-stone-100 shadow-2xs">
                    <iframe
                      src={cfg.embedSrc}
                      title={cfg.iframeTitle}
                      className="block w-full h-[340px] sm:h-[420px] md:h-[460px] border-0"
                      allowFullScreen
                      loading="lazy"
                      referrerPolicy="no-referrer-when-downgrade"
                    />
                  </div>

                  <div className="mt-3.5 pt-3 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-stone-600">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                      <span>{cfg.footerLabel}</span>
                    </div>
                    <a
                      href={cfg.searchHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-700 font-semibold transition-colors no-underline"
                    >
                      <span>Xem bản đồ lớn</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </section>
              );

              const handleArticleLinkClick = (e: React.MouseEvent<HTMLDivElement>) => {
                const target = e.target as HTMLElement;
                const link = target.closest('a');
                if (link && link.href) {
                  try {
                    const url = new URL(link.href, window.location.origin);
                    if (url.origin === window.location.origin) {
                      e.preventDefault();
                      const path = url.pathname + url.search + url.hash;
                      window.history.pushState({}, '', path);
                      window.dispatchEvent(new Event('popstate'));
                      window.dispatchEvent(new Event('locationchange'));
                    }
                  } catch {}
                }
              };

              const isHtmlMode = Boolean(
                activePost.htmlContent ||
                  (activePost.content &&
                    /<[a-z][\s\S]*>/i.test(activePost.content) &&
                    !activePost.content.trim().startsWith('#'))
              );

              if (!isHtmlMode) {
                return (
                  <>
                    <div className="blog-rich-content leading-relaxed text-stone-700 font-normal space-y-4">
                      {renderFormattedContent(activePost.content)}
                    </div>
                    {mapConfig && renderCafeMapSection(mapConfig)}
                  </>
                );
              }

              let raw = activePost.htmlContent || activePost.content || '';
              raw = raw
                .replace(
                  /<h([1-6])\b[^>]*>(?:\s|&nbsp;|&#160;|<p\b[^>]*>(?:\s|&nbsp;|&#160;|<br\s*\/?>)*<\/p>|<div\b[^>]*>(?:\s|&nbsp;|&#160;|<br\s*\/?>)*<\/div>|<span\b[^>]*>(?:\s|&nbsp;|&#160;|<br\s*\/?>)*<\/span>|<br\s*\/?>)*<\/h\1>/gi,
                  ''
                )
                .replace(/<h1(\b[^>]*)>/gi, '<h2$1>')
                .replace(/<\/h1>/gi, '</h2>');
              raw = raw.replace(
                /^>\s+(.*)$/gm,
                '<blockquote class="border-l-4 border-orange-500 bg-orange-50/80 px-4 py-3 my-4 italic text-stone-700 rounded-r-xl shadow-2xs">$1</blockquote>'
              );
              raw = raw.replace(
                /<blockquote(?:\s+style="[^"]*")?(?:\s+class="[^"]*")?[^>]*>/gi,
                '<blockquote class="border-l-4 border-orange-500 bg-orange-50/80 px-4 py-3 my-4 italic text-stone-700 rounded-r-xl shadow-2xs">'
              );
              raw = raw
                .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
                .replace(
                  /\[([^\]]+)\]\(([^)]+)\)/g,
                  '<a href="$2" class="text-orange-600 underline font-semibold hover:text-orange-700">$1</a>'
                )
                .replace(
                  /^##\s+(.*)$/gm,
                  '<h2 class="text-2xl sm:text-3xl font-black text-stone-900 mt-10 mb-4 pb-2 border-b border-stone-200">$1</h2>'
                )
                .replace(
                  /^###\s+(.*)$/gm,
                  '<h3 class="text-xl sm:text-2xl font-bold text-stone-900 mt-8 mb-3 text-stone-800">$1</h3>'
                );

              raw = raw.replace(
                /<table\b[^>]*>[\s\S]*?<\/table>/gi,
                (tableTag, offset, fullStr) => {
                  const before = fullStr.slice(Math.max(0, offset - 60), offset);
                  const cleanedTable = tableTag
                    .replace(/<colgroup\b[^>]*>[\s\S]*?<\/colgroup>/gi, '')
                    .replace(/<(table|tr|th|td)\b([^>]*?)>/gi, (_m: string, tag: string, attrs: string) => {
                      const cleanedAttrs = attrs
                        .replace(/\swidth\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
                        .replace(/\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi, (_sm: string, s1: string, s2: string) => {
                          const styleVal = (s1 ?? s2 ?? '')
                            .replace(/(?:^|;)\s*(?:min-|max-)?width\s*:[^;]+;?/gi, '')
                            .replace(/(?:^|;)\s*(?:word-break|overflow-wrap)\s*:[^;]+;?/gi, '')
                            .trim();
                          return styleVal ? ` style="${styleVal}"` : '';
                        });
                      return `<${tag}${cleanedAttrs}>`;
                    });
                  if (/class="[^"]*blog-table-wrap[^"]*"[^>]*>\s*$/i.test(before)) {
                    return cleanedTable;
                  }
                  return `<div class="blog-table-wrap not-prose">${cleanedTable}</div>`;
                }
              );

              const inlineMatch = mapConfig?.inlineBeforeRegex
                ? raw.match(mapConfig.inlineBeforeRegex)
                : null;

              if (mapConfig && inlineMatch && typeof inlineMatch.index === 'number') {
                const part1 = raw.slice(0, inlineMatch.index);
                const part2 = raw.slice(inlineMatch.index);
                return (
                  <>
                    <div
                      className="blog-rich-content leading-relaxed text-stone-700 font-normal space-y-4"
                      dangerouslySetInnerHTML={{ __html: part1 }}
                      onClick={handleArticleLinkClick}
                    />
                    {renderCafeMapSection(mapConfig)}
                    <div
                      className="blog-rich-content leading-relaxed text-stone-700 font-normal space-y-4"
                      dangerouslySetInnerHTML={{ __html: part2 }}
                      onClick={handleArticleLinkClick}
                    />
                  </>
                );
              }

              return (
                <>
                  <div
                    className="blog-rich-content leading-relaxed text-stone-700 font-normal space-y-4"
                    dangerouslySetInnerHTML={{ __html: raw }}
                    onClick={handleArticleLinkClick}
                  />
                  {mapConfig && renderCafeMapSection(mapConfig)}
                </>
              );
            })()}

            {/* Tags footer */}
            <div className="mt-10 pt-6 border-t border-stone-100">
              <div className="flex items-center gap-2 text-xs font-bold text-stone-500 uppercase tracking-wider mb-3">
                <Tag className="w-3.5 h-3.5" />
                Thẻ chủ đề:
              </div>
              <div className="flex flex-wrap gap-2">
                {(activePost.tags || []).map((tag, tIdx) => (
                  <span
                    key={tIdx}
                    className="px-3 py-1 bg-stone-100 text-stone-700 text-xs font-semibold rounded-lg hover:bg-orange-50 hover:text-orange-700 transition-colors"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            </div>
          </div>

            {/* Real Reader Star Rating Section (No Fake Comments) */}
            {(() => {
              const ratingData = getPostRatingData(
                activePost.slug,
                activePost.ratingValue,
                activePost.reviewCount,
                livePostRating
              );
              const filledStars = Math.round(Number(ratingData.ratingValue) || 0);
              return (
                <div className="mt-5 sm:mt-6 mb-4 sm:mb-6 bg-gradient-to-br from-amber-50/90 via-orange-50/30 to-white rounded-2xl sm:rounded-3xl p-4 sm:p-7 border border-amber-200/90 shadow-sm">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-amber-200/60">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-black uppercase text-amber-800 tracking-wider mb-1">
                        <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
                        Đánh Giá Từ Độc Giả
                      </div>
                      <h3 className="text-xl sm:text-2xl font-black text-stone-900">
                        Bài Viết Này Có Hữu Ích Với Bạn Không?
                      </h3>
                    </div>

                    {ratingData.hasRatings ? (
                      <div className="flex items-center gap-3.5 bg-white px-5 py-3 rounded-2xl border border-amber-200 shadow-2xs self-start md:self-auto">
                        <div className="text-3xl sm:text-4xl font-black text-amber-600 leading-none">
                          {ratingData.ratingValue}
                        </div>
                        <div>
                          <div className="flex items-center text-amber-400 gap-0.5">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <Star
                                key={star}
                                className={`w-4 h-4 sm:w-5 sm:h-5 ${
                                  star <= filledStars
                                    ? 'fill-amber-400 text-amber-500'
                                    : 'text-stone-300'
                                }`}
                              />
                            ))}
                          </div>
                          <div className="text-xs font-bold text-amber-950 mt-1">
                            Xếp hạng {ratingData.ratingValue}/5.0 • {ratingData.reviewCount} lượt đánh giá
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3 bg-white px-4 py-2.5 rounded-2xl border border-stone-200/90 shadow-2xs self-start md:self-auto">
                        <div className="flex items-center text-stone-300 gap-0.5">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star key={star} className="w-4 h-4" />
                          ))}
                        </div>
                        <span className="text-xs font-bold text-stone-600">
                          Chưa có đánh giá
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Interactive Star Voting Widget */}
                  <div className="pt-5">
                    {hasSubmittedReview ? (
                      <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 p-4 rounded-2xl flex items-center gap-3 text-xs sm:text-sm font-bold">
                        <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                          ✓
                        </div>
                        <div>
                          {ratingFeedback ||
                            `Cảm ơn bạn đã chấm ${userRatingScore} sao! Đánh giá của bạn đã được ghi nhận vào điểm xếp hạng thực tế của bài viết.`}
                        </div>
                      </div>
                    ) : (
                      <form onSubmit={handleUserSubmitReview} className="space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <span className="text-xs sm:text-sm font-extrabold text-stone-800">
                            {ratingData.hasRatings
                              ? 'Chạm vào sao để chấm điểm bài viết này:'
                              : 'Hãy là người đầu tiên chấm sao cho bài viết này:'}
                          </span>
                          <div className="flex items-center gap-1 bg-white px-3.5 py-1.5 rounded-xl border border-amber-200 shadow-2xs self-start sm:self-auto">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                disabled={isSubmittingRating}
                                onClick={() => setUserRatingScore(star)}
                                onMouseEnter={() => setHoverRatingScore(star)}
                                onMouseLeave={() => setHoverRatingScore(0)}
                                aria-label={`Chấm ${star} sao`}
                                className="p-1 hover:scale-125 transition-transform cursor-pointer disabled:opacity-60"
                              >
                                <Star
                                  className={`w-6 h-6 transition-colors ${
                                    star <= (hoverRatingScore || userRatingScore)
                                      ? 'fill-amber-400 text-amber-500'
                                      : 'text-stone-300'
                                  }`}
                                />
                              </button>
                            ))}
                            <span className="ml-2 text-xs font-black text-amber-700 min-w-[45px]">
                              {hoverRatingScore || userRatingScore} / 5.0
                            </span>
                          </div>
                        </div>

                        {ratingFeedback && (
                          <div className="text-xs font-semibold text-red-600">
                            {ratingFeedback}
                          </div>
                        )}

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                          <span className="text-[11px] text-stone-500">
                            Điểm đánh giá được tổng hợp hoàn toàn từ lượt bình chọn thực tế của độc giả.
                          </span>
                          <button
                            type="submit"
                            disabled={isSubmittingRating}
                            className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 active:scale-95 disabled:opacity-60 text-white text-xs sm:text-sm font-bold rounded-xl shadow-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
                          >
                            <Star className="w-4 h-4 fill-white text-white" />
                            <span>{isSubmittingRating ? 'Đang lưu...' : 'Gửi Đánh Giá'}</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                </div>
              );
            })()}

          {/* Related Dishes / Recipes section */}
          {relatedDishes.length > 0 && (
            <div className="bg-gradient-to-br from-orange-50/80 via-white to-amber-50/50 rounded-2xl sm:rounded-3xl p-3.5 sm:p-8 border border-orange-200/60 shadow-xs mb-4 sm:mb-6">
              <div className="flex items-center gap-2.5 mb-2">
                <div className="w-8 h-8 rounded-xl bg-orange-600 text-white flex items-center justify-center shadow-xs">
                  <ChefHat className="w-4 h-4" />
                </div>
                <h3 className="text-lg sm:text-xl font-black text-stone-900">
                  {isDrinkPost
                    ? 'Đồ Uống & Công Thức Pha Chế Gợi Ý'
                    : 'Món Ngon & Công Thức Đề Xuất Trong Bài Viết'}
                </h3>
              </div>
              <p className="text-xs sm:text-sm text-stone-600 mb-5">
                {isDrinkPost
                  ? 'Bấm vào đồ uống để xem ngay công thức pha chế chuẩn vị quán và thông tin dinh dưỡng chi tiết:'
                  : 'Bấm vào món để xem ngay công thức nấu chuẩn vị và thông tin dinh dưỡng chi tiết:'}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {relatedDishes.map((dish) => (
                  <div
                    key={dish.id}
                    onClick={() => onSelectDish && onSelectDish(dish)}
                    className="group bg-white rounded-2xl p-3 border border-orange-100 shadow-2xs hover:shadow-md hover:border-orange-300 transition-all cursor-pointer flex flex-col justify-between"
                  >
                    <div>
                      <div className="relative rounded-xl overflow-hidden aspect-4/3 mb-2.5 bg-stone-100">
                        <img
                          src={dish.image}
                          alt={dish.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <span className="absolute top-2 left-2 px-2 py-0.5 bg-black/60 backdrop-blur-xs text-white text-[10px] font-bold rounded-md">
                          {dish.calories}
                        </span>
                      </div>
                      <h4 className="font-extrabold text-orange-600 text-sm line-clamp-1 mb-1 group-hover:text-orange-700 transition-colors">
                        {dish.vietnameseName || dish.name}
                      </h4>
                      <p className="text-xs text-stone-500 line-clamp-2 leading-relaxed">
                        {dish.description}
                      </p>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-stone-100 flex items-center justify-between text-xs">
                      <span className="font-bold text-orange-600">{dish.priceRange}</span>
                      <span className="inline-flex items-center gap-0.5 font-bold text-orange-600 group-hover:text-orange-700">
                        Xem công thức <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Related Articles (topically scored & crawlable <a> links aligned with SSR) */}
          <aside aria-label="Bài viết cùng chủ đề" className="bg-white rounded-2xl sm:rounded-3xl p-3.5 sm:p-8 border border-stone-200/80 shadow-xs mb-0">
            <h3 className="text-lg sm:text-xl font-black text-stone-900 mb-5 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-orange-600" />
              Bài Viết Cùng Chủ Đề
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {(() => {
                const curTokens = new Set(
                  `${activePost.slug || ''} ${activePost.title || ''} ${(activePost.tags || []).join(' ')}`
                    .toLowerCase()
                    .normalize('NFD')
                    .replace(/[\u0300-\u036f]/g, '')
                    .split(/[^a-z0-9]+/)
                    .filter((w) => w.length >= 3 && !['mon', 'ngon', 'lam', 'cho', 'voi', 'cac', 'cach', 'nha', 'gia', 'dinh'].includes(w))
                );
                return allPosts
                  .filter((p) => p.id !== activePost.id && p.slug !== activePost.slug && !p.noIndex)
                  .map((cand) => {
                    const candText = `${cand.slug} ${cand.title} ${(cand.tags || []).join(' ')}`
                      .toLowerCase()
                      .normalize('NFD')
                      .replace(/[\u0300-\u036f]/g, '');
                    let score = cand.category === activePost.category ? 2 : 0;
                    for (const tok of curTokens) {
                      if (candText.includes(tok)) score += 3;
                    }
                    return { cand, score };
                  })
                  .sort((a, b) => b.score - a.score)
                  .slice(0, 6)
                  .map(({ cand: post }) => (
                    <a
                      key={post.id}
                      href={`/${post.slug}`}
                      onClick={(e) => {
                        if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && (e.button === 0 || e.button === undefined)) {
                          e.preventDefault();
                          handleOpenPost(post);
                        }
                      }}
                      className="flex gap-3.5 p-3 rounded-2xl hover:bg-stone-50 border border-transparent hover:border-stone-200 transition-all cursor-pointer group no-underline"
                    >
                      <img
                        src={post.coverImage}
                        alt={post.title}
                        loading="lazy"
                        decoding="async"
                        className="w-20 h-20 rounded-xl object-cover shrink-0 group-hover:scale-105 transition-transform"
                      />
                      <div className="flex-1 min-w-0">
                        <span className="text-[10px] font-black uppercase text-orange-700 bg-orange-50 px-2 py-0.5 rounded">
                          {post.category}
                        </span>
                        <h4 className="text-xs sm:text-sm font-bold text-stone-900 group-hover:text-orange-600 transition-colors line-clamp-2 mt-1 mb-1">
                          {post.title}
                        </h4>
                        <div className="text-[11px] text-stone-400 flex items-center gap-2">
                          <span>{post.publishDate}</span>
                          <span>•</span>
                          <span>{post.readTime}</span>
                        </div>
                      </div>
                    </a>
                  ));
              })()}
            </div>
          </aside>
        </article>
      ) : typeof window !== 'undefined' &&
        window.location.pathname.replace(/\/$/, '') !== '' &&
        window.location.pathname.replace(/\/$/, '') !== '/blog' &&
        !isBlogCategoryHubPath(window.location.pathname) ? (
        /* 1.5 POST NOT FOUND OR LOADING VIEW */
        isSyncingPost ? (
          <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
            <div className="bg-white rounded-3xl p-8 sm:p-12 text-center border border-stone-200/80 shadow-xs space-y-4">
              <div className="w-12 h-12 mx-auto border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
              <h2 className="text-xl font-black text-stone-900">Đang tải bài viết...</h2>
              <p className="text-sm text-stone-500">Hệ thống đang đồng bộ dữ liệu bài viết mới nhất từ máy chủ.</p>
            </div>
          </div>
        ) : (
          <NotFoundPage
            onNavigate={onNavigate}
            allPosts={allPosts}
            suggestedPosts={allPosts.slice(0, 3)}
            onSelectPost={handleOpenPost}
            onSelectDish={onSelectDish}
            requestedPath={typeof window !== 'undefined' ? window.location.pathname : undefined}
          />
        )
      ) : (
        /* 2. BLOG LIST & DISCOVERY VIEW */
        <div className="max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8 pt-4 sm:pt-6">
          {/* Hero Banner Header */}
          <div
            className={`relative rounded-3xl overflow-hidden bg-gradient-to-r from-orange-600 via-amber-600 to-orange-700 text-white shadow-lg ${
              isUnfilteredView ? 'p-5 sm:p-8 lg:p-9 mb-6 sm:mb-7' : 'p-6 sm:p-10 mb-7'
            }`}
          >
            <div className="relative z-10 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/20 backdrop-blur-md rounded-full text-xs font-bold uppercase tracking-wider mb-3 border border-white/20">
                  <BookOpen className="w-3.5 h-3.5 text-amber-200" />
                  <span>{activeCategoryConfig ? `Chuyên mục: ${activeCategoryConfig.name}` : 'Cẩm Nang Ẩm Thực & Bếp Việt'}</span>
                </div>
                <h1 className="text-2xl sm:text-3xl lg:text-[38px] font-black leading-tight mb-2.5 tracking-tight">
                  {activeCategoryConfig ? activeCategoryConfig.h1 : 'Blog Ẩm Thực Hôm Nay Ăn Gì'}
                </h1>
                <p className="text-sm sm:text-[15px] text-orange-50/95 leading-relaxed font-medium mb-5 max-w-xl">
                  {activeCategoryConfig
                    ? activeCategoryConfig.intro
                    : 'Chọn chuyên mục để khám phá review quán cafe đẹp, gợi ý thực đơn cơm nhà, bí quyết nấu ăn chuẩn vị và mẹo vặt nhà bếp.'}
                </p>

                {/* Action buttons */}
                <div className="flex flex-wrap items-center gap-2.5">
                  {activeCategoryConfig && (
                    <a
                      href="/blog"
                      onClick={(e) => {
                        if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && (e.button === 0 || e.button === undefined)) {
                          e.preventDefault();
                          handleCategoryChange('Tất Cả');
                        }
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-white text-orange-700 hover:bg-amber-50 font-extrabold text-xs sm:text-sm rounded-xl shadow-md transition-all cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4 text-orange-600" />
                      <span>Tất cả chuyên mục</span>
                    </a>
                  )}
                  <button
                    onClick={() => setIsCreateModalOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-white text-orange-700 hover:bg-amber-50 font-extrabold text-xs sm:text-sm rounded-xl shadow-md transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98]"
                  >
                    <PlusCircle className="w-4 h-4 text-orange-600" />
                    <span>Viết bài mới</span>
                  </button>

                  {onNavigate && (
                    <button
                      onClick={() => onNavigate('discover')}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-white/15 hover:bg-white/25 text-white font-bold text-xs sm:text-sm rounded-xl border border-white/25 backdrop-blur-xs transition-all cursor-pointer"
                    >
                      <Utensils className="w-4 h-4" />
                      <span>Xem 211+ công thức món ngon</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Integrated Search Bar on /blog overview */}
              {isUnfilteredView && (
                <div className="w-full lg:w-[340px] shrink-0">
                  <label htmlFor="blog-hero-search" className="block text-[11px] font-bold uppercase tracking-wider text-orange-100 mb-1.5">
                    Tìm nhanh trong {allPosts.length} bài viết
                  </label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="blog-hero-search"
                      type="text"
                      value={searchQuery}
                      onChange={(e) => handleSearchChange(e.target.value)}
                      placeholder="Quán cafe, thịt heo, thực đơn..."
                      className="w-full pl-10 pr-9 py-3 text-sm font-medium text-stone-900 placeholder:text-stone-400 bg-white rounded-2xl shadow-lg focus:outline-hidden focus:ring-2 focus:ring-amber-300"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => handleSearchChange('')}
                        aria-label="Xóa tìm kiếm"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 text-xs font-bold cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Background decorative illustrations */}
            <div className="absolute right-0 bottom-0 top-0 w-1/3 opacity-15 pointer-events-none hidden md:block">
              <svg viewBox="0 0 200 200" className="w-full h-full text-white fill-current">
                <path d="M45,-75C58,-69,69,-58,76,-45C83,-32,86,-16,84,-1C82,14,75,28,67,41C59,54,50,66,38,73C26,80,13,82,-1,84C-15,86,-30,88,-43,82C-56,76,-67,62,-74,47C-81,32,-84,16,-82,1C-80,-14,-73,-28,-64,-40C-55,-52,-44,-62,-32,-68C-20,-74,-10,-76,3,-81C16,-86,32,-81,45,-75Z" transform="translate(100 100)" />
              </svg>
            </div>
          </div>

          {/* Visual Category Strip with Circular Thumbnails & Integrated Search */}
          {!isUnfilteredView && (
            <div className="mb-7">
              <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
                <nav
                  aria-label="Chuyên mục Blog Ẩm Thực"
                  className="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-0.5"
                >
                  {visibleCategories.map((cat, idx) => {
                    const catHref = cat === 'Tất Cả' ? '/blog' : getBlogCategoryPath(cat);
                    const count = categoryCounts[cat] || 0;
                    const isActive = selectedCategory === cat;
                    const isEmptyCategory = cat !== 'Tất Cả' && count === 0;
                    const hubMatch = cat === 'Tất Cả' ? null : categoryHubCards.find((h) => h.cfg.name === cat);
                    const thumbSrc = hubMatch?.coverImage || '';
                    return (
                      <a
                        key={`blog-cat-${cat}-${idx}`}
                        href={catHref}
                        rel={isEmptyCategory ? 'nofollow' : undefined}
                        onClick={(e) => {
                          if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && (e.button === 0 || e.button === undefined)) {
                            e.preventDefault();
                            handleCategoryChange(cat);
                          }
                        }}
                        className={`group inline-flex items-center gap-2.5 p-1.5 pr-3.5 rounded-2xl border shrink-0 transition-all cursor-pointer ${
                          isActive
                            ? 'bg-orange-50/95 border-orange-400 text-orange-900 shadow-xs ring-1 ring-orange-400/25'
                            : 'bg-white border-stone-200/90 text-stone-700 hover:border-orange-300 hover:bg-orange-50/40 shadow-2xs'
                        }`}
                      >
                        {thumbSrc ? (
                          <img
                            src={thumbSrc}
                            alt={cat}
                            loading="lazy"
                            className={`w-9 h-9 rounded-full object-cover shrink-0 ring-2 transition-transform duration-300 group-hover:scale-105 ${
                              isActive ? 'ring-orange-300' : 'ring-stone-100'
                            }`}
                          />
                        ) : (
                          <span
                            className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ring-2 ${
                              isActive
                                ? 'bg-orange-600 text-white ring-orange-200'
                                : 'bg-gradient-to-br from-orange-100 to-amber-100 text-orange-600 ring-stone-100'
                            }`}
                          >
                            <BookOpen className="w-4 h-4" />
                          </span>
                        )}
                        <div className="leading-tight whitespace-nowrap">
                          <span
                            className={`block text-xs sm:text-[13px] ${
                              isActive ? 'font-extrabold text-orange-800' : 'font-bold text-stone-800 group-hover:text-orange-700'
                            }`}
                          >
                            {cat}
                          </span>
                          <span
                            className={`block text-[11px] font-medium mt-0.5 tabular-nums ${
                              isActive ? 'text-orange-600/90' : 'text-stone-400'
                            }`}
                          >
                            {count} bài viết
                          </span>
                        </div>
                      </a>
                    );
                  })}
                </nav>

                <div className="w-full xl:w-64 shrink-0">
                  <div className="relative">
                    <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => handleSearchChange(e.target.value)}
                      placeholder="Tìm bài viết, quán cafe..."
                      className="w-full pl-9 pr-8 py-2.5 text-xs sm:text-sm bg-white border border-stone-200/90 rounded-2xl text-stone-800 placeholder:text-stone-400 shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => handleSearchChange('')}
                        aria-label="Xóa tìm kiếm"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 text-xs font-bold cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Editorial Bento Category Grid (Kiểu 1: Tạp chí ẩm thực hiện đại) */}
          {isUnfilteredView && (() => {
            const populatedHubs = categoryHubCards
              .filter((c) => c.count > 0)
              .sort((a, b) => b.count - a.count);
            const upcomingHubs = categoryHubCards.filter((c) => c.count === 0);
            const featuredHubs = populatedHubs.slice(0, 2);
            const secondaryHubs = populatedHubs.slice(2);

            return (
              <section aria-label="Chuyên mục Blog Ẩm Thực" className="mb-10">
                {populatedHubs.length > 0 && (
                  <>
                    <div className="flex items-end justify-between gap-3 mb-4 sm:mb-5">
                      <div>
                        <h2 className="text-xl sm:text-2xl font-black text-stone-900 tracking-tight">
                          Chuyên Mục Nổi Bật
                        </h2>
                        <p className="text-xs sm:text-sm text-stone-500 mt-0.5">
                          Khám phá bài viết theo từng chủ đề được yêu thích nhất
                        </p>
                      </div>
                      <span className="hidden sm:inline-flex items-center text-xs font-semibold text-stone-500">
                        {populatedHubs.length} chuyên mục • {allPosts.length} bài viết
                      </span>
                    </div>

                    {/* Top Bento Asymmetric Pair (2 largest categories) */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
                      {featuredHubs.map(({ cfg, count, coverImage, latestDate }, idx) => {
                        const colSpan =
                          featuredHubs.length === 1
                            ? 'lg:col-span-12'
                            : idx === 0
                            ? 'lg:col-span-7'
                            : 'lg:col-span-5';
                        return (
                          <a
                            key={`bento-top-${cfg.slug}`}
                            href={cfg.path}
                            onClick={(e) => {
                              if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && (e.button === 0 || e.button === undefined)) {
                                e.preventDefault();
                                handleCategoryChange(cfg.name);
                              }
                            }}
                            className={`group relative rounded-3xl overflow-hidden bg-stone-900 shadow-sm hover:shadow-xl transition-all duration-500 cursor-pointer flex flex-col justify-end min-h-[280px] sm:min-h-[340px] lg:min-h-[390px] ${colSpan}`}
                          >
                            <img
                              src={coverImage}
                              alt={cfg.name}
                              loading={idx === 0 ? 'eager' : 'lazy'}
                              decoding="async"
                              className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-stone-950/90 via-stone-950/40 to-stone-950/10" />

                            <div className="relative z-10 p-5 sm:p-7 lg:p-8 flex flex-col gap-2.5">
                              <div className="flex flex-wrap items-center gap-2 text-[11px] sm:text-xs font-bold">
                                <span className="px-2.5 py-1 bg-orange-600 text-white rounded-lg uppercase tracking-wider">
                                  {cfg.name}
                                </span>
                                <span className="px-2.5 py-1 bg-white/15 backdrop-blur-md text-white rounded-lg border border-white/20">
                                  {count} bài viết
                                </span>
                                {latestDate && (
                                  <span className="text-stone-200/90 font-medium hidden sm:inline">
                                    Cập nhật {latestDate}
                                  </span>
                                )}
                              </div>

                              <h3
                                className={`font-black text-white leading-snug tracking-tight group-hover:text-amber-200 transition-colors ${
                                  idx === 0 ? 'text-xl sm:text-2xl lg:text-[28px]' : 'text-lg sm:text-xl lg:text-2xl'
                                }`}
                              >
                                {cfg.h1}
                              </h3>

                              <p className="text-xs sm:text-sm text-stone-200/95 leading-relaxed line-clamp-2 max-w-xl">
                                {cfg.intro}
                              </p>

                              <div className="pt-1">
                                <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-amber-300 group-hover:translate-x-1 transition-transform">
                                  Khám phá {cfg.name} <ChevronRight className="w-4 h-4" />
                                </span>
                              </div>
                            </div>
                          </a>
                        );
                      })}
                    </div>

                    {/* Secondary Populated Categories Row */}
                    {secondaryHubs.length > 0 && (
                      <div
                        className={`grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 mt-4 sm:mt-5 ${
                          secondaryHubs.length >= 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'
                        }`}
                      >
                        {secondaryHubs.map(({ cfg, count, coverImage, latestDate }) => (
                          <a
                            key={`bento-sub-${cfg.slug}`}
                            href={cfg.path}
                            onClick={(e) => {
                              if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && (e.button === 0 || e.button === undefined)) {
                                e.preventDefault();
                                handleCategoryChange(cfg.name);
                              }
                            }}
                            className="group relative rounded-3xl overflow-hidden bg-stone-900 shadow-sm hover:shadow-lg transition-all duration-500 cursor-pointer flex flex-col justify-end min-h-[240px] sm:min-h-[270px]"
                          >
                            <img
                              src={coverImage}
                              alt={cfg.name}
                              loading="lazy"
                              decoding="async"
                              className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-stone-950/90 via-stone-950/40 to-stone-950/10" />

                            <div className="relative z-10 p-5 sm:p-6 flex flex-col gap-2">
                              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                                <span className="px-2.5 py-0.5 bg-white/95 text-stone-900 rounded-md uppercase tracking-wide">
                                  {cfg.name}
                                </span>
                                <span className="text-amber-200 font-semibold">
                                  {count} bài viết{latestDate ? ` • ${latestDate}` : ''}
                                </span>
                              </div>

                              <h3 className="text-lg sm:text-xl font-black text-white leading-snug group-hover:text-amber-200 transition-colors line-clamp-2">
                                {cfg.h1}
                              </h3>

                              <p className="text-xs sm:text-[13px] text-stone-200/90 leading-relaxed line-clamp-2">
                                {cfg.intro}
                              </p>

                              <div className="pt-0.5">
                                <span className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-300 group-hover:translate-x-1 transition-transform">
                                  Xem {count} bài viết <ChevronRight className="w-3.5 h-3.5" />
                                </span>
                              </div>
                            </div>
                          </a>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {/* Compact Strip for Upcoming (0-post) Categories */}
                {upcomingHubs.length > 0 && (
                  <div className="mt-8 pt-6 border-t border-stone-200/80">
                    <div className="flex items-center justify-between mb-3.5">
                      <div>
                        <h3 className="text-base sm:text-lg font-black text-stone-900">
                          Chủ Đề Sắp Ra Mắt
                        </h3>
                        <p className="text-xs text-stone-500">
                          Các chuyên mục mới đang được biên tập và cập nhật bài viết đầu tiên
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {upcomingHubs.map(({ cfg, coverImage }) => (
                        <a
                          key={`bento-upcoming-${cfg.slug}`}
                          href={cfg.path}
                          rel="nofollow"
                          onClick={(e) => {
                            if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && (e.button === 0 || e.button === undefined)) {
                              e.preventDefault();
                              handleCategoryChange(cfg.name);
                            }
                          }}
                          className="group bg-white rounded-2xl p-3 border border-stone-200/80 hover:border-orange-300 hover:shadow-md transition-all duration-300 cursor-pointer flex items-center gap-3.5"
                        >
                          <img
                            src={coverImage}
                            alt={cfg.name}
                            loading="lazy"
                            decoding="async"
                            className="w-14 h-14 rounded-xl object-cover shrink-0 bg-stone-100 group-hover:scale-105 transition-transform duration-300"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-extrabold text-stone-900 group-hover:text-orange-600 transition-colors truncate">
                              {cfg.name}
                            </div>
                            <div className="text-[11px] font-medium text-stone-500 truncate mt-0.5">
                              Đang cập nhật bài mới
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-stone-400 group-hover:text-orange-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            );
          })()}

          {/* Posts Grid (only shown when viewing a specific category or searching — hidden on /blog overview) */}
          {!isUnfilteredView && (
            <>
              <div id="blog-posts-list" ref={postsListRef} className="flex items-center justify-between mb-6 scroll-mt-24">
                <h2 className="text-xl sm:text-2xl font-black text-stone-900">
                  {searchQuery
                    ? `Kết quả tìm kiếm cho "${searchQuery}" (${filteredPosts.length})`
                    : `Chuyên mục: ${selectedCategory} (${filteredPosts.length})`}
                </h2>
                {totalPages > 1 && gridPosts.length > 0 && (
                  <span className="hidden sm:inline-flex items-center text-xs font-semibold text-stone-500">
                    Trang {safePage} / {totalPages}
                  </span>
                )}
              </div>

          {gridPosts.length === 0 ? (
            <div className="text-center py-16 bg-white rounded-3xl border border-stone-200 p-8 shadow-xs">
              <div className="w-14 h-14 rounded-2xl bg-orange-50 border border-orange-100 flex items-center justify-center mx-auto mb-4 text-orange-500">
                <BookOpen className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-black text-stone-900 mb-2">
                {selectedCategory !== 'Tất Cả'
                  ? `Chuyên mục "${selectedCategory}" đang được cập nhật`
                  : 'Chưa có bài viết nào'}
              </h3>
              <p className="text-xs sm:text-sm text-stone-500 mb-6 max-w-md mx-auto leading-relaxed">
                {selectedCategory !== 'Tất Cả'
                  ? `Hiện chưa có bài viết nào trong chuyên mục ${selectedCategory}. Bạn có thể khám phá các chuyên mục khác hoặc đăng bài viết đầu tiên cho mục này.`
                  : 'Không tìm thấy bài viết phù hợp. Bạn có thể bấm nút bên dưới để viết bài ẩm thực mới.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                {selectedCategory !== 'Tất Cả' && (
                  <a
                    href="/blog"
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && (e.button === 0 || e.button === undefined)) {
                        e.preventDefault();
                        handleCategoryChange('Tất Cả');
                      }
                    }}
                    className="px-5 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer inline-flex items-center gap-2"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Xem tất cả bài viết</span>
                  </a>
                )}
                <button
                  onClick={() => {
                    if (selectedCategory !== 'Tất Cả') {
                      setNewCategory(selectedCategory as BlogPost['category']);
                    }
                    setIsCreateModalOpen(true);
                  }}
                  className="px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md hover:scale-105 active:scale-95 transition-all cursor-pointer inline-flex items-center gap-2"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>{selectedCategory !== 'Tất Cả' ? `Viết bài cho ${selectedCategory}` : 'Bắt đầu viết bài mới'}</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {paginatedPosts.map((post) => (
                <a
                  key={post.slug || post.id}
                  id={`blog-card-${post.slug}`}
                  href={`/${post.slug}`}
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && (e.button === 0 || e.button === undefined)) {
                      e.preventDefault();
                      handleOpenPost(post);
                    }
                  }}
                  className="group bg-white rounded-3xl overflow-hidden border border-stone-200/80 shadow-2xs hover:shadow-lg hover:border-orange-200 transition-all duration-300 cursor-pointer flex flex-col justify-between"
                >
                  <div>
                    {/* Thumbnail */}
                    <div className="relative aspect-16/10 overflow-hidden bg-stone-100">
                      <img
                        src={post.coverImage}
                        alt={post.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute top-3 left-3">
                        <span className="px-2.5 py-1 bg-black/60 backdrop-blur-xs text-white text-[11px] font-bold rounded-lg">
                          {post.category}
                        </span>
                      </div>
                      {(() => {
                        const cardRating = getPostRatingData(post.slug, post.ratingValue, post.reviewCount);
                        if (!cardRating.hasRatings) return null;
                        return (
                          <div className="absolute top-3 right-3 flex items-center gap-1 bg-amber-500/95 backdrop-blur-xs text-white px-2 py-0.5 rounded-lg text-[11px] font-bold shadow-2xs">
                            <Star className="w-3 h-3 fill-white text-white" />
                            <span>{cardRating.ratingValue}</span>
                            <span className="text-amber-100 font-normal">({cardRating.reviewCount})</span>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Content */}
                    <div className="p-5 sm:p-6">
                      <div className="flex items-center gap-2 text-xs text-stone-400 mb-2 font-medium">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          {(() => {
                            const updatedStr = formatBlogUpdatedDateVi(post.publishDate, post.updatedAt);
                            return updatedStr && updatedStr !== post.publishDate
                              ? `Cập nhật ${updatedStr}`
                              : post.publishDate;
                          })()}
                        </span>
                        <span>•</span>
                        <span>{post.readTime}</span>
                      </div>

                      <h3 className="text-base sm:text-lg font-extrabold text-stone-900 group-hover:text-orange-600 transition-colors line-clamp-2 leading-snug mb-2">
                        {post.title}
                      </h3>

                      <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed mb-4">
                        {post.excerpt}
                      </p>

                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {(post.tags || []).slice(0, 2).map((t, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 bg-stone-100 text-stone-600 text-[10px] font-semibold rounded"
                          >
                            #{t}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="p-5 sm:p-6 pt-0 border-t border-stone-50 flex items-center justify-between">
                    {(() => {
                      const cardAuthor = resolveDisplayBlogAuthor(post.author, post.category);
                      return (
                        <div className="flex items-center gap-2">
                          <img
                            src={cardAuthor.avatar}
                            alt={cardAuthor.name}
                            width={28}
                            height={28}
                            loading="lazy"
                            decoding="async"
                            className="w-7 h-7 rounded-full object-cover ring-1 ring-orange-100"
                          />
                          <span className="text-xs font-bold text-stone-800 truncate max-w-[160px]">
                            {cardAuthor.name}
                          </span>
                        </div>
                      );
                    })()}

                    <span className="inline-flex items-center gap-1 text-xs font-bold text-orange-600 group-hover:translate-x-0.5 transition-transform">
                      Đọc tiếp <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </a>
                ))}
              </div>

              {/* Kiểu 1: SEO-safe Numbered Pagination */}
              {totalPages > 1 && (
                <nav
                  aria-label="Phân trang bài viết"
                  className="mt-10 pt-6 border-t border-stone-200/80 flex flex-col items-center gap-3"
                >
                  <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
                    {safePage > 1 ? (
                      <a
                        href={buildBlogPageHref(safePage - 1, currentListingBasePath)}
                        rel="prev"
                        aria-label="Trang trước"
                        onClick={(e) => {
                          if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && (e.button === 0 || e.button === undefined)) {
                            e.preventDefault();
                            handlePageChange(safePage - 1);
                          }
                        }}
                        className="inline-flex items-center justify-center gap-1 h-9 sm:h-10 px-3 sm:px-3.5 rounded-xl border border-stone-200 bg-white text-stone-700 hover:border-orange-300 hover:text-orange-600 hover:bg-orange-50/50 text-xs sm:text-sm font-bold transition-all"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span className="hidden sm:inline">Trước</span>
                      </a>
                    ) : (
                      <span
                        aria-disabled="true"
                        className="inline-flex items-center justify-center gap-1 h-9 sm:h-10 px-3 sm:px-3.5 rounded-xl border border-stone-200/70 bg-stone-100/70 text-stone-400 text-xs sm:text-sm font-bold cursor-not-allowed select-none"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span className="hidden sm:inline">Trước</span>
                      </span>
                    )}

                    {getPaginationItems(safePage, totalPages).map((item) => {
                      if (item === 'ellipsis-left' || item === 'ellipsis-right') {
                        return (
                          <span
                            key={item}
                            aria-hidden="true"
                            className="inline-flex items-center justify-center w-8 sm:w-9 h-9 sm:h-10 text-xs sm:text-sm font-bold text-stone-400 select-none"
                          >
                            …
                          </span>
                        );
                      }

                      const isActive = item === safePage;
                      return (
                        <a
                          key={`blog-page-${item}`}
                          href={buildBlogPageHref(item, currentListingBasePath)}
                          aria-label={`Trang ${item}`}
                          aria-current={isActive ? 'page' : undefined}
                          onClick={(e) => {
                            if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && (e.button === 0 || e.button === undefined)) {
                              e.preventDefault();
                              if (!isActive) handlePageChange(item);
                            }
                          }}
                          className={`inline-flex items-center justify-center min-w-9 sm:min-w-10 h-9 sm:h-10 px-2.5 rounded-xl border text-xs sm:text-sm font-extrabold transition-all ${
                            isActive
                              ? 'bg-orange-600 border-orange-600 text-white shadow-sm shadow-orange-600/20'
                              : 'bg-white border-stone-200 text-stone-700 hover:border-orange-300 hover:text-orange-600 hover:bg-orange-50/50'
                          }`}
                        >
                          {item}
                        </a>
                      );
                    })}

                    {safePage < totalPages ? (
                      <a
                        href={buildBlogPageHref(safePage + 1, currentListingBasePath)}
                        rel="next"
                        aria-label="Trang tiếp theo"
                        onClick={(e) => {
                          if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && (e.button === 0 || e.button === undefined)) {
                            e.preventDefault();
                            handlePageChange(safePage + 1);
                          }
                        }}
                        className="inline-flex items-center justify-center gap-1 h-9 sm:h-10 px-3 sm:px-3.5 rounded-xl border border-stone-200 bg-white text-stone-700 hover:border-orange-300 hover:text-orange-600 hover:bg-orange-50/50 text-xs sm:text-sm font-bold transition-all"
                      >
                        <span className="hidden sm:inline">Sau</span>
                        <ChevronRight className="w-4 h-4" />
                      </a>
                    ) : (
                      <span
                        aria-disabled="true"
                        className="inline-flex items-center justify-center gap-1 h-9 sm:h-10 px-3 sm:px-3.5 rounded-xl border border-stone-200/70 bg-stone-100/70 text-stone-400 text-xs sm:text-sm font-bold cursor-not-allowed select-none"
                      >
                        <span className="hidden sm:inline">Sau</span>
                        <ChevronRight className="w-4 h-4" />
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-stone-500 font-medium">
                    Trang <span className="font-bold text-stone-700">{safePage}</span> / {totalPages} • Hiển thị{' '}
                    <span className="font-bold text-stone-700">
                      {(safePage - 1) * POSTS_PER_PAGE + 1}–{Math.min(safePage * POSTS_PER_PAGE, gridPosts.length)}
                    </span>{' '}
                    trong {gridPosts.length} bài viết
                  </p>
                </nav>
              )}
            </>
          )}
            </>
          )}
        </div>
      )}

      {/* 3. MODAL CREATE NEW BLOG POST */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-stone-200">
            {/* Modal Header */}
            <div className="p-5 sm:p-6 border-b border-stone-200 flex items-center justify-between sticky top-0 bg-white/95 backdrop-blur-xs z-10">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-orange-600 text-white flex items-center justify-center shadow-xs">
                  <Edit3 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-black text-stone-900 text-lg">Viết Bài Blog Mới</h3>
                  <p className="text-xs text-stone-500">
                    Thêm bài viết mới vào trang blog và tạo mã nguồn lưu trữ
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewMode(!previewMode)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-xl border transition-colors flex items-center gap-1.5 cursor-pointer ${
                    previewMode
                      ? 'bg-orange-600 text-white border-orange-600'
                      : 'bg-stone-100 text-stone-700 border-stone-200 hover:bg-stone-200'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{previewMode ? 'Sửa' : 'Xem trước'}</span>
                </button>
                <button
                  onClick={() => setIsCreateModalOpen(false)}
                  className="p-1.5 text-stone-400 hover:text-stone-600 rounded-xl hover:bg-stone-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            {previewMode ? (
              <div className="p-6 sm:p-8 space-y-4">
                <div className="aspect-16/9 rounded-2xl overflow-hidden bg-stone-100">
                  <img
                    src={newCoverImage}
                    alt={newTitle || 'Ảnh bài viết'}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 bg-orange-100 text-orange-800 text-xs font-bold rounded">
                    {newCategory}
                  </span>
                  <span className="text-xs text-stone-400">{newReadTime}</span>
                </div>
                <h2 className="text-2xl font-black text-stone-900">
                  {newTitle || 'Tiêu đề bài viết sẽ hiển thị ở đây'}
                </h2>
                <p className="text-stone-600 text-sm italic border-l-2 border-orange-400 pl-3">
                  {newExcerpt || 'Đoạn tóm tắt bài viết...'}
                </p>
                <div className="prose text-sm text-stone-700 pt-3 border-t border-stone-100">
                  {renderFormattedContent(newContent || 'Nội dung bài viết sẽ hiển thị ở đây...')}
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreatePost} className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
                    Tiêu đề bài viết *
                  </label>
                  <input
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Ví dụ: Bí quyết nấu phở bò Hà Nội thơm nức..."
                    className="w-full px-3.5 py-2.5 text-sm bg-stone-50 border border-stone-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
                      Chuyên mục
                    </label>
                    <select
                      value={newCategory}
                      onChange={(e) =>
                        setNewCategory(e.target.value as BlogPost['category'])
                      }
                      className="w-full px-3.5 py-2.5 text-sm bg-stone-50 border border-stone-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 cursor-pointer"
                    >
                      {BLOG_CATEGORY_CONFIGS.map((cfg) => (
                        <option key={cfg.slug} value={cfg.name}>
                          {cfg.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
                      Thời gian đọc
                    </label>
                    <input
                      type="text"
                      value={newReadTime}
                      onChange={(e) => setNewReadTime(e.target.value)}
                      placeholder="5 phút đọc"
                      className="w-full px-3.5 py-2.5 text-sm bg-stone-50 border border-stone-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
                    Link ảnh bìa (Cover Image URL)
                  </label>
                  <input
                    type="url"
                    value={newCoverImage}
                    onChange={(e) => setNewCoverImage(e.target.value)}
                    placeholder="https://images.unsplash.com/..."
                    className="w-full px-3.5 py-2.5 text-sm bg-stone-50 border border-stone-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
                    Tóm tắt ngắn (Excerpt)
                  </label>
                  <textarea
                    rows={2}
                    value={newExcerpt}
                    onChange={(e) => setNewExcerpt(e.target.value)}
                    placeholder="Mô tả ngắn gọn trong 1 - 2 câu để hấp dẫn người đọc..."
                    className="w-full px-3.5 py-2 text-sm bg-stone-50 border border-stone-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
                    Nội dung bài viết * (Hỗ trợ tiêu đề ###, gạch đầu dòng -, in đậm **)
                  </label>
                  <textarea
                    rows={8}
                    required
                    value={newContent}
                    onChange={(e) => setNewContent(e.target.value)}
                    placeholder={`### 1. Bí quyết đầu tiên\nNội dung chi tiết...\n\n- Điểm lưu ý 1\n- Điểm lưu ý 2\n\n> Lời khuyên của đầu bếp...`}
                    className="w-full px-3.5 py-2.5 text-sm font-mono bg-stone-50 border border-stone-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
                      Tác giả
                    </label>
                    <input
                      type="text"
                      value={newAuthorName}
                      onChange={(e) => setNewAuthorName(e.target.value)}
                      placeholder="Tên tác giả"
                      className="w-full px-3.5 py-2 text-sm bg-stone-50 border border-stone-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
                      Thẻ tags (cách nhau bằng dấu phẩy)
                    </label>
                    <input
                      type="text"
                      value={newTags}
                      onChange={(e) => setNewTags(e.target.value)}
                      placeholder="Mẹo vặt, Nấu ăn, Phở bò"
                      className="w-full px-3.5 py-2 text-sm bg-stone-50 border border-stone-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                    />
                  </div>
                </div>

                {/* Code Generator & Actions */}
                <div className="pt-4 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(generatePostCodeSnippet());
                      setCopiedCode(true);
                      setTimeout(() => setCopiedCode(false), 2500);
                    }}
                    className="px-3.5 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="Sao chép mã JSON để dán vào file src/data/blogPosts.ts"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-600" />
                        <span className="text-emerald-700">Đã chép mã!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Sao chép mã vào blogPosts.ts</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsCreateModalOpen(false)}
                      className="px-4 py-2 text-xs font-bold text-stone-600 hover:text-stone-800 rounded-xl cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
                    >
                      Đăng bài ngay
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
