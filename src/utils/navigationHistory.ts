import type { DiscoverSubSection } from './navigation';
import type { RegionId } from '../data/regionalCuisine';

export interface DiscoverSnapshot {
  sectionTab: DiscoverSubSection;
  regionId: RegionId;
  recipeCategory: string;
  recipeSearch: string;
  recipeLimit: number;
  dayId: string;
  mealSlot: 'lunch' | 'dinner';
}

export interface BlogSnapshot {
  page: number;
  category: string;
  search: string;
}

export interface CatalogSnapshot {
  category: string;
  meal: string;
  search: string;
}

export interface SnacksSnapshot {
  filter: 'all' | 'tra_sua' | 'an_vat';
  priceFilter: 'all' | 'under30' | '30to50' | 'above50';
  search: string;
}

export interface RestaurantsSnapshot {
  category: string;
  city: string;
  onlyPromo: boolean;
  onlyHighRating: boolean;
  viewMode: 'list' | 'map';
  search: string;
}

export interface NavSnapshot {
  navKey: string;
  url: string;
  scrollY: number;
  anchorId?: string;
  updatedAt: number;
  discover?: DiscoverSnapshot;
  blog?: BlogSnapshot;
  catalog?: CatalogSnapshot;
  snacks?: SnacksSnapshot;
  restaurants?: RestaurantsSnapshot;
}

const STORAGE_KEY = 'angigio_nav_snapshots_v1';
const MAX_SNAPSHOTS = 45;

const snapshotMap = new Map<string, NavSnapshot>();
let initialized = false;
let navCounter = 0;
let restoreCleanup: (() => void) | null = null;
let origPushStateRef: History['pushState'] | null = null;
let origReplaceStateRef: History['replaceState'] | null = null;
let activeViewSnapshotPatch: Partial<Omit<NavSnapshot, 'navKey' | 'url' | 'updatedAt'>> = {};

function createNavKey(): string {
  navCounter += 1;
  return `nav_${Date.now().toString(36)}_${navCounter.toString(36)}`;
}

function getCurrentUrl(): string {
  if (typeof window === 'undefined') return '/';
  return `${window.location.pathname}${window.location.search}`;
}

function getCurrentScrollY(): number {
  if (typeof window === 'undefined') return 0;
  return Math.max(0, Math.round(window.scrollY || document.documentElement.scrollTop || 0));
}

function loadFromSessionStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item && typeof item.navKey === 'string') {
          snapshotMap.set(item.navKey, item as NavSnapshot);
        }
      }
    }
  } catch {
    // Ignore storage access errors
  }
}

function persistToSessionStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Array.from(snapshotMap.values())
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_SNAPSHOTS);
    snapshotMap.clear();
    for (const entry of entries) {
      snapshotMap.set(entry.navKey, entry);
    }
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore quota/private mode errors
  }
}

export function ensureCurrentNavKey(): string {
  if (typeof window === 'undefined') return 'ssr';
  const state = window.history.state;
  if (state && typeof state === 'object' && typeof state.__navKey === 'string' && state.__navKey) {
    return state.__navKey;
  }
  const newKey = createNavKey();
  const nextState =
    state && typeof state === 'object' ? { ...state, __navKey: newKey } : { __navKey: newKey };
  try {
    const replaceFn = origReplaceStateRef || window.history.replaceState.bind(window.history);
    replaceFn(nextState, '', window.location.href);
  } catch {
    // Fallback if replaceState fails
  }
  return newKey;
}

export function getCurrentNavKey(): string | null {
  if (typeof window === 'undefined') return null;
  const state = window.history.state;
  if (state && typeof state === 'object' && typeof state.__navKey === 'string') {
    return state.__navKey;
  }
  return null;
}

export function getOriginNavKey(): string | null {
  if (typeof window === 'undefined') return null;
  const state = window.history.state;
  if (state && typeof state === 'object' && typeof state.__originKey === 'string') {
    return state.__originKey;
  }
  return null;
}

export function getOriginUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const state = window.history.state;
  if (state && typeof state === 'object' && typeof state.__originUrl === 'string') {
    return state.__originUrl;
  }
  return null;
}

export function getNavSnapshot(navKey?: string | null): NavSnapshot | null {
  if (!navKey) return null;
  return snapshotMap.get(navKey) || null;
}

export function getCurrentNavSnapshot(): NavSnapshot | null {
  return getNavSnapshot(getCurrentNavKey());
}

/**
 * Update the cached view state for the active page (and save current scrollY).
 */
export function saveCurrentViewState(
  patch?: Partial<Omit<NavSnapshot, 'navKey' | 'url' | 'updatedAt'>>,
  options?: { preserveScroll?: boolean }
): string {
  if (typeof window === 'undefined') return 'ssr';
  const navKey = ensureCurrentNavKey();
  const existing = snapshotMap.get(navKey);
  const currentUrl = getCurrentUrl();
  const scrollY = options?.preserveScroll && existing ? existing.scrollY : getCurrentScrollY();

  if (patch) {
    activeViewSnapshotPatch = {
      ...activeViewSnapshotPatch,
      ...patch,
    };
  }

  const next: NavSnapshot = {
    ...(existing || {}),
    ...(patch || {}),
    navKey,
    url: currentUrl,
    scrollY,
    updatedAt: Date.now(),
  };

  snapshotMap.set(navKey, next);
  persistToSessionStorage();
  return navKey;
}

/**
 * Track latest view state in memory so automatic pushState wrapping captures it too.
 */
export function setActiveViewPatch(
  patch: Partial<Omit<NavSnapshot, 'navKey' | 'url' | 'updatedAt'>>
): void {
  activeViewSnapshotPatch = {
    ...activeViewSnapshotPatch,
    ...patch,
  };
  const navKey = getCurrentNavKey();
  if (navKey) {
    const existing = snapshotMap.get(navKey);
    if (existing) {
      snapshotMap.set(navKey, {
        ...existing,
        ...patch,
        updatedAt: Date.now(),
      });
    }
  }
}

export function cancelPendingScrollRestore(): void {
  if (restoreCleanup) {
    restoreCleanup();
    restoreCleanup = null;
  }
}

/**
 * Restore scroll position (with multi-frame retries for React Suspense / dynamic list render).
 */
export function restoreScrollTarget(targetY: number, anchorId?: string): void {
  if (typeof window === 'undefined') return;
  cancelPendingScrollRestore();

  const safeY = Math.max(0, targetY);
  const timers: number[] = [];
  let rafId: number | null = null;
  let cancelled = false;

  const cleanup = () => {
    cancelled = true;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    for (const id of timers) {
      window.clearTimeout(id);
    }
    window.removeEventListener('wheel', onUserScrollIntent);
    window.removeEventListener('touchstart', onUserScrollIntent);
    window.removeEventListener('pointerdown', onUserScrollIntent);
    window.removeEventListener('keydown', onUserKeyIntent);
  };

  const onUserScrollIntent = () => cleanup();
  const onUserKeyIntent = (e: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) {
      cleanup();
    }
  };

  window.addEventListener('wheel', onUserScrollIntent, { passive: true });
  window.addEventListener('touchstart', onUserScrollIntent, { passive: true });
  window.addEventListener('pointerdown', onUserScrollIntent, { passive: true });
  window.addEventListener('keydown', onUserKeyIntent);

  const attemptRestore = (isFinalAttempt: boolean) => {
    if (cancelled) return;

    const maxScrollable = Math.max(
      0,
      document.documentElement.scrollHeight - window.innerHeight
    );

    if (safeY <= 0 && !anchorId) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      cleanup();
      return;
    }

    if (maxScrollable >= safeY - 60) {
      window.scrollTo({ top: safeY, left: 0, behavior: 'instant' });
      if (Math.abs((window.scrollY || 0) - safeY) <= 8 && isFinalAttempt) {
        cleanup();
      }
      return;
    }

    if (isFinalAttempt) {
      if (anchorId) {
        const el = document.getElementById(anchorId);
        if (el) {
          el.scrollIntoView({ behavior: 'instant', block: 'center' });
          cleanup();
          return;
        }
      }
      window.scrollTo({ top: Math.min(safeY, maxScrollable), left: 0, behavior: 'instant' });
      cleanup();
    }
  };

  rafId = requestAnimationFrame(() => {
    attemptRestore(false);
    rafId = requestAnimationFrame(() => attemptRestore(false));
  });

  const retryDelays = [50, 120, 240, 420];
  retryDelays.forEach((delay, idx) => {
    const t = window.setTimeout(() => {
      attemptRestore(idx === retryDelays.length - 1);
    }, delay);
    timers.push(t);
  });

  restoreCleanup = cleanup;
}

export function restoreScrollForSnapshot(snapshot: NavSnapshot | null): boolean {
  if (!snapshot) return false;
  restoreScrollTarget(snapshot.scrollY, snapshot.anchorId);
  return true;
}

export function restoreScrollForCurrentEntry(): boolean {
  const navKey = getCurrentNavKey();
  const snap = getNavSnapshot(navKey);
  if (snap) {
    restoreScrollTarget(snap.scrollY, snap.anchorId);
    return true;
  }
  return false;
}

/**
 * Initialize global history wrapping and passive scroll tracking once per app load.
 */
export function initNavigationHistory(): void {
  if (typeof window === 'undefined' || initialized) return;
  initialized = true;

  loadFromSessionStorage();

  if ('scrollRestoration' in window.history) {
    try {
      window.history.scrollRestoration = 'manual';
    } catch {
      // Ignore read-only environments
    }
  }

  origPushStateRef = window.history.pushState.bind(window.history);
  origReplaceStateRef = window.history.replaceState.bind(window.history);

  // Stamp initial entry
  ensureCurrentNavKey();

  // Wrap pushState so EVERY forward navigation automatically snapshots previous scroll + origin
  window.history.pushState = function wrappedPushState(
    data: any,
    unused: string,
    url?: string | URL | null
  ) {
    cancelPendingScrollRestore();

    const prevKey = ensureCurrentNavKey();
    const prevUrl = getCurrentUrl();
    const prevScrollY = getCurrentScrollY();
    const existingPrev = snapshotMap.get(prevKey);

    snapshotMap.set(prevKey, {
      ...(existingPrev || {}),
      ...activeViewSnapshotPatch,
      navKey: prevKey,
      url: prevUrl,
      scrollY: prevScrollY,
      updatedAt: Date.now(),
    });
    persistToSessionStorage();

    // Reset transient per-view patch for the incoming view
    activeViewSnapshotPatch = {};

    const nextKey = createNavKey();
    const baseState = data && typeof data === 'object' ? { ...data } : {};
    const enrichedState = {
      ...baseState,
      __navKey: nextKey,
      __originKey: prevKey,
      __originUrl: prevUrl,
    };

    return origPushStateRef!(enrichedState, unused, url);
  };

  // Preserve __navKey / __originKey / __originUrl across replaceState calls (e.g. canonicalization)
  window.history.replaceState = function wrappedReplaceState(
    data: any,
    unused: string,
    url?: string | URL | null
  ) {
    const curState =
      window.history.state && typeof window.history.state === 'object' ? window.history.state : {};
    const curKey =
      typeof curState.__navKey === 'string' && curState.__navKey ? curState.__navKey : createNavKey();

    const baseState = data && typeof data === 'object' ? { ...data } : {};
    const enrichedState = {
      ...baseState,
      __navKey: typeof baseState.__navKey === 'string' ? baseState.__navKey : curKey,
      ...(curState.__originKey && !baseState.__originKey ? { __originKey: curState.__originKey } : {}),
      ...(curState.__originUrl && !baseState.__originUrl ? { __originUrl: curState.__originUrl } : {}),
    };

    return origReplaceStateRef!(enrichedState, unused, url);
  };

  // Keep current entry's scrollY updated while user scrolls (throttled)
  let scrollSaveTimer: number | null = null;
  const recordScroll = () => {
    const navKey = getCurrentNavKey();
    if (!navKey) return;
    const existing = snapshotMap.get(navKey);
    snapshotMap.set(navKey, {
      ...(existing || {}),
      ...activeViewSnapshotPatch,
      navKey,
      url: getCurrentUrl(),
      scrollY: getCurrentScrollY(),
      updatedAt: Date.now(),
    });
  };

  window.addEventListener(
    'scroll',
    () => {
      if (scrollSaveTimer !== null) return;
      scrollSaveTimer = window.setTimeout(() => {
        scrollSaveTimer = null;
        recordScroll();
      }, 120);
    },
    { passive: true }
  );

  window.addEventListener('pagehide', () => {
    recordScroll();
    persistToSessionStorage();
  });
}
