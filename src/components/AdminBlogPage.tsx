import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import '../styles/blog-editor.css';
import {
  FileText,
  Plus,
  Search,
  Edit3,
  Trash2,
  Eye,
  Save,
  ExternalLink,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  Link as LinkIcon,
  Unlink,
  Image as ImageIcon,
  Table as TableIcon,
  Quote,
  Undo,
  Redo,
  Sparkles,
  Tag,
  Folder,
  ArrowLeft,
  Check,
  X,
  Copy,
  Calendar,
  Clock,
  User,
  AlertCircle,
  HelpCircle,
  Minus,
  Maximize2,
  Minimize2,
  RefreshCw,
  Globe,
  Palette,
  Highlighter,
  Indent,
  Outdent,
  RemoveFormatting,
  Type,
  Download,
  Upload,
  Database,
  HardDrive,
  CheckCircle2,
  FileJson,
  Inbox,
  Mail,
  LogOut,
  Monitor,
  Smartphone,
  ChevronDown,
  ChevronUp,
  TrendingUp,
  AlertTriangle,
} from 'lucide-react';
import {
  BlogPost,
  BLOG_CATEGORIES,
  INITIAL_BLOG_POSTS,
  LOCAL_STORAGE_CUSTOM_POSTS,
  LOCAL_STORAGE_DELETED_POSTS,
  getDeletedPostSlugs,
  syncDeletedPosts,
  recordDeletedPostSlugLocal,
  removeDeletedPostSlugLocal,
  getCustomBlogPosts,
  getAllBlogPosts,
  normalizeBlogPost,
  shouldReplacePost,
  mergePostEntry,
  sortCustomPosts,
  invalidateBlogPostsMemoryCache,
} from '../data/blogPosts';
import { resolveDisplayBlogAuthor } from '../utils/seoHelpers';
import {
  savePostToFirestore,
  deletePostFromFirestore,
  getPostsFromFirestoreWithMeta,
  getSinglePostFromFirestore,
  invalidateClientFirestoreCache,
  syncBlogManifestToFirestore,
  syncBlogManifestSafely,
  saveBlogImageToFirestore,
  deleteBlogImageFromFirestore,
  logoutUser,
  onAuthStateChanged,
  auth,
  isAllowedAdminEmail,
} from '../firebase';
import { TabType } from '../utils/navigation';
import { AdminInboxView } from './AdminInboxView';
import { analyzePostSeo } from '../utils/seoAnalyzer';
import { getContactMessages } from '../utils/contactStorage';
import {
  AdminLogin,
  AdminUserSession,
  ADMIN_SESSION_STORAGE_KEY,
} from './AdminLogin';

interface AdminBlogPageProps {
  onNavigate?: (tab: TabType) => void;
}

import {
  PRESET_FOOD_IMAGES,
  PRESET_FOOD_CATEGORIES,
  PresetFoodImage,
} from '../data/presetImages';

export { PRESET_FOOD_IMAGES, PRESET_FOOD_CATEGORIES };
export type { PresetFoodImage };

// Color palettes for WordPress toolbar
const TEXT_COLORS = [
  { name: 'Đen mặc định', value: '#1c1917' },
  { name: 'Xám đậm', value: '#4b5563' },
  { name: 'Đỏ', value: '#dc2626' },
  { name: 'Cam thương hiệu', value: '#ea580c' },
  { name: 'Hổ phách', value: '#d97706' },
  { name: 'Xanh lá', value: '#16a34a' },
  { name: 'Xanh dương', value: '#2563eb' },
  { name: 'Tím', value: '#7c3aed' },
];

const HIGHLIGHT_COLORS = [
  { name: 'Không màu', value: 'transparent' },
  { name: 'Vàng tươi', value: '#fef08a' },
  { name: 'Cam nhạt', value: '#fed7aa' },
  { name: 'Xanh ngọc', value: '#bbf7d0' },
  { name: 'Xanh lam', value: '#bfdbfe' },
  { name: 'Tím nhạt', value: '#e9d5ff' },
  { name: 'Hồng phấn', value: '#fbcfe8' },
];

const IMAGE_CONFLICT_CLASSES = [
  'max-w-xs',
  'max-w-sm',
  'max-w-md',
  'max-w-lg',
  'max-w-xl',
  'max-w-2xl',
  'max-w-full',
  'w-full',
];

const TAILWIND_MAX_W_PX: Record<string, number> = {
  'max-w-xs': 320,
  'max-w-sm': 384,
  'max-w-md': 448,
  'max-w-lg': 512,
  'max-w-xl': 576,
  'max-w-2xl': 672,
};

const applyImageWidthPercent = (img: HTMLImageElement, percent: number | 'auto') => {
  img.classList.remove(...IMAGE_CONFLICT_CLASSES);
  img.removeAttribute('width');
  img.removeAttribute('height');
  const parentFigure = img.closest('figure') as HTMLElement | null;
  if (parentFigure) {
    parentFigure.classList.remove(...IMAGE_CONFLICT_CLASSES);
    parentFigure.removeAttribute('width');
  }

  if (percent === 'auto') {
    img.setAttribute('data-size-mode', 'auto');
    if (parentFigure) {
      parentFigure.style.width = '';
      parentFigure.style.maxWidth = '100%';
    }
    img.style.width = '';
    img.style.maxWidth = '100%';
    img.style.height = 'auto';
    return;
  }

  img.removeAttribute('data-size-mode');
  const cleanPct = Math.max(15, Math.min(100, Math.round(percent)));
  if (parentFigure) {
    parentFigure.style.width = `${cleanPct}%`;
    parentFigure.style.maxWidth = '100%';
    img.style.width = '100%';
    img.style.maxWidth = '100%';
    img.style.height = 'auto';
  } else {
    img.style.width = `${cleanPct}%`;
    img.style.maxWidth = '100%';
    img.style.height = 'auto';
    img.style.display = 'block';
    if (img.style.float !== 'left' && img.style.float !== 'right') {
      img.style.marginLeft = 'auto';
      img.style.marginRight = 'auto';
    }
  }
};

const normalizeLegacyEditorImages = (root: HTMLElement | null) => {
  if (!root) return;
  const containerW = root.clientWidth > 120 ? root.clientWidth : 700;
  const imgs = Array.from(root.querySelectorAll('img')) as HTMLImageElement[];

  for (const img of imgs) {
    if (img.getAttribute('data-size-mode') === 'auto') continue;
    const parentFigure = img.closest('figure') as HTMLElement | null;
    const figW = parentFigure?.style.width?.trim() || '';
    const imgW = img.style.width?.trim() || '';

    if (figW.endsWith('%')) {
      const cleanPct = Math.max(15, Math.min(100, Math.round(parseFloat(figW) || 100)));
      applyImageWidthPercent(img, cleanPct);
      continue;
    }

    if (imgW.endsWith('%') && (!parentFigure || !figW)) {
      const cleanPct = Math.max(15, Math.min(100, Math.round(parseFloat(imgW) || 100)));
      applyImageWidthPercent(img, cleanPct);
      continue;
    }

    let pxWidth = 0;
    if (figW.endsWith('px')) {
      pxWidth = parseFloat(figW) || 0;
    } else if (imgW.endsWith('px')) {
      pxWidth = parseFloat(imgW) || 0;
    } else if (img.hasAttribute('width')) {
      pxWidth = parseFloat(img.getAttribute('width') || '0') || 0;
    } else {
      for (const [cls, px] of Object.entries(TAILWIND_MAX_W_PX)) {
        if (img.classList.contains(cls) || parentFigure?.classList.contains(cls)) {
          pxWidth = px;
          break;
        }
      }
    }

    if (pxWidth > 0) {
      const pct = Math.max(15, Math.min(100, Math.round((pxWidth / containerW) * 100)));
      applyImageWidthPercent(img, pct);
    }
  }
};

export const AdminBlogPage: React.FC<AdminBlogPageProps> = ({ onNavigate }) => {
  // Authentication session state (strictly verified via Firebase Auth)
  const [adminSession, setAdminSession] = useState<AdminUserSession | null>(null);
  const [authChecking, setAuthChecking] = useState(true);

  const [viewMode, setViewMode] = useState<'list' | 'editor' | 'inbox'>('list');
  const [unreadMessagesCount, setUnreadMessagesCount] = useState<number>(0);
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('Tất Cả');
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' | 'warning' } | null>(null);
  const [cloudSyncIssue, setCloudSyncIssue] = useState<'none' | 'quota' | 'error'>('none');
  const cloudLoadedOkRef = useRef(false);

  // Sync Firebase Auth state strictly
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user && user.emailVerified && isAllowedAdminEmail(user.email)) {
        const session: AdminUserSession = {
          email: user.email || 'ducvantran25121993@gmail.com',
          name: user.displayName || 'Quản Trị Viên',
          avatar: user.photoURL || undefined,
          method: 'google',
          loginAt: new Date().toISOString(),
        };
        setAdminSession(session);
        try {
          localStorage.setItem(ADMIN_SESSION_STORAGE_KEY, JSON.stringify(session));
        } catch {}
        window.dispatchEvent(new Event('angigio_admin_session_changed'));
      } else {
        if (user) {
          await logoutUser().catch(() => {});
        }
        setAdminSession(null);
        try {
          localStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
          sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
        } catch {}
        window.dispatchEvent(new Event('angigio_admin_session_changed'));
      }
      setAuthChecking(false);
    });
    return () => unsubscribe();
  }, []);

  // Handle Logout
  const handleLogout = async () => {
    if (typeof window !== 'undefined' && !window.confirm('Bạn có chắc chắn muốn đăng xuất khỏi trang quản trị?')) {
      return;
    }
    try {
      await logoutUser();
    } catch {}
    try {
      localStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
      sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
    } catch {}
    window.dispatchEvent(new Event('angigio_admin_session_changed'));
    setAdminSession(null);
    if (toastMessage) setToastMessage(null);
  };

  // Editor State
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [category, setCategory] = useState<BlogPost['category']>('Gợi Ý Thực Đơn');
  const [coverImage, setCoverImage] = useState('/images/an-gi-cho-do-ngan.jpg');
  const [tags, setTags] = useState('Món ngon, Bữa cơm gia đình, Đổi vị');
  const DEFAULT_AUTHOR_AVATAR_URL =
    'https://images.unsplash.com/photo-1577219491135-ce391730fb2c?w=160&auto=format&fit=crop&q=80';
  const [authorName, setAuthorName] = useState('Đức Trần');
  const [authorRole, setAuthorRole] = useState('Biên tập viên Ẩm thực • Hôm Nay Ăn Gì');
  const [authorAvatar, setAuthorAvatar] = useState(DEFAULT_AUTHOR_AVATAR_URL);
  const [isUploadingAuthorAvatar, setIsUploadingAuthorAvatar] = useState(false);
  const [publishDate, setPublishDate] = useState(() =>
    new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
  );
  const [readTime, setReadTime] = useState('6 phút đọc');
  const [featured, setFeatured] = useState(false);
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [focusKeyword, setFocusKeyword] = useState('');
  const [noIndex, setNoIndex] = useState(false);
  const [serpDevice, setSerpDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [showSeoDetails, setShowSeoDetails] = useState(true);
  const [editorSubTab, setEditorSubTab] = useState<'visual' | 'preview' | 'markdown'>('visual');
  const [currentBlockFormat, setCurrentBlockFormat] = useState<string>('p');
  const [currentFontSize, setCurrentFontSize] = useState<string>('3');

  // Fullscreen & Live counters for Word/WordPress experience
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [editorWordCount, setEditorWordCount] = useState(0);
  const [editorCharCount, setEditorCharCount] = useState(0);

  // Interactive Link Toolbar floating state
  const [floatingLink, setFloatingLink] = useState<{
    targetEl: HTMLAnchorElement;
    url: string;
    text: string;
    top: number;
    left: number;
  } | null>(null);
  const [editingLinkUrl, setEditingLinkUrl] = useState('');
  const [isEditingLinkInline, setIsEditingLinkInline] = useState(false);
  const [editingLinkTextVal, setEditingLinkTextVal] = useState('');
  const [isEditingLinkText, setIsEditingLinkText] = useState(false);

  // Interactive Image Resizer & Toolbar state
  const editorSheetRef = useRef<HTMLDivElement>(null);
  const [selectedImageEl, setSelectedImageEl] = useState<HTMLImageElement | null>(null);
  const [imageResizerRect, setImageResizerRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
    percent: number;
    isAuto: boolean;
  } | null>(null);
  const [isResizingImage, setIsResizingImage] = useState(false);
  const [isEditingImageCaption, setIsEditingImageCaption] = useState(false);
  const [imageCaptionVal, setImageCaptionVal] = useState('');
  const [imageAlignment, setImageAlignment] = useState<'left' | 'center' | 'right'>('center');

  // Insert Link Modal
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [linkModalUrl, setLinkModalUrl] = useState('');
  const [linkModalText, setLinkModalText] = useState('');
  const [linkSearchQuery, setLinkSearchQuery] = useState('');
  const savedSelectionRange = useRef<Range | null>(null);
  const isRestoringSelection = useRef(false);
  const isImagePickerOpenRef = useRef(false);
  const isLinkModalOpenRef = useRef(false);
  const isTableModalOpenRef = useRef(false);

  // Instant Post Preview Modal State
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [previewData, setPreviewData] = useState<BlogPost | null>(null);

  // Delete Post Confirmation State
  const [postToDelete, setPostToDelete] = useState<BlogPost | null>(null);
  const [isDeletingPost, setIsDeletingPost] = useState(false);

  // Insert Image Modal / Image Picker
  const [isImagePickerOpen, setIsImagePickerOpen] = useState(false);
  const [imagePickerMode, setImagePickerMode] = useState<'cover' | 'editor' | 'authorAvatar'>('editor');
  const [imagePickerTab, setImagePickerTab] = useState<'preset' | 'upload' | 'url'>('preset');
  const [imagePickerCategory, setImagePickerCategory] = useState<string>('Tất Cả');
  const [imageSearchQuery, setImageSearchQuery] = useState<string>('');
  const [customImageUrl, setCustomImageUrl] = useState('');
  const [imageCaption, setImageCaption] = useState('');

  // Upload Image State
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadedResult, setUploadedResult] = useState<{ url: string; filename: string; sizeKb: string } | null>(null);
  const [userUploadedImages, setUserUploadedImages] = useState<PresetFoodImage[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const stored = localStorage.getItem('angigio_user_uploaded_images');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });
  const fileUploadInputRef = useRef<HTMLInputElement>(null);
  const sidebarFileInputRef = useRef<HTMLInputElement>(null);
  const authorAvatarFileInputRef = useRef<HTMLInputElement>(null);
  const [isDraggingUpload, setIsDraggingUpload] = useState(false);

  // Combine preset food images with user-uploaded images
  const allAvailableImages = useMemo(() => {
    return [...userUploadedImages, ...PRESET_FOOD_IMAGES];
  }, [userUploadedImages]);

  // Dynamic available categories with user-uploaded images tab
  const availableImageCategories = useMemo(() => {
    const cats: string[] = ['Tất Cả'];
    if (userUploadedImages.length > 0) {
      cats.push('Ảnh Của Bạn');
    }
    PRESET_FOOD_CATEGORIES.forEach((c) => {
      if (c !== 'Tất Cả' && !cats.includes(c)) cats.push(c);
    });
    return cats;
  }, [userUploadedImages.length]);

  const getCategoryImageCount = useCallback(
    (cat: string) => {
      if (cat === 'Tất Cả') return allAvailableImages.length;
      if (cat === 'Ảnh Của Bạn') return userUploadedImages.length;
      return PRESET_FOOD_IMAGES.filter((img) => img.category === cat).length;
    },
    [allAvailableImages.length, userUploadedImages.length]
  );

  // Filtered images for picker
  const filteredPickerImages = useMemo(() => {
    let list = allAvailableImages;
    if (imagePickerCategory === 'Ảnh Của Bạn') {
      list = userUploadedImages;
    } else if (imagePickerCategory !== 'Tất Cả') {
      list = PRESET_FOOD_IMAGES.filter((img) => img.category === imagePickerCategory);
    }

    if (!imageSearchQuery.trim()) return list;
    const q = imageSearchQuery.toLowerCase().trim();
    return list.filter((img) => img.name.toLowerCase().includes(q) || img.category.toLowerCase().includes(q));
  }, [allAvailableImages, userUploadedImages, imagePickerCategory, imageSearchQuery]);

  // Quick cover suggestions based on post title & category
  const quickCoverSuggestions = useMemo(() => {
    const currentTitle = (title || '').toLowerCase();
    let matches: PresetFoodImage[] = [];

    if (currentTitle.includes('gà')) {
      matches = PRESET_FOOD_IMAGES.filter((img) => img.category === 'Thịt Gà');
    } else if (currentTitle.includes('bò')) {
      matches = PRESET_FOOD_IMAGES.filter((img) => img.category === 'Thịt Bò');
    } else if (
      currentTitle.includes('heo') ||
      currentTitle.includes('lợn') ||
      currentTitle.includes('sườn') ||
      currentTitle.includes('ba chỉ')
    ) {
      matches = PRESET_FOOD_IMAGES.filter((img) => img.category === 'Thịt Heo');
    } else if (
      currentTitle.includes('cá') ||
      currentTitle.includes('hải sản') ||
      currentTitle.includes('tôm') ||
      currentTitle.includes('mực')
    ) {
      matches = PRESET_FOOD_IMAGES.filter((img) => img.category === 'Cá & Hải Sản');
    } else if (currentTitle.includes('trứng')) {
      matches = PRESET_FOOD_IMAGES.filter((img) => img.category === 'Món Trứng');
    } else if (
      currentTitle.includes('bún') ||
      currentTitle.includes('phở') ||
      currentTitle.includes('mì')
    ) {
      matches = PRESET_FOOD_IMAGES.filter((img) => img.category === 'Bún, Phở, Mì');
    } else if (
      currentTitle.includes('chay') ||
      currentTitle.includes('rau') ||
      currentTitle.includes('đậu')
    ) {
      matches = PRESET_FOOD_IMAGES.filter((img) => img.category === 'Món Chay & Rau');
    } else if (
      currentTitle.includes('cà phê') ||
      currentTitle.includes('ca phe') ||
      currentTitle.includes('cafe') ||
      currentTitle.includes('coffee')
    ) {
      matches = PRESET_FOOD_IMAGES.filter(
        (img) => img.category === 'Cafe' || img.category === 'Đồ Uống'
      );
    } else if (currentTitle.includes('ngán') || currentTitle.includes('đổi vị')) {
      matches = PRESET_FOOD_IMAGES.filter(
        (img) => img.category === 'Món Ăn Vặt & Đổi Vị' || img.category === 'Lẩu, Canh & Cháo'
      );
    }

    if (matches.length < 4) {
      const defaults = PRESET_FOOD_IMAGES.slice(0, 8);
      const combined = [...matches, ...defaults];
      const unique = Array.from(new Set(combined.map((x) => x.url))).map(
        (u) => combined.find((x) => x.url === u)!
      );
      return unique.slice(0, 4);
    }
    return matches.slice(0, 4);
  }, [title]);

  // Insert Table Modal
  const [isTableModalOpen, setIsTableModalOpen] = useState(false);
  const [tableRows, setTableRows] = useState(3);
  const [tableCols, setTableCols] = useState(2);

  // Text Color / Highlight Popover
  const [isTextColorPickerOpen, setIsTextColorPickerOpen] = useState(false);
  const [isBgColorPickerOpen, setIsBgColorPickerOpen] = useState(false);

  // Editor Ref
  const editorRef = useRef<HTMLDivElement>(null);

  // Data Storage & Backup Center State
  const [isDataModalOpen, setIsDataModalOpen] = useState(false);
  const [syncingServer, setSyncingServer] = useState(false);
  const [pushingIndexNow, setPushingIndexNow] = useState(false);
  const [copiedDataJson, setCopiedDataJson] = useState(false);
  const [remoteServerUrl, setRemoteServerUrl] = useState('');
  const [syncingRemote, setSyncingRemote] = useState(false);
  const fileImportRef = useRef<HTMLInputElement>(null);

  // Show Toast Helper
  const showToast = (text: string, type: 'success' | 'error' | 'warning' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 4500);
  };

  const buildCleanExportPosts = () => {
    const deleted = getDeletedPostSlugs();
    const customRaw = typeof window !== 'undefined' ? localStorage.getItem(LOCAL_STORAGE_CUSTOM_POSTS) : null;
    const customParsed: BlogPost[] = customRaw ? JSON.parse(customRaw) : [];
    const baseList = customParsed.length > 0 ? customParsed : posts;
    return baseList.filter((p) => {
      const s = (p.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
      const id = (p.id || '').toLowerCase().trim();
      return !deleted.has(s) && !deleted.has(id);
    });
  };

  // Export exact custom_blog_posts.json file for other web servers (Vercel, VPS, Nginx, Hosting)
  const handleExportServerJson = () => {
    try {
      const exportList = buildCleanExportPosts();

      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(exportList, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', dataStr);
      downloadAnchor.setAttribute('download', 'custom_blog_posts.json');
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();

      showToast('Đã tải file "custom_blog_posts.json" (đã loại bỏ các bài viết vừa xóa)!');
    } catch (err: any) {
      showToast('Lỗi xuất file: ' + (err?.message || ''), 'error');
    }
  };

  // Export deleted_posts.json for static deployments (Vercel)
  const handleExportDeletedJson = () => {
    try {
      const deletedList = Array.from(getDeletedPostSlugs()).filter(Boolean).sort();
      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(deletedList, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', dataStr);
      downloadAnchor.setAttribute('download', 'deleted_posts.json');
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();

      showToast(`Đã tải "deleted_posts.json" (${deletedList.length} bài đã xóa)! Đặt vào thư mục public khi deploy.`);
    } catch (err: any) {
      showToast('Lỗi xuất danh sách xóa: ' + (err?.message || ''), 'error');
    }
  };

  // Copy raw JSON to clipboard for instant pasting on other servers
  const handleCopyJsonToClipboard = () => {
    try {
      const exportList = buildCleanExportPosts();
      navigator.clipboard.writeText(JSON.stringify(exportList, null, 2));
      setCopiedDataJson(true);
      showToast('Đã sao chép mã JSON vào Clipboard! Bạn có thể dán vào máy chủ khác.');
      setTimeout(() => setCopiedDataJson(false), 3000);
    } catch {
      showToast('Không thể sao chép tự động', 'error');
    }
  };

  // Sync posts from another remote web server URL
  const handleSyncFromRemoteUrl = async () => {
    if (!remoteServerUrl.trim()) {
      showToast('Vui lòng nhập địa chỉ máy chủ khác (VD: https://domain-cua-ban.com)', 'error');
      return;
    }
    setSyncingRemote(true);
    let target = remoteServerUrl.trim().replace(/\/$/, '');
    if (!target.startsWith('http://') && !target.startsWith('https://')) {
      target = `https://${target}`;
    }

    try {
      let remotePosts: BlogPost[] = [];
      try {
        const res = await fetch(`${target}/api/admin/posts?_t=${Date.now()}`);
        const ct = res.headers.get('content-type') || '';
        if (res.ok && ct.includes('application/json')) {
          const data = await res.json();
          if (Array.isArray(data.customPosts) && data.customPosts.length > 0) {
            remotePosts = data.customPosts;
          } else if (Array.isArray(data.posts) && data.posts.length > 0) {
            remotePosts = data.posts;
          }
        }
      } catch {
        // ignore
      }

      if (remotePosts.length === 0) {
        const res = await fetch(`${target}/custom_blog_posts.json?_t=${Date.now()}`);
        const ct = res.headers.get('content-type') || '';
        if (res.ok && ct.includes('application/json')) {
          const data = await res.json();
          if (Array.isArray(data) && data.length > 0) {
            remotePosts = data;
          }
        }
      }

      if (remotePosts.length === 0) {
        throw new Error('Không thể tải bài viết từ máy chủ này. Hãy kiểm tra URL hoặc CORS.');
      }

      // Merge and save
      const existingRaw = localStorage.getItem(LOCAL_STORAGE_CUSTOM_POSTS);
      const existingList: BlogPost[] = existingRaw ? JSON.parse(existingRaw) : [];
      const map = new Map<string, BlogPost>();
      existingList.forEach((p) => map.set(p.slug || p.id, p));
      remotePosts.forEach((p) => map.set(p.slug || p.id, p));
      const merged = Array.from(map.values());

      localStorage.setItem(LOCAL_STORAGE_CUSTOM_POSTS, JSON.stringify(merged));

      // Best-effort sync to local Express server if available
      try {
        await fetch('/api/admin/posts/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ posts: merged, overwrite: false }),
        });
      } catch {}

      await loadPosts();
      showToast(`Đồng bộ thành công! Đã nạp ${remotePosts.length} bài viết từ máy chủ từ xa.`);
      setRemoteServerUrl('');
    } catch (err: any) {
      showToast(err.message || 'Lỗi kết nối máy chủ từ xa', 'error');
    } finally {
      setSyncingRemote(false);
    }
  };

  // Export / Download Data JSON file to computer
  const handleExportData = () => {
    try {
      const cleanCustom = buildCleanExportPosts();
      const deletedList = Array.from(getDeletedPostSlugs());
      const backupPayload = {
        app: 'Hôm Nay Ăn Gì (angigio.com)',
        type: 'blog_data_backup',
        version: '2.1',
        exportedAt: new Date().toISOString(),
        totalPosts: posts.length,
        customPostsCount: cleanCustom.length,
        deletedSlugs: deletedList,
        customPosts: cleanCustom,
        allPosts: posts,
      };

      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(backupPayload, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', dataStr);
      downloadAnchor.setAttribute(
        'download',
        `angigio_data_backup_${new Date().toISOString().split('T')[0]}.json`
      );
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();

      showToast('Đã lưu và tải file sao lưu dữ liệu (.json) về máy thành công!');
    } catch (err: any) {
      console.error('Export error:', err);
      showToast('Lỗi khi xuất dữ liệu: ' + (err?.message || ''), 'error');
    }
  };

  // Import / Restore Data from JSON file
  const handleImportData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        const json = JSON.parse(text);
        let importedPosts: BlogPost[] = [];

        if (Array.isArray(json)) {
          importedPosts = json;
        } else if (json.customPosts && Array.isArray(json.customPosts)) {
          importedPosts = json.customPosts;
        } else if (json.allPosts && Array.isArray(json.allPosts)) {
          importedPosts = json.allPosts;
        } else if (json.posts && Array.isArray(json.posts)) {
          importedPosts = json.posts;
        } else {
          throw new Error('Định dạng file sao lưu không hợp lệ. Cần chứa mảng bài viết.');
        }

        if (importedPosts.length === 0) {
          throw new Error('File không chứa bài viết nào để khôi phục.');
        }

        // Normalize all imported posts
        const { normalizeBlogPost } = await import('../data/blogPosts');
        const normalizedImported = importedPosts.map(normalizeBlogPost);

        // Save to localStorage & merge
        const existingCustomRaw = localStorage.getItem(LOCAL_STORAGE_CUSTOM_POSTS);
        const existingCustom: BlogPost[] = existingCustomRaw ? JSON.parse(existingCustomRaw).map(normalizeBlogPost) : [];
        const mergedMap = new Map<string, BlogPost>();
        
        existingCustom.forEach((p) => {
          const key = (p.slug || p.id || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
          if (key) mergedMap.set(key, p);
        });
        normalizedImported.forEach((p) => {
          const key = (p.slug || p.id || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
          if (key) mergedMap.set(key, p);
        });
        const mergedList = Array.from(mergedMap.values());
        
        localStorage.setItem(LOCAL_STORAGE_CUSTOM_POSTS, JSON.stringify(mergedList));
        if (typeof window !== 'undefined') {
          (window as any).__INITIAL_CUSTOM_POSTS__ = mergedList;
        }

        // Register into KNOWN_BLOG_SLUGS so routes are immediately recognized
        try {
          const { KNOWN_BLOG_SLUGS } = await import('../data/blogSlugs');
          mergedList.forEach((p) => {
            if (p.slug) KNOWN_BLOG_SLUGS.add(p.slug.toLowerCase().trim().replace(/^\//, '').replace(/\/$/, ''));
            if (p.id) KNOWN_BLOG_SLUGS.add(p.id.toLowerCase().trim().replace(/^\//, '').replace(/\/$/, ''));
          });
        } catch {}

        // Sync to Firestore for multi-device sync
        try {
          const { savePostToFirestore, removeDeletedPostFromFirestore } = await import('../firebase');
          for (const post of normalizedImported) {
            if (post.slug) {
              removeDeletedPostSlugLocal(post.slug);
              await removeDeletedPostFromFirestore(post.slug).catch(() => {});
            }
            await savePostToFirestore(post).catch(() => {});
          }
          await syncBlogManifestToFirestore(mergedList, Array.from(getDeletedPostSlugs())).catch(() => {});
        } catch (fbErr) {
          console.warn('Firestore import sync warning:', fbErr);
        }

        // Sync to server API
        try {
          await fetch('/api/admin/posts/import', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ posts: mergedList, overwrite: false }),
          });
        } catch (apiErr) {
          console.warn('Server sync warning during import:', apiErr);
        }

        window.dispatchEvent(new Event('custom-posts-updated'));
        window.dispatchEvent(new Event('popstate'));
        window.dispatchEvent(new Event('locationchange'));

        await loadPosts();
        showToast(`Đã khôi phục & đồng bộ thành công ${normalizedImported.length} bài viết vào hệ thống!`, 'success');
        setIsDataModalOpen(false);
      } catch (err: any) {
        console.error('Import error:', err);
        showToast(err.message || 'Lỗi khi đọc file JSON', 'error');
      } finally {
        if (fileImportRef.current) fileImportRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  // Submit URLs or entire Sitemap to IndexNow (Bing, Yandex, Copilot, DuckDuckGo)
  const submitUrlsToIndexNow = useCallback(
    async (urls: string[], mode: 'urls' | 'sitemap' = 'urls', silent = false) => {
      try {
        const currentUser = auth.currentUser;
        if (!currentUser) {
          if (!silent) {
            showToast('Vui lòng đăng nhập lại Google Admin để gửi IndexNow.', 'warning');
          }
          return false;
        }
        const idToken = await currentUser.getIdToken();
        const res = await fetch('/api/indexnow', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify(mode === 'sitemap' ? { mode: 'sitemap', urls } : { urls }),
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.ok) {
          if (!silent) {
            showToast(
              data.message || `Đã gửi ${data.submittedCount || urls.length} URL lên IndexNow (Bing) thành công!`,
              'success'
            );
          }
          return true;
        }
        if (!silent) {
          showToast(data?.message || `Không thể gửi IndexNow (HTTP ${res.status}).`, 'warning');
        }
        return false;
      } catch {
        if (!silent) {
          showToast('Không thể kết nối tới API IndexNow lúc này.', 'error');
        }
        return false;
      }
    },
    []
  );

  const handlePushIndexNowSitemap = async () => {
    setPushingIndexNow(true);
    try {
      const activeBlogUrls = posts
        .filter((p) => p?.slug && !p.noIndex)
        .map((p) => `https://angigio.com/${String(p.slug).replace(/^\//, '')}`);
      await submitUrlsToIndexNow(activeBlogUrls, 'sitemap', false);
    } finally {
      setPushingIndexNow(false);
    }
  };

  // Sync All Data to Server & Cloud Firestore
  const handleSyncAllData = async () => {
    setSyncingServer(true);
    try {
      const customList = buildCleanExportPosts();
      let serverSynced = false;
      let serverErrorDetail = '';

      try {
        const res = await fetch('/api/admin/posts/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ posts: customList, overwrite: false }),
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const data = await res.json().catch(() => null);
          if (data?.success !== false) {
            serverSynced = true;
          } else {
            serverErrorDetail = data?.message || 'Máy chủ không ghi được file';
          }
        } else if (res.status === 404 || !contentType.includes('application/json')) {
          serverErrorDetail = 'static_hosting';
        } else {
          serverErrorDetail = `HTTP ${res.status}`;
        }
      } catch {
        serverErrorDetail = 'network';
      }

      // Push admin-saved full-content posts and local deleted_posts records to Cloud Firestore
      let cloudPostsSynced = 0;
      let cloudSyncError = '';
      const adminSavedList = customList.filter(
        (p) => (p.adminSaved || (p.revision && p.revision > 0)) && !p.isMetadataOnly && (p.content || p.htmlContent)
      );
      const BATCH_SIZE = 5;
      for (let i = 0; i < adminSavedList.length; i += BATCH_SIZE) {
        const batch = adminSavedList.slice(i, i + BATCH_SIZE);
        await Promise.all(
          batch.map(async (p) => {
            try {
              await Promise.race([
                savePostToFirestore(p),
                new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 8000)),
              ]);
              cloudPostsSynced += 1;
            } catch (err: any) {
              if (!cloudSyncError) {
                cloudSyncError = err?.message || String(err || '');
              }
            }
          })
        );
      }

      try {
        const { recordDeletedPostInFirestore } = await import('../firebase');
        const deletedSlugs = Array.from(getDeletedPostSlugs());
        for (const s of deletedSlugs) {
          await Promise.race([
            recordDeletedPostInFirestore(s),
            new Promise((resolve) => setTimeout(resolve, 3000)),
          ]).catch(() => {});
        }
      } catch {}

      const manifestSynced = await Promise.race([
        syncBlogManifestSafely(customList, Array.from(getDeletedPostSlugs()), cloudLoadedOkRef.current),
        new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 6000)),
      ]).catch(() => false);
      if (manifestSynced && typeof window !== 'undefined') {
        try {
          localStorage.setItem('angigio_manifest_seeded_v1', '1');
        } catch {}
      }

      invalidateBlogPostsMemoryCache();
      await loadPosts(true);

      if (serverSynced && cloudPostsSynced > 0) {
        showToast(
          `Đã đồng bộ ${cloudPostsSynced}/${adminSavedList.length} bài viết lên máy chủ & Cloud Firestore cho mọi thiết bị!`,
          'success'
        );
      } else if (serverSynced && cloudSyncError) {
        showToast(
          `Đã lưu trên máy chủ cục bộ (${customList.length} bài), nhưng chưa đẩy lên Cloud được (${cloudSyncError}). Hãy chắc chắn bạn đã đăng nhập đúng Gmail Admin!`,
          'warning'
        );
      } else if (cloudPostsSynced > 0 || manifestSynced || serverErrorDetail === 'static_hosting') {
        if (cloudPostsSynced > 0 || manifestSynced) {
          showToast(
            `Đã đồng bộ ${cloudPostsSynced} bài viết lên Cloud Firestore! (Vercel là host tĩnh nên không tự ghi file JSON; hãy dùng nút "Tải File Chuẩn" nếu muốn cập nhật file deploy.)`,
            'success'
          );
        } else {
          showToast(
            `Chưa đẩy được lên Cloud (${cloudSyncError || 'hãy đăng nhập lại Gmail Admin'}). Bạn vẫn có thể bấm "Tải File Chuẩn (custom_blog_posts.json)" ở trên!`,
            'warning'
          );
        }
      } else {
        showToast(`Chưa thể đồng bộ dữ liệu (${cloudSyncError || serverErrorDetail || 'lỗi kết nối'})`, 'error');
      }
    } catch (err: any) {
      showToast(err?.message || 'Lỗi khi đồng bộ dữ liệu', 'error');
    } finally {
      setSyncingServer(false);
    }
  };

  // Auto generate slug from title
  const generateSlug = (rawTitle: string): string => {
    return rawTitle
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-');
  };

  // Fetch all posts from API, Cloud Firestore, or localStorage
  const loadPosts = useCallback(async (silent = false, forceCloudRefresh = false) => {
    if (!silent) setLoading(true);

    // Sync deleted post records from server & Cloud Firestore first
    await syncDeletedPosts(forceCloudRefresh);
    const deleted = getDeletedPostSlugs();

    const customOnlyMap = new Map<string, BlogPost>();
    const serverCustomMap = new Map<string, BlogPost>();
    const postMap = new Map<string, BlogPost>();

    const mergeCustom = (p: BlogPost, isServerAuthoritative = false, recordAsServer = false) => {
      if (!p || (!p.slug && !p.id)) return;
      const s = (p.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
      const id = (p.id || '').toLowerCase().trim();
      if (deleted.has(s) || deleted.has(id)) return;
      const key = s || id;
      const oldSlug = ((p as any).oldSlug || (p as any).previousSlug || '').toLowerCase().trim();
      if (oldSlug && oldSlug !== key) {
        customOnlyMap.delete(oldSlug);
      }
      if (recordAsServer) {
        serverCustomMap.set(key, p);
      }
      const existing = customOnlyMap.get(key);
      customOnlyMap.set(key, mergePostEntry(existing, p, isServerAuthoritative));
    };

    // 1. Try server API (/api/admin/posts) FIRST (Authoritative live server state)
    let apiLoaded = false;
    try {
      const res = await fetch('/api/admin/posts?_t=' + Date.now(), {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
        },
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (Array.isArray(data.customPosts)) {
          apiLoaded = true;
          const { normalizeBlogPost } = await import('../data/blogPosts');
          data.customPosts.forEach((rawP: BlogPost) => {
            const p = normalizeBlogPost(rawP);
            mergeCustom(p, true, true);
          });
        }
      }
    } catch (apiErr) {
      console.warn('API posts load warning:', apiErr);
    }

    // 1.5 On static hosting / Vercel (where Express /api/admin/posts does not exist),
    // load /deleted_posts.json & /custom_blog_posts.json so fresh admin browsers never lose existing posts!
    if (!apiLoaded) {
      try {
        const delRes = await fetch('/deleted_posts.json?_t=' + Date.now(), { cache: 'no-store' });
        if (delRes.ok && (delRes.headers.get('content-type') || '').includes('application/json')) {
          const delArr = await delRes.json();
          if (Array.isArray(delArr)) {
            delArr.forEach((s: string) => {
              const clean = String(s || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
              if (clean) deleted.add(clean);
            });
          }
        }
      } catch {}

      try {
        const staticRes = await fetch('/custom_blog_posts.json?_t=' + Date.now(), { cache: 'no-store' });
        if (staticRes.ok && (staticRes.headers.get('content-type') || '').includes('application/json')) {
          const staticArr = await staticRes.json();
          if (Array.isArray(staticArr)) {
            const { normalizeBlogPost } = await import('../data/blogPosts');
            staticArr.forEach((rawP: BlogPost) => {
              const p = normalizeBlogPost(rawP);
              mergeCustom(p, true, false);
            });
          }
        }
      } catch {}
    }

    // 2. Local custom posts from window or localStorage (higher revision / adminSaved always preserved)
    try {
      const localCustom = getCustomBlogPosts()
        .filter((p) => String(p.updatedAt || '').trim() !== '2026-11-20T09:00:00.000Z')
        .map(normalizeBlogPost);
      localCustom.forEach((p) => mergeCustom(p, !apiLoaded, false));
    } catch {}

    // 3. Try Cloud Firestore with a 4500ms timeout and track whether Cloud read actually succeeded
    let cloudReadOk = false;
    let cloudQuotaExceeded = false;
    let cloudPostsCount = 0;
    try {
      const cloudMeta = await Promise.race([
        getPostsFromFirestoreWithMeta(forceCloudRefresh),
        new Promise<{ posts: BlogPost[]; ok: boolean; quotaExceeded: boolean }>((resolve) =>
          setTimeout(() => resolve({ posts: [], ok: false, quotaExceeded: false }), 4500)
        ),
      ]);
      cloudReadOk = cloudMeta.ok;
      cloudQuotaExceeded = cloudMeta.quotaExceeded;
      cloudPostsCount = cloudMeta.posts.length;
      if (cloudMeta.posts && cloudMeta.posts.length > 0) {
        const { normalizeBlogPost } = await import('../data/blogPosts');
        cloudMeta.posts.forEach((rawP) => {
          const p = normalizeBlogPost(rawP);
          mergeCustom(p, true, false);
        });
      }
    } catch (e) {
      console.warn('Firestore load error:', e);
    }
    cloudLoadedOkRef.current = cloudReadOk;
    setCloudSyncIssue(cloudReadOk ? 'none' : cloudQuotaExceeded ? 'quota' : 'error');

    const customList = sortCustomPosts(Array.from(customOnlyMap.values()));

    // Auto-Heal Server: If this browser has any custom/edited posts from yesterday (or from Firestore)
    // that are missing or older on the server, automatically push them to /api/admin/posts/import!
    if (apiLoaded && customList.length > 0) {
      const unsyncedPosts = customList.filter((p) => {
        if (String(p.updatedAt || '').trim() === '2026-11-20T09:00:00.000Z') return false;
        if (!p.adminSaved && !(p.revision && p.revision > 0)) return false;
        const key = (p.slug || p.id || '').toLowerCase().trim();
        const srv = serverCustomMap.get(key);
        if (!srv) return true;
        return shouldReplacePost(srv, p, false);
      });
      if (unsyncedPosts.length > 0) {
        fetch('/api/admin/posts/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ posts: unsyncedPosts, overwrite: false }),
        }).catch(() => {});
      }
    }

    // 4. Populate table postMap: sorted custom posts first so newest/edited posts are at the top
    customList.forEach((p) => {
      const k = (p.slug || p.id || '').toLowerCase().trim();
      if (k) postMap.set(k, p);
    });

    // 5. Initial baseline posts (only if not overridden by custom post)
    INITIAL_BLOG_POSTS.forEach((p) => {
      const s = (p.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
      const id = (p.id || '').toLowerCase().trim();
      if (!deleted.has(s) && !deleted.has(id)) {
        const isOverridden = customList.some((cp) => {
          const cpSlug = (cp.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
          const cpId = (cp.id || '').toLowerCase().trim();
          const cpOldSlug = ((cp as any).oldSlug || (cp as any).previousSlug || '').toLowerCase().trim();
          return Boolean(
            (cpSlug && (cpSlug === s || cpSlug === id)) ||
            (cpId && (cpId === id || cpId === s)) ||
            (cpOldSlug && (cpOldSlug === s || cpOldSlug === id))
          );
        });
        if (!isOverridden && !postMap.has(s)) {
          postMap.set(s, normalizeBlogPost(p));
        }
      }
    });

    const merged = Array.from(postMap.values());
    setPosts(merged);

    // Save sorted custom / edited posts back to localStorage and window
    if (typeof window !== 'undefined' && customList.length > 0) {
      localStorage.setItem(LOCAL_STORAGE_CUSTOM_POSTS, JSON.stringify(customList));
      (window as any).__INITIAL_CUSTOM_POSTS__ = customList;
    }

    // Bootstrap 1-read Firestore manifest (/meta/blog_sync) ONLY if Cloud Firestore read succeeded
    // so a 429/timeout never overwrites /meta/blog_sync with an old partial list!
    if (
      typeof window !== 'undefined' &&
      cloudReadOk &&
      cloudPostsCount > 0 &&
      auth.currentUser?.emailVerified &&
      isAllowedAdminEmail(auth.currentUser?.email) &&
      !localStorage.getItem('angigio_manifest_seeded_v1')
    ) {
      syncBlogManifestSafely(customList, Array.from(deleted), false)
        .then((ok) => {
          if (ok) localStorage.setItem('angigio_manifest_seeded_v1', '1');
        })
        .catch(() => {});
    }

    if (!silent) setLoading(false);
  }, []);

  useEffect(() => {
    if (!adminSession) return;
    loadPosts();
  }, [adminSession, loadPosts]);

  // Check URL query tab=inbox and track unread contact messages
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('tab') === 'inbox') {
      setViewMode('inbox');
    }

    const updateUnread = () => {
      try {
        const msgs = getContactMessages();
        const unread = msgs.filter((m) => m.status === 'unread').length;
        setUnreadMessagesCount(unread);
      } catch {
        // ignore
      }
    };

    updateUnread();
    window.addEventListener('angigio_new_message', updateUnread);
    window.addEventListener('angigio_messages_updated', updateUnread);
    return () => {
      window.removeEventListener('angigio_new_message', updateUnread);
      window.removeEventListener('angigio_messages_updated', updateUnread);
    };
  }, []);

  // Convert markdown to clean HTML for visual editing
  const markdownToHtml = (md: string): string => {
    if (!md) return '<p>Bắt đầu viết nội dung bài viết...</p>';
    if (md.trim().startsWith('<') && md.includes('</')) {
      return md; // already HTML
    }

    const lines = md.split('\n');
    const htmlChunks: string[] = [];
    let inList = false;
    let inOrderedList = false;
    let inTable = false;
    let tableHtml = '';

    for (let i = 0; i < lines.length; i++) {
      let line = lines[i];

      // End list if needed
      if (inList && !line.trim().startsWith('* ') && !line.trim().startsWith('- ')) {
        htmlChunks.push('</ul>');
        inList = false;
      }
      if (inOrderedList && !/^\d+\.\s/.test(line.trim())) {
        htmlChunks.push('</ol>');
        inOrderedList = false;
      }

      // Check Callout Box :::tip ... :::
      if (line.trim().startsWith(':::tip') || line.trim().startsWith(':::callout')) {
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
        htmlChunks.push(
          `<div class="blog-callout-box my-6 p-4 sm:p-5 rounded-2xl bg-amber-50/90 border-l-4 border-orange-500 text-stone-800 shadow-2xs space-y-1.5 border border-orange-100/60"><strong class="text-orange-950 font-black flex items-center gap-2 text-base"><span>💡</span><span>${customHeader}</span></strong><div class="text-sm sm:text-base leading-relaxed text-stone-700 space-y-1">${(displayLines.length > 0 ? displayLines : tipLines)
            .map((tl) => `<p>${formatInline(tl)}</p>`)
            .join('')}</div></div>`
        );
        continue;
      }

      // Check Table
      if (line.trim().startsWith('|') && (line.trim().endsWith('|') || line.includes('|'))) {
        if (!inTable) {
          inTable = true;
          tableHtml = '<table class="w-full border-collapse my-6 border border-stone-300"><tbody>';
        }
        if (/^\|?(\s*[-:]+\s*\|?)+$/.test(line.trim())) {
          continue; // separator
        }
        let cleanLine = line.trim();
        if (cleanLine.startsWith('|')) cleanLine = cleanLine.slice(1);
        if (cleanLine.endsWith('|')) cleanLine = cleanLine.slice(0, -1);
        const cells = cleanLine
          .split('|')
          .map((c) => c.trim());
        const isHeader = !tableHtml.includes('<tr>');
        tableHtml += '<tr>';
        cells.forEach((cell) => {
          if (isHeader) {
            tableHtml += `<th class="border border-stone-300 bg-stone-100 p-2.5 font-bold text-left">${cell}</th>`;
          } else {
            tableHtml += `<td class="border border-stone-300 p-2.5">${cell}</td>`;
          }
        });
        tableHtml += '</tr>';
        continue;
      } else if (inTable) {
        tableHtml += '</tbody></table>';
        htmlChunks.push(tableHtml);
        inTable = false;
        tableHtml = '';
      }

      // Headings
      if (line.startsWith('### ')) {
        htmlChunks.push(`<h3 class="text-xl font-bold text-stone-900 mt-6 mb-3">${formatInline(line.slice(4))}</h3>`);
        continue;
      }
      if (line.startsWith('## ')) {
        htmlChunks.push(`<h2 class="text-2xl font-bold text-stone-900 mt-8 mb-4 pb-2 border-b border-stone-200">${formatInline(line.slice(3))}</h2>`);
        continue;
      }
      if (line.startsWith('# ')) {
        htmlChunks.push(`<h1 class="text-3xl font-extrabold text-stone-900 mt-8 mb-4">${formatInline(line.slice(2))}</h1>`);
        continue;
      }

      // HR
      if (line.trim() === '---' || line.trim() === '***') {
        htmlChunks.push('<hr class="my-8 border-stone-200" />');
        continue;
      }

      // Blockquote
      if (line.startsWith('> ')) {
        htmlChunks.push(
          `<blockquote class="border-l-4 border-orange-500 pl-4 py-2 my-4 italic text-stone-700 bg-orange-50/50 rounded-r-lg">${formatInline(
            line.slice(2)
          )}</blockquote>`
        );
        continue;
      }

      // Bullet list
      if (line.trim().startsWith('* ') || line.trim().startsWith('- ')) {
        if (!inList) {
          htmlChunks.push('<ul class="list-disc pl-6 my-4 space-y-1.5">');
          inList = true;
        }
        htmlChunks.push(`<li>${formatInline(line.trim().slice(2))}</li>`);
        continue;
      }

      // Ordered list
      if (/^\d+\.\s/.test(line.trim())) {
        if (!inOrderedList) {
          htmlChunks.push('<ol class="list-decimal pl-6 my-4 space-y-1.5">');
          inOrderedList = true;
        }
        htmlChunks.push(`<li>${formatInline(line.trim().replace(/^\d+\.\s/, ''))}</li>`);
        continue;
      }

      // Images ![alt](url)
      const imgMatch = line.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
      if (imgMatch) {
        const [, alt, src] = imgMatch;
        htmlChunks.push(
          `<figure class="my-6 text-center align-center" style="width: 75%; max-width: 100%; margin: 1.5rem auto; text-align: center;"><img src="${src}" alt="${alt}" class="mx-auto rounded-xl shadow-xs border border-stone-200" style="width: 100%; max-width: 100%; height: auto; display: block; margin: 0 auto;" />${
            alt ? `<figcaption class="text-xs text-stone-500 mt-2 italic">${alt}</figcaption>` : ''
          }</figure>`
        );
        continue;
      }

      // Paragraph or HTML block
      const trimmed = line.trim();
      if (trimmed) {
        if (
          trimmed.startsWith('<div') ||
          trimmed.startsWith('</div') ||
          trimmed.startsWith('<span') ||
          trimmed.startsWith('</span') ||
          trimmed.startsWith('<table') ||
          trimmed.startsWith('</table') ||
          trimmed.startsWith('<thead') ||
          trimmed.startsWith('</thead') ||
          trimmed.startsWith('<tbody') ||
          trimmed.startsWith('</tbody') ||
          trimmed.startsWith('<tr') ||
          trimmed.startsWith('</tr') ||
          trimmed.startsWith('<td') ||
          trimmed.startsWith('</td') ||
          trimmed.startsWith('<th') ||
          trimmed.startsWith('</th') ||
          trimmed.startsWith('<figure') ||
          trimmed.startsWith('</figure') ||
          trimmed.startsWith('<p') ||
          trimmed.startsWith('</p') ||
          trimmed.startsWith('<h1') ||
          trimmed.startsWith('</h1') ||
          trimmed.startsWith('<h2') ||
          trimmed.startsWith('</h2') ||
          trimmed.startsWith('<h3') ||
          trimmed.startsWith('</h3') ||
          trimmed.startsWith('<h4') ||
          trimmed.startsWith('</h4') ||
          trimmed.startsWith('<blockquote') ||
          trimmed.startsWith('</blockquote') ||
          trimmed.startsWith('<ul') ||
          trimmed.startsWith('</ul') ||
          trimmed.startsWith('<ol') ||
          trimmed.startsWith('</ol') ||
          trimmed.startsWith('<li') ||
          trimmed.startsWith('</li')
        ) {
          htmlChunks.push(line);
        } else {
          htmlChunks.push(`<p class="my-3 text-stone-800 leading-relaxed text-base">${formatInline(line)}</p>`);
        }
      } else {
        htmlChunks.push('<p class="my-2">&nbsp;</p>');
      }
    }

    if (inList) htmlChunks.push('</ul>');
    if (inOrderedList) htmlChunks.push('</ol>');
    if (inTable) {
      tableHtml += '</tbody></table>';
      htmlChunks.push(tableHtml);
    }

    return htmlChunks.join('\n');
  };

  // Format inline bold and links
  const formatInline = (str: string): string => {
    return str
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" class="text-orange-600 underline font-semibold hover:text-orange-700">$1</a>');
  };

  // Convert HTML back to clean Markdown
  const htmlToMarkdown = (html: string): string => {
    if (!html) return '';
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = html;

    const processNode = (node: Node): string => {
      if (node.nodeType === Node.TEXT_NODE) {
        return node.textContent || '';
      }

      if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as HTMLElement;
        const tag = el.tagName.toLowerCase();

        if (tag === 'h1') return `\n# ${Array.from(el.childNodes).map(processNode).join('').trim()}\n\n`;
        if (tag === 'h2') return `\n## ${Array.from(el.childNodes).map(processNode).join('').trim()}\n\n`;
        if (tag === 'h3') return `\n### ${Array.from(el.childNodes).map(processNode).join('').trim()}\n\n`;
        if (tag === 'h4') return `\n#### ${Array.from(el.childNodes).map(processNode).join('').trim()}\n\n`;
        if (tag === 'hr') return `\n---\n\n`;
        if (tag === 'br') return '\n';
        if (tag === 'blockquote') {
          const rawInner = Array.from(el.childNodes).map(processNode).join('');
          const bqLines = rawInner.split('\n').map((l) => l.trim()).filter(Boolean);
          if (bqLines.length === 0) return '';
          return '\n' + bqLines.map((l) => (l.startsWith('>') ? l : `> ${l}`)).join('\n') + '\n\n';
        }
        if (tag === 'div') {
          const isCallout =
            el.classList.contains('blog-callout-box') ||
            el.className.includes('border-orange') ||
            el.className.includes('bg-orange') ||
            el.className.includes('bg-amber') ||
            el.textContent?.includes('💡 Mẹo') ||
            el.textContent?.includes('Mẹo Nấu Ngon');
          const inner = Array.from(el.childNodes).map(processNode).join('');
          if (isCallout && inner.trim()) {
            return `\n:::tip\n${inner.trim()}\n:::\n\n`;
          }
          const align = el.style.textAlign || el.getAttribute('align');
          if (align && ['center', 'right', 'justify'].includes(align) && inner.trim()) {
            return `\n<div style="text-align: ${align};">${inner.trim().replace(/\n+/g, ' ')}</div>\n\n`;
          }
          return inner.trim() ? `\n\n${inner.trim()}\n\n` : '\n';
        }
        if (tag === 'p') {
          const align = el.style.textAlign || el.getAttribute('align');
          const inner = Array.from(el.childNodes).map(processNode).join('');
          if (align && ['center', 'right', 'justify'].includes(align) && inner.trim()) {
            return `\n<div style="text-align: ${align};">${inner.trim().replace(/\n+/g, ' ')}</div>\n\n`;
          }
          return inner.trim() ? `\n\n${inner.trim()}\n\n` : '\n';
        }
        if (tag === 'ul') {
          return (
            '\n' +
            Array.from(el.querySelectorAll(':scope > li'))
              .map((li) => `* ${Array.from(li.childNodes).map(processNode).join('').trim()}`)
              .join('\n') +
            '\n\n'
          );
        }
        if (tag === 'ol') {
          return (
            '\n' +
            Array.from(el.querySelectorAll(':scope > li'))
              .map((li, idx) => `${idx + 1}. ${Array.from(li.childNodes).map(processNode).join('').trim()}`)
              .join('\n') +
            '\n\n'
          );
        }
        if (tag === 'a') {
          const href = el.getAttribute('href') || '#';
          const text = Array.from(el.childNodes).map(processNode).join('').trim() || el.textContent?.trim() || href;
          return `[${text}](${href})`;
        }
        if (tag === 'strong' || tag === 'b') {
          const inner = Array.from(el.childNodes).map(processNode).join('');
          return `**${inner}**`;
        }
        if (tag === 'u') {
          const inner = Array.from(el.childNodes).map(processNode).join('');
          return inner.trim() ? `<u>${inner}</u>` : '';
        }
        if (tag === 'mark') {
          const style = el.getAttribute('style') || '';
          const inner = Array.from(el.childNodes).map(processNode).join('');
          return inner.trim() ? `<mark${style ? ` style="${style}"` : ''}>${inner}</mark>` : '';
        }
        if (tag === 'span' || tag === 'font') {
          const style = el.getAttribute('style') || '';
          const color = el.getAttribute('color');
          const inner = Array.from(el.childNodes).map(processNode).join('');
          if (style || color) {
            const combinedStyle = style || (color ? `color: ${color};` : '');
            return `<span style="${combinedStyle}">${inner}</span>`;
          }
          return inner;
        }
        if (tag === 'sub') {
          const inner = Array.from(el.childNodes).map(processNode).join('');
          return `<sub>${inner}</sub>`;
        }
        if (tag === 'sup') {
          const inner = Array.from(el.childNodes).map(processNode).join('');
          return `<sup>${inner}</sup>`;
        }
        if (tag === 's' || tag === 'del' || tag === 'strike') {
          const inner = Array.from(el.childNodes).map(processNode).join('');
          return `~~${inner}~~`;
        }
        if (tag === 'img') {
          const src = el.getAttribute('src') || '';
          const alt = el.getAttribute('alt') || '';
          return `\n![${alt}](${src})\n`;
        }
        if (tag === 'figure') {
          const img = el.querySelector('img');
          if (img) {
            const src = img.getAttribute('src') || '';
            const alt = img.getAttribute('alt') || el.querySelector('figcaption')?.textContent || '';
            return `\n![${alt}](${src})\n`;
          }
        }
        if (tag === 'table') {
          const rows = Array.from(el.querySelectorAll('tr'));
          if (rows.length === 0) return '';
          let mdTable = '\n';
          rows.forEach((row, rowIdx) => {
            const cols = Array.from(row.querySelectorAll(':scope > th, :scope > td')).map((c) =>
              Array.from(c.childNodes).map(processNode).join('').replace(/\|/g, '\\|').trim()
            );
            mdTable += `| ${cols.join(' | ')} |\n`;
            if (rowIdx === 0) {
              mdTable += `| ${cols.map(() => '---').join(' | ')} |\n`;
            }
          });
          return mdTable + '\n';
        }

        return Array.from(el.childNodes).map(processNode).join('');
      }

      return '';
    };

    let md = Array.from(tempDiv.childNodes).map(processNode).join('');
    // Normalize newlines
    md = md.replace(/\n{3,}/g, '\n\n').trim();
    return md;
  };

  // Helper to ensure all raw links, "Xem thêm" references, and internal post mentions are properly formatted as markdown links
  const autoFormatLinksAndReferences = (markdown: string, existingPosts: BlogPost[]): string => {
    if (!markdown) return '';
    const lines = markdown.split('\n');
    return lines
      .map((line) => {
        let processed = line.replace(/\u00a0/g, ' ');

        // 1. Check if line has "Xem thêm" without markdown link (e.g. "> Xem thêm: Thịt Heo Làm Món Gì Ngon" or "> Xem thêm: angigio.com/slug")
        const xemThemMatch = processed.match(/^(\s*(?:>|💡)?\s*(?:Xem thêm|xem thêm)[:\s]+)(.+)$/i);
        if (xemThemMatch && !processed.includes('](') && !processed.includes('<a')) {
          const prefix = xemThemMatch[1].startsWith('>') ? '> Xem thêm: ' : 'Xem thêm: ';
          const query = xemThemMatch[2].trim();
          let foundPost: BlogPost | undefined;
          for (const p of existingPosts) {
            if (
              query.toLowerCase().includes(p.slug.toLowerCase()) ||
              query.toLowerCase().includes(p.title.toLowerCase().trim()) ||
              p.title.toLowerCase().includes(query.toLowerCase())
            ) {
              foundPost = p;
              break;
            }
          }
          if (foundPost) {
            return `${prefix}[${foundPost.title}](https://angigio.com/${foundPost.slug})`;
          }
        }

        // 2. Auto-link bare URLs outside existing markdown links
        const parts = processed.split(/(\[[^\]]+\]\([^)]+\))/g);
        processed = parts
          .map((part) => {
            if (part.startsWith('[') && part.includes('](')) return part;
            return part.replace(
              /\b(?:https?:\/\/angigio\.com\/|angigio\.com\/)([a-z0-9-]+)\b/gi,
              (full, slugPart) => {
                const target = existingPosts.find((p) => p.slug.toLowerCase() === slugPart.toLowerCase());
                const anchorText = target ? target.title : slugPart;
                return `[${anchorText}](https://angigio.com/${slugPart})`;
              }
            );
          })
          .join('');

        return processed;
      })
      .join('\n');
  };

  // Open New Post Form
  const handleOpenNewPost = () => {
    setEditingPostId(null);
    setTitle('');
    setSlug('');
    setExcerpt('');
    setCategory('Gợi Ý Thực Đơn');
    setCoverImage('/images/an-gi-cho-do-ngan.jpg');
    setTags('Món ngon, Bữa cơm gia đình, Đổi vị');
    setAuthorName('Đức Trần');
    setAuthorRole('Biên tập viên Ẩm thực • Hôm Nay Ăn Gì');
    setAuthorAvatar(DEFAULT_AUTHOR_AVATAR_URL);
    setPublishDate(new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }));
    setReadTime('6 phút đọc');
    setFeatured(true);
    setSeoTitle('');
    setSeoDescription('');
    setFocusKeyword('');
    setNoIndex(false);
    setViewMode('editor');
    setEditorSubTab('visual');
    setFloatingLink(null);
    setSelectedImageEl(null);
    setImageResizerRect(null);
    setIsEditingImageCaption(false);

    setTimeout(() => {
      if (editorRef.current) {
        editorRef.current.innerHTML = '<p>Bắt đầu viết nội dung bài viết của bạn tại đây...</p>';
      }
    }, 50);
  };

  // Open Edit Post Form
  const handleEditPost = (post: BlogPost) => {
    setEditingPostId(post.id || post.slug);
    setTitle(post.title);
    setSlug(post.slug);
    setExcerpt(post.excerpt);
    setCategory(post.category);
    setCoverImage(post.coverImage);
    setTags(Array.isArray(post.tags) ? post.tags.join(', ') : post.tags);
    const resolvedEditAuthor = resolveDisplayBlogAuthor(post.author, post.category);
    setAuthorName(resolvedEditAuthor.name);
    setAuthorRole(resolvedEditAuthor.role);
    setAuthorAvatar(resolvedEditAuthor.avatar || DEFAULT_AUTHOR_AVATAR_URL);
    setPublishDate(post.publishDate || new Date().toLocaleDateString('vi-VN'));
    setReadTime(post.readTime || '5 phút đọc');
    setFeatured(!!post.featured);
    setSeoTitle(post.seoTitle || '');
    setSeoDescription(post.seoDescription || '');
    setFocusKeyword(post.focusKeyword || '');
    setNoIndex(!!post.noIndex);
    setViewMode('editor');
    setEditorSubTab('visual');
    setFloatingLink(null);
    setSelectedImageEl(null);
    setImageResizerRect(null);
    setIsEditingImageCaption(false);

    const htmlContent = post.htmlContent || (post.content && /<[a-z][\s\S]*>/i.test(post.content) && !post.content.trim().startsWith('#') ? post.content : markdownToHtml(post.content || ''));
    const populateEditor = () => {
      if (editorRef.current) {
        editorRef.current.innerHTML = htmlContent;
        requestAnimationFrame(() => {
          normalizeLegacyEditorImages(editorRef.current);
          updateCounts();
        });
        updateCounts();
        return true;
      }
      return false;
    };

    if (!populateEditor()) {
      requestAnimationFrame(() => {
        if (!populateEditor()) {
          setTimeout(populateEditor, 40);
          setTimeout(populateEditor, 120);
          setTimeout(populateEditor, 250);
        }
      });
    }

    if ((post.isMetadataOnly || post.needsBodyRefresh || (!post.htmlContent && !post.content)) && (post.slug || post.id)) {
      getSinglePostFromFirestore(post.slug || post.id)
        .then((freshPost) => {
          if (!freshPost) return;
          setTitle(freshPost.title);
          setExcerpt(freshPost.excerpt);
          setCategory(freshPost.category);
          setCoverImage(freshPost.coverImage);
          setTags(Array.isArray(freshPost.tags) ? freshPost.tags.join(', ') : freshPost.tags);
          setSeoTitle(freshPost.seoTitle || '');
          setSeoDescription(freshPost.seoDescription || '');
          setFocusKeyword(freshPost.focusKeyword || '');
          setNoIndex(!!freshPost.noIndex);
          const freshHtml =
            freshPost.htmlContent ||
            (freshPost.content && /<[a-z][\s\S]*>/i.test(freshPost.content) && !freshPost.content.trim().startsWith('#')
              ? freshPost.content
              : markdownToHtml(freshPost.content || ''));
          if (freshHtml && editorRef.current) {
            editorRef.current.innerHTML = freshHtml;
            requestAnimationFrame(() => {
              normalizeLegacyEditorImages(editorRef.current);
              updateCounts();
            });
            updateCounts();
          }
        })
        .catch(() => {});
    }
  };

  // Handle quick-edit deep links from the WordPress-style AdminTopBar (?action=new, ?edit=<slug>, ?tab=inbox)
  const handledAdminQueryRef = useRef<string>('');
  useEffect(() => {
    if (!adminSession) return;

    const applyAdminQuery = () => {
      if (typeof window === 'undefined') return;
      const search = window.location.search || '';
      if (!search) {
        handledAdminQueryRef.current = '';
        return;
      }
      const params = new URLSearchParams(search);
      const action = params.get('action');
      const editSlug = params.get('edit');
      const tab = params.get('tab');

      if (handledAdminQueryRef.current === search) return;

      if (tab === 'inbox') {
        handledAdminQueryRef.current = search;
        setViewMode('inbox');
        return;
      }
      if (action === 'new') {
        handledAdminQueryRef.current = search;
        handleOpenNewPost();
        return;
      }
      if (editSlug) {
        const cleanEdit = editSlug.replace(/^\/+|\/+$/g, '').toLowerCase();
        const found = posts.find(
          (p) =>
            (p.slug && p.slug.toLowerCase() === cleanEdit) ||
            (p.id && String(p.id).toLowerCase() === cleanEdit)
        );
        if (found) {
          handledAdminQueryRef.current = search;
          handleEditPost(found);
          return;
        }
        // Wait until posts list has finished loading before giving up
        if (posts.length > 0 && !loading) {
          handledAdminQueryRef.current = search;
          setToastMessage({
            text: `Không tìm thấy bài viết "${editSlug}" để sửa nhanh.`,
            type: 'warning',
          });
        }
      }
    };

    applyAdminQuery();
    window.addEventListener('locationchange', applyAdminQuery);
    window.addEventListener('popstate', applyAdminQuery);
    return () => {
      window.removeEventListener('locationchange', applyAdminQuery);
      window.removeEventListener('popstate', applyAdminQuery);
    };
  }, [adminSession, posts, loading]);

  // Update live word & character counts
  const updateCounts = useCallback(() => {
    if (editorRef.current) {
      const text = editorRef.current.innerText || '';
      const words = text.trim() ? text.trim().split(/\s+/).filter(Boolean).length : 0;
      setEditorWordCount(words);
      setEditorCharCount(text.length);
    }
  }, []);

  // Map heading/block tag to font size level (1-7 scale used by browser execCommand)
  const getFontSizeForTag = (tag: string): string => {
    switch (tag) {
      case 'h1':
        return '6'; // 32px (H1)
      case 'h2':
        return '5'; // 24px (H2)
      case 'h3':
        return '4'; // 18-20px (H3)
      case 'h4':
        return '3'; // 16px (H4)
      case 'p':
        return '3'; // 16px (Normal paragraph)
      case 'blockquote':
        return '3'; // 16px
      case 'pre':
        return '2'; // 13px
      default:
        return '3';
    }
  };

  // Detect current block/heading format at cursor position
  const detectCurrentBlockFormat = useCallback(() => {
    if (typeof window === 'undefined') return;
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || !editorRef.current) return;

    // 1. Traverse upwards from anchorNode to editorRef container
    let node: Node | null = selection.anchorNode;
    let foundTag = 'p';

    while (node && node !== editorRef.current) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const tag = (node as HTMLElement).tagName.toLowerCase();
        if (['h1', 'h2', 'h3', 'h4', 'blockquote', 'pre', 'p'].includes(tag)) {
          foundTag = tag;
          break;
        }
      }
      node = node.parentNode;
    }

    if (foundTag === 'p') {
      try {
        const val = document.queryCommandValue('formatBlock');
        if (val) {
          const cleanVal = val.toLowerCase().replace(/[<>]/g, '');
          if (['h1', 'h2', 'h3', 'h4', 'blockquote', 'pre', 'p'].includes(cleanVal)) {
            foundTag = cleanVal;
          }
        }
      } catch {}
    }

    setCurrentBlockFormat(foundTag);

    // Sync font size to match heading size
    try {
      const fsVal = document.queryCommandValue('fontSize');
      if (fsVal && ['1', '2', '3', '4', '5', '6', '7'].includes(fsVal)) {
        setCurrentFontSize(fsVal);
      } else {
        setCurrentFontSize(getFontSizeForTag(foundTag));
      }
    } catch {
      setCurrentFontSize(getFontSizeForTag(foundTag));
    }
  }, []);

  // Format block change handler (H1, H2, H3, H4, Quote, Paragraph)
  const handleFormatBlockChange = (tag: string) => {
    setCurrentBlockFormat(tag);
    setCurrentFontSize(getFontSizeForTag(tag));

    if (!tag || !editorRef.current) return;
    editorRef.current.focus();
    try {
      document.execCommand('formatBlock', false, tag);
    } catch {
      document.execCommand('formatBlock', false, `<${tag}>`);
    }
    updateCounts();
    setTimeout(detectCurrentBlockFormat, 30);
  };

  // Sync modal state refs to protect selection during modal interactions
  useEffect(() => {
    isImagePickerOpenRef.current = isImagePickerOpen;
  }, [isImagePickerOpen]);

  useEffect(() => {
    isLinkModalOpenRef.current = isLinkModalOpen;
  }, [isLinkModalOpen]);

  useEffect(() => {
    isTableModalOpenRef.current = isTableModalOpen;
  }, [isTableModalOpen]);

  const INSERT_MARKER_ID = 'blog-editor-insert-marker';

  // Safely remove any existing insertion markers from editor DOM
  const removeInsertMarker = useCallback(() => {
    if (!editorRef.current) return;
    try {
      const markers = editorRef.current.querySelectorAll(`#${INSERT_MARKER_ID}, .blog-editor-marker`);
      markers.forEach((m) => {
        if (m.parentNode) {
          m.parentNode.removeChild(m);
        }
      });
    } catch (e) {
      console.warn('removeInsertMarker error:', e);
    }
  }, []);

  // Position caret directly into a target element (e.g. following paragraph)
  const setCursorToElement = useCallback((el: HTMLElement, atStart = true) => {
    if (!el || typeof window === 'undefined') return;
    try {
      const sel = window.getSelection();
      if (!sel) return;
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(atStart);
      sel.removeAllRanges();
      sel.addRange(range);
      savedSelectionRange.current = range.cloneRange();
      if (editorRef.current) {
        editorRef.current.focus({ preventScroll: true });
      }
    } catch (e) {
      console.warn('setCursorToElement failed:', e);
    }
  }, []);

  // Place a hidden DOM marker at the EXACT current cursor position before opening modal
  const placeInsertMarker = useCallback((): boolean => {
    if (!editorRef.current) return false;
    removeInsertMarker();

    let range: Range | null = null;
    const sel = window.getSelection();

    if (sel && sel.rangeCount > 0 && editorRef.current.contains(sel.getRangeAt(0).commonAncestorContainer)) {
      range = sel.getRangeAt(0).cloneRange();
    } else if (savedSelectionRange.current && editorRef.current.contains(savedSelectionRange.current.commonAncestorContainer)) {
      range = savedSelectionRange.current.cloneRange();
    }

    const marker = document.createElement('span');
    marker.id = INSERT_MARKER_ID;
    marker.className = 'blog-editor-marker hidden';
    marker.style.display = 'none';
    marker.setAttribute('data-insert-marker', 'true');

    if (range) {
      try {
        range.deleteContents();
        range.insertNode(marker);

        const afterRange = document.createRange();
        afterRange.setStartAfter(marker);
        afterRange.collapse(true);
        savedSelectionRange.current = afterRange.cloneRange();
        return true;
      } catch (e) {
        console.warn('Could not insert marker into range:', e);
      }
    }

    // Fallback: If no valid selection range, place marker at the end of the last block so it never jumps to the top
    try {
      const lastChild = editorRef.current.lastElementChild;
      if (lastChild && lastChild.nodeName.toLowerCase() === 'p') {
        lastChild.appendChild(marker);
      } else {
        editorRef.current.appendChild(marker);
      }
      return true;
    } catch (e) {
      console.warn('Fallback marker placement failed:', e);
      return false;
    }
  }, [removeInsertMarker]);

  // Insert a block element (image figure, table, callout) exactly at the marker or cursor
  const insertBlockAtMarkerOrSelection = useCallback(
    (blockHtml: string): HTMLElement | null => {
      if (!editorRef.current) return null;

      isRestoringSelection.current = true;

      try {
        // 1. Look for existing marker in editorRef
        let marker = editorRef.current.querySelector(`#${INSERT_MARKER_ID}`) as HTMLElement | null;

        // 2. If marker not found, attempt to place one now
        if (!marker) {
          placeInsertMarker();
          marker = editorRef.current.querySelector(`#${INSERT_MARKER_ID}`) as HTMLElement | null;
        }

        // 3. Create DOM nodes from HTML
        const template = document.createElement('template');
        template.innerHTML = blockHtml.trim();
        const fragment = template.content;
        const insertedRoot = fragment.firstElementChild as HTMLElement;

        if (!insertedRoot) {
          removeInsertMarker();
          return null;
        }

        // Paragraph to follow the inserted block so user can continue writing
        const nextParagraph = document.createElement('p');
        nextParagraph.innerHTML = '<br/>';

        if (marker && marker.parentNode && editorRef.current.contains(marker)) {
          // Find the direct child block of editorRef that contains this marker
          let blockNode: Node = marker;
          while (blockNode.parentNode && blockNode.parentNode !== editorRef.current) {
            blockNode = blockNode.parentNode;
          }

          if (blockNode.parentNode === editorRef.current) {
            const textContent = blockNode.textContent?.trim() || '';
            const isBlockP = blockNode.nodeName.toLowerCase() === 'p';
            const isEmptyP = isBlockP && (textContent === '' || textContent.length === 0);

            if (isEmptyP) {
              // Replace empty paragraph with our block + nextParagraph
              editorRef.current.insertBefore(fragment, blockNode);
              editorRef.current.insertBefore(nextParagraph, blockNode);
              blockNode.parentNode.removeChild(blockNode);
              setCursorToElement(nextParagraph, true);
            } else if (isBlockP) {
              // Check if there is text before and after the marker inside the paragraph
              const rangeBefore = document.createRange();
              rangeBefore.setStart(blockNode, 0);
              rangeBefore.setEndBefore(marker);

              const rangeAfter = document.createRange();
              rangeAfter.setStartAfter(marker);
              rangeAfter.setEnd(blockNode, blockNode.childNodes.length);

              const afterContent = rangeAfter.cloneContents();
              const hasAfterText = (afterContent.textContent?.trim().length || 0) > 0;
              const hasAfterElements = Boolean(afterContent.querySelector('img, a, b, strong, span, em'));

              if (hasAfterText || hasAfterElements) {
                // Split the paragraph at the cursor position
                const afterP = document.createElement('p');
                afterP.appendChild(afterContent);
                rangeAfter.deleteContents();

                if (blockNode.nextSibling) {
                  editorRef.current.insertBefore(fragment, blockNode.nextSibling);
                  editorRef.current.insertBefore(afterP, blockNode.nextSibling);
                } else {
                  editorRef.current.appendChild(fragment);
                  editorRef.current.appendChild(afterP);
                }
                setCursorToElement(afterP, true);
              } else {
                // Marker is at end of paragraph: insert right after it
                if (blockNode.nextSibling) {
                  editorRef.current.insertBefore(fragment, blockNode.nextSibling);
                  editorRef.current.insertBefore(nextParagraph, blockNode.nextSibling);
                } else {
                  editorRef.current.appendChild(fragment);
                  editorRef.current.appendChild(nextParagraph);
                }
                setCursorToElement(nextParagraph, true);
              }
            } else {
              // If inside a heading (h1-h6), blockquote, table, etc.: insert right after
              if (blockNode.nextSibling) {
                editorRef.current.insertBefore(fragment, blockNode.nextSibling);
                editorRef.current.insertBefore(nextParagraph, blockNode.nextSibling);
              } else {
                editorRef.current.appendChild(fragment);
                editorRef.current.appendChild(nextParagraph);
              }
              setCursorToElement(nextParagraph, true);
            }
          } else {
            // Fallback: directly adjacent to marker
            if (marker.nextSibling) {
              editorRef.current.insertBefore(fragment, marker.nextSibling);
              editorRef.current.insertBefore(nextParagraph, marker.nextSibling);
            } else {
              editorRef.current.appendChild(fragment);
              editorRef.current.appendChild(nextParagraph);
            }
            setCursorToElement(nextParagraph, true);
          }
        } else {
          // Fallback: append at the end of the editor
          editorRef.current.appendChild(fragment);
          editorRef.current.appendChild(nextParagraph);
          setCursorToElement(nextParagraph, true);
        }

        removeInsertMarker();

        // Smoothly ensure inserted element is in comfortable view without jumping to top
        try {
          insertedRoot.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } catch {}

        updateCounts();
        return insertedRoot;
      } finally {
        setTimeout(() => {
          isRestoringSelection.current = false;
        }, 150);
      }
    },
    [placeInsertMarker, removeInsertMarker, setCursorToElement, updateCounts]
  );

  // Close image picker and ensure any temporary marker is removed
  const closeImagePicker = useCallback(() => {
    setIsImagePickerOpen(false);
    removeInsertMarker();
  }, [removeInsertMarker]);

  // Save current cursor / selection range inside the editor
  const saveCurrentSelection = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (isRestoringSelection.current) return;
    if (isImagePickerOpenRef.current || isLinkModalOpenRef.current || isTableModalOpenRef.current) return;

    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current) {
      const range = sel.getRangeAt(0);
      if (editorRef.current.contains(range.commonAncestorContainer)) {
        savedSelectionRange.current = range.cloneRange();
      }
    }
  }, []);

  // Restore selection back to editorRef at the exact saved range (preventing jumping to top)
  const restoreSelectionToEditor = useCallback((): Range | null => {
    if (!editorRef.current) return null;
    isRestoringSelection.current = true;
    try {
      const sel = window.getSelection();
      let targetRange = savedSelectionRange.current;

      // Ensure targetRange is valid and within editor
      if (!targetRange || !editorRef.current.contains(targetRange.commonAncestorContainer)) {
        if (sel && sel.rangeCount > 0 && editorRef.current.contains(sel.getRangeAt(0).commonAncestorContainer)) {
          targetRange = sel.getRangeAt(0).cloneRange();
        } else {
          // Fallback: place caret at the END of editor instead of top (offset 0)
          targetRange = document.createRange();
          targetRange.selectNodeContents(editorRef.current);
          targetRange.collapse(false);
        }
      }

      if (sel && targetRange) {
        sel.removeAllRanges();
        sel.addRange(targetRange);
      }
      editorRef.current.focus({ preventScroll: true });
      return targetRange;
    } finally {
      setTimeout(() => {
        isRestoringSelection.current = false;
      }, 100);
    }
  }, []);

  // Sync toolbar with cursor position whenever user clicks, types, or moves cursor
  useEffect(() => {
    if (viewMode !== 'editor' || editorSubTab !== 'visual') return;
    const handleSelectionChange = () => {
      if (isRestoringSelection.current) return;
      if (isImagePickerOpenRef.current || isLinkModalOpenRef.current || isTableModalOpenRef.current) return;

      const selection = window.getSelection();
      if (!selection || !editorRef.current) return;
      if (editorRef.current.contains(selection.anchorNode)) {
        detectCurrentBlockFormat();
        saveCurrentSelection();
      }
    };
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, [viewMode, editorSubTab, detectCurrentBlockFormat, saveCurrentSelection]);

  // Execute formatting command in document
  const execCmd = (cmd: string, val: string | undefined = undefined) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    document.execCommand(cmd, false, val);
    updateCounts();
  };

  // Font Size formatter
  const handleApplyFontSize = (sizeVal: string) => {
    if (!sizeVal) return;
    setCurrentFontSize(sizeVal);
    execCmd('fontSize', sizeVal);
  };

  // Text Color formatter
  const handleApplyTextColor = (color: string) => {
    execCmd('foreColor', color);
    setIsTextColorPickerOpen(false);
  };

  // Background Highlight formatter
  const handleApplyBgColor = (color: string) => {
    execCmd('hiliteColor', color);
    setIsBgColorPickerOpen(false);
  };

  // Clear / Remove formatting
  const handleRemoveFormat = () => {
    execCmd('removeFormat');
    showToast('Đã xóa định dạng văn bản đã chọn');
  };

  // Quick Unlink from Toolbar
  const handleToolbarUnlink = () => {
    execCmd('unlink');
    showToast('Đã gỡ bỏ liên kết!');
  };

  // Compute proportional percentage width of an image relative to the editor canvas
  const getImageWidthMeta = useCallback((img: HTMLImageElement, renderedWidth?: number) => {
    const parentFigure = img.closest('figure') as HTMLElement | null;
    const figW = parentFigure?.style.width?.trim() || '';
    const imgW = img.style.width?.trim() || '';

    if (figW.endsWith('%')) {
      const pct = Math.max(15, Math.min(100, Math.round(parseFloat(figW) || 100)));
      return { percent: pct, isAuto: false };
    }
    if (imgW.endsWith('%') && (!parentFigure || !figW)) {
      const pct = Math.max(15, Math.min(100, Math.round(parseFloat(imgW) || 100)));
      return { percent: pct, isAuto: false };
    }

    const containerWidth = editorRef.current?.clientWidth || 700;
    const actualWidth = renderedWidth ?? img.getBoundingClientRect().width;
    const pct = Math.max(15, Math.min(100, Math.round((actualWidth / containerWidth) * 100)));
    const isAuto =
      img.getAttribute('data-size-mode') === 'auto' ||
      (!figW &&
        (!imgW || imgW === 'auto') &&
        !IMAGE_CONFLICT_CLASSES.some((c) => c !== 'w-full' && c !== 'max-w-full' && img.classList.contains(c)) &&
        !img.hasAttribute('width'));
    return { percent: pct, isAuto };
  }, []);

  // Apply proportional percentage width so Admin and public Frontend match 1:1
  const applyImagePercentSize = useCallback((percent: number | 'auto', targetImg?: HTMLImageElement | null) => {
    const img = targetImg || selectedImageEl;
    if (!img) return;
    applyImageWidthPercent(img, percent);
  }, [selectedImageEl]);

  // Sync image resizer overlay bounding box with selected image
  const updateResizerRect = useCallback((targetImg?: HTMLImageElement | null) => {
    const img = targetImg !== undefined ? targetImg : selectedImageEl;
    if (!img || !editorSheetRef.current || !img.isConnected) {
      setImageResizerRect(null);
      return;
    }
    const imgRect = img.getBoundingClientRect();
    const sheetRect = editorSheetRef.current.getBoundingClientRect();
    const { percent, isAuto } = getImageWidthMeta(img, imgRect.width);
    setImageResizerRect({
      top: imgRect.top - sheetRect.top,
      left: imgRect.left - sheetRect.left,
      width: imgRect.width,
      height: imgRect.height,
      percent,
      isAuto,
    });
  }, [selectedImageEl, getImageWidthMeta]);

  // Keep resizer overlay aligned on window resize, scroll, or content change
  useEffect(() => {
    if (!selectedImageEl) return;
    const handleSync = () => updateResizerRect(selectedImageEl);
    window.addEventListener('resize', handleSync);
    window.addEventListener('scroll', handleSync, true);
    return () => {
      window.removeEventListener('resize', handleSync);
      window.removeEventListener('scroll', handleSync, true);
    };
  }, [selectedImageEl, updateResizerRect]);

  // Handle selecting an image inside editor
  const handleSelectImage = useCallback((imgEl: HTMLImageElement) => {
    setSelectedImageEl(imgEl);
    setFloatingLink(null);
    setIsEditingLinkInline(false);
    setIsEditingLinkText(false);

    // Determine current caption
    const parentFigure = imgEl.closest('figure');
    const figcaption = parentFigure?.querySelector('figcaption');
    setImageCaptionVal(figcaption?.textContent || imgEl.getAttribute('alt') || '');
    setIsEditingImageCaption(false);

    // Determine current alignment
    if (parentFigure?.classList.contains('align-left') || parentFigure?.style.float === 'left' || imgEl.style.float === 'left') {
      setImageAlignment('left');
    } else if (parentFigure?.classList.contains('align-right') || parentFigure?.style.float === 'right' || imgEl.style.float === 'right') {
      setImageAlignment('right');
    } else {
      setImageAlignment('center');
    }

    // Sync rect
    updateResizerRect(imgEl);
  }, [updateResizerRect]);

  // Drag-to-resize handler for corners and edges (saves proportional % width)
  const handleResizeStart = (
    e: React.PointerEvent<HTMLDivElement> | React.MouseEvent<HTMLDivElement>,
    handle: 'se' | 'sw' | 'ne' | 'nw' | 'e' | 'w'
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (!selectedImageEl || !editorSheetRef.current) return;

    const startX = e.clientX;
    const startWidth = selectedImageEl.getBoundingClientRect().width || selectedImageEl.offsetWidth;
    const containerWidth = editorRef.current?.clientWidth || 700;
    const parentFigure = selectedImageEl.closest('figure') as HTMLElement | null;
    const computedFloat = window.getComputedStyle(parentFigure || selectedImageEl).float;
    const isFloated =
      parentFigure?.classList.contains('align-left') ||
      parentFigure?.classList.contains('align-right') ||
      parentFigure?.style.float === 'left' ||
      parentFigure?.style.float === 'right' ||
      selectedImageEl.style.float === 'left' ||
      selectedImageEl.style.float === 'right' ||
      computedFloat === 'left' ||
      computedFloat === 'right';
    const isCentered = imageAlignment === 'center' && !isFloated;

    setIsResizingImage(true);

    const onPointerMove = (moveEvent: PointerEvent | MouseEvent) => {
      moveEvent.preventDefault();
      const currentX = moveEvent.clientX;
      const rawDelta =
        handle === 'se' || handle === 'ne' || handle === 'e'
          ? currentX - startX
          : startX - currentX;

      // Centered images shrink/grow equally from both sides, so double delta tracks cursor 1:1
      const effectiveDelta = isCentered ? rawDelta * 2 : rawDelta;
      const minPx = Math.round(containerWidth * 0.15);
      const newWidthPx = Math.max(minPx, Math.min(containerWidth, Math.round(startWidth + effectiveDelta)));
      const newPercent = Math.max(15, Math.min(100, Math.round((newWidthPx / containerWidth) * 100)));

      applyImagePercentSize(newPercent, selectedImageEl);

      // Update overlay box immediately so handles follow cursor
      const imgRect = selectedImageEl.getBoundingClientRect();
      const sheetRect = editorSheetRef.current?.getBoundingClientRect();
      if (sheetRect) {
        setImageResizerRect({
          top: imgRect.top - sheetRect.top,
          left: imgRect.left - sheetRect.left,
          width: imgRect.width,
          height: imgRect.height,
          percent: newPercent,
          isAuto: false,
        });
      }
    };

    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('mousemove', onPointerMove);
      window.removeEventListener('mouseup', onPointerUp);
      setIsResizingImage(false);

      requestAnimationFrame(() => updateResizerRect(selectedImageEl));
      updateCounts();
      saveCurrentSelection();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('mousemove', onPointerMove, { passive: false });
    window.addEventListener('mouseup', onPointerUp);
  };

  // Preset size applier (100%, 85%, 75%, 50%, 33%, auto)
  const handleApplyImagePreset = (preset: '100%' | '85%' | '75%' | '50%' | '33%' | 'auto') => {
    if (!selectedImageEl) return;

    const targetValue = preset === 'auto' ? 'auto' : parseInt(preset, 10);
    applyImagePercentSize(targetValue, selectedImageEl);

    requestAnimationFrame(() => {
      updateResizerRect(selectedImageEl);
      updateCounts();
      saveCurrentSelection();
    });
    showToast(`Đã đổi kích thước ảnh thành ${preset === 'auto' ? 'Tự động (Gốc)' : preset}!`, 'success');
  };

  // Image alignment applier (left, center, right)
  const handleApplyImageAlignment = (align: 'left' | 'center' | 'right') => {
    if (!selectedImageEl) return;

    setImageAlignment(align);
    const parentFigure = selectedImageEl.closest('figure') as HTMLElement | null;
    const currentMeta = getImageWidthMeta(selectedImageEl);

    if (parentFigure) {
      parentFigure.classList.remove('align-left', 'align-center', 'align-right');
      parentFigure.classList.add(`align-${align}`);

      if (align === 'left') {
        parentFigure.style.float = 'left';
        parentFigure.style.margin = '0.5rem 1.5rem 1rem 0';
        parentFigure.style.textAlign = 'left';
        if (currentMeta.isAuto || currentMeta.percent >= 85) {
          applyImagePercentSize(50, selectedImageEl);
        }
        selectedImageEl.style.display = 'block';
        selectedImageEl.style.margin = '0';
      } else if (align === 'right') {
        parentFigure.style.float = 'right';
        parentFigure.style.margin = '0.5rem 0 1rem 1.5rem';
        parentFigure.style.textAlign = 'right';
        if (currentMeta.isAuto || currentMeta.percent >= 85) {
          applyImagePercentSize(50, selectedImageEl);
        }
        selectedImageEl.style.display = 'block';
        selectedImageEl.style.margin = '0';
      } else {
        parentFigure.style.float = 'none';
        parentFigure.style.margin = '1.5rem auto';
        parentFigure.style.textAlign = 'center';
        selectedImageEl.style.display = 'block';
        selectedImageEl.style.margin = '0 auto';
      }
    } else {
      if (align === 'left') {
        selectedImageEl.style.float = 'left';
        selectedImageEl.style.margin = '0.5rem 1.5rem 1rem 0';
        selectedImageEl.style.display = 'block';
        if (currentMeta.isAuto || currentMeta.percent >= 85) {
          applyImagePercentSize(50, selectedImageEl);
        }
      } else if (align === 'right') {
        selectedImageEl.style.float = 'right';
        selectedImageEl.style.margin = '0.5rem 0 1rem 1.5rem';
        selectedImageEl.style.display = 'block';
        if (currentMeta.isAuto || currentMeta.percent >= 85) {
          applyImagePercentSize(50, selectedImageEl);
        }
      } else {
        selectedImageEl.style.float = 'none';
        selectedImageEl.style.margin = '1.5rem auto';
        selectedImageEl.style.display = 'block';
      }
    }

    requestAnimationFrame(() => {
      updateResizerRect(selectedImageEl);
      updateCounts();
      saveCurrentSelection();
    });
  };

  // Save caption for selected image
  const handleSaveImageCaption = () => {
    if (!selectedImageEl) return;
    const cleanCaption = imageCaptionVal.trim();
    let parentFigure = selectedImageEl.closest('figure');

    if (!parentFigure) {
      const currentMeta = getImageWidthMeta(selectedImageEl);
      parentFigure = document.createElement('figure');
      parentFigure.className = 'my-6 text-center align-center';
      parentFigure.style.margin = '1.5rem auto';
      parentFigure.style.textAlign = 'center';
      parentFigure.style.maxWidth = '100%';
      selectedImageEl.parentNode?.insertBefore(parentFigure, selectedImageEl);
      parentFigure.appendChild(selectedImageEl);
      if (!currentMeta.isAuto) {
        applyImagePercentSize(currentMeta.percent, selectedImageEl);
      }
    }

    let figcaption = parentFigure.querySelector('figcaption');
    if (cleanCaption) {
      if (!figcaption) {
        figcaption = document.createElement('figcaption');
        figcaption.className = 'text-xs text-stone-500 mt-2 italic font-medium';
        parentFigure.appendChild(figcaption);
      }
      figcaption.textContent = cleanCaption;
      selectedImageEl.setAttribute('alt', cleanCaption);
    } else if (figcaption) {
      figcaption.remove();
    }

    setIsEditingImageCaption(false);
    updateResizerRect(selectedImageEl);
    updateCounts();
    saveCurrentSelection();
    showToast('Đã cập nhật chú thích ảnh!', 'success');
  };

  // Delete selected image
  const handleDeleteSelectedImage = useCallback(() => {
    if (!selectedImageEl) return;
    const parentFigure = selectedImageEl.closest('figure');
    if (parentFigure && parentFigure.parentNode) {
      parentFigure.remove();
    } else if (selectedImageEl.parentNode) {
      selectedImageEl.remove();
    }
    setSelectedImageEl(null);
    setImageResizerRect(null);
    setIsEditingImageCaption(false);
    updateCounts();
    saveCurrentSelection();
    showToast('Đã xóa ảnh khỏi bài viết!', 'success');
  }, [selectedImageEl, saveCurrentSelection, updateCounts]);

  // Keyboard shortcut: Escape to deselect, Delete / Backspace to remove selected image (if not typing in input)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!selectedImageEl) return;
      const activeEl = document.activeElement;
      const isTyping = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA');

      if (e.key === 'Escape') {
        setSelectedImageEl(null);
        setImageResizerRect(null);
        setIsEditingImageCaption(false);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && !isTyping) {
        e.preventDefault();
        handleDeleteSelectedImage();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedImageEl, handleDeleteSelectedImage]);

  // Handle click on links and images inside editor
  const handleEditorClick = (e: React.MouseEvent<HTMLDivElement>) => {
    updateCounts();
    detectCurrentBlockFormat();
    const target = e.target as HTMLElement;

    // 1. Detect if clicked on an image
    const imgEl = target.closest('img') as HTMLImageElement | null;
    if (imgEl && editorRef.current?.contains(imgEl)) {
      e.preventDefault();
      handleSelectImage(imgEl);
      return;
    }

    // 2. Detect if clicked on a link
    const linkEl = target.closest('a');
    if (linkEl && editorRef.current?.contains(linkEl)) {
      e.preventDefault();
      e.stopPropagation();

      const rect = linkEl.getBoundingClientRect();
      const editorRect = editorRef.current.getBoundingClientRect();

      // Ensure floating toolbar stays within visible area and does not cause scroll jump
      const showBelow = rect.bottom + 65 < window.innerHeight;
      const topPos = showBelow
        ? rect.bottom - editorRect.top + editorRef.current.scrollTop + 8
        : rect.top - editorRect.top + editorRef.current.scrollTop - 44;

      setFloatingLink({
        targetEl: linkEl as HTMLAnchorElement,
        url: linkEl.getAttribute('href') || '',
        text: linkEl.textContent || '',
        top: Math.max(8, topPos),
        left: Math.max(10, Math.min(rect.left - editorRect.left, editorRect.width - 320)),
      });
      setIsEditingLinkInline(false);
      setIsEditingLinkText(false);
      setEditingLinkUrl(linkEl.getAttribute('href') || '');
      setEditingLinkTextVal(linkEl.textContent || '');

      // Deselect image
      setSelectedImageEl(null);
      setImageResizerRect(null);
      setIsEditingImageCaption(false);
      return;
    }

    // 3. Clicked elsewhere: dismiss floating link & image resizer (unless clicked inside resizer handles or toolbar)
    setFloatingLink(null);
    setIsEditingLinkInline(false);
    setIsEditingLinkText(false);
    setIsTextColorPickerOpen(false);
    setIsBgColorPickerOpen(false);

    if (!target.closest('.image-resizer-overlay') && !target.closest('.image-resizer-toolbar')) {
      setSelectedImageEl(null);
      setImageResizerRect(null);
      setIsEditingImageCaption(false);
    }
  };

  // Remove the currently selected link (Unlink without jumping or moving the editor)
  const handleRemoveFloatingLink = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!floatingLink?.targetEl) return;

    const el = floatingLink.targetEl;
    const parent = el.parentNode;
    if (parent) {
      while (el.firstChild) {
        parent.insertBefore(el.firstChild, el);
      }
      parent.removeChild(el);
    }
    setFloatingLink(null);
    setIsEditingLinkInline(false);
    updateCounts();
    showToast('Đã gỡ bỏ liên kết thành công (giữ nguyên chữ)!', 'success');
  };

  // Update target URL of floating link
  const handleSaveFloatingLinkUrl = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!floatingLink?.targetEl || !editingLinkUrl.trim()) return;

    floatingLink.targetEl.setAttribute('href', editingLinkUrl.trim());
    setFloatingLink(null);
    setIsEditingLinkInline(false);
    showToast('Đã cập nhật liên kết!', 'success');
  };

  // Update anchor text of floating link
  const handleSaveFloatingLinkText = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!floatingLink?.targetEl || !editingLinkTextVal.trim()) return;

    floatingLink.targetEl.textContent = editingLinkTextVal.trim();
    setFloatingLink(null);
    setIsEditingLinkText(false);
    updateCounts();
    showToast('Đã đổi chữ hiển thị của link thành công!', 'success');
  };

  // Add space after link if glued to text
  const handleAddSpaceAfterFloatingLink = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!floatingLink?.targetEl) return;

    floatingLink.targetEl.after(document.createTextNode(' '));
    updateCounts();
    setFloatingLink(null);
    showToast('Đã tách khoảng cách giữa link và chữ sau!', 'success');
  };

  // Open Link Modal with captured selection
  const handleOpenLinkModal = () => {
    let selectedText = '';
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current) {
      const range = sel.getRangeAt(0);
      if (editorRef.current.contains(range.commonAncestorContainer)) {
        savedSelectionRange.current = range.cloneRange();
        selectedText = sel.toString().trim();
      } else {
        savedSelectionRange.current = null;
      }
    } else {
      savedSelectionRange.current = null;
    }

    setLinkModalText(selectedText);
    setLinkModalUrl('');
    setLinkSearchQuery('');
    setIsLinkModalOpen(true);
  };

  // Insert Link from Toolbar Modal
  const handleInsertLink = () => {
    let href = linkModalUrl.trim();
    if (!href) {
      showToast('Vui lòng nhập địa chỉ URL hoặc chọn bài viết gợi ý', 'warning');
      return;
    }

    // Auto-fix URL format if not absolute or domain-relative
    if (!href.startsWith('http://') && !href.startsWith('https://') && !href.startsWith('/')) {
      href = 'https://' + href;
    }

    // Determine readable anchor text
    let text = linkModalText.trim();
    if (!text) {
      const slugCandidate = href.split('/').filter(Boolean).pop()?.toLowerCase();
      const matched = posts.find(
        (p) => p.slug?.toLowerCase() === slugCandidate || href.includes(p.slug)
      );
      if (matched) {
        text = matched.title;
      } else if (slugCandidate) {
        text = slugCandidate.replace(/[-_]/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
      } else {
        text = href;
      }
    }

    // Capture scroll position before inserting link
    const savedWindowScrollY = window.scrollY || document.documentElement.scrollTop;
    const savedEditorScrollTop = editorRef.current?.scrollTop || 0;

    if (editorRef.current) {
      editorRef.current.focus({ preventScroll: true });

      let targetRange = savedSelectionRange.current;
      const sel = window.getSelection();

      // Ensure targetRange is valid and located within editor
      if (!targetRange || !editorRef.current.contains(targetRange.commonAncestorContainer)) {
        if (sel && sel.rangeCount > 0 && editorRef.current.contains(sel.getRangeAt(0).commonAncestorContainer)) {
          targetRange = sel.getRangeAt(0);
        } else {
          // Default to end of editor
          targetRange = document.createRange();
          targetRange.selectNodeContents(editorRef.current);
          targetRange.collapse(false);
        }
      }

      // Create anchor element directly with full attributes & high-contrast styling
      const anchor = document.createElement('a');
      anchor.setAttribute('href', href);
      anchor.className = 'text-orange-600 underline font-semibold hover:text-orange-700 cursor-pointer';
      anchor.textContent = text;

      // Delete whatever was selected and insert anchor
      targetRange.deleteContents();
      targetRange.insertNode(anchor);

      // Add space text node after anchor
      const spaceNode = document.createTextNode(' ');
      anchor.after(spaceNode);

      // Move caret after the space
      const newRange = document.createRange();
      newRange.setStartAfter(spaceNode);
      newRange.collapse(true);
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(newRange);
      }

      updateCounts();
    }

    setIsLinkModalOpen(false);
    setLinkModalUrl('');
    setLinkModalText('');
    savedSelectionRange.current = null;

    // Restore exact scroll position
    window.scrollTo({ top: savedWindowScrollY, behavior: 'instant' });
    if (editorRef.current) {
      editorRef.current.scrollTop = savedEditorScrollTop;
    }
    requestAnimationFrame(() => {
      window.scrollTo({ top: savedWindowScrollY, behavior: 'instant' });
      if (editorRef.current) {
        editorRef.current.scrollTop = savedEditorScrollTop;
      }
    });

    showToast(`Đã chèn liên kết "${text}" thành công!`, 'success');
  };

  // Insert Image from Library / URL
  const handleInsertImage = (imgUrl: string, captionText: string = '') => {
    if (!imgUrl.trim()) return;

    if (editorRef.current) {
      const altText = captionText || title || 'Hình ảnh món ăn';
      const finalCaption = (captionText || imageCaption || '').trim();
      const figureHtml = `
        <figure class="my-6 text-center align-center" style="width: 75%; max-width: 100%; margin: 1.5rem auto; text-align: center;">
          <img src="${imgUrl}" alt="${altText}" class="mx-auto rounded-xl shadow-xs border border-stone-200" style="width: 100%; max-width: 100%; height: auto; display: block; margin: 0 auto;" />
          ${finalCaption ? `<figcaption class="text-xs text-stone-500 mt-2 italic font-medium">${finalCaption}</figcaption>` : ''}
        </figure>
      `;

      insertBlockAtMarkerOrSelection(figureHtml);
    }

    closeImagePicker();
    setCustomImageUrl('');
    setImageCaption('');

    showToast('Đã chèn ảnh vào đúng vị trí trong bài viết!', 'success');
  };

  // Immediately apply and persist coverImage to server & Firestore if editing an existing or titled post
  const applyAndSaveCoverImage = async (newCoverUrl: string, toastText?: string) => {
    const cleanUrl = newCoverUrl.trim();
    if (!cleanUrl) return;
    setCoverImage(cleanUrl);

    const currentTitle = title.trim();
    if (!currentTitle && !editingPostId) {
      if (toastText) showToast(toastText, 'success');
      return;
    }

    const cleanSlug = slug.trim()
      ? generateSlug(slug)
      : currentTitle
      ? generateSlug(currentTitle)
      : editingPostId || '';
    if (!cleanSlug) {
      if (toastText) showToast(toastText, 'success');
      return;
    }

    const oldSlug = editingPostId && editingPostId !== cleanSlug ? editingPostId : undefined;
    normalizeLegacyEditorImages(editorRef.current);
    let currentHtml = editorRef.current?.innerHTML || '';
    currentHtml = currentHtml.replace(/<span[^>]*id="blog-editor-insert-marker"[^>]*><\/span>/gi, '');
    currentHtml = currentHtml.replace(/<span[^>]*class="[^"]*blog-editor-marker[^"]*"[^>]*><\/span>/gi, '');
    const markdownContent = htmlToMarkdown(currentHtml);

    const existingTarget = posts.find(
      (p) => p.slug === cleanSlug || p.id === cleanSlug || (oldSlug && (p.slug === oldSlug || p.id === oldSlug))
    );
    const nextRevision = Math.max(Number(existingTarget?.revision || 0) + 1, 1);

    const postPayload: BlogPost = {
      id: cleanSlug,
      slug: cleanSlug,
      title: currentTitle || 'Bài viết ẩm thực',
      excerpt: excerpt.trim() || currentTitle,
      coverImage: cleanUrl,
      category: category || 'Gợi Ý Thực Đơn',
      tags: (typeof tags === 'string' ? tags : '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      author: {
        name: authorName.trim() || 'Đức Trần',
        role: authorRole.trim() || 'Biên tập viên Ẩm thực • Hôm Nay Ăn Gì',
        avatar: authorAvatar.trim() || DEFAULT_AUTHOR_AVATAR_URL,
      },
      publishDate:
        publishDate.trim() ||
        new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }),
      readTime: readTime.trim() || '6 phút đọc',
      featured: !!featured,
      content: markdownContent,
      htmlContent: currentHtml,
      updatedAt: new Date().toISOString(),
      revision: nextRevision,
      adminSaved: true,
      seoTitle: seoTitle.trim() || undefined,
      seoDescription: seoDescription.trim() || undefined,
      focusKeyword: focusKeyword.trim() || undefined,
      noIndex: !!noIndex,
    };

    // 1. Update localStorage & memory immediately
    try {
      const existingCustomStr = localStorage.getItem(LOCAL_STORAGE_CUSTOM_POSTS);
      let customList: BlogPost[] = existingCustomStr ? JSON.parse(existingCustomStr) : [];
      customList = customList.filter((p) => {
        const s = (p.slug || '').toLowerCase().trim();
        const id = (p.id || '').toLowerCase().trim();
        if (oldSlug && (s === oldSlug || id === oldSlug)) return false;
        if (s === cleanSlug || id === cleanSlug) return false;
        return true;
      });
      customList.unshift(postPayload);
      localStorage.setItem(LOCAL_STORAGE_CUSTOM_POSTS, JSON.stringify(customList));
      if (typeof window !== 'undefined') {
        (window as any).__INITIAL_CUSTOM_POSTS__ = customList;
      }
      setPosts((prev) =>
        prev.map((p) =>
          p.slug === cleanSlug || p.id === cleanSlug || (oldSlug && (p.slug === oldSlug || p.id === oldSlug))
            ? postPayload
            : p
        )
      );
      window.dispatchEvent(new Event('custom-posts-updated'));
    } catch {}

    // 2. Persist to server API & Firestore in background so all other devices see the new cover image immediately
    try {
      await fetch('/api/admin/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...postPayload, oldSlug }),
      });
    } catch {}
    savePostToFirestore(postPayload, oldSlug).catch(() => {});

    showToast(
      toastText || 'Đã đổi và tự động lưu ảnh đại diện mới lên máy chủ!',
      'success'
    );
  };

  // Upload image handler with browser-side SEO compression (50-60KB) & direct Cloud Firestore storage
  const handleUploadFile = async (file: File, autoSetCover = false) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Vui lòng chọn tệp hình ảnh hợp lệ (PNG, JPG, WebP)');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setUploadError('Dung lượng ảnh vượt quá 25MB. Vui lòng chọn ảnh nhỏ hơn.');
      return;
    }

    setIsUploadingImage(true);
    setUploadError(null);
    setUploadedResult(null);

    const compressImageToSeoTarget = (
      inputFile: File
    ): Promise<{
      dataUrl: string;
      base64: string;
      mimeType: 'image/jpeg';
      width: number;
      height: number;
      byteSize: number;
    }> => {
      return new Promise((resolve, reject) => {
        const objectUrl = URL.createObjectURL(inputFile);
        const img = new Image();

        const cleanup = () => {
          try {
            URL.revokeObjectURL(objectUrl);
          } catch {}
        };

        img.onerror = () => {
          cleanup();
          reject(new Error('Không thể giải mã hình ảnh.'));
        };

        img.onload = () => {
          try {
            const natW = img.naturalWidth || img.width || 680;
            const natH = img.naturalHeight || img.height || 480;
            const MIN_TARGET_BYTES = 51200; // 50 KB
            const MAX_TARGET_BYTES = 61440; // 60 KB

            const encodeAt = (maxW: number, quality: number) => {
              const targetW = Math.max(1, Math.min(maxW, natW));
              const targetH = Math.max(1, Math.round((natH * targetW) / natW));
              const canvas = document.createElement('canvas');
              canvas.width = targetW;
              canvas.height = targetH;
              const ctx = canvas.getContext('2d');
              if (!ctx) {
                throw new Error('Trình duyệt không hỗ trợ Canvas 2D.');
              }
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(0, 0, targetW, targetH);
              ctx.drawImage(img, 0, 0, targetW, targetH);
              const dataUrl = canvas.toDataURL('image/jpeg', quality);
              const commaIdx = dataUrl.indexOf(',');
              const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
              const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
              const byteSize = Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
              return {
                dataUrl,
                base64,
                mimeType: 'image/jpeg' as const,
                width: targetW,
                height: targetH,
                byteSize,
              };
            };

            const initial = encodeAt(680, 0.92);
            let best = initial;

            if (initial.byteSize > MAX_TARGET_BYTES) {
              const widthCandidates = Array.from(
                new Set([680, 640, 600, 560, 520, 480, 440, 400].map((w) => Math.min(w, natW)))
              );
              let foundInTarget = false;

              for (const w of widthCandidates) {
                const lowAttempt = encodeAt(w, 0.38);
                if (lowAttempt.byteSize > MAX_TARGET_BYTES) {
                  if (lowAttempt.byteSize < best.byteSize) best = lowAttempt;
                  continue;
                }

                let lo = 0.38;
                let hi = 0.92;
                let widthBest = lowAttempt;

                for (let iter = 0; iter < 7; iter++) {
                  const mid = (lo + hi) / 2;
                  const attempt = encodeAt(w, mid);
                  if (attempt.byteSize <= MAX_TARGET_BYTES) {
                    widthBest = attempt;
                    lo = mid;
                    if (attempt.byteSize >= MIN_TARGET_BYTES) {
                      best = attempt;
                      foundInTarget = true;
                      break;
                    }
                  } else {
                    hi = mid;
                  }
                }

                if (foundInTarget) break;
                if (
                  widthBest.byteSize <= MAX_TARGET_BYTES &&
                  (best.byteSize > MAX_TARGET_BYTES || widthBest.byteSize > best.byteSize)
                ) {
                  best = widthBest;
                }
              }
            }

            cleanup();
            resolve(best);
          } catch (err) {
            cleanup();
            reject(err);
          }
        };

        img.src = objectUrl;
      });
    };

    try {
      const compressed = await compressImageToSeoTarget(file);
      if (!compressed.base64) {
        setIsUploadingImage(false);
        setUploadError('Không thể xử lý dữ liệu tệp ảnh.');
        return;
      }

      const rawBaseName = file.name
        .replace(/\.[^/.]+$/, '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'd')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 55);
      const imageId = `${rawBaseName || 'image'}-${Date.now()}`;
      const sizeKbStr = (compressed.byteSize / 1024).toFixed(1);

      let uploadedUrl = '';
      let finalFilename = `${imageId}.jpg`;
      let finalSizeKb = sizeKbStr;
      let uploadSucceeded = false;

      // 1. Primary path: Save directly to Cloud Firestore /blog_images/{imageId}
      // Works seamlessly in BOTH live production (angigio.com) and AI Studio Preview without redeploying!
      if (auth.currentUser && isAllowedAdminEmail(auth.currentUser.email)) {
        try {
          uploadedUrl = await saveBlogImageToFirestore({
            id: imageId,
            mimeType: compressed.mimeType,
            dataBase64: compressed.base64,
            width: compressed.width,
            height: compressed.height,
            byteSize: compressed.byteSize,
          });
          uploadSucceeded = true;
        } catch (fsErr) {
          console.warn('Cloud Firestore image upload failed, trying local server fallback:', fsErr);
        }
      }

      // 2. Fallback: Local Express endpoint (AI Studio dev environment)
      if (!uploadSucceeded) {
        try {
          const res = await fetch('/api/admin/upload-image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              data: compressed.dataUrl,
              filename: rawBaseName || 'uploaded-image',
            }),
          });

          const text = await res.text();
          let data: any = null;
          try {
            data = JSON.parse(text);
          } catch {}

          if (data && data.success && data.url) {
            uploadedUrl = data.url;
            finalFilename = data.filename || finalFilename;
            finalSizeKb = data.sizeKb || finalSizeKb;
            uploadSucceeded = true;
          }
        } catch (fetchErr) {
          console.warn('Local server upload fallback failed:', fetchErr);
        }
      }

      // 3. Last resort offline preview fallback if neither Firestore nor local Express is reachable
      if (!uploadSucceeded) {
        uploadedUrl = compressed.dataUrl;
        finalFilename = file.name;
      }

      const resultPayload = {
        success: true,
        url: uploadedUrl,
        filename: finalFilename,
        sizeKb: finalSizeKb,
      };

      const newImg: PresetFoodImage = {
        name: file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' '),
        url: uploadedUrl,
        category: 'Ảnh Của Bạn',
      };
      setUploadedResult(resultPayload);
      setUserUploadedImages((prev) => {
        const updated = [newImg, ...prev.filter((x) => x.url !== uploadedUrl)];
        try {
          localStorage.setItem('angigio_user_uploaded_images', JSON.stringify(updated));
        } catch {}
        return updated;
      });

      if (autoSetCover || imagePickerMode === 'cover') {
        await applyAndSaveCoverImage(
          uploadedUrl,
          `Đã tải lên Cloud và lưu ảnh đại diện mới (${finalSizeKb} KB chuẩn SEO)!`
        );
        if (autoSetCover) {
          setIsImagePickerOpen(false);
        }
      } else if (imagePickerMode === 'authorAvatar') {
        setAuthorAvatar(uploadedUrl);
        setIsImagePickerOpen(false);
        showToast(
          uploadSucceeded
            ? `Đã tải ảnh tác giả lên Cloud (${finalSizeKb} KB)! Hãy bấm Lưu Bài để hoàn tất.`
            : `Đã tối ưu ảnh tác giả (${finalSizeKb} KB). Hãy bấm Lưu Bài để cập nhật!`,
          'success'
        );
      } else {
        showToast(
          uploadSucceeded
            ? `Đã tải lên Cloud và nén chuẩn SEO (${finalSizeKb} KB)!`
            : `Đã tối ưu ảnh (${finalSizeKb} KB). Hãy đăng nhập Admin để lưu lên Cloud!`,
          'success'
        );
      }
    } catch (err: any) {
      console.error('Upload processing error:', err);
      setUploadError('Lỗi xử lý hình ảnh. Vui lòng thử lại.');
    } finally {
      setIsUploadingImage(false);
    }
  };

  // Dedicated square-cropped upload handler for Author Avatar (fast, tiny ~12-20KB, Core Web Vitals friendly)
  const handleUploadAuthorAvatarFile = async (file: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Vui lòng chọn tệp hình ảnh hợp lệ (PNG, JPG, WebP)', 'error');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      showToast('Dung lượng ảnh vượt quá 25MB. Vui lòng chọn ảnh nhỏ hơn.', 'error');
      return;
    }

    setIsUploadingAuthorAvatar(true);
    try {
      const objectUrl = URL.createObjectURL(file);
      const compressed = await new Promise<{
        dataUrl: string;
        base64: string;
        mimeType: 'image/jpeg';
        width: number;
        height: number;
        byteSize: number;
      }>((resolve, reject) => {
        const img = new Image();
        const cleanup = () => {
          try {
            URL.revokeObjectURL(objectUrl);
          } catch {}
        };
        img.onerror = () => {
          cleanup();
          reject(new Error('Không thể giải mã hình ảnh.'));
        };
        img.onload = () => {
          try {
            const natW = img.naturalWidth || img.width || 240;
            const natH = img.naturalHeight || img.height || 240;
            const side = Math.min(natW, natH);
            const sx = Math.max(0, Math.round((natW - side) / 2));
            const sy = Math.max(0, Math.round((natH - side) / 2));
            const targetSize = 240;

            const canvas = document.createElement('canvas');
            canvas.width = targetSize;
            canvas.height = targetSize;
            const ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('Không hỗ trợ Canvas 2D.');
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, targetSize, targetSize);
            ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);

            const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
            const commaIdx = dataUrl.indexOf(',');
            const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
            const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
            const byteSize = Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
            cleanup();
            resolve({
              dataUrl,
              base64,
              mimeType: 'image/jpeg',
              width: targetSize,
              height: targetSize,
              byteSize,
            });
          } catch (err) {
            cleanup();
            reject(err);
          }
        };
        img.src = objectUrl;
      });

      const rawBaseName = file.name
        .replace(/\.[^/.]+$/, '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'd')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 45);
      const imageId = `author-${rawBaseName || 'avatar'}-${Date.now()}`;
      const sizeKbStr = (compressed.byteSize / 1024).toFixed(1);

      let uploadedUrl = '';
      if (auth.currentUser && isAllowedAdminEmail(auth.currentUser.email)) {
        try {
          uploadedUrl = await saveBlogImageToFirestore({
            id: imageId,
            mimeType: compressed.mimeType,
            dataBase64: compressed.base64,
            width: compressed.width,
            height: compressed.height,
            byteSize: compressed.byteSize,
          });
        } catch (fsErr) {
          console.warn('Cloud author avatar upload fallback:', fsErr);
        }
      }

      if (!uploadedUrl) {
        try {
          const res = await fetch('/api/admin/upload-image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              data: compressed.dataUrl,
              filename: `author-${rawBaseName || 'avatar'}`,
            }),
          });
          const data = await res.json().catch(() => null);
          if (data?.success && data.url) {
            uploadedUrl = data.url;
          }
        } catch {}
      }

      if (!uploadedUrl) {
        uploadedUrl = compressed.dataUrl.length <= 9500 ? compressed.dataUrl : DEFAULT_AUTHOR_AVATAR_URL;
      }

      setAuthorAvatar(uploadedUrl);
      if (!uploadedUrl.startsWith('data:')) {
        const newImg: PresetFoodImage = {
          name: `Tác giả: ${authorName.trim() || file.name.replace(/\.[^/.]+$/, '')}`,
          url: uploadedUrl,
          category: 'Ảnh Của Bạn',
        };
        setUserUploadedImages((prev) => {
          const updated = [newImg, ...prev.filter((x) => x.url !== uploadedUrl)];
          try {
            localStorage.setItem('angigio_user_uploaded_images', JSON.stringify(updated));
          } catch {}
          return updated;
        });
      }

      showToast(
        `Đã tải ảnh tác giả (${sizeKbStr} KB)! Hãy bấm "Lưu Bài" để cập nhật bài viết.`,
        'success'
      );
    } catch (err) {
      console.error('Author avatar upload error:', err);
      showToast('Không thể tải ảnh tác giả lúc này. Vui lòng thử ảnh khác.', 'error');
    } finally {
      setIsUploadingAuthorAvatar(false);
    }
  };

  // Delete User Uploaded Image
  const handleDeleteUserImage = async (imgUrl: string, imgName?: string) => {
    if (!window.confirm(`Bạn có chắc muốn xóa ảnh "${imgName || 'này'}" khỏi danh sách tải lên không?`)) {
      return;
    }

    try {
      // 1. Delete from Cloud Firestore if stored via /api/blog-sync?img=<id>, or local server if /images/*
      if (imgUrl.includes('/api/blog-sync') && imgUrl.includes('img=')) {
        try {
          const parsed = new URL(imgUrl, window.location.origin);
          const imgId = parsed.searchParams.get('img');
          if (imgId) {
            await deleteBlogImageFromFirestore(imgId).catch((err) =>
              console.warn('Failed to delete cloud blog image:', err)
            );
          }
        } catch {}
      } else if (imgUrl.startsWith('/images/')) {
        await fetch('/api/admin/delete-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: imgUrl }),
        }).catch((err) => console.warn('Failed to delete image file on server:', err));
      }

      // 2. Remove from local state and localStorage
      setUserUploadedImages((prev) => {
        const updated = prev.filter((item) => item.url !== imgUrl);
        try {
          localStorage.setItem('angigio_user_uploaded_images', JSON.stringify(updated));
        } catch {}
        return updated;
      });

      // 3. Clear preview if current uploadedResult is this image
      if (uploadedResult && uploadedResult.url === imgUrl) {
        setUploadedResult(null);
      }

      // 4. If current coverImage was this image, reset to default placeholder
      if (coverImage === imgUrl) {
        setCoverImage('/images/an-gi-cho-do-ngan.jpg');
        showToast('Đã xóa ảnh tải lên và hoàn nguyên ảnh đại diện về mặc định!', 'success');
      } else {
        showToast(`Đã xóa ảnh "${imgName || 'đã chọn'}" thành công!`, 'success');
      }
    } catch (err) {
      console.error('Error deleting user image:', err);
      showToast('Có lỗi xảy ra khi xóa hình ảnh.', 'error');
    }
  };

  // Insert Table
  const handleInsertTable = () => {
    if (!editorRef.current) return;

    let tableHtml = '<table class="w-full border-collapse my-6 border border-stone-300"><tbody>';
    for (let r = 0; r < tableRows; r++) {
      tableHtml += '<tr>';
      for (let c = 0; c < tableCols; c++) {
        if (r === 0) {
          tableHtml += `<th class="border border-stone-300 bg-stone-100 p-2.5 font-bold text-left">Tiêu đề ${c + 1}</th>`;
        } else {
          tableHtml += `<td class="border border-stone-300 p-2.5">Nội dung ${r}-${c + 1}</td>`;
        }
      }
      tableHtml += '</tr>';
    }
    tableHtml += '</tbody></table>';

    insertBlockAtMarkerOrSelection(tableHtml);
    setIsTableModalOpen(false);
    showToast('Đã chèn bảng vào đúng vị trí trong bài viết!');
  };

  // Insert Callout Box (Mẹo hay / Chú thích)
  const handleInsertCallout = () => {
    if (!editorRef.current) return;

    const calloutHtml = `
      <div class="blog-callout-box my-6 p-4 sm:p-5 rounded-2xl bg-amber-50/90 border-l-4 border-orange-500 text-stone-800 shadow-2xs space-y-1.5 border border-orange-100/60">
        <strong class="text-orange-950 font-black flex items-center gap-2 text-base"><span>💡</span><span>Mẹo Nấu Ngon Từ Bếp Trưởng:</span></strong>
        <p class="text-sm sm:text-base leading-relaxed text-stone-700">Nhập bí quyết nhà bếp hoặc lời khuyên bổ ích cho bạn đọc tại đây...</p>
      </div>
    `;

    insertBlockAtMarkerOrSelection(calloutHtml);
    showToast('Đã thêm hộp mẹo nấu ngon vào đúng vị trí!');
  };

  // Save Post to Server & Local Storage
  const handleSavePost = async () => {
    if (!title.trim()) {
      showToast('Vui lòng nhập tiêu đề bài viết!', 'error');
      return;
    }

    const cleanSlug = slug.trim() ? generateSlug(slug) : generateSlug(title);
    if (!cleanSlug) {
      showToast('Vui lòng nhập đường dẫn (slug) hợp lệ!', 'error');
      return;
    }

    const oldSlug = editingPostId && editingPostId !== cleanSlug ? editingPostId : undefined;

    // Capture exact scroll positions of window and editor before saving
    const savedWindowScrollY = window.scrollY || document.documentElement.scrollTop;
    const savedEditorScrollTop = editorRef.current?.scrollTop || 0;

    setSaving(true);

    normalizeLegacyEditorImages(editorRef.current);
    let currentHtml = editorRef.current?.innerHTML || '';
    // Strip temporary markers if any exist
    currentHtml = currentHtml.replace(/<span[^>]*id="blog-editor-insert-marker"[^>]*><\/span>/gi, '');
    currentHtml = currentHtml.replace(/<span[^>]*class="[^"]*blog-editor-marker[^"]*"[^>]*><\/span>/gi, '');

    // Clean browser execCommand blockquote inline artifacts (border: none, margin: 0 0 0 40px)
    currentHtml = currentHtml.replace(
      /<blockquote(?:\s+style="[^"]*")?(?:\s+class="[^"]*")?[^>]*>/gi,
      '<blockquote class="border-l-4 border-orange-500 bg-orange-50/80 px-4 py-3 my-4 italic text-stone-700 rounded-r-xl shadow-2xs">'
    );
    const rawMarkdown = htmlToMarkdown(currentHtml);
    const markdownContent = rawMarkdown;

    const existingTarget = posts.find(
      (p) => p.slug === cleanSlug || p.id === cleanSlug || (oldSlug && (p.slug === oldSlug || p.id === oldSlug))
    );
    const nextRevision = Math.max(Number(existingTarget?.revision || 0) + 1, 1);

    const postPayload: BlogPost = {
      id: cleanSlug,
      slug: cleanSlug,
      title: title.trim(),
      excerpt: excerpt.trim() || title.trim(),
      coverImage: coverImage.trim() || '/images/an-gi-cho-do-ngan.jpg',
      category: category || 'Gợi Ý Thực Đơn',
      categoryExplicit: true,
      tags: (typeof tags === 'string' ? tags : '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      author: {
        name: authorName.trim() || 'Đức Trần',
        role: authorRole.trim() || 'Biên tập viên Ẩm thực • Hôm Nay Ăn Gì',
        avatar: authorAvatar.trim() || DEFAULT_AUTHOR_AVATAR_URL,
      },
      publishDate: publishDate.trim() || new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }),
      readTime: readTime.trim() || '6 phút đọc',
      featured: !!featured,
      content: markdownContent,
      htmlContent: currentHtml,
      updatedAt: new Date().toISOString(),
      revision: nextRevision,
      adminSaved: true,
      seoTitle: seoTitle.trim() || undefined,
      seoDescription: seoDescription.trim() || undefined,
      focusKeyword: focusKeyword.trim() || undefined,
      noIndex: !!noIndex,
    };

    removeDeletedPostSlugLocal(cleanSlug);
    if (oldSlug) removeDeletedPostSlugLocal(oldSlug);

    let serverSaved = false;
    let serverErrorMsg = '';
    let finalSavedPost: BlogPost = postPayload;

    // 1. Send to server API FIRST so public/custom_blog_posts.json and dist/custom_blog_posts.json are updated immediately
    try {
      const res = await fetch('/api/admin/posts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache',
        },
        body: JSON.stringify({ ...postPayload, oldSlug }),
      });

      const resData = await res.json().catch(() => null);

      if (res.ok && resData?.success) {
        serverSaved = true;
        if (resData.post) {
          finalSavedPost = { ...postPayload, ...resData.post };
          if (resData.post.coverImage && resData.post.coverImage !== coverImage) {
            setCoverImage(resData.post.coverImage);
          }
        }
      } else {
        serverErrorMsg = resData?.message || `Lỗi máy chủ (${res.status})`;
      }
    } catch (apiErr: any) {
      serverErrorMsg = apiErr?.message || 'Không thể kết nối máy chủ';
    }

    // 2. Also save to localStorage & window.__INITIAL_CUSTOM_POSTS__ immediately for instant client responsiveness
    try {
      const existingCustomStr = localStorage.getItem(LOCAL_STORAGE_CUSTOM_POSTS);
      let customList: BlogPost[] = existingCustomStr ? JSON.parse(existingCustomStr) : [];
      customList = customList.filter((p) => {
        const s = (p.slug || '').toLowerCase().trim();
        const id = (p.id || '').toLowerCase().trim();
        if (oldSlug && (s === oldSlug || id === oldSlug)) return false;
        if (s === cleanSlug || id === cleanSlug) return false;
        return true;
      });
      customList.unshift(finalSavedPost);
      localStorage.setItem(LOCAL_STORAGE_CUSTOM_POSTS, JSON.stringify(customList));

      if (typeof window !== 'undefined') {
        (window as any).__INITIAL_CUSTOM_POSTS__ = customList;
      }

      // Add to KNOWN_BLOG_SLUGS so route is immediately recognized
      const { KNOWN_BLOG_SLUGS } = await import('../data/blogSlugs');
      KNOWN_BLOG_SLUGS.add(cleanSlug);
    } catch (storageErr) {
      console.warn('LocalStorage error:', storageErr);
    }

    // 3. Also sync to Cloud Firestore with an 8000ms timeout so cold-start writes succeed reliably
    let cloudSaved = false;
    let cloudErrorReason = '';
    try {
      await Promise.race([
        savePostToFirestore(finalSavedPost, oldSlug),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 8000)),
      ]);
      cloudSaved = true;
    } catch (fbErr: any) {
      cloudErrorReason = fbErr?.message || String(fbErr || '');
      console.warn('Firestore save warning:', fbErr);
    }

    // Update 1-read /meta/blog_sync manifest so other devices see this post immediately in 1 read
    let manifestOk = false;
    try {
      const currentCustomStr = localStorage.getItem(LOCAL_STORAGE_CUSTOM_POSTS);
      const localCustom: BlogPost[] = currentCustomStr ? JSON.parse(currentCustomStr) : [];
      const mergedManifestMap = new Map<string, BlogPost>();
      for (const p of [...posts, ...localCustom]) {
        const k = (p.slug || p.id || '').toLowerCase().trim();
        if (k) mergedManifestMap.set(k, p);
      }
      mergedManifestMap.set(cleanSlug, finalSavedPost);
      if (oldSlug) mergedManifestMap.delete(oldSlug);
      const deletedSet = getDeletedPostSlugs();
      const manifestPosts = Array.from(mergedManifestMap.values()).filter((p) => {
        const s = (p.slug || '').toLowerCase().trim();
        const id = (p.id || '').toLowerCase().trim();
        return !deletedSet.has(s) && !deletedSet.has(id);
      });

      manifestOk = await Promise.race([
        syncBlogManifestSafely(manifestPosts, Array.from(deletedSet), cloudLoadedOkRef.current),
        new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 6000)),
      ]);
      if (manifestOk) {
        cloudSaved = true;
        localStorage.setItem('angigio_manifest_seeded_v1', '1');
      }
    } catch {}

    invalidateBlogPostsMemoryCache();

    // Dispatch event so blog lists update data silently
    window.dispatchEvent(new Event('custom-posts-updated'));

    // Reload posts silently without triggering loading spinner or losing focus
    await loadPosts(true);

    setSaving(false);

    // Update current post ID & slug to newly saved slug
    setEditingPostId(cleanSlug);
    setSlug(cleanSlug);

    // Lock and restore exact scroll position so the user never jumps to the top!
    const restoreScroll = () => {
      window.scrollTo({ top: savedWindowScrollY, behavior: 'instant' });
      if (editorRef.current) {
        editorRef.current.scrollTop = savedEditorScrollTop;
      }
    };
    restoreScroll();
    requestAnimationFrame(restoreScroll);
    setTimeout(restoreScroll, 40);
    setTimeout(restoreScroll, 120);
    setTimeout(restoreScroll, 250);

    const isQuotaError = /quota|resource-exhausted|429/i.test(cloudErrorReason);
    const isPermissionError = /permission|insufficient/i.test(cloudErrorReason);
    if (cloudSaved) {
      showToast(`Đã lưu bài viết lên Cloud! Tất cả các máy khác đều xem được ngay tại /${cleanSlug}`, 'success');
      if (!finalSavedPost.noIndex) {
        const pingList = [`https://angigio.com/${cleanSlug}`, 'https://angigio.com/blog'];
        if (oldSlug && oldSlug !== cleanSlug) {
          pingList.push(`https://angigio.com/${oldSlug}`);
        }
        void submitUrlsToIndexNow(pingList, 'urls', true);
      }
    } else if (isPermissionError) {
      showToast(
        `Đã lưu tạm trên máy này, NHƯNG tài khoản Google chưa được cấp quyền ghi Cloud Firestore. Hãy đăng xuất và đăng nhập lại đúng Gmail Admin!`,
        'warning'
      );
    } else if (isQuotaError) {
      showToast(
        `Đã lưu trên trình duyệt này, NHƯNG Cloud Firestore đang hết hạn mức miễn phí hôm nay (429) nên máy khác chưa thấy ngay. Hạn mức reset lúc 15:00 chiều VN hoặc bạn dùng "Mục Lưu Data" → tải JSON để deploy Vercel!`,
        'warning'
      );
    } else if (serverSaved) {
      showToast(
        `Đã lưu trên máy chủ cục bộ, nhưng chưa đồng bộ được lên Cloud Firestore (${cloudErrorReason || 'timeout/mất mạng'}) nên máy ngoài chưa thấy.`,
        'warning'
      );
    } else {
      const is404OrStatic = serverErrorMsg.includes('404') || serverErrorMsg.includes('Failed to fetch');
      if (is404OrStatic) {
        showToast(
          `Đã lưu vào trình duyệt này, nhưng chưa đồng bộ được lên Cloud Firestore (${cloudErrorReason || 'kiểm tra mạng/quota'}). Hãy thử lại hoặc tải JSON ở "Mục Lưu Data"!`,
          'warning'
        );
      } else {
        showToast(`Đã lưu vào trình duyệt này (${cloudErrorReason || serverErrorMsg})`, 'warning');
      }
    }
  };

  // Keyboard shortcut Ctrl+S / Cmd+S to save instantly without changing position
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        if (viewMode === 'editor' && !saving) {
          handleSavePost();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [viewMode, saving, title, slug, excerpt, coverImage, category, tags, authorName, authorRole, authorAvatar, publishDate, readTime, featured, seoTitle, seoDescription, focusKeyword, noIndex, posts]);

  // Open Delete Confirmation Modal
  const handleDeletePost = (post: BlogPost) => {
    setPostToDelete(post);
  };

  // Execute Permanent Post Deletion
  const confirmDeletePost = async () => {
    if (!postToDelete) return;
    setIsDeletingPost(true);

    const targetSlug = (postToDelete.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
    const targetId = (postToDelete.id || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
    const cleanDocId = (postToDelete.slug || postToDelete.id || '').toLowerCase().replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 120);
    const allIdentifiers = Array.from(new Set([targetSlug, targetId, cleanDocId].filter(Boolean)));

    try {
      // 1. Record in local deleted blacklist immediately
      allIdentifiers.forEach((id) => recordDeletedPostSlugLocal(id));

      // 2. Optimistic update in UI state
      setPosts((prev) =>
        prev.filter((p) => {
          const s = (p.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
          const id = (p.id || '').toLowerCase().trim();
          return !allIdentifiers.includes(s) && !allIdentifiers.includes(id);
        })
      );

      // 3. Remove from localStorage custom posts
      const existing = localStorage.getItem(LOCAL_STORAGE_CUSTOM_POSTS);
      if (existing) {
        try {
          const list: BlogPost[] = JSON.parse(existing);
          const filtered = list.filter((p) => {
            const s = (p.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
            const id = (p.id || '').toLowerCase().trim();
            return !allIdentifiers.includes(s) && !allIdentifiers.includes(id);
          });
          localStorage.setItem(LOCAL_STORAGE_CUSTOM_POSTS, JSON.stringify(filtered));
        } catch {}
      }

      // 4. Dispatch events to refresh other open views
      window.dispatchEvent(new Event('custom-posts-updated'));
      window.dispatchEvent(new Event('locationchange'));

      // 5. Delete from Cloud Firestore permanently & record into deleted_posts
      let cloudDeleted = false;
      let cloudDeleteError = '';
      try {
        cloudDeleted = await Promise.race([
          deletePostFromFirestore(targetSlug || targetId, allIdentifiers),
          new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 8000)),
        ]);
      } catch (e: any) {
        cloudDeleteError = e?.message || String(e || '');
        console.warn('Firestore delete error:', e);
      }

      // Update 1-read /meta/blog_sync manifest so other devices hide this deleted post in 1 read
      try {
        const currentCustomStr = localStorage.getItem(LOCAL_STORAGE_CUSTOM_POSTS);
        const localCustom: BlogPost[] = currentCustomStr ? JSON.parse(currentCustomStr) : [];
        const deletedSet = getDeletedPostSlugs();
        const manifestMap = new Map<string, BlogPost>();
        for (const p of [...posts, ...localCustom]) {
          const s = (p.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
          const id = (p.id || '').toLowerCase().trim();
          if (!allIdentifiers.includes(s) && !allIdentifiers.includes(id) && !deletedSet.has(s) && !deletedSet.has(id)) {
            manifestMap.set(s || id, p);
          }
        }
        const manifestOk = await Promise.race([
          syncBlogManifestSafely(
            Array.from(manifestMap.values()),
            Array.from(deletedSet),
            cloudLoadedOkRef.current
          ),
          new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 6000)),
        ]);
        if (manifestOk) {
          cloudDeleted = true;
          localStorage.setItem('angigio_manifest_seeded_v1', '1');
        }
      } catch {}

      invalidateBlogPostsMemoryCache();

      // 6. Delete from backend API
      try {
        if (targetSlug) {
          await fetch(`/api/admin/posts/${encodeURIComponent(targetSlug)}`, {
            method: 'DELETE',
          }).catch(() => null);
        }
        if (targetId && targetId !== targetSlug) {
          await fetch(`/api/admin/posts/${encodeURIComponent(targetId)}`, {
            method: 'DELETE',
          }).catch(() => null);
        }
      } catch (apiErr) {
        console.warn('API delete error:', apiErr);
      }

      // If we were editing this post, switch back to list view
      if (editingPostId && (allIdentifiers.includes(editingPostId) || allIdentifiers.includes(slug))) {
        setViewMode('list');
        setEditingPostId(null);
      }

      // 7. Reload posts
      await loadPosts(true);

      if (cloudDeleted) {
        showToast(`Đã xóa bài viết "${postToDelete.title}" lên Cloud thành công trên mọi thiết bị!`, 'success');
        if (targetSlug) {
          void submitUrlsToIndexNow([`https://angigio.com/${targetSlug}`, 'https://angigio.com/blog'], 'urls', true);
        }
      } else {
        const isQuota = /quota|resource-exhausted|429/i.test(cloudDeleteError);
        const isPerm = /permission|insufficient/i.test(cloudDeleteError);
        showToast(
          isPerm
            ? `Đã xóa "${postToDelete.title}" trên máy này, NHƯNG phiên Google Admin chưa đủ quyền ghi Cloud Firestore. Hãy đăng nhập lại đúng Gmail Admin!`
            : isQuota
              ? `Đã xóa "${postToDelete.title}" trên máy này, NHƯNG Cloud Firestore đang hết hạn mức hôm nay (429) nên máy khác vẫn thấy bài cũ cho tới 15:00 chiều VN (hoặc tải "deleted_posts.json" trong Mục Lưu Data).`
              : `Đã xóa "${postToDelete.title}" trên máy này, nhưng chưa đồng bộ được lên Cloud Firestore (${cloudDeleteError || 'kiểm tra mạng hoặc quota Firebase'}).`,
          'warning'
        );
      }
      setPostToDelete(null);
    } catch (err: any) {
      console.error('Lỗi khi xóa bài viết:', err);
      showToast('Lỗi khi xóa bài viết!', 'error');
    } finally {
      setIsDeletingPost(false);
    }
  };

  // Save current draft to localStorage and memory immediately
  const persistDraftToStorage = useCallback((): BlogPost => {
    const cleanSlug = slug.trim() ? generateSlug(slug) : (title.trim() ? generateSlug(title) : (editingPostId || 'bai-viet-moi'));
    normalizeLegacyEditorImages(editorRef.current);
    let currentHtml = editorRef.current?.innerHTML || '';
    currentHtml = currentHtml.replace(/<span[^>]*id="blog-editor-insert-marker"[^>]*><\/span>/gi, '');
    currentHtml = currentHtml.replace(/<span[^>]*class="[^"]*blog-editor-marker[^"]*"[^>]*><\/span>/gi, '');

    const existingTarget = posts.find(
      (p) => p.slug === cleanSlug || p.id === cleanSlug || (editingPostId && (p.slug === editingPostId || p.id === editingPostId))
    );
    const nextRevision = Math.max(Number(existingTarget?.revision || 0) + 1, 1);

    const draftPayload: BlogPost = {
      id: cleanSlug,
      slug: cleanSlug,
      title: title.trim() || 'Bài viết chưa đặt tiêu đề',
      excerpt: excerpt.trim() || title.trim(),
      coverImage: coverImage.trim() || '/images/an-gi-cho-do-ngan.jpg',
      category: category || 'Gợi Ý Thực Đơn',
      tags: (typeof tags === 'string' ? tags : '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      author: {
        name: authorName.trim() || 'Đức Trần',
        role: authorRole.trim() || 'Biên tập viên Ẩm thực • Hôm Nay Ăn Gì',
        avatar: authorAvatar.trim() || DEFAULT_AUTHOR_AVATAR_URL,
      },
      publishDate: publishDate.trim() || new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }),
      readTime: readTime.trim() || '6 phút đọc',
      featured: !!featured,
      content: htmlToMarkdown(currentHtml),
      htmlContent: currentHtml,
      updatedAt: new Date().toISOString(),
      revision: nextRevision,
      adminSaved: true,
      seoTitle: seoTitle.trim() || undefined,
      seoDescription: seoDescription.trim() || undefined,
      focusKeyword: focusKeyword.trim() || undefined,
      noIndex: !!noIndex,
    };

    try {
      const existingCustomStr = localStorage.getItem(LOCAL_STORAGE_CUSTOM_POSTS);
      let customList: BlogPost[] = existingCustomStr ? JSON.parse(existingCustomStr) : [];
      customList = customList.filter((p) => {
        const s = (p.slug || '').toLowerCase().trim();
        const id = (p.id || '').toLowerCase().trim();
        return s !== cleanSlug && id !== cleanSlug;
      });
      customList.unshift(draftPayload);
      localStorage.setItem(LOCAL_STORAGE_CUSTOM_POSTS, JSON.stringify(customList));
      if (typeof window !== 'undefined') {
        (window as any).__INITIAL_CUSTOM_POSTS__ = customList;
      }
      import('../data/blogSlugs').then(({ KNOWN_BLOG_SLUGS }) => {
        KNOWN_BLOG_SLUGS.add(cleanSlug);
      });
      window.dispatchEvent(new Event('custom-posts-updated'));
    } catch (e) {
      console.warn('Draft persist error:', e);
    }

    return draftPayload;
  }, [slug, title, excerpt, coverImage, category, tags, authorName, authorRole, authorAvatar, publishDate, readTime, featured, seoTitle, seoDescription, focusKeyword, noIndex, editingPostId]);

  // Open Preview Modal directly from Editor
  const handleOpenPreview = useCallback(() => {
    const draft = persistDraftToStorage();
    setPreviewData(draft);
    setIsPreviewModalOpen(true);
  }, [persistDraftToStorage]);

  // Preview an existing post from table
  const handlePreviewExistingPost = useCallback((post: BlogPost) => {
    setPreviewData(post);
    setIsPreviewModalOpen(true);
  }, []);

  // View post live on the web SPA without broken target="_blank"
  const handleViewPostOnWeb = useCallback((postSlugOrTarget?: string) => {
    let target = (postSlugOrTarget || slug.trim() || (title.trim() ? generateSlug(title) : editingPostId || ''))
      .toLowerCase()
      .trim()
      .replace(/^\/?blog\//i, '')
      .replace(/^\/+/, '')
      .replace(/\/+$/, '');
    if (!target) {
      target = 'blog';
    }

    // If currently in editor, persist draft first so viewing on web has latest edits
    if (viewMode === 'editor' && title.trim()) {
      persistDraftToStorage();
    }

    setIsPreviewModalOpen(false);

    const targetPath = target === 'blog' ? '/blog' : `/${target}`;
    window.history.pushState({ tab: 'blog', slug: target }, '', targetPath);

    if (onNavigate) {
      onNavigate('blog');
    }

    // Register into KNOWN_BLOG_SLUGS dynamically
    import('../data/blogSlugs').then(({ KNOWN_BLOG_SLUGS }) => {
      if (target !== 'blog') {
        KNOWN_BLOG_SLUGS.add(target);
      }
      window.dispatchEvent(new Event('popstate'));
      window.dispatchEvent(new Event('locationchange'));
      window.dispatchEvent(new Event('custom-posts-updated'));
    });

    showToast(`Đang mở bài viết "${target}" trên web!`, 'success');
  }, [slug, title, editingPostId, viewMode, persistDraftToStorage, onNavigate]);

  // Filter posts
  const filteredPosts = posts.filter((p) => {
    const q = (searchQuery || '').toLowerCase().trim();
    const matchQuery =
      !q ||
      (p.title || '').toLowerCase().includes(q) ||
      (p.slug || '').toLowerCase().includes(q) ||
      (p.author?.name || '').toLowerCase().includes(q);
    const matchCategory = filterCategory === 'Tất Cả' || p.category === filterCategory;
    return matchQuery && matchCategory;
  });

  if (authChecking) {
    return (
      <div className="min-h-screen bg-stone-950 text-stone-100 flex flex-col justify-center items-center px-4">
        <div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-xs text-stone-400">Đang xác thực phiên quản trị Google...</p>
      </div>
    );
  }

  // Check if user is authenticated via verified Admin Google account before rendering admin dashboard
  if (!adminSession) {
    return (
      <AdminLogin
        onLoginSuccess={(session) => {
          setAdminSession(session);
          showToast(`Đăng nhập thành công! Chào mừng ${session.name || session.email}.`, 'success');
        }}
        onBackToHome={() => {
          if (onNavigate) {
            onNavigate('tarot');
          } else {
            window.location.href = '/';
          }
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-stone-100/70 text-stone-900 pb-20">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 animate-bounce duration-300">
          <div
            className={`flex items-center gap-3 px-5 py-3.5 rounded-xl shadow-lg border text-sm font-semibold ${
              toastMessage.type === 'success'
                ? 'bg-emerald-600 text-white border-emerald-500'
                : toastMessage.type === 'warning'
                ? 'bg-amber-600 text-white border-amber-500'
                : 'bg-rose-600 text-white border-rose-500'
            }`}
          >
            {toastMessage.type === 'success' ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{toastMessage.text}</span>
          </div>
        </div>
      )}

      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-stone-900 text-white shadow-md border-b border-stone-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                if (viewMode === 'editor' || viewMode === 'inbox') {
                  setViewMode('list');
                } else if (onNavigate) {
                  onNavigate('blog');
                } else {
                  window.location.href = '/blog';
                }
              }}
              className="flex items-center gap-1.5 text-xs sm:text-sm text-stone-300 hover:text-white bg-stone-800 hover:bg-stone-700 py-1.5 px-3 rounded-lg transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{viewMode === 'editor' || viewMode === 'inbox' ? 'Danh Sách' : 'Xem Blog'}</span>
            </button>

            <div className="h-4 w-px bg-stone-700 hidden sm:block" />

            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <h1 className="font-extrabold text-sm sm:text-base tracking-wide text-white flex items-center gap-1.5">
                <span>Hôm Nay Ăn Gì</span>
                <span className="text-stone-300 font-normal text-xs bg-stone-800 border border-stone-700 px-2 py-0.5 rounded-md hidden md:inline">
                  Quản Trị Hệ Thống
                </span>
              </h1>
            </div>

            {/* Main Navigation Tabs: Bài Viết Blog & Hộp Thư Góp Ý */}
            <div className="flex items-center gap-1 bg-stone-800 p-1 rounded-xl border border-stone-700 ml-2">
              <button
                type="button"
                onClick={() => {
                  setViewMode('list');
                  const url = new URL(window.location.href);
                  url.searchParams.delete('tab');
                  window.history.replaceState({ tab: 'admin' }, '', url.pathname);
                }}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewMode !== 'inbox'
                    ? 'bg-orange-600 text-white shadow-xs'
                    : 'text-stone-300 hover:text-white hover:bg-stone-700/60'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Bài Viết</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setViewMode('inbox');
                  const url = new URL(window.location.href);
                  url.searchParams.set('tab', 'inbox');
                  window.history.replaceState({ tab: 'admin' }, '', `${url.pathname}?tab=inbox`);
                }}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer relative ${
                  viewMode === 'inbox'
                    ? 'bg-orange-600 text-white shadow-xs'
                    : 'text-stone-300 hover:text-white hover:bg-stone-700/60'
                }`}
                title="Hộp thư góp ý & liên hệ từ người dùng"
              >
                <Inbox className="w-3.5 h-3.5" />
                <span>Hộp Thư</span>
                {unreadMessagesCount > 0 && (
                  <span className="bg-rose-500 text-white text-[10px] font-extrabold px-1.5 py-0.2 rounded-full animate-pulse ml-0.5">
                    {unreadMessagesCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {viewMode === 'inbox' ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className="flex items-center gap-1.5 bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs sm:text-sm font-semibold py-2 px-3 sm:px-3.5 rounded-lg border border-stone-700 shadow-sm transition-colors cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-orange-400" />
                  <span>Về Bài Viết</span>
                </button>
              </div>
            ) : viewMode === 'list' ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsDataModalOpen(true)}
                  className="flex items-center gap-1.5 bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs sm:text-sm font-semibold py-2 px-3 sm:px-3.5 rounded-lg border border-stone-700 shadow-sm transition-colors cursor-pointer"
                  title="Mục lưu dữ liệu & sao lưu bài viết"
                >
                  <Database className="w-4 h-4 text-emerald-400" />
                  <span className="hidden sm:inline">Mục Lưu Data</span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenNewPost}
                  className="flex items-center gap-1.5 bg-orange-600 hover:bg-orange-500 text-white text-xs sm:text-sm font-bold py-2 px-3.5 rounded-lg shadow-sm transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Viết Bài Mới</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsDataModalOpen(true)}
                  className="flex items-center gap-1.5 bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs sm:text-sm font-semibold py-2 px-3 rounded-lg border border-stone-700 shadow-sm transition-colors cursor-pointer"
                  title="Mục lưu dữ liệu & xuất file cho máy chủ khác"
                >
                  <Database className="w-4 h-4 text-emerald-400" />
                  <span className="hidden sm:inline">Mục Lưu Data</span>
                </button>
                {/* 1. Nút Xem Trước Bài Viết Ngay Trong Admin (Không cần mở tab mới) */}
                <button
                  type="button"
                  onClick={handleOpenPreview}
                  className="flex items-center gap-1.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-xs sm:text-sm font-bold py-2 px-3 rounded-lg border border-amber-500/40 shadow-xs transition-colors cursor-pointer"
                  title="Xem trước bài viết giao diện chuẩn độc giả ngay tại đây"
                >
                  <Eye className="w-4 h-4 text-amber-400" />
                  <span>Xem Trước</span>
                </button>

                {/* 2. Nút Xem Trực Tiếp Trên Web (SPA Navigation) */}
                <button
                  type="button"
                  onClick={() => handleViewPostOnWeb()}
                  className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-stone-200 hover:text-white bg-stone-800 hover:bg-stone-700 py-2 px-3 rounded-lg border border-stone-700 transition-colors cursor-pointer"
                  title="Mở bài viết trực tiếp trên giao diện web độc giả"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-sky-400" />
                  <span className="hidden sm:inline">Xem Trên Web</span>
                </button>
                {editingPostId && (
                  <button
                    type="button"
                    onClick={() => {
                      const current = posts.find((p) => p.id === editingPostId || p.slug === slug);
                      if (current) {
                        setPostToDelete(current);
                      } else {
                        setPostToDelete({
                          id: editingPostId,
                          slug: slug,
                          title: title || 'Bài viết hiện tại',
                          excerpt,
                          content: '',
                          coverImage,
                          category,
                          tags: [],
                          author: { name: authorName, role: authorRole, avatar: authorAvatar },
                          publishDate,
                          readTime,
                        });
                      }
                    }}
                    className="flex items-center gap-1.5 bg-rose-600/90 hover:bg-rose-600 text-white text-xs sm:text-sm font-bold py-2 px-3 rounded-lg shadow-sm transition-colors cursor-pointer"
                    title="Xóa vĩnh viễn bài viết này"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span className="hidden sm:inline">Xóa Bài</span>
                  </button>
                )}
                <button
                  onClick={handleSavePost}
                  disabled={saving}
                  className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-800 text-white text-xs sm:text-sm font-bold py-2 px-4 rounded-lg shadow-sm transition-colors"
                >
                  {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>{saving ? 'Đang Lưu...' : 'Đăng / Lưu Bài'}</span>
                </button>
              </div>
            )}

            {/* Admin User Badge & Logout Button */}
            <div className="flex items-center gap-1.5 pl-2 border-l border-stone-800">
              <div
                className="hidden xl:flex items-center gap-1.5 text-xs text-stone-300 bg-stone-800/90 px-2.5 py-1.5 rounded-lg border border-stone-700/60 max-w-[150px] truncate"
                title={adminSession.email}
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 animate-pulse" />
                <span className="truncate">{adminSession.email.split('@')[0]}</span>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-1 text-xs text-stone-300 hover:text-rose-200 bg-stone-800 hover:bg-rose-950/80 py-2 px-2.5 sm:px-3 rounded-lg border border-stone-700 hover:border-rose-800 transition-colors cursor-pointer"
                title="Đăng xuất khỏi trang quản trị"
              >
                <LogOut className="w-3.5 h-3.5 text-rose-400" />
                <span className="hidden sm:inline font-semibold">Đăng Xuất</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Body */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">
        {cloudSyncIssue !== 'none' && (
          <div className="mb-5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm leading-relaxed">
                <p className="font-bold text-amber-900">
                  {cloudSyncIssue === 'quota'
                    ? 'Cloud Firestore đã chạm hạn mức đọc miễn phí hôm nay (429 Quota Exceeded)'
                    : 'Chưa kết nối đọc được dữ liệu mới nhất từ Cloud Firestore'}
                </p>
                <p className="text-amber-800 mt-0.5">
                  {cloudSyncIssue === 'quota'
                    ? 'Các bài viết bạn đã đăng trên Cloud KHÔNG bị mất — hệ thống chỉ đang tạm hiển thị bản lưu cục bộ/tĩnh cho tới khi hạn mức reset (khoảng 15:00 chiều giờ VN) hoặc nâng cấp gói Blaze. Hãy deploy bản code mới có cache CDN (/api/blog-sync) lên Vercel để tránh hết quota.'
                    : 'Đang tạm hiển thị bản lưu cục bộ trên trình duyệt/máy chủ này. Hãy bấm Tải lại để thử đồng bộ lại Cloud.'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  invalidateClientFirestoreCache();
                  loadPosts(false, true);
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Thử Đồng Bộ Lại
              </button>
              <a
                href="https://console.firebase.google.com/project/gen-lang-client-0179592491/firestore/databases/ai-studio-remixhmnaynggimn-69e3831f-3e0b-46b8-95b8-4dbb6380cff1/data?openUpgradeDialog=true"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 text-xs font-semibold transition-colors"
              >
                Mở Firestore Console
              </a>
            </div>
          </div>
        )}
        {viewMode === 'inbox' ? (
          /* ================= INBOX VIEW ================= */
          <div className="py-2">
            <AdminInboxView embedded={true} onClose={() => setViewMode('list')} />
          </div>
        ) : viewMode === 'list' ? (
          /* ================= POST LIST VIEW ================= */
          <div className="space-y-6">
            {/* Stats Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-xs">
                <div className="text-xs text-stone-500 font-medium">Tổng bài viết</div>
                <div className="text-2xl font-black text-stone-900 mt-1">{posts.length}</div>
              </div>
              <div
                onClick={() => {
                  setViewMode('inbox');
                  const url = new URL(window.location.href);
                  url.searchParams.set('tab', 'inbox');
                  window.history.replaceState({ tab: 'admin' }, '', `${url.pathname}?tab=inbox`);
                }}
                className="bg-white p-4 rounded-2xl border border-stone-200 shadow-xs cursor-pointer hover:border-orange-300 hover:shadow-sm transition-all group"
                title="Bấm để mở Hộp Thư Góp Ý"
              >
                <div className="flex items-center justify-between text-xs text-stone-500 font-medium">
                  <span>Hộp thư góp ý</span>
                  <Inbox className="w-3.5 h-3.5 text-orange-500 group-hover:scale-110 transition-transform" />
                </div>
                <div className="text-2xl font-black text-orange-600 mt-1 flex items-baseline gap-1.5">
                  <span>{unreadMessagesCount}</span>
                  <span className="text-xs font-semibold text-stone-400">tin chưa đọc</span>
                </div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-xs">
                <div className="text-xs text-stone-500 font-medium">Bài nổi bật</div>
                <div className="text-2xl font-black text-emerald-600 mt-1">
                  {posts.filter((p) => p.featured).length}
                </div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-xs">
                <div className="text-xs text-stone-500 font-medium">Trạng thái hệ thống</div>
                <div className="text-sm font-bold text-emerald-600 mt-2 flex items-center gap-1">
                  <Check className="w-4 h-4" /> Đồng bộ thời gian thực
                </div>
              </div>
            </div>

            {/* Mục Lưu Data & Quản Lý Dữ Liệu (Data Storage & Backup Center) */}
            <div className="bg-white rounded-2xl border border-stone-200 shadow-xs p-4 sm:p-5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
                    <Database className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-extrabold text-stone-900 text-sm sm:text-base">
                        Mục Lưu Data & Quản Lý Dữ Liệu Bài Viết
                      </h2>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Lưu an toàn 2 lớp (Server & Trình duyệt)
                      </span>
                    </div>
                    <p className="text-xs text-stone-500 mt-1 leading-relaxed">
                      Dữ liệu bài viết được lưu trữ trực tiếp trên file máy chủ (<code className="font-mono text-[11px] text-stone-800 bg-stone-100 px-1 py-0.5 rounded">public/custom_blog_posts.json</code>) và tự động đồng bộ sitemap Google. Bạn có thể sao lưu, tải file JSON về máy tính hoặc khôi phục bất cứ khi nào.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <input
                    type="file"
                    ref={fileImportRef}
                    onChange={handleImportData}
                    accept=".json,application/json"
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={handleExportData}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                    title="Tải toàn bộ bài viết về máy tính dạng file JSON để lưu trữ dự phòng"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Lưu & Tải Data Về Máy</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileImportRef.current?.click()}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-200 text-xs font-bold transition-colors cursor-pointer"
                    title="Khôi phục bài viết từ file JSON đã lưu trước đây"
                  >
                    <Upload className="w-3.5 h-3.5 text-stone-600" />
                    <span>Khôi Phục Data (Import)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSyncAllData}
                    disabled={syncingServer}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-stone-800 hover:bg-stone-900 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                    title="Lưu và đồng bộ dữ liệu ngay lập tức lên file máy chủ"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingServer ? 'animate-spin' : ''}`} />
                    <span>{syncingServer ? 'Đang Lưu...' : 'Lưu Lên Server'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handlePushIndexNowSitemap}
                    disabled={pushingIndexNow}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                    title="Đẩy toàn bộ URL trong Sitemap lên IndexNow (Microsoft Bing, Copilot, Yandex, DuckDuckGo)"
                  >
                    <Globe className={`w-3.5 h-3.5 ${pushingIndexNow ? 'animate-spin' : ''}`} />
                    <span>{pushingIndexNow ? 'Đang Gửi...' : 'Đẩy IndexNow (Bing)'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Controls: Search & Category */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-stone-200 shadow-xs flex flex-col sm:flex-row gap-4 justify-between items-center">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Tìm kiếm tiêu đề, slug, tác giả..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm bg-stone-50 border border-stone-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              {/* Category Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0 scrollbar-none">
                {Array.from(new Set(BLOG_CATEGORIES)).map((cat, idx) => {
                  const catCount = cat === 'Tất Cả' ? posts.length : posts.filter((p) => p.category === cat).length;
                  return (
                    <button
                      key={`admin-cat-filter-${cat}-${idx}`}
                      onClick={() => setFilterCategory(cat)}
                      className={`text-xs px-3 py-1.5 rounded-lg font-bold shrink-0 transition-colors cursor-pointer flex items-center gap-1.5 ${
                        filterCategory === cat
                          ? 'bg-orange-600 text-white shadow-2xs'
                          : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                      }`}
                    >
                      <span>{cat}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full font-semibold ${
                          filterCategory === cat ? 'bg-orange-700/60 text-white' : 'bg-stone-200 text-stone-600'
                        }`}
                      >
                        {catCount}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Posts Table */}
            <div className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden">
              <div className="px-5 py-4 border-b border-stone-100 flex items-center justify-between">
                <h2 className="font-extrabold text-stone-900 text-sm sm:text-base flex items-center gap-2">
                  <FileText className="w-4 h-4 text-orange-600" />
                  <span>Danh Sách Bài Viết ({filteredPosts.length})</span>
                </h2>
                <button
                  type="button"
                  onClick={() => loadPosts(false, false)}
                  className="text-xs text-stone-500 hover:text-stone-900 flex items-center gap-1 font-medium cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Tải lại</span>
                </button>
              </div>

              <div className="divide-y divide-stone-100">
                {filteredPosts.length === 0 ? (
                  <div className="py-12 text-center text-stone-400 text-sm">
                    Không tìm thấy bài viết nào phù hợp.
                  </div>
                ) : (
                  filteredPosts.map((post) => (
                    <div
                      key={post.id || post.slug}
                      className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-stone-50/70 transition-colors"
                    >
                      <div className="flex items-start gap-4 flex-1 min-w-0">
                        <img
                          src={post.coverImage || '/images/an-gi-cho-do-ngan.jpg'}
                          alt={post.title}
                          className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover shrink-0 border border-stone-200 bg-stone-100"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 mb-1">
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-orange-100 text-orange-800">
                              {post.category}
                            </span>
                            {post.featured && (
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800 flex items-center gap-1">
                                <Sparkles className="w-3 h-3" /> Nổi bật
                              </span>
                            )}
                            <span className="text-xs text-stone-400">
                              {post.publishDate} • {post.readTime}
                            </span>
                          </div>

                          <h3 className="font-bold text-stone-900 text-sm sm:text-base leading-snug truncate">
                            {post.title}
                          </h3>

                          <div className="flex items-center gap-2 mt-1.5 text-xs text-stone-500 font-mono">
                            <span className="text-stone-400">/{post.slug}</span>
                            <button
                              onClick={() => {
                                navigator.clipboard.writeText(`https://angigio.com/${post.slug}`);
                                showToast('Đã sao chép link!');
                              }}
                              className="text-stone-400 hover:text-stone-700"
                              title="Sao chép link"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                        <button
                          type="button"
                          onClick={() => handlePreviewExistingPost(post)}
                          className="p-2 rounded-lg text-amber-600 hover:text-amber-700 hover:bg-amber-50 transition-colors cursor-pointer"
                          title="Xem trước bài viết (Giao diện độc giả)"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleViewPostOnWeb(post.slug)}
                          className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200/60 transition-colors cursor-pointer"
                          title="Xem trên web"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => handleEditPost(post)}
                          className="flex items-center gap-1.5 py-1.5 px-3 rounded-lg text-xs font-bold text-orange-700 bg-orange-50 hover:bg-orange-100 border border-orange-200 transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Chỉnh Sửa</span>
                        </button>

                        <button
                          onClick={() => handleDeletePost(post)}
                          className="p-2 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          title="Xóa bài viết"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        ) : (
          /* ================= WORDPRESS VISUAL EDITOR VIEW ================= */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left 8 Cols: Main Document Editor */}
            <div className={isFullscreen ? "fixed inset-0 z-50 bg-stone-100 overflow-y-auto p-4 sm:p-6 space-y-4" : "lg:col-span-8 space-y-4"}>
              {/* STICKY TOP CONTROLS: Title, Slug, Tab Switcher & Word Ribbon Toolbar */}
              <div className={`sticky ${isFullscreen ? 'top-0' : 'top-16'} z-30 bg-white rounded-2xl border border-stone-200/90 shadow-md transition-all`}>
                {/* 1. Title & Permalink */}
                <div className="p-3.5 sm:p-4.5 space-y-2.5">
                  <input
                    type="text"
                    placeholder="Nhập tiêu đề bài viết tại đây..."
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      if (!editingPostId) {
                        setSlug(generateSlug(e.target.value));
                      }
                    }}
                    className="w-full text-lg sm:text-2xl font-black text-stone-900 placeholder-stone-300 border-none outline-none focus:ring-0 leading-tight"
                  />

                  {/* Permalink */}
                  <div className="flex items-center gap-1.5 text-xs text-stone-500 bg-stone-50 p-2 sm:p-2.5 rounded-xl border border-stone-200/80">
                    <Globe className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                    <span className="font-semibold text-stone-600">Đường dẫn:</span>
                    <span className="text-stone-400 font-mono">https://angigio.com/</span>
                    <input
                      type="text"
                      value={slug}
                      onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
                      onBlur={() => setSlug((prev) => generateSlug(prev))}
                      className="font-mono font-bold text-orange-700 bg-white border border-stone-300 px-2 py-0.5 rounded text-xs flex-1 focus:outline-none focus:ring-1 focus:ring-orange-500"
                      placeholder="duong-dan-bai-viet"
                    />
                  </div>
                </div>

                {/* 2. Sub Tabs (Trực quan vs Xem trước) */}
                <div className="px-3.5 py-2 bg-stone-50/80 border-t border-b border-stone-200/70 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditorSubTab('visual')}
                      className={`text-xs font-bold py-1.5 px-3 rounded-lg transition-colors cursor-pointer ${
                        editorSubTab === 'visual'
                          ? 'bg-stone-900 text-white shadow-xs'
                          : 'bg-white text-stone-600 hover:bg-stone-100 border border-stone-200'
                      }`}
                    >
                      Trực Quan (Word / WordPress)
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorSubTab('preview')}
                      className={`text-xs font-bold py-1.5 px-3 rounded-lg transition-colors cursor-pointer ${
                        editorSubTab === 'preview'
                          ? 'bg-stone-900 text-white shadow-xs'
                          : 'bg-white text-stone-600 hover:bg-stone-100 border border-stone-200'
                      }`}
                    >
                      Xem Trước Thực Tế
                    </button>
                  </div>

                  <span className="text-xs text-stone-400 hidden sm:inline">
                    Hỗ trợ định dạng Rich-Text & tự động tối ưu hóa SEO
                  </span>
                </div>

                {/* 3. Sticky Ribbon Toolbar */}
                {editorSubTab === 'visual' && (
                  <div className="bg-stone-50/90 rounded-b-2xl p-2 sm:p-2.5 flex flex-wrap items-center gap-1.5 text-stone-700 text-xs">
                    {/* Format Block (Headings) */}
                    <select
                      value={currentBlockFormat}
                      onChange={(e) => handleFormatBlockChange(e.target.value)}
                      className="bg-white border border-stone-300 rounded-lg px-2.5 py-1 text-xs font-semibold text-stone-700 focus:outline-none focus:ring-1 focus:ring-orange-500 shadow-2xs cursor-pointer"
                      title="Định dạng đoạn văn & tiêu đề (tự động nhận diện theo vị trí con trỏ)"
                    >
                      <option value="p">Đoạn văn (Normal)</option>
                      <option value="h1">Tiêu đề lớn (H1)</option>
                      <option value="h2">Tiêu đề mục (H2)</option>
                      <option value="h3">Tiêu đề phụ (H3)</option>
                      <option value="h4">Tiêu đề nhỏ (H4)</option>
                      <option value="blockquote">Trích dẫn (Quote)</option>
                      <option value="pre">Định dạng mã (Pre)</option>
                    </select>

                    {/* Font Size */}
                    <select
                      value={currentFontSize}
                      onChange={(e) => handleApplyFontSize(e.target.value)}
                      className="bg-white border border-stone-300 rounded-lg px-2 py-1 text-xs font-semibold text-stone-700 focus:outline-none focus:ring-1 focus:ring-orange-500 shadow-2xs cursor-pointer"
                      title="Cỡ chữ (tự động đồng bộ theo loại tiêu đề hoặc tùy chỉnh)"
                    >
                      <option value="2">Nhỏ (13px)</option>
                      <option value="3">Chuẩn (16px)</option>
                      <option value="4">Vừa (18px - H3)</option>
                      <option value="5">Lớn (24px - H2)</option>
                      <option value="6">Rất lớn (32px - H1)</option>
                      <option value="7">Cực lớn (36px)</option>
                    </select>

                    <div className="h-4 w-px bg-stone-300 mx-0.5" />

                    {/* Bold, Italic, Underline, Strikethrough, RemoveFormat */}
                    <button
                      type="button"
                      onClick={() => execCmd('bold')}
                      className="p-1.5 rounded-md hover:bg-stone-200 text-stone-800 font-bold transition-colors"
                      title="In đậm (Ctrl+B)"
                    >
                      <Bold className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execCmd('italic')}
                      className="p-1.5 rounded-md hover:bg-stone-200 text-stone-800 italic transition-colors"
                      title="In nghiêng (Ctrl+I)"
                    >
                      <Italic className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execCmd('underline')}
                      className="p-1.5 rounded-md hover:bg-stone-200 text-stone-800 underline transition-colors"
                      title="Gạch chân (Ctrl+U)"
                    >
                      <Underline className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execCmd('strikeThrough')}
                      className="p-1.5 rounded-md hover:bg-stone-200 text-stone-800 transition-colors"
                      title="Gạch ngang"
                    >
                      <Strikethrough className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveFormat}
                      className="p-1.5 rounded-md hover:bg-stone-200 text-stone-600 transition-colors"
                      title="Xóa định dạng vùng chọn"
                    >
                      <RemoveFormatting className="w-3.5 h-3.5" />
                    </button>

                    <div className="h-4 w-px bg-stone-300 mx-0.5" />

                    {/* Text Color Picker */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setIsTextColorPickerOpen(!isTextColorPickerOpen);
                          setIsBgColorPickerOpen(false);
                        }}
                        className="p-1.5 rounded-md hover:bg-stone-200 text-stone-800 flex items-center gap-0.5 transition-colors"
                        title="Màu chữ"
                      >
                        <Palette className="w-3.5 h-3.5 text-stone-700" />
                        <span className="w-2 h-1 bg-orange-600 rounded-full inline-block" />
                      </button>
                      {isTextColorPickerOpen && (
                        <div className="absolute top-full left-0 mt-1 bg-white border border-stone-200 rounded-xl shadow-xl p-2 z-40 w-44 grid grid-cols-4 gap-1.5 animate-fadeIn">
                          {TEXT_COLORS.map((c) => (
                            <button
                              key={c.value}
                              type="button"
                              onClick={() => handleApplyTextColor(c.value)}
                              className="w-7 h-7 rounded-lg border border-stone-200 hover:scale-110 transition-transform shadow-2xs flex items-center justify-center cursor-pointer"
                              style={{ backgroundColor: c.value }}
                              title={c.name}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Background Highlight Color Picker */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setIsBgColorPickerOpen(!isBgColorPickerOpen);
                          setIsTextColorPickerOpen(false);
                        }}
                        className="p-1.5 rounded-md hover:bg-stone-200 text-stone-800 flex items-center gap-0.5 transition-colors"
                        title="Màu nền / Đánh dấu văn bản"
                      >
                        <Highlighter className="w-3.5 h-3.5 text-amber-600" />
                        <span className="w-2 h-1 bg-amber-400 rounded-full inline-block" />
                      </button>
                      {isBgColorPickerOpen && (
                        <div className="absolute top-full left-0 mt-1 bg-white border border-stone-200 rounded-xl shadow-xl p-2 z-40 w-44 grid grid-cols-4 gap-1.5 animate-fadeIn">
                          {HIGHLIGHT_COLORS.map((c) => (
                            <button
                              key={c.value}
                              type="button"
                              onClick={() => handleApplyBgColor(c.value)}
                              className="w-7 h-7 rounded-lg border border-stone-300 hover:scale-110 transition-transform shadow-2xs flex items-center justify-center text-[10px] font-bold text-stone-600 cursor-pointer"
                              style={{ backgroundColor: c.value === 'transparent' ? '#ffffff' : c.value }}
                              title={c.name}
                            >
                              {c.value === 'transparent' ? '✕' : ''}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="h-4 w-px bg-stone-300 mx-0.5" />

                    {/* Alignment */}
                    <button
                      type="button"
                      onClick={() => execCmd('justifyLeft')}
                      className="p-1.5 rounded-md hover:bg-stone-200 text-stone-800 transition-colors"
                      title="Căn trái"
                    >
                      <AlignLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execCmd('justifyCenter')}
                      className="p-1.5 rounded-md hover:bg-stone-200 text-stone-800 transition-colors"
                      title="Căn giữa"
                    >
                      <AlignCenter className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execCmd('justifyRight')}
                      className="p-1.5 rounded-md hover:bg-stone-200 text-stone-800 transition-colors"
                      title="Căn phải"
                    >
                      <AlignRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execCmd('justifyFull')}
                      className="p-1.5 rounded-md hover:bg-stone-200 text-stone-800 transition-colors"
                      title="Căn đều hai bên"
                    >
                      <AlignJustify className="w-3.5 h-3.5" />
                    </button>

                    <div className="h-4 w-px bg-stone-300 mx-0.5" />

                    {/* Lists & Indentation */}
                    <button
                      type="button"
                      onClick={() => execCmd('insertUnorderedList')}
                      className="p-1.5 rounded-md hover:bg-stone-200 text-stone-800 transition-colors"
                      title="Danh sách dấu chấm"
                    >
                      <List className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execCmd('insertOrderedList')}
                      className="p-1.5 rounded-md hover:bg-stone-200 text-stone-800 transition-colors"
                      title="Danh sách số thứ tự"
                    >
                      <ListOrdered className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execCmd('indent')}
                      className="p-1.5 rounded-md hover:bg-stone-200 text-stone-800 transition-colors"
                      title="Tăng thụt lề"
                    >
                      <Indent className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execCmd('outdent')}
                      className="p-1.5 rounded-md hover:bg-stone-200 text-stone-800 transition-colors"
                      title="Giảm thụt lề"
                    >
                      <Outdent className="w-3.5 h-3.5" />
                    </button>

                    <div className="h-4 w-px bg-stone-300 mx-0.5" />

                    {/* Links */}
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        saveCurrentSelection();
                      }}
                      onClick={handleOpenLinkModal}
                      className="p-1.5 rounded-md hover:bg-orange-100 text-orange-700 flex items-center gap-1 font-bold transition-colors cursor-pointer"
                      title="Chèn liên kết (Bôi đen chữ hoặc chèn mới)"
                    >
                      <LinkIcon className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Chèn Link</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleToolbarUnlink}
                      className="p-1.5 rounded-md hover:bg-stone-200 text-stone-600 transition-colors"
                      title="Gỡ liên kết khỏi vùng chọn"
                    >
                      <Unlink className="w-3.5 h-3.5" />
                    </button>

                    <div className="h-4 w-px bg-stone-300 mx-0.5" />

                    {/* Media & Inserts */}
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        saveCurrentSelection();
                      }}
                      onClick={() => {
                        saveCurrentSelection();
                        placeInsertMarker();
                        setImagePickerMode('editor');
                        setImagePickerCategory('Tất Cả');
                        setImageSearchQuery('');
                        setIsImagePickerOpen(true);
                      }}
                      className="p-1.5 rounded-md hover:bg-stone-200 text-stone-800 flex items-center gap-1 font-medium transition-colors cursor-pointer"
                      title="Chèn hình ảnh từ thư viện vào vị trí con trỏ"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-stone-600" />
                      <span className="hidden sm:inline">Ảnh</span>
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        saveCurrentSelection();
                      }}
                      onClick={() => {
                        saveCurrentSelection();
                        placeInsertMarker();
                        setIsTableModalOpen(true);
                      }}
                      className="p-1.5 rounded-md hover:bg-stone-200 text-stone-800 flex items-center gap-1 font-medium transition-colors cursor-pointer"
                      title="Chèn bảng dữ liệu vào vị trí con trỏ"
                    >
                      <TableIcon className="w-3.5 h-3.5 text-stone-600" />
                      <span className="hidden sm:inline">Bảng</span>
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        saveCurrentSelection();
                      }}
                      onClick={() => {
                        saveCurrentSelection();
                        placeInsertMarker();
                        handleInsertCallout();
                      }}
                      className="p-1.5 rounded-md hover:bg-stone-200 text-stone-800 flex items-center gap-1 font-medium transition-colors cursor-pointer"
                      title="Thêm hộp mẹo hay vào vị trí con trỏ"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                      <span className="hidden sm:inline">Mẹo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => execCmd('insertHorizontalRule')}
                      className="p-1.5 rounded-md hover:bg-stone-200 text-stone-800 transition-colors"
                      title="Đường phân cách ngang"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>

                    <div className="h-4 w-px bg-stone-300 mx-0.5" />

                    {/* Undo / Redo */}
                    <button
                      type="button"
                      onClick={() => execCmd('undo')}
                      className="p-1.5 rounded-md hover:bg-stone-200 text-stone-800 transition-colors"
                      title="Hoàn tác (Ctrl+Z)"
                    >
                      <Undo className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execCmd('redo')}
                      className="p-1.5 rounded-md hover:bg-stone-200 text-stone-800 transition-colors"
                      title="Làm lại (Ctrl+Y)"
                    >
                      <Redo className="w-3.5 h-3.5" />
                    </button>

                    {/* Quick Save button right in editor toolbar */}
                    <button
                      type="button"
                      onClick={handleSavePost}
                      disabled={saving}
                      className="ml-auto flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-800 text-white text-xs font-bold py-1.5 px-3 rounded-lg shadow-2xs transition-colors cursor-pointer"
                      title="Lưu bài viết tức thì (Ctrl+S)"
                    >
                      {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      <span>{saving ? 'Đang Lưu...' : 'Lưu'}</span>
                    </button>

                    {/* Fullscreen Toggle */}
                    <button
                      type="button"
                      onClick={() => setIsFullscreen(!isFullscreen)}
                      className="p-1.5 rounded-md hover:bg-stone-200 text-stone-800 transition-colors ml-auto cursor-pointer"
                      title={isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình không phân tâm'}
                    >
                      {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                )}
              </div>

              {/* The Visual WYSIWYG Document Sheet */}
              <div
                className={`bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden relative transition-all ${
                  editorSubTab === 'visual' ? 'block' : 'hidden'
                }`}
              >
                {/* Document Page Canvas Styled Like Microsoft Word / WordPress Sheet */}
                <div className="p-4 sm:p-8 bg-stone-100/80 min-h-[680px] relative">
                    <div ref={editorSheetRef} className="max-w-4xl mx-auto bg-white rounded-xl shadow-md border border-stone-200/90 p-8 sm:p-14 min-h-[600px] relative">
                      <div
                        ref={editorRef}
                        contentEditable
                        onClick={(e) => {
                          handleEditorClick(e);
                          saveCurrentSelection();
                        }}
                        onInput={() => {
                          updateCounts();
                          detectCurrentBlockFormat();
                          saveCurrentSelection();
                        }}
                        onKeyUp={() => {
                          updateCounts();
                          detectCurrentBlockFormat();
                          saveCurrentSelection();
                        }}
                        onMouseUp={() => {
                          detectCurrentBlockFormat();
                          saveCurrentSelection();
                        }}
                        onFocus={() => {
                          saveCurrentSelection();
                        }}
                        className="prose prose-stone max-w-none focus:outline-none min-h-[500px] text-stone-800 leading-relaxed text-[16px] blog-editor-canvas"
                        style={{
                          wordBreak: 'break-word',
                        }}
                      />

                      {/* Interactive Image Resizer Selection Box & Drag Handles */}
                      {selectedImageEl && imageResizerRect && (
                        <>
                          <div
                            className={`image-resizer-overlay absolute pointer-events-none border-2 border-orange-500 rounded-xl z-20 ${
                              isResizingImage ? '' : 'transition-all duration-75'
                            }`}
                            style={{
                              top: `${imageResizerRect.top}px`,
                              left: `${imageResizerRect.left}px`,
                              width: `${imageResizerRect.width}px`,
                              height: `${imageResizerRect.height}px`,
                              boxShadow: '0 0 0 1px rgba(234, 88, 12, 0.4), 0 8px 24px -4px rgba(234, 88, 12, 0.25)',
                            }}
                          >
                            {/* 4 Corner Drag Handles */}
                            <div
                              onPointerDown={(e) => handleResizeStart(e, 'nw')}
                              className="absolute -top-2.5 -left-2.5 w-5 h-5 bg-white border-2 border-orange-600 rounded-md shadow-md cursor-nwse-resize pointer-events-auto hover:bg-orange-50 hover:scale-125 transition-transform flex items-center justify-center select-none"
                              title="Kéo góc để phóng to / thu nhỏ (Tây Bắc)"
                            >
                              <div className="w-1.5 h-1.5 bg-orange-600 rounded-full" />
                            </div>
                            <div
                              onPointerDown={(e) => handleResizeStart(e, 'ne')}
                              className="absolute -top-2.5 -right-2.5 w-5 h-5 bg-white border-2 border-orange-600 rounded-md shadow-md cursor-nesw-resize pointer-events-auto hover:bg-orange-50 hover:scale-125 transition-transform flex items-center justify-center select-none"
                              title="Kéo góc để phóng to / thu nhỏ (Đông Bắc)"
                            >
                              <div className="w-1.5 h-1.5 bg-orange-600 rounded-full" />
                            </div>
                            <div
                              onPointerDown={(e) => handleResizeStart(e, 'se')}
                              className="absolute -bottom-2.5 -right-2.5 w-5 h-5 bg-white border-2 border-orange-600 rounded-md shadow-md cursor-nwse-resize pointer-events-auto hover:bg-orange-50 hover:scale-125 transition-transform flex items-center justify-center select-none"
                              title="Kéo góc để phóng to / thu nhỏ (Đông Nam)"
                            >
                              <div className="w-1.5 h-1.5 bg-orange-600 rounded-full" />
                            </div>
                            <div
                              onPointerDown={(e) => handleResizeStart(e, 'sw')}
                              className="absolute -bottom-2.5 -left-2.5 w-5 h-5 bg-white border-2 border-orange-600 rounded-md shadow-md cursor-nesw-resize pointer-events-auto hover:bg-orange-50 hover:scale-125 transition-transform flex items-center justify-center select-none"
                              title="Kéo góc để phóng to / thu nhỏ (Tây Nam)"
                            >
                              <div className="w-1.5 h-1.5 bg-orange-600 rounded-full" />
                            </div>

                            {/* 2 Side Handles */}
                            <div
                              onPointerDown={(e) => handleResizeStart(e, 'w')}
                              className="absolute top-1/2 -left-2.5 -translate-y-1/2 w-4 h-7 bg-white border-2 border-orange-600 rounded-md shadow-md cursor-ew-resize pointer-events-auto hover:bg-orange-50 hover:scale-110 transition-transform flex items-center justify-center select-none"
                              title="Kéo cạnh trái để đổi chiều rộng"
                            >
                              <div className="w-0.5 h-3 bg-orange-600 rounded-full" />
                            </div>
                            <div
                              onPointerDown={(e) => handleResizeStart(e, 'e')}
                              className="absolute top-1/2 -right-2.5 -translate-y-1/2 w-4 h-7 bg-white border-2 border-orange-600 rounded-md shadow-md cursor-ew-resize pointer-events-auto hover:bg-orange-50 hover:scale-110 transition-transform flex items-center justify-center select-none"
                              title="Kéo cạnh phải để đổi chiều rộng"
                            >
                              <div className="w-0.5 h-3 bg-orange-600 rounded-full" />
                            </div>

                            {/* Live Dimension Indicator Pill */}
                            <div className="absolute -bottom-8 left-1/2 -translate-x-1/2 bg-stone-900/90 text-amber-300 text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full shadow-lg pointer-events-none whitespace-nowrap flex items-center gap-1.5 border border-stone-700">
                              <span>{imageResizerRect.isAuto ? 'Gốc' : `${imageResizerRect.percent}%`}</span>
                              <span className="text-stone-500">•</span>
                              <span className="text-stone-300 font-normal">
                                {Math.round(imageResizerRect.width)}×{Math.round(imageResizerRect.height)}px
                              </span>
                              {isResizingImage && <span className="text-orange-400 animate-pulse font-sans text-[10px] ml-1">(Đang kéo...)</span>}
                            </div>
                          </div>

                          {/* Floating Image Control Toolbar */}
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="image-resizer-toolbar absolute z-30 bg-stone-900/95 backdrop-blur-md text-white rounded-2xl shadow-2xl p-2 border border-stone-700/80 animate-fadeIn text-xs space-y-2 select-none max-w-[calc(100%-16px)]"
                            style={{
                              top: `${Math.max(8, imageResizerRect.top > 88 ? imageResizerRect.top - 84 : imageResizerRect.top + imageResizerRect.height + 14)}px`,
                              left: `${Math.max(8, Math.min(imageResizerRect.left + (imageResizerRect.width / 2) - 245, Math.max(8, (editorSheetRef.current?.clientWidth || 750) - 500)))}px`,
                            }}
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              {/* Current Proportional Width Badge */}
                              <div
                                className="px-2 py-1 rounded-lg bg-stone-800 text-amber-400 font-mono font-bold text-[11px] border border-stone-700/60 shrink-0"
                                title="Tỉ lệ hiển thị theo khung bài viết (tương xứng 100% ngoài trang)"
                              >
                                {imageResizerRect.isAuto ? 'Gốc' : `${imageResizerRect.percent}%`}
                              </div>

                              <div className="h-4 w-px bg-stone-700 mx-0.5 shrink-0" />

                              {/* Quick Size Presets */}
                              <div className="flex items-center gap-0.5 bg-stone-800/80 p-0.5 rounded-lg border border-stone-700/60">
                                {(['100%', '85%', '75%', '50%', '33%'] as const).map((preset) => {
                                  const num = parseInt(preset, 10);
                                  const isActive = !imageResizerRect.isAuto && imageResizerRect.percent === num;
                                  return (
                                    <button
                                      key={preset}
                                      type="button"
                                      onClick={() => handleApplyImagePreset(preset)}
                                      className={`px-2 py-1 rounded font-medium text-[11px] transition-colors cursor-pointer ${
                                        isActive
                                          ? 'bg-orange-600 text-white font-bold shadow-2xs'
                                          : 'hover:bg-stone-700 text-stone-200 hover:text-white'
                                      }`}
                                      title={`Kích thước ${preset} khung bài viết`}
                                    >
                                      {preset}
                                    </button>
                                  );
                                })}
                                <button
                                  type="button"
                                  onClick={() => handleApplyImagePreset('auto')}
                                  className={`px-2 py-1 rounded font-medium text-[11px] transition-colors cursor-pointer ${
                                    imageResizerRect.isAuto
                                      ? 'bg-amber-600 text-white font-bold shadow-2xs'
                                      : 'hover:bg-stone-700 text-amber-400 hover:text-amber-300'
                                  }`}
                                  title="Kích thước ảnh gốc (px thật của file ảnh); dùng các nút % để đồng bộ 1:1 giữa Admin và PC"
                                >
                                  Gốc
                                </button>
                              </div>

                              <div className="h-4 w-px bg-stone-700 mx-0.5 shrink-0" />

                              {/* Alignment Controls */}
                              <div className="flex items-center gap-0.5 bg-stone-800/80 p-0.5 rounded-lg border border-stone-700/60">
                                <button
                                  type="button"
                                  onClick={() => handleApplyImageAlignment('left')}
                                  className={`p-1.5 rounded transition-colors cursor-pointer ${
                                    imageAlignment === 'left' ? 'bg-orange-600 text-white' : 'text-stone-300 hover:text-white hover:bg-stone-700'
                                  }`}
                                  title="Canh trái (Chữ bao quanh bên phải)"
                                >
                                  <AlignLeft className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleApplyImageAlignment('center')}
                                  className={`p-1.5 rounded transition-colors cursor-pointer ${
                                    imageAlignment === 'center' ? 'bg-orange-600 text-white' : 'text-stone-300 hover:text-white hover:bg-stone-700'
                                  }`}
                                  title="Canh giữa"
                                >
                                  <AlignCenter className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleApplyImageAlignment('right')}
                                  className={`p-1.5 rounded transition-colors cursor-pointer ${
                                    imageAlignment === 'right' ? 'bg-orange-600 text-white' : 'text-stone-300 hover:text-white hover:bg-stone-700'
                                  }`}
                                  title="Canh phải (Chữ bao quanh bên trái)"
                                >
                                  <AlignRight className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <div className="h-4 w-px bg-stone-700 mx-0.5 shrink-0" />

                              {/* Edit Caption Button */}
                              <button
                                type="button"
                                onClick={() => setIsEditingImageCaption(!isEditingImageCaption)}
                                className={`flex items-center gap-1 px-2 py-1 rounded-lg font-medium text-[11px] transition-colors cursor-pointer ${
                                  isEditingImageCaption ? 'bg-amber-600 text-white' : 'bg-stone-800 hover:bg-stone-700 text-stone-200 hover:text-white'
                                }`}
                                title="Sửa hoặc thêm chú thích ảnh"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>Chú thích</span>
                              </button>

                              {/* Delete Image Button */}
                              <button
                                type="button"
                                onClick={handleDeleteSelectedImage}
                                className="p-1.5 rounded-lg bg-rose-900/60 hover:bg-rose-600 text-rose-200 hover:text-white transition-colors cursor-pointer ml-auto"
                                title="Xóa ảnh khỏi bài viết (Phím Delete)"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>

                              {/* Close Button */}
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedImageEl(null);
                                  setImageResizerRect(null);
                                  setIsEditingImageCaption(false);
                                }}
                                className="p-1.5 rounded-lg hover:bg-stone-800 text-stone-400 hover:text-white cursor-pointer"
                                title="Xong (Phím Esc)"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {/* Precision Proportional Width Slider */}
                            <div className="pt-1 border-t border-stone-800/90 flex items-center gap-2.5 px-1">
                              <span className="text-[11px] text-stone-400 font-medium shrink-0">Cân chỉnh tỉ lệ:</span>
                              <input
                                type="range"
                                min={15}
                                max={100}
                                step={1}
                                value={imageResizerRect.percent}
                                onChange={(e) => {
                                  const nextPct = Number(e.target.value);
                                  applyImagePercentSize(nextPct);
                                  requestAnimationFrame(() => updateResizerRect());
                                }}
                                onMouseUp={() => {
                                  updateCounts();
                                  saveCurrentSelection();
                                }}
                                onTouchEnd={() => {
                                  updateCounts();
                                  saveCurrentSelection();
                                }}
                                className="flex-1 h-1.5 accent-orange-500 cursor-pointer"
                                aria-label="Cân chỉnh kích thước ảnh theo phần trăm khung bài viết"
                              />
                              <span className="text-[11px] font-mono font-bold text-amber-300 w-9 text-right shrink-0">
                                {imageResizerRect.percent}%
                              </span>
                            </div>

                            {/* Expandable Caption Input row */}
                            {isEditingImageCaption && (
                              <div className="pt-1.5 border-t border-stone-800 flex items-center gap-2">
                                <input
                                  type="text"
                                  value={imageCaptionVal}
                                  onChange={(e) => setImageCaptionVal(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleSaveImageCaption();
                                    }
                                  }}
                                  placeholder="Nhập chú thích hiển thị dưới ảnh..."
                                  className="flex-1 bg-stone-800 border border-stone-700 rounded-lg px-2.5 py-1 text-white text-xs focus:outline-none focus:border-orange-500"
                                  autoFocus
                                />
                                <button
                                  type="button"
                                  onClick={handleSaveImageCaption}
                                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-2.5 py-1 rounded-lg text-xs transition-colors cursor-pointer"
                                >
                                  Lưu
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setIsEditingImageCaption(false)}
                                  className="text-stone-400 hover:text-white text-xs px-1 cursor-pointer"
                                >
                                  Hủy
                                </button>
                              </div>
                            )}
                          </div>
                        </>
                      )}

                      {/* Floating Interactive Link Toolbar (Anchored directly to clicked link) */}
                      {floatingLink && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute z-30 bg-stone-900 text-white rounded-xl shadow-2xl p-2.5 flex items-center gap-2 border border-stone-700 animate-fadeIn text-xs"
                          style={{
                            top: `${floatingLink.top}px`,
                            left: `${floatingLink.left}px`,
                          }}
                        >
                          {isEditingLinkInline ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={editingLinkUrl}
                                onChange={(e) => setEditingLinkUrl(e.target.value)}
                                className="bg-stone-800 border border-stone-600 rounded px-2.5 py-1 text-white text-xs w-60 focus:outline-none focus:border-orange-500 font-mono"
                                placeholder="https://... hoặc /duong-dan"
                                autoFocus
                              />
                              <button
                                type="button"
                                onClick={handleSaveFloatingLinkUrl}
                                className="bg-orange-600 hover:bg-orange-500 text-white px-2.5 py-1 rounded-md font-bold text-xs cursor-pointer shadow-xs"
                              >
                                Lưu URL
                              </button>
                              <button
                                type="button"
                                onClick={() => setIsEditingLinkInline(false)}
                                className="text-stone-400 hover:text-white px-1.5 py-1 text-xs cursor-pointer"
                              >
                                Hủy
                              </button>
                            </div>
                          ) : isEditingLinkText ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={editingLinkTextVal}
                                onChange={(e) => setEditingLinkTextVal(e.target.value)}
                                className="bg-stone-800 border border-stone-600 rounded px-2.5 py-1 text-white text-xs w-60 focus:outline-none focus:border-orange-500"
                                placeholder="Đổi chữ hiển thị của liên kết..."
                                autoFocus
                              />
                              <button
                                type="button"
                                onClick={handleSaveFloatingLinkText}
                                className="bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-1 rounded-md font-bold text-xs cursor-pointer shadow-xs"
                              >
                                Đổi chữ
                              </button>
                              <button
                                type="button"
                                onClick={() => setIsEditingLinkText(false)}
                                className="text-stone-400 hover:text-white px-1.5 py-1 text-xs cursor-pointer"
                              >
                                Hủy
                              </button>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-center gap-1.5 max-w-[170px] sm:max-w-[220px] truncate">
                                <LinkIcon className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                                <span className="font-mono text-stone-200 text-[11px] truncate">
                                  {floatingLink.url}
                                </span>
                              </div>

                              <div className="h-4 w-px bg-stone-700 mx-0.5" />

                              <a
                                href={floatingLink.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1.5 rounded-lg hover:bg-stone-800 text-stone-300 hover:text-white transition-colors"
                                title="Mở liên kết trong tab mới"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>

                              {/* Edit URL */}
                              <button
                                type="button"
                                onClick={() => {
                                  setIsEditingLinkInline(true);
                                  setIsEditingLinkText(false);
                                }}
                                className="p-1.5 rounded-lg hover:bg-stone-800 text-stone-300 hover:text-orange-400 transition-colors"
                                title="Sửa địa chỉ URL"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>

                              {/* Edit Anchor Text */}
                              <button
                                type="button"
                                onClick={() => {
                                  setIsEditingLinkText(true);
                                  setIsEditingLinkInline(false);
                                  setEditingLinkTextVal(floatingLink.targetEl.textContent || '');
                                }}
                                className="p-1.5 rounded-lg hover:bg-stone-800 text-stone-300 hover:text-emerald-400 transition-colors flex items-center gap-1 text-[11px] font-medium"
                                title="Đổi chữ hiển thị của link (Ví dụ: đổi từ link thô sang tên bài viết)"
                              >
                                <Type className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Sửa chữ</span>
                              </button>

                              {/* Add space if stuck */}
                              <button
                                type="button"
                                onClick={handleAddSpaceAfterFloatingLink}
                                className="p-1.5 rounded-lg hover:bg-stone-800 text-amber-300 hover:text-amber-200 transition-colors text-[11px] font-medium"
                                title="Thêm dấu cách sau liên kết nếu bị dính liền chữ"
                              >
                                <span>Tách cách</span>
                              </button>

                              {/* UNLINK BUTTON */}
                              <button
                                type="button"
                                onClick={handleRemoveFloatingLink}
                                className="flex items-center gap-1 bg-rose-600 hover:bg-rose-500 text-white px-2 py-1 rounded-lg font-bold text-[11px] transition-colors cursor-pointer shadow-xs ml-0.5"
                                title="Gỡ bỏ liên kết (giữ nguyên chữ)"
                              >
                                <Unlink className="w-3.5 h-3.5" />
                                <span>Gỡ link</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setFloatingLink(null)}
                                className="p-1.5 rounded-lg hover:bg-stone-800 text-stone-400 hover:text-white cursor-pointer ml-0.5"
                                title="Đóng thanh công cụ liên kết"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Status Bar at the bottom like Word & WordPress */}
                  <div className="bg-stone-50 border-t border-stone-200 px-4 sm:px-6 py-2 flex items-center justify-between text-xs text-stone-500">
                    <div className="flex items-center gap-3">
                      <span><strong>{editorWordCount}</strong> từ</span>
                      <span>•</span>
                      <span><strong>{editorCharCount}</strong> ký tự</span>
                      <span>•</span>
                      <span>Ước tính: ~{Math.max(1, Math.ceil(editorWordCount / 200))} phút đọc</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-stone-400">
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Trình soạn thảo trực quan (WYSIWYG Word / WordPress)</span>
                    </div>
                  </div>
                </div>

              {/* Live Preview Mode */}
              {editorSubTab === 'preview' && (
                <div className="bg-white rounded-2xl border border-stone-200 p-8 shadow-xs space-y-6">
                  <div className="border-b border-stone-200 pb-6">
                    <span className="text-xs font-bold px-2.5 py-1 rounded bg-orange-100 text-orange-800">
                      {category}
                    </span>
                    <h1 className="text-3xl font-extrabold text-stone-900 mt-3 leading-snug">
                      {title || 'Tiêu đề bài viết chưa có'}
                    </h1>
                    <div className="text-xs text-stone-500 mt-2">
                      {authorName} • {publishDate} • {readTime}
                    </div>
                  </div>

                  {coverImage && (
                    <img
                      src={coverImage}
                      alt={title}
                      className="w-full max-h-[420px] object-cover rounded-2xl border border-stone-200"
                    />
                  )}

                  <div
                    className="prose prose-stone max-w-none"
                    dangerouslySetInnerHTML={{
                      __html: editorRef.current ? editorRef.current.innerHTML : '',
                    }}
                  />
                </div>
              )}
            </div>

            {/* Right 4 Cols: WordPress Document Settings Sidebar (Sticky & Fixed) */}
            <div className="lg:col-span-4 space-y-5 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:pr-1.5 pb-10 overscroll-contain">
              {/* Yoast / RankMath SEO Optimizer & Google SERP Preview */}
              {(() => {
                const liveHtml = editorRef.current ? editorRef.current.innerHTML : '';
                const seoReport = analyzePostSeo({
                  title,
                  seoTitle,
                  slug: slug || generateSlug(title),
                  excerpt,
                  seoDescription,
                  focusKeyword,
                  htmlContent: liveHtml,
                  coverImage,
                  noIndex,
                });
                const scoreBadgeCls =
                  seoReport.rating === 'good'
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                    : seoReport.rating === 'ok'
                      ? 'bg-amber-100 text-amber-800 border-amber-200'
                      : 'bg-rose-100 text-rose-800 border-rose-200';
                const scoreBarCls =
                  seoReport.rating === 'good'
                    ? 'bg-emerald-500'
                    : seoReport.rating === 'ok'
                      ? 'bg-amber-500'
                      : 'bg-rose-500';
                const effectiveTitleLen = (seoTitle.trim() || (title ? `${title} | Hôm Nay Ăn Gì` : '')).length;
                const effectiveDescText = seoDescription.trim() || excerpt;

                return (
                  <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-xs space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-extrabold text-stone-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                        <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Tối Ưu SEO (Yoast / RankMath)</span>
                      </h3>
                      <span className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full border ${scoreBadgeCls}`}>
                        {seoReport.score}/100
                      </span>
                    </div>

                    {/* Score bar */}
                    <div className="space-y-1">
                      <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${scoreBarCls}`}
                          style={{ width: `${seoReport.score}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-stone-500">
                        <span className="font-semibold">{seoReport.ratingLabel}</span>
                        <span>{seoReport.wordCount} từ • {seoReport.headingCount} H2/H3 • {seoReport.internalLinkCount} link nội bộ</span>
                      </div>
                    </div>

                    {/* Focus Keyword */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-bold text-stone-700">Từ khóa chính (Focus Keyword):</label>
                        {!focusKeyword && title.trim() && (
                          <button
                            type="button"
                            onClick={() => setFocusKeyword(title.trim().split(/[:\-–|?]/)[0].trim().slice(0, 60))}
                            className="text-[10px] font-bold text-orange-600 hover:underline"
                          >
                            Gợi ý từ tiêu đề
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        value={focusKeyword}
                        onChange={(e) => setFocusKeyword(e.target.value)}
                        placeholder="VD: thịt heo làm món gì ngon"
                        className="w-full text-xs p-2 bg-stone-50 border border-stone-200 rounded-xl focus:bg-white focus:outline-none focus:ring-1 focus:ring-orange-500"
                      />
                    </div>

                    {/* Google SERP Preview */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-stone-600 flex items-center gap-1">
                          <Globe className="w-3 h-3 text-blue-600" />
                          Xem trước Google ({serpDevice === 'mobile' ? 'Mobile' : 'Desktop'})
                        </span>
                        <div className="flex items-center gap-1 bg-stone-100 p-0.5 rounded-lg">
                          <button
                            type="button"
                            onClick={() => setSerpDevice('desktop')}
                            className={`p-1 rounded ${serpDevice === 'desktop' ? 'bg-white shadow-2xs text-stone-900' : 'text-stone-400'}`}
                            title="Desktop Preview"
                          >
                            <Monitor className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setSerpDevice('mobile')}
                            className={`p-1 rounded ${serpDevice === 'mobile' ? 'bg-white shadow-2xs text-stone-900' : 'text-stone-400'}`}
                            title="Mobile Preview"
                          >
                            <Smartphone className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <div className={`bg-stone-50 p-3 rounded-xl border border-stone-200 text-xs space-y-1 ${serpDevice === 'mobile' ? 'max-w-[300px]' : ''}`}>
                        <div className="text-[11px] text-stone-500 flex items-center gap-1">
                          <span className="font-bold text-stone-700">angigio.com</span>
                          <span>›</span>
                          <span className="font-mono text-stone-500 truncate">/{slug || generateSlug(title) || 'bai-viet'}</span>
                        </div>
                        <div className="text-blue-700 font-bold text-sm leading-snug line-clamp-2">
                          {seoReport.effectiveTitle || 'Tiêu Đề Bài Viết Chuẩn SEO | Hôm Nay Ăn Gì'}
                        </div>
                        <div className="text-stone-600 line-clamp-2 text-[12px] leading-relaxed">
                          {effectiveDescText || 'Tóm tắt bài viết hấp dẫn, chứa từ khóa chính giúp tăng tỷ lệ nhấp chuột CTR từ công cụ tìm kiếm Google...'}
                        </div>
                      </div>
                    </div>

                    {/* Custom SEO Title */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-bold text-stone-700">Tiêu đề SEO (SEO Title - tùy chọn):</label>
                        <span className={`text-[10px] font-bold ${effectiveTitleLen >= 35 && effectiveTitleLen <= 65 ? 'text-emerald-600' : 'text-amber-600'}`}>
                          {effectiveTitleLen}/65
                        </span>
                      </div>
                      <input
                        type="text"
                        value={seoTitle}
                        onChange={(e) => setSeoTitle(e.target.value)}
                        placeholder={title ? `${title} | Hôm Nay Ăn Gì` : 'Để trống sẽ tự lấy theo tiêu đề bài viết'}
                        maxLength={200}
                        className="w-full text-xs p-2 bg-stone-50 border border-stone-200 rounded-xl focus:bg-white focus:outline-none focus:ring-1 focus:ring-orange-500"
                      />
                    </div>

                    {/* Excerpt / Meta Description */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-bold text-stone-700">Đoạn trích bài viết (Excerpt):</label>
                        <span className="text-[10px] text-stone-400">{excerpt.length} ký tự</span>
                      </div>
                      <textarea
                        rows={2}
                        value={excerpt}
                        onChange={(e) => setExcerpt(e.target.value)}
                        placeholder="Đoạn mở đầu hiển thị trên trang danh sách blog..."
                        className="w-full text-xs p-2 bg-stone-50 border border-stone-200 rounded-xl focus:bg-white focus:outline-none focus:ring-1 focus:ring-orange-500 leading-relaxed"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-bold text-stone-700">Meta Description (SEO - tùy chọn):</label>
                        <span className={`text-[10px] font-bold ${effectiveDescText.length >= 115 && effectiveDescText.length <= 165 ? 'text-emerald-600' : 'text-amber-600'}`}>
                          {effectiveDescText.length}/160
                        </span>
                      </div>
                      <textarea
                        rows={2}
                        value={seoDescription}
                        onChange={(e) => setSeoDescription(e.target.value)}
                        placeholder="Để trống sẽ tự dùng Đoạn trích (Excerpt) ở trên..."
                        maxLength={350}
                        className="w-full text-xs p-2 bg-stone-50 border border-stone-200 rounded-xl focus:bg-white focus:outline-none focus:ring-1 focus:ring-orange-500 leading-relaxed"
                      />
                    </div>

                    {/* NoIndex Toggle */}
                    <label className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer select-none pt-0.5">
                      <input
                        type="checkbox"
                        checked={noIndex}
                        onChange={(e) => setNoIndex(e.target.checked)}
                        className="rounded border-stone-300 text-orange-600 focus:ring-orange-500"
                      />
                      <span>Ẩn bài khỏi Google tìm kiếm (<code className="text-[10px] bg-stone-100 px-1 rounded">noindex</code>)</span>
                    </label>

                    {/* Detailed Checklist */}
                    <div className="border-t border-stone-100 pt-2.5">
                      <button
                        type="button"
                        onClick={() => setShowSeoDetails((v) => !v)}
                        className="w-full flex items-center justify-between text-xs font-bold text-stone-700 hover:text-stone-900"
                      >
                        <span>Checklist On-Page ({seoReport.checks.filter((c) => c.status === 'pass').length}/{seoReport.checks.length} đạt)</span>
                        {showSeoDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>

                      {showSeoDetails && (
                        <ul className="mt-2.5 space-y-2">
                          {seoReport.checks.map((item) => (
                            <li key={item.id} className="flex items-start gap-2 text-[11px] leading-snug">
                              {item.status === 'pass' ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                              ) : item.status === 'warn' ? (
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                              ) : (
                                <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                              )}
                              <div>
                                <div className="font-bold text-stone-800">{item.label}</div>
                                <div className="text-stone-500">{item.detail}</div>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Chuyên mục (Category) */}
              <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-xs space-y-3">
                <h3 className="font-extrabold text-stone-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                  <Folder className="w-3.5 h-3.5 text-orange-600" />
                  <span>Chuyên Mục</span>
                </h3>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as any)}
                  className="w-full text-xs font-bold p-2.5 bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-orange-500"
                >
                  {Array.from(new Set(BLOG_CATEGORIES.filter((c) => c !== 'Tất Cả'))).map((cat, idx) => (
                    <option key={`admin-category-opt-${cat}-${idx}`} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              {/* Thẻ (Tags) */}
              <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-xs space-y-3">
                <h3 className="font-extrabold text-stone-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-orange-600" />
                  <span>Thẻ Tag (Phân cách bằng dấu phẩy)</span>
                </h3>
                <input
                  type="text"
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  placeholder="Món ngon, Nấu ăn, Mẹo hay"
                  className="w-full text-xs p-2.5 bg-stone-50 border border-stone-200 rounded-xl focus:bg-white focus:outline-none focus:ring-1 focus:ring-orange-500"
                />
                <div className="flex flex-wrap gap-1 mt-1">
                  {tags
                    .split(',')
                    .map((t) => t.trim())
                    .filter(Boolean)
                    .map((t, idx) => (
                      <span key={idx} className="text-[10px] font-bold px-2 py-0.5 bg-stone-100 rounded text-stone-600">
                        #{t}
                      </span>
                    ))}
                </div>
              </div>

              {/* Ảnh đại diện (Cover Image) */}
              <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-extrabold text-stone-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-orange-600" />
                    <span>Ảnh Đại Diện (Cover Image)</span>
                  </h3>
                  <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                    Chuẩn SEO 50-60KB
                  </span>
                </div>

                {/* Hidden input for direct uploading from sidebar */}
                <input
                  type="file"
                  ref={sidebarFileInputRef}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadFile(f, true);
                    e.target.value = '';
                  }}
                  accept="image/*"
                  className="hidden"
                />

                {/* Cover Preview with Hover Action Overlay */}
                <div className="relative group rounded-xl overflow-hidden border border-stone-200 aspect-video bg-stone-100 shadow-xs">
                  {coverImage ? (
                    <img
                      src={coverImage}
                      alt="Cover preview"
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-stone-400 gap-1.5">
                      <ImageIcon className="w-8 h-8" />
                      <span className="text-xs">Chưa chọn ảnh đại diện</span>
                    </div>
                  )}

                  {/* Hover Overlay */}
                  <div className="absolute inset-0 bg-stone-900/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 p-3 backdrop-blur-[2px]">
                    <button
                      type="button"
                      onClick={() => {
                        setImagePickerMode('cover');
                        setImagePickerTab('preset');
                        setImagePickerCategory('Tất Cả');
                        setImageSearchQuery('');
                        setIsImagePickerOpen(true);
                      }}
                      className="px-3 py-1.5 bg-orange-600 hover:bg-orange-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-md transition-all cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Đổi ảnh khác</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => sidebarFileInputRef.current?.click()}
                      className="px-3 py-1.5 bg-white/95 hover:bg-white text-stone-800 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-md transition-all cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-stone-700" />
                      <span>Tải ảnh lên</span>
                    </button>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setImagePickerMode('cover');
                      setImagePickerTab('preset');
                      setImagePickerCategory('Tất Cả');
                      setImageSearchQuery('');
                      setIsImagePickerOpen(true);
                    }}
                    className="w-full text-xs font-bold py-2 px-2.5 bg-orange-600 hover:bg-orange-500 text-white rounded-xl shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                    <span>Đổi hình ảnh khác</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => sidebarFileInputRef.current?.click()}
                    className="w-full text-xs font-bold py-2 px-2.5 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer border border-stone-200"
                  >
                    <Upload className="w-3.5 h-3.5 shrink-0 text-stone-600" />
                    <span>Tải ảnh từ máy</span>
                  </button>
                </div>

                {/* Quick suggestions based on post keywords */}
                {quickCoverSuggestions.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-stone-100">
                    <label className="text-[11px] font-bold text-stone-600 flex items-center justify-between">
                      <span>Gợi ý ảnh nhanh theo bài viết:</span>
                      <span className="text-[10px] text-stone-400 font-normal">1-click để đổi</span>
                    </label>
                    <div className="grid grid-cols-4 gap-1.5">
                      {quickCoverSuggestions.map((item) => {
                        const isCurrent = coverImage === item.url;
                        return (
                          <button
                            key={item.url}
                            type="button"
                            onClick={() => {
                              applyAndSaveCoverImage(
                                item.url,
                                `Đã đổi và lưu ảnh đại diện: "${item.name}"!`
                              );
                            }}
                            className={`group relative aspect-video rounded-lg overflow-hidden border transition-all cursor-pointer ${
                              isCurrent
                                ? 'border-orange-500 ring-2 ring-orange-500/40 shadow-xs'
                                : 'border-stone-200 hover:border-orange-400 hover:shadow-xs'
                            }`}
                            title={`Chọn "${item.name}"`}
                          >
                            <img
                              src={item.url}
                              alt={item.name}
                              className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                            />
                            {isCurrent && (
                              <span className="absolute top-0.5 right-0.5 bg-orange-600 text-white p-0.5 rounded-full shadow-xs">
                                <Check className="w-2.5 h-2.5" />
                              </span>
                            )}
                            <span className="absolute inset-x-0 bottom-0 bg-stone-900/75 text-white text-[8px] font-semibold px-1 py-0.5 truncate text-center">
                              {item.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* URL input field */}
                <div className="pt-1">
                  <label className="block text-[10px] text-stone-400 font-medium mb-1">
                    Đường dẫn tệp ảnh (URL / Path):
                  </label>
                  <input
                    type="text"
                    value={coverImage}
                    onChange={(e) => setCoverImage(e.target.value)}
                    placeholder="/images/an-gi-cho-do-ngan.jpg"
                    className="w-full text-[11px] p-2 bg-stone-50 border border-stone-200 rounded-lg font-mono text-stone-600 focus:outline-none focus:bg-white focus:ring-1 focus:ring-orange-500"
                  />
                </div>
              </div>

              {/* Tác giả & Cài đặt bổ sung */}
              <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-xs space-y-3">
                <h3 className="font-extrabold text-stone-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-stone-600" />
                  <span>Tác Giả & Xuất Bản</span>
                </h3>

                <div className="space-y-3">
                  {/* Ảnh đại diện tác giả */}
                  <div className="p-3 bg-stone-50/90 border border-stone-200/80 rounded-xl space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-bold text-stone-700">
                        Ảnh đại diện tác giả:
                      </label>
                      {authorAvatar !== DEFAULT_AUTHOR_AVATAR_URL && (
                        <button
                          type="button"
                          onClick={() => setAuthorAvatar(DEFAULT_AUTHOR_AVATAR_URL)}
                          className="text-[10px] font-semibold text-stone-500 hover:text-orange-600 cursor-pointer"
                        >
                          Đặt lại mặc định
                        </button>
                      )}
                    </div>

                    <input
                      type="file"
                      ref={authorAvatarFileInputRef}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadAuthorAvatarFile(f);
                        e.target.value = '';
                      }}
                      accept="image/*"
                      className="hidden"
                    />

                    <div className="flex items-center gap-3">
                      <img
                        src={authorAvatar || DEFAULT_AUTHOR_AVATAR_URL}
                        alt={authorName || 'Ảnh đại diện tác giả'}
                        className="w-12 h-12 rounded-full object-cover ring-2 ring-orange-500/20 bg-white shrink-0 shadow-2xs"
                      />
                      <div className="flex flex-wrap gap-1.5 flex-1">
                        <button
                          type="button"
                          disabled={isUploadingAuthorAvatar}
                          onClick={() => authorAvatarFileInputRef.current?.click()}
                          className="px-2.5 py-1.5 bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                        >
                          <Upload className="w-3 h-3" />
                          <span>{isUploadingAuthorAvatar ? 'Đang tải...' : 'Tải ảnh lên'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setImagePickerMode('authorAvatar');
                            setImagePickerTab(userUploadedImages.length > 0 ? 'preset' : 'upload');
                            setImagePickerCategory(userUploadedImages.length > 0 ? 'Ảnh Của Bạn' : 'Tất Cả');
                            setImageSearchQuery('');
                            setIsImagePickerOpen(true);
                          }}
                          className="px-2.5 py-1.5 bg-white hover:bg-stone-100 text-stone-700 border border-stone-200 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <ImageIcon className="w-3 h-3" />
                          <span>Thư viện</span>
                        </button>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={authorAvatar}
                      onChange={(e) => setAuthorAvatar(e.target.value)}
                      placeholder="https://... hoặc /api/blog-sync?img=..."
                      className="w-full text-[11px] p-1.5 bg-white border border-stone-200 rounded-lg font-mono text-stone-600 focus:outline-none focus:ring-1 focus:ring-orange-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-stone-500 font-medium">Tên tác giả:</label>
                    <input
                      type="text"
                      value={authorName}
                      onChange={(e) => setAuthorName(e.target.value)}
                      className="w-full text-xs p-2 bg-stone-50 border border-stone-200 rounded-lg font-semibold focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-stone-500 font-medium">Vai trò / Chức danh:</label>
                    <input
                      type="text"
                      value={authorRole}
                      onChange={(e) => setAuthorRole(e.target.value)}
                      className="w-full text-xs p-2 bg-stone-50 border border-stone-200 rounded-lg focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-stone-500 font-medium">Thời gian đọc:</label>
                    <input
                      type="text"
                      value={readTime}
                      onChange={(e) => setReadTime(e.target.value)}
                      className="w-full text-xs p-2 bg-stone-50 border border-stone-200 rounded-lg focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-stone-500 font-medium">Ngày hiển thị:</label>
                    <input
                      type="text"
                      value={publishDate}
                      onChange={(e) => setPublishDate(e.target.value)}
                      className="w-full text-xs p-2 bg-stone-50 border border-stone-200 rounded-lg focus:outline-none"
                    />
                  </div>

                  <label className="flex items-center gap-2 pt-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={featured}
                      onChange={(e) => setFeatured(e.target.checked)}
                      className="rounded text-orange-600 focus:ring-orange-500 w-4 h-4"
                    />
                    <span className="text-xs font-bold text-stone-800">Đặt làm bài viết nổi bật (Featured)</span>
                  </label>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ================= MODAL: CHÈN LIÊN KẾT ================= */}
      {isLinkModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h3 className="font-extrabold text-stone-900 text-sm flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-orange-100 flex items-center justify-center text-orange-600">
                  <LinkIcon className="w-4 h-4" />
                </div>
                <span>Chèn Liên Kết Mới (Anchor Link)</span>
              </h3>
              <button
                onClick={() => setIsLinkModalOpen(false)}
                className="text-stone-400 hover:text-stone-700 p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Selection Guidance Tip */}
            <div className="bg-amber-50 border border-amber-200/80 rounded-xl p-3 text-xs text-amber-900 flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5 leading-relaxed">
                <p className="font-bold">Mẹo chèn liên kết đẹp & chuẩn SEO:</p>
                <p className="text-amber-800">
                  {linkModalText ? (
                    <span>
                      Đang gán liên kết cho chữ đã chọn:{' '}
                      <strong className="text-orange-700 bg-white px-1.5 py-0.5 rounded border border-amber-200">
                        "{linkModalText}"
                      </strong>
                    </span>
                  ) : (
                    <span>
                      Bạn có thể bôi đen chữ trong bài trước khi bấm <strong>"Chèn Link"</strong>, hoặc điền từ khóa vào ô <strong>"Văn bản hiển thị"</strong> bên dưới để tránh bị dán cả đường link thô.
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {/* URL Input */}
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Địa chỉ URL liên kết:
                </label>
                <input
                  type="text"
                  placeholder="https://angigio.com/cach-nau-pho-ga-ta-la-chanh hoặc /cach-nau-pho-ga-ta-la-chanh"
                  value={linkModalUrl}
                  onChange={(e) => {
                    const val = e.target.value;
                    setLinkModalUrl(val);
                    if (!linkModalText.trim() && val.trim()) {
                      const slugCandidate = val.trim().split('/').filter(Boolean).pop()?.toLowerCase();
                      const matched = posts.find((p) => p.slug?.toLowerCase() === slugCandidate);
                      if (matched) {
                        setLinkModalText(matched.title);
                      } else if (slugCandidate && slugCandidate.length > 2 && !slugCandidate.includes('.')) {
                        setLinkModalText(
                          slugCandidate.replace(/[-_]/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
                        );
                      }
                    }
                  }}
                  className="w-full text-xs p-2.5 bg-stone-50 border border-stone-200 rounded-xl focus:bg-white focus:outline-none focus:ring-1 focus:ring-orange-500 font-mono"
                  autoFocus
                />
              </div>

              {/* Anchor Text Input */}
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Văn bản hiển thị (Anchor text):
                </label>
                <input
                  type="text"
                  placeholder="Ví dụ: cách nấu phở gà ta lá chanh"
                  value={linkModalText}
                  onChange={(e) => setLinkModalText(e.target.value)}
                  className="w-full text-xs p-2.5 bg-stone-50 border border-stone-200 rounded-xl focus:bg-white focus:outline-none focus:ring-1 focus:ring-orange-500"
                />
                <p className="text-[11px] text-stone-400 mt-1">
                  Đây là từ ngữ người đọc nhìn thấy và bấm vào trên trang web.
                </p>
              </div>

              {/* Quick Select Internal Posts */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-xs font-bold text-stone-700">
                  <span className="flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-orange-600" />
                    <span>Gợi ý bài viết nội bộ (SEO Internal Links):</span>
                  </span>
                  <span className="text-[11px] font-normal text-stone-400">Bấm 1 chạm để tự điền</span>
                </div>

                <div className="max-h-36 overflow-y-auto space-y-1 border border-stone-200 rounded-xl p-1.5 bg-stone-50/50">
                  {posts
                    .filter((p) => p.slug !== slug)
                    .slice(0, 6)
                    .map((p) => {
                      const isSelected = linkModalUrl.includes(p.slug);
                      return (
                        <button
                          key={p.slug}
                          type="button"
                          onClick={() => {
                            setLinkModalUrl(`https://angigio.com/${p.slug}`);
                            if (!linkModalText.trim()) {
                              setLinkModalText(p.title);
                            }
                          }}
                          className={`w-full text-left p-2 rounded-lg text-xs flex items-center gap-2.5 transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-orange-100 text-orange-950 font-bold border border-orange-300'
                              : 'hover:bg-white text-stone-700 hover:text-stone-900 border border-transparent'
                          }`}
                        >
                          <img
                            src={p.coverImage || '/images/an-gi-cho-do-ngan.jpg'}
                            alt=""
                            className="w-7 h-7 rounded-md object-cover border border-stone-200 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold truncate leading-tight">{p.title}</div>
                            <div className="text-[10px] text-stone-400 font-mono truncate">/{p.slug}</div>
                          </div>
                          {isSelected && <Check className="w-4 h-4 text-orange-600 shrink-0" />}
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* Preview */}
              {(linkModalText || linkModalUrl) && (
                <div className="bg-stone-50 border border-stone-200 rounded-xl p-2.5 text-xs text-stone-600 flex items-center justify-between">
                  <span className="text-stone-400 text-[11px]">Xem trước liên kết:</span>
                  <span className="truncate max-w-[280px]">
                    <span className="text-orange-600 underline font-semibold">
                      {linkModalText || linkModalUrl}
                    </span>
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setIsLinkModalOpen(false)}
                className="text-xs px-3.5 py-2 rounded-lg text-stone-600 hover:bg-stone-100"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleInsertLink}
                className="text-xs px-4 py-2 rounded-lg font-bold bg-orange-600 hover:bg-orange-500 text-white cursor-pointer shadow-xs"
              >
                Chèn Liên Kết
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: CHỌN / ĐỔI / TẢI ẢNH ================= */}
      {isImagePickerOpen && (
        <div
          onClick={closeImagePicker}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-4xl w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] flex flex-col"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-orange-100 flex items-center justify-center text-orange-600 shrink-0">
                  <ImageIcon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-stone-900 text-sm sm:text-base">
                    {imagePickerMode === 'cover'
                      ? 'Chọn & Đổi Ảnh Đại Diện Cho Bài Viết'
                      : imagePickerMode === 'authorAvatar'
                        ? 'Chọn Ảnh Đại Diện Tác Giả'
                        : 'Chèn Hình Ảnh Minh Họa Vào Bài Viết'}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-stone-500">
                    {imagePickerMode === 'cover'
                      ? 'Chọn từ thư viện 260+ món ăn ngon hoặc tải ảnh mới lên chuẩn SEO 50-60KB'
                      : imagePickerMode === 'authorAvatar'
                        ? 'Chọn ảnh từ thư viện đã tải hoặc tải ảnh chân dung / logo tác giả mới'
                        : 'Hình ảnh chuẩn kích thước, tự động nén tối ưu SEO 50-60KB'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeImagePicker}
                className="text-stone-400 hover:text-stone-700 p-1.5 rounded-lg hover:bg-stone-100 transition-colors"
                title="Đóng cửa sổ"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="flex items-center border-b border-stone-200 gap-1 sm:gap-2">
              <button
                type="button"
                onClick={() => setImagePickerTab('preset')}
                className={`flex items-center gap-1.5 pb-2.5 px-3 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                  imagePickerTab === 'preset'
                    ? 'border-orange-600 text-orange-600'
                    : 'border-transparent text-stone-500 hover:text-stone-800'
                }`}
              >
                <ImageIcon className="w-4 h-4" />
                <span>Thư viện có sẵn ({allAvailableImages.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setImagePickerTab('upload')}
                className={`flex items-center gap-1.5 pb-2.5 px-3 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                  imagePickerTab === 'upload'
                    ? 'border-orange-600 text-orange-600'
                    : 'border-transparent text-stone-500 hover:text-stone-800'
                }`}
              >
                <Upload className="w-4 h-4" />
                <span>Tải ảnh lên từ máy tính</span>
                <span className="hidden sm:inline bg-emerald-100 text-emerald-800 text-[10px] font-extrabold px-1.5 py-0.5 rounded-md">
                  Nén 50-60KB
                </span>
              </button>

              <button
                type="button"
                onClick={() => setImagePickerTab('url')}
                className={`flex items-center gap-1.5 pb-2.5 px-3 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                  imagePickerTab === 'url'
                    ? 'border-orange-600 text-orange-600'
                    : 'border-transparent text-stone-500 hover:text-stone-800'
                }`}
              >
                <LinkIcon className="w-4 h-4" />
                <span>Nhập URL liên kết</span>
              </button>
            </div>

            {/* TAB 1: THƯ VIỆN HÌNH ẢNH CÓ SẴN */}
            {imagePickerTab === 'preset' && (
              <div className="flex-1 flex flex-col min-h-0 space-y-3">
                {/* Search & Categories */}
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Tìm món ăn nhanh: sườn, gà, phở, bò, cá, canh, bún, lẩu, xào, kho..."
                      value={imageSearchQuery}
                      onChange={(e) => setImageSearchQuery(e.target.value)}
                      className="w-full text-xs pl-9 pr-8 py-2 bg-stone-50 border border-stone-200 rounded-xl focus:bg-white focus:outline-none focus:ring-1 focus:ring-orange-500"
                    />
                    {imageSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setImageSearchQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Category Pills with item counts */}
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
                    {availableImageCategories.map((cat, idx) => {
                      const count = getCategoryImageCount(cat);
                      const isSelected = imagePickerCategory === cat;
                      return (
                        <button
                          key={`img-cat-pill-${cat}-${idx}`}
                          type="button"
                          onClick={() => setImagePickerCategory(cat)}
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                            isSelected
                              ? 'bg-orange-600 text-white shadow-2xs'
                              : 'bg-stone-100 hover:bg-stone-200 text-stone-700'
                          }`}
                        >
                          <span>{cat}</span>
                          <span
                            className={`text-[10px] px-1 py-0.2 rounded-full font-semibold ${
                              isSelected ? 'bg-orange-700/60 text-white' : 'bg-stone-200/80 text-stone-600'
                            }`}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Grid of Images */}
                <div className="overflow-y-auto flex-1 pr-1 border border-stone-100 rounded-xl p-2 bg-stone-50/50 min-h-[300px] max-h-[46vh]">
                  {filteredPickerImages.length === 0 ? (
                    <div className="h-48 flex flex-col items-center justify-center text-stone-400 gap-2">
                      <ImageIcon className="w-10 h-10 stroke-1" />
                      <p className="text-xs">Không tìm thấy hình ảnh nào phù hợp với từ khóa.</p>
                      <button
                        type="button"
                        onClick={() => {
                          setImageSearchQuery('');
                          setImagePickerCategory('Tất Cả');
                        }}
                        className="text-xs font-bold text-orange-600 hover:underline"
                      >
                        Xem tất cả hình ảnh
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                      {filteredPickerImages.map((img) => {
                        const isCurrentCover =
                          (imagePickerMode === 'cover' && coverImage === img.url) ||
                          (imagePickerMode === 'authorAvatar' && authorAvatar === img.url);
                        const isUserUploaded = img.category === 'Ảnh Của Bạn' || userUploadedImages.some((u) => u.url === img.url);
                        return (
                          <div
                            key={img.url}
                            onClick={() => {
                              if (imagePickerMode === 'cover') {
                                closeImagePicker();
                                applyAndSaveCoverImage(
                                  img.url,
                                  `Đã đổi và lưu ảnh đại diện: "${img.name}"!`
                                );
                              } else if (imagePickerMode === 'authorAvatar') {
                                setAuthorAvatar(img.url);
                                closeImagePicker();
                                showToast(
                                  `Đã chọn ảnh tác giả "${img.name}"! Hãy bấm Lưu Bài để cập nhật.`,
                                  'success'
                                );
                              } else {
                                handleInsertImage(img.url, img.name);
                              }
                            }}
                            className={`group relative flex flex-col p-2 rounded-xl border transition-all text-left cursor-pointer bg-white ${
                              isCurrentCover
                                ? 'border-orange-500 bg-orange-50/40 ring-2 ring-orange-500/20 shadow-xs'
                                : 'border-stone-200 hover:border-orange-500 hover:shadow-sm'
                            }`}
                          >
                            <div className="relative w-full aspect-square rounded-lg overflow-hidden mb-1.5 bg-stone-100">
                              <img
                                src={img.url}
                                alt={img.name}
                                loading="lazy"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                              />
                              {isCurrentCover && (
                                <span className="absolute top-1 right-1 bg-orange-600 text-white p-1 rounded-md shadow-xs flex items-center gap-1 text-[10px] font-bold z-10">
                                  <Check className="w-3 h-3" />
                                  <span className="hidden sm:inline">
                                    {imagePickerMode === 'authorAvatar' ? 'Đang chọn' : 'Ảnh bìa'}
                                  </span>
                                </span>
                              )}
                              {isUserUploaded && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteUserImage(img.url, img.name);
                                  }}
                                  className="absolute top-1 left-1 bg-red-600 hover:bg-red-700 text-white p-1.5 rounded-lg shadow-md transition-transform hover:scale-110 z-20 flex items-center justify-center opacity-90 hover:opacity-100"
                                  title="Xóa ảnh này khỏi danh sách tải lên"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <div className="absolute inset-0 bg-stone-900/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                <span className="bg-white text-stone-900 font-bold text-[11px] px-2.5 py-1 rounded-lg shadow-md">
                                  {imagePickerMode === 'cover'
                                    ? 'Chọn làm ảnh bìa'
                                    : imagePickerMode === 'authorAvatar'
                                      ? 'Chọn làm ảnh tác giả'
                                      : 'Chèn vào bài'}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-1 w-full">
                              <span className="text-[11px] font-bold text-stone-800 group-hover:text-orange-600 line-clamp-1 flex-1 leading-tight">
                                {img.name}
                              </span>
                              {isUserUploaded && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteUserImage(img.url, img.name);
                                  }}
                                  className="text-stone-400 hover:text-red-600 p-0.5 rounded transition-colors"
                                  title="Xóa ảnh tải lên"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                            <span className="text-[9px] text-stone-400 mt-0.5">{img.category}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {imagePickerMode === 'editor' && (
                  <div className="pt-1">
                    <input
                      type="text"
                      placeholder="Ghi chú thích ảnh (Caption tùy chọn trước khi bấm chọn)..."
                      value={imageCaption}
                      onChange={(e) => setImageCaption(e.target.value)}
                      className="w-full text-xs p-2 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none"
                    />
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: TẢI ẢNH LÊN TỪ MÁY TÍNH */}
            {imagePickerTab === 'upload' && (
              <div className="flex-1 flex flex-col min-h-0 space-y-4 overflow-y-auto pr-1">
                {/* Hidden File Input */}
                <input
                  type="file"
                  ref={fileUploadInputRef}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadFile(f, imagePickerMode === 'cover');
                    e.target.value = '';
                  }}
                  accept="image/png,image/jpeg,image/jpg,image/webp"
                  className="hidden"
                />

                {/* Drag & Drop Upload Zone */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingUpload(true);
                  }}
                  onDragLeave={() => setIsDraggingUpload(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingUpload(false);
                    const f = e.dataTransfer.files?.[0];
                    if (f) handleUploadFile(f, imagePickerMode === 'cover');
                  }}
                  onClick={() => fileUploadInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-2xl p-6 sm:p-8 text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-3 ${
                    isDraggingUpload
                      ? 'border-orange-500 bg-orange-50/60 scale-[0.99]'
                      : 'border-stone-300 hover:border-orange-500 hover:bg-orange-50/20 bg-stone-50/50'
                  }`}
                >
                  <div className="w-14 h-14 rounded-2xl bg-orange-100 flex items-center justify-center text-orange-600 shadow-xs">
                    <Upload className="w-7 h-7" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs sm:text-sm font-bold text-stone-800">
                      Kéo thả ảnh vào đây hoặc nhấp để chọn tệp từ máy tính
                    </p>
                    <p className="text-[11px] text-stone-500">
                      Hỗ trợ PNG, JPG, JPEG, WebP. Tối đa 20MB mỗi tệp.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      Tự động nén chuẩn SEO 50 KB - 60 KB
                    </span>
                  </div>
                </div>

                {/* Upload Status / Progress */}
                {isUploadingImage && (
                  <div className="p-4 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center gap-3 text-orange-800 text-xs font-bold animate-pulse">
                    <RefreshCw className="w-4 h-4 animate-spin text-orange-600" />
                    <span>Đang nén chuẩn SEO 50KB - 60KB và lưu trực tiếp lên Cloud...</span>
                  </div>
                )}

                {/* Upload Error */}
                {uploadError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{uploadError}</span>
                  </div>
                )}

                {/* Uploaded Success Preview */}
                {uploadedResult && !isUploadingImage && (
                  <div className="p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        Tải lên & nén thành công!
                      </span>
                      <span className="bg-emerald-600 text-white text-[11px] font-bold px-2 py-0.5 rounded-full shadow-2xs">
                        Dung lượng: {uploadedResult.sizeKb} KB (Chuẩn SEO)
                      </span>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="w-24 h-24 rounded-xl overflow-hidden border border-emerald-200 bg-white shrink-0 shadow-xs">
                        <img
                          src={uploadedResult.url}
                          alt="Uploaded"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="text-xs font-mono text-stone-700 truncate font-bold">
                          {uploadedResult.url}
                        </div>
                        <p className="text-[11px] text-stone-500">
                          Hình ảnh đã nén chuẩn SEO và lưu trực tiếp lên Cloud, sẵn sàng hiển thị ngay trên web.
                        </p>
                          <div className="pt-1 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                if (imagePickerMode === 'cover') {
                                  closeImagePicker();
                                  applyAndSaveCoverImage(
                                    uploadedResult.url,
                                    'Đã đặt và lưu làm ảnh đại diện bài viết!'
                                  );
                                } else if (imagePickerMode === 'authorAvatar') {
                                  setAuthorAvatar(uploadedResult.url);
                                  closeImagePicker();
                                  showToast('Đã chọn ảnh đại diện tác giả! Hãy bấm Lưu Bài để cập nhật.', 'success');
                                } else {
                                  handleInsertImage(uploadedResult.url, imageCaption);
                                }
                              }}
                              className="text-xs font-bold px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shadow-xs transition-colors cursor-pointer"
                            >
                              {imagePickerMode === 'cover'
                                ? '✓ Đặt Làm Ảnh Đại Diện Ngay'
                                : imagePickerMode === 'authorAvatar'
                                  ? '✓ Chọn Làm Ảnh Tác Giả'
                                  : '＋ Chèn Ảnh Này Vào Bài Viết'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteUserImage(uploadedResult.url, uploadedResult.filename || 'Ảnh vừa tải lên')}
                              className="text-xs font-bold px-3 py-2 bg-white hover:bg-red-50 text-red-600 border border-red-200 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                              title="Xóa ảnh vừa tải lên nếu không thích"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Xóa ảnh này</span>
                            </button>
                          </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* User's Previously Uploaded Images Gallery */}
                {userUploadedImages.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-stone-200">
                    <label className="block text-xs font-bold text-stone-700">
                      Ảnh bạn đã tải lên gần đây ({userUploadedImages.length} ảnh):
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {userUploadedImages.map((img) => (
                        <div
                          key={img.url}
                          onClick={() => {
                            if (imagePickerMode === 'cover') {
                              closeImagePicker();
                              applyAndSaveCoverImage(
                                img.url,
                                `Đã đổi và lưu ảnh đại diện: "${img.name}"!`
                              );
                            } else if (imagePickerMode === 'authorAvatar') {
                              setAuthorAvatar(img.url);
                              closeImagePicker();
                              showToast(`Đã chọn ảnh tác giả "${img.name}"! Hãy bấm Lưu Bài để cập nhật.`, 'success');
                            } else {
                              handleInsertImage(img.url, img.name);
                            }
                          }}
                          className="group relative flex flex-col p-2 rounded-xl border border-stone-200 hover:border-orange-500 hover:bg-orange-50/30 transition-all text-left cursor-pointer bg-white"
                        >
                          <div className="relative w-full aspect-square rounded-lg overflow-hidden mb-1 bg-stone-100">
                            <img
                              src={img.url}
                              alt={img.name}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteUserImage(img.url, img.name);
                              }}
                              className="absolute top-1 left-1 bg-red-600 hover:bg-red-700 text-white p-1.5 rounded-lg shadow-md transition-transform hover:scale-110 z-20 flex items-center justify-center opacity-90 hover:opacity-100"
                              title="Xóa ảnh này khỏi danh sách tải lên"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                            <div className="absolute inset-0 bg-stone-900/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                              <span className="bg-white text-stone-900 font-bold text-[10px] px-2 py-0.5 rounded shadow-sm">
                                {imagePickerMode === 'cover'
                                  ? 'Chọn làm bìa'
                                  : imagePickerMode === 'authorAvatar'
                                    ? 'Ảnh tác giả'
                                    : 'Chèn vào bài'}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-1 w-full">
                            <span className="text-[10px] font-bold text-stone-700 truncate flex-1">
                              {img.name}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteUserImage(img.url, img.name);
                              }}
                              className="text-stone-400 hover:text-red-600 p-0.5 rounded transition-colors"
                              title="Xóa ảnh tải lên"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: NHẬP URL LIÊN KẾT */}
            {imagePickerTab === 'url' && (
              <div className="flex-1 flex flex-col space-y-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    Địa chỉ URL hình ảnh:
                  </label>
                  <input
                    type="text"
                    placeholder="https://images.unsplash.com/... hoặc /images/mon-an.jpg"
                    value={customImageUrl}
                    onChange={(e) => setCustomImageUrl(e.target.value)}
                    className="w-full text-xs p-2.5 bg-stone-50 border border-stone-200 rounded-xl focus:bg-white focus:outline-none focus:ring-1 focus:ring-orange-500 font-mono"
                    autoFocus
                  />
                </div>

                {customImageUrl && (
                  <div className="p-3 rounded-xl border border-stone-200 bg-stone-50/50 space-y-2">
                    <label className="block text-[11px] font-bold text-stone-600">Xem trước ảnh:</label>
                    <div className="relative aspect-video max-h-48 rounded-lg overflow-hidden bg-stone-100 border border-stone-200">
                      <img
                        src={customImageUrl}
                        alt="Preview"
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = 'none';
                        }}
                      />
                    </div>
                  </div>
                )}

                {imagePickerMode === 'editor' && (
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Chú thích ảnh (Caption):
                    </label>
                    <input
                      type="text"
                      placeholder="Ví dụ: Đĩa sườn xào chua ngọt vàng ươm đậm vị..."
                      value={imageCaption}
                      onChange={(e) => setImageCaption(e.target.value)}
                      className="w-full text-xs p-2.5 bg-stone-50 border border-stone-200 rounded-xl focus:bg-white focus:outline-none focus:ring-1 focus:ring-orange-500"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Footer Buttons */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-100">
              <button
                type="button"
                onClick={closeImagePicker}
                className="text-xs px-4 py-2 rounded-xl text-stone-600 hover:bg-stone-100 transition-colors font-medium"
              >
                Đóng
              </button>
              {imagePickerTab === 'url' && customImageUrl && (
                <button
                  type="button"
                  onClick={() => {
                    if (imagePickerMode === 'cover') {
                      closeImagePicker();
                      applyAndSaveCoverImage(
                        customImageUrl.trim(),
                        'Đã đặt và lưu ảnh đại diện từ liên kết tùy chỉnh!'
                      );
                    } else if (imagePickerMode === 'authorAvatar') {
                      setAuthorAvatar(customImageUrl.trim());
                      closeImagePicker();
                      showToast('Đã đặt ảnh tác giả từ liên kết! Hãy bấm Lưu Bài để cập nhật.', 'success');
                    } else {
                      handleInsertImage(customImageUrl, imageCaption);
                    }
                  }}
                  className="text-xs px-4 py-2 rounded-xl font-bold bg-orange-600 hover:bg-orange-500 text-white cursor-pointer shadow-xs transition-colors"
                >
                  {imagePickerMode === 'cover'
                    ? 'Đặt Làm Ảnh Đại Diện'
                    : imagePickerMode === 'authorAvatar'
                      ? 'Đặt Ảnh Tác Giả'
                      : 'Chèn Ảnh Này'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: CHÈN BẢNG ================= */}
      {isTableModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h3 className="font-extrabold text-stone-900 text-sm flex items-center gap-1.5">
                <TableIcon className="w-4 h-4 text-orange-600" />
                <span>Chèn Bảng Dữ Liệu</span>
              </h3>
              <button onClick={() => setIsTableModalOpen(false)} className="text-stone-400 hover:text-stone-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Số dòng:</label>
                <input
                  type="number"
                  min={1}
                  max={15}
                  value={tableRows}
                  onChange={(e) => setTableRows(parseInt(e.target.value) || 2)}
                  className="w-full text-xs p-2 bg-stone-50 border border-stone-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Số cột:</label>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={tableCols}
                  onChange={(e) => setTableCols(parseInt(e.target.value) || 2)}
                  className="w-full text-xs p-2 bg-stone-50 border border-stone-200 rounded-lg"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setIsTableModalOpen(false)}
                className="text-xs px-3 py-1.5 rounded-lg text-stone-600"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleInsertTable}
                className="text-xs px-4 py-2 rounded-lg font-bold bg-orange-600 hover:bg-orange-500 text-white"
              >
                Tạo Bảng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: MỤC LƯU DATA & SAO LƯU BÀI VIẾT ================= */}
      {isDataModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl space-y-5 border border-stone-200">
            <div className="flex items-center justify-between border-b border-stone-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-200">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-stone-900 text-base sm:text-lg">
                    Mục Lưu Data & Quản Lý Dữ Liệu
                  </h3>
                  <p className="text-xs text-stone-500">
                    Bảo toàn bài viết và đồng bộ máy chủ an toàn 100%
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsDataModalOpen(false)}
                className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Information Status Card */}
            <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200/80 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-stone-500 font-medium">Tổng bài viết trong hệ thống:</span>
                <span className="font-bold text-stone-900">{posts.length} bài</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-stone-500 font-medium">Lưu trữ máy chủ:</span>
                <span className="font-mono text-[11px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  public/custom_blog_posts.json
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-stone-500 font-medium">Lưu trữ trình duyệt:</span>
                <span className="text-stone-700 font-bold">LocalStorage (Đang kích hoạt)</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-stone-500 font-medium">Sitemap Google:</span>
                <span className="text-emerald-600 font-bold flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> Tự động thêm link khi lưu
                </span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-3">
              {/* Option 1: Direct File for Other Web Servers */}
              <button
                type="button"
                onClick={handleExportServerJson}
                className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs sm:text-sm shadow-md transition-all cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <FileJson className="w-5 h-5 shrink-0" />
                  <div className="text-left">
                    <div>Tải File Chuẩn Cho Máy Chủ Khác (custom_blog_posts.json)</div>
                    <div className="text-[11px] font-normal text-amber-100">
                      Đặt file này vào thư mục public của Vercel, VPS, Nginx, Hosting để máy chủ đó xem được ngay
                    </div>
                  </div>
                </div>
                <span className="text-xs bg-amber-700 px-2.5 py-1 rounded-lg shrink-0">Tải JSON</span>
              </button>

              {/* Option 1b: Export deleted_posts.json */}
              <button
                type="button"
                onClick={handleExportDeletedJson}
                className="w-full flex items-center justify-between p-3 rounded-2xl bg-rose-50 hover:bg-rose-100 text-rose-800 font-bold text-xs sm:text-sm border border-rose-200 transition-all cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Trash2 className="w-4 h-4 text-rose-600 shrink-0" />
                  <div className="text-left">
                    <div>Tải File Danh Sách Bài Đã Xóa (deleted_posts.json)</div>
                    <div className="text-[11px] font-normal text-rose-600">
                      Đặt vào thư mục public khi deploy lại để ẩn vĩnh viễn các bài đã xóa trên mọi thiết bị
                    </div>
                  </div>
                </div>
                <span className="text-xs bg-rose-200 text-rose-800 px-2.5 py-1 rounded-lg shrink-0">Tải JSON</span>
              </button>

              {/* Option 2: Copy JSON to Clipboard */}
              <button
                type="button"
                onClick={handleCopyJsonToClipboard}
                className="w-full flex items-center justify-between p-3 rounded-2xl bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold text-xs sm:text-sm border border-stone-200 transition-all cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  {copiedDataJson ? <Check className="w-5 h-5 text-emerald-600 shrink-0" /> : <Copy className="w-5 h-5 text-stone-600 shrink-0" />}
                  <div className="text-left">
                    <div>{copiedDataJson ? 'Đã Sao Chép Vào Bộ Nhớ Đệm!' : 'Sao Chép Mã JSON Bài Viết (Clipboard)'}</div>
                    <div className="text-[11px] font-normal text-stone-500">
                      Dán trực tiếp vào file custom_blog_posts.json trên bất kỳ máy chủ nào
                    </div>
                  </div>
                </div>
                <span className="text-xs bg-stone-200 text-stone-700 px-2.5 py-1 rounded-lg shrink-0">
                  {copiedDataJson ? 'Đã chép' : 'Sao chép'}
                </span>
              </button>

              {/* Option 3: Full Backup */}
              <button
                type="button"
                onClick={handleExportData}
                className="w-full flex items-center justify-between p-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm shadow-xs transition-all cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <Download className="w-5 h-5 shrink-0" />
                  <div className="text-left">
                    <div>Lưu Bản Sao Lưu Đầy Đủ (Full Backup JSON)</div>
                    <div className="text-[11px] font-normal text-emerald-100">
                      Tải file sao lưu chứa toàn bộ lịch sử và bài viết để cất giữ an toàn
                    </div>
                  </div>
                </div>
                <span className="text-xs bg-emerald-700 px-2.5 py-1 rounded-lg shrink-0">Tải backup</span>
              </button>

              {/* Option 4: Import File */}
              <button
                type="button"
                onClick={() => {
                  fileImportRef.current?.click();
                }}
                className="w-full flex items-center justify-between p-3 rounded-2xl bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold text-xs sm:text-sm border border-stone-200 transition-all cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Upload className="w-5 h-5 text-stone-600 shrink-0" />
                  <div className="text-left">
                    <div>Khôi Phục / Nhập Bài Viết Từ File JSON (Import)</div>
                    <div className="text-[11px] font-normal text-stone-500">
                      Nạp danh sách bài viết từ file .json vào hệ thống máy chủ hiện tại
                    </div>
                  </div>
                </div>
                <span className="text-xs bg-stone-200 text-stone-700 px-2.5 py-1 rounded-lg shrink-0">Chọn file</span>
              </button>

              {/* Option 5: Sync with Remote Server URL */}
              <div className="p-3.5 rounded-2xl bg-stone-50 border border-stone-200 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-stone-900">
                  <Globe className="w-4 h-4 text-orange-600" />
                  <span>Kéo bài viết từ máy chủ web khác qua URL:</span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="url"
                    placeholder="https://may-chu-khac.com"
                    value={remoteServerUrl}
                    onChange={(e) => setRemoteServerUrl(e.target.value)}
                    className="flex-1 px-3 py-2 text-xs bg-white border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                  <button
                    type="button"
                    onClick={handleSyncFromRemoteUrl}
                    disabled={syncingRemote}
                    className="px-3.5 py-2 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-bold shrink-0 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {syncingRemote ? 'Đang kéo...' : 'Đồng bộ'}
                  </button>
                </div>
                <p className="text-[11px] text-stone-500">
                  Nhập địa chỉ máy chủ khác để lấy toàn bộ bài viết đã đăng về máy chủ này tự động.
                </p>
              </div>

              {/* Option 6: Push/Sync to Cloud Firestore & Local Server */}
              <button
                type="button"
                onClick={handleSyncAllData}
                disabled={syncingServer}
                className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs sm:text-sm transition-all cursor-pointer disabled:opacity-50"
              >
                <div className="flex items-center gap-3">
                  <RefreshCw className={`w-5 h-5 shrink-0 ${syncingServer ? 'animate-spin text-orange-400' : 'text-stone-300'}`} />
                  <div className="text-left">
                    <div>{syncingServer ? 'Đang Đồng Bộ...' : 'Đồng Bộ Dữ Liệu Lên Cloud & Máy Chủ'}</div>
                    <div className="text-[11px] font-normal text-stone-400">
                      Đẩy bài viết & danh sách xóa lên Cloud Firestore (và ghi file JSON nếu chạy server riêng)
                    </div>
                  </div>
                </div>
                <span className="text-xs bg-stone-800 text-stone-300 px-2.5 py-1 rounded-lg shrink-0">Đồng bộ</span>
              </button>
            </div>

            <div className="flex items-center justify-end pt-2 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setIsDataModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-stone-600 hover:bg-stone-100 transition-colors cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: XEM TRƯỚC BÀI VIẾT (PREVIEW) ================= */}
      {isPreviewModalOpen && previewData && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex flex-col p-2 sm:p-4 md:p-6 animate-fade-in">
          <div className="bg-white rounded-3xl w-full max-w-6xl mx-auto flex flex-col flex-1 shadow-2xl border border-stone-200 overflow-hidden">
            {/* Top Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-stone-900 text-white shrink-0 border-b border-stone-800">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center border border-amber-500/30">
                  <Eye className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-black text-white text-sm sm:text-base flex items-center gap-2">
                    <span>Xem Trước Bài Viết</span>
                    <span className="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded font-mono font-bold">
                      /{previewData.slug}
                    </span>
                  </h3>
                  <p className="text-[11px] text-stone-400">
                    Giao diện chuẩn 100% như độc giả nhìn thấy trên website
                  </p>
                </div>
              </div>

              {/* Center Device Switcher */}
              <div className="flex items-center bg-stone-800 p-1 rounded-xl border border-stone-700">
                <button
                  type="button"
                  onClick={() => setPreviewDevice('desktop')}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    previewDevice === 'desktop'
                      ? 'bg-orange-600 text-white shadow-xs'
                      : 'text-stone-400 hover:text-white'
                  }`}
                  title="Xem giao diện máy tính"
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Máy Tính</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('mobile')}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    previewDevice === 'mobile'
                      ? 'bg-orange-600 text-white shadow-xs'
                      : 'text-stone-400 hover:text-white'
                  }`}
                  title="Xem giao diện điện thoại"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Điện Thoại</span>
                </button>
              </div>

              {/* Right Action Buttons */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleViewPostOnWeb(previewData.slug)}
                  className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold py-2 px-3.5 rounded-xl shadow-xs transition-colors cursor-pointer"
                  title="Mở bài viết trực tiếp trên trang web"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Xem Trên Web</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsPreviewModalOpen(false)}
                  className="p-1.5 rounded-xl text-stone-400 hover:text-white hover:bg-stone-800 transition-colors cursor-pointer"
                  title="Đóng xem trước"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Preview Frame Body */}
            <div className="flex-1 overflow-y-auto bg-stone-100 p-3 sm:p-6 lg:p-8">
              <div
                className={`transition-all duration-300 mx-auto ${
                  previewDevice === 'mobile'
                    ? 'blog-preview-mobile max-w-md bg-stone-50 rounded-[32px] p-4 sm:p-6 shadow-2xl ring-8 ring-stone-900 border border-stone-300'
                    : 'max-w-4xl bg-stone-50 rounded-3xl p-6 sm:p-10 shadow-sm border border-stone-200/80'
                }`}
              >
                {/* Header Card */}
                <div className="bg-white rounded-3xl p-6 sm:p-8 border border-stone-200/80 shadow-xs mb-6">
                  <div className="flex flex-wrap items-center gap-2.5 mb-4">
                    <span className="px-3 py-1 bg-orange-100 text-orange-800 text-xs font-black uppercase tracking-wider rounded-lg">
                      {previewData.category}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-stone-500">
                      <Calendar className="w-3.5 h-3.5" />
                      {previewData.publishDate}
                    </span>
                    <span className="text-stone-300">•</span>
                    <span className="inline-flex items-center gap-1 text-xs text-stone-500">
                      <Clock className="w-3.5 h-3.5" />
                      {previewData.readTime}
                    </span>
                  </div>

                  <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-stone-900 leading-tight mb-4 tracking-tight">
                    {previewData.title}
                  </h1>

                  <p className="text-sm sm:text-base text-stone-600 leading-relaxed font-medium mb-6">
                    {previewData.excerpt}
                  </p>

                  {/* Author Bar */}
                  <div className="flex items-center gap-3.5 pt-4 border-t border-stone-100">
                    <img
                      src={previewData.author?.avatar || 'https://images.unsplash.com/photo-1577219491135-ce391730fb2c?w=120&auto=format&fit=crop&q=80'}
                      alt={previewData.author?.name || 'Tác giả'}
                      className="w-10 h-10 rounded-full object-cover ring-2 ring-orange-500/20"
                    />
                    <div>
                      <div className="font-extrabold text-stone-900 text-sm">
                        {previewData.author?.name || 'Bếp Trưởng Hôm Nay Ăn Gì'}
                      </div>
                      <div className="text-xs text-stone-500">
                        {previewData.author?.role || 'Chuyên gia Ẩm thực & Dinh dưỡng'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Cover Image */}
                {previewData.coverImage && (
                  <div className="mb-6 rounded-3xl overflow-hidden border border-stone-200/80 shadow-xs aspect-16/9 bg-stone-100">
                    <img
                      src={previewData.coverImage}
                      alt={previewData.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                {/* Main Rendered Content */}
                <div className="bg-white rounded-3xl p-6 sm:p-10 border border-stone-200/80 shadow-xs mb-6">
                  <div
                    className="blog-rich-content leading-relaxed text-stone-700 font-normal space-y-4"
                    dangerouslySetInnerHTML={{
                      __html: previewData.htmlContent || (previewData.content ? markdownToHtml(previewData.content) : '<p class="text-stone-400 italic">Chưa có nội dung bài viết...</p>')
                    }}
                  />

                  {/* Tags */}
                  {Array.isArray(previewData.tags) && previewData.tags.length > 0 && (
                    <div className="mt-8 pt-6 border-t border-stone-100">
                      <div className="flex items-center gap-2 text-xs font-bold text-stone-500 uppercase tracking-wider mb-3">
                        <Tag className="w-3.5 h-3.5" />
                        Thẻ chủ đề:
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {previewData.tags.map((tag, tIdx) => (
                          <span
                            key={tIdx}
                            className="px-3 py-1 bg-stone-100 text-stone-700 text-xs font-semibold rounded-lg"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between px-6 py-3 bg-white border-t border-stone-200 shrink-0">
              <span className="text-xs text-stone-500">
                Đang xem trước phiên bản: <span className="font-semibold text-stone-700">{previewDevice === 'mobile' ? 'Màn hình di động' : 'Màn hình máy tính'}</span>
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsPreviewModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-stone-600 hover:bg-stone-100 transition-colors cursor-pointer"
                >
                  Đóng & Tiếp Tục Sửa
                </button>
                <button
                  type="button"
                  onClick={() => handleViewPostOnWeb(previewData.slug)}
                  className="flex items-center gap-1.5 px-5 py-2 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Mở Trực Tiếp Trên Web</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: XÁC NHẬN XÓA BÀI VIẾT ================= */}
      {postToDelete && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 border border-stone-200">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-200 shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-black text-stone-900 text-base sm:text-lg">
                  Xác Nhận Xóa Bài Viết
                </h3>
                <p className="text-xs text-stone-500">
                  Hành động này sẽ xóa vĩnh viễn bài viết khỏi hệ thống và không thể khôi phục.
                </p>
              </div>
            </div>

            <div className="bg-stone-50 rounded-2xl p-3.5 border border-stone-200 space-y-1.5">
              <div className="text-[11px] font-bold text-stone-400 uppercase tracking-wider">Bài viết được chọn:</div>
              <div className="text-xs font-bold text-stone-900 line-clamp-2">
                {postToDelete.title}
              </div>
              <div className="text-[11px] font-mono text-stone-500 truncate">
                slug: /{postToDelete.slug}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setPostToDelete(null)}
                disabled={isDeletingPost}
                className="px-4 py-2 rounded-xl text-xs font-bold text-stone-600 hover:bg-stone-100 transition-colors cursor-pointer"
              >
                Hủy Bỏ
              </button>
              <button
                type="button"
                onClick={confirmDeletePost}
                disabled={isDeletingPost}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white transition-colors flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
              >
                {isDeletingPost ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang Xóa...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xác Nhận Xóa Vĩnh Viễn</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
