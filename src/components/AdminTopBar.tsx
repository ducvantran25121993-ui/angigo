import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  FilePlus2,
  Pencil,
  Mail,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { TabType, isBlogCategoryHubPath } from '../utils/navigation';
import { getContactMessages } from '../utils/contactStorage';

export const ADMIN_SESSION_STORAGE_KEY = 'angigio_admin_session';
export const ADMIN_SESSION_CHANGED_EVENT = 'angigio_admin_session_changed';

export interface StoredAdminSession {
  email: string;
  name?: string;
  avatar?: string;
  method: 'google';
  loginAt: string;
}

export function readStoredAdminSession(): StoredAdminSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(ADMIN_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.email !== 'string' || !parsed.email.trim()) {
      return null;
    }
    return parsed as StoredAdminSession;
  } catch {
    return null;
  }
}

interface AdminTopBarProps {
  activeTab: TabType;
  session: StoredAdminSession;
  onNavigateTab: (tab: TabType) => void;
  onLoggedOut: () => void;
}

function getCurrentBlogPostSlug(): string | null {
  if (typeof window === 'undefined') return null;
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  if (
    pathname === '/' ||
    pathname === '/blog' ||
    isBlogCategoryHubPath(pathname) ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname === '/quan-tri'
  ) {
    return null;
  }
  const stripped = pathname.replace(/^\/blog\//, '').replace(/^\/+|\/+$/g, '');
  if (!stripped || stripped.includes('/')) return null;
  return stripped;
}

export const AdminTopBar: React.FC<AdminTopBarProps> = ({
  activeTab,
  session,
  onNavigateTab,
  onLoggedOut,
}) => {
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [blogSlug, setBlogSlug] = useState<string | null>(() =>
    activeTab === 'blog' ? getCurrentBlogPostSlug() : null
  );
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    const syncSlug = () => {
      setBlogSlug(activeTab === 'blog' ? getCurrentBlogPostSlug() : null);
    };
    syncSlug();
    window.addEventListener('locationchange', syncSlug);
    window.addEventListener('popstate', syncSlug);
    return () => {
      window.removeEventListener('locationchange', syncSlug);
      window.removeEventListener('popstate', syncSlug);
    };
  }, [activeTab]);

  useEffect(() => {
    const syncUnread = () => {
      try {
        const msgs = getContactMessages();
        setUnreadCount(msgs.filter((m) => m.status === 'unread').length);
      } catch {
        setUnreadCount(0);
      }
    };
    syncUnread();
    window.addEventListener('angigio_new_message', syncUnread);
    window.addEventListener('angigio_messages_updated', syncUnread);
    window.addEventListener('storage', syncUnread);
    return () => {
      window.removeEventListener('angigio_new_message', syncUnread);
      window.removeEventListener('angigio_messages_updated', syncUnread);
      window.removeEventListener('storage', syncUnread);
    };
  }, []);

  const navigateAdminUrl = (targetUrl: string) => {
    if (typeof window === 'undefined') return;
    window.history.pushState({ tab: 'admin' }, '', targetUrl);
    onNavigateTab('admin');
    window.dispatchEvent(new Event('locationchange'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLinkClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    targetUrl: string
  ) => {
    if (e.ctrlKey || e.metaKey || e.button === 1) return;
    e.preventDefault();
    navigateAdminUrl(targetUrl);
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      const { logoutUser } = await import('../firebase');
      await logoutUser();
    } catch {
      // Clear local session even if Firebase logout is unavailable offline
    }
    try {
      localStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
      sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
    } catch {}
    window.dispatchEvent(new Event(ADMIN_SESSION_CHANGED_EVENT));
    setLoggingOut(false);
    onLoggedOut();
  };

  const displayName = session.name || session.email.split('@')[0] || 'Admin';

  return (
    <div
      role="region"
      aria-label="Thanh quản trị nhanh"
      className="sticky top-0 z-50 h-9 bg-stone-900 text-stone-100 border-b border-stone-800 shadow-sm text-xs"
    >
      <div className="max-w-7xl mx-auto h-full px-2.5 sm:px-6 lg:px-8 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
        {/* Left: WordPress-style quick actions */}
        <div className="flex items-center gap-0.5 sm:gap-1 min-w-0 shrink-0">
          <a
            href="/admin"
            onClick={(e) => handleLinkClick(e, '/admin')}
            className="inline-flex items-center gap-1.5 h-9 px-2 sm:px-2.5 font-semibold text-white hover:bg-stone-800 hover:text-orange-400 transition-colors whitespace-nowrap shrink-0"
            title="Vào bảng điều khiển quản trị"
          >
            <LayoutDashboard className="w-3.5 h-3.5 text-orange-400 shrink-0" />
            <span>Quản trị</span>
          </a>

          <a
            href="/admin?action=new"
            onClick={(e) => handleLinkClick(e, '/admin?action=new')}
            className="inline-flex items-center gap-1.5 h-9 px-2 sm:px-2.5 font-medium text-stone-200 hover:bg-stone-800 hover:text-orange-400 transition-colors whitespace-nowrap shrink-0"
            title="Soạn bài viết blog mới"
          >
            <FilePlus2 className="w-3.5 h-3.5 text-stone-400 shrink-0" />
            <span>Viết bài</span>
          </a>

          {blogSlug && (
            <a
              href={`/admin?edit=${encodeURIComponent(blogSlug)}`}
              onClick={(e) =>
                handleLinkClick(e, `/admin?edit=${encodeURIComponent(blogSlug)}`)
              }
              className="inline-flex items-center gap-1.5 h-9 px-2 sm:px-2.5 font-semibold bg-orange-600/90 hover:bg-orange-500 text-white transition-colors whitespace-nowrap shrink-0"
              title={`Sửa nhanh bài viết: ${blogSlug}`}
            >
              <Pencil className="w-3.5 h-3.5 shrink-0" />
              <span>Sửa bài này</span>
            </a>
          )}

          <a
            href="/admin?tab=inbox"
            onClick={(e) => handleLinkClick(e, '/admin?tab=inbox')}
            className="inline-flex items-center gap-1.5 h-9 px-2 sm:px-2.5 font-medium text-stone-200 hover:bg-stone-800 hover:text-orange-400 transition-colors whitespace-nowrap shrink-0"
            title="Mở hộp thư liên hệ"
          >
            <Mail className="w-3.5 h-3.5 text-stone-400 shrink-0" />
            <span className="hidden sm:inline">Hộp thư</span>
            {unreadCount > 0 && (
              <span className="inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold leading-none">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </a>
        </div>

        {/* Right: Logged-in admin identity & logout */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <span
            className="hidden md:inline-flex items-center gap-1.5 text-stone-300 pr-1 whitespace-nowrap"
            title={session.email}
          >
            {session.avatar ? (
              <img
                src={session.avatar}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="w-5 h-5 rounded-full object-cover border border-stone-600"
              />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            )}
            <span className="max-w-[140px] truncate">{displayName}</span>
          </span>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="inline-flex items-center gap-1 h-9 px-2 sm:px-2.5 text-stone-300 hover:bg-stone-800 hover:text-rose-400 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
            title="Đăng xuất tài khoản quản trị"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">{loggingOut ? 'Đang thoát...' : 'Đăng xuất'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
