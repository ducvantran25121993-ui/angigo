import express from "express";
import http from "http";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import sharp from "sharp";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import { getAllSeoRoutes } from "./src/data/seoRoutes";
import { BLOG_SLUG_ALIASES, INITIAL_BLOG_POSTS } from "./src/data/blogPosts";
import { INITIAL_DISHES } from "./src/data/dishes";
import { getDishRecipe } from "./src/data/recipes";
import { getRecipeSlug, getRecipePath, getRecipeArticleTitle, formatRecipeSeoTitle, formatRecipeIngredientsForSchema, findDishByRecipeSlug, RECIPE_SLUG_ALIASES, CUSTOM_RECIPE_SLUGS, getRecipeRating } from "./src/data/recipeSlugs";
import { REGIONAL_CUISINES } from "./src/data/regionalCuisine";
import { getBlogCategoryBySlug, getBlogCategoryByName, resolveEffectiveBlogCategory } from "./src/data/blogCategories";
import { getDishImageByName } from "./src/utils/dishImageCatalog";
import { buildFullArticleSsrHtml } from "./src/utils/ssrArticleHtml";
import {
  formatBlogSeoTitle,
  parseBlogPublishedIso,
  resolveBlogModifiedIso,
  resolveDisplayBlogAuthor,
} from "./src/utils/seoHelpers";
import {
  buildAiAdvisorSsrHtml,
  buildAiAdvisorSchemaJsonLd,
  buildBlogIndexSsrHtml,
  buildBlogIndexSchemaJsonLd,
  buildRecipeSsrHtml,
  buildContactSsrHtml,
  buildContactSchemaJsonLd,
  buildAboutSsrHtml,
  buildPrivacySsrHtml,
  buildTermsSsrHtml,
  buildEditorialPolicySsrHtml,
  buildAppHubSsrHtml,
  buildWebPageBreadcrumbJsonLd,
  BlogSsrCardItem,
  BLOG_POSTS_PER_PAGE,
} from "./src/utils/ssrPageContent";
import indexNowHandler from "./api/indexnow";

function parseMinutesToIso(str?: string, defaultMinutes = 30): string {
  if (!str) return `PT${defaultMinutes}M`;
  const clean = str.toLowerCase();
  let hours = 0;
  let minutes = 0;

  const hourMatch = clean.match(/(\d+(?:\.\d+)?)\s*(?:-\s*(\d+(?:\.\d+)?))?\s*(?:giờ|tiếng|h(?![a-zà-ỹ]))/);
  if (hourMatch) {
    const h1 = parseFloat(hourMatch[1]);
    const h2 = hourMatch[2] ? parseFloat(hourMatch[2]) : h1;
    hours = Math.round((h1 + h2) / 2);
  }

  const minMatch = clean.match(/(\d+)\s*(?:-\s*(\d+))?\s*(?:phút|p(?![a-zà-ỹ])|m(?![a-zà-ỹ]))/);
  if (minMatch) {
    const m1 = parseInt(minMatch[1], 10);
    const m2 = minMatch[2] ? parseInt(minMatch[2], 10) : m1;
    minutes = Math.round((m1 + m2) / 2);
  }

  if (hours === 0 && minutes === 0) {
    const anyDigit = clean.match(/\d+/);
    if (anyDigit) {
      const val = parseInt(anyDigit[0], 10);
      if (clean.includes('giờ') || clean.includes('tiếng')) {
        hours = val;
      } else {
        minutes = val;
      }
    } else {
      minutes = defaultMinutes;
    }
  }

  if (hours > 0 && minutes > 0) return `PT${hours}H${minutes}M`;
  if (hours > 0) return `PT${hours}H`;
  return `PT${minutes || defaultMinutes}M`;
}

function calculateTotalIsoDuration(prepIso: string, cookIso: string): string {
  const toMinutes = (iso: string): number => {
    let total = 0;
    const h = iso.match(/(\d+)H/);
    if (h) total += parseInt(h[1], 10) * 60;
    const m = iso.match(/(\d+)M/);
    if (m) total += parseInt(m[1], 10);
    return total;
  };
  const totalMin = toMinutes(prepIso) + toMinutes(cookIso);
  if (totalMin <= 0) return 'PT40M';
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h > 0 && m > 0) return `PT${h}H${m}M`;
  if (h > 0) return `PT${h}H`;
  return `PT${m}M`;
}

function formatIngredients(groups?: Array<{ category: string; items: string[] }>): string[] {
  return formatRecipeIngredientsForSchema(groups);
}

dotenv.config();

// Silence benign internal Firestore gRPC idle stream disconnection messages in Node.js
const isBenignFirestoreNotice = (args: any[]) => {
  try {
    for (const a of args) {
      if (!a) continue;
      const s = typeof a === 'string' ? a : (a.message || a.stack || (typeof a === 'object' ? JSON.stringify(a) : String(a)));
      if (
        typeof s === 'string' &&
        (s.includes('Disconnecting idle stream') ||
         s.includes('Timed out waiting for new targets') ||
         (s.includes('GrpcConnection') && s.includes('CANCELLED')) ||
         (s.includes('@firebase/firestore') && s.includes('idle stream')))
      ) {
        return true;
      }
    }
  } catch {}
  return false;
};

const origConsoleError = console.error.bind(console);
const origConsoleWarn = console.warn.bind(console);
console.error = (...args: any[]) => {
  if (isBenignFirestoreNotice(args)) return;
  origConsoleError(...args);
};
console.warn = (...args: any[]) => {
  if (isBenignFirestoreNotice(args)) return;
  origConsoleWarn(...args);
};

if (typeof process !== 'undefined' && process.stderr && typeof process.stderr.write === 'function') {
  const origStderrWrite = process.stderr.write.bind(process.stderr);
  (process.stderr as any).write = function (chunk: any, encoding?: any, callback?: any): boolean {
    const str = typeof chunk === 'string' ? chunk : chunk?.toString() || '';
    if (
      str.includes('Disconnecting idle stream') ||
      str.includes('Timed out waiting for new targets') ||
      (str.includes('GrpcConnection') && str.includes('CANCELLED')) ||
      (str.includes('@firebase/firestore') && str.includes('idle stream'))
    ) {
      if (typeof callback === 'function') callback();
      return true;
    }
    return origStderrWrite(chunk, encoding, callback);
  };
}

let _serverFirestoreInstance: any = null;

async function getServerFirestore() {
  if (_serverFirestoreInstance) return _serverFirestoreInstance;
  const configPath = path.join(process.cwd(), "firebase-applet-config.json");
  if (!fs.existsSync(configPath)) return null;
  try {
    const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
    const { initializeApp, getApps, getApp } = await import("firebase/app");
    const { initializeFirestore, getFirestore, setLogLevel } = await import("firebase/firestore");
    setLogLevel("silent");
    const app = getApps().length === 0 ? initializeApp(config) : getApp();
    try {
      _serverFirestoreInstance = initializeFirestore(
        app,
        {
          experimentalAutoDetectLongPolling: true,
        },
        config.firestoreDatabaseId
      );
    } catch {
      _serverFirestoreInstance = getFirestore(app, config.firestoreDatabaseId);
    }
    return _serverFirestoreInstance;
  } catch (err) {
    console.warn("Could not initialize server Firestore:", err);
    return null;
  }
}

// Compile-time define replaced by esbuild for the production bundle
declare const __IS_PRODUCTION_BUILD__: boolean | undefined;

const app = express();
app.set("trust proxy", 1);
const isBundled =
  typeof __IS_PRODUCTION_BUILD__ !== "undefined" && __IS_PRODUCTION_BUILD__ === true;
const isProduction =
  process.env.NODE_ENV === "production" ||
  isBundled ||
  (typeof __filename !== "undefined" && (__filename.endsWith(".cjs") || __filename.includes("dist")));

if (isProduction && process.env.NODE_ENV !== "production") {
  process.env.NODE_ENV = "production";
}

const DEFAULT_PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

// 301 Permanent Canonical Redirect: www.angigio.com -> angigio.com
app.use((req, res, next) => {
  const host = (req.headers.host || "").toLowerCase();
  if (host.startsWith("www.angigio.com")) {
    const targetUrl = `https://angigio.com${req.originalUrl || req.url}`;
    return res.redirect(301, targetUrl);
  }
  next();
});

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Allow cross-origin requests so any device/domain can sync blog posts seamlessly
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Cache-Control, Pragma, Authorization");
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  next();
});

// In-memory click tracking & stats
interface ClickEvent {
  id: string;
  dishId: string;
  dishName: string;
  platform: "shopeefood" | "grabfood" | "befood";
  timestamp: string;
  estimatedCommission: number;
}

let clickHistory: ClickEvent[] = [
  {
    id: "clk_1",
    dishId: "com-tam",
    dishName: "Cơm tấm sườn bì chả",
    platform: "shopeefood",
    timestamp: new Date(Date.now() - 1000 * 60 * 35).toISOString(),
    estimatedCommission: 3500,
  },
  {
    id: "clk_2",
    dishId: "bun-bo-hue",
    dishName: "Bún bò Huế đặc biệt",
    platform: "grabfood",
    timestamp: new Date(Date.now() - 1000 * 60 * 80).toISOString(),
    estimatedCommission: 4200,
  },
  {
    id: "clk_3",
    dishId: "tra-sua",
    dishName: "Trà sữa trân châu đường đen",
    platform: "shopeefood",
    timestamp: new Date(Date.now() - 1000 * 60 * 140).toISOString(),
    estimatedCommission: 2800,
  },
  {
    id: "clk_4",
    dishId: "pho-bo",
    dishName: "Phở bò tái lăn",
    platform: "befood",
    timestamp: new Date(Date.now() - 1000 * 60 * 220).toISOString(),
    estimatedCommission: 3800,
  },
];

let affiliateConfig = {
  shopeeAffiliateId: "17307790541",
  shopeeSubId: "homnayangi_web",
  shopeeBaseUrl: "https://shopeefood.vn",
  shopeeAffiliateUrl: "https://s.shopee.vn/aff_food_homnayangi",
  
  grabfoodAffiliateId: "GRAB_AFF_VN_777",
  grabfoodDeepLink: "grab://food/search",
  grabfoodWebUrl: "https://food.grab.com/vn/vi/",
  
  befoodPartnerId: "BEFOOD_VN_666",
  befoodWebUrl: "https://be.com.vn/dich-vu/be-food/",
  
  averageCommissionRate: 5.5, // 5.5%
  defaultCity: "TP. Hồ Chí Minh",
};

// Lazy Gemini SDK client
let genAIClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key.startsWith("MY_") || key === "placeholder" || key.trim() === "") {
    return null;
  }
  if (!genAIClient) {
    try {
      genAIClient = new GoogleGenAI({
        apiKey: key,
      });
    } catch {
      genAIClient = null;
    }
  }
  return genAIClient;
}

function getContextualDishes(params: {
  mealTime: string;
  budget: string;
  mood: string;
  weather: string;
  cravings: string;
  location: string;
  partySize: number;
  dietary?: string;
  excludeNames?: string[];
}) {
  const { mealTime, budget, mood, location, excludeNames = [] } = params;
  const b = (budget || "").toLowerCase();

  let targetTier: "under35k" | "35k_60k" | "60k_100k" | "over100k" = "35k_60k";
  if (b.includes("dưới 35k") || b.includes("duoi 35k") || b.includes("< 35k") || b.includes("35k (tiết")) {
    targetTier = "under35k";
  } else if (b.includes("> 100k") || b.includes("trên 100k") || b.includes("sang chảnh")) {
    targetTier = "over100k";
  } else if (b.includes("60k - 100k") || b.includes("60k-100k") || b.includes("100k (đầy")) {
    targetTier = "60k_100k";
  }

  const pool = [
    // --- TIER 1: DƯỚI 35K (TIẾT KIỆM) ---
    {
      tier: "under35k",
      name: "Bánh Mì Pate Thịt Nguội Đầy Đặn Xốt Bơ",
      tagline: "Vỏ giòn tan, ruột mềm thơm pate gan béo ngậy kèm đồ chua chống ngấy",
      category: "Bánh Mì / Ăn Nhanh",
      estimatedPrice: "20.000đ - 30.000đ",
      reason: `Giá cực mềm dưới 35k, chuẩn tiêu chí tiết kiệm cho bữa ${mealTime}.`,
      searchKeyword: "Bánh mì pate thịt nguội",
      tags: ["Tiết kiệm", "Dưới 35k", "Nhanh gọn"],
      calories: "~420 kcal",
      pairWith: "Sữa đậu nành đá mát lạnh",
      image: "/images/banh_mi_pate.jpg",
    },
    {
      tier: "under35k",
      name: "Xôi Xéo Hà Nội Hành Phi Rắc Ruốc Thịt",
      tagline: "Hạt nếp dẻo thơm nước mỡ gà, đỗ xanh bùi mịn hành phi giòn tan",
      category: "Xôi / Ăn Sáng & Trưa",
      estimatedPrice: "20.000đ - 35.000đ",
      reason: "Chi phí dưới 35k mà cực kỳ chắc bụng suốt buổi.",
      searchKeyword: "Xôi xéo Hà Nội",
      tags: ["Tiết kiệm", "Dưới 35k", "Chắc bụng"],
      calories: "~480 kcal",
      pairWith: "Trà đá hoa lài",
      image: "/images/xoi_xeo_ha_noi.jpg",
    },
    {
      tier: "under35k",
      name: "Cháo Sườn Sụn Quẩy Giòn Ruốc Thịt",
      tagline: "Cháo mịn như nhung, sườn sụn giòn sần sật rắc tiêu thơm lừng",
      category: "Cháo Nóng / Dễ Ăn",
      estimatedPrice: "25.000đ - 35.000đ",
      reason: "Ấm bao tử, dễ tiêu hóa, mức giá dưới 35k vừa túi tiền.",
      searchKeyword: "Cháo sườn sụn",
      tags: ["Tiết kiệm", "Dưới 35k", "Ấm bụng"],
      calories: "~390 kcal",
      pairWith: "Nước đậu nành nóng",
      image: "/images/chao_suon_sun.jpg",
    },
    {
      tier: "under35k",
      name: "Bún Riêu Cua Bình Dân Tàu Hũ Ky & Cà Chua",
      tagline: "Nước dùng chua dịu tự nhiên, gạch cua bùi thơm đậm đà",
      category: "Bún Bình Dân",
      estimatedPrice: "25.000đ - 35.000đ",
      reason: "Món nước thanh mát giá chỉ dưới 35k rất hợp túi tiền.",
      searchKeyword: "Bún riêu cua đồng",
      tags: ["Tiết kiệm", "Dưới 35k", "Thanh mát"],
      calories: "~410 kcal",
      pairWith: "Trà đá hoặc nước mía",
      image: "/images/bun_rieu_cua.jpg",
    },
    {
      tier: "under35k",
      name: "Gỏi Cuốn Tôm Thịt Thanh Mát (3 Cuốn)",
      tagline: "Tôm luộc đỏ au, thịt ba chỉ cuốn bánh tráng rau sống giòn mát",
      category: "Món Cuốn / Ăn Nhẹ",
      estimatedPrice: "25.000đ - 35.000đ",
      reason: "Món ăn nhẹ bụng, tươi ngon giải nhiệt giá vừa vặn dưới 35k.",
      searchKeyword: "Gỏi cuốn tôm thịt",
      tags: ["Tiết kiệm", "Dưới 35k", "Healthy"],
      calories: "~320 kcal",
      pairWith: "Nước rau má đậu xanh",
      image: "/images/goi_cuon_tom_thit_chuan.jpg",
    },
    {
      tier: "under35k",
      name: "Bánh Xèo Miền Tây Giòn Rụm Nhân Tôm Thịt Giá",
      tagline: "Vỏ bánh vàng ươm béo ngậy cốt dừa, cuốn rau rừng chấm nước mắm chua ngọt",
      category: "Bánh Ăn Vặt / Ăn Trưa",
      estimatedPrice: "25.000đ - 35.000đ",
      reason: "Chi phí dưới 35k cho một suất bánh xèo giòn rụm bắt vị.",
      searchKeyword: "Bánh xèo miền Tây",
      tags: ["Tiết kiệm", "Dưới 35k", "Giòn rụm"],
      calories: "~450 kcal",
      pairWith: "Trà chanh tươi",
      image: "/images/banh_xeo.jpg",
    },
    {
      tier: "under35k",
      name: "Bánh Mì Ốp La 2 Trứng Xốt Bơ & Dưa Cà",
      tagline: "Trứng lòng đào béo ngậy, bánh mì giòn xốp nóng hổi xịt tương ớt",
      category: "Bánh Mì / Sáng Trưa",
      estimatedPrice: "20.000đ - 30.000đ",
      reason: "Chưa tới 30k cực ngon chuẩn vị bữa ăn tiết kiệm.",
      searchKeyword: "Bánh mì ốp la",
      tags: ["Tiết kiệm", "Dưới 35k", "Nhanh gọn"],
      calories: "~400 kcal",
      pairWith: "Cà phê sữa đá",
      image: "/images/banh_mi_chao.jpg",
    },
    {
      tier: "under35k",
      name: "Bánh Tráng Trộn Sài Gòn Đầy Đủ Trứng Cút Tắc Khô Bò",
      tagline: "Bánh tráng dẻo thấm sốt quất chua cay, rau rau rắm & đậu phụng giòn",
      category: "Ăn Vặt / Ăn Nhẹ",
      estimatedPrice: "20.000đ - 30.000đ",
      reason: "Bắt vị xế chiều giải stress giá siêu tiết kiệm dưới 35k.",
      searchKeyword: "Bánh tráng trộn",
      tags: ["Tiết kiệm", "Dưới 35k", "Ăn vặt"],
      calories: "~350 kcal",
      pairWith: "Trà chanh giã tay",
      image: "/images/banh_trang_tron.jpg",
    },
    {
      tier: "under35k",
      name: "Bột Chiên Trứng Đồ Chua Sài Gòn Giòn Rụm",
      tagline: "Bột cắt khối chiên giòn xém, đập trứng gà béo ngậy ăn kèm đu đủ bào",
      category: "Ăn Vặt / Ăn Tối",
      estimatedPrice: "25.000đ - 35.000đ",
      reason: "Nóng hổi giòn rụm giá chỉ 25k - 35k vô cùng hấp dẫn.",
      searchKeyword: "Bột chiên trứng",
      tags: ["Tiết kiệm", "Dưới 35k", "Giòn rụm"],
      calories: "~460 kcal",
      pairWith: "Trà đá đường",
      image: "/images/bot_chien.jpg",
    },
    {
      tier: "under35k",
      name: "Hủ Tiếu Gõ Nước Lèo Đậm Đà Bò Viên Thịt Heo",
      tagline: "Sợi hủ tiếu dai dai, nước lèo ngọt thanh thơm hẹ & tỏi phi giòn",
      category: "Món Nước Bình Dân",
      estimatedPrice: "25.000đ - 35.000đ",
      reason: "Ấm lòng ấm bụng bữa tối muộn với giá dưới 35k.",
      searchKeyword: "Hủ tiếu gõ",
      tags: ["Tiết kiệm", "Dưới 35k", "Bình dân"],
      calories: "~410 kcal",
      pairWith: "Trà đá lạnh",
      image: "/images/hu_tieu_go.jpg",
    },
    {
      tier: "under35k",
      name: "Bánh Cuốn Nóng Nhân Thịt Mộc Nhĩ Hành Phi",
      tagline: "Tráng mỏng mướt mịn, nhân thịt băm mộc nhĩ giòn sần sật chấm mắm ngọt",
      category: "Món Ăn Sáng & Trưa",
      estimatedPrice: "25.000đ - 35.000đ",
      reason: "Nhẹ nhàng dễ ăn, giá hạt dẻ dưới 35k.",
      searchKeyword: "Bánh cuốn nóng",
      tags: ["Tiết kiệm", "Dưới 35k", "Thanh nhẹ"],
      calories: "~380 kcal",
      pairWith: "Nước chanh dây",
      image: "/images/banh_cuon.jpg",
    },

    // --- TIER 2: 35K - 60K (VĂN PHÒNG) ---
    {
      tier: "35k_60k",
      name: "Cơm Tấm Sườn Bì Chả Mỡ Hành Trứng Ốp La",
      tagline: "Kinh điển món ngon Sài Gòn, thơm lừng sườn nướng mật ong nức mũi",
      category: "Cơm Văn Phòng",
      estimatedPrice: "40.000đ - 55.000đ",
      reason: "Thuộc khoảng giá 35k - 60k chuẩn văn phòng, no chắc bụng.",
      searchKeyword: "Cơm tấm sườn bì chả",
      tags: ["Văn phòng", "35k-60k", "Kinh điển"],
      calories: "~680 kcal",
      pairWith: "Canh khổ qua dồn thịt & trà đá",
      image: "/images/com_tam_suon_bi_cha.jpg",
    },
    {
      tier: "35k_60k",
      name: "Bún Chả Hà Nội Than Hoa Nước Chấm Thanh",
      tagline: "Chả nướng thơm xém cạnh, nước mắm đu đủ cà rốt chua ngọt mát lành",
      category: "Bún / Món Chua Ngọt",
      estimatedPrice: "40.000đ - 55.000đ",
      reason: "Chuẩn phân khúc 35k - 60k, chua ngọt mát lành dễ ăn.",
      searchKeyword: "Bún chả Hà Nội",
      tags: ["Văn phòng", "35k-60k", "Chua ngọt"],
      calories: "~540 kcal",
      pairWith: "Nước sấu ngâm đường",
      image: "/images/bun_cha_ha_noi.jpg",
    },
    {
      tier: "35k_60k",
      name: "Cơm Gà Xé Phay Hội An Trộn Rau Răm",
      tagline: "Cơm nấu nước luộc gà vàng ươm dẻo thơm, thịt gà ta xé phay bóp chua ngọt",
      category: "Cơm Đặc Sản",
      estimatedPrice: "40.000đ - 55.000đ",
      reason: "Giá từ 40k - 55k vừa vặn ngân sách cơm trưa văn phòng.",
      searchKeyword: "Cơm gà Hội An",
      tags: ["Văn phòng", "35k-60k", "Đặc sản"],
      calories: "~550 kcal",
      pairWith: "Trà đào chanh sả đá",
      image: "/images/com_ga_hoi_an.jpg",
    },
    {
      tier: "35k_60k",
      name: "Phở Bò Tái Lăn Áp Chảo Nước Dùng Béo Ngậy",
      tagline: "Thịt bò gầu tái lăn áp chảo thơm lừng mùi khói, phủ ngập hành hoa",
      category: "Bún / Phở Gia Truyền",
      estimatedPrice: "45.000đ - 60.000đ",
      reason: "Phân khúc 35k - 60k cho tô phở bò nóng hổi thơm nức.",
      searchKeyword: "Phở bò tái lăn",
      tags: ["Văn phòng", "35k-60k", "Bổ dưỡng"],
      calories: "~570 kcal",
      pairWith: "Quẩy giòn rụm & trứng chần",
      image: "/images/pho_bo_tai_lan.jpg",
    },
    {
      tier: "35k_60k",
      name: "Bún Bò Huế Chả Cua Thịt Bắp Nạm",
      tagline: "Nước dùng sả ruốc cay nồng nghi ngút khói, xì xụp ấm lòng",
      category: "Bún Đậm Đà",
      estimatedPrice: "45.000đ - 60.000đ",
      reason: "Tô bún bò Huế đầy đặn chất lượng trong tầm giá 35k - 60k.",
      searchKeyword: "Bún bò Huế",
      tags: ["Văn phòng", "35k-60k", "Cay nồng"],
      calories: "~590 kcal",
      pairWith: "Trà gừng mật ong",
      image: "/images/bun_bo_hue.jpg",
    },
    {
      tier: "35k_60k",
      name: "Hủ Tiếu Nam Vang Khô Tôm Thịt Trứng Cút",
      tagline: "Sốt trộn đậm đà tỏi phi thơm nức, súp hầm xí quách ngọt thanh",
      category: "Hủ Tiếu Khô",
      estimatedPrice: "40.000đ - 55.000đ",
      reason: "Sốt trộn béo thơm vừa tầm giá 35k - 60k cho bữa trưa.",
      searchKeyword: "Hủ tiếu Nam Vang",
      tags: ["Văn phòng", "35k-60k", "Đậm đà"],
      calories: "~520 kcal",
      pairWith: "Chén súp xí quách sườn heo",
      image: "/images/hu_tieu_nam_vang.jpg",
    },
    {
      tier: "35k_60k",
      name: "Cơm Chiên Hải Sản Mực Tôm Hạt Nhảy",
      tagline: "Cơm chiên tơi xốp vàng ươm, tôm mực tươi giòn rụm thơm lừng",
      category: "Cơm Chiên",
      estimatedPrice: "40.000đ - 55.000đ",
      reason: "Giá 40k - 55k no chắc bụng cho dân văn phòng.",
      searchKeyword: "Cơm chiên hải sản",
      tags: ["Văn phòng", "35k-60k", "Hải sản"],
      calories: "~630 kcal",
      pairWith: "Dưa leo cà chua xắt lát",
      image: "/images/com_chien_hai_san.jpg",
    },
    {
      tier: "35k_60k",
      name: "Bún Thịt Nướng Chả Giò Sài Gòn Nước Mắm Chanh Tỏi",
      tagline: "Thịt nướng xém cạnh thơm phức, chả giòn rụm cuốn bún mát lạnh",
      category: "Bún Trộn",
      estimatedPrice: "40.000đ - 55.000đ",
      reason: "Vừa vặn phân khúc 35k - 60k không lo bị ngấy.",
      searchKeyword: "Bún thịt nướng chả giò",
      tags: ["Văn phòng", "35k-60k", "Bắt vị"],
      calories: "~530 kcal",
      pairWith: "Trà tắc xí muội",
      image: "/images/bun_thit_nuong.jpg",
    },
    {
      tier: "35k_60k",
      name: "Cơm Gà Xối Mỡ Da Giòn Xốt Tương Mật Ong",
      tagline: "Đùi gà xối mỡ da giòn rụm, thịt bên trong mọng nước thơm nức",
      category: "Cơm Gà",
      estimatedPrice: "45.000đ - 60.000đ",
      reason: "Bữa trưa năng lượng tầm giá 45k - 60k.",
      searchKeyword: "Cơm gà xối mỡ",
      tags: ["Văn phòng", "35k-60k", "Da giòn"],
      calories: "~670 kcal",
      pairWith: "Canh rong biển thịt băm",
      image: "/images/com_ga_xoi_mo.jpg",
    },
    {
      tier: "35k_60k",
      name: "Mì Quảng Tôm Thịt Trứng Cút Bánh Đa Giòn",
      tagline: "Nước dùng xăm xắp đậm đà, đậu phụng rang thơm bùi bánh đa giòn tan",
      category: "Mì Đặc Sản Miền Trung",
      estimatedPrice: "40.000đ - 55.000đ",
      reason: "Đổi vị đậm đà Miền Trung chỉ 40k - 55k.",
      searchKeyword: "Mì Quảng tôm thịt",
      tags: ["Văn phòng", "35k-60k", "Đặc sản"],
      calories: "~510 kcal",
      pairWith: "Trà xanh đá mát",
      image: "/images/mi_quang.jpg",
    },

    // --- TIER 3: 60K - 100K (ĐẦY ĐẶN / CHẤT LƯỢNG) ---
    {
      tier: "60k_100k",
      name: "Cơm Niêu Bò Xào Tiêu Đen & Canh Cải Thịt Băm",
      tagline: "Cơm cháy giòn rau rẩu đáy niêu, sốt tiêu đen xèo xèo cay tê",
      category: "Cơm Niêu Cao Cấp",
      estimatedPrice: "65.000đ - 90.000đ",
      reason: "Chuẩn ngân sách 60k - 100k cho bữa ăn đầy đặn chất lượng cao.",
      searchKeyword: "Cơm niêu bò sốt tiêu đen",
      tags: ["Chất lượng", "60k-100k", "Cơm cháy"],
      calories: "~660 kcal",
      pairWith: "Canh cải cúc thịt băm nóng",
      image: "/images/com_nieu_bo_tieu_den.jpg",
    },
    {
      tier: "60k_100k",
      name: "Bún Mắm Sài Gòn Hải Sản Tôm Mực Heo Quay Special",
      tagline: "Nước dùng mắm cá linh cá sặc đậm đà thơm nức, ngập tràn hải sản",
      category: "Bún Hải Sản Đậm Đà",
      estimatedPrice: "65.000đ - 85.000đ",
      reason: "Hải sản tươi tôm mực heo quay giòn trong tầm giá 60k - 100k.",
      searchKeyword: "Bún mắm Sài Gòn",
      tags: ["Chất lượng", "60k-100k", "Đặc sản"],
      calories: "~610 kcal",
      pairWith: "Rau đắng & nước sâm bông cúc",
      image: "/images/bun_mam.jpg",
    },
    {
      tier: "60k_100k",
      name: "Phở Đặc Biệt Tái Nạm Gầu Bắp Bò Trứng Chần",
      tagline: "Thịt bò tươi roi rói ngập tô, nước dùng ninh xương bò nguyên chất",
      category: "Phở Bò Cao Cấp",
      estimatedPrice: "65.000đ - 95.000đ",
      reason: "Tô phở đặc biệt ngập tràn thịt thuộc mức giá 60k - 100k.",
      searchKeyword: "Phở bò đặc biệt",
      tags: ["Chất lượng", "60k-100k", "Đặc biệt"],
      calories: "~640 kcal",
      pairWith: "Quẩy giòn & trứng chần",
      image: "/images/pho_bo_tai_lan.jpg",
    },
    {
      tier: "60k_100k",
      name: "Bún Đậu Mắm Tôm Đầy Đủ Heo Quay Chả Cốm Dồi Sụn",
      tagline: "Mẹt bún đậu đầy đặn ngập tràn mồi ngon chấm mắm tôm Thanh Hóa",
      category: "Bún Đậu Mẹt",
      estimatedPrice: "60.000đ - 85.000đ",
      reason: "Mẹt bún đậu hoành tráng đầy đặn đúng mức 60k - 100k.",
      searchKeyword: "Bún đậu mắm tôm",
      tags: ["Chất lượng", "60k-100k", "Mẹt đầy đủ"],
      calories: "~690 kcal",
      pairWith: "Nước tắc xí muội đá",
      image: "/images/bun_dau_mam_tom.jpg",
    },
    {
      tier: "60k_100k",
      name: "Cơm Bò Lúc Lắc Sốt Tiêu Đen & Salad Bơ",
      tagline: "Thịt bò mông mọng nước xào lửa lớn sốt tiêu bơ, cơm chiên tỏi thơm",
      category: "Cơm Bò Cao Cấp",
      estimatedPrice: "65.000đ - 95.000đ",
      reason: "Set cơm bò lúc lắc thơm ngon đậm vị thuộc ngân sách 60k - 100k.",
      searchKeyword: "Cơm bò lúc lắc",
      tags: ["Chất lượng", "60k-100k", "Bò mọng nước"],
      calories: "~620 kcal",
      pairWith: "Nước ép cam tươi",
      image: "/images/com_bo_luc_lac.jpg?v=3",
    },
    {
      tier: "60k_100k",
      name: "Bánh Canh Cua Nguyên Con Hải Sản Tôm Chả Cá",
      tagline: "Nước dùng sền sệt béo thơm gạch cua, tôm tươi chắc thịt",
      category: "Món Nước Bổ Dưỡng",
      estimatedPrice: "65.000đ - 95.000đ",
      reason: "Bổ dưỡng chất lượng cao trong tầm giá 60k - 100k.",
      searchKeyword: "Bánh canh cua nguyên con",
      tags: ["Chất lượng", "60k-100k", "Cua tươi"],
      calories: "~580 kcal",
      pairWith: "Trà hoa cúc lạnh",
      image: "/images/banh_canh_cua.jpg",
    },
    {
      tier: "60k_100k",
      name: "Mì Cay Hàn Quốc Hải Sản Bò Mỹ Cấp Độ 2",
      tagline: "Sợi mì Koreno dai ngon, kim chi chua cay nồng nặc tôm mực tươi",
      category: "Mì Cay Hàn Quốc",
      estimatedPrice: "60.000đ - 85.000đ",
      reason: "Thách thức vị giác cay nồng ngân sách 60k - 100k.",
      searchKeyword: "Mì cay hải sản",
      tags: ["Chất lượng", "60k-100k", "Cay nồng"],
      calories: "~600 kcal",
      pairWith: "Sữa tươi trân châu đường đen",
      image: "/images/mi_cay_han_quoc.jpg",
    },
    {
      tier: "60k_100k",
      name: "Chả Cá Lả Vọng Chảo Nóng Thịt Cá Lăng Thì Là",
      tagline: "Cá lăng ướp riềng mẻ chảo nóng xèo xèo, ăn kèm bún tươi mắm tôm",
      category: "Đặc Sản Hà Nội",
      estimatedPrice: "70.000đ - 95.000đ",
      reason: "Chất lượng cao đặc sản chuẩn vị tầm 70k - 95k.",
      searchKeyword: "Chả cá Lả Vọng",
      tags: ["Chất lượng", "60k-100k", "Đặc sản"],
      calories: "~560 kcal",
      pairWith: "Trà sâm đất",
      image: "/images/cha_ca_la_vong.jpg",
    },

    // --- TIER 4: > 100K (SANG CHẢNH / TỤ HỌP) ---
    {
      tier: "over100k",
      name: "Lẩu Riêu Cua Bắp Bò Sườn Sụn Mẹt Nhỏ",
      tagline: "Nước lẩu chua thanh vị dấm bỗng, riêu cua béo thơm bắp bò hoa giòn",
      category: "Lẩu Món Nóng / Tụ Họp",
      estimatedPrice: "120.000đ - 180.000đ",
      reason: "Nồi lẩu nóng hổi thuộc ngân sách trên 100k rất thích hợp ăn nhóm.",
      searchKeyword: "Lẩu riêu cua bắp bò",
      tags: ["Sang chảnh", "> 100k", "Lẩu nóng"],
      calories: "~680 kcal",
      pairWith: "Rau hoa chuối & bún tươi",
      image: "/images/lau_rieu_cua_bap_bo.jpg",
    },
    {
      tier: "over100k",
      name: "Lẩu Bò Nhà Gỗ Ba Toa Nồi Ninh Xương Thảo Mộc",
      tagline: "Nồi lẩu bò ngập tràn thịt bắp, nạm, gân ninh nhừ chuẩn vị Đà Lạt",
      category: "Lẩu Bò Cao Cấp",
      estimatedPrice: "150.000đ - 250.000đ",
      reason: "Nồi lẩu bò thảo mộc chất lượng sang chảnh giá trên 100k.",
      searchKeyword: "Lẩu bò nhà gỗ",
      tags: ["Sang chảnh", "> 100k", "Lẩu bò"],
      calories: "~720 kcal",
      pairWith: "Mì trứng & đậu hũ non",
      image: "/images/bo_nhung_dam.jpg",
    },
    {
      tier: "over100k",
      name: "Mồi Nhậu Dê Tươi Nướng Mọi & Lẩu Dê Thuốc Bắc",
      tagline: "Dê núi tươi rói nướng chấm chao cay tê, lẩu dê bổ dưỡng",
      category: "Quán Nhậu / Đồ Tươi",
      estimatedPrice: "130.000đ - 220.000đ",
      reason: "Set mồi nhậu dê tươi hảo hạng trên 100k cho bữa tiệc tụ họp.",
      searchKeyword: "Dê tươi nướng mọi",
      tags: ["Sang chảnh", "> 100k", "Dê núi"],
      calories: "~750 kcal",
      pairWith: "Bia ướp lạnh & chao cay",
      image: "/images/de_tai_chanh.jpg",
    },
    {
      tier: "over100k",
      name: "Lẩu Thái Hải Sản Tôm Hùm Mực Nước Tôm Yum",
      tagline: "Nước lẩu chua cay béo ngậy nước cốt dừa, ngập tràn hải sản cao cấp",
      category: "Lẩu Hải Sản",
      estimatedPrice: "150.000đ - 280.000đ",
      reason: "Nồi lẩu hải sản hoành tráng sang chảnh chuẩn phân khúc > 100k.",
      searchKeyword: "Lẩu thái hải sản",
      tags: ["Sang chảnh", "> 100k", "Hải sản tươi"],
      calories: "~710 kcal",
      pairWith: "Nấm tuyết & bún tươi",
      image: "/images/lau_thai_hai_san.jpg",
    },
    {
      tier: "over100k",
      name: "Mâm Cơm Niêu Đập Michelin Selected Cá Bống Kho Tộ",
      tagline: "Cơm niêu đập giòn rụm chấm kho quẹt, cá bống kho tộ nước màu dừa",
      category: "Nhà Hàng Sang Trọng",
      estimatedPrice: "150.000đ - 250.000đ",
      reason: "Trải nghiệm ẩm thực mâm cơm gia đình nhà hàng Michelin trên 100k.",
      searchKeyword: "Cơm niêu Sài Gòn",
      tags: ["Sang chảnh", "> 100k", "Michelin"],
      calories: "~780 kcal",
      pairWith: "Canh chua cá lóc & trà đá",
      image: "/images/mam_com_gia_dinh.jpg",
    },
    {
      tier: "over100k",
      name: "Lẩu Gà Lá É Ớt Hiểm Đà Lạt Nóng Hổi",
      tagline: "Thịt gà ta thả vườn dai ngọt, lá é thơm nức vị cay nồng ớt hiểm",
      category: "Lẩu Đặc Sản",
      estimatedPrice: "130.000đ - 200.000đ",
      reason: "Nồi lẩu gà lá é tụ họp ấm áp chuẩn giá trên 100k.",
      searchKeyword: "Lẩu gà lá é",
      tags: ["Sang chảnh", "> 100k", "Đặc sản Đà Lạt"],
      calories: "~690 kcal",
      pairWith: "Bún tươi & bún nấm",
      image: "/images/lau_ga_la_e.jpg",
    },
    {
      tier: "over100k",
      name: "Set Ốc Hương Bơ Tỏi & Mực Một Nắng Nướng Than",
      tagline: "Ốc hương sốt bơ tỏi thơm lừng chấm bánh mì, mực một nắng thơm phức",
      category: "Hải Sản Quán Nhậu",
      estimatedPrice: "140.000đ - 220.000đ",
      reason: "Set hải sản cao cấp bắt mồi sang chảnh trên 100k.",
      searchKeyword: "Ốc hương bơ tỏi",
      tags: ["Sang chảnh", "> 100k", "Hải sản"],
      calories: "~650 kcal",
      pairWith: "Muối ớt xanh & bia lạnh",
      image: "/images/oc_huong_bo_toi.jpg",
    },
  ];

  let matches = pool.filter((d) => d.tier === targetTier);

  // Filter out excludeNames if passed
  let available = matches.filter((d) => !excludeNames.includes(d.name));
  if (available.length < 3) available = matches;

  const shuffled = available.sort(() => Math.random() - 0.5);
  const selectedDishes = shuffled.slice(0, 3);

  const adviceList = [
    `Bếp Trưởng AI khuyên: Với ngân sách "${budget}" tại ${location}, các món ăn trên có giá tiền chuẩn xác và cực kỳ vừa túi tiền!`,
    `Gợi ý từ Bếp Trưởng: Món ngon chuẩn mức giá "${budget}" hợp gu "${mood}" sẽ giúp bạn có bữa ${mealTime} tuyệt vời. Đừng quên áp mã freeship nhé!`,
    `Chuẩn mức giá "${budget}" cho bữa ${mealTime}! Bạn có thể đặt giao nhanh qua ShopeeFood, GrabFood hoặc BeFood ngay bên dưới.`,
  ];

  const randomAdvice = adviceList[Math.floor(Math.random() * adviceList.length)];

  return {
    suggestions: selectedDishes,
    advice: randomAdvice,
  };
}

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "HomNayAnGi-Affiliate-Engine" });
});

// Unique IP Visitor Counter (salted SHA-256, zero raw IPs stored, atomic Firestore writeBatch)
const visitorSeenCache = new Set<string>();
const MAX_VISITOR_CACHE_SIZE = 50000;
type VisitorCountResult = {
  total: number | null;
  isNew: boolean;
  unavailable?: boolean;
  stale?: boolean;
};
const visitorInFlight = new Map<string, Promise<VisitorCountResult>>();
let visitorCachedTotal: number | null = null;
let visitorTotalFetchedAt = 0;
let cachedVisitorSalt: string | null = null;

function getVisitorSalt(): string {
  if (cachedVisitorSalt) return cachedVisitorSalt;
  if (process.env.VISITOR_HASH_SALT && process.env.VISITOR_HASH_SALT.trim().length > 0) {
    cachedVisitorSalt = process.env.VISITOR_HASH_SALT.trim();
    return cachedVisitorSalt;
  }
  try {
    const configPath = path.join(process.cwd(), "firebase-applet-config.json");
    if (fs.existsSync(configPath)) {
      const cfg = JSON.parse(fs.readFileSync(configPath, "utf-8"));
      if (cfg?.projectId) {
        cachedVisitorSalt = crypto
          .createHash("sha256")
          .update(`${cfg.projectId}:angigio-visitor-salt-v1`)
          .digest("hex");
        return cachedVisitorSalt;
      }
    }
  } catch {}
  cachedVisitorSalt = "angigio-visitor-salt-v1";
  return cachedVisitorSalt;
}

function expandIpv6ToHextets(ip: string): string[] | null {
  const clean = ip.split("%")[0].toLowerCase();
  if (!clean.includes(":")) return null;
  const parts = clean.split("::");
  if (parts.length > 2) return null;
  const left = parts[0] ? parts[0].split(":").filter(Boolean) : [];
  const right = parts.length === 2 && parts[1] ? parts[1].split(":").filter(Boolean) : [];
  const missing = 8 - (left.length + right.length);
  if (missing < 0) return null;
  const full = [...left, ...Array(missing).fill("0"), ...right];
  if (full.length !== 8) return null;
  return full.map((h) => h.padStart(4, "0"));
}

function isPrivateOrLocalVisitorIp(ip: string): boolean {
  if (!ip || ip === "unknown") return true;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip)) {
    const [a, b] = ip.split(".").map(Number);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  const hextets = expandIpv6ToHextets(ip);
  if (!hextets) return true;
  const first = parseInt(hextets[0], 16);
  if (hextets.every((h) => h === "0000") || (hextets.slice(0, 7).every((h) => h === "0000") && hextets[7] === "0001")) {
    return true;
  }
  if ((first & 0xfe00) === 0xfc00) return true;
  if ((first & 0xffc0) === 0xfe80) return true;
  return false;
}

function cleanSingleVisitorIp(raw: string): string {
  let clean = raw.trim().toLowerCase().replace(/^::ffff:/, "").split("%")[0];
  if (!clean) return "";
  if (clean === "::1" || clean === "0:0:0:0:0:0:0:1") return "127.0.0.1";
  if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(clean)) {
    clean = clean.split(":")[0];
  }
  return clean;
}

function normalizeClientIp(req: express.Request): string {
  const headers = req.headers || {};
  const candidates: string[] = [];
  const pushHeader = (val: unknown) => {
    if (typeof val === "string" && val.trim()) {
      for (const part of val.split(",")) {
        const cleaned = cleanSingleVisitorIp(part);
        if (cleaned) candidates.push(cleaned);
      }
    }
  };

  pushHeader(headers["cf-connecting-ip"]);
  pushHeader(headers["x-vercel-forwarded-for"]);
  pushHeader(headers["x-real-ip"]);
  pushHeader(headers["x-forwarded-for"]);
  pushHeader(String(req.ip || req.socket?.remoteAddress || ""));

  const publicIp = candidates.find((ip) => !isPrivateOrLocalVisitorIp(ip));
  if (!publicIp) return "unknown";

  const hextets = expandIpv6ToHextets(publicIp);
  if (hextets) {
    return `${hextets.slice(0, 4).join(":")}::/64`;
  }
  return publicIp;
}

function isLikelyBot(ua: string, req?: express.Request): boolean {
  const cleanUa = String(ua || "").trim();
  if (cleanUa.length < 15) return true;
  const headers = req?.headers || {};
  const purpose = String(headers["sec-purpose"] || headers["purpose"] || headers["x-moz"] || "").toLowerCase();
  if (purpose.includes("prefetch") || purpose.includes("preview")) return true;

  return /bot|crawl|spider|slurp|mediapartners|adsbot|storebot|inspectiontool|google-read-aloud|googleweblight|apis-google|duplexweb|feedfetcher|facebookexternalhit|facebot|pinterest|telegrambot|whatsapp|viber|zalo|discordbot|slackbot|linkedinbot|twitterbot|applebot|bingpreview|yandex|baidu|sogou|duckduck|petal|semrush|ahrefs|mj12|dotbot|bytespider|gptbot|oai-searchbot|chatgpt|claudebot|anthropic|perplexity|ccbot|lighthouse|chrome-lighthouse|pagespeed|gtmetrix|headless|puppeteer|playwright|selenium|phantomjs|webdriver|prerender|vercel|pingdom|uptimerobot|statuscake|datadog|newrelic|curl\/|wget\/|python|go-http-client|java\/|okhttp|axios|node-fetch|undici|postman|insomnia|http_request|libwww|scrapy/i.test(
    cleanUa
  );
}

function isLiveProductionVisitorHost(req: express.Request): boolean {
  const rawHost = String(req.headers["x-forwarded-host"] || req.headers.host || "")
    .split(",")[0]
    .trim()
    .toLowerCase()
    .split(":")[0];
  return rawHost === "angigio.com" || rawHost === "www.angigio.com";
}

function rememberVisitorHash(hash: string): void {
  if (visitorSeenCache.has(hash)) return;
  if (visitorSeenCache.size >= MAX_VISITOR_CACHE_SIZE) {
    const first = visitorSeenCache.values().next().value;
    if (first) visitorSeenCache.delete(first);
  }
  visitorSeenCache.add(hash);
}

function getSafeCachedVisitorTotal(): number | null {
  return visitorCachedTotal !== null && visitorCachedTotal > 0 ? visitorCachedTotal : null;
}

function buildUnavailableVisitorResult(isNew = false): VisitorCountResult {
  const safe = getSafeCachedVisitorTotal();
  if (safe !== null) {
    return { total: safe, isNew, stale: true, unavailable: true };
  }
  return { total: null, isNew, unavailable: true };
}

async function readVisitorTotalFromFirestore(forceFresh = false): Promise<{
  ok: boolean;
  total: number | null;
  unavailable?: boolean;
  stale?: boolean;
}> {
  const now = Date.now();
  if (!forceFresh && visitorCachedTotal !== null && visitorCachedTotal > 0 && now - visitorTotalFetchedAt < 60_000) {
    return { ok: true, total: visitorCachedTotal };
  }
  const db = await getServerFirestore();
  if (!db) {
    const safe = getSafeCachedVisitorTotal();
    return { ok: false, total: safe, unavailable: true, ...(safe !== null ? { stale: true } : {}) };
  }
  try {
    const { doc, getDoc } = await import("firebase/firestore");
    const snap = await getDoc(doc(db, "site_stats", "visitors"));
    const count =
      snap.exists() && typeof snap.data()?.count === "number"
        ? Math.max(0, Math.floor(snap.data().count))
        : 0;
    if (count > 0 || visitorCachedTotal === null || visitorCachedTotal <= 0) {
      visitorCachedTotal = count;
      visitorTotalFetchedAt = now;
    }
    return { ok: true, total: visitorCachedTotal ?? count };
  } catch {
    const safe = getSafeCachedVisitorTotal();
    return { ok: false, total: safe, unavailable: true, ...(safe !== null ? { stale: true } : {}) };
  }
}

async function registerUniqueVisitor(ipHash: string): Promise<VisitorCountResult> {
  if (visitorSeenCache.has(ipHash)) {
    const current = await readVisitorTotalFromFirestore(false);
    if (!current.ok || current.total === null) {
      return buildUnavailableVisitorResult(false);
    }
    return { total: current.total, isNew: false };
  }
  const existingFlight = visitorInFlight.get(ipHash);
  if (existingFlight) return existingFlight;

  const task = (async (): Promise<VisitorCountResult> => {
    const db = await getServerFirestore();
    if (!db) {
      return buildUnavailableVisitorResult(false);
    }
    try {
      const { doc, getDoc, writeBatch, increment, serverTimestamp } = await import("firebase/firestore");
      const statsRef = doc(db, "site_stats", "visitors");
      const ipRef = doc(db, "visitor_ips", ipHash);

      let statsSnap;
      try {
        statsSnap = await getDoc(statsRef);
      } catch {
        return buildUnavailableVisitorResult(false);
      }

      const currentCount =
        statsSnap.exists() && typeof statsSnap.data()?.count === "number"
          ? Math.max(0, Math.floor(statsSnap.data().count))
          : 0;

      if (currentCount > 0 || visitorCachedTotal === null || visitorCachedTotal <= 0) {
        visitorCachedTotal = currentCount;
        visitorTotalFetchedAt = Date.now();
      }

      const batch = writeBatch(db);
      batch.set(ipRef, {
        ipHash,
        firstSeenAt: serverTimestamp(),
      });

      if (statsSnap.exists()) {
        batch.update(statsRef, {
          count: increment(1),
          lastHash: ipHash,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(statsRef, {
          count: 1,
          lastHash: ipHash,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      const nextCount = currentCount + 1;
      visitorCachedTotal = nextCount;
      visitorTotalFetchedAt = Date.now();
      rememberVisitorHash(ipHash);
      return { total: nextCount, isNew: true };
    } catch (err: any) {
      const code = String(err?.code || "");
      // permission-denied or already-exists means this IP hash is already recorded in /visitor_ips
      if (code.includes("permission-denied") || code.includes("already-exists")) {
        rememberVisitorHash(ipHash);
        const refreshed = await readVisitorTotalFromFirestore(true);
        if (!refreshed.ok || refreshed.total === null) {
          return buildUnavailableVisitorResult(false);
        }
        return { total: refreshed.total, isNew: false };
      }
      return buildUnavailableVisitorResult(false);
    } finally {
      visitorInFlight.delete(ipHash);
    }
  })();

  visitorInFlight.set(ipHash, task);
  return task;
}

app.get("/api/visitor-count", async (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const current = await readVisitorTotalFromFirestore(false);
  if (!current.ok || current.total === null) {
    const safe = getSafeCachedVisitorTotal();
    return res.json(
      safe !== null
        ? { total: safe, stale: true, unavailable: true }
        : { total: null, unavailable: true }
    );
  }
  return res.json({ total: current.total });
});

app.post("/api/visitor-count", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!isLiveProductionVisitorHost(req)) {
    const current = await readVisitorTotalFromFirestore(false);
    if (!current.ok || current.total === null) {
      return res.json(buildUnavailableVisitorResult(false));
    }
    return res.json({ total: current.total, isNew: false });
  }
  const ua = String(req.headers["user-agent"] || "");
  if (isLikelyBot(ua, req)) {
    const current = await readVisitorTotalFromFirestore(false);
    if (!current.ok || current.total === null) {
      return res.json(buildUnavailableVisitorResult(false));
    }
    return res.json({ total: current.total, isNew: false });
  }
  const clientIp = normalizeClientIp(req);
  if (clientIp === "unknown") {
    const current = await readVisitorTotalFromFirestore(false);
    if (!current.ok || current.total === null) {
      return res.json(buildUnavailableVisitorResult(false));
    }
    return res.json({ total: current.total, isNew: false });
  }
  const ipHash = crypto
    .createHmac("sha256", getVisitorSalt())
    .update(clientIp)
    .digest("hex");
  const result = await registerUniqueVisitor(ipHash);
  return res.json(result);
});

// Direct Logo Upload API to support original image placement without alterations
app.post("/api/upload-logo", (req, res) => {
  try {
    const { imageBase64 } = req.body;
    if (!imageBase64) {
      return res.status(400).json({ error: "Chưa có dữ liệu hình ảnh." });
    }
    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, "");
    const buffer = Buffer.from(cleanBase64, "base64");

    const publicLogo = path.join(process.cwd(), "public", "logo.png");
    if (fs.existsSync(path.join(process.cwd(), "public"))) {
      fs.writeFileSync(publicLogo, buffer);
    }

    const distLogo = path.join(process.cwd(), "dist", "logo.png");
    if (fs.existsSync(path.join(process.cwd(), "dist"))) {
      fs.writeFileSync(distLogo, buffer);
    }

    const srcLogo = path.join(process.cwd(), "src", "assets", "images", "logo.png");
    if (fs.existsSync(path.join(process.cwd(), "src", "assets", "images"))) {
      fs.writeFileSync(srcLogo, buffer);
    }

    return res.json({ success: true, message: "Logo đã được cập nhật thành công!" });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Không thể lưu logo" });
  }
});

// Affiliate config API
app.get("/api/affiliate/config", (_req, res) => {
  res.json({
    success: true,
    config: affiliateConfig,
    stats: {
      totalClicks: clickHistory.length,
      estimatedTotalCommission: clickHistory.reduce((acc, curr) => acc + curr.estimatedCommission, 0),
      clicksByPlatform: {
        shopeefood: clickHistory.filter((c) => c.platform === "shopeefood").length,
        grabfood: clickHistory.filter((c) => c.platform === "grabfood").length,
        befood: clickHistory.filter((c) => c.platform === "befood").length,
      },
      recentClicks: clickHistory.slice(0, 15),
    },
  });
});

app.post("/api/affiliate/config", (req, res) => {
  const newConfig = req.body;
  if (newConfig && typeof newConfig === "object") {
    affiliateConfig = { ...affiliateConfig, ...newConfig };
    res.json({ success: true, config: affiliateConfig });
  } else {
    res.status(400).json({ error: "Invalid configuration object" });
  }
});

// Record affiliate link click
app.post("/api/affiliate/track-click", (req, res) => {
  const { dishId, dishName, platform, priceEstimate } = req.body;
  const price = Number(priceEstimate) || 50000;
  // Commission 5% - 7%
  const rate = affiliateConfig.averageCommissionRate / 100;
  const estimatedCommission = Math.round(price * rate);

  const event: ClickEvent = {
    id: `clk_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    dishId: dishId || "unknown",
    dishName: dishName || "Món ăn ngon",
    platform: platform === "grabfood" || platform === "befood" ? platform : "shopeefood",
    timestamp: new Date().toISOString(),
    estimatedCommission,
  };

  clickHistory.unshift(event);
  if (clickHistory.length > 200) {
    clickHistory = clickHistory.slice(0, 200);
  }

  // Generate real tracked affiliate URLs with UTM and deep link schemas
  const encodedQuery = encodeURIComponent(dishName || "food");
  let redirectUrl = "";

  if (event.platform === "shopeefood") {
    // ShopeeFood affiliate link pattern
    redirectUrl = `https://shopeefood.vn/search?q=${encodedQuery}&utm_source=affiliate&utm_medium=cpa&utm_campaign=${affiliateConfig.shopeeSubId}&aff_id=${affiliateConfig.shopeeAffiliateId}`;
  } else if (event.platform === "grabfood") {
    // GrabFood deep link / web search with partner tracking
    redirectUrl = `https://food.grab.com/vn/vi/restaurants?search=${encodedQuery}&utm_source=affiliate_partner&utm_medium=${affiliateConfig.grabfoodAffiliateId}`;
  } else {
    // BeFood partner URL
    redirectUrl = `https://be.com.vn/dich-vu/be-food/?search=${encodedQuery}&ref=${affiliateConfig.befoodPartnerId}`;
  }

  res.json({
    success: true,
    trackedEvent: event,
    redirectUrl,
  });
});

// AI Food Suggestion Endpoint with Gemini Multi-Model Resilience & Contextual Fallback
app.options("/api/ai/suggest", (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  return res.sendStatus(200);
});

app.post("/api/ai/suggest", async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Content-Type", "application/json");

  const body = req.body || {};
  const {
    mealTime = "Trưa",
    budget = "35k - 60k",
    mood = "Bình thường",
    weather = "Mát mẻ",
    cravings = "",
    location = "TP. Hồ Chí Minh",
    dietary = "Bình thường",
    partySize = 1,
    requestId = "",
    excludeNames = [],
  } = body;

  let suggestions: any[] | null = null;
  let advice = "";
  let source = "smart_curated_chef";

  try {
    const ai = getGeminiClient();

    if (ai) {
      const prompt = `Bạn là chuyên gia ẩm thực Việt Nam thông minh và am hiểu khẩu vị của ứng dụng "Hôm Nay Ăn Gì".
Nhiệm vụ: Gợi ý 3 món ăn chuẩn vị, hấp dẫn, dễ đặt trên các ứng dụng giao thức ăn (ShopeeFood, GrabFood, BeFood) tại Việt Nam dựa trên tiêu chí sau:
- Bữa ăn: ${mealTime}
- Ngân sách: ${budget}
- Tâm trạng: ${mood}
- Thời tiết: ${weather}
- Cơn thèm / Ghi chú đặc biệt: ${cravings || "Không có"}
- Địa điểm: ${location}
- Chế độ ăn: ${dietary}
- Số người: ${partySize}

YÊU CẦU ĐẶC BIỆT CHÚ Ý CHUẨN XÁC:
1. GIÁ CẢ (estimatedPrice) PHẢI KHỚP 100% VỚI NGÂN SÁCH ĐÃ CHỌN:
   - Ngân sách 'Dưới 35k (Tiết kiệm)': 'estimatedPrice' PHẢI từ 15.000đ - 35.000đ (KHÔNG ĐƯỢC VƯỢT QUÁ 35.000đ!).
   - Ngân sách '35k - 60k (Văn phòng)': 'estimatedPrice' PHẢI từ 35.000đ - 60.000đ.
   - Ngân sách '60k - 100k (Đầy đặn)': 'estimatedPrice' PHẢI từ 60.000đ - 100.000đ.
   - Ngân sách '> 100k (Sang chảnh)': 'estimatedPrice' PHẢI trên 100.000đ (120.000đ - 250.000đ).
2. TẠO GỢI Ý MỚI NGẪU NHIÊN TRÁNH LẶP LẠI (Mã requestId: ${requestId || Date.now()}):
   - ĐẶC BIỆT: Hãy gợi ý 3 món HOÀN TOÀN MỚI, khác biệt và KHÔNG TRÙNG LẶP với danh sách sau: ${Array.isArray(excludeNames) && excludeNames.length > 0 ? excludeNames.join(', ') : 'Chưa có'}.

Yêu cầu trả về đúng định dạng JSON:
{
  "suggestions": [
    {
      "name": "Tên món ăn hấp dẫn chuẩn quán Việt",
      "tagline": "Một câu miêu tả ngắn gọn, kích thích thèm ăn",
      "category": "Cơm | Bún/Phở | Món Cuốn | Đồ Nóng/Lẩu | Đồ Ăn Vặt | Healthy",
      "estimatedPrice": "Khoảng giá chuẩn ngân sách (VD: 20.000đ - 30.000đ)",
      "reason": "Lý do món này hoàn hảo cho tâm trạng và thời tiết hiện tại",
      "searchKeyword": "Từ khóa chính xác nhất để tìm kiếm quán ngon trên ShopeeFood/GrabFood (VD: Bún chả Hà Nội)",
      "tags": ["Từ khóa 1", "Từ khóa 2", "Từ khóa 3"],
      "calories": "Ước tính calo (VD: ~550 kcal)",
      "pairWith": "Món phụ hoặc nước uống khuyên gọi kèm"
    }
  ],
  "advice": "Lời khuyên vui vẻ hoặc mẹo săn mã giảm giá cho bữa ăn này"
}`;

      // Resilience: Try primary gemini-2.5-flash, fallback to gemini-2.0-flash if 503/load spike occurs
      const modelsToTry = ["gemini-2.5-flash", "gemini-2.0-flash"];

      for (const modelName of modelsToTry) {
        try {
          const generatePromise = ai.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
              responseMimeType: "application/json",
              systemInstruction:
                "Bạn là trợ lý tư vấn món ăn Việt Nam dí dỏm, tinh tế, am hiểu khẩu vị giới trẻ và dân văn phòng.",
            },
          });

          const timeoutPromise = new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error("AI generation timeout")), 7000)
          );

          const response = await Promise.race([generatePromise, timeoutPromise]);
          if (response && response.text) {
            const parsed = JSON.parse(response.text);
            if (Array.isArray(parsed.suggestions) && parsed.suggestions.length > 0) {
              suggestions = parsed.suggestions.map((item: any) => ({
                ...item,
                image: item.image || getDishImageByName(item.name, item.category),
              }));
              advice = parsed.advice || "Chúc bạn có một bữa ăn ngon miệng và nhiều niềm vui!";
              source = modelName;
              break;
            }
          }
        } catch {
          // Model temporarily unavailable (503 spike, rate limit, or timeout), try next model
        }
      }
    }
  } catch {
    // Top-level catch for resilience
  }

  // If AI generation is unavailable, smoothly serve tailored contextual Vietnamese dishes
  if (!suggestions || suggestions.length === 0) {
    const contextualFallback = getContextualDishes({
      mealTime,
      budget,
      mood,
      weather,
      cravings,
      location,
      partySize,
      dietary,
      excludeNames,
    });
    suggestions = contextualFallback.suggestions;
    advice = advice || contextualFallback.advice;
    source = "smart_curated_chef";
  }

  return res.json({
    success: true,
    source,
    suggestions,
    advice,
  });
});

// Persistent storage for custom blog posts (WordPress Admin)
const CUSTOM_POSTS_FILE = path.join(process.cwd(), "public", "custom_blog_posts.json");
const DIST_POSTS_FILE = path.join(process.cwd(), "dist", "custom_blog_posts.json");
const DELETED_POSTS_FILE = path.join(process.cwd(), "public", "deleted_posts.json");
const DIST_DELETED_POSTS_FILE = path.join(process.cwd(), "dist", "deleted_posts.json");
const DYNAMIC_ALIASES_FILE = path.join(process.cwd(), "public", "dynamic_slug_aliases.json");
const DIST_DYNAMIC_ALIASES_FILE = path.join(process.cwd(), "dist", "dynamic_slug_aliases.json");

function loadDynamicAliases(): Record<string, string> {
  try {
    if (fs.existsSync(DYNAMIC_ALIASES_FILE)) {
      return JSON.parse(fs.readFileSync(DYNAMIC_ALIASES_FILE, "utf-8"));
    }
    if (fs.existsSync(DIST_DYNAMIC_ALIASES_FILE)) {
      return JSON.parse(fs.readFileSync(DIST_DYNAMIC_ALIASES_FILE, "utf-8"));
    }
  } catch {}
  return {};
}

function saveDynamicAlias(oldSlug: string, newSlug: string) {
  if (!oldSlug || !newSlug || oldSlug === newSlug) return;
  try {
    const aliases = loadDynamicAliases();
    aliases[oldSlug.toLowerCase().trim()] = newSlug.toLowerCase().trim();
    const dir = path.dirname(DYNAMIC_ALIASES_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(DYNAMIC_ALIASES_FILE, JSON.stringify(aliases, null, 2), "utf-8");
    const distDir = path.dirname(DIST_DYNAMIC_ALIASES_FILE);
    if (fs.existsSync(distDir)) {
      fs.writeFileSync(DIST_DYNAMIC_ALIASES_FILE, JSON.stringify(aliases, null, 2), "utf-8");
    }
  } catch (err) {
    console.error("Error saving dynamic alias:", err);
  }
}

function loadDeletedPostSlugs(): string[] {
  try {
    if (fs.existsSync(DELETED_POSTS_FILE)) {
      const raw = fs.readFileSync(DELETED_POSTS_FILE, "utf-8");
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map((s) => String(s).toLowerCase().trim());
    }
    if (fs.existsSync(DIST_DELETED_POSTS_FILE)) {
      const raw = fs.readFileSync(DIST_DELETED_POSTS_FILE, "utf-8");
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map((s) => String(s).toLowerCase().trim());
    }
  } catch (err) {
    console.error("Error loading deleted posts:", err);
  }
  return [];
}

function recordDeletedPostSlug(slugOrId: string) {
  try {
    const list = loadDeletedPostSlugs();
    const clean = String(slugOrId).toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
    if (!list.includes(clean)) {
      list.push(clean);
      const dir = path.dirname(DELETED_POSTS_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(DELETED_POSTS_FILE, JSON.stringify(list, null, 2), "utf-8");
      const distTargetDir = path.dirname(DIST_DELETED_POSTS_FILE);
      if (fs.existsSync(distTargetDir)) {
        fs.writeFileSync(DIST_DELETED_POSTS_FILE, JSON.stringify(list, null, 2), "utf-8");
      }
    }
  } catch (err) {
    console.error("Error recording deleted post:", err);
  }
}

function removeDeletedPostSlug(slugOrId: string) {
  try {
    const list = loadDeletedPostSlugs();
    const clean = String(slugOrId).toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
    const filtered = list.filter((s) => s !== clean);
    fs.writeFileSync(DELETED_POSTS_FILE, JSON.stringify(filtered, null, 2), "utf-8");
    const distTargetDir = path.dirname(DIST_DELETED_POSTS_FILE);
    if (fs.existsSync(distTargetDir)) {
      fs.writeFileSync(DIST_DELETED_POSTS_FILE, JSON.stringify(filtered, null, 2), "utf-8");
    }
  } catch (err) {
    console.error("Error removing deleted post record:", err);
  }
}

// In-memory caching and quota circuit breaker for Firestore
let cachedFirestoreDeleted: string[] | null = null;
let lastFirestoreDeletedSyncTime = 0;
let cachedFirestorePosts: any[] | null = null;
let lastFirestorePostsSyncTime = 0;
let firestoreQuotaExceededUntil = 0;
let cachedExpressBlogSync: { ts: number; ttlMs: number; payload: any } | null = null;
const FIRESTORE_CACHE_TTL = 6 * 60 * 60 * 1000; // 6 hours server cache; invalidated in-memory on admin mutations
const FIRESTORE_QUOTA_COOLDOWN = 15 * 60 * 1000; // 15 minutes cooldown when quota is exceeded

function invalidateFirestoreServerCache() {
  cachedFirestorePosts = null;
  lastFirestorePostsSyncTime = 0;
  cachedFirestoreDeleted = null;
  lastFirestoreDeletedSyncTime = 0;
  cachedExpressBlogSync = null;
}

async function syncServerBlogManifestToFirestore(db: any): Promise<boolean> {
  if (!db) return false;
  try {
    const { doc, setDoc } = await import("firebase/firestore");
    const deletedList = loadDeletedPostSlugs();
    const deletedSet = new Set<string>();
    const cleanDeleted: string[] = [];
    for (const raw of deletedList) {
      const clean = String(raw || "").toLowerCase().trim().replace(/^\//, "").replace(/\/$/, "");
      if (clean && !deletedSet.has(clean)) {
        deletedSet.add(clean);
        cleanDeleted.push(clean);
      }
      if (cleanDeleted.length >= 900) break;
    }

    const customPosts = loadCustomBlogPosts();
    const compactPosts: Record<string, any>[] = [];
    const seenSlugs = new Set<string>();
    for (const p of customPosts) {
      if (!p || (!p.slug && !p.id)) continue;
      const cleanSlug = String(p.slug || p.id || "").toLowerCase().trim().replace(/^\//, "").replace(/\/$/, "");
      const cleanId = String(p.id || p.slug || cleanSlug).toLowerCase().trim().replace(/^\//, "").replace(/\/$/, "");
      if (!cleanSlug || deletedSet.has(cleanSlug) || deletedSet.has(cleanId) || seenSlugs.has(cleanSlug)) continue;
      seenSlugs.add(cleanSlug);

      const rawCover = String(p.coverImage || "");
      const safeCover =
        rawCover && rawCover.length <= 2048
          ? rawCover
          : "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&auto=format&fit=crop&q=80";

      compactPosts.push({
        id: cleanId.slice(0, 150),
        slug: cleanSlug.slice(0, 150),
        title: String(p.title || "").slice(0, 300),
        excerpt: String(p.excerpt || "").slice(0, 500),
        coverImage: safeCover,
        category: String(p.category || "Gợi Ý Thực Đơn").slice(0, 100),
        tags: Array.isArray(p.tags)
          ? p.tags.slice(0, 15).map((t: any) => String(t).slice(0, 60))
          : typeof p.tags === "string"
            ? p.tags.split(",").map((t: string) => t.trim().slice(0, 60)).filter(Boolean).slice(0, 15)
            : [],
        authorName: String(p.author?.name || "Bếp Trưởng Hôm Nay Ăn Gì").slice(0, 100),
        authorRole: String(p.author?.role || "Bếp Trưởng & Chuyên Gia Ẩm Thực").slice(0, 100),
        authorAvatar: String(
          p.author?.avatar && p.author.avatar.length <= 2048
            ? p.author.avatar
            : "https://images.unsplash.com/photo-1577219491135-ce391730fb2c?w=160&auto=format&fit=crop&q=80"
        ),
        publishDate: String(p.publishDate || "").slice(0, 50),
        readTime: String(p.readTime || "5 phút đọc").slice(0, 50),
        featured: Boolean(p.featured),
        relatedDishIds: Array.isArray(p.relatedDishIds) ? p.relatedDishIds.slice(0, 20) : [],
        oldSlug: p.oldSlug ? String(p.oldSlug).slice(0, 150) : "",
        updatedAt: String(p.updatedAt || new Date().toISOString()).slice(0, 100),
        revision: Math.max(Number(p.revision || 0), p.adminSaved ? 1 : 0),
        adminSaved: Boolean(p.adminSaved),
        seoTitle: p.seoTitle ? String(p.seoTitle).trim().slice(0, 200) : "",
        seoDescription: p.seoDescription ? String(p.seoDescription).trim().slice(0, 350) : "",
        focusKeyword: p.focusKeyword ? String(p.focusKeyword).trim().slice(0, 120) : "",
        noIndex: Boolean(p.noIndex),
      });
      if (compactPosts.length >= 450) break;
    }

    await setDoc(doc(db, "meta", "blog_sync"), {
      version: Math.floor(Date.now()),
      updatedAt: new Date().toISOString(),
      deletedSlugs: cleanDeleted,
      posts: compactPosts,
    });
    return true;
  } catch (err: any) {
    console.warn("syncServerBlogManifestToFirestore warning:", err?.message || err);
    return false;
  }
}

async function syncFirestoreDeletedPosts(): Promise<string[]> {
  const now = Date.now();
  if (cachedFirestoreDeleted && now - lastFirestoreDeletedSyncTime < FIRESTORE_CACHE_TTL) {
    return cachedFirestoreDeleted;
  }
  if (now < firestoreQuotaExceededUntil) {
    return loadDeletedPostSlugs();
  }
  try {
    const db = await getServerFirestore();
    if (!db) return loadDeletedPostSlugs();
    const { doc, getDoc, collection, getDocs } = await import("firebase/firestore");
    const set = new Set<string>(loadDeletedPostSlugs());

    const manifestSnap = await Promise.race([
      getDoc(doc(db, "meta", "blog_sync")),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Firestore timeout")), 5000)),
    ]);

    if (manifestSnap.exists()) {
      const mData = manifestSnap.data() || {};
      const mDeleted = Array.isArray(mData.deletedSlugs) ? mData.deletedSlugs : [];
      for (const raw of mDeleted) {
        const s = String(raw || "").toLowerCase().trim().replace(/^\//, "").replace(/\/$/, "");
        if (s) set.add(s);
      }
    } else {
      const snap = await Promise.race([
        getDocs(collection(db, "deleted_posts")),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Firestore timeout")), 6000)),
      ]);
      snap.forEach((d) => {
        const data = d.data();
        const s = (data.slugOrId || d.id || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
        if (s) set.add(s);
        const docClean = d.id.toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
        if (docClean) set.add(docClean);
      });
    }

    const merged = Array.from(set);
    const dir = path.dirname(DELETED_POSTS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(DELETED_POSTS_FILE, JSON.stringify(merged, null, 2), "utf-8");
    const distTargetDir = path.dirname(DIST_DELETED_POSTS_FILE);
    if (fs.existsSync(distTargetDir)) {
      fs.writeFileSync(DIST_DELETED_POSTS_FILE, JSON.stringify(merged, null, 2), "utf-8");
    }
    cachedFirestoreDeleted = merged;
    lastFirestoreDeletedSyncTime = now;
    return merged;
  } catch (err: any) {
    const isQuota = err?.message?.includes("Quota") || err?.code === "resource-exhausted";
    if (isQuota) {
      firestoreQuotaExceededUntil = Date.now() + FIRESTORE_QUOTA_COOLDOWN;
      console.info("[Firestore] Read quota limit reached. Using local file cache seamlessly.");
    } else {
      console.warn("syncFirestoreDeletedPosts warning:", err?.message || err);
    }
    return loadDeletedPostSlugs();
  }
}

const KNOWN_POST_LINKS: Record<string, { title: string; slug: string }> = {
  "thit-heo-lam-mon-gi-ngon": { title: "Thịt Heo Làm Món Gì Ngon", slug: "thit-heo-lam-mon-gi-ngon" },
  "thit-ga-nau-mon-gi-ngon": { title: "Thịt Gà Nấu Món Gì Ngon", slug: "thit-ga-nau-mon-gi-ngon" },
  "ca-lam-mon-gi-ngon-goi-y-cac-mon-ca-de-lam": { title: "Cá Làm Món Gì Ngon", slug: "ca-lam-mon-gi-ngon-goi-y-cac-mon-ca-de-lam" },
  "thit-bo-lam-mon-gi-ngon-goi-y-mon-bo-de-lam-dam-da-cho-bua-com-gia-dinh": { title: "Thịt Bò Làm Món Gì Ngon", slug: "thit-bo-lam-mon-gi-ngon-goi-y-mon-bo-de-lam-dam-da-cho-bua-com-gia-dinh" },
  "trung-lam-mon-gi-ngon-goi-y-cac-mon-trung-de-lam-hao-com-cho-ca-nha": { title: "Trứng Làm Món Gì Ngon", slug: "trung-lam-mon-gi-ngon-goi-y-cac-mon-trung-de-lam-hao-com-cho-ca-nha" },
};

function enrichPostContentLinks(content: string, allPosts: any[] = []): string {
  if (!content) return "";
  const lines = content.split("\n");
  return lines.map((line) => {
    let l = line;
    if (/>\s*Xem thêm[:\s]/i.test(l) && !l.includes("](")) {
      for (const [slug, info] of Object.entries(KNOWN_POST_LINKS)) {
        if (l.toLowerCase().includes(slug) || l.toLowerCase().includes(info.title.toLowerCase())) {
          return `> Xem thêm: [${info.title}](https://angigio.com/${info.slug})`;
        }
      }
      for (const p of allPosts) {
        if (p.slug && (l.toLowerCase().includes(p.slug.toLowerCase()) || l.toLowerCase().includes(p.title.toLowerCase().trim()))) {
          return `> Xem thêm: [${p.title}](https://angigio.com/${p.slug})`;
        }
      }
    }
    const parts = l.split(/(\[[^\]]+\]\([^)]+\))/g);
    l = parts
      .map((part) => {
        if (part.startsWith("[") && part.includes("](")) return part;
        return part.replace(/\b(?:https?:\/\/angigio\.com\/|angigio\.com\/)([a-z0-9-]+)\b/gi, (full, slugPart) => {
          const info = KNOWN_POST_LINKS[slugPart.toLowerCase()];
          const title = info ? info.title : slugPart;
          return `[${title}](https://angigio.com/${slugPart})`;
        });
      })
      .join("");
    return l;
  }).join("\n");
}

function normalizePostInternalLinks(post: any): any {
  if (!post || typeof post !== "object") return post;
  const rewriteText = (txt: string) =>
    txt
      .replace(/https:\/\/angigio\.com(\/blog)?\/mon-ngon-tu-thit-ba-chi(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/thit-ba-chi-lam-mon-gi-ngon")
      .replace(/https:\/\/angigio\.com(\/blog)?\/mon-ngon-tu-thit-bam(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/thit-bam-lam-mon-gi-ngon")
      .replace(/https:\/\/angigio\.com\/cach-nau-com-bo-xao-can-toi(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-com-bo-xao-can-toi")
      .replace(/https:\/\/angigio\.com(\/blog)?\/cach-nau-kem-bo-da-lat(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-kem-bo-da-lat")
      .replace(/https:\/\/angigio\.com(\/blog)?\/cach-nau-khoai-lang-lac-pho-mai(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-khoai-lang-lac-pho-mai")
      .replace(/https:\/\/angigio\.com(\/blog)?\/cach-nau-bap-xao-bo-tep-mo-hanh(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-bap-xao-bo-tep-mo-hanh")
      .replace(/https:\/\/angigio\.com(\/blog)?\/cach-nau-trung-cut-lon-xao-me(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-trung-cut-lon-xao-me")
      .replace(/https:\/\/angigio\.com(\/blog)?\/cach-nau-banh-flan-caramen-cafe(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-banh-flan-caramen-cafe")
      .replace(/https:\/\/angigio\.com(\/blog)?\/cach-nau-bingsu-dau-tay-tuyet(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-bingsu-dau-tay-tuyet")
      .replace(/https:\/\/angigio\.com(\/blog)?\/cach-nau-xoai-non-lac-muoi-tom(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-xoai-non-lac-muoi-tom")
      .replace(/https:\/\/angigio\.com(\/blog)?\/cach-(lam|nau)-banh-chuoi-nuong(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-banh-chuoi-nuong-nuoc-cot-dua")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-(lam|nau)-che-thap-cam(-ba-mien|-thom-ngon)?|che-thap-cam(-ba-mien)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-nau-che-thap-cam-thom-ngon")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-tra-sua-tran-chau-duong-den|cach-(lam|nau)-tra-sua-duong-den|tra-sua-(tran-chau-)?duong-den)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-tra-sua-tran-chau-duong-den")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-ca-phe-muoi|cach-(lam|nau)-ca-phe-muoi-hue|ca-phe-muoi(-hue)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-ca-phe-muoi")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-ca-phe-sua-da-thom-ngon|cach-(lam|nau)-ca-phe-sua-da(-sai-gon)?|ca-phe-sua-da(-sai-gon)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-ca-phe-sua-da-thom-ngon")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-tra-dao-cam-sa|cach-(lam|nau)-tra-dao|tra-dao(-cam-sa)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-tra-dao-cam-sa")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-tra-sen-vang-macchiato|cach-(lam|nau)-tra-sen-vang(-kem-cheese)?|tra-sen-vang(-kem-cheese|-macchiato)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-tra-sen-vang-macchiato")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-tra-mang-cau-xiem|cach-(lam|nau)-tra-mang-cau|tra-mang-cau(-xiem)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-tra-mang-cau-xiem")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-(lam|nau)-sinh-to-bo(-dak-lak|-sap)?|sinh-to-bo(-dak-lak)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-sinh-to-bo-thom-deo")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-nuoc-mia-sau-rieng|cach-(lam|nau)-nuoc-mia|nuoc-mia-sau-rieng)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-nuoc-mia-sau-rieng")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-nuoc-dua-xiem-tac|cach-(lam|nau)-nuoc-dua(-tac)?|nuoc-dua(-xiem)?-tac)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-nuoc-dua-xiem-tac")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-(lam|nau)-tra-(sua-)?o-long(-sua-nuong|-nuong)?|tra-o-long(-sua-nuong)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-tra-o-long-sieu-ngon")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-rau-ma-dau-xanh-sua-dua|cach-(lam|nau)-rau-ma(-dau-xanh)?|rau-ma-dau-xanh(-sua-dua)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-rau-ma-dau-xanh-sua-dua")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-nuoc-ep-dua-hau-bac-ha|cach-(lam|nau)-nuoc-ep-dua-hau|nuoc-ep-dua-hau(-bac-ha)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-nuoc-ep-dua-hau-bac-ha")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-tra-dau-tam-tuyet|cach-(lam|nau)-tra-dau-tam|tra-dau-tam(-tuyet)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-tra-dau-tam-tuyet")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-tra-chanh-gia-tay|cach-(lam|nau)-tra-chanh(-gia-tay-quang-dong|-gia-tay-thom-mat-giai-nhiet(-don-gian-tai-nha)?)?|tra-chanh(-gia-tay)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-tra-chanh-gia-tay")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-cacao-dam-tran-chau|cach-(lam|nau)-cacao-dam(-tran-chau-thom-mat(-giai-nhiet(-don-gian-tai-nha)?)?)?|cacao-dam(-tran-chau)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-cacao-dam-tran-chau")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-matcha-latte-kem-sua|cach-(lam|nau)-matcha-latte(-kem-sua-thom-mat(-tai-nha|-giai-nhiet(-don-gian-tai-nha)?)?)?|matcha-latte(-kem-sua)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-matcha-latte-kem-sua")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-tra-vai-lai|cach-(lam|nau)-tra-vai(-lai-thom-mat-giai-nhiet(-don-gian-tai-nha)?)?|tra-vai(-lai)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-tra-vai-lai")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-tra-xoai-macchiato(-kem-cheese)?|cach-(lam|nau)-tra-xoai(-macchiato(-kem-cheese(-thanh-mat-giai-nhiet|-thom-mat-giai-nhiet-don-gian-tai-nha)?)?)?|tra-xoai(-macchiato(-kem-cheese)?)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-tra-xoai-macchiato-kem-cheese")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-tra-oi-hong-xi-muoi|cach-(lam|nau)-tra-oi-hong(-xi-muoi(-(thom-ngon-giai-nhiet|thom-mat-giai-nhiet(-don-gian-tai-nha)?))?)?|tra-oi-hong(-xi-muoi)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-tra-oi-hong-xi-muoi")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-nuoc-ep-cam-ca-rot|cach-(lam|nau)-(nuoc-ep-)?cam-ca-rot(-thom-mat-giai-nhiet(-don-gian-tai-nha)?)?|(nuoc-ep-)?cam-ca-rot)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-nuoc-ep-cam-ca-rot")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-oc-huong-xao-bo-toi|cach-(lam|nau)-oc-huong(-xao)?-bo-toi(-(thom-ngon|gion-ngon-xanh-muot-chuan-bep-truong))?|oc-huong(-xao)?-bo-toi)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-oc-huong-xao-bo-toi")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-chan-ga-sa-tac-rut-xuong|cach-(lam|nau)-chan-ga-sa-tac(-rut-xuong(-(chuan-vi))?|-dam-da-cay-nong-ben-moi-chuan-quan)?|chan-ga-sa-tac(-rut-xuong)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-chan-ga-sa-tac-rut-xuong")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-sun-ga-rang-muoi-ot|cach-(lam|nau)-sun-ga-rang-muoi(-ot(-(dam-da-cay-nong-ben-moi(-chuan-quan)?))?)?|sun-ga-rang-muoi(-ot)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-sun-ga-rang-muoi-ot")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-lam-bo-to-nuong-ngoi(-bo-toi|-thom-ngon-ben-moi|-da-gion-thit-mem-thom-lung-khoi-than)?|cach-nau-bo-to-nuong-ngoi-bo-toi|bo-to-nuong-ngoi(-bo-toi)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-nau-bo-to-nuong-ngoi")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-nem-chua-ran(-ha-noi)?|cach-lam-nem-chua-ran(-pho-co(-vang-ruom(-gion-rum(-bat-bai-tai-nha)?)?)?|-ha-noi-chuan-vi-pho-co)?|nem-chua-ran(-ha-noi)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-nem-chua-ran-ha-noi")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-long-bo-xao-dua(-chua)?|cach-lam-long-bo-xao-dua(-chua-gion-ngon(-xanh-muot-chuan-bep-truong)?)?|long-bo-xao-dua(-chua)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-long-bo-xao-dua-chua")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-tai-heo-sot-thai(-chua-cay)?|cach-lam-tai-heo-sot-thai(-dam-da-(cay-nong-)?ben-moi-chuan-quan)?|tai-heo-sot-thai(-chua-cay)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-tai-heo-sot-thai-chua-cay")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-bap-bo-ngam-mam(-tieu-so)?|cach-lam-bap-bo-ngam-mam(-dam-da-(cay-nong-)?ben-moi(-chuan-quan)?)?|bap-bo-ngam-mam(-tieu-so)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-bap-bo-ngam-mam-tieu-so")
      .replace(/https:\/\/angigio\.com(\/blog)?\/(cach-nau-long-nuong(-sa-te)?|cach-lam-long-nuong(-sa-te-(cay-gion-ben-moi|gion-cay-than-hoa-chuan-vi|cay-gion-rum-than-hoa-thom-lung-moi-nhau))?|long-nuong(-sa-te)?)(?=[/?#)"'\s<]|$)/gi, "https://angigio.com/cach-lam-long-nuong-sa-te")
      .replace(/\((\/blog)?\/mon-ngon-tu-thit-ba-chi\)/gi, "(/thit-ba-chi-lam-mon-gi-ngon)")
      .replace(/\((\/blog)?\/mon-ngon-tu-thit-bam\)/gi, "(/thit-bam-lam-mon-gi-ngon)")
      .replace(/\((\/blog)?\/cach-nau-com-bo-xao-can-toi\)/gi, "(/cach-lam-com-bo-xao-can-toi)")
      .replace(/\((\/blog)?\/cach-nau-kem-bo-da-lat\)/gi, "(/cach-lam-kem-bo-da-lat)")
      .replace(/\((\/blog)?\/cach-nau-khoai-lang-lac-pho-mai\)/gi, "(/cach-lam-khoai-lang-lac-pho-mai)")
      .replace(/\((\/blog)?\/cach-nau-bap-xao-bo-tep-mo-hanh\)/gi, "(/cach-lam-bap-xao-bo-tep-mo-hanh)")
      .replace(/\((\/blog)?\/cach-nau-trung-cut-lon-xao-me\)/gi, "(/cach-lam-trung-cut-lon-xao-me)")
      .replace(/\((\/blog)?\/cach-nau-banh-flan-caramen-cafe\)/gi, "(/cach-lam-banh-flan-caramen-cafe)")
      .replace(/\((\/blog)?\/cach-nau-bingsu-dau-tay-tuyet\)/gi, "(/cach-lam-bingsu-dau-tay-tuyet)")
      .replace(/\((\/blog)?\/cach-nau-xoai-non-lac-muoi-tom\)/gi, "(/cach-lam-xoai-non-lac-muoi-tom)")
      .replace(/\((\/blog)?\/cach-(lam|nau)-banh-chuoi-nuong\)/gi, "(/cach-lam-banh-chuoi-nuong-nuoc-cot-dua)")
      .replace(/\((\/blog)?\/(cach-(lam|nau)-che-thap-cam(-ba-mien|-thom-ngon)?|che-thap-cam(-ba-mien)?)\)/gi, "(/cach-nau-che-thap-cam-thom-ngon)")
      .replace(/\((\/blog)?\/(cach-nau-tra-sua-tran-chau-duong-den|cach-(lam|nau)-tra-sua-duong-den|tra-sua-(tran-chau-)?duong-den)\)/gi, "(/cach-lam-tra-sua-tran-chau-duong-den)")
      .replace(/\((\/blog)?\/(cach-nau-ca-phe-muoi|cach-(lam|nau)-ca-phe-muoi-hue|ca-phe-muoi(-hue)?)\)/gi, "(/cach-lam-ca-phe-muoi)")
      .replace(/\((\/blog)?\/(cach-nau-ca-phe-sua-da-thom-ngon|cach-(lam|nau)-ca-phe-sua-da(-sai-gon)?|ca-phe-sua-da(-sai-gon)?)\)/gi, "(/cach-lam-ca-phe-sua-da-thom-ngon)")
      .replace(/\((\/blog)?\/(cach-nau-tra-dao-cam-sa|cach-(lam|nau)-tra-dao|tra-dao(-cam-sa)?)\)/gi, "(/cach-lam-tra-dao-cam-sa)")
      .replace(/\((\/blog)?\/(cach-nau-tra-sen-vang-macchiato|cach-(lam|nau)-tra-sen-vang(-kem-cheese)?|tra-sen-vang(-kem-cheese|-macchiato)?)\)/gi, "(/cach-lam-tra-sen-vang-macchiato)")
      .replace(/\((\/blog)?\/(cach-nau-tra-mang-cau-xiem|cach-(lam|nau)-tra-mang-cau|tra-mang-cau(-xiem)?)\)/gi, "(/cach-lam-tra-mang-cau-xiem)")
      .replace(/\((\/blog)?\/(cach-(lam|nau)-sinh-to-bo(-dak-lak|-sap)?|sinh-to-bo(-dak-lak)?)\)/gi, "(/cach-lam-sinh-to-bo-thom-deo)")
      .replace(/\((\/blog)?\/(cach-nau-nuoc-mia-sau-rieng|cach-(lam|nau)-nuoc-mia|nuoc-mia-sau-rieng)\)/gi, "(/cach-lam-nuoc-mia-sau-rieng)")
      .replace(/\((\/blog)?\/(cach-nau-nuoc-dua-xiem-tac|cach-(lam|nau)-nuoc-dua(-tac)?|nuoc-dua(-xiem)?-tac)\)/gi, "(/cach-lam-nuoc-dua-xiem-tac)")
      .replace(/\((\/blog)?\/(cach-(lam|nau)-tra-(sua-)?o-long(-sua-nuong|-nuong)?|tra-o-long(-sua-nuong)?)\)/gi, "(/cach-lam-tra-o-long-sieu-ngon)")
      .replace(/\((\/blog)?\/(cach-nau-rau-ma-dau-xanh-sua-dua|cach-(lam|nau)-rau-ma(-dau-xanh)?|rau-ma-dau-xanh(-sua-dua)?)\)/gi, "(/cach-lam-rau-ma-dau-xanh-sua-dua)")
      .replace(/\((\/blog)?\/(cach-nau-nuoc-ep-dua-hau-bac-ha|cach-(lam|nau)-nuoc-ep-dua-hau|nuoc-ep-dua-hau(-bac-ha)?)\)/gi, "(/cach-lam-nuoc-ep-dua-hau-bac-ha)")
      .replace(/\((\/blog)?\/(cach-nau-tra-dau-tam-tuyet|cach-(lam|nau)-tra-dau-tam|tra-dau-tam(-tuyet)?)\)/gi, "(/cach-lam-tra-dau-tam-tuyet)")
      .replace(/\((\/blog)?\/(cach-nau-tra-chanh-gia-tay|cach-(lam|nau)-tra-chanh(-gia-tay-quang-dong|-gia-tay-thom-mat-giai-nhiet(-don-gian-tai-nha)?)?|tra-chanh(-gia-tay)?)\)/gi, "(/cach-lam-tra-chanh-gia-tay)")
      .replace(/\((\/blog)?\/(cach-nau-cacao-dam-tran-chau|cach-(lam|nau)-cacao-dam(-tran-chau-thom-mat(-giai-nhiet(-don-gian-tai-nha)?)?)?|cacao-dam(-tran-chau)?)\)/gi, "(/cach-lam-cacao-dam-tran-chau)")
      .replace(/\((\/blog)?\/(cach-nau-matcha-latte-kem-sua|cach-(lam|nau)-matcha-latte(-kem-sua-thom-mat(-tai-nha|-giai-nhiet(-don-gian-tai-nha)?)?)?|matcha-latte(-kem-sua)?)\)/gi, "(/cach-lam-matcha-latte-kem-sua)")
      .replace(/\((\/blog)?\/(cach-nau-tra-vai-lai|cach-(lam|nau)-tra-vai(-lai-thom-mat-giai-nhiet(-don-gian-tai-nha)?)?|tra-vai(-lai)?)\)/gi, "(/cach-lam-tra-vai-lai)")
      .replace(/\((\/blog)?\/(cach-nau-tra-xoai-macchiato(-kem-cheese)?|cach-(lam|nau)-tra-xoai(-macchiato(-kem-cheese(-thanh-mat-giai-nhiet|-thom-mat-giai-nhiet-don-gian-tai-nha)?)?)?|tra-xoai(-macchiato(-kem-cheese)?)?)\)/gi, "(/cach-lam-tra-xoai-macchiato-kem-cheese)")
      .replace(/\((\/blog)?\/(cach-nau-tra-oi-hong-xi-muoi|cach-(lam|nau)-tra-oi-hong(-xi-muoi(-(thom-ngon-giai-nhiet|thom-mat-giai-nhiet(-don-gian-tai-nha)?))?)?|tra-oi-hong(-xi-muoi)?)\)/gi, "(/cach-lam-tra-oi-hong-xi-muoi)")
      .replace(/\((\/blog)?\/(cach-nau-nuoc-ep-cam-ca-rot|cach-(lam|nau)-(nuoc-ep-)?cam-ca-rot(-thom-mat-giai-nhiet(-don-gian-tai-nha)?)?|(nuoc-ep-)?cam-ca-rot)\)/gi, "(/cach-lam-nuoc-ep-cam-ca-rot)")
      .replace(/\((\/blog)?\/(cach-nau-oc-huong-xao-bo-toi|cach-(lam|nau)-oc-huong(-xao)?-bo-toi(-(thom-ngon|gion-ngon-xanh-muot-chuan-bep-truong))?|oc-huong(-xao)?-bo-toi)\)/gi, "(/cach-lam-oc-huong-xao-bo-toi)")
      .replace(/\((\/blog)?\/(cach-nau-chan-ga-sa-tac-rut-xuong|cach-(lam|nau)-chan-ga-sa-tac(-rut-xuong(-(chuan-vi))?|-dam-da-cay-nong-ben-moi-chuan-quan)?|chan-ga-sa-tac(-rut-xuong)?)\)/gi, "(/cach-lam-chan-ga-sa-tac-rut-xuong)")
      .replace(/\((\/blog)?\/(cach-nau-sun-ga-rang-muoi-ot|cach-(lam|nau)-sun-ga-rang-muoi(-ot(-(dam-da-cay-nong-ben-moi(-chuan-quan)?))?)?|sun-ga-rang-muoi(-ot)?)\)/gi, "(/cach-lam-sun-ga-rang-muoi-ot)")
      .replace(/\((\/blog)?\/(cach-lam-bo-to-nuong-ngoi(-bo-toi|-thom-ngon-ben-moi|-da-gion-thit-mem-thom-lung-khoi-than)?|cach-nau-bo-to-nuong-ngoi-bo-toi|bo-to-nuong-ngoi(-bo-toi)?)\)/gi, "(/cach-nau-bo-to-nuong-ngoi)")
      .replace(/\((\/blog)?\/(cach-nau-nem-chua-ran(-ha-noi)?|cach-lam-nem-chua-ran(-pho-co(-vang-ruom(-gion-rum(-bat-bai-tai-nha)?)?)?|-ha-noi-chuan-vi-pho-co)?|nem-chua-ran(-ha-noi)?)\)/gi, "(/cach-lam-nem-chua-ran-ha-noi)")
      .replace(/\((\/blog)?\/(cach-nau-long-bo-xao-dua(-chua)?|cach-lam-long-bo-xao-dua(-chua-gion-ngon(-xanh-muot-chuan-bep-truong)?)?|long-bo-xao-dua(-chua)?)\)/gi, "(/cach-lam-long-bo-xao-dua-chua)")
      .replace(/\((\/blog)?\/(cach-nau-tai-heo-sot-thai(-chua-cay)?|cach-lam-tai-heo-sot-thai(-dam-da-(cay-nong-)?ben-moi-chuan-quan)?|tai-heo-sot-thai(-chua-cay)?)\)/gi, "(/cach-lam-tai-heo-sot-thai-chua-cay)")
      .replace(/\((\/blog)?\/(cach-nau-bap-bo-ngam-mam(-tieu-so)?|cach-lam-bap-bo-ngam-mam(-dam-da-(cay-nong-)?ben-moi(-chuan-quan)?)?|bap-bo-ngam-mam(-tieu-so)?)\)/gi, "(/cach-lam-bap-bo-ngam-mam-tieu-so)")
      .replace(/\((\/blog)?\/(cach-nau-long-nuong(-sa-te)?|cach-lam-long-nuong(-sa-te-(cay-gion-ben-moi|gion-cay-than-hoa-chuan-vi|cay-gion-rum-than-hoa-thom-lung-moi-nhau))?|long-nuong(-sa-te)?)\)/gi, "(/cach-lam-long-nuong-sa-te)")
      .replace(/href="(\/blog)?\/mon-ngon-tu-thit-ba-chi"/gi, 'href="/thit-ba-chi-lam-mon-gi-ngon"')
      .replace(/href="(\/blog)?\/mon-ngon-tu-thit-bam"/gi, 'href="/thit-bam-lam-mon-gi-ngon"')
      .replace(/href="(\/blog)?\/cach-nau-com-bo-xao-can-toi"/gi, 'href="/cach-lam-com-bo-xao-can-toi"')
      .replace(/href="(\/blog)?\/cach-nau-kem-bo-da-lat"/gi, 'href="/cach-lam-kem-bo-da-lat"')
      .replace(/href="(\/blog)?\/cach-nau-khoai-lang-lac-pho-mai"/gi, 'href="/cach-lam-khoai-lang-lac-pho-mai"')
      .replace(/href="(\/blog)?\/cach-nau-bap-xao-bo-tep-mo-hanh"/gi, 'href="/cach-lam-bap-xao-bo-tep-mo-hanh"')
      .replace(/href="(\/blog)?\/cach-nau-trung-cut-lon-xao-me"/gi, 'href="/cach-lam-trung-cut-lon-xao-me"')
      .replace(/href="(\/blog)?\/cach-nau-banh-flan-caramen-cafe"/gi, 'href="/cach-lam-banh-flan-caramen-cafe"')
      .replace(/href="(\/blog)?\/cach-nau-bingsu-dau-tay-tuyet"/gi, 'href="/cach-lam-bingsu-dau-tay-tuyet"')
      .replace(/href="(\/blog)?\/cach-nau-xoai-non-lac-muoi-tom"/gi, 'href="/cach-lam-xoai-non-lac-muoi-tom"')
      .replace(/href="(\/blog)?\/cach-(lam|nau)-banh-chuoi-nuong"/gi, 'href="/cach-lam-banh-chuoi-nuong-nuoc-cot-dua"')
      .replace(/href="(\/blog)?\/(cach-(lam|nau)-che-thap-cam(-ba-mien|-thom-ngon)?|che-thap-cam(-ba-mien)?)"/gi, 'href="/cach-nau-che-thap-cam-thom-ngon"')
      .replace(/href="(\/blog)?\/(cach-nau-tra-sua-tran-chau-duong-den|cach-(lam|nau)-tra-sua-duong-den|tra-sua-(tran-chau-)?duong-den)"/gi, 'href="/cach-lam-tra-sua-tran-chau-duong-den"')
      .replace(/href="(\/blog)?\/(cach-nau-ca-phe-muoi|cach-(lam|nau)-ca-phe-muoi-hue|ca-phe-muoi(-hue)?)"/gi, 'href="/cach-lam-ca-phe-muoi"')
      .replace(/href="(\/blog)?\/(cach-nau-ca-phe-sua-da-thom-ngon|cach-(lam|nau)-ca-phe-sua-da(-sai-gon)?|ca-phe-sua-da(-sai-gon)?)"/gi, 'href="/cach-lam-ca-phe-sua-da-thom-ngon"')
      .replace(/href="(\/blog)?\/(cach-nau-tra-dao-cam-sa|cach-(lam|nau)-tra-dao|tra-dao(-cam-sa)?)"/gi, 'href="/cach-lam-tra-dao-cam-sa"')
      .replace(/href="(\/blog)?\/(cach-nau-tra-sen-vang-macchiato|cach-(lam|nau)-tra-sen-vang(-kem-cheese)?|tra-sen-vang(-kem-cheese|-macchiato)?)"/gi, 'href="/cach-lam-tra-sen-vang-macchiato"')
      .replace(/href="(\/blog)?\/(cach-nau-tra-mang-cau-xiem|cach-(lam|nau)-tra-mang-cau|tra-mang-cau(-xiem)?)"/gi, 'href="/cach-lam-tra-mang-cau-xiem"')
      .replace(/href="(\/blog)?\/(cach-(lam|nau)-sinh-to-bo(-dak-lak|-sap)?|sinh-to-bo(-dak-lak)?)"/gi, 'href="/cach-lam-sinh-to-bo-thom-deo"')
      .replace(/href="(\/blog)?\/(cach-nau-nuoc-mia-sau-rieng|cach-(lam|nau)-nuoc-mia|nuoc-mia-sau-rieng)"/gi, 'href="/cach-lam-nuoc-mia-sau-rieng"')
      .replace(/href="(\/blog)?\/(cach-nau-nuoc-dua-xiem-tac|cach-(lam|nau)-nuoc-dua(-tac)?|nuoc-dua(-xiem)?-tac)"/gi, 'href="/cach-lam-nuoc-dua-xiem-tac"')
      .replace(/href="(\/blog)?\/(cach-(lam|nau)-tra-(sua-)?o-long(-sua-nuong|-nuong)?|tra-o-long(-sua-nuong)?)"/gi, 'href="/cach-lam-tra-o-long-sieu-ngon"')
      .replace(/href="(\/blog)?\/(cach-nau-rau-ma-dau-xanh-sua-dua|cach-(lam|nau)-rau-ma(-dau-xanh)?|rau-ma-dau-xanh(-sua-dua)?)"/gi, 'href="/cach-lam-rau-ma-dau-xanh-sua-dua"')
      .replace(/href="(\/blog)?\/(cach-nau-nuoc-ep-dua-hau-bac-ha|cach-(lam|nau)-nuoc-ep-dua-hau|nuoc-ep-dua-hau(-bac-ha)?)"/gi, 'href="/cach-lam-nuoc-ep-dua-hau-bac-ha"')
      .replace(/href="(\/blog)?\/(cach-nau-tra-dau-tam-tuyet|cach-(lam|nau)-tra-dau-tam|tra-dau-tam(-tuyet)?)"/gi, 'href="/cach-lam-tra-dau-tam-tuyet"')
      .replace(/href="(\/blog)?\/(cach-nau-tra-chanh-gia-tay|cach-(lam|nau)-tra-chanh(-gia-tay-quang-dong|-gia-tay-thom-mat-giai-nhiet(-don-gian-tai-nha)?)?|tra-chanh(-gia-tay)?)"/gi, 'href="/cach-lam-tra-chanh-gia-tay"')
      .replace(/href="(\/blog)?\/(cach-nau-cacao-dam-tran-chau|cach-(lam|nau)-cacao-dam(-tran-chau-thom-mat(-giai-nhiet(-don-gian-tai-nha)?)?)?|cacao-dam(-tran-chau)?)"/gi, 'href="/cach-lam-cacao-dam-tran-chau"')
      .replace(/href="(\/blog)?\/(cach-nau-matcha-latte-kem-sua|cach-(lam|nau)-matcha-latte(-kem-sua-thom-mat(-tai-nha|-giai-nhiet(-don-gian-tai-nha)?)?)?|matcha-latte(-kem-sua)?)"/gi, 'href="/cach-lam-matcha-latte-kem-sua"')
      .replace(/href="(\/blog)?\/(cach-nau-tra-vai-lai|cach-(lam|nau)-tra-vai(-lai-thom-mat-giai-nhiet(-don-gian-tai-nha)?)?|tra-vai(-lai)?)"/gi, 'href="/cach-lam-tra-vai-lai"')
      .replace(/href="(\/blog)?\/(cach-nau-tra-xoai-macchiato(-kem-cheese)?|cach-(lam|nau)-tra-xoai(-macchiato(-kem-cheese(-thanh-mat-giai-nhiet|-thom-mat-giai-nhiet-don-gian-tai-nha)?)?)?|tra-xoai(-macchiato(-kem-cheese)?)?)"/gi, 'href="/cach-lam-tra-xoai-macchiato-kem-cheese"')
      .replace(/href="(\/blog)?\/(cach-nau-tra-oi-hong-xi-muoi|cach-(lam|nau)-tra-oi-hong(-xi-muoi(-(thom-ngon-giai-nhiet|thom-mat-giai-nhiet(-don-gian-tai-nha)?))?)?|tra-oi-hong(-xi-muoi)?)"/gi, 'href="/cach-lam-tra-oi-hong-xi-muoi"')
      .replace(/href="(\/blog)?\/(cach-nau-nuoc-ep-cam-ca-rot|cach-(lam|nau)-(nuoc-ep-)?cam-ca-rot(-thom-mat-giai-nhiet(-don-gian-tai-nha)?)?|(nuoc-ep-)?cam-ca-rot)"/gi, 'href="/cach-lam-nuoc-ep-cam-ca-rot"')
      .replace(/href="(\/blog)?\/(cach-nau-oc-huong-xao-bo-toi|cach-(lam|nau)-oc-huong(-xao)?-bo-toi(-(thom-ngon|gion-ngon-xanh-muot-chuan-bep-truong))?|oc-huong(-xao)?-bo-toi)"/gi, 'href="/cach-lam-oc-huong-xao-bo-toi"')
      .replace(/href="(\/blog)?\/(cach-nau-chan-ga-sa-tac-rut-xuong|cach-(lam|nau)-chan-ga-sa-tac(-rut-xuong(-(chuan-vi))?|-dam-da-cay-nong-ben-moi-chuan-quan)?|chan-ga-sa-tac(-rut-xuong)?)"/gi, 'href="/cach-lam-chan-ga-sa-tac-rut-xuong"')
      .replace(/href="(\/blog)?\/(cach-nau-sun-ga-rang-muoi-ot|cach-(lam|nau)-sun-ga-rang-muoi(-ot(-(dam-da-cay-nong-ben-moi(-chuan-quan)?))?)?|sun-ga-rang-muoi(-ot)?)"/gi, 'href="/cach-lam-sun-ga-rang-muoi-ot"')
      .replace(/href="(\/blog)?\/(cach-lam-bo-to-nuong-ngoi(-bo-toi|-thom-ngon-ben-moi|-da-gion-thit-mem-thom-lung-khoi-than)?|cach-nau-bo-to-nuong-ngoi-bo-toi|bo-to-nuong-ngoi(-bo-toi)?)"/gi, 'href="/cach-nau-bo-to-nuong-ngoi"')
      .replace(/href="(\/blog)?\/(cach-nau-nem-chua-ran(-ha-noi)?|cach-lam-nem-chua-ran(-pho-co(-vang-ruom(-gion-rum(-bat-bai-tai-nha)?)?)?|-ha-noi-chuan-vi-pho-co)?|nem-chua-ran(-ha-noi)?)"/gi, 'href="/cach-lam-nem-chua-ran-ha-noi"')
      .replace(/href="(\/blog)?\/(cach-nau-long-bo-xao-dua(-chua)?|cach-lam-long-bo-xao-dua(-chua-gion-ngon(-xanh-muot-chuan-bep-truong)?)?|long-bo-xao-dua(-chua)?)"/gi, 'href="/cach-lam-long-bo-xao-dua-chua"')
      .replace(/href="(\/blog)?\/(cach-nau-tai-heo-sot-thai(-chua-cay)?|cach-lam-tai-heo-sot-thai(-dam-da-(cay-nong-)?ben-moi-chuan-quan)?|tai-heo-sot-thai(-chua-cay)?)"/gi, 'href="/cach-lam-tai-heo-sot-thai-chua-cay"')
      .replace(/href="(\/blog)?\/(cach-nau-bap-bo-ngam-mam(-tieu-so)?|cach-lam-bap-bo-ngam-mam(-dam-da-(cay-nong-)?ben-moi(-chuan-quan)?)?|bap-bo-ngam-mam(-tieu-so)?)"/gi, 'href="/cach-lam-bap-bo-ngam-mam-tieu-so"')
      .replace(/href="(\/blog)?\/(cach-nau-long-nuong(-sa-te)?|cach-lam-long-nuong(-sa-te-(cay-gion-ben-moi|gion-cay-than-hoa-chuan-vi|cay-gion-rum-than-hoa-thom-lung-moi-nhau))?|long-nuong(-sa-te)?)"/gi, 'href="/cach-lam-long-nuong-sa-te"');

  const next = { ...post };
  const cleanHtmlHeadings = (html: string) =>
    html
      .replace(
        /<h([1-6])\b[^>]*>(?:\s|&nbsp;|&#160;|<p\b[^>]*>(?:\s|&nbsp;|&#160;|<br\s*\/?>)*<\/p>|<div\b[^>]*>(?:\s|&nbsp;|&#160;|<br\s*\/?>)*<\/div>|<span\b[^>]*>(?:\s|&nbsp;|&#160;|<br\s*\/?>)*<\/span>|<br\s*\/?>)*<\/h\1>/gi,
        ''
      )
      .replace(/<h1(\b[^>]*)>/gi, '<h2$1>')
      .replace(/<\/h1>/gi, '</h2>');
  if (typeof next.content === "string") next.content = rewriteText(next.content);
  if (typeof next.htmlContent === "string") {
    next.htmlContent = cleanHtmlHeadings(
      rewriteText(next.htmlContent).replace(
        /<blockquote(?:\s+style="[^"]*")?(?:\s+class="[^"]*")?[^>]*>/gi,
        '<blockquote class="border-l-4 border-orange-500 bg-orange-50/80 px-4 py-3 my-4 italic text-stone-700 rounded-r-xl shadow-2xs">'
      )
    );
  }
  next.category = resolveEffectiveBlogCategory({
    slug: next.slug,
    id: next.id,
    title: next.title,
    category: next.category,
    categoryExplicit: next.categoryExplicit,
  });
  return next;
}

function loadCustomBlogPosts(): any[] {
  try {
    let list: any[] = [];
    if (fs.existsSync(CUSTOM_POSTS_FILE)) {
      const raw = fs.readFileSync(CUSTOM_POSTS_FILE, "utf-8");
      list = JSON.parse(raw);
    } else if (fs.existsSync(DIST_POSTS_FILE)) {
      const raw = fs.readFileSync(DIST_POSTS_FILE, "utf-8");
      list = JSON.parse(raw);
    }
    if (Array.isArray(list)) {
      list = list.map((p) => normalizePostInternalLinks(p));
    }
    const EXCLUDED_SERVER_BLOG_SLUGS = new Set(['cach-lam-com-suon-nuong-mat-ong', 'com-tam-suon-bi-cha']);
    const deletedSlugs = new Set(loadDeletedPostSlugs());
    if (Array.isArray(list)) {
      return list.filter((p) => {
        const s = (p.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
        const id = (p.id || '').toLowerCase().trim();
        return !deletedSlugs.has(s) && !deletedSlugs.has(id) && !EXCLUDED_SERVER_BLOG_SLUGS.has(s) && !EXCLUDED_SERVER_BLOG_SLUGS.has(id);
      });
    }
    return list;
  } catch (err) {
    console.error("Error loading custom blog posts:", err);
  }
  return [];
}

function saveCustomBlogPosts(posts: any[]) {
  try {
    const dir = path.dirname(CUSTOM_POSTS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(CUSTOM_POSTS_FILE, JSON.stringify(posts, null, 2), "utf-8");

    // Also persist to dist/custom_blog_posts.json so production static serving is immediately up-to-date
    const distTarget = path.join(process.cwd(), "dist", "custom_blog_posts.json");
    if (fs.existsSync(path.dirname(distTarget))) {
      fs.writeFileSync(distTarget, JSON.stringify(posts, null, 2), "utf-8");
    }
    cachedFirestorePosts = posts;
    lastFirestorePostsSyncTime = Date.now();
  } catch (err) {
    console.error("Error saving custom blog posts:", err);
  }
}

function mapServerFirestorePostDoc(id: string, data: any): any {
  return {
    id: data.id || id,
    slug: data.slug || id,
    title: data.title || "",
    excerpt: data.excerpt || "",
    content: data.content || "",
    htmlContent: data.htmlContent
      ? String(data.htmlContent)
          .replace(
            /<h([1-6])\b[^>]*>(?:\s|&nbsp;|&#160;|<p\b[^>]*>(?:\s|&nbsp;|&#160;|<br\s*\/?>)*<\/p>|<div\b[^>]*>(?:\s|&nbsp;|&#160;|<br\s*\/?>)*<\/div>|<span\b[^>]*>(?:\s|&nbsp;|&#160;|<br\s*\/?>)*<\/span>|<br\s*\/?>)*<\/h\1>/gi,
            ''
          )
          .replace(/<h1(\b[^>]*)>/gi, '<h2$1>')
          .replace(/<\/h1>/gi, '</h2>')
          .replace(/<blockquote(?:\s+style="[^"]*")?(?:\s+class="[^"]*")?[^>]*>/gi, '<blockquote class="border-l-4 border-orange-500 bg-orange-50/80 px-4 py-3 my-4 italic text-stone-700 rounded-r-xl shadow-2xs">')
      : undefined,
    coverImage: data.coverImage || "/images/an-gi-cho-do-ngan.jpg",
    category: resolveEffectiveBlogCategory({
      slug: data.slug || id,
      id: data.id || id,
      title: data.title,
      category: data.category,
      categoryExplicit: data.categoryExplicit,
    }),
    categoryExplicit: Boolean(data.categoryExplicit),
    tags: typeof data.tags === "string" ? data.tags.split(",").map((t: string) => t.trim()).filter(Boolean) : (data.tags || []),
    author: resolveDisplayBlogAuthor(
      {
        name: data.authorName,
        role: data.authorRole,
        avatar: data.authorAvatar,
      },
      data.category
    ),
    publishDate: data.publishDate || "",
    readTime: data.readTime || "5 phút đọc",
    featured: Boolean(data.featured),
    updatedAt: data.updatedAt || new Date().toISOString(),
    revision: Number(data.revision || 1),
    adminSaved: true,
    seoTitle: data.seoTitle ? String(data.seoTitle) : undefined,
    seoDescription: data.seoDescription ? String(data.seoDescription) : undefined,
    focusKeyword: data.focusKeyword ? String(data.focusKeyword) : undefined,
    noIndex: Boolean(data.noIndex),
  };
}

async function syncFirestorePostsToServer(): Promise<any[]> {
  const now = Date.now();
  if (cachedFirestorePosts && now - lastFirestorePostsSyncTime < FIRESTORE_CACHE_TTL) {
    return cachedFirestorePosts;
  }
  if (now < firestoreQuotaExceededUntil) {
    return loadCustomBlogPosts();
  }
  try {
    const db = await getServerFirestore();
    if (!db) return loadCustomBlogPosts();
    const { doc, getDoc, collection, getDocs } = await import("firebase/firestore");
    const EXCLUDED_SERVER_BLOG_SLUGS = new Set(['cach-lam-com-suon-nuong-mat-ong', 'com-tam-suon-bi-cha']);

    const localPosts = loadCustomBlogPosts();
    const localMap = new Map<string, any>();
    for (const lp of localPosts) {
      const k = String(lp?.slug || lp?.id || "").toLowerCase().trim().replace(/^\//, "").replace(/\/$/, "");
      if (k) localMap.set(k, lp);
    }

    const cloudPosts: any[] = [];
    const manifestSnap = await Promise.race([
      getDoc(doc(db, "meta", "blog_sync")),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Firestore timeout")), 5000)),
    ]);

    if (manifestSnap.exists()) {
      const mData = manifestSnap.data() || {};
      const mDeleted = Array.isArray(mData.deletedSlugs) ? mData.deletedSlugs : [];
      if (mDeleted.length > 0) {
        for (const ds of mDeleted) {
          const cleanDel = String(ds || "").toLowerCase().trim().replace(/^\//, "").replace(/\/$/, "");
          if (cleanDel) recordDeletedPostSlug(cleanDel);
        }
      }
      const mPosts: any[] = Array.isArray(mData.posts) ? mData.posts : [];
      for (const mp of mPosts) {
        const pSlug = String(mp?.slug || mp?.id || "").toLowerCase().trim().replace(/^\//, "").replace(/\/$/, "");
        const pId = String(mp?.id || mp?.slug || "").toLowerCase().trim();
        if (!pSlug || EXCLUDED_SERVER_BLOG_SLUGS.has(pSlug) || EXCLUDED_SERVER_BLOG_SLUGS.has(pId)) continue;

        const existingLocal = localMap.get(pSlug) || localMap.get(pId);
        const mRev = Number(mp.revision || (mp.adminSaved ? 1 : 0));
        const lRev = existingLocal ? Number(existingLocal.revision || (existingLocal.adminSaved ? 1 : 0)) : -1;
        const mTime = mp.updatedAt ? new Date(mp.updatedAt).getTime() : 0;
        const lTime = existingLocal?.updatedAt ? new Date(existingLocal.updatedAt).getTime() : 0;
        const needsFetch =
          !existingLocal ||
          (!existingLocal.content && !existingLocal.htmlContent) ||
          mRev > lRev ||
          (mRev === lRev && mTime > lTime);

        if (needsFetch) {
          try {
            const docId = pSlug.replace(/[^a-zA-Z0-9_\-]/g, "-").slice(0, 120);
            const postSnap = await Promise.race([
              getDoc(doc(db, "posts", docId)),
              new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Firestore timeout")), 4000)),
            ]);
            if (postSnap.exists()) {
              cloudPosts.push(mapServerFirestorePostDoc(postSnap.id, postSnap.data()));
              continue;
            }
          } catch {}
        }
        if (existingLocal) {
          cloudPosts.push(existingLocal);
        }
      }
    } else if (localPosts.length === 0) {
      const snap = await Promise.race([
        getDocs(collection(db, "posts")),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Firestore timeout")), 6000)),
      ]);
      snap.forEach((d) => {
        const data = d.data();
        const pSlug = (data.slug || d.id || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
        const pId = (data.id || d.id || '').toLowerCase().trim();
        if (EXCLUDED_SERVER_BLOG_SLUGS.has(pSlug) || EXCLUDED_SERVER_BLOG_SLUGS.has(pId)) {
          return;
        }
        cloudPosts.push(mapServerFirestorePostDoc(d.id, data));
      });
    }

    const deletedSlugs = new Set(loadDeletedPostSlugs());
    // Active cloud posts override deleted list
    cloudPosts.forEach((p) => {
      deletedSlugs.delete((p.slug || '').toLowerCase().trim());
      deletedSlugs.delete((p.id || '').toLowerCase().trim());
    });
    const map = new Map<string, any>();
    localPosts.forEach((p) => {
      const s = (p.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
      const id = (p.id || '').toLowerCase().trim();
      if (!deletedSlugs.has(s) && !deletedSlugs.has(id)) {
        map.set(p.slug || p.id, p);
      }
    });
    cloudPosts.forEach((p) => {
      const key = p.slug || p.id;
      const existing = map.get(key);
      if (existing) {
        const localRev = Number(existing.revision || (existing.adminSaved ? 1 : 0));
        const cloudRev = Number(p.revision || (p.adminSaved ? 1 : 0));
        if (localRev > cloudRev) {
          return;
        }
        if (localRev === cloudRev) {
          const localTime = existing.updatedAt ? new Date(existing.updatedAt).getTime() : 0;
          const cloudTime = p.updatedAt ? new Date(p.updatedAt).getTime() : 0;
          if (localTime > cloudTime) {
            return;
          }
        }
      }
      map.set(key, p);
    });
    const allList = Array.from(map.values());
    const merged = allList.map((p) =>
      normalizePostInternalLinks({
        ...p,
        content: p.content || '',
        htmlContent: p.htmlContent || undefined,
      })
    );
    saveCustomBlogPosts(merged);
    cachedFirestorePosts = merged;
    lastFirestorePostsSyncTime = now;
    return merged;
  } catch (err: any) {
    const isQuota = err?.message?.includes("Quota") || err?.code === "resource-exhausted";
    if (isQuota) {
      firestoreQuotaExceededUntil = Date.now() + FIRESTORE_QUOTA_COOLDOWN;
      console.info("[Firestore] Read quota limit reached. Using local file storage.");
    } else {
      console.warn("syncFirestorePostsToServer warning:", err?.message || err);
    }
    const deletedSlugs = new Set(loadDeletedPostSlugs());
    const fallback = loadCustomBlogPosts().filter((p) => {
      const s = (p.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
      const id = (p.id || '').toLowerCase().trim();
      return !deletedSlugs.has(s) && !deletedSlugs.has(id);
    });
    cachedFirestorePosts = fallback;
    lastFirestorePostsSyncTime = now;
    return fallback;
  }
}

// Direct static JSON endpoint with ETag and stale-while-revalidate caching to eliminate wasted bandwidth
app.get("/custom_blog_posts.json", async (req, res) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  const posts = await syncFirestorePostsToServer();
  const jsonStr = JSON.stringify(posts);
  const etag = `W/"${Buffer.byteLength(jsonStr)}-${posts.length}-${posts[0]?.updatedAt || posts[0]?.publishedAt || ''}"`;
  res.setHeader("ETag", etag);

  if (req.headers["if-none-match"] === etag) {
    res.setHeader("Cache-Control", "public, max-age=1800, stale-while-revalidate=86400");
    return res.status(304).end();
  }

  res.setHeader("Cache-Control", "public, max-age=1800, stale-while-revalidate=86400");
  return res.send(jsonStr);
});

// Endpoint for deleted post slugs (synced from Cloud Firestore)
app.get("/api/admin/deleted-posts", async (req, res) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  const deleted = await syncFirestoreDeletedPosts();
  return res.send(JSON.stringify({ success: true, deleted }));
});

app.get("/deleted_posts.json", async (req, res) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  const deleted = await syncFirestoreDeletedPosts();
  return res.send(JSON.stringify(deleted));
});

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function loadVercelRedirectSources(): Set<string> {
  const sources = new Set<string>();
  try {
    const vjPath = path.resolve(process.cwd(), "vercel.json");
    if (fs.existsSync(vjPath)) {
      const vj = JSON.parse(fs.readFileSync(vjPath, "utf-8"));
      if (Array.isArray(vj?.redirects)) {
        for (const r of vj.redirects) {
          if (r?.source && typeof r.source === "string" && !r.source.includes(":") && !r.source.includes("(")) {
            const cleanSrc = ("/" + r.source.replace(/^\/+/, "")).replace(/\/+$/, "").toLowerCase();
            if (cleanSrc && cleanSrc !== "/") {
              sources.add(cleanSrc);
            }
          }
        }
      }
    }
  } catch {}
  return sources;
}

function buildSitemapUrlsetXml(entries: Array<{ loc: string; lastmod: string; imageLoc?: string; imageTitle?: string }>): string {
  const blocks = entries.map((e) => {
    const imgBlock = e.imageLoc
      ? `\n    <image:image>\n      <image:loc>${escapeXml(e.imageLoc)}</image:loc>\n      <image:title>${escapeXml(e.imageTitle || "")}</image:title>\n    </image:image>`
      : "";
    return `  <url>\n    <loc>${escapeXml(e.loc)}</loc>\n    <lastmod>${e.lastmod}</lastmod>${imgBlock}\n  </url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${blocks.join("\n")}\n</urlset>\n`;
}

function getMaxSitemapLastmod(entries: Array<{ lastmod: string }>): string {
  let max = "";
  for (const e of entries) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(e.lastmod) && e.lastmod > max) {
      max = e.lastmod;
    }
  }
  return max;
}

function resolveSitemapPostLastmod(post: any): string {
  const rawUpdated = post?.updatedAt ? String(post.updatedAt).trim() : "";
  const updMatch = rawUpdated.match(/^(\d{4}-\d{2}-\d{2})/);
  if (updMatch) return updMatch[1];
  const rawPub = post?.publishDate ? String(post.publishDate).trim() : "";
  const dmy = rawPub.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${String(dmy[2]).padStart(2, "0")}-${String(dmy[1]).padStart(2, "0")}`;
  }
  const ymd = rawPub.match(/^(\d{4}-\d{2}-\d{2})/);
  if (ymd) return ymd[1];
  return "2026-10-09";
}

function generateSplitSitemapsXml(): { index: string; pages: string; recipes: string; blog: string } {
  try {
    const routes = getAllSeoRoutes();
    const deletedSet = new Set(loadDeletedPostSlugs().map((s) => s.toLowerCase().trim()));
    const vercelRedirectSources = loadVercelRedirectSources();
    const recipePaths = new Set<string>(
      INITIAL_DISHES.map((d) => `/${getRecipeSlug(d)}`.replace(/\/+$/, "").toLowerCase())
    );

    const liveCustomPosts = loadCustomBlogPosts();
    const activeBySlug = new Map<string, any>();
    for (const cp of liveCustomPosts) {
      const s = String(cp.slug || cp.id || "").toLowerCase().trim().replace(/^\//, "").replace(/\/$/, "");
      if (s && !cp.noIndex && !deletedSet.has(s)) {
        activeBySlug.set(s, cp);
      }
    }
    for (const ip of INITIAL_BLOG_POSTS) {
      const s = String(ip.slug || ip.id || "").toLowerCase().trim().replace(/^\//, "").replace(/\/$/, "");
      if (s && !deletedSet.has(s) && !activeBySlug.has(s)) {
        activeBySlug.set(s, ip);
      }
    }

    const liveCategoryCounts = new Map<string, number>();
    const liveCategoryLatest = new Map<string, string>();
    let liveBlogLatest = "";
    for (const p of activeBySlug.values()) {
      const cat = resolveEffectiveBlogCategory({
        slug: p.slug,
        id: p.id,
        title: p.title,
        category: p.category,
        categoryExplicit: p.categoryExplicit,
      });
      liveCategoryCounts.set(cat, (liveCategoryCounts.get(cat) || 0) + 1);
      const lm = resolveSitemapPostLastmod(p);
      if (!liveBlogLatest || lm > liveBlogLatest) liveBlogLatest = lm;
      const prevCat = liveCategoryLatest.get(cat) || "";
      if (!prevCat || lm > prevCat) liveCategoryLatest.set(cat, lm);
    }

    const pagesEntries: Array<{ loc: string; lastmod: string; imageLoc?: string; imageTitle?: string }> = [];
    const recipesEntries: Array<{ loc: string; lastmod: string; imageLoc?: string; imageTitle?: string }> = [];
    const blogEntries: Array<{ loc: string; lastmod: string; imageLoc?: string; imageTitle?: string }> = [];

    for (const meta of Object.values(routes) as any[]) {
      if (meta.isAlias) continue;
      const rawPath = String(meta.path || "/");
      if (rawPath.includes("?")) continue;
      const clean = rawPath.replace(/\/+$/, "").toLowerCase() || "/";
      if (clean === "/admin" || clean === "/quan-tri") continue;
      if (deletedSet.has(clean.replace(/^\//, ""))) continue;
      if (vercelRedirectSources.has(clean)) continue;
      if (meta.canonicalPath && meta.canonicalPath.replace(/\/+$/, "").toLowerCase() !== clean) continue;

      const catHub = clean.startsWith("/blog/") ? getBlogCategoryBySlug(clean) : null;
      if (catHub) {
        if ((liveCategoryCounts.get(catHub.name) || 0) === 0) continue;
      } else if (meta.noIndex) {
        continue;
      }

      const loc = `https://angigio.com${meta.path === "/" ? "/" : meta.path}`;
      let lastmod = meta.lastmod && /^\d{4}-\d{2}-\d{2}$/.test(meta.lastmod) ? meta.lastmod : "2026-09-24";
      if (clean === "/blog" && liveBlogLatest) {
        lastmod = liveBlogLatest;
      } else if (catHub && liveCategoryLatest.get(catHub.name)) {
        lastmod = liveCategoryLatest.get(catHub.name)!;
      }

      const imageLoc = meta.image
        ? (meta.image.startsWith("http") ? meta.image : `https://angigio.com${meta.image}`)
        : undefined;
      const imageTitle = meta.imageAlt || meta.title || "";
      const entry = { loc, lastmod, imageLoc, imageTitle };

      if (recipePaths.has(clean)) {
        recipesEntries.push(entry);
      } else if (clean === "/blog" || clean.startsWith("/blog/") || meta.isArticle) {
        blogEntries.push(entry);
      } else {
        pagesEntries.push(entry);
      }
    }

    const pages = buildSitemapUrlsetXml(pagesEntries);
    const recipes = buildSitemapUrlsetXml(recipesEntries);
    const blog = buildSitemapUrlsetXml(blogEntries);

    const item = (name: string, lm: string) =>
      lm
        ? `  <sitemap>\n    <loc>https://angigio.com/${name}</loc>\n    <lastmod>${lm}</lastmod>\n  </sitemap>`
        : `  <sitemap>\n    <loc>https://angigio.com/${name}</loc>\n  </sitemap>`;
    const index = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${item("sitemap-pages.xml", getMaxSitemapLastmod(pagesEntries))}\n${item("sitemap-recipes.xml", getMaxSitemapLastmod(recipesEntries))}\n${item("sitemap-blog.xml", getMaxSitemapLastmod(blogEntries))}\n</sitemapindex>\n`;

    const files: Array<[string, string]> = [
      ["sitemap.xml", index],
      ["sitemap-pages.xml", pages],
      ["sitemap-recipes.xml", recipes],
      ["sitemap-blog.xml", blog],
    ];
    for (const [name, content] of files) {
      try {
        fs.writeFileSync(path.join(process.cwd(), "public", name), content, "utf-8");
        const distFile = path.join(process.cwd(), "dist", name);
        if (fs.existsSync(path.dirname(distFile))) {
          fs.writeFileSync(distFile, content, "utf-8");
        }
      } catch {}
    }

    return { index, pages, recipes, blog };
  } catch (err) {
    console.error("Error generating fresh dynamic sitemaps:", err);
    const readSafe = (name: string) => {
      const p = path.join(process.cwd(), "public", name);
      return fs.existsSync(p) ? fs.readFileSync(p, "utf-8") : "";
    };
    return {
      index: readSafe("sitemap.xml"),
      pages: readSafe("sitemap-pages.xml"),
      recipes: readSafe("sitemap-recipes.xml"),
      blog: readSafe("sitemap-blog.xml"),
    };
  }
}

function generateFreshSitemapXml(): string {
  return generateSplitSitemapsXml().index;
}

function addUrlToSitemap(_slug: string) {
  try {
    generateFreshSitemapXml();
  } catch (err) {
    console.error("Error updating sitemap with new post:", err);
  }
}

// API: Get all blog posts (initial + custom)
app.get("/api/admin/posts", async (_req, res) => {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  const deletedSlugs = new Set(await syncFirestoreDeletedPosts());
  const customPosts = (await syncFirestorePostsToServer()).filter((p) => {
    const s = (p.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
    const id = (p.id || '').toLowerCase().trim();
    return !deletedSlugs.has(s) && !deletedSlugs.has(id);
  });
  const postMap = new Map<string, any>();
  // Custom posts first
  customPosts.forEach((p) => {
    const key = (p.slug || p.id || '').toLowerCase().trim();
    if (key) postMap.set(key, p);
  });
  INITIAL_BLOG_POSTS.forEach((p) => {
    const s = (p.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
    const id = (p.id || '').toLowerCase().trim();
    if (!deletedSlugs.has(s) && !deletedSlugs.has(id)) {
      const isOverridden = customPosts.some((cp) => {
        const cpSlug = (cp.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
        const cpId = (cp.id || '').toLowerCase().trim();
        const cpOldSlug = ((cp.oldSlug || cp.previousSlug || '')).toLowerCase().trim();
        const sCanonical = (BLOG_SLUG_ALIASES[s] || s).toLowerCase();
        const cpCanonical = (BLOG_SLUG_ALIASES[cpSlug] || cpSlug).toLowerCase();
        return Boolean(
          (cpSlug && (cpSlug === s || cpSlug === sCanonical)) ||
          (cpId && (cpId === id || cpId === s)) ||
          (cpOldSlug && (cpOldSlug === s || cpOldSlug === id)) ||
          (cpCanonical && (cpCanonical === s || cpCanonical === sCanonical))
        );
      });
      if (!isOverridden && !postMap.has(s)) {
        postMap.set(s, p);
      }
    }
  });
  return res.json({
    success: true,
    posts: Array.from(postMap.values()),
    customPosts: customPosts,
  });
});

// API: Get a single blog post by slug or ID with targeted Firestore lookup
app.get(["/api/posts/:slugOrId", "/api/admin/posts/:slugOrId"], async (req, res) => {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  const { slugOrId } = req.params;
  const clean = String(slugOrId).toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
  const aliasTarget = BLOG_SLUG_ALIASES[clean]?.toLowerCase();
  const canonical = (aliasTarget || clean).toLowerCase();

  // 1. Check deleted list
  const deletedSlugs = new Set(await syncFirestoreDeletedPosts());
  if ((deletedSlugs.has(clean) && (!aliasTarget || aliasTarget === clean)) || deletedSlugs.has(canonical)) {
    return res.status(404).json({ success: false, message: "Bài viết đã bị xóa" });
  }

  // 2. Check local posts & in-memory cache
  const localPosts = loadCustomBlogPosts();
  let found = localPosts.find((p) => {
    const s = (p.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
    const id = (p.id || '').toLowerCase().trim();
    return s === clean || id === clean || s === canonical || id === canonical;
  });

  if (found) {
    return res.json({ success: true, post: found });
  }

  // 3. Check INITIAL_BLOG_POSTS
  const initFound = INITIAL_BLOG_POSTS.find((p) => {
    const s = (p.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
    const id = (p.id || '').toLowerCase().trim();
    return s === clean || id === clean || s === canonical || id === canonical;
  });

  if (initFound) {
    return res.json({ success: true, post: initFound });
  }

  // 4. Targeted Firestore lookup for this specific document (only if quota not exceeded)
  if (Date.now() >= firestoreQuotaExceededUntil) {
    try {
      const db = await getServerFirestore();
      if (db) {
        const { doc, getDoc } = await import("firebase/firestore");

        const docId = clean.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 120);
        let snap = await Promise.race([
          getDoc(doc(db, "posts", docId)),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Firestore timeout")), 4000)),
        ]);
        if (!snap.exists() && canonical !== clean) {
          const canDocId = canonical.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 120);
          snap = await Promise.race([
            getDoc(doc(db, "posts", canDocId)),
            new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Firestore timeout")), 4000)),
          ]);
        }

        if (snap.exists()) {
        const data = snap.data();
        const post = {
          id: data.id || snap.id,
          slug: data.slug || snap.id,
          title: data.title || "",
          excerpt: data.excerpt || "",
          content: data.content || "",
          htmlContent: data.htmlContent || undefined,
          coverImage: data.coverImage || "/images/an-gi-cho-do-ngan.jpg",
          category: resolveEffectiveBlogCategory({
            slug: data.slug || snap.id,
            id: data.id || snap.id,
            title: data.title,
            category: data.category,
            categoryExplicit: data.categoryExplicit,
          }),
          categoryExplicit: Boolean(data.categoryExplicit),
          tags: typeof data.tags === "string" ? data.tags.split(",").map((t: string) => t.trim()).filter(Boolean) : (data.tags || []),
          author: resolveDisplayBlogAuthor(
            {
              name: data.authorName,
              role: data.authorRole,
              avatar: data.authorAvatar,
            },
            data.category
          ),
          publishDate: data.publishDate || "",
          readTime: data.readTime || "5 phút đọc",
          featured: Boolean(data.featured),
          updatedAt: data.updatedAt || new Date().toISOString(),
          revision: Number(data.revision || 1),
          adminSaved: true,
          seoTitle: data.seoTitle ? String(data.seoTitle) : undefined,
          seoDescription: data.seoDescription ? String(data.seoDescription) : undefined,
          focusKeyword: data.focusKeyword ? String(data.focusKeyword) : undefined,
          noIndex: Boolean(data.noIndex),
        };

        // Cache into local file storage so all future requests serve instantly
        const currentCustom = loadCustomBlogPosts();
        const existingIdx = currentCustom.findIndex((p) => p.slug === post.slug || p.id === post.id);
        if (existingIdx >= 0) {
          currentCustom[existingIdx] = post;
        } else {
          currentCustom.unshift(post);
        }
        saveCustomBlogPosts(currentCustom);

        return res.json({ success: true, post });
      }
    }
    } catch (err: any) {
      if (err?.message?.includes("Quota") || err?.code === "resource-exhausted") {
        firestoreQuotaExceededUntil = Date.now() + FIRESTORE_QUOTA_COOLDOWN;
      }
    }
  }

  return res.status(404).json({ success: false, message: "Không tìm thấy bài viết" });
});

// Comprehensive dynamic SEO routes config for server-rendered HTML meta tags
let SEO_ROUTES_CONFIG = getAllSeoRoutes();

// Targeted 1-read Firestore lookup for unknown paths so newly published admin posts get full SSR SEO immediately
async function fetchSinglePostFromServerFirestore(slug: string): Promise<any | null> {
  if (!slug || Date.now() < firestoreQuotaExceededUntil) return null;
  const clean = slug.toLowerCase().trim().replace(/^\//, "").replace(/\/$/, "");
  if (!clean) return null;
  const deleted = new Set(loadDeletedPostSlugs());
  if (deleted.has(clean)) return null;

  try {
    const db = await getServerFirestore();
    if (!db) return null;
    const { doc, getDoc } = await import("firebase/firestore");
    const docId = clean.replace(/[^a-zA-Z0-9_\-]/g, "-").slice(0, 120);
    const snap = await Promise.race([
      getDoc(doc(db, "posts", docId)),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Firestore timeout")), 2500)),
    ]);
    if (snap.exists()) {
      const data = snap.data();
      const post = {
        id: data.id || snap.id,
        slug: data.slug || snap.id,
        title: data.title || "",
        excerpt: data.excerpt || "",
        content: data.content || "",
        htmlContent: data.htmlContent || undefined,
        coverImage: data.coverImage || "/images/an-gi-cho-do-ngan.jpg",
        category: resolveEffectiveBlogCategory({
          slug: data.slug || snap.id,
          id: data.id || snap.id,
          title: data.title,
          category: data.category,
          categoryExplicit: data.categoryExplicit,
        }),
        categoryExplicit: Boolean(data.categoryExplicit),
        tags: typeof data.tags === "string" ? data.tags.split(",").map((t: string) => t.trim()).filter(Boolean) : (data.tags || []),
        author: resolveDisplayBlogAuthor(
          {
            name: data.authorName,
            role: data.authorRole,
            avatar: data.authorAvatar,
          },
          data.category
        ),
        publishDate: data.publishDate || "",
        readTime: data.readTime || "5 phút đọc",
        featured: Boolean(data.featured),
        updatedAt: data.updatedAt || new Date().toISOString(),
        revision: Number(data.revision || 1),
        adminSaved: true,
        seoTitle: data.seoTitle ? String(data.seoTitle) : undefined,
        seoDescription: data.seoDescription ? String(data.seoDescription) : undefined,
        focusKeyword: data.focusKeyword ? String(data.focusKeyword) : undefined,
        noIndex: Boolean(data.noIndex),
      };
      const currentCustom = loadCustomBlogPosts();
      const idx = currentCustom.findIndex((p) => p.slug === post.slug || p.id === post.id);
      if (idx >= 0) currentCustom[idx] = post;
      else currentCustom.unshift(post);
      saveCustomBlogPosts(currentCustom);
      return post;
    }
  } catch (err: any) {
    if (err?.message?.includes("Quota") || err?.code === "resource-exhausted") {
      firestoreQuotaExceededUntil = Date.now() + FIRESTORE_QUOTA_COOLDOWN;
    }
  }
  return null;
}

function injectSeoMeta(html: string, requestedPath: string, overrideCustomPost?: any): string {
  const [rawReqPathname, rawReqQuery = ""] = requestedPath.split("?");
  const cleanPath = rawReqPathname.replace(/\/$/, "") || "/";
  const reqSearchParams = new URLSearchParams(rawReqQuery);
  const rawBlogPage = parseInt(reqSearchParams.get("page") || "1", 10);
  const requestedBlogPage = Number.isFinite(rawBlogPage) && rawBlogPage > 1 ? rawBlogPage : 1;
  const slug = cleanPath.replace(/^\//, "").replace(/^\/?blog\//, "").toLowerCase().trim();

  const customPosts = loadCustomBlogPosts();
  const deletedPosts = loadDeletedPostSlugs();

  // Helper: merged active blog posts for /blog SSR listing
  const getActiveMergedBlogPosts = (): BlogSsrCardItem[] => {
    const deletedSet = new Set(
      (Array.isArray(deletedPosts) ? deletedPosts : []).map((s: string) =>
        String(s || "").toLowerCase().trim().replace(/^\//, "").replace(/\/$/, "")
      )
    );
    const items: BlogSsrCardItem[] = [];
    const seen = new Set<string>();
    const overridden = new Set<string>();
    for (const cp of customPosts) {
      const s = String(cp.slug || "").toLowerCase().trim().replace(/^\//, "").replace(/\/$/, "");
      const id = String(cp.id || "").toLowerCase().trim();
      const oldS = String(cp.oldSlug || cp.previousSlug || "").toLowerCase().trim();
      if (s) overridden.add(s);
      if (id) overridden.add(id);
      if (oldS) overridden.add(oldS);
      if (s && !cp.noIndex && !deletedSet.has(s) && !deletedSet.has(id) && !seen.has(s)) {
        seen.add(s);
        items.push({
          slug: s,
          title: cp.title,
          excerpt: cp.excerpt,
          category: resolveEffectiveBlogCategory({
            slug: s,
            id,
            title: cp.title,
            category: cp.category,
            categoryExplicit: cp.categoryExplicit,
          }),
          publishDate: cp.publishDate,
          updatedAt: cp.updatedAt,
        });
      }
    }
    for (const p of INITIAL_BLOG_POSTS) {
      const s = String(p.slug || "").toLowerCase().trim().replace(/^\//, "").replace(/\/$/, "");
      const id = String(p.id || "").toLowerCase().trim();
      if (!s || deletedSet.has(s) || deletedSet.has(id) || overridden.has(s) || overridden.has(id) || seen.has(s)) {
        continue;
      }
      seen.add(s);
      items.push({
        slug: s,
        title: p.title,
        excerpt: p.excerpt,
        category: resolveEffectiveBlogCategory({
          slug: s,
          id,
          title: p.title,
          category: p.category,
          categoryExplicit: p.categoryExplicit,
        }),
        publishDate: p.publishDate,
      });
    }
    return items;
  };

  const catHubCfg = cleanPath.startsWith("/blog/") ? getBlogCategoryBySlug(cleanPath) : null;
  let cachedBlogPostsForSsr: BlogSsrCardItem[] | null = null;
  let blogSafePage = 1;
  let blogTotalPages = 1;
  let catHubPostCount = 0;
  if (cleanPath === "/blog" || Boolean(catHubCfg)) {
    cachedBlogPostsForSsr = getActiveMergedBlogPosts();
    const scopedForCount = catHubCfg
      ? cachedBlogPostsForSsr.filter(
          (p) => resolveEffectiveBlogCategory({ slug: p.slug, title: p.title, category: p.category }) === catHubCfg.name
        )
      : cachedBlogPostsForSsr;
    catHubPostCount = scopedForCount.length;
    const totalGridPosts = Math.max(0, scopedForCount.length - 1);
    blogTotalPages = scopedForCount.length <= 1 ? 1 : Math.max(1, Math.ceil(totalGridPosts / BLOG_POSTS_PER_PAGE));
    blogSafePage = Math.min(Math.max(1, requestedBlogPage), blogTotalPages);
  }

  // 1. Check custom posts first so any newly published or edited admin posts take immediate effect (only for non-root, non-category paths)
  let customMatch = overrideCustomPost || undefined;
  if (!customMatch && slug && cleanPath !== "/" && cleanPath !== "/blog" && !catHubCfg) {
    const canonicalSlug = (BLOG_SLUG_ALIASES[slug] || slug).toLowerCase();
    customMatch = customPosts.find((p) => {
      const pSlug = (p.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
      const pId = (p.id || '').toLowerCase().trim();
      const pOld = ((p.oldSlug || p.previousSlug || '')).toLowerCase().trim();
      return (
        (pSlug && (pSlug === slug || pSlug === canonicalSlug)) ||
        (pId && (pId === slug || pId === canonicalSlug)) ||
        (pOld && (pOld === slug || pOld === canonicalSlug))
      );
    });
  }

  let meta: any = customMatch
    ? {
        path: `/${customMatch.slug}`,
        title: formatBlogSeoTitle(customMatch),
        description: customMatch.seoDescription?.trim() || customMatch.excerpt,
        keywords: Array.isArray(customMatch.tags) ? customMatch.tags.join(', ') : (customMatch.tags || ''),
        image: customMatch.coverImage || "https://images.unsplash.com/photo-1498837167922-ddd27525d352?w=1200&auto=format&fit=crop&q=80",
        imageAlt: customMatch.title,
        isArticle: true,
        canonicalPath: `/${customMatch.slug}`,
      }
    : SEO_ROUTES_CONFIG[cleanPath];

  if (catHubCfg) {
    meta = {
      ...(meta || {}),
      path: blogSafePage > 1 ? `${catHubCfg.path}?page=${blogSafePage}` : catHubCfg.path,
      canonicalPath: blogSafePage > 1 ? `${catHubCfg.path}?page=${blogSafePage}` : catHubCfg.path,
      title: blogSafePage > 1 ? `${catHubCfg.name} - Trang ${blogSafePage} | Ăn Gì Giờ` : catHubCfg.seoTitle,
      description: blogSafePage > 1 ? `Trang ${blogSafePage} - ${catHubCfg.seoDescription}` : catHubCfg.seoDescription,
      keywords: catHubCfg.keywords,
      image: meta?.image || "/og-blog.jpg",
      imageAlt: catHubCfg.h1,
      h1: catHubCfg.h1,
      noIndex: catHubPostCount === 0,
    };
  } else if (cleanPath === "/blog" && meta && blogSafePage > 1) {
    meta = {
      ...meta,
      path: `/blog?page=${blogSafePage}`,
      canonicalPath: `/blog?page=${blogSafePage}`,
      title: `Blog Ẩm Thực - Trang ${blogSafePage} | Ăn Gì Giờ`,
      description: `Trang ${blogSafePage} - ${meta.description}`,
    };
  }

  const isRecipeRoute =
    !customMatch &&
    (cleanPath.startsWith("/cach-nau-") ||
      cleanPath.startsWith("/cach-lam-") ||
      cleanPath.startsWith("/cach-nau-mon-ngon/")) &&
    cleanPath !== "/cach-nau-mon-ngon";

  if (!meta && cleanPath.startsWith("/cach-nau-mon-ngon/")) {
    const slug = cleanPath.replace("/cach-nau-mon-ngon/", "");
    meta = SEO_ROUTES_CONFIG[`/${slug}`];
  }

  if (!meta && (cleanPath.startsWith("/cach-nau-") || cleanPath.startsWith("/cach-lam-"))) {
    const matchedDish =
      INITIAL_DISHES.find((d) => `/${getRecipeSlug(d)}` === cleanPath || cleanPath === `/${d.id}`) ||
      findDishByRecipeSlug(cleanPath, INITIAL_DISHES);
    if (matchedDish) {
      const recipe = getDishRecipe(matchedDish);
      const artTitle = getRecipeArticleTitle(matchedDish, recipe);
      meta = {
        path: getRecipePath(matchedDish),
        title: formatRecipeSeoTitle(artTitle),
        description:
          recipe?.description ||
          matchedDish.description ||
          `Hướng dẫn chi tiết từng bước nấu món ${matchedDish.vietnameseName || matchedDish.name} thơm ngon chuẩn vị.`,
        keywords: `${artTitle.toLowerCase()}, cách làm ${matchedDish.vietnameseName?.toLowerCase() || matchedDish.name.toLowerCase()}, công thức ${matchedDish.vietnameseName?.toLowerCase() || matchedDish.name.toLowerCase()}, món ngon mỗi ngày`,
        image: matchedDish.image?.startsWith("http") ? matchedDish.image : `https://angigio.com${matchedDish.image}`,
        imageAlt: artTitle,
      };
    } else {
      const slug = cleanPath.replace(/^\//, "");
      const normalizedName = slug
        .replace(/^cach-(?:nau|lam)-/, "")
        .split("-")
        .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ""))
        .join(" ")
        .trim();
      meta = {
        path: cleanPath,
        title: `Cách Nấu ${normalizedName} Thơm Ngon Chuẩn Vị | Ăn Gì Giờ`,
        description: `Hướng dẫn chi tiết từng bước nấu món ${normalizedName} thơm ngon, chuẩn vị gia đình Việt Nam: Định lượng nguyên liệu, mẹo sơ chế và bí quyết nêm nếm.`,
        keywords: `cách nấu ${normalizedName.toLowerCase()}, công thức nấu ${normalizedName.toLowerCase()}, hướng dẫn làm ${normalizedName.toLowerCase()}, món ngon mỗi ngày, ẩm thực việt nam`,
        image: "https://angigio.com/og-cach-nau-mon-ngon.jpg",
        imageAlt: `Cách Nấu ${normalizedName} Thơm Ngon Chuẩn Vị`,
      };
    }
  }

  if (!meta) {
    const slugTitle = cleanPath
      .replace(/^\//, "")
      .replace(/^\/?blog\//, "")
      .split("-")
      .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ""))
      .join(" ");
    meta = {
      path: cleanPath,
      title: slugTitle ? formatBlogSeoTitle({ title: slugTitle }) : `Blog Ẩm Thực | Hôm Nay Ăn Gì`,
      description: "Khám phá cẩm nang nấu ăn chuẩn vị, bí quyết làm bếp và mẹo vặt ẩm thực gia đình trên Hôm Nay Ăn Gì.",
      keywords: "hôm nay ăn gì, blog ẩm thực, cẩm nang nấu ăn, mẹo nhà bếp, công thức món ngon",
      image: "https://images.unsplash.com/photo-1498837167922-ddd27525d352?w=1200&auto=format&fit=crop&q=80",
      imageAlt: slugTitle || "Blog Ẩm Thực Hôm Nay Ăn Gì",
      isArticle: true,
      canonicalPath: cleanPath,
    };
  }
  const fullUrl = `https://angigio.com${meta.path === "/" ? "/" : meta.path}`;
  const canonicalUrl = meta.canonicalPath
    ? `https://angigio.com${meta.canonicalPath === "/" ? "/" : meta.canonicalPath}`
    : fullUrl;

  const safeTitle = escapeXml(meta.title || "");
  const safeDesc = escapeXml(meta.description || "");
  const safeKeywords = escapeXml(meta.keywords || "");
  const safeImageAlt = escapeXml(meta.imageAlt || meta.title || "");
  const absMetaImage = meta.image?.startsWith("http")
    ? meta.image
    : `https://angigio.com${meta.image?.startsWith("/") ? meta.image : `/${meta.image || "og-am-thuc-vung-mien.jpg"}`}`;
  const safeImageUrl = escapeXml(absMetaImage);

  let updatedHtml = html
    .replace(/<title>.*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(/<meta\s+name="title"\s+content=".*?"\s*\/?>/i, `<meta name="title" content="${safeTitle}" />`)
    .replace(/<meta\s+name="description"\s+content=".*?"\s*\/?>/i, `<meta name="description" content="${safeDesc}" />`)
    .replace(/<meta\s+name="keywords"\s+content=".*?"\s*\/?>/i, `<meta name="keywords" content="${safeKeywords}" />`)
    .replace(/<link\s+rel="canonical"\s+href=".*?"\s*\/?>/i, `<link rel="canonical" href="${canonicalUrl}" />`)
    .replace(/<link\s+rel="image_src"\s+href=".*?"\s*\/?>/i, `<link rel="image_src" href="${safeImageUrl}" />`)
    .replace(/<meta\s+property="og:title"\s+content=".*?"\s*\/?>/i, `<meta property="og:title" content="${safeTitle}" />`)
    .replace(/<meta\s+property="og:description"\s+content=".*?"\s*\/?>/i, `<meta property="og:description" content="${safeDesc}" />`)
    .replace(/<meta\s+property="og:url"\s+content=".*?"\s*\/?>/i, `<meta property="og:url" content="${fullUrl}" />`)
    .replace(/<meta\s+property="og:image"\s+content=".*?"\s*\/?>/i, `<meta property="og:image" content="${safeImageUrl}" />`)
    .replace(/<meta\s+property="og:image:alt"\s+content=".*?"\s*\/?>/i, `<meta property="og:image:alt" content="${safeImageAlt}" />`)
    .replace(/<meta\s+name="twitter:title"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:title" content="${safeTitle}" />`)
    .replace(/<meta\s+name="twitter:description"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:description" content="${safeDesc}" />`)
    .replace(/<meta\s+name="twitter:url"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:url" content="${fullUrl}" />`)
    .replace(/<meta\s+name="twitter:image"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:image" content="${safeImageUrl}" />`)
    .replace(/<meta\s+name="twitter:image:alt"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:image:alt" content="${safeImageAlt}" />`);

  if ((cleanPath === "/blog" || Boolean(catHubCfg)) && blogTotalPages > 1) {
    const blogBasePath = catHubCfg ? catHubCfg.path : "/blog";
    const prevLinkTag =
      blogSafePage > 1
        ? `    <link rel="prev" href="https://angigio.com${blogSafePage - 1 <= 1 ? blogBasePath : `${blogBasePath}?page=${blogSafePage - 1}`}" />\n`
        : "";
    const nextLinkTag =
      blogSafePage < blogTotalPages
        ? `    <link rel="next" href="https://angigio.com${blogBasePath}?page=${blogSafePage + 1}" />\n`
        : "";
    if (prevLinkTag || nextLinkTag) {
      updatedHtml = updatedHtml.replace("</head>", `${prevLinkTag}${nextLinkTag}  </head>`);
    }
  }

  if (customMatch?.noIndex || Boolean(meta?.noIndex)) {
    const robotsDirective = catHubCfg && !customMatch?.noIndex ? "noindex, follow" : "noindex, nofollow";
    updatedHtml = updatedHtml
      .replace(/<meta\s+name="robots"\s+content=".*?"\s*\/?>/i, `<meta name="robots" content="${robotsDirective}" />`)
      .replace(/<meta\s+name="googlebot"\s+content=".*?"\s*\/?>/i, `<meta name="googlebot" content="${robotsDirective}" />`)
      .replace(/<meta\s+name="bingbot"\s+content=".*?"\s*\/?>/i, `<meta name="bingbot" content="${robotsDirective}" />`);
  }

  if (meta.path !== '/') {
    const siteIdentityGraph = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Organization",
          "@id": "https://angigio.com/#organization",
          "name": "Hôm Nay Ăn Gì",
          "url": "https://angigio.com/",
          "logo": {
            "@type": "ImageObject",
            "@id": "https://angigio.com/#logo",
            "url": "https://angigio.com/logo.png",
            "width": 1024,
            "height": 1024
          }
        },
        {
          "@type": "WebSite",
          "@id": "https://angigio.com/#website",
          "url": "https://angigio.com/",
          "name": "Hôm Nay Ăn Gì",
          "publisher": {
            "@id": "https://angigio.com/#organization"
          }
        }
      ]
    };
    updatedHtml = updatedHtml.replace(
      /<script(?:\s+id="home-seo-jsonld")?\s+type="application\/ld\+json">[\s\S]*?<\/script>/i,
      `<script id="site-identity-jsonld" type="application/ld+json">\n${JSON.stringify(siteIdentityGraph, null, 2)}\n    </script>`
    );
  }

  const resolvedBlogForMeta =
    !isRecipeRoute && meta.isArticle
      ? (customMatch || INITIAL_BLOG_POSTS.find((p) => p.slug === slug || (p.id && p.id === slug)))
      : undefined;

  if (isRecipeRoute || meta.isArticle) {
    const publishedTime = isRecipeRoute
      ? '2026-09-28T08:00:00+07:00'
      : parseBlogPublishedIso(resolvedBlogForMeta?.publishDate, resolvedBlogForMeta?.updatedAt);
    const modifiedTime = isRecipeRoute
      ? '2026-09-30T00:00:00+07:00'
      : resolveBlogModifiedIso(publishedTime, resolvedBlogForMeta?.updatedAt, (meta as any).lastmod);
    const sectionMeta = !isRecipeRoute
      ? resolveEffectiveBlogCategory({
          slug: slug,
          id: resolvedBlogForMeta?.id,
          title: resolvedBlogForMeta?.title || meta.title,
          category: resolvedBlogForMeta?.category,
          categoryExplicit: resolvedBlogForMeta?.categoryExplicit,
        })
      : (resolvedBlogForMeta?.category || "Bí quyết ẩm thực");
    const resolvedServerAuthor = resolveDisplayBlogAuthor(
      resolvedBlogForMeta?.author,
      sectionMeta
    );
    const authorMeta = resolvedServerAuthor.name;
    updatedHtml = updatedHtml.replace(
      /<meta\s+property="og:type"\s+content=".*?"\s*\/?>/i,
      `<meta property="og:type" content="article" />\n    <meta property="article:published_time" content="${escapeXml(publishedTime)}" />\n    <meta property="article:modified_time" content="${escapeXml(modifiedTime)}" />\n    <meta property="article:author" content="${escapeXml(authorMeta)}" />\n    <meta property="article:section" content="${escapeXml(sectionMeta)}" />`
    );

    let targetDish: any = undefined;
    if (isRecipeRoute) {
      targetDish = INITIAL_DISHES.find(d => `/${getRecipeSlug(d)}` === meta.path || meta.path === `/${d.id}`);
      if (!targetDish) {
        targetDish = findDishByRecipeSlug(meta.path, INITIAL_DISHES);
      }
    }

    if (isRecipeRoute && targetDish) {
      const recipe = getDishRecipe(targetDish);
      const hasRealRating = Boolean(recipe?.ratingValue && recipe?.reviewCount);
      const ratingValue = hasRealRating ? String(recipe!.ratingValue) : '';
      const reviewCount = hasRealRating ? String(recipe!.reviewCount) : '';

      const dishTitle = recipe?.dishName || targetDish.vietnameseName || targetDish.name;
      const recipeTitle = recipe?.seoTitle || meta.title.replace(/\s*\|\s*Hôm Nay Ăn Gì$/i, '');
      const imageUrl = meta.image?.startsWith("http") ? meta.image : `https://angigio.com${meta.image}`;
      const calNum = targetDish.calories ? (targetDish.calories.match(/(\d+)/)?.[1] || '480') : '480';
      const cleanCalories = `${calNum} calories`;

      // Guarantee non-empty recipe ingredients
      let ingredientsList = formatIngredients(recipe?.ingredients);
      if (!ingredientsList || ingredientsList.length === 0) {
        ingredientsList = [
          `${dishTitle} tươi ngon`,
          'Hành tím, tỏi băm, ớt tươi',
          'Nước mắm ngon truyền thống',
          'Gia vị nêm nếm: muối, đường, tiêu, hạt nêm'
        ];
      }

      // Guarantee non-empty recipe instructions
      let stepsList = recipe?.steps && recipe.steps.length > 0
        ? recipe.steps.map((st) => ({
            "@type": "HowToStep",
            "position": st.step,
            "name": st.title,
            "text": st.description,
            "url": `${canonicalUrl}#step-${st.step}`,
            "image": imageUrl
          }))
        : [
            {
              "@type": "HowToStep",
              "position": 1,
              "name": "Chuẩn bị và sơ chế nguyên liệu",
              "text": `Rửa sạch và sơ chế các nguyên liệu nấu món ${dishTitle}.`,
              "url": `${canonicalUrl}#step-1`,
              "image": imageUrl
            },
            {
              "@type": "HowToStep",
              "position": 2,
              "name": "Chế biến và nêm nếm",
              "text": `Tiến hành nấu chín và nêm nếm gia vị đậm đà vừa ăn cho món ${dishTitle}.`,
              "url": `${canonicalUrl}#step-2`,
              "image": imageUrl
            },
            {
              "@type": "HowToStep",
              "position": 3,
              "name": "Hoàn thành và thưởng thức",
              "text": `Trình bày món ${dishTitle} ra đĩa, ăn kèm rau thơm hoặc cơm nóng.`,
              "url": `${canonicalUrl}#step-3`,
              "image": imageUrl
            }
          ];

      const recipeKeywords = meta.keywords && meta.keywords.trim().length > 0
        ? meta.keywords
        : `cách nấu ${dishTitle.toLowerCase()}, công thức ${dishTitle.toLowerCase()}, cách làm ${dishTitle.toLowerCase()}, món ngon mỗi ngày, ẩm thực việt nam`;

      const CATEGORY_LABELS: Record<string, string> = {
        com: 'Món Cơm',
        com_xoi: 'Cơm & Xôi',
        bun_pho: 'Bún, Phở & Mì',
        bun_pho_mi: 'Bún, Phở & Mì',
        banhmi_cuon: 'Bánh Mì & Món Cuốn',
        lau_chao: 'Lẩu & Cháo',
        lau_nuong: 'Lẩu & Nướng',
        nuong_chien: 'Nướng & Chiên',
        salad_monnhe: 'Salad & Món Nhẹ',
        an_vat: 'Ăn Vặt',
        do_uong: 'Đồ Uống',
        healthy: 'Healthy & Salad',
        fastfood: 'Fast Food',
        mon_nhau: 'Món Nhậu',
        pizza_pasta: 'Pizza & Mì Ý',
        do_chay: 'Món Chay',
        mon_khac: 'Món Ngon',
      };
      const recipeCategoryLabel = CATEGORY_LABELS[targetDish.category] || targetDish.category;
      const recipeCuisineLabel = targetDish.category === 'pizza_pasta' ? 'Italian' : 'Vietnamese';
      const prepIso = parseMinutesToIso(recipe?.prepTime, 15);
      const cookIso = parseMinutesToIso(recipe?.cookTime, 25);
      const totalIso = calculateTotalIsoDuration(prepIso, cookIso);

      const recipeSchema = {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Recipe",
            "@id": `${canonicalUrl}#recipe`,
            "url": canonicalUrl,
            "mainEntityOfPage": canonicalUrl,
            "name": recipeTitle,
            "headline": `${recipeTitle} - Hướng dẫn chi tiết định lượng và các bước nấu chuẩn vị gia đình`,
            "image": [imageUrl],
            "description": meta.description,
            "keywords": recipeKeywords,
            "recipeCategory": recipeCategoryLabel,
            "recipeCuisine": recipeCuisineLabel,
            "recipeYield": recipe?.servings || "4 - 6 người",
            "prepTime": prepIso,
            "cookTime": cookIso,
            "totalTime": totalIso,
            "datePublished": publishedTime,
            "dateModified": modifiedTime,
            "nutrition": {
              "@type": "NutritionInformation",
              "calories": cleanCalories,
              "servingSize": "1 phần"
            },
            ...(hasRealRating
              ? {
                  "aggregateRating": {
                    "@type": "AggregateRating",
                    "ratingValue": ratingValue,
                    "reviewCount": reviewCount,
                    "bestRating": "5",
                    "worstRating": "1"
                  }
                }
              : {}),
            "recipeIngredient": ingredientsList,
            "recipeInstructions": stepsList,
            "author": {
              "@type": "Organization",
              "name": "Hôm Nay Ăn Gì",
              "url": "https://angigio.com/"
            },
            "publisher": {
              "@type": "Organization",
              "name": "Hôm Nay Ăn Gì",
              "url": "https://angigio.com/",
              "logo": {
                "@type": "ImageObject",
                "url": "https://angigio.com/logo.png"
              }
            }
          },
          {
            "@type": "BreadcrumbList",
            "@id": `${canonicalUrl}#breadcrumb`,
            "itemListElement": [
              {
                "@type": "ListItem",
                "position": 1,
                "name": "Trang chủ",
                "item": "https://angigio.com/"
              },
              {
                "@type": "ListItem",
                "position": 2,
                "name": "Cách Nấu Món Ngon",
                "item": "https://angigio.com/cach-nau-mon-ngon"
              },
              {
                "@type": "ListItem",
                "position": 3,
                "name": meta.title.replace(/\s*\|\s*Hôm Nay Ăn Gì$/i, ''),
                "item": canonicalUrl
              }
            ]
          }
        ]
      };

      // Guarantee only one #recipe-jsonld exists in the rendered HTML
      updatedHtml = updatedHtml.replace(
        /<script\s+id="recipe-jsonld"\s+type="application\/ld\+json">[\s\S]*?<\/script>\s*/gi,
        ''
      );
      updatedHtml = updatedHtml.replace(
        '</head>',
        `    <script id="recipe-jsonld" type="application/ld+json">\n${JSON.stringify(recipeSchema, null, 2)}\n    </script>\n  </head>`
      );
    } else {
      const fullArtImage = meta.image?.startsWith("http") ? meta.image : `https://angigio.com${meta.image || '/images/default-dish.jpg'}`;
      const cleanArtTitle = (resolvedBlogForMeta?.title || meta.title)
        .replace(/\s*\|\s*(?:Hôm Nay Ăn Gì|Ăn Gì Giờ|Blog.*)$/i, '')
        .trim();
      const plainBodyWords = resolvedBlogForMeta
        ? String(resolvedBlogForMeta.htmlContent || resolvedBlogForMeta.content || '')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .split(/\s+/)
            .filter(Boolean).length
        : 0;

      const graphNodes: Record<string, any>[] = [
        {
          "@type": "BlogPosting",
          "@id": `${canonicalUrl}#article`,
          "isPartOf": {
            "@type": "WebSite",
            "@id": "https://angigio.com/#website",
            "name": "Hôm Nay Ăn Gì",
            "url": "https://angigio.com/"
          },
          "inLanguage": "vi-VN",
          "headline": cleanArtTitle,
          "description": meta.description,
          "image": [fullArtImage],
          "datePublished": publishedTime,
          "dateModified": modifiedTime,
          ...(plainBodyWords > 0 ? { "wordCount": plainBodyWords } : {}),
          ...(meta.keywords ? { "keywords": meta.keywords } : {}),
          "articleSection": sectionMeta,
          "author": {
            "@type": "Person",
            "name": resolvedServerAuthor.name,
            "jobTitle": resolvedServerAuthor.role
          },
          "publisher": {
            "@type": "Organization",
            "name": "Hôm Nay Ăn Gì",
            "url": "https://angigio.com/",
            "logo": {
              "@type": "ImageObject",
              "url": "https://angigio.com/logo.png"
            }
          },
          "mainEntityOfPage": {
            "@type": "WebPage",
            "@id": canonicalUrl
          }
        },
        {
          "@type": "BreadcrumbList",
          "@id": `${canonicalUrl}#breadcrumb`,
          "itemListElement": (() => {
            const items: Array<Record<string, any>> = [
              {
                "@type": "ListItem",
                "position": 1,
                "name": "Trang chủ",
                "item": "https://angigio.com/"
              },
              {
                "@type": "ListItem",
                "position": 2,
                "name": "Blog Ẩm Thực",
                "item": "https://angigio.com/blog"
              }
            ];
            const artCatCfg = getBlogCategoryByName(sectionMeta);
            if (artCatCfg) {
              items.push({
                "@type": "ListItem",
                "position": items.length + 1,
                "name": artCatCfg.name,
                "item": `https://angigio.com${artCatCfg.path}`
              });
            }
            items.push({
              "@type": "ListItem",
              "position": items.length + 1,
              "name": cleanArtTitle,
              "item": canonicalUrl
            });
            return items;
          })()
        }
      ];

      if (Array.isArray(resolvedBlogForMeta?.faqs) && resolvedBlogForMeta.faqs.length > 0) {
        graphNodes.push({
          "@type": "FAQPage",
          "@id": `${canonicalUrl}#faq`,
          "mainEntity": resolvedBlogForMeta.faqs
            .filter((f: any) => f && f.question && f.answer)
            .map((f: any) => ({
              "@type": "Question",
              "name": String(f.question),
              "acceptedAnswer": {
                "@type": "Answer",
                "text": String(f.answer)
              }
            }))
        });
      }

      const articleSchema = {
        "@context": "https://schema.org",
        "@graph": graphNodes
      };

      updatedHtml = updatedHtml.replace(
        '</head>',
        `    <script id="blog-post-jsonld" type="application/ld+json">\n${JSON.stringify(articleSchema, null, 2)}\n    </script>\n  </head>`
      );
    }
  }

  // Strip any stale global __INITIAL_CUSTOM_POSTS__ and inject ONLY the single matching custom post on its own article route
  updatedHtml = updatedHtml.replace(/\s*<script>window\.__INITIAL_CUSTOM_POSTS__\s*=[\s\S]*?<\/script>/g, '');
  if (customMatch) {
    const serialized = JSON.stringify([customMatch]).replace(/</g, '\\u003c');
    updatedHtml = updatedHtml.replace(
      '</head>',
      `    <script>window.__INITIAL_CUSTOM_POSTS__ = ${serialized};</script>\n  </head>`
    );
  }

  // Inject compact deleted posts list only on blog/home routes when tiny (<= 8 KB)
  updatedHtml = updatedHtml.replace(/\s*<script>window\.__INITIAL_DELETED_POSTS__\s*=[\s\S]*?<\/script>/g, '');
  if (deletedPosts && Array.isArray(deletedPosts) && deletedPosts.length > 0 && (cleanPath === '/' || cleanPath === '/blog' || Boolean(catHubCfg) || meta.isArticle)) {
    const serializedDeleted = JSON.stringify(deletedPosts).replace(/</g, '\\u003c');
    if (serializedDeleted.length <= 8192) {
      updatedHtml = updatedHtml.replace(
        '</head>',
        `    <script>window.__INITIAL_DELETED_POSTS__ = ${serializedDeleted};</script>\n  </head>`
      );
    }
  }

  // Inject route-specific JSON-LD for /ai-goi-y-mon-an, /blog, /blog/:cat, /lien-he and hub/trust pages
  if (cleanPath === "/ai-goi-y-mon-an") {
    const aiSchema = buildAiAdvisorSchemaJsonLd();
    updatedHtml = updatedHtml.replace(
      "</head>",
      `    <script id="ai-advisor-jsonld" type="application/ld+json">\n${JSON.stringify(aiSchema, null, 2)}\n    </script>\n  </head>`
    );
  } else if (cleanPath === "/blog" || Boolean(catHubCfg)) {
    const blogPosts = cachedBlogPostsForSsr || getActiveMergedBlogPosts();
    cachedBlogPostsForSsr = blogPosts;
    const blogSchema = buildBlogIndexSchemaJsonLd(blogPosts, blogSafePage, catHubCfg);
    updatedHtml = updatedHtml.replace(
      "</head>",
      `    <script id="blog-index-jsonld" type="application/ld+json">\n${JSON.stringify(blogSchema, null, 2)}\n    </script>\n  </head>`
    );
  } else if (cleanPath === "/lien-he") {
    const contactSchema = buildContactSchemaJsonLd();
    updatedHtml = updatedHtml.replace(
      "</head>",
      `    <script id="contact-page-jsonld" type="application/ld+json">\n${JSON.stringify(contactSchema, null, 2)}\n    </script>\n  </head>`
    );
  } else if (cleanPath !== "/" && !meta.isArticle && !('noIndex' in meta && meta.noIndex)) {
    const routeCanonical = `https://angigio.com${('canonicalPath' in meta && meta.canonicalPath) ? meta.canonicalPath : cleanPath}`;
    const matchedRegionForSchema = REGIONAL_CUISINES.find((r) => r.path === cleanPath);
    const isCollectionRoute =
      cleanPath === "/mon-ngon" ||
      cleanPath === "/cach-nau-mon-ngon" ||
      cleanPath === "/do-uong-an-vat" ||
      cleanPath === "/am-thuc-vung-mien" ||
      cleanPath === "/thuc-don-moi-ngay" ||
      cleanPath === "/quan-ngon" ||
      cleanPath === "/lich-an-theo-tuan" ||
      Boolean(matchedRegionForSchema);
    const webPageSchema = buildWebPageBreadcrumbJsonLd(
      routeCanonical,
      meta.title,
      meta.description,
      matchedRegionForSchema ? matchedRegionForSchema.name : (('h1' in meta && meta.h1) ? meta.h1 : meta.title.replace(/\s*\|\s*(?:Hôm Nay Ăn Gì|Ăn Gì Giờ|Blog.*)$/i, '')),
      cleanPath === "/gioi-thieu" ? "AboutPage" : isCollectionRoute ? "CollectionPage" : "WebPage",
      {
        imageUrl: absMetaImage,
        ...(matchedRegionForSchema
          ? { parentBreadcrumb: { name: "Ẩm Thực Vùng Miền", item: "https://angigio.com/am-thuc-vung-mien" } }
          : {}),
      }
    );
    updatedHtml = updatedHtml.replace(
      "</head>",
      `    <script id="webpage-jsonld" type="application/ld+json">\n${JSON.stringify(webPageSchema, null, 2)}\n    </script>\n  </head>`
    );
  }

  // Inject rich semantic route-specific content into <div id="root"> for crawlers (Googlebot, Bingbot)
  let pageH1 = ('h1' in meta && meta.h1) ? meta.h1 : meta.title.replace(/\s*\|\s*(?:Hôm Nay Ăn Gì|Ăn Gì Giờ|Blog.*)$/i, '');
  let extraContent = '';
  let fullArticleHtmlWrapper: string | null = null;

  if (cleanPath === "/ai-goi-y-mon-an") {
    fullArticleHtmlWrapper = buildAiAdvisorSsrHtml();
  } else if (cleanPath === "/blog" || Boolean(catHubCfg)) {
    fullArticleHtmlWrapper = buildBlogIndexSsrHtml(cachedBlogPostsForSsr || getActiveMergedBlogPosts(), blogSafePage, catHubCfg);
  } else if (cleanPath === "/lien-he") {
    fullArticleHtmlWrapper = buildContactSsrHtml();
  } else if (cleanPath === "/gioi-thieu") {
    fullArticleHtmlWrapper = buildAboutSsrHtml();
  } else if (cleanPath === "/chinh-sach-bao-mat") {
    fullArticleHtmlWrapper = buildPrivacySsrHtml();
  } else if (cleanPath === "/dieu-khoan-su-dung") {
    fullArticleHtmlWrapper = buildTermsSsrHtml();
  } else if (cleanPath === "/chinh-sach-bien-tap") {
    fullArticleHtmlWrapper = buildEditorialPolicySsrHtml();
  } else if (isRecipeRoute) {
    const td = INITIAL_DISHES.find(d => `/${getRecipeSlug(d)}` === meta.path || meta.path === `/${d.id}`) || findDishByRecipeSlug(meta.path, INITIAL_DISHES);
    if (td) {
      const rec = getDishRecipe(td);
      pageH1 = getRecipeArticleTitle(td, rec);
      const ssrRating = getRecipeRating(td.id, rec);
      const absDishImg = meta.image?.startsWith('http') ? meta.image : `https://angigio.com${meta.image || td.image}`;
      updatedHtml = updatedHtml.replace(/\s*<script>window\.__INITIAL_RECIPE__\s*=[\s\S]*?<\/script>/g, '');
      updatedHtml = updatedHtml.replace(
        '</head>',
        `    <script>window.__INITIAL_RECIPE__ = ${JSON.stringify(rec).replace(/</g, '\\u003c')};</script>\n  </head>`
      );
      const curTags = new Set((td.popularTags || []).map((t: string) => t.toLowerCase().trim()));
      let idHash = 0;
      for (let i = 0; i < td.id.length; i++) idHash = (idHash * 31 + td.id.charCodeAt(i)) >>> 0;
      const relatedDishes = INITIAL_DISHES.filter((cand) => cand.id !== td.id)
        .map((cand, idx) => {
          let score = cand.category === td.category ? 10 : 0;
          if (Array.isArray(cand.popularTags)) {
            for (const t of cand.popularTags) {
              if (curTags.has(t.toLowerCase().trim())) score += 4;
            }
          }
          return { cand, rank: score + ((idx + idHash) % INITIAL_DISHES.length) / INITIAL_DISHES.length };
        })
        .sort((a, b) => b.rank - a.rank)
        .slice(0, 6)
        .map((item) => ({
          path: getRecipePath(item.cand),
          name: item.cand.vietnameseName || item.cand.name,
          calories: item.cand.calories,
          image: item.cand.image,
        }));
      fullArticleHtmlWrapper = buildRecipeSsrHtml({
        h1: pageH1,
        description: rec?.description || td.description || meta.description,
        dishName: rec?.dishName || td.vietnameseName || td.name,
        calories: rec?.calories || td.calories,
        categoryLabel: 'Món Ngon',
        imageUrl: absDishImg,
        imageAlt: meta.imageAlt || pageH1,
        ratingValue: ssrRating.ratingValue,
        reviewCount: String(ssrRating.reviewCount),
        prepTime: rec?.prepTime || '15 phút',
        cookTime: rec?.cookTime || '25 phút',
        difficulty: rec?.difficulty || 'Dễ',
        servings: rec?.servings || '3 - 4 người',
        ingredients: rec?.ingredients || [{ category: 'Nguyên liệu chính', items: [`${td.vietnameseName} tươi sạch`] }],
        steps: rec?.steps || [{ step: 1, title: 'Sơ chế & Chế biến', description: td.description }],
        chefSecret: rec?.chefSecret,
        recommendedSauce: rec?.recommendedSauce,
        relatedDishes,
      });
    }
  } else if (cleanPath === '/cach-nau-mon-ngon' || cleanPath === '/mon-ngon' || cleanPath === '/do-uong-an-vat' || cleanPath === '/vong-quay' || cleanPath === '/lich-an-theo-tuan' || cleanPath === '/thuc-don-moi-ngay' || cleanPath === '/am-thuc-vung-mien' || cleanPath === '/quan-ngon') {
    const matchedDishes = cleanPath === '/cach-nau-mon-ngon'
      ? INITIAL_DISHES
      : cleanPath === '/do-uong-an-vat'
      ? INITIAL_DISHES.filter((d) => d.category === 'an_vat' || d.category === 'do_uong').slice(0, 24)
      : cleanPath === '/mon-ngon'
      ? INITIAL_DISHES.filter((d) => d.category !== 'do_uong' && d.category !== 'an_vat').slice(0, 24)
      : INITIAL_DISHES.slice(0, 24);
    const cafeGuideLinks =
      cleanPath === '/quan-ngon' || cleanPath === '/do-uong-an-vat'
        ? [
            {
              href: '/goi-y-nhung-quan-cafe-gan-day-dep-dang-ghe-tai-hcm',
              label: 'Gợi Ý Những Quán Cafe Gần Đây - Đẹp Đáng Ghé Tại HCM',
              desc: 'Tổng hợp những quán cà phê không gian đẹp, view chill và dễ tìm nhất quanh khu vực TP.HCM.',
            },
            {
              href: '/review-cafe-quan-1-dep-chill',
              label: 'Review Cafe Quận 1 - 30 Quán Cà Phê Đẹp, Chill Và Đáng Ghé Nhất Sài Gòn',
              desc: 'Danh sách 30 quán cafe trung tâm Quận 1 nổi bật về thiết kế, góc chụp ảnh và đồ uống ngon.',
            },
            {
              href: '/top-quan-cafe-quan-3-dep-chill-va-dang-trai-nghiem',
              label: 'Top Quán Cafe Quận 3 Đẹp, Chill Và Đáng Trải Nghiệm',
              desc: 'Khám phá những quán cafe sân vườn, biệt thự cổ và không gian làm việc yên tĩnh tại Quận 3.',
            },
            {
              href: '/review-17-quan-cafe-phu-nhuan-dep-chill-hien-nay',
              label: 'Review 17 Quán Cafe Phú Nhuận Đẹp Chill Hiện Nay',
              desc: 'Tổng hợp các quán cafe sân vườn, workshop và rooftop ngắm hoàng hôn được yêu thích ở Phú Nhuận.',
            },
          ]
        : [];
    fullArticleHtmlWrapper = buildAppHubSsrHtml({
      path: cleanPath,
      breadcrumbName: pageH1,
      h1: pageH1,
      description: meta.description,
      imageUrl: absMetaImage,
      imageAlt: safeImageAlt,
      links: [
        ...cafeGuideLinks,
        ...matchedDishes.map((d) => ({ href: getRecipePath(d), label: `Cách làm ${d.vietnameseName}`, desc: d.description })),
      ],
    });
  } else {
    const matchedRegion = REGIONAL_CUISINES.find((r) => r.path === cleanPath);
    if (matchedRegion) {
      const regionDishList = INITIAL_DISHES.filter((d) => matchedRegion.dishIds.includes(d.id));
      fullArticleHtmlWrapper = buildAppHubSsrHtml({
        path: cleanPath,
        breadcrumbName: matchedRegion.name,
        h1: pageH1,
        description: matchedRegion.description,
        imageUrl: absMetaImage,
        imageAlt: safeImageAlt,
        parentBreadcrumb: { name: 'Ẩm Thực Vùng Miền', href: '/am-thuc-vung-mien' },
        highlights: [
          `Đặc trưng vị giác: ${matchedRegion.tasteProfile.join(' • ')}`,
          `Nguyên liệu biểu tượng: ${matchedRegion.iconicKeyIngredients.join(', ')}`,
          matchedRegion.highlightTip,
        ],
        links: regionDishList.map((d) => ({ href: getRecipePath(d), label: `Cách làm ${d.vietnameseName}`, desc: d.description })),
      });
    } else {
      const bp = customMatch || INITIAL_BLOG_POSTS.find(p => p.slug === slug || (p.id && p.id === slug));
      if (bp) {
        if (bp.title) pageH1 = bp.title;
        const curTokens = new Set(
          `${bp.slug || ''} ${bp.title || ''} ${(Array.isArray(bp.tags) ? bp.tags.join(' ') : '')}`
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .split(/[^a-z0-9]+/)
            .filter((w) => w.length >= 3 && !['mon', 'ngon', 'lam', 'cho', 'voi', 'cac', 'cach', 'nha', 'gia', 'dinh'].includes(w))
        );
        const activeList = getActiveMergedBlogPosts();
        const relatedCandidates = activeList
          .filter((cand) => cand.slug && cand.slug !== slug)
          .map((cand) => {
            const candText = `${cand.slug} ${cand.title}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            let score = cand.category && bp.category && cand.category === bp.category ? 2 : 0;
            for (const tok of curTokens) {
              if (candText.includes(tok)) score += 3;
            }
            return { cand, score };
          })
          .sort((a, b) => b.score - a.score)
          .slice(0, 6)
          .map((x) => ({ slug: x.cand.slug, title: x.cand.title, category: x.cand.category }));
        fullArticleHtmlWrapper = buildFullArticleSsrHtml(bp, relatedCandidates);
      }
    }
  }

  const pageDesc = meta.description || '';
  const isRecipeOrArticle = isRecipeRoute || meta.isArticle;
  const homeSrOnlyFooter = `<footer class="sr-only"><nav aria-label="Liên kết chân trang"><a href="/blog">Blog Ẩm Thực</a> <a href="/blog/quan-cafe">Quán Cafe</a> <a href="/blog/quan-an">Quán Ăn</a> <a href="/blog/quan-nhau">Quán Nhậu</a> <a href="/blog/goi-y-thuc-don">Gợi Ý Thực Đơn</a> <a href="/blog/bi-quyet-nau-an">Bí Quyết Nấu Ăn</a> <a href="/blog/meo-nha-bep">Mẹo Nhà Bếp</a> <a href="/blog/van-hoa-am-thuc">Văn Hóa Ẩm Thực</a> <a href="/blog/dinh-duong-suc-khoe">Dinh Dưỡng &amp; Sức Khỏe</a> <a href="/goi-y-nhung-quan-cafe-gan-day-dep-dang-ghe-tai-hcm">Gợi Ý Những Quán Cafe Gần Đây - Đẹp Đáng Ghé Tại HCM</a> <a href="/review-cafe-quan-1-dep-chill">Review Cafe Quận 1 - 30 Quán Cà Phê Đẹp, Chill Và Đáng Ghé Nhất Sài Gòn</a> <a href="/top-quan-cafe-quan-3-dep-chill-va-dang-trai-nghiem">Top Quán Cafe Quận 3 Đẹp, Chill Và Đáng Trải Nghiệm</a> <a href="/review-17-quan-cafe-phu-nhuan-dep-chill-hien-nay">Review 26 Quán Cafe Phú Nhuận Đẹp Chill Hiện Nay</a> <a href="/gioi-thieu">Giới Thiệu</a> <a href="/lien-he">Liên Hệ</a> <a href="/chinh-sach-bao-mat">Chính Sách Bảo Mật</a> <a href="/dieu-khoan-su-dung">Điều Khoản Sử Dụng</a> <a href="/chinh-sach-bien-tap">Chính Sách Biên Tập</a> <a href="https://www.facebook.com/homnayanmongigio/" rel="noopener noreferrer">Facebook</a> <a href="https://www.tiktok.com/@gocnhacuaduc" rel="noopener noreferrer">TikTok</a> <a href="https://www.pinterest.com/homnayangigio/" rel="noopener noreferrer">Pinterest</a> <a href="https://www.instagram.com/homnayangigio/" rel="noopener noreferrer">Instagram</a> <a href="https://zalo.me/0385522474" rel="noopener noreferrer">Zalo</a></nav><p>Liên hệ: <a href="mailto:tranduc474@gmail.com">tranduc474@gmail.com</a></p></footer>`;
  const crawlerHeader = fullArticleHtmlWrapper
    ? fullArticleHtmlWrapper
    : cleanPath === '/'
      ? `<header class="sr-only"><h1>${escapeXml(pageH1)}</h1><p>${escapeXml(pageDesc)}</p>${extraContent}</header>${homeSrOnlyFooter}`
      : `<header id="prerender-content" style="max-width: 56rem; margin: 2rem auto; padding: 0 1rem; font-family: 'Be Vietnam Pro', system-ui, sans-serif; color: #1c1917;"><h1 style="font-size: 1.75rem; font-weight: 800; line-height: 1.3; margin-bottom: 0.75rem; color: #0c0a09;">${escapeXml(pageH1)}</h1><p style="color: #57534e; font-size: 0.95rem; line-height: 1.6; margin-bottom: 1.25rem;">${escapeXml(pageDesc)}</p>${extraContent}</header>`;

  if (updatedHtml.includes('<div id="root">')) {
    updatedHtml = updatedHtml.replace(
      /<div id="root">[\s\S]*?<\/div>/,
      `<div id="root">\n      ${crawlerHeader}\n    </div>`
    );
  }

  return updatedHtml;
}

// API: Create or update a blog post
app.post("/api/admin/posts", async (req, res) => {
  try {
    const postData = req.body;
    if (!postData || !postData.title || !postData.slug) {
      return res.status(400).json({ success: false, message: "Tiêu đề và đường dẫn (slug) là bắt buộc" });
    }

    const customPosts = loadCustomBlogPosts();
    const cleanSlug = postData.slug.toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
    const oldSlug = (postData.oldSlug || postData.previousSlug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');

    // If slug was renamed in Admin, automatically set up 301 alias redirect so old links never 404
    if (oldSlug && oldSlug !== cleanSlug) {
      saveDynamicAlias(oldSlug, cleanSlug);
      try {
        const oldFile = path.join(process.cwd(), "dist", `${oldSlug}.html`);
        if (fs.existsSync(oldFile)) fs.unlinkSync(oldFile);
        const oldSubDir = path.join(process.cwd(), "dist", oldSlug);
        if (fs.existsSync(oldSubDir)) fs.rmSync(oldSubDir, { recursive: true, force: true });
      } catch {}
    }

    const existingIdx = customPosts.findIndex(
      (p) => p.slug === cleanSlug || p.id === cleanSlug || (oldSlug && (p.slug === oldSlug || p.id === oldSlug)) || (postData.id && p.id === postData.id)
    );

    const rawHtml = postData.htmlContent || (postData.content && /<[a-z][\s\S]*>/i.test(postData.content) && !postData.content.trim().startsWith('#') ? postData.content : "");

    // If coverImage is a base64 Data URI, automatically write it to /public/images/ and /dist/images/ so it loads fast on all devices
    let finalCoverImage = postData.coverImage || "/images/an-gi-cho-do-ngan.jpg";
    if (typeof finalCoverImage === "string" && finalCoverImage.startsWith("data:image/")) {
      try {
        const cleanBase64 = finalCoverImage.replace(/^data:image\/\w+;base64,/, "");
        const imgBuffer = Buffer.from(cleanBase64, "base64");
        const safeSlug = cleanSlug.replace(/[^a-z0-9_-]/g, "_").slice(0, 40);
        const fileName = `blog_${safeSlug}_${Date.now()}.jpg`;
        const pubImagesDir = path.join(process.cwd(), "public", "images");
        if (!fs.existsSync(pubImagesDir)) fs.mkdirSync(pubImagesDir, { recursive: true });
        const pubImgPath = path.join(pubImagesDir, fileName);
        fs.writeFileSync(pubImgPath, imgBuffer);

        const distImagesDir = path.join(process.cwd(), "dist", "images");
        if (fs.existsSync(path.join(process.cwd(), "dist"))) {
          if (!fs.existsSync(distImagesDir)) fs.mkdirSync(distImagesDir, { recursive: true });
          fs.writeFileSync(path.join(distImagesDir, fileName), imgBuffer);
        }
        finalCoverImage = `/images/${fileName}`;
      } catch (imgErr) {
        console.warn("Could not convert base64 coverImage to file:", imgErr);
      }
    }

    const existingPost = existingIdx >= 0 ? customPosts[existingIdx] : undefined;
    const nextRevision = Math.max(
      Number(postData.revision || 0),
      Number(existingPost?.revision || 0) + 1,
      1
    );

    const savedPost = {
      ...postData,
      coverImage: finalCoverImage,
      content: postData.content || "",
      htmlContent: rawHtml || undefined,
      id: cleanSlug,
      slug: cleanSlug,
      publishDate: postData.publishDate || new Date().toLocaleDateString("vi-VN", { day: '2-digit', month: '2-digit', year: 'numeric' }),
      updatedAt: postData.updatedAt || new Date().toISOString(),
      revision: nextRevision,
      adminSaved: true,
    };

    // If re-saving/creating, remove from deleted post blacklist
    removeDeletedPostSlug(cleanSlug);
    if (oldSlug) removeDeletedPostSlug(oldSlug);
    if (postData.id) removeDeletedPostSlug(postData.id);

    // Move newly created or edited post to the very top of customPosts so it appears first everywhere
    if (existingIdx >= 0) {
      customPosts.splice(existingIdx, 1);
    }
    customPosts.unshift(savedPost);

    saveCustomBlogPosts(customPosts);
    SEO_ROUTES_CONFIG = getAllSeoRoutes();
    addUrlToSitemap(cleanSlug);

    // Prerender static HTML files in dist/ if available
    try {
      const distIndex = path.join(process.cwd(), "dist", "index.html");
      if (fs.existsSync(distIndex)) {
        const baseHtml = fs.readFileSync(distIndex, "utf-8");
        // Update post HTML
        const seoHtml = injectSeoMeta(baseHtml, `/${cleanSlug}`);
        const distFile = path.join(process.cwd(), "dist", `${cleanSlug}.html`);
        fs.writeFileSync(distFile, seoHtml, "utf-8");
        const distSubDir = path.join(process.cwd(), "dist", cleanSlug);
        if (!fs.existsSync(distSubDir)) fs.mkdirSync(distSubDir, { recursive: true });
        fs.writeFileSync(path.join(distSubDir, "index.html"), seoHtml, "utf-8");

        // Update SPA shell index.html with fresh __INITIAL_CUSTOM_POSTS__
        const updatedIndex = injectSeoMeta(baseHtml, "/");
        fs.writeFileSync(distIndex, updatedIndex, "utf-8");

        // Update blog listing if present
        const blogFile = path.join(process.cwd(), "dist", "blog.html");
        if (fs.existsSync(blogFile)) {
          fs.writeFileSync(blogFile, injectSeoMeta(baseHtml, "/blog"), "utf-8");
        }
        const blogSub = path.join(process.cwd(), "dist", "blog", "index.html");
        if (fs.existsSync(blogSub)) {
          fs.writeFileSync(blogSub, injectSeoMeta(baseHtml, "/blog"), "utf-8");
        }

        // Update any aliases pointing to cleanSlug
        for (const [aliasKey, targetSlug] of Object.entries(BLOG_SLUG_ALIASES)) {
          if (targetSlug.toLowerCase() === cleanSlug) {
            const aliasHtml = injectSeoMeta(baseHtml, `/${aliasKey}`);
            const aliasFile = path.join(process.cwd(), "dist", `${aliasKey}.html`);
            fs.writeFileSync(aliasFile, aliasHtml, "utf-8");
            const aliasSub = path.join(process.cwd(), "dist", aliasKey);
            if (!fs.existsSync(aliasSub)) fs.mkdirSync(aliasSub, { recursive: true });
            fs.writeFileSync(path.join(aliasSub, "index.html"), aliasHtml, "utf-8");
          }
        }
      }
    } catch (ssgErr) {
      console.warn("Could not generate static post html:", ssgErr);
    }

    // Keep cachedFirestorePosts populated with the latest customPosts saved by saveCustomBlogPosts(customPosts) above
    cachedFirestorePosts = customPosts;
    lastFirestorePostsSyncTime = Date.now();

    // Persist to Firestore asynchronously in background so API responds in < 20ms
    (async () => {
      try {
        const db = await getServerFirestore();
        if (db) {
          const { doc, setDoc, deleteDoc } = await import("firebase/firestore");
          const docId = cleanSlug.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 120);
          await setDoc(doc(db, "posts", docId), {
            id: savedPost.id,
            slug: savedPost.slug,
            title: savedPost.title,
            excerpt: savedPost.excerpt || '',
            content: savedPost.content || '',
            htmlContent: savedPost.htmlContent || '',
            coverImage: savedPost.coverImage || '/images/an-gi-cho-do-ngan.jpg',
            category: savedPost.category || 'Gợi Ý Thực Đơn',
            tags: Array.isArray(savedPost.tags) ? savedPost.tags.join(', ') : (savedPost.tags || ''),
            authorName: savedPost.author?.name || 'Bếp Trưởng Hôm Nay Ăn Gì',
            authorRole: savedPost.author?.role || 'Chuyên gia Ẩm thực & Dinh dưỡng',
            authorAvatar: savedPost.author?.avatar || 'https://images.unsplash.com/photo-1577219491135-ce391730fb2c?w=120&auto=format&fit=crop&q=80',
            publishDate: savedPost.publishDate,
            readTime: savedPost.readTime || '5 phút đọc',
            featured: Boolean(savedPost.featured),
            updatedAt: savedPost.updatedAt,
            revision: savedPost.revision,
            adminSaved: true,
            seoTitle: String(savedPost.seoTitle || '').trim().slice(0, 200),
            seoDescription: String(savedPost.seoDescription || '').trim().slice(0, 350),
            focusKeyword: String(savedPost.focusKeyword || '').trim().slice(0, 120),
            noIndex: Boolean(savedPost.noIndex),
          });

          if (oldSlug && oldSlug !== cleanSlug) {
            const oldDocId = oldSlug.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 120);
            if (oldDocId !== docId) {
              await deleteDoc(doc(db, "posts", oldDocId)).catch(() => {});
              if (oldSlug !== oldDocId) {
                await deleteDoc(doc(db, "posts", oldSlug)).catch(() => {});
              }
            }
          }

          await deleteDoc(doc(db, "deleted_posts", docId)).catch(() => {});
          if (cleanSlug !== docId) {
            await deleteDoc(doc(db, "deleted_posts", cleanSlug)).catch(() => {});
          }

          await syncServerBlogManifestToFirestore(db).catch(() => {});
        }
      } catch (fbErr) {
        console.warn("Backend Firestore save warning:", fbErr);
      }
    })();

    cachedFirestoreDeleted = loadDeletedPostSlugs();
    lastFirestoreDeletedSyncTime = Date.now();
    cachedExpressBlogSync = null;

    return res.json({
      success: true,
      message: "Lưu bài viết thành công!",
      post: savedPost,
    });
  } catch (error: any) {
    console.error("Error saving blog post:", error);
    return res.status(500).json({ success: false, message: error?.message || "Lỗi lưu bài viết" });
  }
});

// API: Delete a custom blog post permanently
app.delete("/api/admin/posts/:slugOrId", async (req, res) => {
  try {
    const { slugOrId } = req.params;
    const cleanSlug = String(slugOrId).toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');

    // 1. Record in persistent deleted posts blacklist
    recordDeletedPostSlug(cleanSlug);
    if (slugOrId !== cleanSlug) {
      recordDeletedPostSlug(slugOrId);
    }

    // 2. Remove from custom_blog_posts.json
    const customPosts = loadCustomBlogPosts();
    const filtered = customPosts.filter((p) => {
      const pSlug = (p.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
      const pId = (p.id || '').toLowerCase().trim();
      return pSlug !== cleanSlug && pId !== cleanSlug && pSlug !== slugOrId && pId !== slugOrId;
    });
    saveCustomBlogPosts(filtered);

    // Keep server caches updated cleanly without wiping memory or scanning entire collection
    cachedFirestorePosts = filtered;
    lastFirestorePostsSyncTime = Date.now();
    cachedFirestoreDeleted = loadDeletedPostSlugs();
    lastFirestoreDeletedSyncTime = Date.now();
    cachedExpressBlogSync = null;

    // 3. Remove from Cloud Firestore (targeted deletes only — no collection scan)
    try {
      const db = await getServerFirestore();
      if (db) {
        const { doc, deleteDoc, setDoc } = await import("firebase/firestore");
        const docId1 = cleanSlug.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 120);

        // Persist deletion into Cloud Firestore deleted_posts FIRST (works even if read quota is reached)
        await setDoc(doc(db, "deleted_posts", docId1), {
          slugOrId: cleanSlug,
          deletedAt: new Date().toISOString(),
        }).catch(() => {});
        if (slugOrId !== cleanSlug) {
          const docId2 = slugOrId.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 120);
          await setDoc(doc(db, "deleted_posts", docId2), {
            slugOrId,
            deletedAt: new Date().toISOString(),
          }).catch(() => {});
        }

        await deleteDoc(doc(db, "posts", docId1)).catch(() => {});
        if (cleanSlug !== docId1) {
          await deleteDoc(doc(db, "posts", cleanSlug)).catch(() => {});
        }

        await syncServerBlogManifestToFirestore(db).catch(() => {});
      }
    } catch (fbErr) {
      console.warn("Backend Firestore delete warning:", fbErr);
    }

    // 4. Remove generated static files in dist/ if present
    try {
      const targets = [cleanSlug, slugOrId].filter(Boolean);
      for (const s of targets) {
        const distFile = path.join(process.cwd(), "dist", `${s}.html`);
        if (fs.existsSync(distFile)) fs.unlinkSync(distFile);
        const distSubDir = path.join(process.cwd(), "dist", s);
        if (fs.existsSync(distSubDir)) fs.rmSync(distSubDir, { recursive: true, force: true });
      }
    } catch {}

    // 5. Regenerate split sitemaps so deleted URL is removed immediately
    try {
      generateSplitSitemapsXml();
    } catch (smErr) {
      console.warn("Sitemap cleanup warning:", smErr);
    }

    return res.json({
      success: true,
      message: "Đã xóa bài viết thành công!",
    });
  } catch (error: any) {
    console.error("Error deleting blog post:", error);
    return res.status(500).json({ success: false, message: error?.message || "Lỗi xóa bài viết" });
  }
});

// API: Batch import & restore posts (Save Data & Auto-Heal Sync)
app.post("/api/admin/posts/import", (req, res) => {
  try {
    const { posts, overwrite } = req.body;
    if (!posts || !Array.isArray(posts)) {
      return res.status(400).json({ success: false, message: "Dữ liệu bài viết không hợp lệ" });
    }

    const BASELINE_SLUGS = new Set([
      "goi-y-thuc-don-hang-ngay-cho-gia-dinh",
      "100-nghin-nau-duoc-mon-gi-goi-y-bua-an-tiet-kiem",
      "an-gi-cho-do-ngan-goi-y-mon-ngon-doi-vi-de-an-cho-ca-nha",
      "an-gi-hom-nay-goi-y-mon-ngon-de-lam-cho-bua-com-moi-ngay",
      "ca-lam-mon-gi-ngon-goi-y-cac-mon-ca-de-lam",
      "cuoi-tuan-an-gi-nhung-bua-an-tan-huong-ngay-nghi",
      "mon-ngon-de-lam-goi-y-cac-mon-de-nau-cho-nguoi-moi-bat-dau",
      "thit-bo-lam-mon-gi-ngon-goi-y-mon-bo-de-lam-dam-da-cho-bua-com-gia-dinh",
      "thit-ga-nau-mon-gi-ngon",
      "thit-heo-lam-mon-gi-ngon",
      "toi-nay-an-gi-goi-y-bua-toi-ngon-de-lam-cho-ca-nha",
      "trua-nay-an-gi-goi-y-bua-trua-ngon-de-an-cho-moi-ngay",
      "trung-lam-mon-gi-ngon-goi-y-cac-mon-trung-de-lam-hao-com-cho-ca-nha",
    ]);

    const sanitizeImportedPost = (p: any) => {
      const cleanSlug = String(p.slug || p.id || "").toLowerCase().trim().replace(/^\//, "").replace(/\/$/, "");
      let finalCoverImage = p.coverImage || "/images/an-gi-cho-do-ngan.jpg";
      if (typeof finalCoverImage === "string" && finalCoverImage.startsWith("data:image/")) {
        try {
          const cleanBase64 = finalCoverImage.replace(/^data:image\/\w+;base64,/, "");
          const imgBuffer = Buffer.from(cleanBase64, "base64");
          const safeSlug = cleanSlug.replace(/[^a-z0-9_-]/g, "_").slice(0, 40);
          const fileName = `blog_${safeSlug}_${Date.now()}.jpg`;
          const pubImagesDir = path.join(process.cwd(), "public", "images");
          if (!fs.existsSync(pubImagesDir)) fs.mkdirSync(pubImagesDir, { recursive: true });
          fs.writeFileSync(path.join(pubImagesDir, fileName), imgBuffer);
          const distImagesDir = path.join(process.cwd(), "dist", "images");
          if (fs.existsSync(path.join(process.cwd(), "dist"))) {
            if (!fs.existsSync(distImagesDir)) fs.mkdirSync(distImagesDir, { recursive: true });
            fs.writeFileSync(path.join(distImagesDir, fileName), imgBuffer);
          }
          finalCoverImage = `/images/${fileName}`;
        } catch {}
      }
      const isCustomEdited = Boolean(p.adminSaved) || Number(p.revision || 0) > 0 || !BASELINE_SLUGS.has(cleanSlug);
      removeDeletedPostSlug(cleanSlug);
      return {
        ...p,
        id: cleanSlug,
        slug: cleanSlug,
        coverImage: finalCoverImage,
        adminSaved: isCustomEdited ? true : undefined,
        revision: isCustomEdited ? Math.max(Number(p.revision || 0), 1) : 0,
        updatedAt: p.updatedAt || new Date().toISOString(),
      };
    };

    let customPosts = loadCustomBlogPosts();
    const sanitizedIncoming = posts
      .filter((p) => p && (p.slug || p.id) && String(p.updatedAt || "").trim() !== "2026-11-20T09:00:00.000Z")
      .map(sanitizeImportedPost);

    if (overwrite) {
      customPosts = sanitizedIncoming;
    } else {
      const existingMap = new Map<string, any>();
      customPosts.forEach((p) => {
        const key = String(p.slug || p.id || "").toLowerCase().trim();
        if (key) existingMap.set(key, p);
      });
      sanitizedIncoming.forEach((p) => {
        const key = p.slug || p.id;
        if (!key) return;
        const oldSlug = String(p.oldSlug || p.previousSlug || "").toLowerCase().trim();
        if (oldSlug && oldSlug !== key) {
          existingMap.delete(oldSlug);
          saveDynamicAlias(oldSlug, key);
        }
        const existing = existingMap.get(key);
        if (existing) {
          const existRev = Number(existing.revision || (existing.adminSaved ? 1 : 0));
          const incRev = Number(p.revision || (p.adminSaved ? 1 : 0));
          if (incRev < existRev) return;
        }
        existingMap.set(key, p);
      });

      const allVals = Array.from(existingMap.values());
      const adminEdited = allVals.filter((p) => p.adminSaved || (p.revision && p.revision > 0));
      const baseline = allVals.filter((p) => !p.adminSaved && !(p.revision && p.revision > 0));
      adminEdited.sort((a, b) => {
        const tA = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
        const tB = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
        if (tB !== tA) return tB - tA;
        return Number(b.revision || 0) - Number(a.revision || 0);
      });
      customPosts = [...adminEdited, ...baseline];
    }

    saveCustomBlogPosts(customPosts);
    SEO_ROUTES_CONFIG = getAllSeoRoutes();
    generateFreshSitemapXml();

    // Update static SSR files in dist/ so all devices receive updated HTML & __INITIAL_CUSTOM_POSTS__
    try {
      const distIndex = path.join(process.cwd(), "dist", "index.html");
      if (fs.existsSync(distIndex)) {
        const baseHtml = fs.readFileSync(distIndex, "utf-8");
        fs.writeFileSync(distIndex, injectSeoMeta(baseHtml, "/"), "utf-8");
        const blogFile = path.join(process.cwd(), "dist", "blog.html");
        if (fs.existsSync(blogFile)) {
          fs.writeFileSync(blogFile, injectSeoMeta(baseHtml, "/blog"), "utf-8");
        }
        for (const p of sanitizedIncoming) {
          if (p.slug) {
            const seoHtml = injectSeoMeta(baseHtml, `/${p.slug}`);
            fs.writeFileSync(path.join(process.cwd(), "dist", `${p.slug}.html`), seoHtml, "utf-8");
            const subDir = path.join(process.cwd(), "dist", p.slug);
            if (!fs.existsSync(subDir)) fs.mkdirSync(subDir, { recursive: true });
            fs.writeFileSync(path.join(subDir, "index.html"), seoHtml, "utf-8");
          }
        }
      }
    } catch {}

    // Also persist newly imported adminSaved posts & 1-read manifest to Cloud Firestore in background
    (async () => {
      try {
        const db = await getServerFirestore();
        if (!db) return;
        const toCloud = sanitizedIncoming.filter((p) => p.adminSaved || (p.revision && p.revision > 0));
        const { doc, setDoc } = await import("firebase/firestore");
        for (const p of toCloud) {
          const docId = p.slug.replace(/[^a-zA-Z0-9_\-]/g, "-").slice(0, 120);
          await setDoc(doc(db, "posts", docId), {
            id: p.id,
            slug: p.slug,
            title: p.title || "",
            excerpt: p.excerpt || "",
            content: p.content || "",
            htmlContent: p.htmlContent || "",
            coverImage: p.coverImage || "/images/an-gi-cho-do-ngan.jpg",
            category: p.category || "Gợi Ý Thực Đơn",
            tags: Array.isArray(p.tags) ? p.tags.join(", ") : (p.tags || ""),
            authorName: p.author?.name || "Bếp Trưởng Hôm Nay Ăn Gì",
            authorRole: p.author?.role || "Chuyên gia Ẩm thực & Dinh dưỡng",
            authorAvatar: p.author?.avatar || "https://images.unsplash.com/photo-1577219491135-ce391730fb2c?w=120&auto=format&fit=crop&q=80",
            publishDate: p.publishDate || "",
            readTime: p.readTime || "5 phút đọc",
            featured: Boolean(p.featured),
            updatedAt: p.updatedAt,
            revision: Number(p.revision || 1),
            adminSaved: true,
            seoTitle: String(p.seoTitle || "").trim().slice(0, 200),
            seoDescription: String(p.seoDescription || "").trim().slice(0, 350),
            focusKeyword: String(p.focusKeyword || "").trim().slice(0, 120),
            noIndex: Boolean(p.noIndex),
          }).catch(() => {});
        }
        await syncServerBlogManifestToFirestore(db).catch(() => {});
      } catch {}
    })();

    cachedFirestorePosts = customPosts;
    lastFirestorePostsSyncTime = Date.now();
    cachedFirestoreDeleted = loadDeletedPostSlugs();
    lastFirestoreDeletedSyncTime = Date.now();
    cachedExpressBlogSync = null;

    return res.json({
      success: true,
      message: `Đã lưu & đồng bộ thành công ${customPosts.length} bài viết!`,
      totalPosts: customPosts.length,
      customPosts,
    });
  } catch (error: any) {
    console.error("Error importing blog posts:", error);
    return res.status(500).json({ success: false, message: error?.message || "Lỗi khi nhập dữ liệu bài viết" });
  }
});

// API: Upload image from client, optimize with sharp to 50KB-60KB, save to /public/images/
app.post("/api/admin/upload-image", async (req, res) => {
  try {
    const { data, filename } = req.body || {};
    if (!data) {
      return res.status(400).json({ success: false, message: "Vui lòng chọn tệp hình ảnh" });
    }

    const base64Data = data.includes("base64,") ? data.split("base64,").pop()! : data;
    const inputBuffer = Buffer.from(base64Data.trim(), "base64");

    const rawName = (filename || "mon-an").toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/[^a-z0-9_-]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");

    const finalName = `${rawName || "anh-mon-an"}-${Date.now()}.jpg`;
    const targetPath = path.join(process.cwd(), "public", "images", finalName);

    // Target size: 50 KB - 60 KB (51,200 - 61,440 bytes)
    const targetMin = 51200;
    const targetMax = 61440;

    // Step 1: Pre-scale image down to max width 680px once & flatten transparent PNG onto crisp white background
    const preScaledBuffer = await sharp(inputBuffer)
      .flatten({ background: { r: 255, g: 255, b: 255 } })
      .resize({ width: 680, withoutEnlargement: true })
      .jpeg({ quality: 85, progressive: true, chromaSubsampling: "4:2:0" })
      .toBuffer();

    let bestBuffer: Buffer | null = null;

    // Step 2: Binary search quality across widths [680, 640, 600, 560, 520]
    for (const w of [680, 640, 600, 560, 520]) {
      let lowQ = 40;
      let highQ = 94;

      while (lowQ <= highQ) {
        const midQ = Math.round((lowQ + highQ) / 2);
        const buf = await sharp(preScaledBuffer)
          .resize({ width: w, withoutEnlargement: true })
          .jpeg({
            quality: midQ,
            progressive: true,
            chromaSubsampling: "4:2:0",
          })
          .toBuffer();

        if (buf.length >= targetMin && buf.length <= targetMax) {
          bestBuffer = buf;
          break;
        }

        if (buf.length < targetMin) {
          if (!bestBuffer || buf.length > bestBuffer.length) {
            bestBuffer = buf;
          }
          lowQ = midQ + 1; // increase quality to increase file size
        } else {
          // buf.length > targetMax
          highQ = midQ - 1; // decrease quality to decrease file size
        }
      }

      if (bestBuffer && bestBuffer.length >= targetMin && bestBuffer.length <= targetMax) {
        break;
      }
    }

    if (!bestBuffer) {
      bestBuffer = preScaledBuffer;
    }

    const imagesDir = path.join(process.cwd(), "public", "images");
    if (!fs.existsSync(imagesDir)) fs.mkdirSync(imagesDir, { recursive: true });
    fs.writeFileSync(targetPath, bestBuffer);

    // Also persist to dist/images if dist directory exists
    const distTarget = path.join(process.cwd(), "dist", "images", finalName);
    if (fs.existsSync(path.join(process.cwd(), "dist"))) {
      const distImagesDir = path.join(process.cwd(), "dist", "images");
      if (!fs.existsSync(distImagesDir)) fs.mkdirSync(distImagesDir, { recursive: true });
      fs.writeFileSync(distTarget, bestBuffer);
    }

    const publicUrl = `/images/${finalName}`;
    console.log(`[Upload Image] Successfully saved ${publicUrl} (${bestBuffer.length} bytes, ${(bestBuffer.length / 1024).toFixed(1)} KB)`);
    return res.json({
      success: true,
      url: publicUrl,
      filename: finalName,
      size: bestBuffer.length,
      sizeKb: (bestBuffer.length / 1024).toFixed(1),
    });
  } catch (err: any) {
    console.error("Error uploading image:", err);
    return res.status(500).json({ success: false, message: err?.message || "Lỗi xử lý tải ảnh" });
  }
});

// API: Get list of all images available in /public/images/
app.get("/api/admin/images", (_req, res) => {
  try {
    const imagesDir = path.join(process.cwd(), "public", "images");
    if (!fs.existsSync(imagesDir)) {
      return res.json({ success: true, images: [] });
    }
    const files = fs.readdirSync(imagesDir);
    const validExts = [".jpg", ".jpeg", ".png", ".webp", ".svg"];
    const imageList = files
      .filter((f) => validExts.includes(path.extname(f).toLowerCase()) && !f.startsWith("."))
      .map((f) => {
        const filePath = path.join(imagesDir, f);
        const stats = fs.statSync(filePath);
        return {
          filename: f,
          url: `/images/${f}`,
          size: stats.size,
          sizeKb: (stats.size / 1024).toFixed(1),
          mtime: stats.mtimeMs,
        };
      })
      .sort((a, b) => b.mtime - a.mtime);

    return res.json({ success: true, count: imageList.length, images: imageList });
  } catch (err: any) {
    console.error("Error fetching images list:", err);
    return res.status(500).json({ success: false, message: "Lỗi đọc danh sách hình ảnh" });
  }
});

// API: Delete an uploaded image from /public/images/ and dist/images/
app.post("/api/admin/delete-image", (req, res) => {
  try {
    const { url, filename } = req.body || {};
    let targetFilename = filename;
    if (!targetFilename && url && typeof url === "string") {
      targetFilename = path.basename(url);
    }

    if (!targetFilename || typeof targetFilename !== "string") {
      return res.status(400).json({ success: false, message: "Tên tệp không hợp lệ" });
    }

    // Security check: prevent directory traversal
    const safeName = path.basename(targetFilename);
    if (!safeName || safeName.startsWith(".") || safeName.includes("/")) {
      return res.status(400).json({ success: false, message: "Tên tệp không hợp lệ" });
    }

    const publicPath = path.join(process.cwd(), "public", "images", safeName);
    const distPath = path.join(process.cwd(), "dist", "images", safeName);

    let deletedAny = false;
    if (fs.existsSync(publicPath)) {
      fs.unlinkSync(publicPath);
      deletedAny = true;
    }
    if (fs.existsSync(distPath)) {
      fs.unlinkSync(distPath);
      deletedAny = true;
    }

    console.log(`[Delete Image] Deleted image: ${safeName} (deletedAny: ${deletedAny})`);
    return res.json({ success: true, message: `Đã xóa ảnh ${safeName}`, filename: safeName });
  } catch (err: any) {
    console.error("Error deleting image:", err);
    return res.status(500).json({ success: false, message: err?.message || "Lỗi xóa hình ảnh" });
  }
});

async function startServer() {
  // 301 Permanent Redirects for SEO: clean flat URLs
  app.get([
    "/mon-ngon/lich-an-theo-tuan",
    "/mon-ngon/lich-an-theo-tuan/",
    "/len-lich-an",
    "/len-lich-an/",
    "/thuc-don-tuan",
    "/thuc-don-tuan/",
    "/meal-planner",
    "/meal-planner/",
  ], (_req, res) => {
    res.redirect(301, "/lich-an-theo-tuan");
  });

  app.get([
    "/kham-pha-am-thuc",
    "/kham-pha-am-thuc/",
    "/kham-pha-am-thuc/am-thuc-vung-mien",
    "/kham-pha-am-thuc/am-thuc-vung-mien/",
    "/kham-pha",
    "/kham-pha/",
    "/cam-nang",
    "/cam-nang/",
    "/cam-nang-am-thuc",
    "/cam-nang-am-thuc/",
  ], (_req, res) => {
    res.redirect(301, "/am-thuc-vung-mien");
  });

  // Regional cuisine subpaths redirects
  app.get([
    "/am-thuc-vung-mien/mien-bac",
    "/am-thuc-vung-mien/mien-bac/",
  ], (_req, res) => {
    res.redirect(301, "/am-thuc-mien-bac");
  });

  app.get([
    "/am-thuc-vung-mien/mien-trung",
    "/am-thuc-vung-mien/mien-trung/",
  ], (_req, res) => {
    res.redirect(301, "/am-thuc-mien-trung");
  });

  app.get([
    "/am-thuc-vung-mien/mien-nam",
    "/am-thuc-vung-mien/mien-nam/",
    "/am-thuc-mien-nam-sai-gon",
    "/am-thuc-mien-nam-sai-gon/",
  ], (_req, res) => {
    res.redirect(301, "/am-thuc-mien-nam");
  });

  app.get([
    "/am-thuc-vung-mien/mien-tay",
    "/am-thuc-vung-mien/mien-tay/",
    "/am-thuc-mien-tay-song-nuoc",
    "/am-thuc-mien-tay-song-nuoc/",
  ], (_req, res) => {
    res.redirect(301, "/am-thuc-mien-tay");
  });

  app.get([
    "/kham-pha-am-thuc/thuc-don-moi-ngay",
    "/kham-pha-am-thuc/thuc-don-moi-ngay/",
  ], (_req, res) => {
    res.redirect(301, "/thuc-don-moi-ngay");
  });

  app.get([
    "/kham-pha-am-thuc/cach-nau-mon-ngon",
    "/kham-pha-am-thuc/cach-nau-mon-ngon/",
  ], (_req, res) => {
    res.redirect(301, "/cach-nau-mon-ngon");
  });

  // Static SEO routes for Googlebot and search crawlers
  app.get("/robots.txt", (_req, res) => {
    const distFile = path.join(process.cwd(), "dist", "robots.txt");
    const pubFile = path.join(process.cwd(), "public", "robots.txt");
    const target = fs.existsSync(distFile) ? distFile : pubFile;
    if (fs.existsSync(target)) {
      res.type("text/plain").sendFile(target);
    } else {
      res.type("text/plain").send("User-agent: *\nAllow: /\nSitemap: https://angigio.com/sitemap.xml\n");
    }
  });

  app.get("/sitemap.xml", (_req, res) => {
    const { index } = generateSplitSitemapsXml();
    if (index) {
      res.type("application/xml; charset=utf-8").send(index);
    } else {
      res.status(404).send("Sitemap not found");
    }
  });

  app.get("/sitemap-pages.xml", (_req, res) => {
    const { pages } = generateSplitSitemapsXml();
    if (pages) {
      res.type("application/xml; charset=utf-8").send(pages);
    } else {
      res.status(404).send("Sitemap not found");
    }
  });

  app.get("/sitemap-recipes.xml", (_req, res) => {
    const { recipes } = generateSplitSitemapsXml();
    if (recipes) {
      res.type("application/xml; charset=utf-8").send(recipes);
    } else {
      res.status(404).send("Sitemap not found");
    }
  });

  app.get("/sitemap-blog.xml", (_req, res) => {
    const { blog } = generateSplitSitemapsXml();
    if (blog) {
      res.type("application/xml; charset=utf-8").send(blog);
    } else {
      res.status(404).send("Sitemap not found");
    }
  });

  const cachedExpressBlogImages = new Map<string, { buffer: Buffer; mimeType: string; ts: number }>();

  app.get("/api/blog-sync", async (req, res) => {
    const rawImgQuery = typeof req.query?.img === "string" ? req.query.img.trim() : "";
    if (rawImgQuery) {
      if (!/^[a-zA-Z0-9_-]{3,128}$/.test(rawImgQuery)) {
        return res.status(400).json({ error: "Invalid image ID" });
      }
      const cachedImg = cachedExpressBlogImages.get(rawImgQuery);
      if (cachedImg && Date.now() - cachedImg.ts < 10 * 60_000) {
        res.setHeader("Content-Type", cachedImg.mimeType);
        res.setHeader("Content-Length", String(cachedImg.buffer.length));
        res.setHeader("Cache-Control", "public, max-age=31536000, s-maxage=31536000, immutable");
        res.setHeader("X-Content-Type-Options", "nosniff");
        return res.status(200).send(cachedImg.buffer);
      }

      const configPath = path.join(process.cwd(), "firebase-applet-config.json");
      if (!fs.existsSync(configPath)) {
        return res.status(503).json({ error: "Firebase configuration missing" });
      }
      try {
        const cfg = JSON.parse(fs.readFileSync(configPath, "utf-8"));
        const imgController = new AbortController();
        const imgTimer = setTimeout(() => imgController.abort(), 5000);
        try {
          const imgUrl = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents/blog_images/${encodeURIComponent(rawImgQuery)}?key=${encodeURIComponent(cfg.apiKey)}`;
          const upstream = await fetch(imgUrl, { signal: imgController.signal });
          if (upstream.status === 404) {
            res.setHeader("Cache-Control", "public, max-age=60, s-maxage=60");
            return res.status(404).send("Image not found");
          }
          if (!upstream.ok) {
            return res.status(502).send("Upstream error");
          }
          const docJson: any = await upstream.json();
          const fields = docJson?.fields || {};
          const dataBase64 = typeof fields.dataBase64?.stringValue === "string" ? fields.dataBase64.stringValue : "";
          const rawMime = typeof fields.mimeType?.stringValue === "string" ? fields.mimeType.stringValue : "image/jpeg";
          const mimeType =
            rawMime === "image/png" || rawMime === "image/webp" || rawMime === "image/jpeg"
              ? rawMime
              : "image/jpeg";
          if (!dataBase64) {
            return res.status(404).send("Image data missing");
          }
          const buf = Buffer.from(dataBase64, "base64");
          if (cachedExpressBlogImages.size >= 100) {
            const firstKey = cachedExpressBlogImages.keys().next().value;
            if (firstKey) cachedExpressBlogImages.delete(firstKey);
          }
          cachedExpressBlogImages.set(rawImgQuery, { buffer: buf, mimeType, ts: Date.now() });
          res.setHeader("Content-Type", mimeType);
          res.setHeader("Content-Length", String(buf.length));
          res.setHeader("Cache-Control", "public, max-age=31536000, s-maxage=31536000, immutable");
          res.setHeader("X-Content-Type-Options", "nosniff");
          return res.status(200).send(buf);
        } finally {
          clearTimeout(imgTimer);
        }
      } catch {
        return res.status(500).send("Failed to fetch image");
      }
    }

    const now = Date.now();
    if (cachedExpressBlogSync && now - cachedExpressBlogSync.ts < cachedExpressBlogSync.ttlMs) {
      const cacheHeader = cachedExpressBlogSync.payload?.quotaLimited
        ? "public, max-age=60, s-maxage=300, stale-while-revalidate=600"
        : "public, max-age=60, s-maxage=900, stale-while-revalidate=1800";
      res.setHeader("Cache-Control", cacheHeader);
      return res.json(cachedExpressBlogSync.payload);
    }

    const configPath = path.join(process.cwd(), "firebase-applet-config.json");
    if (!fs.existsSync(configPath)) {
      res.setHeader("Cache-Control", "public, max-age=60, s-maxage=300");
      return res.json({ exists: false, posts: [], deletedSlugs: [] });
    }

    try {
      const cfg = JSON.parse(fs.readFileSync(configPath, "utf-8"));
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      try {
        const url = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents/meta/blog_sync?key=${encodeURIComponent(cfg.apiKey)}`;
        const upstream = await fetch(url, { signal: controller.signal });

        if (upstream.status === 429 || upstream.status === 403) {
          const payload = { exists: false, quotaLimited: true, posts: [], deletedSlugs: [] };
          cachedExpressBlogSync = { ts: now, ttlMs: 5 * 60_000, payload };
          res.setHeader("Cache-Control", "public, max-age=60, s-maxage=300, stale-while-revalidate=600");
          return res.json(payload);
        }

        if (!upstream.ok) {
          const payload = { exists: false, posts: [], deletedSlugs: [] };
          cachedExpressBlogSync = { ts: now, ttlMs: 5 * 60_000, payload };
          res.setHeader("Cache-Control", "public, max-age=30, s-maxage=120");
          return res.json(payload);
        }

        const docJson: any = await upstream.json();
        const decodeFsVal = (val: any): any => {
          if (!val || typeof val !== "object") return undefined;
          if ("stringValue" in val) return val.stringValue;
          if ("booleanValue" in val) return Boolean(val.booleanValue);
          if ("integerValue" in val) return Number(val.integerValue);
          if ("doubleValue" in val) return Number(val.doubleValue);
          if ("timestampValue" in val) return val.timestampValue;
          if ("nullValue" in val) return null;
          if ("arrayValue" in val) {
            const arr = Array.isArray(val.arrayValue?.values) ? val.arrayValue.values : [];
            return arr.map(decodeFsVal);
          }
          if ("mapValue" in val) {
            const out: Record<string, any> = {};
            const fields = val.mapValue?.fields || {};
            for (const [k, v] of Object.entries(fields)) {
              out[k] = decodeFsVal(v);
            }
            return out;
          }
          return undefined;
        };

        const fields = docJson?.fields || {};
        const rawDeleted = decodeFsVal(fields.deletedSlugs);
        const rawPosts = decodeFsVal(fields.posts);
        const version = Number(decodeFsVal(fields.version) || 0);
        const updatedAt = String(decodeFsVal(fields.updatedAt) || "");
        const deletedSlugs: string[] = Array.isArray(rawDeleted)
          ? Array.from(
              new Set(
                rawDeleted
                  .map((s: any) => String(s || "").toLowerCase().trim().replace(/^\//, "").replace(/\/$/, ""))
                  .filter(Boolean)
              )
            )
          : [];
        const posts = Array.isArray(rawPosts) ? rawPosts.filter((p: any) => p && typeof p === "object") : [];

        const payload = { exists: true, version, updatedAt, deletedSlugs, posts };
        cachedExpressBlogSync = { ts: now, ttlMs: 15 * 60_000, payload };
        res.setHeader("Cache-Control", "public, max-age=60, s-maxage=900, stale-while-revalidate=1800");
        return res.json(payload);
      } finally {
        clearTimeout(timer);
      }
    } catch {
      res.setHeader("Cache-Control", "public, max-age=30, s-maxage=180");
      return res.json({ exists: false, posts: [], deletedSlugs: [] });
    }
  });

  // Microsoft Bing Webmaster Tools XML verification
  app.get(["/BingSiteAuth.xml", "/bingsiteauth.xml"], (_req, res) => {
    const distFile = path.join(process.cwd(), "dist", "BingSiteAuth.xml");
    const pubFile = path.join(process.cwd(), "public", "BingSiteAuth.xml");
    const target = fs.existsSync(distFile) ? distFile : pubFile;
    if (fs.existsSync(target)) {
      res.type("application/xml").sendFile(target);
    } else {
      res.type("application/xml").send(`<?xml version="1.0"?>\n<users>\n\t<user>149C7981B16C035B95D859D5F31A28BC</user>\n</users>`);
    }
  });

  // IndexNow domain verification key file & authenticated submission API
  app.get("/ce0d7a94729144969b522dacce411a38.txt", (_req, res) => {
    const distFile = path.join(process.cwd(), "dist", "ce0d7a94729144969b522dacce411a38.txt");
    const pubFile = path.join(process.cwd(), "public", "ce0d7a94729144969b522dacce411a38.txt");
    const target = fs.existsSync(distFile) ? distFile : pubFile;
    if (fs.existsSync(target)) {
      res.type("text/plain; charset=utf-8").sendFile(target);
    } else {
      res.type("text/plain; charset=utf-8").send("ce0d7a94729144969b522dacce411a38");
    }
  });

  app.get("/llms.txt", (_req, res) => {
    const distFile = path.join(process.cwd(), "dist", "llms.txt");
    const pubFile = path.join(process.cwd(), "public", "llms.txt");
    const target = fs.existsSync(distFile) ? distFile : pubFile;
    if (fs.existsSync(target)) {
      res.setHeader("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");
      res.type("text/plain; charset=utf-8").sendFile(target);
    } else {
      res.status(404).type("text/plain; charset=utf-8").send("Not Found");
    }
  });

  app.all("/api/indexnow", (req, res) => {
    return indexNowHandler(req, res);
  });

  // Universal 301 Permanent Redirect middleware for recipe aliases and non-canonical recipe URLs
  app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    const rawPath = req.path.replace(/\/$/, ""); // strip trailing slash
    const cleanPath = rawPath.replace(/^\//, "");
    if (!cleanPath || cleanPath.includes(".") || cleanPath.startsWith("api/") || cleanPath.startsWith("assets/")) {
      return next();
    }
    
    // Check if cleanPath is an alias or uncanonical slug
    const targetDishId = RECIPE_SLUG_ALIASES[cleanPath];
    if (targetDishId) {
      const canonicalSlug = CUSTOM_RECIPE_SLUGS[targetDishId] || `cach-nau-${targetDishId}`;
      const canonicalPath = `/${canonicalSlug}`;
      if (rawPath !== canonicalPath) {
        return res.redirect(301, canonicalPath);
      }
    }
    next();
  });

  // 410 Gone for permanently removed legacy URLs from a prior domain owner
  app.use(["/huong-dan-cach-lam", "/huong-dan-cach-lam/*"], (_req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.setHeader("Cache-Control", "public, s-maxage=86400, stale-while-revalidate=604800");
    return res.status(410).send(
      `<!doctype html><html lang="vi"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><meta name="robots" content="noindex, nofollow" /><title>410 Gone — Nội dung đã bị gỡ vĩnh viễn | Hôm Nay Ăn Gì</title></head><body style="margin:0;background:#fffbf5;color:#1c1917;font-family:system-ui,-apple-system,sans-serif;"><main style="max-width:42rem;margin:5rem auto;padding:0 1.25rem;text-align:center;"><h1 style="font-size:1.875rem;font-weight:800;margin-bottom:0.75rem;">410 — Nội dung không còn tồn tại</h1><p style="color:#57534e;line-height:1.6;margin-bottom:1.5rem;">Đường dẫn này thuộc hệ thống cũ và đã bị gỡ bỏ vĩnh viễn.</p><p><a href="/" style="color:#ea580c;font-weight:600;text-decoration:none;">Về trang chủ Hôm Nay Ăn Gì</a> &bull; <a href="/blog" style="color:#ea580c;font-weight:600;text-decoration:none;">Xem Blog Ẩm Thực</a></p></main></body></html>`
    );
  });

  // 301 Permanent Redirect for legacy nested recipe URLs to international clean root URLs (/cach-nau-mon-ngon/:slug -> /:slug)
  app.get("/cach-nau-mon-ngon/:slug", (req, res) => {
    const slug = req.params.slug;
    if (slug) {
      return res.redirect(301, `/${slug}`);
    }
    return res.redirect(301, "/cach-nau-mon-ngon");
  });

  // Serve SEO category hubs under /blog/:slug (HTTP 200), while keeping 301 Permanent Redirect for legacy /blog/:postSlug -> /:postSlug
  app.get("/blog/:slug", (req, res, next) => {
    const rawSlug = req.params.slug;
    if (rawSlug) {
      const cleanSlug = rawSlug.replace(/^\/?blog\//, "").replace(/^\//, "").replace(/\/$/, "");
      if (getBlogCategoryBySlug(cleanSlug)) {
        return next();
      }
      const canonicalSlug = BLOG_SLUG_ALIASES[cleanSlug] || cleanSlug;
      return res.redirect(301, `/${canonicalSlug}`);
    }
    return res.redirect(301, "/blog");
  });

  // 301 Permanent Redirect for ga ran han quoc recipe aliases requested by user
  app.get([
    "/cach-lam-ga-ran-han-quoc-vang-gion-rum-thom-ngon-bat-bai",
    "/cach-lam-ga-ran-han-quoc-vang-gion-rum-thom-ngon-bat-bai/",
    "/cach-lam-ga-ran-han-quoc-vang-gion-rum-thom-ngon",
    "/cach-lam-ga-ran-han-quoc-vang-gion-rum-thom-ngon/",
    "/cach-lam-ga-ran-han-quoc",
    "/cach-lam-ga-ran-han-quoc/",
    "/cach-nau-ga-ran-han-quoc",
    "/cach-nau-ga-ran-han-quoc/",
    "/cach-nau-ga-ran-gion-cay",
    "/cach-nau-ga-ran-gion-cay/",
    "/cach-nau-ga-ran",
    "/cach-nau-ga-ran/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-ga-ran-han-quoc-gion-cay");
  });

  // 301 Permanent Redirect for doi sun nuong recipe aliases requested by user
  app.get([
    "/cach-lam-doi-sun-nuong-da-gion-thit-mem-thom-lung-khoi-than",
    "/cach-lam-doi-sun-nuong-da-gion-thit-mem-thom-lung-khoi-than/",
    "/cach-lam-doi-sun-nuong-da-gion-thit-mem",
    "/cach-lam-doi-sun-nuong-da-gion-thit-mem/",
    "/cach-lam-doi-sun-nuong-da-gion",
    "/cach-lam-doi-sun-nuong-da-gion/",
    "/cach-nau-doi-sun-nuong-than-hoa",
    "/cach-nau-doi-sun-nuong-than-hoa/",
    "/cach-nau-doi-sun-nuong",
    "/cach-nau-doi-sun-nuong/",
    "/cach-lam-doi-sun-nuong",
    "/cach-lam-doi-sun-nuong/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-doi-sun-nuong-than-hoa");
  });

  // 301 Permanent Redirect for chim cut quay recipe aliases requested by user
  app.get([
    "/cach-lam-chim-cut-quay-da-gion-thit-mem-thom-lung-khoi-than",
    "/cach-lam-chim-cut-quay-da-gion-thit-mem-thom-lung-khoi-than/",
    "/cach-lam-chim-cut-quay-da-gion-thit-mem",
    "/cach-lam-chim-cut-quay-da-gion-thit-mem/",
    "/cach-lam-chim-cut-quay-da-gion",
    "/cach-lam-chim-cut-quay-da-gion/",
    "/cach-nau-chim-cut-quay-da-gion-la-mac-mat",
    "/cach-nau-chim-cut-quay-da-gion-la-mac-mat/",
    "/cach-nau-chim-cut-quay-la-mac-mat",
    "/cach-nau-chim-cut-quay-la-mac-mat/",
    "/cach-nau-chim-cut-quay",
    "/cach-nau-chim-cut-quay/",
    "/cach-lam-chim-cut-quay-la-mac-mat",
    "/cach-lam-chim-cut-quay-la-mac-mat/",
    "/cach-lam-chim-cut-quay",
    "/cach-lam-chim-cut-quay/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-chim-cut-quay-da-gion-la-mac-mat");
  });

  // 301 Permanent Redirect for bo bit tet recipe aliases requested by user
  app.get([
    "/cach-nau-bo-bit-tet-thom-ngon-chuan-vi-gia-dinh",
    "/cach-nau-bo-bit-tet-thom-ngon-chuan-vi-gia-dinh/",
    "/cach-lam-bo-bit-tet-thom-ngon-chuan-vi-gia-dinh",
    "/cach-lam-bo-bit-tet-thom-ngon-chuan-vi-gia-dinh/",
    "/cach-lam-bo-bit-tet-sot-tieu-chuan-vi",
    "/cach-lam-bo-bit-tet-sot-tieu-chuan-vi/",
    "/cach-nau-bo-bit-tet-sot-tieu-chuan-vi",
    "/cach-nau-bo-bit-tet-sot-tieu-chuan-vi/",
    "/cach-nau-bo-bit-tet-sot-tieu",
    "/cach-nau-bo-bit-tet-sot-tieu/",
    "/cach-nau-bo-bit-tet",
    "/cach-nau-bo-bit-tet/",
    "/cach-lam-bo-bit-tet",
    "/cach-lam-bo-bit-tet/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-bo-bit-tet-sot-tieu");
  });

  // 301 Permanent Redirect for bo nuong tang trung muoi recipe aliases requested by user
  app.get([
    "/cach-lam-bo-nuong-tang-trung-muoi-da-gion-thit-mem-thom-lung-khoi-than",
    "/cach-lam-bo-nuong-tang-trung-muoi-da-gion-thit-mem-thom-lung-khoi-than/",
    "/cach-lam-bo-nuong-tang-trung-muoi-da-gion-thit-mem",
    "/cach-lam-bo-nuong-tang-trung-muoi-da-gion-thit-mem/",
    "/cach-nau-bo-nuong-tang-trung-muoi-da-gion-thit-mem",
    "/cach-nau-bo-nuong-tang-trung-muoi-da-gion-thit-mem/",
    "/cach-nau-bo-nuong-tang-trung-muoi",
    "/cach-nau-bo-nuong-tang-trung-muoi/",
    "/cach-lam-bo-nuong-tang-sot-trung-muoi",
    "/cach-lam-bo-nuong-tang-sot-trung-muoi/",
    "/cach-nau-bo-nuong-tang-sot-trung-muoi",
    "/cach-nau-bo-nuong-tang-sot-trung-muoi/",
    "/cach-lam-bo-nuong-tang",
    "/cach-lam-bo-nuong-tang/",
    "/cach-nau-bo-nuong-tang",
    "/cach-nau-bo-nuong-tang/",
    "/bo-nuong-tang",
    "/bo-nuong-tang/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-bo-nuong-tang-trung-muoi");
  });

  // 301 Permanent Redirect for hau nuong recipe aliases requested by user
  app.get([
    "/cach-lam-hau-nuong-mo-hanh-pho-mai-da-gion-thit-mem-thom-lung-khoi-than",
    "/cach-lam-hau-nuong-mo-hanh-pho-mai-da-gion-thit-mem-thom-lung-khoi-than/",
    "/cach-lam-hau-nuong-mo-hanh-pho-mai-da-gion-thit-mem",
    "/cach-lam-hau-nuong-mo-hanh-pho-mai-da-gion-thit-mem/",
    "/cach-nau-hau-nuong-mo-hanh-pho-mai-da-gion-thit-mem",
    "/cach-nau-hau-nuong-mo-hanh-pho-mai-da-gion-thit-mem/",
    "/cach-nau-hau-nuong-mo-hanh-pho-mai",
    "/cach-nau-hau-nuong-mo-hanh-pho-mai/",
    "/cach-lam-hau-nuong-mo-hanh",
    "/cach-lam-hau-nuong-mo-hanh/",
    "/cach-nau-hau-nuong-mo-hanh",
    "/cach-nau-hau-nuong-mo-hanh/",
    "/cach-lam-hau-nuong-pho-mai",
    "/cach-lam-hau-nuong-pho-mai/",
    "/cach-nau-hau-nuong-pho-mai",
    "/cach-nau-hau-nuong-pho-mai/",
    "/cach-lam-hau-nuong",
    "/cach-lam-hau-nuong/",
    "/cach-nau-hau-nuong",
    "/cach-nau-hau-nuong/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-hau-nuong-mo-hanh-pho-mai");
  });

  // 301 Permanent Redirect for squid recipe alias requested by user
  app.get([
    "/cach-nau-muc-mot-nang-nuong-sa-te",
    "/cach-nau-muc-mot-nang-nuong-sa-te/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-muc-mot-nang-nuong-sa-te");
  });

  // 301 Permanent Redirect for heo quay banh hoi recipe alias requested by user
  app.get([
    "/cach-nau-heo-quay-banh-hoi",
    "/cach-nau-heo-quay-banh-hoi/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-heo-quay-banh-hoi");
  });

  // 301 Permanent Redirect for bun ca ngu phu yen alias to canonical cach-nau-bun-ca-ngu
  app.get([
    "/cach-nau-bun-ca-ngu-phu-yen",
    "/cach-nau-bun-ca-ngu-phu-yen/",
    "/cach-lam-bun-ca-ngu-phu-yen",
    "/cach-lam-bun-ca-ngu-phu-yen/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-nau-bun-ca-ngu");
  });

  // 301 Permanent Redirect for be thui recipe alias requested by user
  app.get([
    "/cach-nau-be-thui",
    "/cach-nau-be-thui/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-be-thui");
  });

  // 301 Permanent Redirect for banh dap mam nem recipe alias requested by user
  app.get([
    "/cach-nau-banh-dap-mam-nem",
    "/cach-nau-banh-dap-mam-nem/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-banh-dap-mam-nem");
  });

  // 301 Permanent Redirect for banh beo recipe alias requested by user
  app.get([
    "/cach-nau-banh-beo",
    "/cach-nau-banh-beo/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-banh-beo");
  });

  // 301 Permanent Redirect for nem lui nuong cuon (single-hop to canonical)
  app.get([
    "/cach-nau-nem-lui-nuong-cuon",
    "/cach-nau-nem-lui-nuong-cuon/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-nem-lui-hue");
  });

  // 301 Permanent Redirect for nem nuong nha trang cuon banh trang
  app.get([
    "/cach-nau-nem-nuong-nha-trang-cuon",
    "/cach-nau-nem-nuong-nha-trang-cuon/",
    "/cach-lam-nem-nuong-nha-trang-cuon",
    "/cach-lam-nem-nuong-nha-trang-cuon/",
    "/cach-nau-nem-nuong-nha-trang",
    "/cach-nau-nem-nuong-nha-trang/",
    "/cach-lam-nem-nuong-nha-trang",
    "/cach-lam-nem-nuong-nha-trang/",
    "/cach-nau-nem-nuong-nha-trang-cuon-banh-trang",
    "/cach-nau-nem-nuong-nha-trang-cuon-banh-trang/",
    "/nem-nuong-nha-trang",
    "/nem-nuong-nha-trang/",
    "/nem-nuong-nha-trang-cuon",
    "/nem-nuong-nha-trang-cuon/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-nem-nuong-nha-trang-cuon-banh-trang");
  });

  // 301 Permanent Redirect for pizza 4 loai pho mai
  app.get([
    "/cach-nau-pizza-4-cheese",
    "/cach-nau-pizza-4-cheese/",
    "/cach-lam-pizza-4-cheese",
    "/cach-lam-pizza-4-cheese/",
    "/pizza-4-cheese",
    "/pizza-4-cheese/",
    "/cach-nau-pizza-4-loai-pho-mai",
    "/cach-nau-pizza-4-loai-pho-mai/",
    "/pizza-4-loai-pho-mai",
    "/pizza-4-loai-pho-mai/",
    "/cach-lam-pizza-bon-loai-pho-mai",
    "/cach-lam-pizza-bon-loai-pho-mai/",
    "/cach-nau-pizza-bon-loai-pho-mai",
    "/cach-nau-pizza-bon-loai-pho-mai/",
    "/pizza-quattro-formaggi",
    "/pizza-quattro-formaggi/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-pizza-4-loai-pho-mai");
  });

  // 301 Permanent Redirect for pizza hawaiian
  app.get([
    "/cach-nau-pizza-hawaiian",
    "/cach-nau-pizza-hawaiian/",
    "/cach-lam-pizza-hawaiian",
    "/cach-lam-pizza-hawaiian/",
    "/cach-nau-pizza-hawaiian-thom-ngon",
    "/cach-nau-pizza-hawaiian-thom-ngon/",
    "/pizza-hawaiian",
    "/pizza-hawaiian/",
    "/cach-nau-pizza-hawaiian-thom-ngon-chuan-vi-gia-dinh",
    "/cach-nau-pizza-hawaiian-thom-ngon-chuan-vi-gia-dinh/",
    "/cach-lam-pizza-hawaiian-thom-ngon-chuan-vi-gia-dinh",
    "/cach-lam-pizza-hawaiian-thom-ngon-chuan-vi-gia-dinh/",
    "/pizza-thit-nguoi-dua",
    "/pizza-thit-nguoi-dua/",
    "/cach-lam-pizza-thit-nguoi-dua",
    "/cach-lam-pizza-thit-nguoi-dua/",
    "/cach-nau-pizza-thit-nguoi-dua",
    "/cach-nau-pizza-thit-nguoi-dua/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-pizza-hawaiian-thom-ngon");
  });

  // 301 Permanent Redirect for pizza ga nam bbq
  app.get([
    "/cach-nau-pizza-ga-nam-bbq",
    "/cach-nau-pizza-ga-nam-bbq/",
    "/pizza-ga-nam-bbq",
    "/pizza-ga-nam-bbq/",
    "/cach-lam-pizza-ga-nam-bbq-sieu-ngon",
    "/cach-lam-pizza-ga-nam-bbq-sieu-ngon/",
    "/cach-nau-pizza-ga-nam-bbq-thom-ngon-chuan-vi-gia-dinh",
    "/cach-nau-pizza-ga-nam-bbq-thom-ngon-chuan-vi-gia-dinh/",
    "/pizza-ga-nuong-bbq",
    "/pizza-ga-nuong-bbq/",
    "/cach-lam-pizza-ga-nuong-bbq",
    "/cach-lam-pizza-ga-nuong-bbq/",
    "/cach-nau-pizza-ga-nuong-bbq",
    "/cach-nau-pizza-ga-nuong-bbq/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-pizza-ga-nam-bbq");
  });

  // 301 Permanent Redirect for mi y sot bo bam
  app.get([
    "/cach-nau-mi-y-bolognese",
    "/cach-nau-mi-y-bolognese/",
    "/cach-lam-mi-y-bolognese",
    "/cach-lam-mi-y-bolognese/",
    "/mi-y-bolognese",
    "/mi-y-bolognese/",
    "/cach-nau-mi-y-sot-bo-bam-sieu-ngon-tai-nha",
    "/cach-nau-mi-y-sot-bo-bam-sieu-ngon-tai-nha/",
    "/mi-y-bo-bam",
    "/mi-y-bo-bam/",
    "/cach-nau-mi-y-bo-bam",
    "/cach-nau-mi-y-bo-bam/",
    "/cach-lam-mi-y-bo-bam",
    "/cach-lam-mi-y-bo-bam/",
    "/mi-y-sot-bo-bam",
    "/mi-y-sot-bo-bam/",
    "/cach-nau-mi-y-sot-bo-bam",
    "/cach-nau-mi-y-sot-bo-bam/",
    "/cach-lam-mi-y-sot-bo-bam",
    "/cach-lam-mi-y-sot-bo-bam/",
    "/cach-nau-mi-y-bo-bam-nuoc-dung-thanh-ngot-chuan-vi-gia-dinh",
    "/cach-nau-mi-y-bo-bam-nuoc-dung-thanh-ngot-chuan-vi-gia-dinh/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-mi-y-sot-bo-bam-sieu-ngon-tai-nha");
  });

  // 301 Permanent Redirect for mi y carbonara
  app.get([
    "/cach-nau-mi-y-carbonara",
    "/cach-nau-mi-y-carbonara/",
    "/cach-lam-mi-y-carbonara",
    "/cach-lam-mi-y-carbonara/",
    "/mi-y-carbonara",
    "/mi-y-carbonara/",
    "/cach-nau-mi-y-carbonara-hap-dan",
    "/cach-nau-mi-y-carbonara-hap-dan/",
    "/cach-lam-mi-y-carbonara-hap-dan-tai-nha",
    "/cach-lam-mi-y-carbonara-hap-dan-tai-nha/",
    "/cach-nau-mi-y-carbonara-hap-dan-tai-nha",
    "/cach-nau-mi-y-carbonara-hap-dan-tai-nha/",
    "/mi-y-sot-kem-carbonara",
    "/mi-y-sot-kem-carbonara/",
    "/cach-nau-mi-y-sot-kem-carbonara",
    "/cach-nau-mi-y-sot-kem-carbonara/",
    "/cach-lam-mi-y-sot-kem-carbonara",
    "/cach-lam-mi-y-sot-kem-carbonara/",
    "/cach-nau-mi-y-carbonara-nuoc-dung-thanh-ngot-chuan-vi-gia-dinh",
    "/cach-nau-mi-y-carbonara-nuoc-dung-thanh-ngot-chuan-vi-gia-dinh/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-mi-y-carbonara-hap-dan");
  });

  // 301 Permanent Redirect for mi y aglio olio
  app.get([
    "/cach-nau-mi-y-aglio-olio",
    "/cach-nau-mi-y-aglio-olio/",
    "/mi-y-aglio-olio",
    "/mi-y-aglio-olio/",
    "/cach-lam-mi-y-aglio-olio-sieu-ngon-tai-nha",
    "/cach-lam-mi-y-aglio-olio-sieu-ngon-tai-nha/",
    "/cach-nau-mi-y-aglio-olio-sieu-ngon-tai-nha",
    "/cach-nau-mi-y-aglio-olio-sieu-ngon-tai-nha/",
    "/mi-y-tom-toi-ot",
    "/mi-y-tom-toi-ot/",
    "/cach-lam-mi-y-tom-toi-ot",
    "/cach-lam-mi-y-tom-toi-ot/",
    "/cach-nau-mi-y-tom-toi-ot",
    "/cach-nau-mi-y-tom-toi-ot/",
    "/cach-nau-mi-y-aglio-olio-nuoc-dung-thanh-ngot-chuan-vi-gia-dinh",
    "/cach-nau-mi-y-aglio-olio-nuoc-dung-thanh-ngot-chuan-vi-gia-dinh/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-mi-y-aglio-olio");
  });

  // 301 Permanent Redirect for mi y cua sot kem ca chua
  app.get([
    "/cach-nau-mi-y-cua-sot-kem-ca",
    "/cach-nau-mi-y-cua-sot-kem-ca/",
    "/cach-lam-mi-y-cua-sot-kem-ca",
    "/cach-lam-mi-y-cua-sot-kem-ca/",
    "/mi-y-cua-sot-kem-ca",
    "/mi-y-cua-sot-kem-ca/",
    "/cach-nau-mi-y-cua-sot-kem-ca-chua",
    "/cach-nau-mi-y-cua-sot-kem-ca-chua/",
    "/cach-lam-mi-y-cua-sot-kem-ca-chua-sieu-ngon-tai-nha",
    "/cach-lam-mi-y-cua-sot-kem-ca-chua-sieu-ngon-tai-nha/",
    "/cach-nau-mi-y-cua-sot-kem-ca-chua-sieu-ngon-tai-nha",
    "/cach-nau-mi-y-cua-sot-kem-ca-chua-sieu-ngon-tai-nha/",
    "/mi-y-sot-cua",
    "/mi-y-sot-cua/",
    "/cach-lam-mi-y-sot-cua",
    "/cach-lam-mi-y-sot-cua/",
    "/cach-nau-mi-y-sot-cua",
    "/cach-nau-mi-y-sot-cua/",
    "/cach-nau-mi-y-sot-cua-nuoc-dung-thanh-ngot-chuan-vi-gia-dinh",
    "/cach-nau-mi-y-sot-cua-nuoc-dung-thanh-ngot-chuan-vi-gia-dinh/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-mi-y-cua-sot-kem-ca-chua");
  });

  // 301 Permanent Redirect for lasagna bo dut lo
  app.get([
    "/cach-nau-lasagna-bo-dut-lo",
    "/cach-nau-lasagna-bo-dut-lo/",
    "/lasagna-bo-dut-lo",
    "/lasagna-bo-dut-lo/",
    "/cach-lam-lasagna-bo-dut-lo-thom-ngon-tai-nha",
    "/cach-lam-lasagna-bo-dut-lo-thom-ngon-tai-nha/",
    "/cach-nau-lasagna-bo-dut-lo-thom-ngon-tai-nha",
    "/cach-nau-lasagna-bo-dut-lo-thom-ngon-tai-nha/",
    "/cach-nau-lasagna-bo-dut-lo-thom-ngon-chuan-vi-gia-dinh",
    "/cach-nau-lasagna-bo-dut-lo-thom-ngon-chuan-vi-gia-dinh/",
    "/lasagna-bo",
    "/lasagna-bo/",
    "/cach-lam-lasagna-bo",
    "/cach-lam-lasagna-bo/",
    "/cach-nau-lasagna-bo",
    "/cach-nau-lasagna-bo/",
    "/cach-lam-mi-y-lasagna",
    "/cach-lam-mi-y-lasagna/",
    "/cach-nau-mi-y-lasagna",
    "/cach-nau-mi-y-lasagna/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-lasagna-bo-dut-lo");
  });

  // 301 Permanent Redirect for nui xao bo sot ca chua (mem ngon)
  app.get([
    "/cach-nau-nui-xao-bo-sot-ca",
    "/cach-nau-nui-xao-bo-sot-ca/",
    "/cach-lam-nui-xao-bo-sot-ca",
    "/cach-lam-nui-xao-bo-sot-ca/",
    "/nui-xao-bo-sot-ca",
    "/nui-xao-bo-sot-ca/",
    "/cach-nau-nui-xao-bo-mem-ngon",
    "/cach-nau-nui-xao-bo-mem-ngon/",
    "/cach-lam-nui-xao-bo-mem-ngon-dam-da",
    "/cach-lam-nui-xao-bo-mem-ngon-dam-da/",
    "/cach-nau-nui-xao-bo-mem-ngon-dam-da",
    "/cach-nau-nui-xao-bo-mem-ngon-dam-da/",
    "/cach-lam-nui-xao-bo-gion-ngon-xanh-muot-chuan-bep-truong",
    "/cach-lam-nui-xao-bo-gion-ngon-xanh-muot-chuan-bep-truong/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-nui-xao-bo-mem-ngon");
  });

  // 301 Permanent Redirect for hamburger bo pho mai
  app.get([
    "/cach-nau-hamburger-bo-pho-mai",
    "/cach-nau-hamburger-bo-pho-mai/",
    "/hamburger-bo-pho-mai",
    "/hamburger-bo-pho-mai/",
    "/cach-nau-hamburger",
    "/cach-nau-hamburger/",
    "/cach-lam-hamburger",
    "/cach-lam-hamburger/",
    "/hamburger",
    "/hamburger/",
    "/cach-lam-hamburger-bo-pho-mai-sieu-ngon",
    "/cach-lam-hamburger-bo-pho-mai-sieu-ngon/",
    "/cach-nau-hamburger-bo-pho-mai-sieu-ngon",
    "/cach-nau-hamburger-bo-pho-mai-sieu-ngon/",
    "/cach-nau-hamburger-thom-ngon-chuan-vi-gia-dinh",
    "/cach-nau-hamburger-thom-ngon-chuan-vi-gia-dinh/",
    "/cach-lam-hamburger-thom-ngon-chuan-vi-gia-dinh",
    "/cach-lam-hamburger-thom-ngon-chuan-vi-gia-dinh/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-hamburger-bo-pho-mai");
  });

  // 301 Permanent Redirect for com chay suon non kho tieu
  app.get([
    "/com-chay-suon-non-kho-tieu",
    "/com-chay-suon-non-kho-tieu/",
    "/cach-lam-com-chay-suon-non-kho-tieu",
    "/cach-lam-com-chay-suon-non-kho-tieu/",
    "/com-chay-suon-non",
    "/com-chay-suon-non/",
    "/cach-nau-com-chay-suon-non",
    "/cach-nau-com-chay-suon-non/",
    "/cach-lam-com-chay-suon-non",
    "/cach-lam-com-chay-suon-non/",
    "/cach-lam-com-chay-suon-non-thanh-dam-dam-da-chuan-com-chay",
    "/cach-lam-com-chay-suon-non-thanh-dam-dam-da-chuan-com-chay/",
    "/cach-nau-com-chay-suon-non-thanh-dam-chuan-com-chay",
    "/cach-nau-com-chay-suon-non-thanh-dam-chuan-com-chay/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-nau-com-chay-suon-non-kho-tieu");
  });

  // 301 Permanent Redirect for bun bo hue chay
  app.get([
    "/bun-bo-hue-chay",
    "/bun-bo-hue-chay/",
    "/cach-lam-bun-bo-hue-chay",
    "/cach-lam-bun-bo-hue-chay/",
    "/cach-nau-bun-bo-hue-chay-thanh-dam-sieu-ngon",
    "/cach-nau-bun-bo-hue-chay-thanh-dam-sieu-ngon/",
    "/cach-nau-bun-bo-hue-chay-thanh-dam-dam-da-chuan-vi-com-chay",
    "/cach-nau-bun-bo-hue-chay-thanh-dam-dam-da-chuan-vi-com-chay/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-nau-bun-bo-hue-chay");
  });

  // 301 Permanent Redirect for pho chay nam dui ga
  app.get([
    "/pho-chay-nam-dui-ga",
    "/pho-chay-nam-dui-ga/",
    "/cach-lam-pho-chay-nam-dui-ga",
    "/cach-lam-pho-chay-nam-dui-ga/",
    "/pho-chay-nam",
    "/pho-chay-nam/",
    "/cach-nau-pho-chay-nam",
    "/cach-nau-pho-chay-nam/",
    "/cach-lam-pho-chay-nam",
    "/cach-lam-pho-chay-nam/",
    "/cach-nau-pho-chay-nam-dui-ga-thanh-dam",
    "/cach-nau-pho-chay-nam-dui-ga-thanh-dam/",
    "/cach-lam-pho-chay-nam-thanh-dam-dam-da-chuan-com-chay",
    "/cach-lam-pho-chay-nam-thanh-dam-dam-da-chuan-com-chay/",
    "/cach-nau-pho-chay-nam-thanh-dam-dam-da-chuan-com-chay",
    "/cach-nau-pho-chay-nam-thanh-dam-dam-da-chuan-com-chay/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-nau-pho-chay-nam-dui-ga");
  });

  // 301 Permanent Redirect for bun rieu chay
  app.get([
    "/bun-rieu-chay",
    "/bun-rieu-chay/",
    "/cach-lam-bun-rieu-chay",
    "/cach-lam-bun-rieu-chay/",
    "/cach-nau-bun-rieu-chay-thom-ngon",
    "/cach-nau-bun-rieu-chay-thom-ngon/",
    "/cach-lam-bun-rieu-chay-thanh-dam-dam-da-chuan-com-chay",
    "/cach-lam-bun-rieu-chay-thanh-dam-dam-da-chuan-com-chay/",
    "/cach-nau-bun-rieu-chay-thanh-dam-dam-da-chuan-com-chay",
    "/cach-nau-bun-rieu-chay-thanh-dam-dam-da-chuan-com-chay/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-nau-bun-rieu-chay");
  });

  // 301 Permanent Redirect for hu tieu chay rau cu
  app.get([
    "/hu-tieu-chay-rau-cu",
    "/hu-tieu-chay-rau-cu/",
    "/cach-lam-hu-tieu-chay-rau-cu",
    "/cach-lam-hu-tieu-chay-rau-cu/",
    "/hu-tieu-chay",
    "/hu-tieu-chay/",
    "/cach-nau-hu-tieu-chay",
    "/cach-nau-hu-tieu-chay/",
    "/cach-lam-hu-tieu-chay",
    "/cach-lam-hu-tieu-chay/",
    "/cach-nau-hu-tieu-chay-rau-cu-thanh-dam-sieu-ngon",
    "/cach-nau-hu-tieu-chay-rau-cu-thanh-dam-sieu-ngon/",
    "/cach-lam-hu-tieu-chay-thanh-dam-dam-da-chuan-com-chay",
    "/cach-lam-hu-tieu-chay-thanh-dam-dam-da-chuan-com-chay/",
    "/cach-nau-hu-tieu-chay-thanh-dam-dam-da-chuan-com-chay",
    "/cach-nau-hu-tieu-chay-thanh-dam-dam-da-chuan-com-chay/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-nau-hu-tieu-chay-rau-cu");
  });

  // 301 Permanent Redirect for bun cha gio chay
  app.get([
    "/bun-cha-gio-chay",
    "/bun-cha-gio-chay/",
    "/cach-nau-bun-cha-gio-chay",
    "/cach-nau-bun-cha-gio-chay/",
    "/cach-lam-bun-cha-gio-chay-thanh-dam-thom-ngon",
    "/cach-lam-bun-cha-gio-chay-thanh-dam-thom-ngon/",
    "/cach-nau-bun-cha-gio-chay-thanh-dam-thom-ngon",
    "/cach-nau-bun-cha-gio-chay-thanh-dam-thom-ngon/",
    "/cach-lam-bun-cha-gio-chay-thanh-dam-dam-da-chuan-com-chay",
    "/cach-lam-bun-cha-gio-chay-thanh-dam-dam-da-chuan-com-chay/",
    "/cach-nau-bun-cha-gio-chay-thanh-dam-dam-da-chuan-com-chay",
    "/cach-nau-bun-cha-gio-chay-thanh-dam-dam-da-chuan-com-chay/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-bun-cha-gio-chay");
  });

  // 301 Permanent Redirect for banh mi cha ca nong
  app.get([
    "/cach-nau-banh-mi-cha-ca-nong",
    "/cach-nau-banh-mi-cha-ca-nong/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-banh-mi-cha-ca-nong");
  });

  // 301 Permanent Redirect for de tai chanh
  app.get([
    "/cach-nau-de-tai-chanh-tuong-ban",
    "/cach-nau-de-tai-chanh-tuong-ban/",
    "/cach-nau-de-tai-chanh",
    "/cach-nau-de-tai-chanh/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-de-tai-chanh");
  });

  // 301 Permanent Redirect for banh mi chao
  app.get([
    "/cach-nau-banh-mi-chao-xiu-mai",
    "/cach-nau-banh-mi-chao-xiu-mai/",
    "/cach-nau-banh-mi-chao",
    "/cach-nau-banh-mi-chao/",
    "/cach-lam-banh-mi-chao-xiu-mai",
    "/cach-lam-banh-mi-chao-xiu-mai/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-banh-mi-chao");
  });

  // 301 Permanent Redirect for banh mi thit nuong
  app.get([
    "/cach-nau-banh-mi-thit-nuong",
    "/cach-nau-banh-mi-thit-nuong/",
    "/cach-nau-banh-mi-thit-nuong-sa-te",
    "/cach-nau-banh-mi-thit-nuong-sa-te/",
    "/cach-lam-banh-mi-thit-nuong-sa-te",
    "/cach-lam-banh-mi-thit-nuong-sa-te/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-banh-mi-thit-nuong");
  });

  // 301 Permanent Redirect for banh mi heo quay
  app.get([
    "/cach-nau-banh-mi-heo-quay-gion",
    "/cach-nau-banh-mi-heo-quay-gion/",
    "/cach-nau-banh-mi-heo-quay",
    "/cach-nau-banh-mi-heo-quay/",
    "/cach-lam-banh-mi-heo-quay-gion",
    "/cach-lam-banh-mi-heo-quay-gion/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-banh-mi-heo-quay");
  });

  // 301 Permanent Redirect for banh mi pate thap cam
  app.get([
    "/cach-nau-banh-mi-pate-thap-cam",
    "/cach-nau-banh-mi-pate-thap-cam/",
    "/cach-nau-banh-mi-pate",
    "/cach-nau-banh-mi-pate/",
    "/cach-lam-banh-mi-pate",
    "/cach-lam-banh-mi-pate/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-banh-mi-pate-thap-cam");
  });

  // 301 Permanent Redirect for bo kho banh mi
  app.get([
    "/cach-nau-bo-kho-banh-my-nong-gion",
    "/cach-nau-bo-kho-banh-my-nong-gion/",
    "/cach-nau-bo-kho-banh-mi",
    "/cach-nau-bo-kho-banh-mi/",
    "/cach-lam-bo-kho-banh-my-nong-gion",
    "/cach-lam-bo-kho-banh-my-nong-gion/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-bo-kho-banh-mi");
  });

  // 301 Permanent Redirect for pha lau bo
  app.get([
    "/cach-lam-pha-lau-bo",
    "/cach-lam-pha-lau-bo/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-nau-pha-lau-bo");
  });

  // 301 Permanent Redirect for com ga xoi mo
  app.get([
    "/cach-nau-com-ga-xoi-mo",
    "/cach-nau-com-ga-xoi-mo/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-com-ga-xoi-mo");
  });

  // 301 Permanent Redirect for bot chien trung
  app.get([
    "/cach-nau-bot-chien-gion-trung-doi",
    "/cach-nau-bot-chien-gion-trung-doi/",
    "/cach-nau-bot-chien-trung",
    "/cach-nau-bot-chien-trung/",
    "/cach-nau-bot-chien",
    "/cach-nau-bot-chien/",
    "/cach-lam-bot-chien",
    "/cach-lam-bot-chien/",
    "/cach-lam-bot-chien-gion-trung-doi",
    "/cach-lam-bot-chien-gion-trung-doi/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-bot-chien-trung");
  });

  // 301 Permanent Redirect for removed duplicate nui xao bo -> mem ngon
  app.get([
    "/cach-lam-nui-xao-bo",
    "/cach-lam-nui-xao-bo/",
    "/cach-nau-nui-xao-bo-ap-chao",
    "/cach-nau-nui-xao-bo-ap-chao/",
    "/cach-nau-nui-xao-bo",
    "/cach-nau-nui-xao-bo/",
    "/cach-lam-nui-xao-bo-ap-chao",
    "/cach-lam-nui-xao-bo-ap-chao/",
    "/nui-xao-bo-ap-chao",
    "/nui-xao-bo-ap-chao/",
    "/nui-xao-bo",
    "/nui-xao-bo/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-nui-xao-bo-mem-ngon");
  });

  // 301 Permanent Redirect for nui gio heo
  app.get([
    "/cach-lam-nui-gio-heo",
    "/cach-lam-nui-gio-heo/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-nau-nui-gio-heo");
  });

  // 301 Permanent Redirect for goi cuon tom thit
  app.get([
    "/cach-nau-goi-cuon-tom-thit",
    "/cach-nau-goi-cuon-tom-thit/",
    "/cach-nau-goi-cuon",
    "/cach-nau-goi-cuon/",
    "/cach-lam-goi-cuon",
    "/cach-lam-goi-cuon/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-goi-cuon-tom-thit");
  });

  // 301 Permanent Redirect for bun thit nuong
  app.get([
    "/cach-nau-bun-thit-nuong-cha-gio",
    "/cach-nau-bun-thit-nuong-cha-gio/",
    "/cach-nau-bun-thit-nuong",
    "/cach-nau-bun-thit-nuong/",
    "/cach-lam-bun-thit-nuong-cha-gio",
    "/cach-lam-bun-thit-nuong-cha-gio/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-bun-thit-nuong");
  });

  // 301 Permanent Redirect for banh canh cua
  app.get([
    "/cach-lam-banh-canh-cua",
    "/cach-lam-banh-canh-cua/",
    "/cach-nau-banh-canh-cua-gio-heo",
    "/cach-nau-banh-canh-cua-gio-heo/",
    "/cach-lam-banh-canh-cua-gio-heo",
    "/cach-lam-banh-canh-cua-gio-heo/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-nau-banh-canh-cua");
  });

  // 301 Permanent Redirect for banh khot vung tau
  app.get([
    "/cach-nau-banh-khot-tom-vung-tau",
    "/cach-nau-banh-khot-tom-vung-tau/",
    "/cach-nau-banh-khot-vung-tau",
    "/cach-nau-banh-khot-vung-tau/",
    "/cach-nau-banh-khot",
    "/cach-nau-banh-khot/",
    "/cach-lam-banh-khot-tom-vung-tau",
    "/cach-lam-banh-khot-tom-vung-tau/",
    "/cach-lam-banh-khot",
    "/cach-lam-banh-khot/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-banh-khot-vung-tau");
  });

  // 301 Permanent Redirect for bo ne
  app.get([
    "/cach-nau-bo-ne",
    "/cach-nau-bo-ne/",
    "/cach-nau-bo-ne-chao-gang",
    "/cach-nau-bo-ne-chao-gang/",
    "/cach-lam-bo-ne-chao-gang",
    "/cach-lam-bo-ne-chao-gang/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-bo-ne");
  });

  // 301 Permanent Redirect for canh bun
  app.get([
    "/cach-lam-canh-bun",
    "/cach-lam-canh-bun/",
    "/cach-nau-canh-bun-rau-muong",
    "/cach-nau-canh-bun-rau-muong/",
    "/cach-lam-canh-bun-rau-muong",
    "/cach-lam-canh-bun-rau-muong/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-nau-canh-bun");
  });

  // 301 Permanent Redirect for canh chua ca loc
  app.get([
    "/canh-chua-ca-loc",
    "/canh-chua-ca-loc/",
    "/cach-lam-canh-chua-ca-loc",
    "/cach-lam-canh-chua-ca-loc/",
    "/cach-nau-canh-chua-ca-loc-nam-bo",
    "/cach-nau-canh-chua-ca-loc-nam-bo/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-nau-canh-chua-ca-loc");
  });

  // 301 Permanent Redirect for banh uot
  app.get([
    "/cach-nau-banh-uot",
    "/cach-nau-banh-uot/",
    "/cach-lam-banh-uot-cha-lua",
    "/cach-lam-banh-uot-cha-lua/",
    "/cach-nau-banh-uot-cha-lua",
    "/cach-nau-banh-uot-cha-lua/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-banh-uot");
  });

  // 301 Permanent Redirect for bun mang vit
  app.get([
    "/cach-lam-bun-mang-vit",
    "/cach-lam-bun-mang-vit/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-nau-bun-mang-vit");
  });

  // 301 Permanent Redirect for oc huong xao bo toi
  app.get([
    "/oc-huong-xao-bo-toi",
    "/oc-huong-xao-bo-toi/",
    "/oc-huong-bo-toi",
    "/oc-huong-bo-toi/",
    "/cach-nau-oc-huong-xao-bo-toi",
    "/cach-nau-oc-huong-xao-bo-toi/",
    "/cach-lam-oc-huong-bo-toi",
    "/cach-lam-oc-huong-bo-toi/",
    "/cach-nau-oc-huong-bo-toi",
    "/cach-nau-oc-huong-bo-toi/",
    "/cach-lam-oc-huong-xao-bo-toi-thom-ngon",
    "/cach-lam-oc-huong-xao-bo-toi-thom-ngon/",
    "/cach-lam-oc-huong-xao-bo-toi-gion-ngon-xanh-muot-chuan-bep-truong",
    "/cach-lam-oc-huong-xao-bo-toi-gion-ngon-xanh-muot-chuan-bep-truong/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-oc-huong-xao-bo-toi");
  });

  // 301 Permanent Redirect for ca vien chien nuoc mam
  app.get([
    "/ca-vien-chien-nuoc-mam",
    "/ca-vien-chien-nuoc-mam/",
    "/ca-vien-chien",
    "/ca-vien-chien/",
    "/cach-nau-ca-vien-chien-nuoc-mam",
    "/cach-nau-ca-vien-chien-nuoc-mam/",
    "/cach-lam-ca-vien-chien",
    "/cach-lam-ca-vien-chien/",
    "/cach-nau-ca-vien-chien",
    "/cach-nau-ca-vien-chien/",
    "/cach-lam-ca-vien-chien-nuoc-mam-toi-ot",
    "/cach-lam-ca-vien-chien-nuoc-mam-toi-ot/",
    "/cach-nau-ca-vien-chien-nuoc-mam-toi-ot",
    "/cach-nau-ca-vien-chien-nuoc-mam-toi-ot/",
    "/cach-lam-ca-vien-chien-nuoc-mam-toi-ot-sieu-cuon",
    "/cach-lam-ca-vien-chien-nuoc-mam-toi-ot-sieu-cuon/",
    "/cach-nau-ca-vien-chien-nuoc-mam-toi-ot-sieu-cuon",
    "/cach-nau-ca-vien-chien-nuoc-mam-toi-ot-sieu-cuon/",
    "/cach-lam-ca-vien-chien-nuoc-mam-vang-gion-rum-thom-ngon-bat-bai",
    "/cach-lam-ca-vien-chien-nuoc-mam-vang-gion-rum-thom-ngon-bat-bai/",
    "/cach-nau-ca-vien-chien-nuoc-mam-vang-gion-rum-thom-ngon-bat-bai",
    "/cach-nau-ca-vien-chien-nuoc-mam-vang-gion-rum-thom-ngon-bat-bai/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-ca-vien-chien-nuoc-mam");
  });

  // 301 Permanent Redirect for banh trang tron sa te
  app.get([
    "/banh-trang-tron",
    "/banh-trang-tron/",
    "/banh-trang-tron-sa-te",
    "/banh-trang-tron-sa-te/",
    "/cach-nau-banh-trang-tron-sa-te",
    "/cach-nau-banh-trang-tron-sa-te/",
    "/cach-lam-banh-trang-tron-sa-te",
    "/cach-lam-banh-trang-tron-sa-te/",
    "/cach-nau-banh-trang-tron",
    "/cach-nau-banh-trang-tron/",
    "/cach-lam-banh-trang-tron-sa-te-cay-sieu-ngon",
    "/cach-lam-banh-trang-tron-sa-te-cay-sieu-ngon/",
    "/cach-nau-banh-trang-tron-sa-te-cay-sieu-ngon",
    "/cach-nau-banh-trang-tron-sa-te-cay-sieu-ngon/",
    "/cach-lam-banh-trang-tron-sa-te-sot-chua-ngot-dam-da-chuan-vi",
    "/cach-lam-banh-trang-tron-sa-te-sot-chua-ngot-dam-da-chuan-vi/",
    "/cach-nau-banh-trang-tron-sa-te-sot-chua-ngot-dam-da-chuan-vi",
    "/cach-nau-banh-trang-tron-sa-te-sot-chua-ngot-dam-da-chuan-vi/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-banh-trang-tron");
  });

  // 301 Permanent Redirect for banh trang nuong da lat
  app.get([
    "/banh-trang-nuong",
    "/banh-trang-nuong/",
    "/banh-trang-nuong-da-lat",
    "/banh-trang-nuong-da-lat/",
    "/cach-nau-banh-trang-nuong-da-lat",
    "/cach-nau-banh-trang-nuong-da-lat/",
    "/cach-lam-banh-trang-nuong",
    "/cach-lam-banh-trang-nuong/",
    "/cach-nau-banh-trang-nuong",
    "/cach-nau-banh-trang-nuong/",
    "/cach-lam-banh-trang-nuong-da-lat-chuan-vi",
    "/cach-lam-banh-trang-nuong-da-lat-chuan-vi/",
    "/cach-nau-banh-trang-nuong-da-lat-chuan-vi",
    "/cach-nau-banh-trang-nuong-da-lat-chuan-vi/",
    "/cach-lam-banh-trang-nuong-da-lat-gion-rum-chuan-vi-pizza-viet-nam",
    "/cach-lam-banh-trang-nuong-da-lat-gion-rum-chuan-vi-pizza-viet-nam/",
    "/cach-nau-banh-trang-nuong-da-lat-gion-rum-chuan-vi-pizza-viet-nam",
    "/cach-nau-banh-trang-nuong-da-lat-gion-rum-chuan-vi-pizza-viet-nam/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-banh-trang-nuong-da-lat");
  });

  // 301 Permanent Redirect for che khuc bach thanh mat
  app.get([
    "/che-khuc-bach",
    "/che-khuc-bach/",
    "/che-khuc-bach-thanh-mat",
    "/che-khuc-bach-thanh-mat/",
    "/che-khuc-bach-hanh-nhan",
    "/che-khuc-bach-hanh-nhan/",
    "/cach-nau-che-khuc-bach-thanh-mat",
    "/cach-nau-che-khuc-bach-thanh-mat/",
    "/cach-lam-che-khuc-bach-thanh-mat",
    "/cach-lam-che-khuc-bach-thanh-mat/",
    "/cach-lam-che-khuc-bach",
    "/cach-lam-che-khuc-bach/",
    "/cach-nau-che-khuc-bach",
    "/cach-nau-che-khuc-bach/",
    "/cach-lam-che-khuc-bach-hanh-nhan",
    "/cach-lam-che-khuc-bach-hanh-nhan/",
    "/cach-nau-che-khuc-bach-hanh-nhan",
    "/cach-nau-che-khuc-bach-hanh-nhan/",
    "/cach-nau-che-khuc-bach-hanh-nhan-thanh-mat",
    "/cach-nau-che-khuc-bach-hanh-nhan-thanh-mat/",
    "/cach-lam-che-khuc-bach-hanh-nhan-thanh-mat-giai-nhiet",
    "/cach-lam-che-khuc-bach-hanh-nhan-thanh-mat-giai-nhiet/",
    "/cach-nau-che-khuc-bach-hanh-nhan-thanh-mat-giai-nhiet",
    "/cach-nau-che-khuc-bach-hanh-nhan-thanh-mat-giai-nhiet/",
    "/cach-lam-che-khuc-bach-hanh-nhan-dam-da-cay-nong-ben-moi-chuan-quan",
    "/cach-lam-che-khuc-bach-hanh-nhan-dam-da-cay-nong-ben-moi-chuan-quan/",
    "/cach-nau-che-khuc-bach-hanh-nhan-dam-da-cay-nong-ben-moi-chuan-quan",
    "/cach-nau-che-khuc-bach-hanh-nhan-dam-da-cay-nong-ben-moi-chuan-quan/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-che-khuc-bach-hanh-nhan-thanh-mat");
  });

  // 301 Permanent Redirect for tau hu tran chau duong den
  app.get([
    "/tau-hu-tran-chau-duong-den",
    "/tau-hu-tran-chau-duong-den/",
    "/tau-hu-tran-chau",
    "/tau-hu-tran-chau/",
    "/cach-nau-tau-hu-tran-chau-duong-den",
    "/cach-nau-tau-hu-tran-chau-duong-den/",
    "/cach-lam-tau-hu-tran-chau",
    "/cach-lam-tau-hu-tran-chau/",
    "/cach-nau-tau-hu-tran-chau",
    "/cach-nau-tau-hu-tran-chau/",
    "/cach-lam-tau-hu-tran-chau-duong-den-sieu-ngon-tai-nha",
    "/cach-lam-tau-hu-tran-chau-duong-den-sieu-ngon-tai-nha/",
    "/cach-nau-tau-hu-tran-chau-duong-den-sieu-ngon-tai-nha",
    "/cach-nau-tau-hu-tran-chau-duong-den-sieu-ngon-tai-nha/",
    "/cach-lam-tau-hu-tran-chau-duong-den-dam-da-cay-nong-ben-moi-chuan-quan",
    "/cach-lam-tau-hu-tran-chau-duong-den-dam-da-cay-nong-ben-moi-chuan-quan/",
    "/cach-nau-tau-hu-tran-chau-duong-den-dam-da-cay-nong-ben-moi-chuan-quan",
    "/cach-nau-tau-hu-tran-chau-duong-den-dam-da-cay-nong-ben-moi-chuan-quan/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-tau-hu-tran-chau-duong-den");
  });

  // 301 Permanent Redirect for kem bo da lat
  app.get([
    "/kem-bo-da-lat",
    "/kem-bo-da-lat/",
    "/kem-bo",
    "/kem-bo/",
    "/kem-bo-sap-da-lat",
    "/kem-bo-sap-da-lat/",
    "/cach-nau-kem-bo-da-lat",
    "/cach-nau-kem-bo-da-lat/",
    "/cach-lam-kem-bo",
    "/cach-lam-kem-bo/",
    "/cach-nau-kem-bo",
    "/cach-nau-kem-bo/",
    "/cach-lam-kem-bo-sap-da-lat",
    "/cach-lam-kem-bo-sap-da-lat/",
    "/cach-nau-kem-bo-sap-da-lat",
    "/cach-nau-kem-bo-sap-da-lat/",
    "/cach-lam-kem-bo-da-lat-sieu-ngon-tai-nha",
    "/cach-lam-kem-bo-da-lat-sieu-ngon-tai-nha/",
    "/cach-nau-kem-bo-da-lat-sieu-ngon-tai-nha",
    "/cach-nau-kem-bo-da-lat-sieu-ngon-tai-nha/",
    "/cach-lam-kem-bo-sap-da-lat-dam-da-cay-nong-ben-moi-chuan-quan",
    "/cach-lam-kem-bo-sap-da-lat-dam-da-cay-nong-ben-moi-chuan-quan/",
    "/cach-nau-kem-bo-sap-da-lat-dam-da-cay-nong-ben-moi-chuan-quan",
    "/cach-nau-kem-bo-sap-da-lat-dam-da-cay-nong-ben-moi-chuan-quan/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-kem-bo-da-lat");
  });

  // 301 Permanent Redirect for khoai lang lac pho mai
  app.get([
    "/khoai-lang-lac-pho-mai",
    "/khoai-lang-lac-pho-mai/",
    "/khoai-lang-chien-pho-mai",
    "/khoai-lang-chien-pho-mai/",
    "/cach-nau-khoai-lang-lac-pho-mai",
    "/cach-nau-khoai-lang-lac-pho-mai/",
    "/cach-lam-khoai-lang-chien-pho-mai",
    "/cach-lam-khoai-lang-chien-pho-mai/",
    "/cach-nau-khoai-lang-chien-pho-mai",
    "/cach-nau-khoai-lang-chien-pho-mai/",
    "/cach-lam-khoai-lang-lac-pho-mai-don-gian-sieu-ngon",
    "/cach-lam-khoai-lang-lac-pho-mai-don-gian-sieu-ngon/",
    "/cach-nau-khoai-lang-lac-pho-mai-don-gian-sieu-ngon",
    "/cach-nau-khoai-lang-lac-pho-mai-don-gian-sieu-ngon/",
    "/cach-lam-khoai-lang-lac-pho-mai-dam-da-mem-mong-chuan-vi-me-nau",
    "/cach-lam-khoai-lang-lac-pho-mai-dam-da-mem-mong-chuan-vi-me-nau/",
    "/cach-nau-khoai-lang-lac-pho-mai-dam-da-mem-mong-chuan-vi-me-nau",
    "/cach-nau-khoai-lang-lac-pho-mai-dam-da-mem-mong-chuan-vi-me-nau/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-khoai-lang-lac-pho-mai");
  });

  // 301 Permanent Redirect for bap xao bo tep mo hanh
  app.get([
    "/bap-xao-bo-tep-mo-hanh",
    "/bap-xao-bo-tep-mo-hanh/",
    "/bap-xao-bo-tep",
    "/bap-xao-bo-tep/",
    "/bap-xao-bo",
    "/bap-xao-bo/",
    "/cach-nau-bap-xao-bo-tep-mo-hanh",
    "/cach-nau-bap-xao-bo-tep-mo-hanh/",
    "/cach-lam-bap-xao-bo-tep",
    "/cach-lam-bap-xao-bo-tep/",
    "/cach-nau-bap-xao-bo-tep",
    "/cach-nau-bap-xao-bo-tep/",
    "/cach-lam-bap-xao-bo",
    "/cach-lam-bap-xao-bo/",
    "/cach-nau-bap-xao-bo",
    "/cach-nau-bap-xao-bo/",
    "/cach-lam-bap-xao-bo-tep-mo-hanh-thom-ngon",
    "/cach-lam-bap-xao-bo-tep-mo-hanh-thom-ngon/",
    "/cach-nau-bap-xao-bo-tep-mo-hanh-thom-ngon",
    "/cach-nau-bap-xao-bo-tep-mo-hanh-thom-ngon/",
    "/cach-lam-bap-xao-bo-tep-mo-hanh-gion-ngon-xanh-muot-chuan-bep-truong",
    "/cach-lam-bap-xao-bo-tep-mo-hanh-gion-ngon-xanh-muot-chuan-bep-truong/",
    "/cach-nau-bap-xao-bo-tep-mo-hanh-gion-ngon-xanh-muot-chuan-bep-truong",
    "/cach-nau-bap-xao-bo-tep-mo-hanh-gion-ngon-xanh-muot-chuan-bep-truong/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-bap-xao-bo-tep-mo-hanh");
  });

  // 301 Permanent Redirect for trung cut lon xao me
  app.get([
    "/trung-cut-lon-xao-me",
    "/trung-cut-lon-xao-me/",
    "/cut-lon-xao-me",
    "/cut-lon-xao-me/",
    "/cach-nau-trung-cut-lon-xao-me",
    "/cach-nau-trung-cut-lon-xao-me/",
    "/cach-lam-cut-lon-xao-me",
    "/cach-lam-cut-lon-xao-me/",
    "/cach-nau-cut-lon-xao-me",
    "/cach-nau-cut-lon-xao-me/",
    "/cach-lam-cut-lon-xao-me-sieu-ngon-tai-nha",
    "/cach-lam-cut-lon-xao-me-sieu-ngon-tai-nha/",
    "/cach-nau-cut-lon-xao-me-sieu-ngon-tai-nha",
    "/cach-nau-cut-lon-xao-me-sieu-ngon-tai-nha/",
    "/cach-lam-cut-lon-xao-me-gion-ngon-xanh-muot-chuan-bep-truong",
    "/cach-lam-cut-lon-xao-me-gion-ngon-xanh-muot-chuan-bep-truong/",
    "/cach-nau-cut-lon-xao-me-gion-ngon-xanh-muot-chuan-bep-truong",
    "/cach-nau-cut-lon-xao-me-gion-ngon-xanh-muot-chuan-bep-truong/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-trung-cut-lon-xao-me");
  });

  // 301 Permanent Redirect for banh flan caramen cafe
  app.get([
    "/banh-flan-caramen-cafe",
    "/banh-flan-caramen-cafe/",
    "/banh-flan-caramen",
    "/banh-flan-caramen/",
    "/banh-flan-ca-phe",
    "/banh-flan-ca-phe/",
    "/banh-flan",
    "/banh-flan/",
    "/cach-nau-banh-flan-caramen-cafe",
    "/cach-nau-banh-flan-caramen-cafe/",
    "/cach-lam-banh-flan-caramen",
    "/cach-lam-banh-flan-caramen/",
    "/cach-nau-banh-flan-caramen",
    "/cach-nau-banh-flan-caramen/",
    "/cach-lam-banh-flan",
    "/cach-lam-banh-flan/",
    "/cach-nau-banh-flan",
    "/cach-nau-banh-flan/",
    "/cach-lam-banh-flan-caramen-ca-phe-thom-ngon",
    "/cach-lam-banh-flan-caramen-ca-phe-thom-ngon/",
    "/cach-nau-banh-flan-caramen-ca-phe-thom-ngon",
    "/cach-nau-banh-flan-caramen-ca-phe-thom-ngon/",
    "/cach-lam-banh-flan-caramen-ca-phe-thom-ngon-don-gian-de-lam-tai-nha",
    "/cach-lam-banh-flan-caramen-ca-phe-thom-ngon-don-gian-de-lam-tai-nha/",
    "/cach-nau-banh-flan-caramen-ca-phe-thom-ngon-don-gian-de-lam-tai-nha",
    "/cach-nau-banh-flan-caramen-ca-phe-thom-ngon-don-gian-de-lam-tai-nha/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-banh-flan-caramen-cafe");
  });

  // 301 Permanent Redirect for bingsu dau tay tuyet
  app.get([
    "/bingsu-dau-tay-tuyet",
    "/bingsu-dau-tay-tuyet/",
    "/bingsu-dau-tay",
    "/bingsu-dau-tay/",
    "/bingsu-dau",
    "/bingsu-dau/",
    "/cach-nau-bingsu-dau-tay-tuyet",
    "/cach-nau-bingsu-dau-tay-tuyet/",
    "/cach-lam-bingsu-dau-tay",
    "/cach-lam-bingsu-dau-tay/",
    "/cach-nau-bingsu-dau-tay",
    "/cach-nau-bingsu-dau-tay/",
    "/cach-lam-bingsu-dau",
    "/cach-lam-bingsu-dau/",
    "/cach-nau-bingsu-dau",
    "/cach-nau-bingsu-dau/",
    "/cach-lam-bingsu-dau-tay-tuyet-sieu-ngon-tai-nha",
    "/cach-lam-bingsu-dau-tay-tuyet-sieu-ngon-tai-nha/",
    "/cach-nau-bingsu-dau-tay-tuyet-sieu-ngon-tai-nha",
    "/cach-nau-bingsu-dau-tay-tuyet-sieu-ngon-tai-nha/",
    "/cach-lam-bingsu-dau-tay-tuyet-dam-da-cay-nong-ben-moi-chuan-quan",
    "/cach-lam-bingsu-dau-tay-tuyet-dam-da-cay-nong-ben-moi-chuan-quan/",
    "/cach-nau-bingsu-dau-tay-tuyet-dam-da-cay-nong-ben-moi-chuan-quan",
    "/cach-nau-bingsu-dau-tay-tuyet-dam-da-cay-nong-ben-moi-chuan-quan/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-bingsu-dau-tay-tuyet");
  });

  // 301 Permanent Redirect for xoai non lac muoi tom
  app.get([
    "/xoai-non-lac-muoi-tom",
    "/xoai-non-lac-muoi-tom/",
    "/xoai-lac-muoi-tom",
    "/xoai-lac-muoi-tom/",
    "/xoai-non-lac",
    "/xoai-non-lac/",
    "/xoai-lac",
    "/xoai-lac/",
    "/cach-nau-xoai-non-lac-muoi-tom",
    "/cach-nau-xoai-non-lac-muoi-tom/",
    "/cach-lam-xoai-lac-muoi-tom",
    "/cach-lam-xoai-lac-muoi-tom/",
    "/cach-nau-xoai-lac-muoi-tom",
    "/cach-nau-xoai-lac-muoi-tom/",
    "/cach-lam-xoai-non-lac",
    "/cach-lam-xoai-non-lac/",
    "/cach-nau-xoai-non-lac",
    "/cach-nau-xoai-non-lac/",
    "/cach-lam-xoai-lac",
    "/cach-lam-xoai-lac/",
    "/cach-nau-xoai-lac",
    "/cach-nau-xoai-lac/",
    "/cach-lam-xoai-non-lac-muoi-tom-gion-ngon",
    "/cach-lam-xoai-non-lac-muoi-tom-gion-ngon/",
    "/cach-nau-xoai-non-lac-muoi-tom-gion-ngon",
    "/cach-nau-xoai-non-lac-muoi-tom-gion-ngon/",
    "/cach-lam-xoai-non-lac-muoi-tom-dam-da-cay-nong-ben-moi-chuan-quan",
    "/cach-lam-xoai-non-lac-muoi-tom-dam-da-cay-nong-ben-moi-chuan-quan/",
    "/cach-nau-xoai-non-lac-muoi-tom-dam-da-cay-nong-ben-moi-chuan-quan",
    "/cach-nau-xoai-non-lac-muoi-tom-dam-da-cay-nong-ben-moi-chuan-quan/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-xoai-non-lac-muoi-tom");
  });

  // 301 Permanent Redirect for che thap cam
  app.get([
    "/che-thap-cam-ba-mien",
    "/che-thap-cam-ba-mien/",
    "/che-thap-cam",
    "/che-thap-cam/",
    "/cach-lam-che-thap-cam-thom-ngon",
    "/cach-lam-che-thap-cam-thom-ngon/",
    "/cach-nau-che-thap-cam-ba-mien",
    "/cach-nau-che-thap-cam-ba-mien/",
    "/cach-lam-che-thap-cam-ba-mien",
    "/cach-lam-che-thap-cam-ba-mien/",
    "/cach-nau-che-thap-cam",
    "/cach-nau-che-thap-cam/",
    "/cach-lam-che-thap-cam",
    "/cach-lam-che-thap-cam/",
    "/cach-lam-che-thap-cam-dam-da-cay-nong-ben-moi-chuan-quan",
    "/cach-lam-che-thap-cam-dam-da-cay-nong-ben-moi-chuan-quan/",
    "/cach-nau-che-thap-cam-dam-da-cay-nong-ben-moi-chuan-quan",
    "/cach-nau-che-thap-cam-dam-da-cay-nong-ben-moi-chuan-quan/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-nau-che-thap-cam-thom-ngon");
  });

  // 301 Permanent Redirect for tra sua tran chau duong den
  app.get([
    "/tra-sua-tran-chau-duong-den",
    "/tra-sua-tran-chau-duong-den/",
    "/tra-sua-duong-den",
    "/tra-sua-duong-den/",
    "/cach-nau-tra-sua-tran-chau-duong-den",
    "/cach-nau-tra-sua-tran-chau-duong-den/",
    "/cach-lam-tra-sua-duong-den",
    "/cach-lam-tra-sua-duong-den/",
    "/cach-nau-tra-sua-duong-den",
    "/cach-nau-tra-sua-duong-den/",
    "/cach-lam-tra-sua-tran-chau-duong-den-sieu-ngon-tai-nha",
    "/cach-lam-tra-sua-tran-chau-duong-den-sieu-ngon-tai-nha/",
    "/cach-lam-tra-sua-tran-chau-duong-den-thom-mat-giai-nhiet-don-gian-tai-nha",
    "/cach-lam-tra-sua-tran-chau-duong-den-thom-mat-giai-nhiet-don-gian-tai-nha/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-tra-sua-tran-chau-duong-den");
  });

  // 301 Permanent Redirect for ca phe muoi
  app.get([
    "/ca-phe-muoi-hue",
    "/ca-phe-muoi-hue/",
    "/ca-phe-muoi",
    "/ca-phe-muoi/",
    "/cach-nau-ca-phe-muoi",
    "/cach-nau-ca-phe-muoi/",
    "/cach-lam-ca-phe-muoi-hue",
    "/cach-lam-ca-phe-muoi-hue/",
    "/cach-nau-ca-phe-muoi-hue",
    "/cach-nau-ca-phe-muoi-hue/",
    "/cach-lam-ca-phe-muoi-thom-beo-sieu-ngon",
    "/cach-lam-ca-phe-muoi-thom-beo-sieu-ngon/",
    "/cach-lam-ca-phe-muoi-beo-man-kem-sua-thom-mat-giai-nhiet-don-gian-tai-nha",
    "/cach-lam-ca-phe-muoi-beo-man-kem-sua-thom-mat-giai-nhiet-don-gian-tai-nha/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-ca-phe-muoi");
  });

  // 301 Permanent Redirect for ca phe sua da
  app.get([
    "/ca-phe-sua-da-sai-gon",
    "/ca-phe-sua-da-sai-gon/",
    "/ca-phe-sua-da",
    "/ca-phe-sua-da/",
    "/cach-nau-ca-phe-sua-da-thom-ngon",
    "/cach-nau-ca-phe-sua-da-thom-ngon/",
    "/cach-nau-ca-phe-sua-da-sai-gon",
    "/cach-nau-ca-phe-sua-da-sai-gon/",
    "/cach-lam-ca-phe-sua-da-sai-gon",
    "/cach-lam-ca-phe-sua-da-sai-gon/",
    "/cach-lam-ca-phe-sua-da",
    "/cach-lam-ca-phe-sua-da/",
    "/cach-nau-ca-phe-sua-da",
    "/cach-nau-ca-phe-sua-da/",
    "/cach-lam-ca-phe-sua-da-sai-gon-thom-mat-giai-nhiet-don-gian-tai-nha",
    "/cach-lam-ca-phe-sua-da-sai-gon-thom-mat-giai-nhiet-don-gian-tai-nha/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-ca-phe-sua-da-thom-ngon");
  });

  // 301 Permanent Redirect for tra dao cam sa
  app.get([
    "/tra-dao-cam-sa",
    "/tra-dao-cam-sa/",
    "/tra-dao",
    "/tra-dao/",
    "/cach-nau-tra-dao-cam-sa",
    "/cach-nau-tra-dao-cam-sa/",
    "/cach-lam-tra-dao",
    "/cach-lam-tra-dao/",
    "/cach-nau-tra-dao",
    "/cach-nau-tra-dao/",
    "/cach-lam-tra-dao-cam-sa-thom-mat",
    "/cach-lam-tra-dao-cam-sa-thom-mat/",
    "/cach-lam-tra-dao-cam-sa-thom-mat-giai-nhiet-don-gian-tai-nha",
    "/cach-lam-tra-dao-cam-sa-thom-mat-giai-nhiet-don-gian-tai-nha/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-tra-dao-cam-sa");
  });

  // 301 Permanent Redirect for tra sen vang macchiato
  app.get([
    "/tra-sen-vang-kem-cheese",
    "/tra-sen-vang-kem-cheese/",
    "/tra-sen-vang-macchiato",
    "/tra-sen-vang-macchiato/",
    "/tra-sen-vang",
    "/tra-sen-vang/",
    "/cach-nau-tra-sen-vang-macchiato",
    "/cach-nau-tra-sen-vang-macchiato/",
    "/cach-nau-tra-sen-vang-kem-cheese",
    "/cach-nau-tra-sen-vang-kem-cheese/",
    "/cach-lam-tra-sen-vang-kem-cheese",
    "/cach-lam-tra-sen-vang-kem-cheese/",
    "/cach-lam-tra-sen-vang",
    "/cach-lam-tra-sen-vang/",
    "/cach-nau-tra-sen-vang",
    "/cach-nau-tra-sen-vang/",
    "/cach-lam-tra-sen-vang-macchiato-thanh-mat-thom-ngon",
    "/cach-lam-tra-sen-vang-macchiato-thanh-mat-thom-ngon/",
    "/cach-lam-tra-sen-vang-macchiato-thom-mat-giai-nhiet-don-gian-tai-nha",
    "/cach-lam-tra-sen-vang-macchiato-thom-mat-giai-nhiet-don-gian-tai-nha/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-tra-sen-vang-macchiato");
  });

  // 301 Permanent Redirect for tra mang cau xiem
  app.get([
    "/tra-mang-cau-xiem",
    "/tra-mang-cau-xiem/",
    "/tra-mang-cau",
    "/tra-mang-cau/",
    "/cach-nau-tra-mang-cau-xiem",
    "/cach-nau-tra-mang-cau-xiem/",
    "/cach-lam-tra-mang-cau",
    "/cach-lam-tra-mang-cau/",
    "/cach-nau-tra-mang-cau",
    "/cach-nau-tra-mang-cau/",
    "/cach-lam-tra-mang-cau-xiem-thom-ngon-thanh-mat",
    "/cach-lam-tra-mang-cau-xiem-thom-ngon-thanh-mat/",
    "/cach-lam-tra-mang-cau-xiem-thom-mat-giai-nhiet-don-gian-tai-nha",
    "/cach-lam-tra-mang-cau-xiem-thom-mat-giai-nhiet-don-gian-tai-nha/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-tra-mang-cau-xiem");
  });

  // 301 Permanent Redirect for sinh to bo thom deo
  app.get([
    "/sinh-to-bo-dak-lak",
    "/sinh-to-bo-dak-lak/",
    "/sinh-to-bo",
    "/sinh-to-bo/",
    "/cach-nau-sinh-to-bo-dak-lak",
    "/cach-nau-sinh-to-bo-dak-lak/",
    "/cach-lam-sinh-to-bo-dak-lak",
    "/cach-lam-sinh-to-bo-dak-lak/",
    "/cach-lam-sinh-to-bo",
    "/cach-lam-sinh-to-bo/",
    "/cach-nau-sinh-to-bo",
    "/cach-nau-sinh-to-bo/",
    "/cach-lam-sinh-to-bo-sap",
    "/cach-lam-sinh-to-bo-sap/",
    "/cach-nau-sinh-to-bo-sap",
    "/cach-nau-sinh-to-bo-sap/",
    "/cach-lam-sinh-to-bo-thom-deo-beo-ngay",
    "/cach-lam-sinh-to-bo-thom-deo-beo-ngay/",
    "/cach-lam-sinh-to-bo-sap-thom-mat-giai-nhiet-don-gian-tai-nha",
    "/cach-lam-sinh-to-bo-sap-thom-mat-giai-nhiet-don-gian-tai-nha/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-sinh-to-bo-thom-deo");
  });

  // 301 Permanent Redirect for nuoc mia sau rieng
  app.get([
    "/nuoc-mia-sau-rieng",
    "/nuoc-mia-sau-rieng/",
    "/cach-nau-nuoc-mia-sau-rieng",
    "/cach-nau-nuoc-mia-sau-rieng/",
    "/cach-lam-nuoc-mia",
    "/cach-lam-nuoc-mia/",
    "/cach-nau-nuoc-mia",
    "/cach-nau-nuoc-mia/",
    "/cach-lam-nuoc-mia-sau-rieng-thom-mat-giai-nhiet",
    "/cach-lam-nuoc-mia-sau-rieng-thom-mat-giai-nhiet/",
    "/cach-lam-nuoc-mia-sau-rieng-thom-mat-giai-nhiet-don-gian-tai-nha",
    "/cach-lam-nuoc-mia-sau-rieng-thom-mat-giai-nhiet-don-gian-tai-nha/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-nuoc-mia-sau-rieng");
  });

  // 301 Permanent Redirect for nuoc dua xiem tac
  app.get([
    "/nuoc-dua-xiem-tac",
    "/nuoc-dua-xiem-tac/",
    "/nuoc-dua-tac",
    "/nuoc-dua-tac/",
    "/cach-nau-nuoc-dua-xiem-tac",
    "/cach-nau-nuoc-dua-xiem-tac/",
    "/cach-lam-nuoc-dua-tac",
    "/cach-lam-nuoc-dua-tac/",
    "/cach-nau-nuoc-dua-tac",
    "/cach-nau-nuoc-dua-tac/",
    "/cach-lam-nuoc-dua",
    "/cach-lam-nuoc-dua/",
    "/cach-nau-nuoc-dua",
    "/cach-nau-nuoc-dua/",
    "/cach-lam-nuoc-dua-xiem-tac-thom-mat-giai-nhiet",
    "/cach-lam-nuoc-dua-xiem-tac-thom-mat-giai-nhiet/",
    "/cach-lam-nuoc-dua-xiem-tac-thom-mat-giai-nhiet-don-gian-tai-nha",
    "/cach-lam-nuoc-dua-xiem-tac-thom-mat-giai-nhiet-don-gian-tai-nha/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-nuoc-dua-xiem-tac");
  });

  // 301 Permanent Redirect for tra o long sua nuong
  app.get([
    "/tra-o-long-sua-nuong",
    "/tra-o-long-sua-nuong/",
    "/tra-o-long",
    "/tra-o-long/",
    "/cach-nau-tra-o-long-sua-nuong",
    "/cach-nau-tra-o-long-sua-nuong/",
    "/cach-lam-tra-o-long-sua-nuong",
    "/cach-lam-tra-o-long-sua-nuong/",
    "/cach-lam-tra-o-long",
    "/cach-lam-tra-o-long/",
    "/cach-nau-tra-o-long",
    "/cach-nau-tra-o-long/",
    "/cach-lam-tra-sua-o-long-nuong",
    "/cach-lam-tra-sua-o-long-nuong/",
    "/cach-nau-tra-sua-o-long-nuong",
    "/cach-nau-tra-sua-o-long-nuong/",
    "/cach-lam-tra-o-long-sua-nuong-da-gion-thit-mem-thom-lung-khoi-than",
    "/cach-lam-tra-o-long-sua-nuong-da-gion-thit-mem-thom-lung-khoi-than/",
    "/cach-lam-tra-o-long-sieu-ngon-tai-nha",
    "/cach-lam-tra-o-long-sieu-ngon-tai-nha/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-tra-o-long-sieu-ngon");
  });

  // 301 Permanent Redirect for rau ma dau xanh sua dua
  app.get([
    "/rau-ma-dau-xanh-sua-dua",
    "/rau-ma-dau-xanh-sua-dua/",
    "/rau-ma-dau-xanh",
    "/rau-ma-dau-xanh/",
    "/cach-nau-rau-ma-dau-xanh-sua-dua",
    "/cach-nau-rau-ma-dau-xanh-sua-dua/",
    "/cach-lam-rau-ma-dau-xanh",
    "/cach-lam-rau-ma-dau-xanh/",
    "/cach-nau-rau-ma-dau-xanh",
    "/cach-nau-rau-ma-dau-xanh/",
    "/cach-lam-rau-ma",
    "/cach-lam-rau-ma/",
    "/cach-nau-rau-ma",
    "/cach-nau-rau-ma/",
    "/cach-lam-rau-ma-dau-xanh-sua-dua-thom-mat-giai-nhiet",
    "/cach-lam-rau-ma-dau-xanh-sua-dua-thom-mat-giai-nhiet/",
    "/cach-lam-rau-ma-dau-xanh-sua-dua-thom-mat-giai-nhiet-don-gian-tai-nha",
    "/cach-lam-rau-ma-dau-xanh-sua-dua-thom-mat-giai-nhiet-don-gian-tai-nha/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-rau-ma-dau-xanh-sua-dua");
  });

  // 301 Permanent Redirect for nuoc ep dua hau bac ha
  app.get([
    "/nuoc-ep-dua-hau-bac-ha",
    "/nuoc-ep-dua-hau-bac-ha/",
    "/nuoc-ep-dua-hau",
    "/nuoc-ep-dua-hau/",
    "/cach-nau-nuoc-ep-dua-hau-bac-ha",
    "/cach-nau-nuoc-ep-dua-hau-bac-ha/",
    "/cach-lam-nuoc-ep-dua-hau",
    "/cach-lam-nuoc-ep-dua-hau/",
    "/cach-nau-nuoc-ep-dua-hau",
    "/cach-nau-nuoc-ep-dua-hau/",
    "/cach-lam-nuoc-ep-dua-hau-bac-ha-thom-mat-giai-nhiet",
    "/cach-lam-nuoc-ep-dua-hau-bac-ha-thom-mat-giai-nhiet/",
    "/cach-lam-nuoc-ep-dua-hau-bac-ha-thom-mat-giai-nhiet-don-gian-tai-nha",
    "/cach-lam-nuoc-ep-dua-hau-bac-ha-thom-mat-giai-nhiet-don-gian-tai-nha/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-nuoc-ep-dua-hau-bac-ha");
  });

  // 301 Permanent Redirect for tra dau tam tuyet
  app.get([
    "/tra-dau-tam-tuyet",
    "/tra-dau-tam-tuyet/",
    "/tra-dau-tam",
    "/tra-dau-tam/",
    "/cach-nau-tra-dau-tam-tuyet",
    "/cach-nau-tra-dau-tam-tuyet/",
    "/cach-lam-tra-dau-tam",
    "/cach-lam-tra-dau-tam/",
    "/cach-nau-tra-dau-tam",
    "/cach-nau-tra-dau-tam/",
    "/cach-lam-tra-dau-tam-tuyet-thanh-mat-giai-nhiet",
    "/cach-lam-tra-dau-tam-tuyet-thanh-mat-giai-nhiet/",
    "/cach-lam-tra-dau-tam-tuyet-thom-mat-giai-nhiet-don-gian-tai-nha",
    "/cach-lam-tra-dau-tam-tuyet-thom-mat-giai-nhiet-don-gian-tai-nha/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-tra-dau-tam-tuyet");
  });

  // 301 Permanent Redirect for tra chanh gia tay
  app.get([
    "/tra-chanh-gia-tay",
    "/tra-chanh-gia-tay/",
    "/tra-chanh",
    "/tra-chanh/",
    "/cach-nau-tra-chanh-gia-tay",
    "/cach-nau-tra-chanh-gia-tay/",
    "/cach-lam-tra-chanh",
    "/cach-lam-tra-chanh/",
    "/cach-nau-tra-chanh",
    "/cach-nau-tra-chanh/",
    "/cach-lam-tra-chanh-gia-tay-quang-dong",
    "/cach-lam-tra-chanh-gia-tay-quang-dong/",
    "/cach-lam-tra-chanh-gia-tay-thom-mat-giai-nhiet",
    "/cach-lam-tra-chanh-gia-tay-thom-mat-giai-nhiet/",
    "/cach-lam-tra-chanh-gia-tay-thom-mat-giai-nhiet-don-gian-tai-nha",
    "/cach-lam-tra-chanh-gia-tay-thom-mat-giai-nhiet-don-gian-tai-nha/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-tra-chanh-gia-tay");
  });

  // 301 Permanent Redirect for cacao dam tran chau
  app.get([
    "/cacao-dam-tran-chau",
    "/cacao-dam-tran-chau/",
    "/cacao-dam",
    "/cacao-dam/",
    "/cach-nau-cacao-dam-tran-chau",
    "/cach-nau-cacao-dam-tran-chau/",
    "/cach-lam-cacao-dam",
    "/cach-lam-cacao-dam/",
    "/cach-nau-cacao-dam",
    "/cach-nau-cacao-dam/",
    "/cach-lam-cacao-dam-tran-chau-thom-mat",
    "/cach-lam-cacao-dam-tran-chau-thom-mat/",
    "/cach-lam-cacao-dam-tran-chau-thom-mat-giai-nhiet",
    "/cach-lam-cacao-dam-tran-chau-thom-mat-giai-nhiet/",
    "/cach-lam-cacao-dam-tran-chau-thom-mat-giai-nhiet-don-gian-tai-nha",
    "/cach-lam-cacao-dam-tran-chau-thom-mat-giai-nhiet-don-gian-tai-nha/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-cacao-dam-tran-chau");
  });

  // 301 Permanent Redirect for matcha latte kem sua
  app.get([
    "/matcha-latte-kem-sua",
    "/matcha-latte-kem-sua/",
    "/matcha-latte",
    "/matcha-latte/",
    "/cach-nau-matcha-latte-kem-sua",
    "/cach-nau-matcha-latte-kem-sua/",
    "/cach-lam-matcha-latte",
    "/cach-lam-matcha-latte/",
    "/cach-nau-matcha-latte",
    "/cach-nau-matcha-latte/",
    "/cach-lam-matcha-latte-kem-sua-thom-mat-tai-nha",
    "/cach-lam-matcha-latte-kem-sua-thom-mat-tai-nha/",
    "/cach-lam-matcha-latte-kem-sua-thom-mat-giai-nhiet",
    "/cach-lam-matcha-latte-kem-sua-thom-mat-giai-nhiet/",
    "/cach-lam-matcha-latte-kem-sua-thom-mat-giai-nhiet-don-gian-tai-nha",
    "/cach-lam-matcha-latte-kem-sua-thom-mat-giai-nhiet-don-gian-tai-nha/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-matcha-latte-kem-sua");
  });

  // 301 Permanent Redirect for tra vai lai
  app.get([
    "/tra-vai-lai",
    "/tra-vai-lai/",
    "/tra-vai",
    "/tra-vai/",
    "/cach-nau-tra-vai-lai",
    "/cach-nau-tra-vai-lai/",
    "/cach-lam-tra-vai",
    "/cach-lam-tra-vai/",
    "/cach-nau-tra-vai",
    "/cach-nau-tra-vai/",
    "/cach-lam-tra-vai-lai-thom-mat-giai-nhiet",
    "/cach-lam-tra-vai-lai-thom-mat-giai-nhiet/",
    "/cach-lam-tra-vai-lai-thom-mat-giai-nhiet-don-gian-tai-nha",
    "/cach-lam-tra-vai-lai-thom-mat-giai-nhiet-don-gian-tai-nha/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-tra-vai-lai");
  });

  // 301 Permanent Redirect for tra xoai macchiato kem cheese
  app.get([
    "/tra-xoai-macchiato",
    "/tra-xoai-macchiato/",
    "/tra-xoai-macchiato-kem-cheese",
    "/tra-xoai-macchiato-kem-cheese/",
    "/tra-xoai",
    "/tra-xoai/",
    "/cach-nau-tra-xoai-macchiato",
    "/cach-nau-tra-xoai-macchiato/",
    "/cach-lam-tra-xoai-macchiato",
    "/cach-lam-tra-xoai-macchiato/",
    "/cach-nau-tra-xoai-macchiato-kem-cheese",
    "/cach-nau-tra-xoai-macchiato-kem-cheese/",
    "/cach-lam-tra-xoai",
    "/cach-lam-tra-xoai/",
    "/cach-nau-tra-xoai",
    "/cach-nau-tra-xoai/",
    "/cach-lam-tra-xoai-macchiato-kem-cheese-thanh-mat-giai-nhiet",
    "/cach-lam-tra-xoai-macchiato-kem-cheese-thanh-mat-giai-nhiet/",
    "/cach-lam-tra-xoai-macchiato-kem-cheese-thom-mat-giai-nhiet-don-gian-tai-nha",
    "/cach-lam-tra-xoai-macchiato-kem-cheese-thom-mat-giai-nhiet-don-gian-tai-nha/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-tra-xoai-macchiato-kem-cheese");
  });

  // 301 Permanent Redirect for tra oi hong xi muoi
  app.get([
    "/tra-oi-hong-xi-muoi",
    "/tra-oi-hong-xi-muoi/",
    "/tra-oi-hong",
    "/tra-oi-hong/",
    "/cach-nau-tra-oi-hong-xi-muoi",
    "/cach-nau-tra-oi-hong-xi-muoi/",
    "/cach-lam-tra-oi-hong",
    "/cach-lam-tra-oi-hong/",
    "/cach-nau-tra-oi-hong",
    "/cach-nau-tra-oi-hong/",
    "/cach-lam-tra-oi-hong-xi-muoi-thom-ngon-giai-nhiet",
    "/cach-lam-tra-oi-hong-xi-muoi-thom-ngon-giai-nhiet/",
    "/cach-lam-tra-oi-hong-xi-muoi-thom-mat-giai-nhiet",
    "/cach-lam-tra-oi-hong-xi-muoi-thom-mat-giai-nhiet/",
    "/cach-lam-tra-oi-hong-xi-muoi-thom-mat-giai-nhiet-don-gian-tai-nha",
    "/cach-lam-tra-oi-hong-xi-muoi-thom-mat-giai-nhiet-don-gian-tai-nha/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-tra-oi-hong-xi-muoi");
  });

  // 301 Permanent Redirect for nuoc ep cam ca rot
  app.get([
    "/nuoc-ep-cam-ca-rot",
    "/nuoc-ep-cam-ca-rot/",
    "/cam-ca-rot",
    "/cam-ca-rot/",
    "/cach-nau-nuoc-ep-cam-ca-rot",
    "/cach-nau-nuoc-ep-cam-ca-rot/",
    "/cach-lam-cam-ca-rot",
    "/cach-lam-cam-ca-rot/",
    "/cach-lam-nuoc-ep-cam-ca-rot-thom-mat-giai-nhiet",
    "/cach-lam-nuoc-ep-cam-ca-rot-thom-mat-giai-nhiet/",
    "/cach-lam-nuoc-ep-cam-ca-rot-thom-mat-giai-nhiet-don-gian-tai-nha",
    "/cach-lam-nuoc-ep-cam-ca-rot-thom-mat-giai-nhiet-don-gian-tai-nha/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-nuoc-ep-cam-ca-rot");
  });

  // 301 Permanent Redirect for chan ga sa tac rut xuong
  app.get([
    "/chan-ga-sa-tac-rut-xuong",
    "/chan-ga-sa-tac-rut-xuong/",
    "/chan-ga-sa-tac",
    "/chan-ga-sa-tac/",
    "/cach-nau-chan-ga-sa-tac-rut-xuong",
    "/cach-nau-chan-ga-sa-tac-rut-xuong/",
    "/cach-lam-chan-ga-sa-tac",
    "/cach-lam-chan-ga-sa-tac/",
    "/cach-nau-chan-ga-sa-tac",
    "/cach-nau-chan-ga-sa-tac/",
    "/cach-lam-chan-ga-sa-tac-rut-xuong-chuan-vi",
    "/cach-lam-chan-ga-sa-tac-rut-xuong-chuan-vi/",
    "/cach-lam-chan-ga-sa-tac-dam-da-cay-nong-ben-moi-chuan-quan",
    "/cach-lam-chan-ga-sa-tac-dam-da-cay-nong-ben-moi-chuan-quan/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-chan-ga-sa-tac-rut-xuong");
  });

  // 301 Permanent Redirect for sun ga rang muoi ot
  app.get([
    "/sun-ga-rang-muoi-ot",
    "/sun-ga-rang-muoi-ot/",
    "/sun-ga-rang-muoi",
    "/sun-ga-rang-muoi/",
    "/cach-nau-sun-ga-rang-muoi-ot",
    "/cach-nau-sun-ga-rang-muoi-ot/",
    "/cach-lam-sun-ga-rang-muoi",
    "/cach-lam-sun-ga-rang-muoi/",
    "/cach-nau-sun-ga-rang-muoi",
    "/cach-nau-sun-ga-rang-muoi/",
    "/cach-lam-sun-ga-rang-muoi-ot-dam-da-cay-nong-ben-moi",
    "/cach-lam-sun-ga-rang-muoi-ot-dam-da-cay-nong-ben-moi/",
    "/cach-lam-sun-ga-rang-muoi-ot-dam-da-cay-nong-ben-moi-chuan-quan",
    "/cach-lam-sun-ga-rang-muoi-ot-dam-da-cay-nong-ben-moi-chuan-quan/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-sun-ga-rang-muoi-ot");
  });

  // 301 Permanent Redirect for bo to nuong ngoi
  app.get([
    "/bo-to-nuong-ngoi-bo-toi",
    "/bo-to-nuong-ngoi-bo-toi/",
    "/bo-to-nuong-ngoi",
    "/bo-to-nuong-ngoi/",
    "/cach-lam-bo-to-nuong-ngoi",
    "/cach-lam-bo-to-nuong-ngoi/",
    "/cach-lam-bo-to-nuong-ngoi-bo-toi",
    "/cach-lam-bo-to-nuong-ngoi-bo-toi/",
    "/cach-nau-bo-to-nuong-ngoi-bo-toi",
    "/cach-nau-bo-to-nuong-ngoi-bo-toi/",
    "/cach-lam-bo-to-nuong-ngoi-thom-ngon-ben-moi",
    "/cach-lam-bo-to-nuong-ngoi-thom-ngon-ben-moi/",
    "/cach-lam-bo-to-nuong-ngoi-da-gion-thit-mem-thom-lung-khoi-than",
    "/cach-lam-bo-to-nuong-ngoi-da-gion-thit-mem-thom-lung-khoi-than/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-nau-bo-to-nuong-ngoi");
  });

  // 301 Permanent Redirect for nem chua ran ha noi
  app.get([
    "/nem-chua-ran",
    "/nem-chua-ran/",
    "/nem-chua-ran-ha-noi",
    "/nem-chua-ran-ha-noi/",
    "/cach-nau-nem-chua-ran",
    "/cach-nau-nem-chua-ran/",
    "/cach-nau-nem-chua-ran-ha-noi",
    "/cach-nau-nem-chua-ran-ha-noi/",
    "/cach-lam-nem-chua-ran",
    "/cach-lam-nem-chua-ran/",
    "/cach-lam-nem-chua-ran-ha-noi-chuan-vi-pho-co",
    "/cach-lam-nem-chua-ran-ha-noi-chuan-vi-pho-co/",
    "/cach-lam-nem-chua-ran-pho-co",
    "/cach-lam-nem-chua-ran-pho-co/",
    "/cach-lam-nem-chua-ran-pho-co-vang-ruom",
    "/cach-lam-nem-chua-ran-pho-co-vang-ruom/",
    "/cach-lam-nem-chua-ran-pho-co-vang-ruom-gion-rum",
    "/cach-lam-nem-chua-ran-pho-co-vang-ruom-gion-rum/",
    "/cach-lam-nem-chua-ran-pho-co-vang-ruom-gion-rum-bat-bai-tai-nha",
    "/cach-lam-nem-chua-ran-pho-co-vang-ruom-gion-rum-bat-bai-tai-nha/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-nem-chua-ran-ha-noi");
  });

  // 301 Permanent Redirect for long bo xao dua chua
  app.get([
    "/long-bo-xao-dua-chua",
    "/long-bo-xao-dua-chua/",
    "/long-bo-xao-dua",
    "/long-bo-xao-dua/",
    "/cach-nau-long-bo-xao-dua-chua",
    "/cach-nau-long-bo-xao-dua-chua/",
    "/cach-nau-long-bo-xao-dua",
    "/cach-nau-long-bo-xao-dua/",
    "/cach-lam-long-bo-xao-dua",
    "/cach-lam-long-bo-xao-dua/",
    "/cach-lam-long-bo-xao-dua-chua-gion-ngon",
    "/cach-lam-long-bo-xao-dua-chua-gion-ngon/",
    "/cach-lam-long-bo-xao-dua-chua-gion-ngon-xanh-muot-chuan-bep-truong",
    "/cach-lam-long-bo-xao-dua-chua-gion-ngon-xanh-muot-chuan-bep-truong/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-long-bo-xao-dua-chua");
  });

  // 301 Permanent Redirect for tai heo sot thai
  app.get([
    "/tai-heo-sot-thai-chua-cay",
    "/tai-heo-sot-thai-chua-cay/",
    "/tai-heo-sot-thai",
    "/tai-heo-sot-thai/",
    "/cach-nau-tai-heo-sot-thai-chua-cay",
    "/cach-nau-tai-heo-sot-thai-chua-cay/",
    "/cach-nau-tai-heo-sot-thai",
    "/cach-nau-tai-heo-sot-thai/",
    "/cach-lam-tai-heo-sot-thai",
    "/cach-lam-tai-heo-sot-thai/",
    "/cach-lam-tai-heo-sot-thai-dam-da-ben-moi-chuan-quan",
    "/cach-lam-tai-heo-sot-thai-dam-da-ben-moi-chuan-quan/",
    "/cach-lam-tai-heo-sot-thai-dam-da-cay-nong-ben-moi-chuan-quan",
    "/cach-lam-tai-heo-sot-thai-dam-da-cay-nong-ben-moi-chuan-quan/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-tai-heo-sot-thai-chua-cay");
  });

  // 301 Permanent Redirect for bap bo ngam mam
  app.get([
    "/bap-bo-ngam-mam-tieu-so",
    "/bap-bo-ngam-mam-tieu-so/",
    "/bap-bo-ngam-mam",
    "/bap-bo-ngam-mam/",
    "/cach-nau-bap-bo-ngam-mam-tieu-so",
    "/cach-nau-bap-bo-ngam-mam-tieu-so/",
    "/cach-nau-bap-bo-ngam-mam",
    "/cach-nau-bap-bo-ngam-mam/",
    "/cach-lam-bap-bo-ngam-mam",
    "/cach-lam-bap-bo-ngam-mam/",
    "/cach-lam-bap-bo-ngam-mam-dam-da-ben-moi",
    "/cach-lam-bap-bo-ngam-mam-dam-da-ben-moi/",
    "/cach-lam-bap-bo-ngam-mam-dam-da-cay-nong-ben-moi-chuan-quan",
    "/cach-lam-bap-bo-ngam-mam-dam-da-cay-nong-ben-moi-chuan-quan/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-bap-bo-ngam-mam-tieu-so");
  });

  // 301 Permanent Redirect for long nuong sa te
  app.get([
    "/long-nuong",
    "/long-nuong/",
    "/long-nuong-sa-te",
    "/long-nuong-sa-te/",
    "/cach-nau-long-nuong",
    "/cach-nau-long-nuong/",
    "/cach-lam-long-nuong",
    "/cach-lam-long-nuong/",
    "/cach-nau-long-nuong-sa-te",
    "/cach-nau-long-nuong-sa-te/",
    "/cach-lam-long-nuong-sa-te-cay-gion-ben-moi",
    "/cach-lam-long-nuong-sa-te-cay-gion-ben-moi/",
    "/cach-lam-long-nuong-sa-te-gion-cay-than-hoa-chuan-vi",
    "/cach-lam-long-nuong-sa-te-gion-cay-than-hoa-chuan-vi/",
    "/cach-lam-long-nuong-sa-te-cay-gion-rum-than-hoa-thom-lung-moi-nhau",
    "/cach-lam-long-nuong-sa-te-cay-gion-rum-than-hoa-thom-lung-moi-nhau/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-long-nuong-sa-te");
  });

  // 301 Permanent Redirect for bun mam mien tay
  app.get([
    "/cach-lam-bun-mam-mien-tay",
    "/cach-lam-bun-mam-mien-tay/",
    "/cach-lam-bun-mam",
    "/cach-lam-bun-mam/",
    "/cach-nau-bun-mam",
    "/cach-nau-bun-mam/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-nau-bun-mam-mien-tay");
  });

  // 301 Permanent Redirect for bun nuoc leo soc trang
  app.get([
    "/cach-nau-bun-nuoc-leo",
    "/cach-nau-bun-nuoc-leo/",
    "/cach-lam-bun-nuoc-leo",
    "/cach-lam-bun-nuoc-leo/",
    "/cach-lam-bun-nuoc-leo-soc-trang",
    "/cach-lam-bun-nuoc-leo-soc-trang/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-nau-bun-nuoc-leo-soc-trang");
  });

  // 301 Permanent Redirect for lau mam mien tay
  app.get([
    "/lau-mam-mien-tay",
    "/lau-mam-mien-tay/",
    "/cach-lam-lau-mam-mien-tay",
    "/cach-lam-lau-mam-mien-tay/",
    "/lau-mam",
    "/lau-mam/",
    "/cach-lam-lau-mam",
    "/cach-lam-lau-mam/",
    "/cach-nau-lau-mam",
    "/cach-nau-lau-mam/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-nau-lau-mam-mien-tay");
  });

  // 301 Permanent Redirect for com ca kho to
  app.get([
    "/ca-kho-to",
    "/ca-kho-to/",
    "/cach-lam-ca-kho-to",
    "/cach-lam-ca-kho-to/",
    "/cach-nau-ca-kho-to",
    "/cach-nau-ca-kho-to/",
    "/com-ca-kho-to",
    "/com-ca-kho-to/",
    "/cach-lam-com-ca-kho-to",
    "/cach-lam-com-ca-kho-to/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-nau-com-ca-kho-to");
  });

  // 301 Permanent Redirect for com chay kho quet
  app.get([
    "/com-chay-kho-quet",
    "/com-chay-kho-quet/",
    "/cach-nau-com-chay-kho-quet",
    "/cach-nau-com-chay-kho-quet/",
    "/cach-lam-com-chay-kho-quet",
    "/cach-lam-com-chay-kho-quet/",
    "/com-chay-kho-quet-chay",
    "/com-chay-kho-quet-chay/",
    "/cach-nau-com-chay-kho-quet-chay",
    "/cach-nau-com-chay-kho-quet-chay/",
    "/cach-lam-com-chay-kho-quet-chay",
    "/cach-lam-com-chay-kho-quet-chay/",
    "/cach-nau-com-chay-kho-quet-top-mo",
    "/cach-nau-com-chay-kho-quet-top-mo/",
    "/cach-lam-com-chay-kho-quet-top-mo-gion-tan-sieu-ngon",
    "/cach-lam-com-chay-kho-quet-top-mo-gion-tan-sieu-ngon/",
    "/cach-nau-com-chay-kho-quet-top-mo-gion-tan-sieu-ngon",
    "/cach-nau-com-chay-kho-quet-top-mo-gion-tan-sieu-ngon/",
    "/kho-quet",
    "/kho-quet/",
    "/cach-lam-kho-quet",
    "/cach-lam-kho-quet/",
    "/cach-nau-kho-quet",
    "/cach-nau-kho-quet/",
    "/bau-luoc-kho-quet",
    "/bau-luoc-kho-quet/",
    "/com-nieu-kho-quet-chay",
    "/com-nieu-kho-quet-chay/",
    "/cach-nau-com-nieu-kho-quet-chay",
    "/cach-nau-com-nieu-kho-quet-chay/",
    "/cach-lam-com-nieu-kho-quet-chay",
    "/cach-lam-com-nieu-kho-quet-chay/",
    "/cach-nau-com-chay-kho-quet-dam-da-mem-mong-chuan-vi-me-nau",
    "/cach-nau-com-chay-kho-quet-dam-da-mem-mong-chuan-vi-me-nau/",
    "/cach-lam-com-chay-kho-quet-dam-da-mem-mong-chuan-vi-me-nau",
    "/cach-lam-com-chay-kho-quet-dam-da-mem-mong-chuan-vi-me-nau/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-com-chay-kho-quet-top-mo");
  });

  // 301 Permanent Redirect for chao ca loc
  app.get([
    "/chao-ca-loc",
    "/chao-ca-loc/",
    "/cach-lam-chao-ca-loc",
    "/cach-lam-chao-ca-loc/",
    "/chao-ca-loc-rau-dang",
    "/chao-ca-loc-rau-dang/",
    "/cach-nau-chao-ca-loc-rau-dang",
    "/cach-nau-chao-ca-loc-rau-dang/",
    "/cach-lam-chao-ca-loc-rau-dang",
    "/cach-lam-chao-ca-loc-rau-dang/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-nau-chao-ca-loc");
  });

  // 301 Permanent Redirect for lau ca keo la giang
  app.get([
    "/lau-ca-keo",
    "/lau-ca-keo/",
    "/cach-lam-lau-ca-keo",
    "/cach-lam-lau-ca-keo/",
    "/cach-nau-lau-ca-keo",
    "/cach-nau-lau-ca-keo/",
    "/lau-ca-keo-la-giang",
    "/lau-ca-keo-la-giang/",
    "/cach-lam-lau-ca-keo-la-giang",
    "/cach-lam-lau-ca-keo-la-giang/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-nau-lau-ca-keo-la-giang");
  });

  // 301 Permanent Redirect for vit nau chao
  app.get([
    "/vit-nau-chao",
    "/vit-nau-chao/",
    "/cach-lam-vit-nau-chao",
    "/cach-lam-vit-nau-chao/",
    "/vit-nau-chao-can-tho",
    "/vit-nau-chao-can-tho/",
    "/cach-nau-vit-nau-chao-can-tho",
    "/cach-nau-vit-nau-chao-can-tho/",
    "/cach-lam-vit-nau-chao-can-tho",
    "/cach-lam-vit-nau-chao-can-tho/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-nau-vit-nau-chao");
  });

  // 301 Permanent Redirect for ca loc nuong trui
  app.get([
    "/ca-loc-nuong",
    "/ca-loc-nuong/",
    "/cach-nau-ca-loc-nuong",
    "/cach-nau-ca-loc-nuong/",
    "/ca-loc-nuong-trui",
    "/ca-loc-nuong-trui/",
    "/cach-nau-ca-loc-nuong-trui",
    "/cach-nau-ca-loc-nuong-trui/",
    "/cach-lam-ca-loc-nuong",
    "/cach-lam-ca-loc-nuong/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-ca-loc-nuong-trui");
  });

  // 301 Permanent Redirect for goi xoai ca sac
  app.get([
    "/goi-xoai-ca-sac",
    "/goi-xoai-ca-sac/",
    "/goi-ca-sac",
    "/goi-ca-sac/",
    "/goi-xoai-xanh-ca-sac",
    "/goi-xoai-xanh-ca-sac/",
    "/cach-nau-goi-xoai-ca-sac",
    "/cach-nau-goi-xoai-ca-sac/",
    "/cach-lam-goi-ca-sac",
    "/cach-lam-goi-ca-sac/",
    "/cach-nau-goi-ca-sac",
    "/cach-nau-goi-ca-sac/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-goi-xoai-ca-sac");
  });

  // 301 Permanent Redirect for goi ngo sen tom thit
  app.get([
    "/goi-ngo-sen",
    "/goi-ngo-sen/",
    "/goi-ngo-sen-tom-thit",
    "/goi-ngo-sen-tom-thit/",
    "/cach-nau-goi-ngo-sen",
    "/cach-nau-goi-ngo-sen/",
    "/cach-nau-goi-ngo-sen-tom-thit",
    "/cach-nau-goi-ngo-sen-tom-thit/",
    "/cach-lam-goi-ngo-sen",
    "/cach-lam-goi-ngo-sen/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-goi-ngo-sen-tom-thit");
  });

  // 301 Permanent Redirect for com chien ca man
  app.get([
    "/com-ca-man",
    "/com-ca-man/",
    "/com-chien-ca-man",
    "/com-chien-ca-man/",
    "/cach-nau-com-ca-man",
    "/cach-nau-com-ca-man/",
    "/cach-nau-com-chien-ca-man",
    "/cach-nau-com-chien-ca-man/",
    "/cach-lam-com-ca-man",
    "/cach-lam-com-ca-man/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-com-chien-ca-man");
  });

  // 301 Permanent Redirect for banh xeo
  app.get([
    "/banh-xeo",
    "/banh-xeo/",
    "/banh-xeo-mien-tay",
    "/banh-xeo-mien-tay/",
    "/banh-xeo-tom-thit-gion",
    "/banh-xeo-tom-thit-gion/",
    "/cach-nau-banh-xeo",
    "/cach-nau-banh-xeo/",
    "/cach-do-banh-xeo",
    "/cach-do-banh-xeo/",
    "/cach-lam-banh-xeo-mien-tay",
    "/cach-lam-banh-xeo-mien-tay/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-banh-xeo");
  });

  // 301 Permanent Redirect for thit kho tau
  app.get([
    "/thit-kho-tau",
    "/thit-kho-tau/",
    "/com-thit-kho-tau",
    "/com-thit-kho-tau/",
    "/thit-kho-tau-nuoc-dua",
    "/thit-kho-tau-nuoc-dua/",
    "/cach-lam-thit-kho-tau",
    "/cach-lam-thit-kho-tau/",
    "/cach-nau-thit-kho-tau-nuoc-dua",
    "/cach-nau-thit-kho-tau-nuoc-dua/",
    "/cach-lam-thit-kho-tau-nuoc-dua",
    "/cach-lam-thit-kho-tau-nuoc-dua/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-nau-thit-kho-tau");
  });

  // 301 Permanent Redirect for bao tu ham tieu
  app.get([
    "/bao-tu-ham-tieu",
    "/bao-tu-ham-tieu/",
    "/bao-tu-ham-tieu-xanh",
    "/bao-tu-ham-tieu-xanh/",
    "/lau-bao-tu-ham-tieu",
    "/lau-bao-tu-ham-tieu/",
    "/cach-lam-bao-tu-ham-tieu",
    "/cach-lam-bao-tu-ham-tieu/",
    "/cach-nau-lau-bao-tu-ham-tieu",
    "/cach-nau-lau-bao-tu-ham-tieu/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-nau-bao-tu-ham-tieu");
  });

  // 301 Permanent Redirect for che buoi
  app.get([
    "/che-buoi",
    "/che-buoi/",
    "/che-buoi-an-giang",
    "/che-buoi-an-giang/",
    "/cach-nau-che-buoi",
    "/cach-nau-che-buoi/",
    "/cach-lam-che-buoi-an-giang",
    "/cach-lam-che-buoi-an-giang/",
    "/cach-nau-che-buoi-an-giang",
    "/cach-nau-che-buoi-an-giang/",
    "/cach-lam-che-buoi-khong-dang-nuoc-cot-dua-beo-bui",
    "/cach-lam-che-buoi-khong-dang-nuoc-cot-dua-beo-bui/",
    "/cach-nau-che-buoi-khong-dang-nuoc-cot-dua-beo-bui",
    "/cach-nau-che-buoi-khong-dang-nuoc-cot-dua-beo-bui/",
    "/cach-lam-che-buoi-an-giang-gion-san-sat-khong-dang-nuoc-cot-dua-beo-bui",
    "/cach-lam-che-buoi-an-giang-gion-san-sat-khong-dang-nuoc-cot-dua-beo-bui/",
    "/cach-nau-che-buoi-an-giang-gion-san-sat-khong-dang-nuoc-cot-dua-beo-bui",
    "/cach-nau-che-buoi-an-giang-gion-san-sat-khong-dang-nuoc-cot-dua-beo-bui/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-che-buoi");
  });

  // 301 Permanent Redirect for banh chuoi nuong nuoc cot dua
  app.get([
    "/banh-chuoi-nuong",
    "/banh-chuoi-nuong/",
    "/banh-chuoi-nuong-nuoc-cot-dua",
    "/banh-chuoi-nuong-nuoc-cot-dua/",
    "/banh-chuoi-nuong-cot-dua",
    "/banh-chuoi-nuong-cot-dua/",
    "/cach-lam-banh-chuoi-nuong",
    "/cach-lam-banh-chuoi-nuong/",
    "/cach-nau-banh-chuoi-nuong",
    "/cach-nau-banh-chuoi-nuong/",
    "/cach-nau-banh-chuoi-nuong-nuoc-cot-dua",
    "/cach-nau-banh-chuoi-nuong-nuoc-cot-dua/",
    "/cach-lam-banh-chuoi-nuong-cot-dua",
    "/cach-lam-banh-chuoi-nuong-cot-dua/",
    "/cach-nau-banh-chuoi-nuong-cot-dua",
    "/cach-nau-banh-chuoi-nuong-cot-dua/",
    "/cach-lam-banh-chuoi-nuong-cot-dua-thom-ngon",
    "/cach-lam-banh-chuoi-nuong-cot-dua-thom-ngon/",
    "/cach-nau-banh-chuoi-nuong-cot-dua-thom-ngon",
    "/cach-nau-banh-chuoi-nuong-cot-dua-thom-ngon/",
    "/cach-lam-banh-chuoi-nuong-cot-dua-thom-ngon-do-dep-deo-mem-de-lam",
    "/cach-lam-banh-chuoi-nuong-cot-dua-thom-ngon-do-dep-deo-mem-de-lam/",
    "/cach-nau-banh-chuoi-nuong-cot-dua-thom-ngon-do-dep-deo-mem-de-lam",
    "/cach-nau-banh-chuoi-nuong-cot-dua-thom-ngon-do-dep-deo-mem-de-lam/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-banh-chuoi-nuong-nuoc-cot-dua");
  });

  // 301 Permanent Redirect for canh chua chay
  app.get([
    "/canh-chua-chay",
    "/canh-chua-chay/",
    "/canh-chua-nam-chay",
    "/canh-chua-nam-chay/",
    "/canh-chua-dau-hu",
    "/canh-chua-dau-hu/",
    "/cach-nau-canh-chua-chay",
    "/cach-nau-canh-chua-chay/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-canh-chua-chay");
  });

  // 301 Permanent Redirect for banh xeo chay
  app.get([
    "/banh-xeo-chay",
    "/banh-xeo-chay/",
    "/banh-xeo-nam-chay",
    "/banh-xeo-nam-chay/",
    "/cach-nau-banh-xeo-chay",
    "/cach-nau-banh-xeo-chay/",
    "/cach-lam-banh-xeo-chay-thanh-dam-gion-tan",
    "/cach-lam-banh-xeo-chay-thanh-dam-gion-tan/",
    "/cach-nau-banh-xeo-chay-thanh-dam-gion-tan",
    "/cach-nau-banh-xeo-chay-thanh-dam-gion-tan/",
    "/cach-lam-banh-xeo-chay-thanh-dam-dam-da-chuan-com-chay",
    "/cach-lam-banh-xeo-chay-thanh-dam-dam-da-chuan-com-chay/",
    "/cach-nau-banh-xeo-chay-thanh-dam-dam-da-chuan-com-chay",
    "/cach-nau-banh-xeo-chay-thanh-dam-dam-da-chuan-com-chay/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-banh-xeo-chay");
  });

  // 301 Permanent Redirect for lau nam chay
  app.get([
    "/lau-nam-chay",
    "/lau-nam-chay/",
    "/cach-lam-lau-nam-chay",
    "/cach-lam-lau-nam-chay/",
    "/cach-nau-lau-nam-chay-thom-ngon-dam-da",
    "/cach-nau-lau-nam-chay-thom-ngon-dam-da/",
    "/cach-lam-lau-nam-chay-thom-ngon-dam-da",
    "/cach-lam-lau-nam-chay-thom-ngon-dam-da/",
    "/cach-lam-lau-nam-chay-thanh-dam-dam-da-chuan-com-chay",
    "/cach-lam-lau-nam-chay-thanh-dam-dam-da-chuan-com-chay/",
    "/cach-nau-lau-nam-chay-thanh-dam-dam-da-chuan-com-chay",
    "/cach-nau-lau-nam-chay-thanh-dam-dam-da-chuan-com-chay/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-nau-lau-nam-chay");
  });

  // 301 Permanent Redirect for com nieu bo sot tieu den
  app.get([
    "/com-nieu-singapore",
    "/com-nieu-singapore/",
    "/com-nieu-bo-sot-tieu-den",
    "/com-nieu-bo-sot-tieu-den/",
    "/com-nieu-bo-tieu-den",
    "/com-nieu-bo-tieu-den/",
    "/cach-nau-com-nieu-bo-sot-tieu-den",
    "/cach-nau-com-nieu-bo-sot-tieu-den/",
    "/cach-lam-com-nieu-bo-tieu-den",
    "/cach-lam-com-nieu-bo-tieu-den/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-com-nieu-bo-sot-tieu-den");
  });

  // 301 Permanent Redirect for consolidated Tan Binh cafe article (15 -> 23)
  app.get([
    "/kham-pha-15-quan-cafe-tan-binh-dep-chill-hien-nay",
    "/kham-pha-15-quan-cafe-tan-binh-dep-chill-hien-nay/",
    "/blog/kham-pha-15-quan-cafe-tan-binh-dep-chill-hien-nay",
    "/blog/kham-pha-15-quan-cafe-tan-binh-dep-chill-hien-nay/",
  ], (_req, res) => {
    return res.redirect(301, "/kham-pha-23-quan-cafe-tan-binh-dep-chill-hien-nay");
  });

  // 301 Permanent Redirect for consolidated pork soup articles
  app.get([
    "/cac-mon-canh-thit-heo-thanh-mat",
    "/cac-mon-canh-thit-heo-thanh-mat/",
    "/thit-heo-nau-canh-gi-ngon",
    "/thit-heo-nau-canh-gi-ngon/",
    "/canh-thit-heo-ngon",
    "/canh-thit-heo-ngon/",
    "/blog/cac-mon-canh-thit-heo-thanh-mat",
    "/blog/cac-mon-canh-thit-heo-thanh-mat/",
    "/blog/thit-heo-nau-canh-gi-ngon",
    "/blog/thit-heo-nau-canh-gi-ngon/",
    "/blog/canh-thit-heo-ngon",
    "/blog/canh-thit-heo-ngon/",
    "/blog/thit-heo-nau-canh-gi-ngon-goi-y-12-mon-canh-de-nau",
    "/blog/thit-heo-nau-canh-gi-ngon-goi-y-12-mon-canh-de-nau/",
  ], (_req, res) => {
    return res.redirect(301, "/thit-heo-nau-canh-gi-ngon-goi-y-12-mon-canh-de-nau");
  });

  // 301 Permanent Redirect for consolidated Thịt Ba Chỉ, Thịt Băm, and Cơm Bò Xào Cần Tỏi URLs
  app.get([
    "/mon-ngon-tu-thit-ba-chi",
    "/mon-ngon-tu-thit-ba-chi/",
    "/thit-ba-chi-lam-mon-gi-ngon-10-mon-ngon-tu-thit-ba-chi",
    "/thit-ba-chi-lam-mon-gi-ngon-10-mon-ngon-tu-thit-ba-chi/",
    "/thit-ba-roi-lam-mon-gi-ngon",
    "/thit-ba-roi-lam-mon-gi-ngon/",
    "/mon-ngon-tu-thit-ba-roi",
    "/mon-ngon-tu-thit-ba-roi/",
    "/blog/mon-ngon-tu-thit-ba-chi",
    "/blog/mon-ngon-tu-thit-ba-chi/",
    "/blog/thit-ba-chi-lam-mon-gi-ngon",
    "/blog/thit-ba-chi-lam-mon-gi-ngon/",
  ], (_req, res) => {
    return res.redirect(301, "/thit-ba-chi-lam-mon-gi-ngon");
  });

  app.get([
    "/mon-ngon-tu-thit-bam",
    "/mon-ngon-tu-thit-bam/",
    "/thit-heo-xay-lam-mon-gi-ngon",
    "/thit-heo-xay-lam-mon-gi-ngon/",
    "/mon-ngon-tu-thit-heo-xay",
    "/mon-ngon-tu-thit-heo-xay/",
    "/blog/mon-ngon-tu-thit-bam",
    "/blog/mon-ngon-tu-thit-bam/",
    "/blog/thit-bam-lam-mon-gi-ngon",
    "/blog/thit-bam-lam-mon-gi-ngon/",
  ], (_req, res) => {
    return res.redirect(301, "/thit-bam-lam-mon-gi-ngon");
  });

  app.get([
    "/cach-nau-com-bo-xao-can-toi",
    "/cach-nau-com-bo-xao-can-toi/",
    "/cach-nau-com-bo-xao-can-toi-thom-ngon-dam-da-chuan-quan",
    "/cach-nau-com-bo-xao-can-toi-thom-ngon-dam-da-chuan-quan/",
    "/cach-lam-com-bo-xao-can-toi-thom-ngon-dam-da-chuan-quan",
    "/cach-lam-com-bo-xao-can-toi-thom-ngon-dam-da-chuan-quan/",
    "/com-bo-xao-can-toi",
    "/com-bo-xao-can-toi/",
  ], (_req, res) => {
    return res.redirect(301, "/cach-lam-com-bo-xao-can-toi");
  });

  app.get(["/quan-tri", "/quan-tri/"], (_req, res) => {
    return res.redirect(301, "/admin");
  });

  // 301 Permanent Redirect for blog slug aliases to canonical post URL
  // Ensures any active post saved in Admin is ALWAYS served directly and never hijacked
  app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    const cleanPath = req.path.toLowerCase().replace(/^\//, '').replace(/\/$/, '');
    if (!cleanPath || cleanPath.startsWith("api") || cleanPath.startsWith("@") || cleanPath.includes(".")) {
      return next();
    }

    // 1. If cleanPath is an active custom post, ALWAYS allow direct serving
    const customPosts = loadCustomBlogPosts();
    const isDirectCustomPost = customPosts.some((p) => {
      const s = (p.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
      return s === cleanPath;
    });
    if (isDirectCustomPost) {
      return next();
    }

    // 2. Check dynamic aliases (from posts renamed in Admin)
    const dynamicAliases = loadDynamicAliases();
    if (dynamicAliases[cleanPath]) {
      const target = dynamicAliases[cleanPath];
      if (target.toLowerCase() !== cleanPath) {
        return res.redirect(301, `/${target}`);
      }
    }

    // 3. Check static BLOG_SLUG_ALIASES
    if (BLOG_SLUG_ALIASES[cleanPath]) {
      const target = BLOG_SLUG_ALIASES[cleanPath];
      if (target.toLowerCase() !== cleanPath) {
        return res.redirect(301, `/${target}`);
      }
    }

    next();
  });

  // Intercept deleted blog posts globally so deleted posts are NEVER served across any machine or browser
  app.use((req, res, next) => {
    if (req.method === "GET") {
      const cleanPath = req.path.toLowerCase().replace(/^\//, '').replace(/\/$/, '');
      const slug = cleanPath.replace(/^blog\//, '');
      if (slug) {
        const deleted = loadDeletedPostSlugs();
        if (deleted.includes(slug) || deleted.includes(cleanPath)) {
          return res.redirect(302, "/blog");
        }
      }
    }
    next();
  });

  // Serve /images/* directly from disk (public/images first, then dist/images) so newly uploaded images load immediately even when Vite watch is disabled
  app.use("/images", (req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    try {
      const cleanRel = decodeURIComponent(req.path || "").replace(/^\/+/, "");
      if (!cleanRel || cleanRel.includes("..")) return res.status(400).end();

      const publicRoot = path.resolve(process.cwd(), "public", "images");
      const distRoot = path.resolve(process.cwd(), "dist", "images");
      const publicImgPath = path.resolve(publicRoot, cleanRel);
      const distImgPath = path.resolve(distRoot, cleanRel);

      let targetFile: string | null = null;
      if (
        publicImgPath.startsWith(publicRoot + path.sep) &&
        fs.existsSync(publicImgPath) &&
        fs.statSync(publicImgPath).isFile()
      ) {
        targetFile = publicImgPath;
      } else if (
        distImgPath.startsWith(distRoot + path.sep) &&
        fs.existsSync(distImgPath) &&
        fs.statSync(distImgPath).isFile()
      ) {
        targetFile = distImgPath;
      }

      if (!targetFile) {
        return res.status(404).send("Image not found");
      }

      const ext = path.extname(targetFile).toLowerCase();
      const mimeTypes: Record<string, string> = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
        ".gif": "image/gif",
        ".svg": "image/svg+xml",
      };
      res.setHeader("Content-Type", mimeTypes[ext] || "application/octet-stream");
      res.setHeader("Cache-Control", isProduction ? "public, max-age=31536000, immutable" : "no-cache");
      return res.sendFile(targetFile);
    } catch {
      return res.status(400).end();
    }
  });

  const httpServer = http.createServer(app);

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: "spa",
    });

    // Handle HTML requests in dev mode to inject route-specific SEO meta tags
    app.use(async (req, res, next) => {
      if (
        req.method === "GET" &&
        !req.path.startsWith("/api") &&
        !req.path.startsWith("/@") &&
        !req.path.includes(".")
      ) {
        try {
          const cleanReq = req.path.replace(/\/$/, "") || "/";
          const devCatHub = cleanReq.startsWith("/blog/") ? getBlogCategoryBySlug(cleanReq) : null;
          if ((cleanReq === "/blog" || Boolean(devCatHub)) && req.query.page !== undefined) {
            const qPage = parseInt(String(req.query.page), 10);
            if (!Number.isFinite(qPage) || qPage <= 1) {
              return res.redirect(301, devCatHub ? devCatHub.path : "/blog");
            }
          }
          const slug = cleanReq.replace(/^\//, "").replace(/^blog\//, "").toLowerCase().trim();
          let overridePost: any = undefined;
          if (slug && cleanReq !== "/" && cleanReq !== "/blog" && !devCatHub && !SEO_ROUTES_CONFIG[cleanReq] && !slug.startsWith("cach-")) {
            const localMatch = loadCustomBlogPosts().some((p) => p.slug === slug || p.id === slug);
            if (!localMatch) {
              overridePost = await fetchSinglePostFromServerFirestore(slug);
            }
          }
          const rawHtml = fs.readFileSync(path.join(process.cwd(), "index.html"), "utf-8");
          const transformedHtml = await vite.transformIndexHtml(req.originalUrl, rawHtml);
          const seoHtml = injectSeoMeta(transformedHtml, req.originalUrl || req.path, overridePost);
          return res.status(200).set({
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-cache, no-store, must-revalidate",
            "Pragma": "no-cache",
            "Expires": "0",
          }).end(seoHtml);
        } catch (e) {
          return next(e);
        }
      }
      next();
    });

    app.use(vite.middlewares);
  } else {
    const distPath = fs.existsSync(path.join(process.cwd(), "dist", "index.html"))
      ? path.join(process.cwd(), "dist")
      : fs.existsSync(path.join(__dirname, "index.html"))
      ? __dirname
      : path.resolve(process.cwd(), "dist");

    const staticMiddleware = express.static(distPath, {
      index: false,
      redirect: false,
      maxAge: "1y",
      immutable: true,
      etag: true,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith(".html") || filePath.endsWith(".json")) {
          res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        } else if (filePath.includes("/assets/") || /\.(png|jpe?g|webp|svg|ico|woff2?|ttf|eot)$/i.test(filePath)) {
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        }
      },
    });

    // Only serve non-HTML static assets via express.static so all page routes use live injectSeoMeta
    app.use((req, res, next) => {
      if (req.path.includes(".") && !req.path.endsWith(".html") && !req.path.endsWith(".json")) {
        return staticMiddleware(req, res, next);
      }
      next();
    });

    app.get("*", async (req, res) => {
      const indexPath = path.join(distPath, "index.html");
      if (fs.existsSync(indexPath)) {
        const cleanReq = req.path.replace(/\/$/, "") || "/";
        const prodCatHub = cleanReq.startsWith("/blog/") ? getBlogCategoryBySlug(cleanReq) : null;
        if ((cleanReq === "/blog" || Boolean(prodCatHub)) && req.query.page !== undefined) {
          const qPage = parseInt(String(req.query.page), 10);
          if (!Number.isFinite(qPage) || qPage <= 1) {
            return res.redirect(301, prodCatHub ? prodCatHub.path : "/blog");
          }
        }
        const slug = cleanReq.replace(/^\//, "").replace(/^blog\//, "").toLowerCase().trim();
        let overridePost: any = undefined;
        if (slug && cleanReq !== "/" && cleanReq !== "/blog" && !prodCatHub && !SEO_ROUTES_CONFIG[cleanReq] && !slug.startsWith("cach-")) {
          const localMatch = loadCustomBlogPosts().some((p) => p.slug === slug || p.id === slug);
          if (!localMatch) {
            overridePost = await fetchSinglePostFromServerFirestore(slug);
          }
        }
        const rawHtml = fs.readFileSync(indexPath, "utf-8");
        const seoHtml = injectSeoMeta(rawHtml, req.originalUrl || req.path, overridePost);
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        return res.send(seoHtml);
      } else {
        res.status(404).send("Application dist index.html not found");
      }
    });
  }

  // Primary listener binds to internal port 3000 (required for reverse proxy routing in AI Studio containers)
  httpServer.on("error", (err: any) => {
    if (err.code === "EADDRINUSE") {
      console.warn(`Primary port ${DEFAULT_PORT} is already in use by another process.`);
    } else {
      console.error(`Server error on primary port ${DEFAULT_PORT}:`, err);
    }
  });

  httpServer.listen(DEFAULT_PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${DEFAULT_PORT} (${isProduction ? "production" : "development"} mode)`);
  });

  // Graceful shutdown handling for container platforms (Cloud Run / Docker)
  const shutdown = () => {
    console.log("Shutting down servers gracefully...");
    try {
      httpServer.close();
    } catch {
      // ignore
    }
    process.exit(0);
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
