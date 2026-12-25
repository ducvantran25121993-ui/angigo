import React, { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { Navbar } from './components/Navbar';
import { FoodTarot } from './components/FoodTarot';
import { CrossLinkEcosystemSection, HomepageBlogCategoriesSection } from './components/CrossLinkEcosystemSection';
import { OrderToast } from './components/OrderToast';
import { Footer } from './components/Footer';
import {
  AdminTopBar,
  readStoredAdminSession,
  StoredAdminSession,
  ADMIN_SESSION_CHANGED_EVENT,
  ADMIN_SESSION_STORAGE_KEY,
} from './components/AdminTopBar';
import { Dish, AffiliateConfig, ClickRecord, UserLocation } from './types';
import { INITIAL_DISHES } from './data/dishes';
import { DEFAULT_AFFILIATE_CONFIG } from './utils/affiliate';
import {
  getStoredUserLocation,
  saveUserLocation,
  autoDetectUserLocation,
  formatLocationDisplay,
  isAutoDetectLocationEnabled,
} from './utils/location';
import { getTabFromUrl, updateTabSEO, updateRegionSEO, TAB_CONFIG, TabType, isBlogPostSlug, isBlogCategoryHubPath } from './utils/navigation';
import { initNavigationHistory, restoreScrollForCurrentEntry } from './utils/navigationHistory';
import { getRegionFromUrl, isRegionPath } from './data/regionalCuisine';
import { findDishByRecipeSlug } from './data/recipeSlugs';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ErrorBoundary } from './components/ErrorBoundary';

import { FoodDiscoveryPage } from './components/FoodDiscoveryPage';
import { AboutPage } from './components/AboutPage';
import { ContactPage } from './components/ContactPage';
import { PrivacyPolicyPage } from './components/PrivacyPolicyPage';
import { TermsOfServicePage } from './components/TermsOfServicePage';
import { EditorialPolicyPage } from './components/EditorialPolicyPage';
import { Breadcrumbs } from './components/Breadcrumbs';
import { BlogPage } from './components/BlogPage';

// Code-split heavy pages and modals for lightning-fast mobile loading
const LuckyWheel = lazy(() => import('./components/LuckyWheel').then((m) => ({ default: m.LuckyWheel })));
const AIAssistant = lazy(() => import('./components/AIAssistant').then((m) => ({ default: m.AIAssistant })));
const DishCatalog = lazy(() => import('./components/DishCatalog').then((m) => ({ default: m.DishCatalog })));
const SnacksTeaPage = lazy(() => import('./components/SnacksTeaPage').then((m) => ({ default: m.SnacksTeaPage })));
const MealPlanner = lazy(() => import('./components/MealPlanner').then((m) => ({ default: m.MealPlanner })));
const AdminBlogPage = lazy(() => import('./components/AdminBlogPage').then((m) => ({ default: m.AdminBlogPage })));
const RestaurantsPage = lazy(() => import('./components/RestaurantsPage').then((m) => ({ default: m.RestaurantsPage })));
const AffiliateModal = lazy(() => import('./components/AffiliateModal').then((m) => ({ default: m.AffiliateModal })));
const DishDetailModal = lazy(() => import('./components/DishDetailModal').then((m) => ({ default: m.DishDetailModal })));
const LocationModal = lazy(() => import('./components/LocationModal').then((m) => ({ default: m.LocationModal })));
const SeoContentFaq = lazy(() => import('./components/SeoContentFaq').then((m) => ({ default: m.SeoContentFaq })));

const DeferredSeoContentFaq: React.FC<{ activeTab: TabType; onNavigate: (tab: TabType) => void }> = ({ activeTab, onNavigate }) => {
  const [shouldLoad, setShouldLoad] = useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    if ('IntersectionObserver' in window && containerRef.current) {
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries[0].isIntersecting) {
            setShouldLoad(true);
            observer.disconnect();
          }
        },
        { rootMargin: '350px' }
      );
      observer.observe(containerRef.current);
      return () => observer.disconnect();
    } else {
      const timer = setTimeout(() => setShouldLoad(true), 4000);
      return () => clearTimeout(timer);
    }
  }, []);

  return (
    <div ref={containerRef}>
      {shouldLoad && (
        <Suspense fallback={null}>
          <SeoContentFaq activeTab={activeTab} onNavigate={onNavigate} />
        </Suspense>
      )}
    </div>
  );
};

export default function App() {
  const [activeTab, setActiveTab] = useState<TabType>(() => {
    if (typeof window !== 'undefined') {
      initNavigationHistory();
    }
    const tab = getTabFromUrl();
    if (typeof window !== 'undefined') {
      const pathname = window.location.pathname.replace(/\/$/, '') || '/';
      if (pathname === '/mon-ngon/lich-an-theo-tuan' || pathname === '/len-lich-an' || pathname === '/lich-an' || pathname === '/thuc-don-tuan' || pathname === '/meal-planner') {
        window.history.replaceState({ tab: 'planner' }, '', '/lich-an-theo-tuan');
      } else if (pathname === '/tra-sua-an-vat' || pathname === '/tra-sua' || pathname === '/an-vat') {
        window.history.replaceState({ tab: 'snacks' }, '', '/do-uong-an-vat');
      } else if (pathname === '/kham-pha-am-thuc/am-thuc-vung-mien' || pathname === '/kham-pha-am-thuc' || pathname === '/kham-pha') {
        window.history.replaceState({ tab: 'discover', sub: 'region' }, '', '/am-thuc-vung-mien');
      } else if (pathname === '/kham-pha-am-thuc/thuc-don-moi-ngay') {
        window.history.replaceState({ tab: 'discover', sub: 'daily' }, '', '/thuc-don-moi-ngay');
      } else if (pathname === '/kham-pha-am-thuc/cach-nau-mon-ngon') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-nau-mon-ngon');
      } else if (pathname === '/am-thuc-vung-mien/mien-bac') {
        window.history.replaceState({ tab: 'discover', sub: 'region', region: 'bac' }, '', '/am-thuc-mien-bac');
      } else if (pathname === '/am-thuc-vung-mien/mien-trung') {
        window.history.replaceState({ tab: 'discover', sub: 'region', region: 'trung' }, '', '/am-thuc-mien-trung');
      } else if (pathname === '/am-thuc-vung-mien/mien-nam' || pathname === '/am-thuc-mien-nam-sai-gon') {
        window.history.replaceState({ tab: 'discover', sub: 'region', region: 'nam' }, '', '/am-thuc-mien-nam');
      } else if (pathname === '/am-thuc-vung-mien/mien-tay' || pathname === '/am-thuc-mien-tay-song-nuoc') {
        window.history.replaceState({ tab: 'discover', sub: 'region', region: 'mientay' }, '', '/am-thuc-mien-tay');
      } else if (
        pathname === '/cach-lam-ga-ran-han-quoc-vang-gion-rum-thom-ngon-bat-bai' ||
        pathname === '/cach-lam-ga-ran-han-quoc-vang-gion-rum-thom-ngon' ||
        pathname === '/cach-lam-ga-ran-han-quoc' ||
        pathname === '/cach-nau-ga-ran-han-quoc' ||
        pathname === '/cach-nau-ga-ran-gion-cay' ||
        pathname === '/cach-nau-ga-ran'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-ga-ran-han-quoc-gion-cay');
      } else if (
        pathname === '/cach-lam-doi-sun-nuong-da-gion-thit-mem-thom-lung-khoi-than' ||
        pathname === '/cach-lam-doi-sun-nuong-da-gion-thit-mem' ||
        pathname === '/cach-lam-doi-sun-nuong-da-gion' ||
        pathname === '/cach-nau-doi-sun-nuong-than-hoa' ||
        pathname === '/cach-nau-doi-sun-nuong' ||
        pathname === '/cach-lam-doi-sun-nuong'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-doi-sun-nuong-than-hoa');
      } else if (
        pathname === '/cach-lam-chim-cut-quay-da-gion-thit-mem-thom-lung-khoi-than' ||
        pathname === '/cach-lam-chim-cut-quay-da-gion-thit-mem' ||
        pathname === '/cach-lam-chim-cut-quay-da-gion' ||
        pathname === '/cach-nau-chim-cut-quay-da-gion-la-mac-mat' ||
        pathname === '/cach-nau-chim-cut-quay-la-mac-mat' ||
        pathname === '/cach-nau-chim-cut-quay' ||
        pathname === '/cach-lam-chim-cut-quay-la-mac-mat' ||
        pathname === '/cach-lam-chim-cut-quay'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-chim-cut-quay-da-gion-la-mac-mat');
      } else if (
        pathname === '/cach-nau-bo-bit-tet-thom-ngon-chuan-vi-gia-dinh' ||
        pathname === '/cach-lam-bo-bit-tet-thom-ngon-chuan-vi-gia-dinh' ||
        pathname === '/cach-lam-bo-bit-tet-sot-tieu-chuan-vi' ||
        pathname === '/cach-nau-bo-bit-tet-sot-tieu-chuan-vi' ||
        pathname === '/cach-nau-bo-bit-tet-sot-tieu' ||
        pathname === '/cach-nau-bo-bit-tet' ||
        pathname === '/cach-lam-bo-bit-tet'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-bo-bit-tet-sot-tieu');
      } else if (
        pathname === '/cach-lam-bo-nuong-tang-trung-muoi-da-gion-thit-mem-thom-lung-khoi-than' ||
        pathname === '/cach-lam-bo-nuong-tang-trung-muoi-da-gion-thit-mem' ||
        pathname === '/cach-nau-bo-nuong-tang-trung-muoi-da-gion-thit-mem' ||
        pathname === '/cach-nau-bo-nuong-tang-trung-muoi' ||
        pathname === '/cach-lam-bo-nuong-tang-sot-trung-muoi' ||
        pathname === '/cach-nau-bo-nuong-tang-sot-trung-muoi' ||
        pathname === '/cach-lam-bo-nuong-tang' ||
        pathname === '/cach-nau-bo-nuong-tang'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-bo-nuong-tang-trung-muoi');
      } else if (
        pathname === '/cach-lam-hau-nuong-mo-hanh-pho-mai-da-gion-thit-mem-thom-lung-khoi-than' ||
        pathname === '/cach-lam-hau-nuong-mo-hanh-pho-mai-da-gion-thit-mem' ||
        pathname === '/cach-nau-hau-nuong-mo-hanh-pho-mai-da-gion-thit-mem' ||
        pathname === '/cach-nau-hau-nuong-mo-hanh-pho-mai' ||
        pathname === '/cach-lam-hau-nuong-mo-hanh' ||
        pathname === '/cach-nau-hau-nuong-mo-hanh' ||
        pathname === '/cach-lam-hau-nuong-pho-mai' ||
        pathname === '/cach-nau-hau-nuong-pho-mai' ||
        pathname === '/cach-lam-hau-nuong' ||
        pathname === '/cach-nau-hau-nuong'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-hau-nuong-mo-hanh-pho-mai');
      } else if (pathname === '/cach-nau-bun-ca-ngu-phu-yen' || pathname === '/cach-lam-bun-ca-ngu-phu-yen') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-nau-bun-ca-ngu');
      } else if (pathname === '/cach-nau-muc-mot-nang-nuong-sa-te') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-muc-mot-nang-nuong-sa-te');
      } else if (pathname === '/cach-nau-heo-quay-banh-hoi') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-heo-quay-banh-hoi');
      } else if (pathname === '/cach-nau-be-thui') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-be-thui');
      } else if (pathname === '/cach-nau-banh-dap-mam-nem') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-banh-dap-mam-nem');
      } else if (pathname === '/cach-nau-banh-beo') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-banh-beo');
      } else if (pathname === '/cach-nau-nem-lui-nuong-cuon' || pathname === '/cach-lam-nem-lui-nuong-cuon' || pathname === '/cach-nau-nem-lui-hue' || pathname === '/cach-nau-nem-lui' || pathname === '/cach-lam-nem-lui' || pathname === '/cach-lam-nem-lui-hue-nuong-than-thom-nuc-nuoc-leo-gan-dau-beo-bui-chuan-vi-co-do') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-nem-lui-hue');
      } else if (
        pathname === '/cach-nau-nem-nuong-nha-trang-cuon' ||
        pathname === '/cach-lam-nem-nuong-nha-trang-cuon' ||
        pathname === '/cach-nau-nem-nuong-nha-trang' ||
        pathname === '/cach-lam-nem-nuong-nha-trang' ||
        pathname === '/cach-nau-nem-nuong-nha-trang-cuon-banh-trang' ||
        pathname === '/nem-nuong-nha-trang' ||
        pathname === '/nem-nuong-nha-trang-cuon'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-nem-nuong-nha-trang-cuon-banh-trang');
      } else if (
        pathname === '/cach-nau-pizza-4-cheese' ||
        pathname === '/cach-lam-pizza-4-cheese' ||
        pathname === '/pizza-4-cheese' ||
        pathname === '/cach-nau-pizza-4-loai-pho-mai' ||
        pathname === '/pizza-4-loai-pho-mai' ||
        pathname === '/cach-lam-pizza-bon-loai-pho-mai' ||
        pathname === '/cach-nau-pizza-bon-loai-pho-mai' ||
        pathname === '/pizza-quattro-formaggi'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-pizza-4-loai-pho-mai');
      } else if (
        pathname === '/cach-nau-pizza-hawaiian' ||
        pathname === '/cach-lam-pizza-hawaiian' ||
        pathname === '/cach-nau-pizza-hawaiian-thom-ngon' ||
        pathname === '/pizza-hawaiian' ||
        pathname === '/cach-nau-pizza-hawaiian-thom-ngon-chuan-vi-gia-dinh' ||
        pathname === '/cach-lam-pizza-hawaiian-thom-ngon-chuan-vi-gia-dinh' ||
        pathname === '/pizza-thit-nguoi-dua' ||
        pathname === '/cach-lam-pizza-thit-nguoi-dua' ||
        pathname === '/cach-nau-pizza-thit-nguoi-dua'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-pizza-hawaiian-thom-ngon');
      } else if (
        pathname === '/cach-nau-pizza-ga-nam-bbq' ||
        pathname === '/pizza-ga-nam-bbq' ||
        pathname === '/cach-lam-pizza-ga-nam-bbq-sieu-ngon' ||
        pathname === '/cach-nau-pizza-ga-nam-bbq-thom-ngon-chuan-vi-gia-dinh' ||
        pathname === '/pizza-ga-nuong-bbq' ||
        pathname === '/cach-lam-pizza-ga-nuong-bbq' ||
        pathname === '/cach-nau-pizza-ga-nuong-bbq'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-pizza-ga-nam-bbq');
      } else if (
        pathname === '/cach-nau-mi-y-bolognese' ||
        pathname === '/cach-lam-mi-y-bolognese' ||
        pathname === '/mi-y-bolognese' ||
        pathname === '/cach-nau-mi-y-sot-bo-bam-sieu-ngon-tai-nha' ||
        pathname === '/mi-y-bo-bam' ||
        pathname === '/cach-nau-mi-y-bo-bam' ||
        pathname === '/cach-lam-mi-y-bo-bam' ||
        pathname === '/mi-y-sot-bo-bam' ||
        pathname === '/cach-nau-mi-y-sot-bo-bam' ||
        pathname === '/cach-lam-mi-y-sot-bo-bam' ||
        pathname === '/cach-nau-mi-y-bo-bam-nuoc-dung-thanh-ngot-chuan-vi-gia-dinh' ||
        pathname === '/cach-lam-mi-y-bo-bam-nuoc-dung-thanh-ngot-chuan-vi-gia-dinh'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-mi-y-sot-bo-bam-sieu-ngon-tai-nha');
      } else if (
        pathname === '/cach-nau-mi-y-carbonara' ||
        pathname === '/cach-lam-mi-y-carbonara' ||
        pathname === '/mi-y-carbonara' ||
        pathname === '/cach-nau-mi-y-carbonara-hap-dan' ||
        pathname === '/cach-lam-mi-y-carbonara-hap-dan-tai-nha' ||
        pathname === '/cach-nau-mi-y-carbonara-hap-dan-tai-nha' ||
        pathname === '/mi-y-sot-kem-carbonara' ||
        pathname === '/cach-nau-mi-y-sot-kem-carbonara' ||
        pathname === '/cach-lam-mi-y-sot-kem-carbonara' ||
        pathname === '/cach-nau-mi-y-carbonara-nuoc-dung-thanh-ngot-chuan-vi-gia-dinh' ||
        pathname === '/cach-lam-mi-y-carbonara-nuoc-dung-thanh-ngot-chuan-vi-gia-dinh'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-mi-y-carbonara-hap-dan');
      } else if (
        pathname === '/cach-nau-mi-y-aglio-olio' ||
        pathname === '/mi-y-aglio-olio' ||
        pathname === '/cach-lam-mi-y-aglio-olio-sieu-ngon-tai-nha' ||
        pathname === '/cach-nau-mi-y-aglio-olio-sieu-ngon-tai-nha' ||
        pathname === '/mi-y-tom-toi-ot' ||
        pathname === '/cach-lam-mi-y-tom-toi-ot' ||
        pathname === '/cach-nau-mi-y-tom-toi-ot' ||
        pathname === '/cach-nau-mi-y-aglio-olio-nuoc-dung-thanh-ngot-chuan-vi-gia-dinh' ||
        pathname === '/cach-lam-mi-y-aglio-olio-nuoc-dung-thanh-ngot-chuan-vi-gia-dinh'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-mi-y-aglio-olio');
      } else if (
        pathname === '/cach-nau-mi-y-cua-sot-kem-ca' ||
        pathname === '/cach-lam-mi-y-cua-sot-kem-ca' ||
        pathname === '/mi-y-cua-sot-kem-ca' ||
        pathname === '/cach-nau-mi-y-cua-sot-kem-ca-chua' ||
        pathname === '/cach-lam-mi-y-cua-sot-kem-ca-chua-sieu-ngon-tai-nha' ||
        pathname === '/cach-nau-mi-y-cua-sot-kem-ca-chua-sieu-ngon-tai-nha' ||
        pathname === '/mi-y-sot-cua' ||
        pathname === '/cach-lam-mi-y-sot-cua' ||
        pathname === '/cach-nau-mi-y-sot-cua' ||
        pathname === '/cach-nau-mi-y-sot-cua-nuoc-dung-thanh-ngot-chuan-vi-gia-dinh' ||
        pathname === '/cach-lam-mi-y-sot-cua-nuoc-dung-thanh-ngot-chuan-vi-gia-dinh'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-mi-y-cua-sot-kem-ca-chua');
      } else if (
        pathname === '/cach-nau-lasagna-bo-dut-lo' ||
        pathname === '/lasagna-bo-dut-lo' ||
        pathname === '/cach-lam-lasagna-bo-dut-lo-thom-ngon-tai-nha' ||
        pathname === '/cach-nau-lasagna-bo-dut-lo-thom-ngon-tai-nha' ||
        pathname === '/cach-nau-lasagna-bo-dut-lo-thom-ngon-chuan-vi-gia-dinh' ||
        pathname === '/cach-lam-lasagna-bo-dut-lo-thom-ngon-chuan-vi-gia-dinh' ||
        pathname === '/lasagna-bo' ||
        pathname === '/cach-lam-lasagna-bo' ||
        pathname === '/cach-nau-lasagna-bo' ||
        pathname === '/cach-lam-mi-y-lasagna' ||
        pathname === '/cach-nau-mi-y-lasagna'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-lasagna-bo-dut-lo');
      } else if (
        pathname === '/cach-nau-nui-xao-bo-sot-ca' ||
        pathname === '/cach-lam-nui-xao-bo-sot-ca' ||
        pathname === '/nui-xao-bo-sot-ca' ||
        pathname === '/cach-nau-nui-xao-bo-mem-ngon' ||
        pathname === '/cach-lam-nui-xao-bo-mem-ngon-dam-da' ||
        pathname === '/cach-nau-nui-xao-bo-mem-ngon-dam-da' ||
        pathname === '/cach-lam-nui-xao-bo-gion-ngon-xanh-muot-chuan-bep-truong' ||
        pathname === '/cach-nau-nui-xao-bo-gion-ngon-xanh-muot-chuan-bep-truong' ||
        pathname === '/cach-lam-nui-xao-bo' ||
        pathname === '/cach-nau-nui-xao-bo' ||
        pathname === '/cach-nau-nui-xao-bo-ap-chao' ||
        pathname === '/cach-lam-nui-xao-bo-ap-chao' ||
        pathname === '/nui-xao-bo-ap-chao' ||
        pathname === '/nui-xao-bo'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-nui-xao-bo-mem-ngon');
      } else if (
        pathname === '/cach-nau-hamburger-bo-pho-mai' ||
        pathname === '/hamburger-bo-pho-mai' ||
        pathname === '/cach-nau-hamburger' ||
        pathname === '/cach-lam-hamburger' ||
        pathname === '/hamburger' ||
        pathname === '/cach-lam-hamburger-bo-pho-mai-sieu-ngon' ||
        pathname === '/cach-nau-hamburger-bo-pho-mai-sieu-ngon' ||
        pathname === '/cach-nau-hamburger-thom-ngon-chuan-vi-gia-dinh' ||
        pathname === '/cach-lam-hamburger-thom-ngon-chuan-vi-gia-dinh'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-hamburger-bo-pho-mai');
      } else if (
        pathname === '/com-chay-suon-non-kho-tieu' ||
        pathname === '/cach-lam-com-chay-suon-non-kho-tieu' ||
        pathname === '/com-chay-suon-non' ||
        pathname === '/cach-nau-com-chay-suon-non' ||
        pathname === '/cach-lam-com-chay-suon-non' ||
        pathname === '/cach-lam-com-chay-suon-non-thanh-dam-dam-da-chuan-com-chay' ||
        pathname === '/cach-nau-com-chay-suon-non-thanh-dam-chuan-com-chay'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-nau-com-chay-suon-non-kho-tieu');
      } else if (
        pathname === '/bun-bo-hue-chay' ||
        pathname === '/cach-lam-bun-bo-hue-chay' ||
        pathname === '/cach-nau-bun-bo-hue-chay-thanh-dam-sieu-ngon' ||
        pathname === '/cach-nau-bun-bo-hue-chay-thanh-dam-dam-da-chuan-vi-com-chay'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-nau-bun-bo-hue-chay');
      } else if (
        pathname === '/pho-chay-nam-dui-ga' ||
        pathname === '/cach-lam-pho-chay-nam-dui-ga' ||
        pathname === '/pho-chay-nam' ||
        pathname === '/cach-nau-pho-chay-nam' ||
        pathname === '/cach-lam-pho-chay-nam' ||
        pathname === '/cach-nau-pho-chay-nam-dui-ga-thanh-dam' ||
        pathname === '/cach-lam-pho-chay-nam-thanh-dam-dam-da-chuan-com-chay' ||
        pathname === '/cach-nau-pho-chay-nam-thanh-dam-dam-da-chuan-com-chay'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-nau-pho-chay-nam-dui-ga');
      } else if (
        pathname === '/bun-rieu-chay' ||
        pathname === '/cach-lam-bun-rieu-chay' ||
        pathname === '/cach-nau-bun-rieu-chay-thom-ngon' ||
        pathname === '/cach-lam-bun-rieu-chay-thanh-dam-dam-da-chuan-com-chay' ||
        pathname === '/cach-nau-bun-rieu-chay-thanh-dam-dam-da-chuan-com-chay'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-nau-bun-rieu-chay');
      } else if (
        pathname === '/hu-tieu-chay-rau-cu' ||
        pathname === '/cach-lam-hu-tieu-chay-rau-cu' ||
        pathname === '/hu-tieu-chay' ||
        pathname === '/cach-nau-hu-tieu-chay' ||
        pathname === '/cach-lam-hu-tieu-chay' ||
        pathname === '/cach-nau-hu-tieu-chay-rau-cu-thanh-dam-sieu-ngon' ||
        pathname === '/cach-lam-hu-tieu-chay-thanh-dam-dam-da-chuan-com-chay' ||
        pathname === '/cach-nau-hu-tieu-chay-thanh-dam-dam-da-chuan-com-chay'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-nau-hu-tieu-chay-rau-cu');
      } else if (
        pathname === '/bun-cha-gio-chay' ||
        pathname === '/cach-nau-bun-cha-gio-chay' ||
        pathname === '/cach-lam-bun-cha-gio-chay-thanh-dam-thom-ngon' ||
        pathname === '/cach-nau-bun-cha-gio-chay-thanh-dam-thom-ngon' ||
        pathname === '/cach-lam-bun-cha-gio-chay-thanh-dam-dam-da-chuan-com-chay' ||
        pathname === '/cach-nau-bun-cha-gio-chay-thanh-dam-dam-da-chuan-com-chay'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-bun-cha-gio-chay');
      } else if (
        pathname === '/com-chay-kho-quet' ||
        pathname === '/cach-nau-com-chay-kho-quet' ||
        pathname === '/cach-lam-com-chay-kho-quet' ||
        pathname === '/com-chay-kho-quet-chay' ||
        pathname === '/cach-nau-com-chay-kho-quet-chay' ||
        pathname === '/cach-lam-com-chay-kho-quet-chay' ||
        pathname === '/cach-nau-com-chay-kho-quet-top-mo' ||
        pathname === '/cach-lam-com-chay-kho-quet-top-mo-gion-tan-sieu-ngon' ||
        pathname === '/cach-nau-com-chay-kho-quet-top-mo-gion-tan-sieu-ngon' ||
        pathname === '/kho-quet' ||
        pathname === '/cach-nau-kho-quet' ||
        pathname === '/cach-lam-kho-quet' ||
        pathname === '/bau-luoc-kho-quet' ||
        pathname === '/com-nieu-kho-quet-chay' ||
        pathname === '/cach-nau-com-nieu-kho-quet-chay' ||
        pathname === '/cach-lam-com-nieu-kho-quet-chay' ||
        pathname === '/cach-nau-com-chay-kho-quet-dam-da-mem-mong-chuan-vi-me-nau' ||
        pathname === '/cach-lam-com-chay-kho-quet-dam-da-mem-mong-chuan-vi-me-nau'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-com-chay-kho-quet-top-mo');
      } else if (
        pathname === '/banh-xeo-chay' ||
        pathname === '/banh-xeo-nam-chay' ||
        pathname === '/cach-nau-banh-xeo-chay' ||
        pathname === '/cach-lam-banh-xeo-chay-thanh-dam-gion-tan' ||
        pathname === '/cach-nau-banh-xeo-chay-thanh-dam-gion-tan' ||
        pathname === '/cach-lam-banh-xeo-chay-thanh-dam-dam-da-chuan-com-chay' ||
        pathname === '/cach-nau-banh-xeo-chay-thanh-dam-dam-da-chuan-com-chay'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-banh-xeo-chay');
      } else if (
        pathname === '/lau-nam-chay' ||
        pathname === '/cach-lam-lau-nam-chay' ||
        pathname === '/cach-nau-lau-nam-chay-thom-ngon-dam-da' ||
        pathname === '/cach-lam-lau-nam-chay-thom-ngon-dam-da' ||
        pathname === '/cach-lam-lau-nam-chay-thanh-dam-dam-da-chuan-com-chay' ||
        pathname === '/cach-nau-lau-nam-chay-thanh-dam-dam-da-chuan-com-chay'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-nau-lau-nam-chay');
      } else if (pathname === '/cach-nau-banh-mi-doner-kebab' || pathname === '/cach-lam-banh-mi-kebab' || pathname === '/cach-nau-banh-mi-kebab' || pathname === '/cach-lam-banh-mi-doner-kebab-gion-rum-dam-da-chuan-vi-duong-pho' || pathname === '/cach-nau-banh-mi-doner-kebab-gion-rum-dam-da-chuan-vi-duong-pho') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-banh-mi-doner-kebab');
      } else if (pathname === '/cach-nau-banh-mi-cha-ca-nong') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-banh-mi-cha-ca-nong');
      } else if (pathname === '/cach-nau-de-tai-chanh-tuong-ban' || pathname === '/cach-nau-de-tai-chanh') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-de-tai-chanh');
      } else if (pathname === '/cach-nau-banh-mi-chao-xiu-mai' || pathname === '/cach-nau-banh-mi-chao' || pathname === '/cach-lam-banh-mi-chao-xiu-mai') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-banh-mi-chao');
      } else if (pathname === '/cach-nau-banh-mi-thit-nuong' || pathname === '/cach-nau-banh-mi-thit-nuong-sa-te') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-banh-mi-thit-nuong');
      } else if (pathname === '/cach-nau-banh-mi-heo-quay-gion' || pathname === '/cach-nau-banh-mi-heo-quay' || pathname === '/cach-lam-banh-mi-heo-quay-gion') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-banh-mi-heo-quay');
      } else if (pathname === '/cach-nau-banh-mi-pate-thap-cam' || pathname === '/cach-nau-banh-mi-pate' || pathname === '/cach-lam-banh-mi-pate') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-banh-mi-pate-thap-cam');
      } else if (pathname === '/cach-nau-bo-kho-banh-my-nong-gion' || pathname === '/cach-nau-bo-kho-banh-mi' || pathname === '/cach-lam-bo-kho-banh-my-nong-gion') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-bo-kho-banh-mi');
      } else if (pathname === '/cach-nau-com-ga-xoi-mo') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-com-ga-xoi-mo');
      } else if (pathname === '/cach-nau-bot-chien-gion-trung-doi' || pathname === '/cach-nau-bot-chien-trung' || pathname === '/cach-nau-bot-chien' || pathname === '/cach-lam-bot-chien' || pathname === '/cach-lam-bot-chien-gion-trung-doi') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-bot-chien-trung');
      } else if (pathname === '/cach-lam-nui-gio-heo') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-nau-nui-gio-heo');
      } else if (pathname === '/cach-nau-goi-cuon-tom-thit' || pathname === '/cach-nau-goi-cuon' || pathname === '/cach-lam-goi-cuon') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-goi-cuon-tom-thit');
      } else if (pathname === '/cach-nau-bun-thit-nuong-cha-gio' || pathname === '/cach-nau-bun-thit-nuong' || pathname === '/cach-lam-bun-thit-nuong-cha-gio') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-bun-thit-nuong');
      } else if (pathname === '/cach-lam-banh-canh-cua' || pathname === '/cach-nau-banh-canh-cua-gio-heo' || pathname === '/cach-lam-banh-canh-cua-gio-heo') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-nau-banh-canh-cua');
      } else if (pathname === '/cach-nau-banh-khot-tom-vung-tau' || pathname === '/cach-nau-banh-khot-vung-tau' || pathname === '/cach-nau-banh-khot' || pathname === '/cach-lam-banh-khot-tom-vung-tau' || pathname === '/cach-lam-banh-khot') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-banh-khot-vung-tau');
      } else if (pathname === '/cach-nau-bo-ne' || pathname === '/cach-nau-bo-ne-chao-gang' || pathname === '/cach-lam-bo-ne-chao-gang') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-bo-ne');
      } else if (pathname === '/cach-lam-canh-bun' || pathname === '/cach-nau-canh-bun-rau-muong' || pathname === '/cach-lam-canh-bun-rau-muong') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-nau-canh-bun');
      } else if (pathname === '/cach-nau-banh-uot' || pathname === '/cach-lam-banh-uot-cha-lua' || pathname === '/cach-nau-banh-uot-cha-lua') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-banh-uot');
      } else if (pathname === '/cach-lam-bun-mang-vit') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-nau-bun-mang-vit');
      } else if (
        pathname === '/oc-huong-xao-bo-toi' ||
        pathname === '/oc-huong-bo-toi' ||
        pathname === '/cach-nau-oc-huong-xao-bo-toi' ||
        pathname === '/cach-lam-oc-huong-bo-toi' ||
        pathname === '/cach-nau-oc-huong-bo-toi' ||
        pathname === '/cach-lam-oc-huong-xao-bo-toi-thom-ngon' ||
        pathname === '/cach-lam-oc-huong-xao-bo-toi-gion-ngon-xanh-muot-chuan-bep-truong'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-oc-huong-xao-bo-toi');
      } else if (
        pathname === '/ca-vien-chien-nuoc-mam' ||
        pathname === '/ca-vien-chien' ||
        pathname === '/cach-nau-ca-vien-chien-nuoc-mam' ||
        pathname === '/cach-lam-ca-vien-chien' ||
        pathname === '/cach-nau-ca-vien-chien' ||
        pathname === '/cach-lam-ca-vien-chien-nuoc-mam-toi-ot' ||
        pathname === '/cach-nau-ca-vien-chien-nuoc-mam-toi-ot' ||
        pathname === '/cach-lam-ca-vien-chien-nuoc-mam-toi-ot-sieu-cuon' ||
        pathname === '/cach-nau-ca-vien-chien-nuoc-mam-toi-ot-sieu-cuon' ||
        pathname === '/cach-lam-ca-vien-chien-nuoc-mam-vang-gion-rum-thom-ngon-bat-bai' ||
        pathname === '/cach-nau-ca-vien-chien-nuoc-mam-vang-gion-rum-thom-ngon-bat-bai'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-ca-vien-chien-nuoc-mam');
      } else if (
        pathname === '/banh-trang-tron' ||
        pathname === '/banh-trang-tron-sa-te' ||
        pathname === '/cach-nau-banh-trang-tron-sa-te' ||
        pathname === '/cach-lam-banh-trang-tron-sa-te' ||
        pathname === '/cach-nau-banh-trang-tron' ||
        pathname === '/cach-lam-banh-trang-tron-sa-te-cay-sieu-ngon' ||
        pathname === '/cach-nau-banh-trang-tron-sa-te-cay-sieu-ngon' ||
        pathname === '/cach-lam-banh-trang-tron-sa-te-sot-chua-ngot-dam-da-chuan-vi' ||
        pathname === '/cach-nau-banh-trang-tron-sa-te-sot-chua-ngot-dam-da-chuan-vi'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-banh-trang-tron');
      } else if (
        pathname === '/banh-trang-nuong' ||
        pathname === '/banh-trang-nuong-da-lat' ||
        pathname === '/cach-nau-banh-trang-nuong-da-lat' ||
        pathname === '/cach-lam-banh-trang-nuong' ||
        pathname === '/cach-nau-banh-trang-nuong' ||
        pathname === '/cach-lam-banh-trang-nuong-da-lat-chuan-vi' ||
        pathname === '/cach-nau-banh-trang-nuong-da-lat-chuan-vi' ||
        pathname === '/cach-lam-banh-trang-nuong-da-lat-gion-rum-chuan-vi-pizza-viet-nam' ||
        pathname === '/cach-nau-banh-trang-nuong-da-lat-gion-rum-chuan-vi-pizza-viet-nam'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-banh-trang-nuong-da-lat');
      } else if (
        pathname === '/che-khuc-bach' ||
        pathname === '/che-khuc-bach-thanh-mat' ||
        pathname === '/che-khuc-bach-hanh-nhan' ||
        pathname === '/cach-nau-che-khuc-bach-thanh-mat' ||
        pathname === '/cach-lam-che-khuc-bach-thanh-mat' ||
        pathname === '/cach-lam-che-khuc-bach' ||
        pathname === '/cach-nau-che-khuc-bach' ||
        pathname === '/cach-lam-che-khuc-bach-hanh-nhan' ||
        pathname === '/cach-nau-che-khuc-bach-hanh-nhan' ||
        pathname === '/cach-nau-che-khuc-bach-hanh-nhan-thanh-mat' ||
        pathname === '/cach-lam-che-khuc-bach-hanh-nhan-thanh-mat-giai-nhiet' ||
        pathname === '/cach-nau-che-khuc-bach-hanh-nhan-thanh-mat-giai-nhiet' ||
        pathname === '/cach-lam-che-khuc-bach-hanh-nhan-dam-da-cay-nong-ben-moi-chuan-quan' ||
        pathname === '/cach-nau-che-khuc-bach-hanh-nhan-dam-da-cay-nong-ben-moi-chuan-quan'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-che-khuc-bach-hanh-nhan-thanh-mat');
      } else if (
        pathname === '/che-buoi' ||
        pathname === '/che-buoi-an-giang' ||
        pathname === '/cach-nau-che-buoi' ||
        pathname === '/cach-lam-che-buoi-an-giang' ||
        pathname === '/cach-nau-che-buoi-an-giang' ||
        pathname === '/cach-lam-che-buoi-khong-dang-nuoc-cot-dua-beo-bui' ||
        pathname === '/cach-nau-che-buoi-khong-dang-nuoc-cot-dua-beo-bui' ||
        pathname === '/cach-lam-che-buoi-an-giang-gion-san-sat-khong-dang-nuoc-cot-dua-beo-bui' ||
        pathname === '/cach-nau-che-buoi-an-giang-gion-san-sat-khong-dang-nuoc-cot-dua-beo-bui'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-che-buoi');
      } else if (
        pathname === '/tau-hu-tran-chau-duong-den' ||
        pathname === '/tau-hu-tran-chau' ||
        pathname === '/cach-nau-tau-hu-tran-chau-duong-den' ||
        pathname === '/cach-lam-tau-hu-tran-chau' ||
        pathname === '/cach-nau-tau-hu-tran-chau' ||
        pathname === '/cach-lam-tau-hu-tran-chau-duong-den-sieu-ngon-tai-nha' ||
        pathname === '/cach-nau-tau-hu-tran-chau-duong-den-sieu-ngon-tai-nha' ||
        pathname === '/cach-lam-tau-hu-tran-chau-duong-den-dam-da-cay-nong-ben-moi-chuan-quan' ||
        pathname === '/cach-nau-tau-hu-tran-chau-duong-den-dam-da-cay-nong-ben-moi-chuan-quan'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-tau-hu-tran-chau-duong-den');
      } else if (
        pathname === '/kem-bo-da-lat' ||
        pathname === '/kem-bo' ||
        pathname === '/kem-bo-sap-da-lat' ||
        pathname === '/cach-nau-kem-bo-da-lat' ||
        pathname === '/cach-lam-kem-bo' ||
        pathname === '/cach-nau-kem-bo' ||
        pathname === '/cach-lam-kem-bo-sap-da-lat' ||
        pathname === '/cach-nau-kem-bo-sap-da-lat' ||
        pathname === '/cach-lam-kem-bo-da-lat-sieu-ngon-tai-nha' ||
        pathname === '/cach-nau-kem-bo-da-lat-sieu-ngon-tai-nha' ||
        pathname === '/cach-lam-kem-bo-sap-da-lat-dam-da-cay-nong-ben-moi-chuan-quan' ||
        pathname === '/cach-nau-kem-bo-sap-da-lat-dam-da-cay-nong-ben-moi-chuan-quan'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-kem-bo-da-lat');
      } else if (
        pathname === '/khoai-lang-lac-pho-mai' ||
        pathname === '/khoai-lang-chien-pho-mai' ||
        pathname === '/cach-nau-khoai-lang-lac-pho-mai' ||
        pathname === '/cach-lam-khoai-lang-chien-pho-mai' ||
        pathname === '/cach-nau-khoai-lang-chien-pho-mai' ||
        pathname === '/cach-lam-khoai-lang-lac-pho-mai-don-gian-sieu-ngon' ||
        pathname === '/cach-nau-khoai-lang-lac-pho-mai-don-gian-sieu-ngon' ||
        pathname === '/cach-lam-khoai-lang-lac-pho-mai-dam-da-mem-mong-chuan-vi-me-nau' ||
        pathname === '/cach-nau-khoai-lang-lac-pho-mai-dam-da-mem-mong-chuan-vi-me-nau'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-khoai-lang-lac-pho-mai');
      } else if (
        pathname === '/bap-xao-bo-tep-mo-hanh' ||
        pathname === '/bap-xao-bo-tep' ||
        pathname === '/bap-xao-bo' ||
        pathname === '/cach-nau-bap-xao-bo-tep-mo-hanh' ||
        pathname === '/cach-lam-bap-xao-bo-tep' ||
        pathname === '/cach-nau-bap-xao-bo-tep' ||
        pathname === '/cach-lam-bap-xao-bo' ||
        pathname === '/cach-nau-bap-xao-bo' ||
        pathname === '/cach-lam-bap-xao-bo-tep-mo-hanh-thom-ngon' ||
        pathname === '/cach-nau-bap-xao-bo-tep-mo-hanh-thom-ngon' ||
        pathname === '/cach-lam-bap-xao-bo-tep-mo-hanh-gion-ngon-xanh-muot-chuan-bep-truong' ||
        pathname === '/cach-nau-bap-xao-bo-tep-mo-hanh-gion-ngon-xanh-muot-chuan-bep-truong'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-bap-xao-bo-tep-mo-hanh');
      } else if (
        pathname === '/trung-cut-lon-xao-me' ||
        pathname === '/cut-lon-xao-me' ||
        pathname === '/cach-nau-trung-cut-lon-xao-me' ||
        pathname === '/cach-lam-cut-lon-xao-me' ||
        pathname === '/cach-nau-cut-lon-xao-me' ||
        pathname === '/cach-lam-cut-lon-xao-me-sieu-ngon-tai-nha' ||
        pathname === '/cach-nau-cut-lon-xao-me-sieu-ngon-tai-nha' ||
        pathname === '/cach-lam-cut-lon-xao-me-gion-ngon-xanh-muot-chuan-bep-truong' ||
        pathname === '/cach-nau-cut-lon-xao-me-gion-ngon-xanh-muot-chuan-bep-truong'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-trung-cut-lon-xao-me');
      } else if (
        pathname === '/banh-flan-caramen-cafe' ||
        pathname === '/banh-flan-caramen' ||
        pathname === '/banh-flan-ca-phe' ||
        pathname === '/banh-flan' ||
        pathname === '/cach-nau-banh-flan-caramen-cafe' ||
        pathname === '/cach-lam-banh-flan-caramen' ||
        pathname === '/cach-nau-banh-flan-caramen' ||
        pathname === '/cach-lam-banh-flan' ||
        pathname === '/cach-nau-banh-flan' ||
        pathname === '/cach-lam-banh-flan-caramen-ca-phe-thom-ngon' ||
        pathname === '/cach-nau-banh-flan-caramen-ca-phe-thom-ngon' ||
        pathname === '/cach-lam-banh-flan-caramen-ca-phe-thom-ngon-don-gian-de-lam-tai-nha' ||
        pathname === '/cach-nau-banh-flan-caramen-ca-phe-thom-ngon-don-gian-de-lam-tai-nha'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-banh-flan-caramen-cafe');
      } else if (
        pathname === '/bingsu-dau-tay-tuyet' ||
        pathname === '/bingsu-dau-tay' ||
        pathname === '/bingsu-dau' ||
        pathname === '/cach-nau-bingsu-dau-tay-tuyet' ||
        pathname === '/cach-lam-bingsu-dau-tay' ||
        pathname === '/cach-nau-bingsu-dau-tay' ||
        pathname === '/cach-lam-bingsu-dau' ||
        pathname === '/cach-nau-bingsu-dau' ||
        pathname === '/cach-lam-bingsu-dau-tay-tuyet-sieu-ngon-tai-nha' ||
        pathname === '/cach-nau-bingsu-dau-tay-tuyet-sieu-ngon-tai-nha' ||
        pathname === '/cach-lam-bingsu-dau-tay-tuyet-dam-da-cay-nong-ben-moi-chuan-quan' ||
        pathname === '/cach-nau-bingsu-dau-tay-tuyet-dam-da-cay-nong-ben-moi-chuan-quan'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-bingsu-dau-tay-tuyet');
      } else if (
        pathname === '/xoai-non-lac-muoi-tom' ||
        pathname === '/xoai-lac-muoi-tom' ||
        pathname === '/xoai-non-lac' ||
        pathname === '/xoai-lac' ||
        pathname === '/cach-nau-xoai-non-lac-muoi-tom' ||
        pathname === '/cach-lam-xoai-lac-muoi-tom' ||
        pathname === '/cach-nau-xoai-lac-muoi-tom' ||
        pathname === '/cach-lam-xoai-non-lac' ||
        pathname === '/cach-nau-xoai-non-lac' ||
        pathname === '/cach-lam-xoai-lac' ||
        pathname === '/cach-nau-xoai-lac' ||
        pathname === '/cach-lam-xoai-non-lac-muoi-tom-gion-ngon' ||
        pathname === '/cach-nau-xoai-non-lac-muoi-tom-gion-ngon' ||
        pathname === '/cach-lam-xoai-non-lac-muoi-tom-dam-da-cay-nong-ben-moi-chuan-quan' ||
        pathname === '/cach-nau-xoai-non-lac-muoi-tom-dam-da-cay-nong-ben-moi-chuan-quan'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-xoai-non-lac-muoi-tom');
      } else if (
        pathname === '/banh-chuoi-nuong' ||
        pathname === '/banh-chuoi-nuong-nuoc-cot-dua' ||
        pathname === '/banh-chuoi-nuong-cot-dua' ||
        pathname === '/cach-lam-banh-chuoi-nuong' ||
        pathname === '/cach-nau-banh-chuoi-nuong' ||
        pathname === '/cach-nau-banh-chuoi-nuong-nuoc-cot-dua' ||
        pathname === '/cach-lam-banh-chuoi-nuong-cot-dua' ||
        pathname === '/cach-nau-banh-chuoi-nuong-cot-dua' ||
        pathname === '/cach-lam-banh-chuoi-nuong-cot-dua-thom-ngon' ||
        pathname === '/cach-nau-banh-chuoi-nuong-cot-dua-thom-ngon' ||
        pathname === '/cach-lam-banh-chuoi-nuong-cot-dua-thom-ngon-do-dep-deo-mem-de-lam' ||
        pathname === '/cach-nau-banh-chuoi-nuong-cot-dua-thom-ngon-do-dep-deo-mem-de-lam'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-banh-chuoi-nuong-nuoc-cot-dua');
      } else if (
        pathname === '/che-thap-cam-ba-mien' ||
        pathname === '/che-thap-cam' ||
        pathname === '/cach-lam-che-thap-cam-thom-ngon' ||
        pathname === '/cach-nau-che-thap-cam-ba-mien' ||
        pathname === '/cach-lam-che-thap-cam-ba-mien' ||
        pathname === '/cach-nau-che-thap-cam' ||
        pathname === '/cach-lam-che-thap-cam' ||
        pathname === '/cach-lam-che-thap-cam-dam-da-cay-nong-ben-moi-chuan-quan' ||
        pathname === '/cach-nau-che-thap-cam-dam-da-cay-nong-ben-moi-chuan-quan'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-nau-che-thap-cam-thom-ngon');
      } else if (
        pathname === '/tra-sua-tran-chau-duong-den' ||
        pathname === '/tra-sua-duong-den' ||
        pathname === '/cach-nau-tra-sua-tran-chau-duong-den' ||
        pathname === '/cach-lam-tra-sua-duong-den' ||
        pathname === '/cach-nau-tra-sua-duong-den' ||
        pathname === '/cach-lam-tra-sua-tran-chau-duong-den-sieu-ngon-tai-nha' ||
        pathname === '/cach-lam-tra-sua-tran-chau-duong-den-thom-mat-giai-nhiet-don-gian-tai-nha'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-tra-sua-tran-chau-duong-den');
      } else if (
        pathname === '/ca-phe-muoi-hue' ||
        pathname === '/ca-phe-muoi' ||
        pathname === '/cach-nau-ca-phe-muoi' ||
        pathname === '/cach-lam-ca-phe-muoi-hue' ||
        pathname === '/cach-nau-ca-phe-muoi-hue' ||
        pathname === '/cach-lam-ca-phe-muoi-thom-beo-sieu-ngon' ||
        pathname === '/cach-lam-ca-phe-muoi-beo-man-kem-sua-thom-mat-giai-nhiet-don-gian-tai-nha'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-ca-phe-muoi');
      } else if (
        pathname === '/ca-phe-sua-da-sai-gon' ||
        pathname === '/ca-phe-sua-da' ||
        pathname === '/cach-nau-ca-phe-sua-da-thom-ngon' ||
        pathname === '/cach-nau-ca-phe-sua-da-sai-gon' ||
        pathname === '/cach-lam-ca-phe-sua-da-sai-gon' ||
        pathname === '/cach-lam-ca-phe-sua-da' ||
        pathname === '/cach-nau-ca-phe-sua-da' ||
        pathname === '/cach-lam-ca-phe-sua-da-sai-gon-thom-mat-giai-nhiet-don-gian-tai-nha'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-ca-phe-sua-da-thom-ngon');
      } else if (
        pathname === '/tra-dao-cam-sa' ||
        pathname === '/tra-dao' ||
        pathname === '/cach-nau-tra-dao-cam-sa' ||
        pathname === '/cach-lam-tra-dao' ||
        pathname === '/cach-nau-tra-dao' ||
        pathname === '/cach-lam-tra-dao-cam-sa-thom-mat' ||
        pathname === '/cach-lam-tra-dao-cam-sa-thom-mat-giai-nhiet-don-gian-tai-nha'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-tra-dao-cam-sa');
      } else if (
        pathname === '/tra-sen-vang-kem-cheese' ||
        pathname === '/tra-sen-vang-macchiato' ||
        pathname === '/tra-sen-vang' ||
        pathname === '/cach-nau-tra-sen-vang-macchiato' ||
        pathname === '/cach-nau-tra-sen-vang-kem-cheese' ||
        pathname === '/cach-lam-tra-sen-vang-kem-cheese' ||
        pathname === '/cach-lam-tra-sen-vang' ||
        pathname === '/cach-nau-tra-sen-vang' ||
        pathname === '/cach-lam-tra-sen-vang-macchiato-thanh-mat-thom-ngon' ||
        pathname === '/cach-lam-tra-sen-vang-macchiato-thom-mat-giai-nhiet-don-gian-tai-nha'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-tra-sen-vang-macchiato');
      } else if (
        pathname === '/tra-mang-cau-xiem' ||
        pathname === '/tra-mang-cau' ||
        pathname === '/cach-nau-tra-mang-cau-xiem' ||
        pathname === '/cach-lam-tra-mang-cau' ||
        pathname === '/cach-nau-tra-mang-cau' ||
        pathname === '/cach-lam-tra-mang-cau-xiem-thom-ngon-thanh-mat' ||
        pathname === '/cach-lam-tra-mang-cau-xiem-thom-mat-giai-nhiet-don-gian-tai-nha'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-tra-mang-cau-xiem');
      } else if (
        pathname === '/sinh-to-bo-dak-lak' ||
        pathname === '/sinh-to-bo' ||
        pathname === '/cach-nau-sinh-to-bo-dak-lak' ||
        pathname === '/cach-lam-sinh-to-bo-dak-lak' ||
        pathname === '/cach-lam-sinh-to-bo' ||
        pathname === '/cach-nau-sinh-to-bo' ||
        pathname === '/cach-lam-sinh-to-bo-sap' ||
        pathname === '/cach-nau-sinh-to-bo-sap' ||
        pathname === '/cach-lam-sinh-to-bo-thom-deo-beo-ngay' ||
        pathname === '/cach-lam-sinh-to-bo-sap-thom-mat-giai-nhiet-don-gian-tai-nha'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-sinh-to-bo-thom-deo');
      } else if (
        pathname === '/nuoc-mia-sau-rieng' ||
        pathname === '/cach-nau-nuoc-mia-sau-rieng' ||
        pathname === '/cach-lam-nuoc-mia' ||
        pathname === '/cach-nau-nuoc-mia' ||
        pathname === '/cach-lam-nuoc-mia-sau-rieng-thom-mat-giai-nhiet' ||
        pathname === '/cach-lam-nuoc-mia-sau-rieng-thom-mat-giai-nhiet-don-gian-tai-nha'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-nuoc-mia-sau-rieng');
      } else if (
        pathname === '/nuoc-dua-xiem-tac' ||
        pathname === '/nuoc-dua-tac' ||
        pathname === '/cach-nau-nuoc-dua-xiem-tac' ||
        pathname === '/cach-lam-nuoc-dua-tac' ||
        pathname === '/cach-nau-nuoc-dua-tac' ||
        pathname === '/cach-lam-nuoc-dua' ||
        pathname === '/cach-nau-nuoc-dua' ||
        pathname === '/cach-lam-nuoc-dua-xiem-tac-thom-mat-giai-nhiet' ||
        pathname === '/cach-lam-nuoc-dua-xiem-tac-thom-mat-giai-nhiet-don-gian-tai-nha'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-nuoc-dua-xiem-tac');
      } else if (
        pathname === '/tra-o-long-sua-nuong' ||
        pathname === '/tra-o-long' ||
        pathname === '/cach-nau-tra-o-long-sua-nuong' ||
        pathname === '/cach-lam-tra-o-long-sua-nuong' ||
        pathname === '/cach-lam-tra-o-long' ||
        pathname === '/cach-nau-tra-o-long' ||
        pathname === '/cach-lam-tra-sua-o-long-nuong' ||
        pathname === '/cach-nau-tra-sua-o-long-nuong' ||
        pathname === '/cach-lam-tra-o-long-sua-nuong-da-gion-thit-mem-thom-lung-khoi-than' ||
        pathname === '/cach-lam-tra-o-long-sieu-ngon-tai-nha'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-tra-o-long-sieu-ngon');
      } else if (
        pathname === '/rau-ma-dau-xanh-sua-dua' ||
        pathname === '/rau-ma-dau-xanh' ||
        pathname === '/cach-nau-rau-ma-dau-xanh-sua-dua' ||
        pathname === '/cach-lam-rau-ma-dau-xanh' ||
        pathname === '/cach-nau-rau-ma-dau-xanh' ||
        pathname === '/cach-lam-rau-ma' ||
        pathname === '/cach-nau-rau-ma' ||
        pathname === '/cach-lam-rau-ma-dau-xanh-sua-dua-thom-mat-giai-nhiet' ||
        pathname === '/cach-lam-rau-ma-dau-xanh-sua-dua-thom-mat-giai-nhiet-don-gian-tai-nha'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-rau-ma-dau-xanh-sua-dua');
      } else if (
        pathname === '/nuoc-ep-dua-hau-bac-ha' ||
        pathname === '/nuoc-ep-dua-hau' ||
        pathname === '/cach-nau-nuoc-ep-dua-hau-bac-ha' ||
        pathname === '/cach-lam-nuoc-ep-dua-hau' ||
        pathname === '/cach-nau-nuoc-ep-dua-hau' ||
        pathname === '/cach-lam-nuoc-ep-dua-hau-bac-ha-thom-mat-giai-nhiet' ||
        pathname === '/cach-lam-nuoc-ep-dua-hau-bac-ha-thom-mat-giai-nhiet-don-gian-tai-nha'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-nuoc-ep-dua-hau-bac-ha');
      } else if (
        pathname === '/tra-dau-tam-tuyet' ||
        pathname === '/tra-dau-tam' ||
        pathname === '/cach-nau-tra-dau-tam-tuyet' ||
        pathname === '/cach-lam-tra-dau-tam' ||
        pathname === '/cach-nau-tra-dau-tam' ||
        pathname === '/cach-lam-tra-dau-tam-tuyet-thanh-mat-giai-nhiet' ||
        pathname === '/cach-lam-tra-dau-tam-tuyet-thom-mat-giai-nhiet-don-gian-tai-nha'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-tra-dau-tam-tuyet');
      } else if (
        pathname === '/tra-chanh-gia-tay' ||
        pathname === '/tra-chanh' ||
        pathname === '/cach-nau-tra-chanh-gia-tay' ||
        pathname === '/cach-lam-tra-chanh' ||
        pathname === '/cach-nau-tra-chanh' ||
        pathname === '/cach-lam-tra-chanh-gia-tay-quang-dong' ||
        pathname === '/cach-lam-tra-chanh-gia-tay-thom-mat-giai-nhiet' ||
        pathname === '/cach-lam-tra-chanh-gia-tay-thom-mat-giai-nhiet-don-gian-tai-nha'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-tra-chanh-gia-tay');
      } else if (
        pathname === '/cacao-dam-tran-chau' ||
        pathname === '/cacao-dam' ||
        pathname === '/cach-nau-cacao-dam-tran-chau' ||
        pathname === '/cach-lam-cacao-dam' ||
        pathname === '/cach-nau-cacao-dam' ||
        pathname === '/cach-lam-cacao-dam-tran-chau-thom-mat' ||
        pathname === '/cach-lam-cacao-dam-tran-chau-thom-mat-giai-nhiet' ||
        pathname === '/cach-lam-cacao-dam-tran-chau-thom-mat-giai-nhiet-don-gian-tai-nha'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-cacao-dam-tran-chau');
      } else if (
        pathname === '/matcha-latte-kem-sua' ||
        pathname === '/matcha-latte' ||
        pathname === '/cach-nau-matcha-latte-kem-sua' ||
        pathname === '/cach-lam-matcha-latte' ||
        pathname === '/cach-nau-matcha-latte' ||
        pathname === '/cach-lam-matcha-latte-kem-sua-thom-mat-tai-nha' ||
        pathname === '/cach-lam-matcha-latte-kem-sua-thom-mat-giai-nhiet' ||
        pathname === '/cach-lam-matcha-latte-kem-sua-thom-mat-giai-nhiet-don-gian-tai-nha'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-matcha-latte-kem-sua');
      } else if (
        pathname === '/tra-vai-lai' ||
        pathname === '/tra-vai' ||
        pathname === '/cach-nau-tra-vai-lai' ||
        pathname === '/cach-lam-tra-vai' ||
        pathname === '/cach-nau-tra-vai' ||
        pathname === '/cach-lam-tra-vai-lai-thom-mat-giai-nhiet' ||
        pathname === '/cach-lam-tra-vai-lai-thom-mat-giai-nhiet-don-gian-tai-nha'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-tra-vai-lai');
      } else if (
        pathname === '/tra-xoai-macchiato' ||
        pathname === '/tra-xoai-macchiato-kem-cheese' ||
        pathname === '/tra-xoai' ||
        pathname === '/cach-nau-tra-xoai-macchiato' ||
        pathname === '/cach-lam-tra-xoai-macchiato' ||
        pathname === '/cach-nau-tra-xoai-macchiato-kem-cheese' ||
        pathname === '/cach-lam-tra-xoai' ||
        pathname === '/cach-nau-tra-xoai' ||
        pathname === '/cach-lam-tra-xoai-macchiato-kem-cheese-thanh-mat-giai-nhiet' ||
        pathname === '/cach-lam-tra-xoai-macchiato-kem-cheese-thom-mat-giai-nhiet-don-gian-tai-nha'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-tra-xoai-macchiato-kem-cheese');
      } else if (
        pathname === '/tra-oi-hong-xi-muoi' ||
        pathname === '/tra-oi-hong' ||
        pathname === '/cach-nau-tra-oi-hong-xi-muoi' ||
        pathname === '/cach-lam-tra-oi-hong' ||
        pathname === '/cach-nau-tra-oi-hong' ||
        pathname === '/cach-lam-tra-oi-hong-xi-muoi-thom-ngon-giai-nhiet' ||
        pathname === '/cach-lam-tra-oi-hong-xi-muoi-thom-mat-giai-nhiet' ||
        pathname === '/cach-lam-tra-oi-hong-xi-muoi-thom-mat-giai-nhiet-don-gian-tai-nha'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-tra-oi-hong-xi-muoi');
      } else if (
        pathname === '/nuoc-ep-cam-ca-rot' ||
        pathname === '/cam-ca-rot' ||
        pathname === '/cach-nau-nuoc-ep-cam-ca-rot' ||
        pathname === '/cach-lam-cam-ca-rot' ||
        pathname === '/cach-lam-nuoc-ep-cam-ca-rot-thom-mat-giai-nhiet' ||
        pathname === '/cach-lam-nuoc-ep-cam-ca-rot-thom-mat-giai-nhiet-don-gian-tai-nha'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-nuoc-ep-cam-ca-rot');
      } else if (
        pathname === '/chan-ga-sa-tac-rut-xuong' ||
        pathname === '/chan-ga-sa-tac' ||
        pathname === '/cach-nau-chan-ga-sa-tac-rut-xuong' ||
        pathname === '/cach-lam-chan-ga-sa-tac' ||
        pathname === '/cach-nau-chan-ga-sa-tac' ||
        pathname === '/cach-lam-chan-ga-sa-tac-rut-xuong-chuan-vi' ||
        pathname === '/cach-lam-chan-ga-sa-tac-dam-da-cay-nong-ben-moi-chuan-quan'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-chan-ga-sa-tac-rut-xuong');
      } else if (
        pathname === '/sun-ga-rang-muoi-ot' ||
        pathname === '/sun-ga-rang-muoi' ||
        pathname === '/cach-nau-sun-ga-rang-muoi-ot' ||
        pathname === '/cach-lam-sun-ga-rang-muoi' ||
        pathname === '/cach-nau-sun-ga-rang-muoi' ||
        pathname === '/cach-lam-sun-ga-rang-muoi-ot-dam-da-cay-nong-ben-moi' ||
        pathname === '/cach-lam-sun-ga-rang-muoi-ot-dam-da-cay-nong-ben-moi-chuan-quan'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-sun-ga-rang-muoi-ot');
      } else if (
        pathname === '/bo-to-nuong-ngoi-bo-toi' ||
        pathname === '/bo-to-nuong-ngoi' ||
        pathname === '/cach-lam-bo-to-nuong-ngoi' ||
        pathname === '/cach-lam-bo-to-nuong-ngoi-bo-toi' ||
        pathname === '/cach-nau-bo-to-nuong-ngoi-bo-toi' ||
        pathname === '/cach-lam-bo-to-nuong-ngoi-thom-ngon-ben-moi' ||
        pathname === '/cach-lam-bo-to-nuong-ngoi-da-gion-thit-mem-thom-lung-khoi-than'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-nau-bo-to-nuong-ngoi');
      } else if (
        pathname === '/nem-chua-ran' ||
        pathname === '/nem-chua-ran-ha-noi' ||
        pathname === '/cach-nau-nem-chua-ran' ||
        pathname === '/cach-nau-nem-chua-ran-ha-noi' ||
        pathname === '/cach-lam-nem-chua-ran' ||
        pathname === '/cach-lam-nem-chua-ran-ha-noi-chuan-vi-pho-co' ||
        pathname === '/cach-lam-nem-chua-ran-pho-co' ||
        pathname === '/cach-lam-nem-chua-ran-pho-co-vang-ruom' ||
        pathname === '/cach-lam-nem-chua-ran-pho-co-vang-ruom-gion-rum' ||
        pathname === '/cach-lam-nem-chua-ran-pho-co-vang-ruom-gion-rum-bat-bai-tai-nha'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-nem-chua-ran-ha-noi');
      } else if (
        pathname === '/long-bo-xao-dua-chua' ||
        pathname === '/long-bo-xao-dua' ||
        pathname === '/cach-nau-long-bo-xao-dua-chua' ||
        pathname === '/cach-nau-long-bo-xao-dua' ||
        pathname === '/cach-lam-long-bo-xao-dua' ||
        pathname === '/cach-lam-long-bo-xao-dua-chua-gion-ngon' ||
        pathname === '/cach-lam-long-bo-xao-dua-chua-gion-ngon-xanh-muot-chuan-bep-truong'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-long-bo-xao-dua-chua');
      } else if (
        pathname === '/tai-heo-sot-thai-chua-cay' ||
        pathname === '/tai-heo-sot-thai' ||
        pathname === '/cach-nau-tai-heo-sot-thai-chua-cay' ||
        pathname === '/cach-nau-tai-heo-sot-thai' ||
        pathname === '/cach-lam-tai-heo-sot-thai' ||
        pathname === '/cach-lam-tai-heo-sot-thai-dam-da-ben-moi-chuan-quan' ||
        pathname === '/cach-lam-tai-heo-sot-thai-dam-da-cay-nong-ben-moi-chuan-quan'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-tai-heo-sot-thai-chua-cay');
      } else if (
        pathname === '/bap-bo-ngam-mam-tieu-so' ||
        pathname === '/bap-bo-ngam-mam' ||
        pathname === '/cach-nau-bap-bo-ngam-mam-tieu-so' ||
        pathname === '/cach-nau-bap-bo-ngam-mam' ||
        pathname === '/cach-lam-bap-bo-ngam-mam' ||
        pathname === '/cach-lam-bap-bo-ngam-mam-dam-da-ben-moi' ||
        pathname === '/cach-lam-bap-bo-ngam-mam-dam-da-cay-nong-ben-moi-chuan-quan'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-bap-bo-ngam-mam-tieu-so');
      } else if (
        pathname === '/long-nuong' ||
        pathname === '/long-nuong-sa-te' ||
        pathname === '/cach-nau-long-nuong' ||
        pathname === '/cach-lam-long-nuong' ||
        pathname === '/cach-nau-long-nuong-sa-te' ||
        pathname === '/cach-lam-long-nuong-sa-te-cay-gion-ben-moi' ||
        pathname === '/cach-lam-long-nuong-sa-te-gion-cay-than-hoa-chuan-vi' ||
        pathname === '/cach-lam-long-nuong-sa-te-cay-gion-rum-than-hoa-thom-lung-moi-nhau'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-long-nuong-sa-te');
      } else if (pathname === '/cach-lam-bun-mam-mien-tay' || pathname === '/cach-lam-bun-mam' || pathname === '/cach-nau-bun-mam') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-nau-bun-mam-mien-tay');
      } else if (pathname === '/cach-nau-bun-nuoc-leo' || pathname === '/cach-lam-bun-nuoc-leo' || pathname === '/cach-lam-bun-nuoc-leo-soc-trang') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-nau-bun-nuoc-leo-soc-trang');
      } else if (pathname === '/canh-chua-ca-loc' || pathname === '/cach-lam-canh-chua-ca-loc' || pathname === '/cach-nau-canh-chua-ca-loc-nam-bo') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-nau-canh-chua-ca-loc');
      } else if (pathname === '/lau-mam-mien-tay' || pathname === '/cach-lam-lau-mam-mien-tay' || pathname === '/lau-mam' || pathname === '/cach-lam-lau-mam' || pathname === '/cach-nau-lau-mam') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-nau-lau-mam-mien-tay');
      } else if (pathname === '/ca-kho-to' || pathname === '/cach-lam-ca-kho-to' || pathname === '/cach-nau-ca-kho-to' || pathname === '/com-ca-kho-to' || pathname === '/cach-lam-com-ca-kho-to') {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-nau-com-ca-kho-to');
      } else if (pathname === '/an-gi-cho-do-ngan') {
        window.history.replaceState({ tab: 'blog' }, '', '/an-gi-cho-do-ngan-goi-y-mon-ngon-doi-vi-de-an-cho-ca-nha');
      } else if (
        pathname === '/mon-ngon-tu-chan-gio-heo' ||
        pathname === '/gio-heo-lam-mon-gi-ngon' ||
        pathname === '/chan-gio-heo-nau-mon-gi-ngon' ||
        pathname === '/chan-gio-heo-lam-mon-gi-ngon' ||
        pathname === '/chan-gio-nau-mon-gi-ngon' ||
        pathname === '/chan-gio-lam-mon-gi-ngon' ||
        pathname === '/gio-heo-nau-gi-ngon' ||
        pathname === '/gio-heo-lam-gi-ngon' ||
        pathname === '/mon-ngon-tu-gio-heo' ||
        pathname === '/mon-ngon-tu-chan-gio'
      ) {
        window.history.replaceState({ tab: 'blog' }, '', '/gio-heo-nau-mon-gi-ngon');
      } else if (
        pathname === '/cac-mon-thit-heo-kho' ||
        pathname === '/thit-heo-kho-gi-ngon' ||
        pathname === '/mon-thit-heo-kho' ||
        pathname === '/thit-kho-gi-ngon' ||
        pathname === '/thit-heo-kho-ngon'
      ) {
        window.history.replaceState({ tab: 'blog' }, '', '/thit-heo-kho-gi-ngon-goi-y-10-mon-kho-dam-da-hao-com');
      } else if (
        pathname === '/mon-ngon-tu-tai-heo' ||
        pathname === '/tai-heo-lam-mon-gi-ngon' ||
        pathname === '/cac-mon-ngon-tu-tai-heo' ||
        pathname === '/tai-heo-nau-mon-gi-ngon' ||
        pathname === '/tai-heo-lam-gi-ngon'
      ) {
        window.history.replaceState({ tab: 'blog' }, '', '/goi-y-tai-heo-lam-mon-gi-ngon');
      } else if (
        pathname === '/mon-ngon-tu-thit-ba-chi' ||
        pathname === '/thit-ba-chi-lam-mon-gi-ngon-10-mon-ngon-tu-thit-ba-chi' ||
        pathname === '/thit-ba-roi-lam-mon-gi-ngon' ||
        pathname === '/mon-ngon-tu-thit-ba-roi'
      ) {
        window.history.replaceState({ tab: 'blog' }, '', '/thit-ba-chi-lam-mon-gi-ngon');
      } else if (
        pathname === '/mon-ngon-tu-thit-bam' ||
        pathname === '/thit-heo-xay-lam-mon-gi-ngon' ||
        pathname === '/mon-ngon-tu-thit-heo-xay'
      ) {
        window.history.replaceState({ tab: 'blog' }, '', '/thit-bam-lam-mon-gi-ngon');
      } else if (
        pathname === '/cach-nau-com-bo-xao-can-toi' ||
        pathname === '/cach-nau-com-bo-xao-can-toi-thom-ngon-dam-da-chuan-quan' ||
        pathname === '/cach-lam-com-bo-xao-can-toi-thom-ngon-dam-da-chuan-quan' ||
        pathname === '/com-bo-xao-can-toi'
      ) {
        window.history.replaceState({ tab: 'discover', sub: 'recipe' }, '', '/cach-lam-com-bo-xao-can-toi');
      }
    }
    return tab;
  });
  const [affiliateConfig, setAffiliateConfig] = useState<AffiliateConfig>(DEFAULT_AFFILIATE_CONFIG);
  const [selectedDish, setSelectedDish] = useState<Dish | null>(null);
  const [isAffiliateModalOpen, setIsAffiliateModalOpen] = useState(false);
  const [userLocation, setUserLocation] = useState<UserLocation>(getStoredUserLocation);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [locationTargetDish, setLocationTargetDish] = useState<string | undefined>(undefined);
  const [gpsToast, setGpsToast] = useState<{ message: string; city: string; district?: string } | null>(null);

  // Navigate tab with clean URL & History API
  const handleNavigateTab = useCallback((newTab: TabType) => {
    setActiveTab(newTab);
    const currentPath = window.location.pathname.replace(/\/$/, '') || '/';
    const isRecipePath =
      currentPath.startsWith('/cach-nau-') ||
      currentPath.startsWith('/cach-lam-') ||
      currentPath.startsWith('/cach-nau-mon-ngon/');
    const isRegionCurrentPath = isRegionPath(currentPath);

    // If navigating to discover and already on a discover subpath, don't overwrite it
    let targetPath = TAB_CONFIG[newTab]?.path || '/';
    if (newTab === 'discover') {
      if (
        currentPath === '/thuc-don-moi-ngay' ||
        currentPath === '/cach-nau-mon-ngon' ||
        isRecipePath ||
        isRegionCurrentPath ||
        currentPath === '/am-thuc-vung-mien'
      ) {
        targetPath = currentPath;
      } else {
        targetPath = '/am-thuc-vung-mien';
      }
    } else if (newTab === 'blog') {
      targetPath = '/blog';
    }
    const shouldPushHistory =
      newTab === 'blog'
        ? window.location.pathname + window.location.search !== targetPath
        : window.location.pathname !== targetPath;
    if (shouldPushHistory) {
      window.history.pushState({ tab: newTab }, '', targetPath);
      window.dispatchEvent(new Event('locationchange'));
    }
    const targetIsRecipe =
      targetPath.startsWith('/cach-nau-') ||
      targetPath.startsWith('/cach-lam-') ||
      targetPath.startsWith('/cach-nau-mon-ngon/');
    const targetRegionId = getRegionFromUrl();
    if (!targetIsRecipe && !targetRegionId) {
      updateTabSEO(newTab);
    } else if (targetRegionId) {
      updateRegionSEO(targetRegionId);
    }
    // Cuộn lên đầu trang mượt mà qua requestAnimationFrame để tránh forced reflow
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    });
  }, []);

  // Sync with browser Back/Forward buttons, secret admin URL query, and keyboard shortcut
  useEffect(() => {
    const pathname = window.location.pathname.replace(/\/$/, '') || '/';
    const isCurrentPathRecipe =
      !isBlogPostSlug(pathname) &&
      (pathname.startsWith('/cach-nau-mon-ngon/') ||
        ((pathname.startsWith('/cach-nau-') || pathname.startsWith('/cach-lam-')) &&
          Boolean(findDishByRecipeSlug(pathname, INITIAL_DISHES))));
    const currentRegionId = getRegionFromUrl();

    // Initial SEO update on tab change (never overwrite individual blog article canonicals to /blog)
    const isIndividualBlogArticle = activeTab === 'blog' && pathname !== '/blog' && !isBlogCategoryHubPath(pathname);
    if (!isCurrentPathRecipe && !currentRegionId && !isIndividualBlogArticle) {
      updateTabSEO(activeTab);
    } else if (currentRegionId) {
      updateRegionSEO(currentRegionId);
    }
    // Note: Do not call window.scrollTo synchronously on mount to avoid forced reflow during first paint!

    // Defer blog custom post sync so it NEVER blocks initial mobile FCP or LCP
    const isBlogRoute =
      !isCurrentPathRecipe &&
      !currentRegionId &&
      (pathname.startsWith('/blog') ||
        pathname === '/admin' ||
        activeTab === 'blog' ||
        activeTab === 'admin' ||
        (pathname !== '/' &&
          ![
            '/vong-quay',
            '/mon-ngon',
            '/do-uong-an-vat',
            '/lich-an-theo-tuan',
            '/quan-ngon',
            '/kham-pha-am-thuc',
            '/am-thuc-vung-mien',
            '/thuc-don-moi-ngay',
            '/cach-nau-mon-ngon',
            '/ai-goi-y-mon-an',
            '/gioi-thieu',
            '/lien-he',
            '/chinh-sach-bao-mat',
            '/dieu-khoan-su-dung',
            '/chinh-sach-bien-tap',
          ].includes(pathname)));

    if (isBlogRoute) {
      const syncBlog = async () => {
        const { fetchAndSyncCustomPosts, fetchSinglePost } = await import('./data/blogPosts');
        const syncedPosts = await fetchAndSyncCustomPosts();
        if (isBlogCategoryHubPath(pathname)) {
          return;
        }
        const cleanSlug = pathname.replace(/^\/?blog\//, '').replace(/^\//, '').toLowerCase().trim();
        if (cleanSlug && cleanSlug !== '/' && cleanSlug !== 'admin' && cleanSlug !== 'blog') {
          const isCustomPost =
            Array.isArray(syncedPosts) &&
            syncedPosts.some(
              (p) =>
                (p.slug && p.slug.toLowerCase() === cleanSlug) ||
                (p.id && p.id.toLowerCase() === cleanSlug) ||
                ((p as any).oldSlug && String((p as any).oldSlug).toLowerCase() === cleanSlug)
            );
          if (isCustomPost) {
            if (activeTab !== 'blog') setActiveTab('blog');
            return;
          }
          if (!isCurrentPathRecipe && !currentRegionId) {
            const singlePost = await fetchSinglePost(cleanSlug);
            if (singlePost && activeTab !== 'blog') {
              setActiveTab('blog');
            }
          }
        }
      };

      syncBlog().catch(() => {});
    }

    // Check if URL has secret query ?admin=1 or ?admin=inbox
    const params = new URLSearchParams(window.location.search);
    if (params.get('admin') === '1' || params.get('admin') === 'inbox') {
      const isInbox = params.get('admin') === 'inbox';
      handleNavigateTab('admin');
      if (isInbox) {
        window.history.replaceState({ tab: 'admin' }, '', '/admin?tab=inbox');
      } else {
        window.history.replaceState({ tab: 'admin' }, '', '/admin');
      }
    }

    const syncFromLocation = () => {
      const currentTab = getTabFromUrl();
      setActiveTab(currentTab);
      const isPopRecipe =
        window.location.pathname.startsWith('/cach-nau-') ||
        window.location.pathname.startsWith('/cach-lam-') ||
        window.location.pathname.startsWith('/cach-nau-mon-ngon/');
      const popPathname = window.location.pathname.replace(/\/$/, '') || '/';
      const popRegionId = getRegionFromUrl();
      const isPopIndividualBlog = currentTab === 'blog' && popPathname !== '/blog' && !isBlogCategoryHubPath(popPathname);
      if (!isPopRecipe && !popRegionId && !isPopIndividualBlog) {
        updateTabSEO(currentTab);
      } else if (popRegionId) {
        updateRegionSEO(popRegionId);
      }
    };

    const handlePopState = () => {
      const currentTab = getTabFromUrl();
      syncFromLocation();

      // Restore exact scroll position saved for this history entry on browser Back/Forward
      if (currentTab !== 'admin' && !window.location.pathname.startsWith('/admin')) {
        restoreScrollForCurrentEntry();
      }
    };

    const handleLocationChange = () => {
      syncFromLocation();
    };

    const handleCustomPostsUpdated = () => {
      // Re-evaluate current tab only if changed, without scrolling
      const currentTab = getTabFromUrl();
      if (currentTab !== activeTab) {
        setActiveTab(currentTab);
      }
    };

    // Shortcut: Press Ctrl + Shift + A (or Alt + Shift + A) to open Admin (Inbox tab)
    const handleKeyDown = (e: KeyboardEvent) => {
      // Never trigger if user is already on the admin page or editor
      if (activeTab === 'admin' || window.location.pathname.startsWith('/admin')) {
        return;
      }

      // Never trigger if user is typing inside any input, textarea, select, or contenteditable editor
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
          target.isContentEditable ||
          target.closest?.('[contenteditable="true"]') ||
          target.closest?.('.blog-editor-canvas') ||
          target.getAttribute?.('contenteditable') === 'true' ||
          target.getAttribute?.('role') === 'textbox')
      ) {
        return;
      }

      // Require Ctrl / Meta / Alt so typing uppercase "A" or "À" (Shift + A) is NEVER hijacked
      if ((e.ctrlKey || e.metaKey || e.altKey) && e.shiftKey && (e.key === 'A' || e.key === 'a')) {
        e.preventDefault();
        handleNavigateTab('admin');
        window.history.pushState({ tab: 'admin' }, '', '/admin?tab=inbox');
        window.dispatchEvent(new Event('locationchange'));
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('locationchange', handleLocationChange);
    window.addEventListener('custom-posts-updated', handleCustomPostsUpdated);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('locationchange', handleLocationChange);
      window.removeEventListener('custom-posts-updated', handleCustomPostsUpdated);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeTab]);

  const [clickStats, setClickStats] = useState<{
    totalClicks: number;
    estimatedTotalCommission: number;
    clicksByPlatform: {
      shopeefood: number;
      grabfood: number;
      befood: number;
    };
    recentClicks: ClickRecord[];
  }>({
    totalClicks: 4,
    estimatedTotalCommission: 14300,
    clicksByPlatform: {
      shopeefood: 2,
      grabfood: 1,
      befood: 1,
    },
    recentClicks: [
      {
        id: 'clk_1',
        dishId: 'com-tam',
        dishName: 'Cơm tấm sườn bì chả',
        platform: 'shopeefood',
        timestamp: new Date().toISOString(),
        estimatedCommission: 3500,
      },
    ],
  });

  // Fetch config and click stats from server when affiliate modal opens or in idle
  const fetchAffiliateData = useCallback(async () => {
    try {
      const res = await fetch('/api/affiliate/config');
      if (res.ok) {
        const data = await res.json();
        if (data.config) {
          setAffiliateConfig(data.config);
        }
        if (data.stats) {
          setClickStats(data.stats);
        }
      }
    } catch {
      // Fallback in case of network issue
    }
  }, []);

  useEffect(() => {
    if (isAffiliateModalOpen) {
      fetchAffiliateData();
    }
  }, [isAffiliateModalOpen, fetchAffiliateData]);

  // Sync custom blog posts on blog / admin route or tab switch
  useEffect(() => {
    const pathname = window.location.pathname.replace(/\/$/, '') || '/';
    const isBlog = activeTab === 'blog' || activeTab === 'admin' || pathname.startsWith('/blog') || pathname === '/admin';
    if (!isBlog) return;

    const isAdmin = activeTab === 'admin' || pathname === '/admin';
    import('./data/blogPosts')
      .then(({ fetchAndSyncCustomPosts }) => fetchAndSyncCustomPosts(isAdmin))
      .catch(() => {
        // Fallback silently
      });
  }, [activeTab]);

  // Listen for global location events
  useEffect(() => {
    const handleLocationUpdated = (e: Event) => {
      const customEvent = e as CustomEvent<UserLocation>;
      if (customEvent.detail) {
        setUserLocation(customEvent.detail);
      }
    };

    const handleOpenLocationModal = (e: Event) => {
      const customEvent = e as CustomEvent<{ dishName?: string }>;
      setLocationTargetDish(customEvent.detail?.dishName);
      setIsLocationModalOpen(true);
    };

    window.addEventListener('user-location-updated', handleLocationUpdated);
    window.addEventListener('open-location-modal', handleOpenLocationModal);

    return () => {
      window.removeEventListener('user-location-updated', handleLocationUpdated);
      window.removeEventListener('open-location-modal', handleOpenLocationModal);
    };
  }, []);

  // Tự động định vị vị trí thực tế của người dùng khi truy cập app
  useEffect(() => {
    let isCancelled = false;
    const triggerAutoDetect = async () => {
      if (!isAutoDetectLocationEnabled()) return;
      // Do not overwrite if user has already chosen their location manually
      const stored = getStoredUserLocation();
      if (stored && stored.source === 'manual') return;

      try {
        const detected = await autoDetectUserLocation();
        if (!isCancelled && detected && detected.source === 'gps') {
          setUserLocation(detected);
          setGpsToast({
            message: 'Đã định vị vị trí GPS của bạn',
            city: detected.city,
            district: detected.district,
          });
          setTimeout(() => {
            if (!isCancelled) setGpsToast(null);
          }, 4500);
        }
      } catch {
        // Silent fallback
      }
    };

    const timer = setTimeout(() => {
      if ('requestIdleCallback' in window) {
        (window as any).requestIdleCallback(triggerAutoDetect);
      } else {
        triggerAutoDetect();
      }
    }, 3500);
    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, []);

  const handleSaveAffiliateConfig = async (newConfig: AffiliateConfig) => {
    setAffiliateConfig(newConfig);
    try {
      await fetch('/api/affiliate/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newConfig),
      });
      fetchAffiliateData();
    } catch (err) {
      console.warn('Failed to update config on server', err);
    }
  };

  const handleLocationSelected = (newLocation: UserLocation) => {
    setUserLocation(newLocation);
    saveUserLocation(newLocation);
  };

  const openLocationPicker = (dishName?: string) => {
    setLocationTargetDish(dishName);
    setIsLocationModalOpen(true);
  };

  const [adminBarSession, setAdminBarSession] = useState<StoredAdminSession | null>(() =>
    readStoredAdminSession()
  );

  useEffect(() => {
    const syncAdminSession = () => {
      setAdminBarSession(readStoredAdminSession());
    };
    const handleStorage = (e: StorageEvent) => {
      if (!e.key || e.key === ADMIN_SESSION_STORAGE_KEY) {
        syncAdminSession();
      }
    };
    window.addEventListener(ADMIN_SESSION_CHANGED_EVENT, syncAdminSession);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(ADMIN_SESSION_CHANGED_EVENT, syncAdminSession);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const showAdminTopBar = Boolean(adminBarSession) && activeTab !== 'admin';

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAF9] text-stone-900 font-sans overflow-x-clip">
      {/* WordPress-style Quick Edit Bar (Only visible when admin is logged in) */}
      {showAdminTopBar && adminBarSession && (
        <AdminTopBar
          activeTab={activeTab}
          session={adminBarSession}
          onNavigateTab={handleNavigateTab}
          onLoggedOut={() => setAdminBarSession(null)}
        />
      )}

      {/* Top Navigation */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={handleNavigateTab}
        onOpenAffiliateModal={() => setIsAffiliateModalOpen(true)}
        userLocation={userLocation}
        onOpenLocationModal={() => openLocationPicker()}
        hasAdminBar={showAdminTopBar}
      />

      {/* Breadcrumbs navigation for subpages (omitted on tarot homepage) */}
      {activeTab !== 'tarot' && (
        <ErrorBoundary fallback={null}>
          <Breadcrumbs activeTab={activeTab} onNavigate={handleNavigateTab} />
        </ErrorBoundary>
      )}

      {/* Main Container */}
      <ErrorBoundary>
        <main className="flex-1 min-w-0 pb-1 sm:pb-2">
        {activeTab === 'wheel' && (
          <Suspense fallback={<div className="min-h-[280px] flex items-center justify-center text-stone-400 text-xs">Đang tải Vòng Quay...</div>}>
            <LuckyWheel
              affiliateConfig={affiliateConfig}
              onDishSelect={(dish) => setSelectedDish(dish)}
              userLocation={userLocation}
              onOpenLocationModal={openLocationPicker}
              onNavigate={handleNavigateTab}
            />
          </Suspense>
        )}

        {activeTab === 'planner' && (
          <Suspense fallback={<div className="min-h-[280px] flex items-center justify-center text-stone-400 text-xs">Đang tải Lên Lịch Ăn...</div>}>
            <MealPlanner
              affiliateConfig={affiliateConfig}
              userLocation={userLocation}
              onOpenLocationModal={openLocationPicker}
              onSelectDish={(dish) => setSelectedDish(dish)}
              onNavigate={handleNavigateTab}
            />
          </Suspense>
        )}

        {activeTab === 'ai' && (
          <Suspense fallback={<div className="min-h-[280px] flex items-center justify-center text-stone-400 text-xs">Đang tải Trợ lý AI...</div>}>
            <AIAssistant
              affiliateConfig={affiliateConfig}
              userLocation={userLocation}
              onOpenLocationModal={openLocationPicker}
              onSelectDish={(dish) => setSelectedDish(dish)}
              selectedDish={selectedDish}
              onNavigate={handleNavigateTab}
            />
          </Suspense>
        )}

        {activeTab === 'tarot' && (
          <>
            <FoodTarot
              affiliateConfig={affiliateConfig}
              onSelectDish={(dish) => setSelectedDish(dish)}
              userLocation={userLocation}
              onOpenLocationModal={openLocationPicker}
              onNavigate={handleNavigateTab}
            />
            <CrossLinkEcosystemSection
              activeTab="tarot"
              onNavigate={handleNavigateTab}
              standalone
            />
          </>
        )}

        {activeTab === 'catalog' && (
          <Suspense fallback={<div className="min-h-[280px] flex items-center justify-center text-stone-400 text-xs">Đang tải Danh bạ Món Ngon...</div>}>
            <DishCatalog
              affiliateConfig={affiliateConfig}
              onSelectDish={(dish) => setSelectedDish(dish)}
              selectedDish={selectedDish}
              userLocation={userLocation}
              onOpenLocationModal={openLocationPicker}
              onNavigate={handleNavigateTab}
            />
          </Suspense>
        )}

        {activeTab === 'snacks' && (
          <Suspense fallback={<div className="min-h-[280px] flex items-center justify-center text-stone-400 text-xs">Đang tải Trà Sữa & Ăn Vặt...</div>}>
            <SnacksTeaPage
              affiliateConfig={affiliateConfig}
              onSelectDish={(dish) => setSelectedDish(dish)}
              selectedDish={selectedDish}
              userLocation={userLocation}
              onOpenLocationModal={openLocationPicker}
              onNavigate={handleNavigateTab}
            />
          </Suspense>
        )}

        {activeTab === 'discover' && (
          <FoodDiscoveryPage
            onSelectDish={(dish) => setSelectedDish(dish)}
            onNavigate={handleNavigateTab}
            userLocation={userLocation}
            affiliateConfig={affiliateConfig}
          />
        )}

        {activeTab === 'about' && (
          <AboutPage onNavigate={handleNavigateTab} />
        )}

        {activeTab === 'contact' && (
          <ContactPage onNavigate={handleNavigateTab} />
        )}

        {activeTab === 'privacy' && (
          <PrivacyPolicyPage onNavigate={handleNavigateTab} />
        )}

        {activeTab === 'terms' && (
          <TermsOfServicePage onNavigate={handleNavigateTab} />
        )}

        {activeTab === 'editorial' && (
          <EditorialPolicyPage onNavigate={handleNavigateTab} />
        )}

        {activeTab === 'blog' && (
          <BlogPage
            onNavigate={handleNavigateTab}
            onSelectDish={(dish) => setSelectedDish(dish)}
          />
        )}

        {activeTab === 'admin' && (
          <Suspense fallback={<div className="min-h-[280px] flex items-center justify-center text-stone-400 text-xs">Đang mở Quản Trị...</div>}>
            <AdminBlogPage
              onNavigate={handleNavigateTab}
            />
          </Suspense>
        )}

        {activeTab === 'restaurants' && (
          <Suspense fallback={<div className="min-h-[280px] flex items-center justify-center text-stone-400 text-xs">Đang tải Quán Ngon...</div>}>
            <RestaurantsPage
              userLocation={userLocation}
              onOpenLocationModal={openLocationPicker}
              onSelectDish={(dishId) => {
                const found = INITIAL_DISHES.find(d => d.id === dishId);
                if (found) setSelectedDish(found);
              }}
              onNavigateContact={() => handleNavigateTab('contact')}
            />
          </Suspense>
        )}

        {/* Editorial SEO Content & FAQ Accordion (Loaded on demand as user scrolls near bottom) */}
        <DeferredSeoContentFaq activeTab={activeTab} onNavigate={handleNavigateTab} />

        {activeTab === 'tarot' && (
          <HomepageBlogCategoriesSection onNavigate={handleNavigateTab} />
        )}
      </main>
      </ErrorBoundary>

      {/* Dish Detail Modal (Rendered only on demand) */}
      {selectedDish && (
        <Suspense fallback={null}>
          <DishDetailModal
            dish={selectedDish}
            onClose={() => setSelectedDish(null)}
            affiliateConfig={affiliateConfig}
            userLocation={userLocation}
            onOpenLocationModal={openLocationPicker}
          />
        </Suspense>
      )}

      {/* Location Picker Modal (Rendered only on demand) */}
      {isLocationModalOpen && (
        <Suspense fallback={null}>
          <LocationModal
            isOpen={isLocationModalOpen}
            onClose={() => setIsLocationModalOpen(false)}
            currentLocation={userLocation}
            onLocationChange={handleLocationSelected}
            onSelectLocation={handleLocationSelected}
            targetDishName={locationTargetDish}
            pendingDishName={locationTargetDish}
          />
        </Suspense>
      )}

      {/* Offline Status Connectivity Banner */}
      <OfflineIndicator />

      {/* Order Toast */}
      <OrderToast />

      {/* Affiliate Management & Analytics Modal (Rendered only on demand) */}
      {isAffiliateModalOpen && (
        <Suspense fallback={null}>
          <AffiliateModal
            isOpen={isAffiliateModalOpen}
            onClose={() => setIsAffiliateModalOpen(false)}
            config={affiliateConfig}
            onSaveConfig={handleSaveAffiliateConfig}
            clickStats={clickStats}
          />
        </Suspense>
      )}

      {/* GPS Auto-Detection Toast Notification */}
      {gpsToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 sm:bottom-6 right-4 sm:right-6 z-50 max-w-sm bg-stone-900/95 backdrop-blur-md text-white p-3 sm:p-3.5 rounded-2xl shadow-2xl border border-stone-700/80 flex items-center justify-between gap-3 animate-fade-in text-xs"
        >
          <div className="flex items-center gap-2.5 truncate">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
            </div>
            <div className="truncate text-left">
              <div className="text-[10px] uppercase font-bold text-emerald-400 tracking-wider">
                Định vị GPS tự động
              </div>
              <div className="font-extrabold text-stone-100 truncate">
                {gpsToast.district ? `${gpsToast.district}, ` : ''}{gpsToast.city}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsLocationModalOpen(true)}
              aria-label="Thay đổi vị trí nhận gợi ý món ăn"
              className="text-[11px] font-bold text-orange-400 hover:text-orange-300 underline cursor-pointer px-1 py-0.5"
            >
              Đổi
            </button>
            <button
              type="button"
              onClick={() => setGpsToast(null)}
              aria-label="Đóng thông báo định vị GPS tự động"
              className="text-stone-400 hover:text-stone-200 p-1 rounded-lg hover:bg-stone-800 transition-colors cursor-pointer"
              title="Đóng thông báo"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Footer */}
      <Footer
        onOpenAffiliateModal={() => setIsAffiliateModalOpen(true)}
        onNavigate={handleNavigateTab}
      />
    </div>
  );
}
