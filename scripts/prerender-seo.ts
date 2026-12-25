import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { getAllSeoRoutes, RouteSeoMeta } from '../src/data/seoRoutes';
import { INITIAL_DISHES } from '../src/data/dishes';
import { INITIAL_BLOG_POSTS } from '../src/data/blogPosts';
import { getDishRecipe } from '../src/data/recipes';
import {
  getRecipeSlug,
  getRecipePath,
  getRecipeArticleTitle,
  formatRecipeIngredientsForSchema,
  findDishByRecipeSlug,
  getRecipeRating,
} from '../src/data/recipeSlugs';
import { REGIONAL_CUISINES } from '../src/data/regionalCuisine';
import { getBlogCategoryByName, getBlogCategoryBySlug, resolveEffectiveBlogCategory } from '../src/data/blogCategories';
import { buildFullArticleSsrHtml } from '../src/utils/ssrArticleHtml';
import {
  formatBlogSeoTitle,
  parseBlogPublishedIso,
  resolveBlogModifiedIso,
  resolveDisplayBlogAuthor,
} from '../src/utils/seoHelpers';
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
} from '../src/utils/ssrPageContent';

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

function escapeXml(unsafe: string) {
  if (!unsafe) return '';
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

interface CachedImageMeta {
  width: number;
  height: number;
  mimeType: string;
}

async function loadImageMetadataCache(): Promise<Map<string, CachedImageMeta>> {
  const cache = new Map<string, CachedImageMeta>();
  const publicDir = path.resolve(process.cwd(), 'public');
  if (!fs.existsSync(publicDir)) return cache;

  const formatToMime = (fmt?: string): string => {
    if (fmt === 'png') return 'image/png';
    if (fmt === 'webp') return 'image/webp';
    return 'image/jpeg';
  };

  const scanFile = async (filePath: string, keyPath: string) => {
    try {
      const meta = await sharp(filePath).metadata();
      if (meta.width && meta.height) {
        cache.set(keyPath.toLowerCase(), {
          width: meta.width,
          height: meta.height,
          mimeType: formatToMime(meta.format),
        });
      }
    } catch {}
  };

  const filesToScan: Array<{ filePath: string; keyPath: string }> = [];
  const imagesDir = path.join(publicDir, 'images');
  if (fs.existsSync(imagesDir)) {
    for (const file of fs.readdirSync(imagesDir)) {
      if (/\.(jpe?g|png|webp)$/i.test(file) && !file.startsWith('.')) {
        filesToScan.push({ filePath: path.join(imagesDir, file), keyPath: `/images/${file}` });
      }
    }
  }
  for (const rootImg of fs.readdirSync(publicDir)) {
    if (/^(?:og-.*\.(?:jpe?g|png|webp)|logo\.png)$/i.test(rootImg) && !rootImg.startsWith('.')) {
      filesToScan.push({ filePath: path.join(publicDir, rootImg), keyPath: `/${rootImg}` });
    }
  }
  const BATCH_SIZE = 16;
  for (let i = 0; i < filesToScan.length; i += BATCH_SIZE) {
    const batch = filesToScan.slice(i, i + BATCH_SIZE);
    await Promise.all(batch.map((item) => scanFile(item.filePath, item.keyPath)));
  }
  return cache;
}

function resolveCachedImageMeta(
  rawImage: string,
  cache?: Map<string, CachedImageMeta>
): CachedImageMeta | undefined {
  if (!cache || !rawImage) return undefined;
  let key = rawImage.trim();
  if (key.startsWith('http://') || key.startsWith('https://')) {
    try {
      key = new URL(key).pathname;
    } catch {
      return undefined;
    }
  }
  if (!key.startsWith('/')) key = `/${key}`;
  return cache.get(key.split('?')[0].toLowerCase());
}

function injectMeta(
  html: string,
  meta: RouteSeoMeta,
  matchedCustomPost?: any,
  compactDeletedJson?: string | null,
  allActiveBlogPosts?: BlogSsrCardItem[],
  imageMetaCache?: Map<string, CachedImageMeta>
) {
  const fullUrl = `https://angigio.com${meta.path === "/" ? "/" : meta.path}`;
  const canonicalUrl = meta.canonicalPath
    ? `https://angigio.com${meta.canonicalPath === "/" ? "/" : meta.canonicalPath}`
    : fullUrl;
  const effectiveTitle = matchedCustomPost?.seoTitle?.trim() || meta.title;
  const effectiveDesc = matchedCustomPost?.seoDescription?.trim() || meta.description;
  const safeTitle = escapeXml(effectiveTitle);
  const safeDesc = escapeXml(effectiveDesc);
  const safeKeywords = escapeXml(meta.keywords || '');
  const safeImageAlt = escapeXml(meta.imageAlt || effectiveTitle);
  const rawMetaImage = String(meta.image || '/images/default-dish.jpg').trim();
  const absMetaImage = rawMetaImage.startsWith('http')
    ? rawMetaImage
    : rawMetaImage.startsWith('data:')
      ? 'https://angigio.com/images/default-dish.jpg'
      : `https://angigio.com${rawMetaImage.startsWith('/') ? '' : '/'}${rawMetaImage}`;

  const cachedImgMeta = resolveCachedImageMeta(rawMetaImage, imageMetaCache);
  const ogImgType = cachedImgMeta?.mimeType || (absMetaImage.toLowerCase().endsWith('.png') ? 'image/png' : absMetaImage.toLowerCase().endsWith('.webp') ? 'image/webp' : 'image/jpeg');
  const ogImgWidth = String(cachedImgMeta?.width || 1200);
  const ogImgHeight = String(cachedImgMeta?.height || 630);

  let updatedHtml = html
    .replace(/<title>.*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(/<meta\s+name="title"\s+content=".*?"\s*\/?>/i, `<meta name="title" content="${safeTitle}" />`)
    .replace(/<meta\s+name="description"\s+content=".*?"\s*\/?>/i, `<meta name="description" content="${safeDesc}" />`)
    .replace(/<meta\s+name="keywords"\s+content=".*?"\s*\/?>/i, `<meta name="keywords" content="${safeKeywords}" />`)
    .replace(/<link\s+rel="canonical"\s+href=".*?"\s*\/?>/i, `<link rel="canonical" href="${canonicalUrl}" />`)
    .replace(/<link\s+rel="image_src"\s+href=".*?"\s*\/?>/i, `<link rel="image_src" href="${escapeXml(absMetaImage)}" />`)
    .replace(/<meta\s+property="og:title"\s+content=".*?"\s*\/?>/i, `<meta property="og:title" content="${safeTitle}" />`)
    .replace(/<meta\s+property="og:description"\s+content=".*?"\s*\/?>/i, `<meta property="og:description" content="${safeDesc}" />`)
    .replace(/<meta\s+property="og:url"\s+content=".*?"\s*\/?>/i, `<meta property="og:url" content="${canonicalUrl}" />`)
    .replace(/<meta\s+property="og:image"\s+content=".*?"\s*\/?>/i, `<meta property="og:image" content="${escapeXml(absMetaImage)}" />`)
    .replace(/<meta\s+property="og:image:type"\s+content=".*?"\s*\/?>/i, `<meta property="og:image:type" content="${ogImgType}" />`)
    .replace(/<meta\s+property="og:image:width"\s+content=".*?"\s*\/?>/i, `<meta property="og:image:width" content="${ogImgWidth}" />`)
    .replace(/<meta\s+property="og:image:height"\s+content=".*?"\s*\/?>/i, `<meta property="og:image:height" content="${ogImgHeight}" />`)
    .replace(/<meta\s+property="og:image:alt"\s+content=".*?"\s*\/?>/i, `<meta property="og:image:alt" content="${safeImageAlt}" />`)
    .replace(/<meta\s+name="twitter:title"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:title" content="${safeTitle}" />`)
    .replace(/<meta\s+name="twitter:description"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:description" content="${safeDesc}" />`)
    .replace(/<meta\s+name="twitter:url"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:url" content="${canonicalUrl}" />`)
    .replace(/<meta\s+name="twitter:image"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:image" content="${escapeXml(absMetaImage)}" />`)
    .replace(/<meta\s+name="twitter:image:alt"\s+content=".*?"\s*\/?>/i, `<meta name="twitter:image:alt" content="${safeImageAlt}" />`);

  const cleanPath = meta.path.replace(/\/$/, '') || '/';
  const catHubCfg = cleanPath.startsWith('/blog/') ? getBlogCategoryBySlug(cleanPath) : null;

  if (meta.noIndex || matchedCustomPost?.noIndex) {
    const robotsDirective = catHubCfg && !matchedCustomPost?.noIndex ? 'noindex, follow' : 'noindex, nofollow';
    updatedHtml = updatedHtml
      .replace(/<meta\s+name="robots"\s+content=".*?"\s*\/?>/i, `<meta name="robots" content="${robotsDirective}" />`)
      .replace(/<meta\s+name="googlebot"\s+content=".*?"\s*\/?>/i, `<meta name="googlebot" content="${robotsDirective}" />`)
      .replace(/<meta\s+name="bingbot"\s+content=".*?"\s*\/?>/i, `<meta name="bingbot" content="${robotsDirective}" />`);
  }

  // On non-homepage routes, replace the homepage graph (which embeds FAQPage, WebApplication & 12-item BreadcrumbList)
  // with lightweight site-wide Organization + WebSite identity so subpages never have duplicate BreadcrumbLists or off-page FAQs.
  if (meta.path !== '/') {
    const siteIdentityGraph = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Organization",
          "@id": "https://angigio.com/#organization",
          "name": "Hôm Nay Ăn Gì",
          "url": "https://angigio.com/",
          "email": "tranduc474@gmail.com",
          "sameAs": [
            "https://www.facebook.com/homnayanmongigio/",
            "https://www.tiktok.com/@gocnhacuaduc",
            "https://www.pinterest.com/homnayangigio/",
            "https://www.instagram.com/homnayangigio/"
          ],
          "contactPoint": {
            "@type": "ContactPoint",
            "telephone": "+84-385-522-474",
            "contactType": "customer service",
            "areaServed": "VN",
            "availableLanguage": ["Vietnamese", "vi"]
          },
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

  if (meta.isArticle) {
    const isRecipeRoute = (meta.path.startsWith('/cach-nau-') || meta.path.startsWith('/cach-lam-')) && meta.path !== '/cach-nau-mon-ngon';
    const blogLookupSlug = meta.path.replace(/^\//, '').replace(/^blog\//, '').toLowerCase().trim();
    const resolvedBlogPost = !isRecipeRoute
      ? (matchedCustomPost || INITIAL_BLOG_POSTS.find(p => p.slug === blogLookupSlug || (p.id && p.id === blogLookupSlug)))
      : undefined;

    const publishedTime = isRecipeRoute
      ? '2026-09-28T08:00:00+07:00'
      : parseBlogPublishedIso(resolvedBlogPost?.publishDate, resolvedBlogPost?.updatedAt);
    const modifiedTime = isRecipeRoute
      ? '2026-09-30T00:00:00+07:00'
      : resolveBlogModifiedIso(publishedTime, resolvedBlogPost?.updatedAt, meta.lastmod);
    const resolvedEffectiveBlogCat = !isRecipeRoute
      ? resolveEffectiveBlogCategory({
          slug: blogLookupSlug,
          id: resolvedBlogPost?.id,
          title: resolvedBlogPost?.title || meta.title,
          category: resolvedBlogPost?.category,
          categoryExplicit: resolvedBlogPost?.categoryExplicit,
        })
      : undefined;
    const articleSection = resolvedEffectiveBlogCat || resolvedBlogPost?.category || 'Bí quyết ẩm thực';
    const resolvedPrerenderAuthor = resolveDisplayBlogAuthor(resolvedBlogPost?.author, articleSection);
    const authorName = resolvedPrerenderAuthor.name;
    updatedHtml = updatedHtml.replace(
      /<meta\s+property="og:type"\s+content=".*?"\s*\/?>/i,
      `<meta property="og:type" content="article" />\n    <meta property="article:published_time" content="${escapeXml(publishedTime)}" />\n    <meta property="article:modified_time" content="${escapeXml(modifiedTime)}" />\n    <meta property="article:author" content="${escapeXml(authorName)}" />\n    <meta property="article:section" content="${escapeXml(articleSection)}" />`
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
      const syncedRating = getRecipeRating(targetDish.id, recipe);
      const ratingValue = syncedRating.ratingValue;
      const reviewCount = String(syncedRating.reviewCount);

      const dishTitle = recipe?.dishName || targetDish.vietnameseName || targetDish.name;
      const recipeTitle = recipe?.seoTitle || meta.title.replace(/\s*\|\s*(?:Hôm Nay Ăn Gì|Ăn Gì Giờ)$/i, '');
      const imageUrl = meta.image?.startsWith("http") ? meta.image : `https://angigio.com${meta.image}`;
      const rawCalories = recipe?.calories || targetDish.calories || '';
      const calNum = rawCalories ? (rawCalories.match(/(\d+)/)?.[1] || '480') : '480';
      const cleanCalories = `${calNum} calories`;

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
        : `cách nấu ${dishTitle.toLowerCase()}, công thức ${dishTitle.toLowerCase()}, cách làm ${dishTitle.toLowerCase()}, món ngon mỗi ngày`;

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
            "headline": `${recipeTitle} - Hướng dẫn chi tiết định lượng và các bước làm chuẩn vị`,
            "image": [imageUrl],
            "thumbnailUrl": imageUrl,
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
            "aggregateRating": {
              "@type": "AggregateRating",
              "ratingValue": ratingValue,
              "reviewCount": reviewCount,
              "bestRating": "5",
              "worstRating": "1"
            },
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
                "name": recipeTitle,
                "item": canonicalUrl
              }
            ]
          }
        ]
      };

      // Guarantee only one #recipe-jsonld exists in the prerendered HTML
      updatedHtml = updatedHtml.replace(
        /<script\s+id="recipe-jsonld"\s+type="application\/ld\+json">[\s\S]*?<\/script>\s*/gi,
        ''
      );
      updatedHtml = updatedHtml.replace(
        '</head>',
        `    <script id="recipe-jsonld" type="application/ld+json">\n${JSON.stringify(recipeSchema, null, 2)}\n    </script>\n    <script>window.__INITIAL_RECIPE__ = ${JSON.stringify(recipe).replace(/</g, '\\u003c')};</script>\n  </head>`
      );
    } else {
      const fullArtImage = absMetaImage;
      const cleanArtTitle = (matchedCustomPost?.title || meta.title)
        .replace(/\s*\|\s*(?:Hôm Nay Ăn Gì|Ăn Gì Giờ|Blog.*)$/i, '')
        .trim();
      const plainBodyWords = matchedCustomPost
        ? String(matchedCustomPost.htmlContent || matchedCustomPost.content || '')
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
          "description": effectiveDesc,
          "image": [fullArtImage],
          "datePublished": publishedTime,
          "dateModified": modifiedTime,
          ...(plainBodyWords > 0 ? { "wordCount": plainBodyWords } : {}),
          ...(meta.keywords ? { "keywords": meta.keywords } : {}),
          "articleSection": articleSection,
          "author": {
            "@type": "Person",
            "name": resolvedPrerenderAuthor.name,
            "jobTitle": resolvedPrerenderAuthor.role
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
            const artCatCfg = getBlogCategoryByName(articleSection);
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

      if (Array.isArray(matchedCustomPost?.faqs) && matchedCustomPost.faqs.length > 0) {
        graphNodes.push({
          "@type": "FAQPage",
          "@id": `${canonicalUrl}#faq`,
          "mainEntity": matchedCustomPost.faqs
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

  // Inject ONLY the single matching custom post on its own article route (cuts ~384 KB bloat from every HTML file)
  if (matchedCustomPost) {
    try {
      const compactSingle = JSON.stringify([matchedCustomPost]).replace(/</g, '\\u003c');
      updatedHtml = updatedHtml.replace(
        '</head>',
        `    <script>window.__INITIAL_CUSTOM_POSTS__ = ${compactSingle};</script>\n  </head>`
      );
    } catch {}
  }

  // Inject compact deleted posts list only on blog/home routes when tiny (<= 8 KB)
  const slug = cleanPath.replace(/^\//, '').replace(/^\/?blog\//, '').toLowerCase().trim();
  const isRecipeOrArticle = meta.isArticle || meta.path.startsWith('/cach-nau-') || meta.path.startsWith('/cach-lam-');

  if (compactDeletedJson && compactDeletedJson.length <= 8192 && (cleanPath === '/' || cleanPath === '/blog' || Boolean(catHubCfg) || meta.isArticle)) {
    updatedHtml = updatedHtml.replace(
      '</head>',
      `    <script>window.__INITIAL_DELETED_POSTS__ = ${compactDeletedJson};</script>\n  </head>`
    );
  }

  // Inject route-specific JSON-LD for /ai-goi-y-mon-an, /blog, /blog/:cat, trust/legal & hub routes
  const fullCanonicalUrl = `https://angigio.com${meta.canonicalPath || (cleanPath === '/' ? '/' : cleanPath)}`;
  if (cleanPath === '/ai-goi-y-mon-an') {
    const aiSchema = buildAiAdvisorSchemaJsonLd();
    updatedHtml = updatedHtml.replace(
      '</head>',
      `    <script id="ai-advisor-jsonld" type="application/ld+json">\n${JSON.stringify(aiSchema, null, 2)}\n    </script>\n  </head>`
    );
  } else if (cleanPath === '/blog' || Boolean(catHubCfg)) {
    const blogSchema = buildBlogIndexSchemaJsonLd(allActiveBlogPosts || [], 1, catHubCfg);
    updatedHtml = updatedHtml.replace(
      '</head>',
      `    <script id="blog-index-jsonld" type="application/ld+json">\n${JSON.stringify(blogSchema, null, 2)}\n    </script>\n  </head>`
    );
  } else if (cleanPath === '/lien-he') {
    const contactSchema = buildContactSchemaJsonLd();
    updatedHtml = updatedHtml.replace(
      '</head>',
      `    <script id="contact-page-jsonld" type="application/ld+json">\n${JSON.stringify(contactSchema, null, 2)}\n    </script>\n  </head>`
    );
  } else if (cleanPath !== '/' && !meta.isArticle && !meta.noIndex) {
    const matchedRegionForSchema = REGIONAL_CUISINES.find((r) => r.path === cleanPath);
    const breadcrumbLabel =
      cleanPath === '/gioi-thieu'
        ? 'Giới Thiệu'
        : cleanPath === '/chinh-sach-bao-mat'
          ? 'Chính Sách Bảo Mật'
          : cleanPath === '/dieu-khoan-su-dung'
            ? 'Điều Khoản Sử Dụng'
            : cleanPath === '/chinh-sach-bien-tap'
              ? 'Chính Sách Biên Tập'
              : cleanPath === '/vong-quay'
              ? 'Vòng Quay Ăn Gì'
              : cleanPath === '/lich-an-theo-tuan'
                ? 'Lịch Ăn Theo Tuần'
                : cleanPath === '/mon-ngon'
                  ? 'Thực Đơn 160+ Món Ngon'
                  : cleanPath === '/do-uong-an-vat'
                    ? 'Đồ Uống & Ăn Vặt'
                    : cleanPath === '/am-thuc-vung-mien'
                      ? 'Ẩm Thực Vùng Miền'
                      : cleanPath === '/thuc-don-moi-ngay'
                        ? 'Thực Đơn Mỗi Ngày'
                        : cleanPath === '/cach-nau-mon-ngon'
                          ? 'Cách Nấu Món Ngon'
                          : cleanPath === '/quan-ngon'
                            ? 'Top Quán Ngon Gần Bạn'
                            : matchedRegionForSchema
                              ? matchedRegionForSchema.name
                              : meta.h1 || effectiveTitle;
    const isCollectionRoute =
      cleanPath === '/mon-ngon' ||
      cleanPath === '/cach-nau-mon-ngon' ||
      cleanPath === '/do-uong-an-vat' ||
      cleanPath === '/am-thuc-vung-mien' ||
      cleanPath === '/thuc-don-moi-ngay' ||
      cleanPath === '/quan-ngon' ||
      cleanPath === '/lich-an-theo-tuan' ||
      Boolean(matchedRegionForSchema);
    const pageType =
      cleanPath === '/gioi-thieu'
        ? 'AboutPage'
        : isCollectionRoute
          ? 'CollectionPage'
          : 'WebPage';
    const webPageSchema = buildWebPageBreadcrumbJsonLd(
      fullCanonicalUrl,
      effectiveTitle,
      effectiveDesc,
      breadcrumbLabel,
      pageType,
      {
        imageUrl: absMetaImage,
        ...(matchedRegionForSchema
          ? { parentBreadcrumb: { name: 'Ẩm Thực Vùng Miền', item: 'https://angigio.com/am-thuc-vung-mien' } }
          : {}),
      }
    );
    updatedHtml = updatedHtml.replace(
      '</head>',
      `    <script id="webpage-jsonld" type="application/ld+json">\n${JSON.stringify(webPageSchema, null, 2)}\n    </script>\n  </head>`
    );
  }

  // Inject rich semantic route-specific content into <div id="root"> for crawlers (Googlebot, Bingbot)
  let pageH1 = meta.h1 || meta.title.replace(/\s*\|\s*(?:Hôm Nay Ăn Gì|Ăn Gì Giờ|Blog.*)$/i, '');
  let extraContent = '';
  let fullArticleHtmlWrapper: string | null = null;

  if (cleanPath === '/') {
    extraContent = `<img src="/og-home.jpg" alt="${safeImageAlt}" width="1200" height="630" />`;
  } else if (cleanPath === '/ai-goi-y-mon-an') {
    fullArticleHtmlWrapper = buildAiAdvisorSsrHtml();
  } else if (cleanPath === '/blog' || Boolean(catHubCfg)) {
    fullArticleHtmlWrapper = buildBlogIndexSsrHtml(allActiveBlogPosts || [], catHubCfg ? 1 : undefined, catHubCfg);
  } else if (cleanPath === '/lien-he') {
    fullArticleHtmlWrapper = buildContactSsrHtml();
  } else if (cleanPath === '/gioi-thieu') {
    fullArticleHtmlWrapper = buildAboutSsrHtml();
  } else if (cleanPath === '/chinh-sach-bao-mat') {
    fullArticleHtmlWrapper = buildPrivacySsrHtml();
  } else if (cleanPath === '/dieu-khoan-su-dung') {
    fullArticleHtmlWrapper = buildTermsSsrHtml();
  } else if (cleanPath === '/chinh-sach-bien-tap') {
    fullArticleHtmlWrapper = buildEditorialPolicySsrHtml();
  } else if ((meta.path.startsWith('/cach-nau-') || meta.path.startsWith('/cach-lam-')) && meta.path !== '/cach-nau-mon-ngon') {
    const td = INITIAL_DISHES.find(d => `/${getRecipeSlug(d)}` === meta.path || meta.path === `/${d.id}`) || findDishByRecipeSlug(meta.path, INITIAL_DISHES);
    if (td) {
      const rec = getDishRecipe(td);
      pageH1 = getRecipeArticleTitle(td, rec);
      const ssrRating = getRecipeRating(td.id, rec);
      const CATEGORY_DISPLAY: Record<string, string> = {
        com: 'Cơm & Xôi',
        com_xoi: 'Cơm & Xôi',
        bun_pho: 'Bún, Phở & Mì',
        bun_pho_mi: 'Bún, Phở & Mì',
        banhmi_cuon: 'Bánh Mì & Cuốn',
        nuong_chien: 'Nướng & Chiên',
        lau_chao: 'Lẩu & Cháo',
        lau_nuong: 'Lẩu & Cháo',
        salad_monnhe: 'Món Xào & Nộm',
        healthy: 'Món Xào & Nộm',
        do_chay: 'Món Chay',
        mon_nhau: 'Món Nhậu',
        an_vat: 'Ăn Vặt & Uống',
        do_uong: 'Ăn Vặt & Uống',
      };
      const curTags = new Set((td.popularTags || []).map((t: string) => t.toLowerCase().trim()));
      let idHash = 0;
      for (let i = 0; i < td.id.length; i++) {
        idHash = (idHash * 31 + td.id.charCodeAt(i)) >>> 0;
      }
      const relatedDishes = INITIAL_DISHES.filter((cand) => cand.id !== td.id)
        .map((cand, idx) => {
          let score = cand.category === td.category ? 10 : 0;
          if (Array.isArray(cand.popularTags)) {
            for (const t of cand.popularTags) {
              if (curTags.has(t.toLowerCase().trim())) score += 4;
            }
          }
          const tie = ((idx + idHash) % INITIAL_DISHES.length) / INITIAL_DISHES.length;
          return { cand, rank: score + tie };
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
        description: rec?.description || td.description || effectiveDesc,
        dishName: rec?.dishName || td.vietnameseName || td.name,
        calories: rec?.calories || td.calories,
        categoryLabel: CATEGORY_DISPLAY[td.category] || 'Món Ngon',
        imageUrl: absMetaImage,
        imageAlt: safeImageAlt,
        imageWidth: cachedImgMeta?.width,
        imageHeight: cachedImgMeta?.height,
        ratingValue: ssrRating.ratingValue,
        reviewCount: String(ssrRating.reviewCount),
        prepTime: rec?.prepTime || '15 phút',
        cookTime: rec?.cookTime || '25 phút',
        difficulty: rec?.difficulty || 'Dễ',
        servings: rec?.servings || '3 - 4 người',
        ingredients: rec?.ingredients || [{ category: 'Nguyên liệu chính', items: [`${td.vietnameseName} tươi sạch`, 'Gia vị cơ bản'] }],
        steps: rec?.steps || [{ step: 1, title: 'Sơ chế & Chế biến', description: td.description }],
        chefSecret: rec?.chefSecret,
        recommendedSauce: rec?.recommendedSauce,
        relatedDishes,
      });
    }
  } else if (cleanPath === '/cach-nau-mon-ngon') {
    fullArticleHtmlWrapper = buildAppHubSsrHtml({
      path: cleanPath,
      breadcrumbName: 'Cách Nấu Món Ngon',
      h1: pageH1,
      description: effectiveDesc,
      imageUrl: absMetaImage,
      imageAlt: safeImageAlt,
      highlights: [
        'Hơn 210+ công thức nấu món ngon gia đình 3 miền Bắc – Trung – Nam với định lượng nguyên liệu chi tiết.',
        'Hướng dẫn từng bước kèm mức lửa, thời gian nấu, mục tiêu đạt chuẩn và mẹo vặt từ bếp trưởng.',
        'Tùy chọn chuyển nhanh đặt món qua ShopeeFood, GrabFood, BeFood nếu bạn bận rộn.',
      ],
      links: INITIAL_DISHES.map((d) => ({
        href: getRecipePath(d),
        label: `Cách làm ${d.vietnameseName}`,
        desc: d.description,
      })),
    });
  } else if (cleanPath === '/mon-ngon' || cleanPath === '/do-uong-an-vat' || cleanPath === '/vong-quay' || cleanPath === '/lich-an-theo-tuan' || cleanPath === '/thuc-don-moi-ngay' || cleanPath === '/am-thuc-vung-mien' || cleanPath === '/quan-ngon') {
    const matchedDishes =
      cleanPath === '/do-uong-an-vat'
        ? INITIAL_DISHES.filter((d) => d.category === 'an_vat' || d.category === 'do_uong').slice(0, 24)
        : cleanPath === '/mon-ngon'
          ? INITIAL_DISHES.filter((d) => d.category !== 'do_uong' && d.category !== 'an_vat').slice(0, 24)
          : INITIAL_DISHES.slice(0, 24);
    const regionalLinks =
      cleanPath === '/am-thuc-vung-mien'
        ? REGIONAL_CUISINES.map((r) => ({
            href: r.path,
            label: `${r.name} – ${r.title}`,
            desc: r.description,
          }))
        : [];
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
    const highlightsMap: Record<string, string[]> = {
      '/vong-quay': [
        'Chốt món nhanh trong 3 giây với bánh xe ngẫu nhiên mượt mà.',
        'Lọc món theo bữa sáng, trưa, tối, mức ngân sách và khẩu vị ăn chay hoặc ăn vặt.',
        'Mở tìm quán ngon gần bạn trên ShopeeFood, GrabFood, BeFood và Google Maps ngay sau khi quay trúng món.',
      ],
      '/lich-an-theo-tuan': [
        'Lập thực đơn 7 ngày từ Thứ 2 đến Chủ Nhật tự động chống trùng món liên tiếp.',
        'Tính toán tổng calo tham khảo và chi phí dự kiến cho từng bữa sáng, trưa, tối.',
        'Đổi từng món linh hoạt hoặc xuất danh sách nguyên liệu đi chợ nhanh.',
      ],
      '/mon-ngon': [
        'Hơn 160+ món ngon Việt Nam đầy đủ Cơm, Bún, Phở, Lẩu Nướng, Hải Sản, Món Chay và Ăn Vặt.',
        'Tra cứu nhanh theo vùng miền, nguyên liệu, mức giá từ 20k đến tiệc gia đình.',
      ],
      '/do-uong-an-vat': [
        'Tổng hợp 35+ thức uống và món ăn vặt xế chiều được yêu thích nhất.',
        'Gợi ý kèm công thức tự pha chế tại nhà hoặc đặt ship nhanh quanh bạn.',
      ],
      '/am-thuc-vung-mien': [
        'Khám phá tinh hoa ẩm thực Bắc – Trung – Nam và Miền Tây sông nước.',
        'Đặc trưng vị giác, nguyên liệu biểu tượng và công thức món đặc sản chuẩn bản địa.',
      ],
      '/thuc-don-moi-ngay': [
        'Gợi ý mâm cơm gia đình đủ chất cân bằng món mặn, món canh, món xào và tráng miệng.',
        'Phù hợp cả cơm trưa văn phòng nhanh gọn lẫn mâm cơm tối quây quần.',
      ],
      '/quan-ngon': [
        'Tổng hợp địa chỉ quán ngon lâu đời tại Hà Nội, TP.HCM, Đà Nẵng, Hải Phòng và Cần Thơ.',
        'Liên kết mở nhanh ShopeeFood, GrabFood, BeFood và chỉ đường Google Maps.',
      ],
    };
    const labelMap: Record<string, string> = {
      '/vong-quay': 'Vòng Quay Ăn Gì',
      '/lich-an-theo-tuan': 'Lịch Ăn Theo Tuần',
      '/mon-ngon': 'Thực Đơn 160+ Món Ngon',
      '/do-uong-an-vat': 'Đồ Uống & Ăn Vặt',
      '/am-thuc-vung-mien': 'Ẩm Thực Vùng Miền',
      '/thuc-don-moi-ngay': 'Thực Đơn Mỗi Ngày',
      '/quan-ngon': 'Top Quán Ngon Gần Bạn',
    };
    fullArticleHtmlWrapper = buildAppHubSsrHtml({
      path: cleanPath,
      breadcrumbName: labelMap[cleanPath] || pageH1,
      h1: pageH1,
      description: effectiveDesc,
      imageUrl: absMetaImage,
      imageAlt: safeImageAlt,
      highlights: highlightsMap[cleanPath] || [],
      links: [
        ...regionalLinks,
        ...cafeGuideLinks,
        ...matchedDishes.map((d) => ({
          href: getRecipePath(d),
          label: `${d.vietnameseName} (${d.priceRange})`,
          desc: d.description,
        })),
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
        links: regionDishList.map((d) => ({
          href: getRecipePath(d),
          label: `Cách làm ${d.vietnameseName}`,
          desc: d.description,
        })),
      });
    } else {
      const bp = matchedCustomPost || INITIAL_BLOG_POSTS.find(p => p.slug === slug || (p.id && p.id === slug));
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
        const relatedCandidates = (allActiveBlogPosts || [])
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

  const staticTrustFooterSrOnly = `<footer class="sr-only"><nav aria-label="Liên kết chân trang"><a href="/blog">Blog Ẩm Thực</a> <a href="/blog/quan-cafe">Quán Cafe</a> <a href="/blog/quan-an">Quán Ăn</a> <a href="/blog/quan-nhau">Quán Nhậu</a> <a href="/blog/goi-y-thuc-don">Gợi Ý Thực Đơn</a> <a href="/blog/bi-quyet-nau-an">Bí Quyết Nấu Ăn</a> <a href="/blog/meo-nha-bep">Mẹo Nhà Bếp</a> <a href="/blog/van-hoa-am-thuc">Văn Hóa Ẩm Thực</a> <a href="/blog/dinh-duong-suc-khoe">Dinh Dưỡng &amp; Sức Khỏe</a> <a href="/goi-y-nhung-quan-cafe-gan-day-dep-dang-ghe-tai-hcm">Gợi Ý Những Quán Cafe Gần Đây - Đẹp Đáng Ghé Tại HCM</a> <a href="/review-cafe-quan-1-dep-chill">Review Cafe Quận 1 - 30 Quán Cà Phê Đẹp, Chill Và Đáng Ghé Nhất Sài Gòn</a> <a href="/top-quan-cafe-quan-3-dep-chill-va-dang-trai-nghiem">Top Quán Cafe Quận 3 Đẹp, Chill Và Đáng Trải Nghiệm</a> <a href="/review-17-quan-cafe-phu-nhuan-dep-chill-hien-nay">Review 26 Quán Cafe Phú Nhuận Đẹp Chill Hiện Nay</a> <a href="/gioi-thieu">Giới Thiệu</a> <a href="/lien-he">Liên Hệ</a> <a href="/chinh-sach-bao-mat">Chính Sách Bảo Mật</a> <a href="/dieu-khoan-su-dung">Điều Khoản Sử Dụng</a> <a href="/chinh-sach-bien-tap">Chính Sách Biên Tập</a> <a href="https://www.facebook.com/homnayanmongigio/" rel="noopener noreferrer">Facebook</a> <a href="https://www.tiktok.com/@gocnhacuaduc" rel="noopener noreferrer">TikTok</a> <a href="https://www.pinterest.com/homnayangigio/" rel="noopener noreferrer">Pinterest</a> <a href="https://www.instagram.com/homnayangigio/" rel="noopener noreferrer">Instagram</a> <a href="https://zalo.me/0385522474" rel="noopener noreferrer">Zalo</a></nav><p>Liên hệ: <a href="mailto:tranduc474@gmail.com">tranduc474@gmail.com</a></p></footer>`;
  const staticTrustFooterVisible = `<footer style="margin-top: 2rem; padding-top: 1rem; border-top: 1px solid #e7e5e4; font-size: 0.85rem; color: #57534e;"><nav aria-label="Liên kết chân trang" style="display: flex; flex-wrap: wrap; gap: 0.75rem 1.25rem;"><a href="/" style="color: #ea580c;">Trang Chủ</a><a href="/blog" style="color: #ea580c;">Blog Ẩm Thực</a><a href="/gioi-thieu" style="color: #ea580c;">Giới Thiệu</a><a href="/lien-he" style="color: #ea580c;">Liên Hệ</a><a href="/chinh-sach-bao-mat" style="color: #ea580c;">Chính Sách Bảo Mật</a><a href="/dieu-khoan-su-dung" style="color: #ea580c;">Điều Khoản Sử Dụng</a><a href="/chinh-sach-bien-tap" style="color: #ea580c;">Chính Sách Biên Tập</a></nav></footer>`;

  const pageDesc = effectiveDesc || '';
  const crawlerHeader = fullArticleHtmlWrapper
    ? fullArticleHtmlWrapper
    : cleanPath === '/'
      ? `<header class="sr-only"><h1>${escapeXml(pageH1)}</h1><p>${escapeXml(pageDesc)}</p>${extraContent}</header>${staticTrustFooterSrOnly}`
      : `<header id="prerender-content" style="max-width: 56rem; margin: 2rem auto; padding: 0 1rem; font-family: 'Be Vietnam Pro', system-ui, sans-serif; color: #1c1917;"><h1 style="font-size: 1.75rem; font-weight: 800; line-height: 1.3; margin-bottom: 0.75rem; color: #0c0a09;">${escapeXml(pageH1)}</h1><p style="color: #57534e; font-size: 0.95rem; line-height: 1.6; margin-bottom: 1.25rem;">${escapeXml(pageDesc)}</p>${extraContent}${staticTrustFooterVisible}</header>`;

  if (updatedHtml.includes('<div id="root">')) {
    updatedHtml = updatedHtml.replace(
      /<div id="root">[\s\S]*?<\/div>/,
      `<div id="root">\n      ${crawlerHeader}\n    </div>`
    );
  }

  return updatedHtml;
}

function buildUrlsetXml(entries: Array<{ loc: string; lastmod: string; imageLoc?: string; imageTitle?: string }>): string {
  const blocks = entries.map((e) => {
    const imgBlock = e.imageLoc
      ? `\n    <image:image>\n      <image:loc>${escapeXml(e.imageLoc)}</image:loc>\n      <image:title>${escapeXml(e.imageTitle || '')}</image:title>\n    </image:image>`
      : '';
    return `  <url>\n    <loc>${escapeXml(e.loc)}</loc>\n    <lastmod>${e.lastmod}</lastmod>${imgBlock}\n  </url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${blocks.join('\n')}
</urlset>
`;
}

function maxLastmod(entries: Array<{ lastmod: string }>): string {
  let max = '';
  for (const e of entries) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(e.lastmod) && e.lastmod > max) {
      max = e.lastmod;
    }
  }
  return max;
}

function generateSplitSitemaps(
  routes: Record<string, RouteSeoMeta>,
  redirectAliases: Record<string, string> = {},
  vercelRedirectSources: Set<string> = new Set(),
  deletedSlugs: Set<string> = new Set()
) {
  const recipePaths = new Set<string>(
    INITIAL_DISHES.map((d) => `/${getRecipeSlug(d)}`.replace(/\/+$/, '').toLowerCase())
  );

  const pagesEntries: Array<{ loc: string; lastmod: string; imageLoc?: string; imageTitle?: string }> = [];
  const recipesEntries: Array<{ loc: string; lastmod: string; imageLoc?: string; imageTitle?: string }> = [];
  const blogEntries: Array<{ loc: string; lastmod: string; imageLoc?: string; imageTitle?: string }> = [];

  for (const meta of Object.values(routes)) {
    if (meta.isAlias || meta.noIndex) continue;
    const rawPath = meta.path || '/';
    if (rawPath.includes('?')) continue;
    const clean = rawPath.replace(/\/+$/, '').toLowerCase() || '/';
    if (clean === '/admin' || clean === '/quan-tri') continue;
    if (deletedSlugs.has(clean.replace(/^\//, ''))) continue;
    if (meta.canonicalPath && meta.canonicalPath.replace(/\/+$/, '').toLowerCase() !== clean) continue;
    if (redirectAliases[clean] || vercelRedirectSources.has(clean)) continue;

    const loc = `https://angigio.com${meta.path === '/' ? '/' : meta.path}`;
    const lastmod = meta.lastmod && /^\d{4}-\d{2}-\d{2}$/.test(meta.lastmod) ? meta.lastmod : '2026-09-24';
    const imageLoc = meta.image
      ? (meta.image.startsWith('http') ? meta.image : `https://angigio.com${meta.image}`)
      : undefined;
    const imageTitle = meta.imageAlt || meta.title;
    const entry = { loc, lastmod, imageLoc, imageTitle };

    if (recipePaths.has(clean)) {
      recipesEntries.push(entry);
    } else if (clean === '/blog' || clean.startsWith('/blog/') || meta.isArticle) {
      blogEntries.push(entry);
    } else {
      pagesEntries.push(entry);
    }
  }

  const pagesXml = buildUrlsetXml(pagesEntries);
  const recipesXml = buildUrlsetXml(recipesEntries);
  const blogXml = buildUrlsetXml(blogEntries);

  const sitemapItem = (name: string, lm: string) =>
    lm
      ? `  <sitemap>\n    <loc>https://angigio.com/${name}</loc>\n    <lastmod>${lm}</lastmod>\n  </sitemap>`
      : `  <sitemap>\n    <loc>https://angigio.com/${name}</loc>\n  </sitemap>`;

  const indexXml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapItem('sitemap-pages.xml', maxLastmod(pagesEntries))}
${sitemapItem('sitemap-recipes.xml', maxLastmod(recipesEntries))}
${sitemapItem('sitemap-blog.xml', maxLastmod(blogEntries))}
</sitemapindex>
`;

  return { indexXml, pagesXml, recipesXml, blogXml, counts: { pages: pagesEntries.length, recipes: recipesEntries.length, blog: blogEntries.length } };
}

async function generateStaticHtmlPages() {
  const distDir = path.resolve(process.cwd(), 'dist');
  const indexHtmlPath = path.join(distDir, 'index.html');

  if (!fs.existsSync(indexHtmlPath)) {
    console.error('dist/index.html not found! Run vite build first.');
    return;
  }

  const imageMetaCache = await loadImageMetadataCache();
  const baseHtml = fs.readFileSync(indexHtmlPath, 'utf-8');
  const routes: Record<string, RouteSeoMeta> = { ...getAllSeoRoutes() };

  // Load deleted slugs once
  const deletedSet = new Set<string>();
  let compactDeletedJson: string | null = null;
  try {
    const deletedPostsPath = path.join(process.cwd(), 'public', 'deleted_posts.json');
    if (fs.existsSync(deletedPostsPath)) {
      const parsedDel = JSON.parse(fs.readFileSync(deletedPostsPath, 'utf-8'));
      if (Array.isArray(parsedDel)) {
        for (const s of parsedDel) {
          const clean = String(s || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
          if (clean) deletedSet.add(clean);
        }
        compactDeletedJson = JSON.stringify(parsedDel).replace(/</g, '\\u003c');
      }
    }
  } catch {}

  // Load custom_blog_posts.json ONCE so we can prerender per-article without duplicating 384 KB everywhere
  const customPostBySlug = new Map<string, any>();
  try {
    const customPostsPath = path.join(process.cwd(), 'public', 'custom_blog_posts.json');
    if (fs.existsSync(customPostsPath)) {
      const parsedCustom = JSON.parse(fs.readFileSync(customPostsPath, 'utf-8'));
      if (Array.isArray(parsedCustom)) {
        for (const p of parsedCustom) {
          if (!p || (!p.slug && !p.id)) continue;
          const cleanSlug = String(p.slug || p.id).toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
          const cleanId = String(p.id || p.slug).toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
          if (!cleanSlug || deletedSet.has(cleanSlug) || deletedSet.has(cleanId)) continue;
          customPostBySlug.set(cleanSlug, p);

          const routeKey = `/${cleanSlug}`;
          if (!routes[routeKey] && !p.noIndex) {
            routes[routeKey] = {
              path: routeKey,
              title: formatBlogSeoTitle(p),
              description: p.seoDescription?.trim() || p.excerpt || '',
              keywords: Array.isArray(p.tags) ? p.tags.join(', ') : String(p.tags || ''),
              image: p.coverImage || 'https://images.unsplash.com/photo-1498837167922-ddd27525d352?w=1200&auto=format&fit=crop&q=80',
              imageAlt: p.title || '',
              isArticle: true,
              canonicalPath: routeKey,
              priority: 0.75,
              changefreq: 'weekly',
              lastmod: p.updatedAt ? String(p.updatedAt).split('T')[0] : undefined,
            };
          }
        }
      }
    }
  } catch {}

  // Build merged active blog posts list for /blog SSR listing (custom posts first, then remaining INITIAL_BLOG_POSTS)
  const mergedActiveBlogPosts: BlogSsrCardItem[] = [];
  const seenBlogSlugs = new Set<string>();
  const overriddenKeys = new Set<string>();
  for (const cp of customPostBySlug.values()) {
    const s = String(cp.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
    const id = String(cp.id || '').toLowerCase().trim();
    const oldS = String(cp.oldSlug || cp.previousSlug || '').toLowerCase().trim();
    if (s) overriddenKeys.add(s);
    if (id) overriddenKeys.add(id);
    if (oldS) overriddenKeys.add(oldS);
    if (s && !cp.noIndex && !deletedSet.has(s) && !deletedSet.has(id) && !seenBlogSlugs.has(s)) {
      seenBlogSlugs.add(s);
      mergedActiveBlogPosts.push({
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
    const s = String(p.slug || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
    const id = String(p.id || '').toLowerCase().trim();
    if (!s || deletedSet.has(s) || deletedSet.has(id) || overriddenKeys.has(s) || overriddenKeys.has(id) || seenBlogSlugs.has(s)) {
      continue;
    }
    seenBlogSlugs.add(s);
    mergedActiveBlogPosts.push({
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

  // Build redirect-aliases map & remove static HTML for ALL alias / redirected routes so server returns HTTP 301 (never <meta http-equiv="refresh">)
  const redirectAliases: Record<string, string> = {};
  const addAliasRedirect = (fromPath: string, toPath: string) => {
    const cleanFrom = ('/' + fromPath.replace(/^\/+/, '')).replace(/\/+$/, '').toLowerCase();
    const cleanTo = ('/' + toPath.replace(/^\/+/, '')).replace(/\/+$/, '').toLowerCase();
    if (cleanFrom && cleanTo && cleanFrom !== cleanTo) {
      redirectAliases[cleanFrom] = cleanTo;
    }
  };

  for (const [routePath, meta] of Object.entries(routes)) {
    if (meta.isAlias || (meta.canonicalPath && meta.canonicalPath !== meta.path)) {
      const target = meta.canonicalPath || '/';
      addAliasRedirect(routePath, target);
    }
  }

  const EXPLICIT_CONSOLIDATION_REDIRECTS: Record<string, string> = {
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
    '/tra-chanh-gia-tay': '/cach-lam-tra-chanh-gia-tay',
    '/tra-chanh': '/cach-lam-tra-chanh-gia-tay',
    '/cach-nau-tra-chanh-gia-tay': '/cach-lam-tra-chanh-gia-tay',
    '/cach-lam-tra-chanh': '/cach-lam-tra-chanh-gia-tay',
    '/cach-nau-tra-chanh': '/cach-lam-tra-chanh-gia-tay',
    '/cach-lam-tra-chanh-gia-tay-quang-dong': '/cach-lam-tra-chanh-gia-tay',
    '/cach-lam-tra-chanh-gia-tay-thom-mat-giai-nhiet': '/cach-lam-tra-chanh-gia-tay',
    '/cach-lam-tra-chanh-gia-tay-thom-mat-giai-nhiet-don-gian-tai-nha': '/cach-lam-tra-chanh-gia-tay',
    '/cacao-dam-tran-chau': '/cach-lam-cacao-dam-tran-chau',
    '/cacao-dam': '/cach-lam-cacao-dam-tran-chau',
    '/cach-nau-cacao-dam-tran-chau': '/cach-lam-cacao-dam-tran-chau',
    '/cach-lam-cacao-dam': '/cach-lam-cacao-dam-tran-chau',
    '/cach-nau-cacao-dam': '/cach-lam-cacao-dam-tran-chau',
    '/cach-lam-cacao-dam-tran-chau-thom-mat': '/cach-lam-cacao-dam-tran-chau',
    '/cach-lam-cacao-dam-tran-chau-thom-mat-giai-nhiet': '/cach-lam-cacao-dam-tran-chau',
    '/cach-lam-cacao-dam-tran-chau-thom-mat-giai-nhiet-don-gian-tai-nha': '/cach-lam-cacao-dam-tran-chau',
    '/matcha-latte-kem-sua': '/cach-lam-matcha-latte-kem-sua',
    '/matcha-latte': '/cach-lam-matcha-latte-kem-sua',
    '/cach-nau-matcha-latte-kem-sua': '/cach-lam-matcha-latte-kem-sua',
    '/cach-lam-matcha-latte': '/cach-lam-matcha-latte-kem-sua',
    '/cach-nau-matcha-latte': '/cach-lam-matcha-latte-kem-sua',
    '/cach-lam-matcha-latte-kem-sua-thom-mat-tai-nha': '/cach-lam-matcha-latte-kem-sua',
    '/cach-lam-matcha-latte-kem-sua-thom-mat-giai-nhiet': '/cach-lam-matcha-latte-kem-sua',
    '/cach-lam-matcha-latte-kem-sua-thom-mat-giai-nhiet-don-gian-tai-nha': '/cach-lam-matcha-latte-kem-sua',
    '/tra-vai-lai': '/cach-lam-tra-vai-lai',
    '/tra-vai': '/cach-lam-tra-vai-lai',
    '/cach-nau-tra-vai-lai': '/cach-lam-tra-vai-lai',
    '/cach-lam-tra-vai': '/cach-lam-tra-vai-lai',
    '/cach-nau-tra-vai': '/cach-lam-tra-vai-lai',
    '/cach-lam-tra-vai-lai-thom-mat-giai-nhiet': '/cach-lam-tra-vai-lai',
    '/cach-lam-tra-vai-lai-thom-mat-giai-nhiet-don-gian-tai-nha': '/cach-lam-tra-vai-lai',
    '/tra-xoai-macchiato': '/cach-lam-tra-xoai-macchiato-kem-cheese',
    '/tra-xoai-macchiato-kem-cheese': '/cach-lam-tra-xoai-macchiato-kem-cheese',
    '/tra-xoai': '/cach-lam-tra-xoai-macchiato-kem-cheese',
    '/cach-nau-tra-xoai-macchiato': '/cach-lam-tra-xoai-macchiato-kem-cheese',
    '/cach-lam-tra-xoai-macchiato': '/cach-lam-tra-xoai-macchiato-kem-cheese',
    '/cach-nau-tra-xoai-macchiato-kem-cheese': '/cach-lam-tra-xoai-macchiato-kem-cheese',
    '/cach-lam-tra-xoai': '/cach-lam-tra-xoai-macchiato-kem-cheese',
    '/cach-nau-tra-xoai': '/cach-lam-tra-xoai-macchiato-kem-cheese',
    '/cach-lam-tra-xoai-macchiato-kem-cheese-thanh-mat-giai-nhiet': '/cach-lam-tra-xoai-macchiato-kem-cheese',
    '/cach-lam-tra-xoai-macchiato-kem-cheese-thom-mat-giai-nhiet-don-gian-tai-nha': '/cach-lam-tra-xoai-macchiato-kem-cheese',
    '/tra-oi-hong-xi-muoi': '/cach-lam-tra-oi-hong-xi-muoi',
    '/tra-oi-hong': '/cach-lam-tra-oi-hong-xi-muoi',
    '/cach-nau-tra-oi-hong-xi-muoi': '/cach-lam-tra-oi-hong-xi-muoi',
    '/cach-lam-tra-oi-hong': '/cach-lam-tra-oi-hong-xi-muoi',
    '/cach-nau-tra-oi-hong': '/cach-lam-tra-oi-hong-xi-muoi',
    '/cach-lam-tra-oi-hong-xi-muoi-thom-ngon-giai-nhiet': '/cach-lam-tra-oi-hong-xi-muoi',
    '/cach-lam-tra-oi-hong-xi-muoi-thom-mat-giai-nhiet': '/cach-lam-tra-oi-hong-xi-muoi',
    '/cach-lam-tra-oi-hong-xi-muoi-thom-mat-giai-nhiet-don-gian-tai-nha': '/cach-lam-tra-oi-hong-xi-muoi',
    '/nuoc-ep-cam-ca-rot': '/cach-lam-nuoc-ep-cam-ca-rot',
    '/cam-ca-rot': '/cach-lam-nuoc-ep-cam-ca-rot',
    '/cach-nau-nuoc-ep-cam-ca-rot': '/cach-lam-nuoc-ep-cam-ca-rot',
    '/cach-lam-cam-ca-rot': '/cach-lam-nuoc-ep-cam-ca-rot',
    '/cach-lam-nuoc-ep-cam-ca-rot-thom-mat-giai-nhiet': '/cach-lam-nuoc-ep-cam-ca-rot',
    '/cach-lam-nuoc-ep-cam-ca-rot-thom-mat-giai-nhiet-don-gian-tai-nha': '/cach-lam-nuoc-ep-cam-ca-rot',
    '/oc-huong-xao-bo-toi': '/cach-lam-oc-huong-xao-bo-toi',
    '/oc-huong-bo-toi': '/cach-lam-oc-huong-xao-bo-toi',
    '/cach-nau-oc-huong-xao-bo-toi': '/cach-lam-oc-huong-xao-bo-toi',
    '/cach-lam-oc-huong-bo-toi': '/cach-lam-oc-huong-xao-bo-toi',
    '/cach-nau-oc-huong-bo-toi': '/cach-lam-oc-huong-xao-bo-toi',
    '/cach-lam-oc-huong-xao-bo-toi-thom-ngon': '/cach-lam-oc-huong-xao-bo-toi',
    '/cach-lam-oc-huong-xao-bo-toi-gion-ngon-xanh-muot-chuan-bep-truong': '/cach-lam-oc-huong-xao-bo-toi',
    '/chan-ga-sa-tac-rut-xuong': '/cach-lam-chan-ga-sa-tac-rut-xuong',
    '/chan-ga-sa-tac': '/cach-lam-chan-ga-sa-tac-rut-xuong',
    '/cach-nau-chan-ga-sa-tac-rut-xuong': '/cach-lam-chan-ga-sa-tac-rut-xuong',
    '/cach-lam-chan-ga-sa-tac': '/cach-lam-chan-ga-sa-tac-rut-xuong',
    '/cach-nau-chan-ga-sa-tac': '/cach-lam-chan-ga-sa-tac-rut-xuong',
    '/cach-lam-chan-ga-sa-tac-rut-xuong-chuan-vi': '/cach-lam-chan-ga-sa-tac-rut-xuong',
    '/cach-lam-chan-ga-sa-tac-dam-da-cay-nong-ben-moi-chuan-quan': '/cach-lam-chan-ga-sa-tac-rut-xuong',
    '/sun-ga-rang-muoi-ot': '/cach-lam-sun-ga-rang-muoi-ot',
    '/sun-ga-rang-muoi': '/cach-lam-sun-ga-rang-muoi-ot',
    '/cach-nau-sun-ga-rang-muoi-ot': '/cach-lam-sun-ga-rang-muoi-ot',
    '/cach-lam-sun-ga-rang-muoi': '/cach-lam-sun-ga-rang-muoi-ot',
    '/cach-nau-sun-ga-rang-muoi': '/cach-lam-sun-ga-rang-muoi-ot',
    '/cach-lam-sun-ga-rang-muoi-ot-dam-da-cay-nong-ben-moi': '/cach-lam-sun-ga-rang-muoi-ot',
    '/cach-lam-sun-ga-rang-muoi-ot-dam-da-cay-nong-ben-moi-chuan-quan': '/cach-lam-sun-ga-rang-muoi-ot',
    '/bo-to-nuong-ngoi-bo-toi': '/cach-nau-bo-to-nuong-ngoi',
    '/bo-to-nuong-ngoi': '/cach-nau-bo-to-nuong-ngoi',
    '/cach-lam-bo-to-nuong-ngoi': '/cach-nau-bo-to-nuong-ngoi',
    '/cach-lam-bo-to-nuong-ngoi-bo-toi': '/cach-nau-bo-to-nuong-ngoi',
    '/cach-nau-bo-to-nuong-ngoi-bo-toi': '/cach-nau-bo-to-nuong-ngoi',
    '/cach-lam-bo-to-nuong-ngoi-thom-ngon-ben-moi': '/cach-nau-bo-to-nuong-ngoi',
    '/cach-lam-bo-to-nuong-ngoi-da-gion-thit-mem-thom-lung-khoi-than': '/cach-nau-bo-to-nuong-ngoi',
    '/nem-chua-ran': '/cach-lam-nem-chua-ran-ha-noi',
    '/nem-chua-ran-ha-noi': '/cach-lam-nem-chua-ran-ha-noi',
    '/cach-nau-nem-chua-ran': '/cach-lam-nem-chua-ran-ha-noi',
    '/cach-nau-nem-chua-ran-ha-noi': '/cach-lam-nem-chua-ran-ha-noi',
    '/cach-lam-nem-chua-ran': '/cach-lam-nem-chua-ran-ha-noi',
    '/cach-lam-nem-chua-ran-ha-noi-chuan-vi-pho-co': '/cach-lam-nem-chua-ran-ha-noi',
    '/cach-lam-nem-chua-ran-pho-co': '/cach-lam-nem-chua-ran-ha-noi',
    '/cach-lam-nem-chua-ran-pho-co-vang-ruom': '/cach-lam-nem-chua-ran-ha-noi',
    '/cach-lam-nem-chua-ran-pho-co-vang-ruom-gion-rum': '/cach-lam-nem-chua-ran-ha-noi',
    '/cach-lam-nem-chua-ran-pho-co-vang-ruom-gion-rum-bat-bai-tai-nha': '/cach-lam-nem-chua-ran-ha-noi',
    '/long-bo-xao-dua-chua': '/cach-lam-long-bo-xao-dua-chua',
    '/long-bo-xao-dua': '/cach-lam-long-bo-xao-dua-chua',
    '/cach-nau-long-bo-xao-dua-chua': '/cach-lam-long-bo-xao-dua-chua',
    '/cach-nau-long-bo-xao-dua': '/cach-lam-long-bo-xao-dua-chua',
    '/cach-lam-long-bo-xao-dua': '/cach-lam-long-bo-xao-dua-chua',
    '/cach-lam-long-bo-xao-dua-chua-gion-ngon': '/cach-lam-long-bo-xao-dua-chua',
    '/cach-lam-long-bo-xao-dua-chua-gion-ngon-xanh-muot-chuan-bep-truong': '/cach-lam-long-bo-xao-dua-chua',
    '/tai-heo-sot-thai-chua-cay': '/cach-lam-tai-heo-sot-thai-chua-cay',
    '/tai-heo-sot-thai': '/cach-lam-tai-heo-sot-thai-chua-cay',
    '/cach-nau-tai-heo-sot-thai-chua-cay': '/cach-lam-tai-heo-sot-thai-chua-cay',
    '/cach-nau-tai-heo-sot-thai': '/cach-lam-tai-heo-sot-thai-chua-cay',
    '/cach-lam-tai-heo-sot-thai': '/cach-lam-tai-heo-sot-thai-chua-cay',
    '/cach-lam-tai-heo-sot-thai-dam-da-ben-moi-chuan-quan': '/cach-lam-tai-heo-sot-thai-chua-cay',
    '/cach-lam-tai-heo-sot-thai-dam-da-cay-nong-ben-moi-chuan-quan': '/cach-lam-tai-heo-sot-thai-chua-cay',
    '/bap-bo-ngam-mam-tieu-so': '/cach-lam-bap-bo-ngam-mam-tieu-so',
    '/bap-bo-ngam-mam': '/cach-lam-bap-bo-ngam-mam-tieu-so',
    '/cach-nau-bap-bo-ngam-mam-tieu-so': '/cach-lam-bap-bo-ngam-mam-tieu-so',
    '/cach-nau-bap-bo-ngam-mam': '/cach-lam-bap-bo-ngam-mam-tieu-so',
    '/cach-lam-bap-bo-ngam-mam': '/cach-lam-bap-bo-ngam-mam-tieu-so',
    '/cach-lam-bap-bo-ngam-mam-dam-da-ben-moi': '/cach-lam-bap-bo-ngam-mam-tieu-so',
    '/cach-lam-bap-bo-ngam-mam-dam-da-cay-nong-ben-moi-chuan-quan': '/cach-lam-bap-bo-ngam-mam-tieu-so',
    '/long-nuong': '/cach-lam-long-nuong-sa-te',
    '/long-nuong-sa-te': '/cach-lam-long-nuong-sa-te',
    '/cach-nau-long-nuong': '/cach-lam-long-nuong-sa-te',
    '/cach-lam-long-nuong': '/cach-lam-long-nuong-sa-te',
    '/cach-nau-long-nuong-sa-te': '/cach-lam-long-nuong-sa-te',
    '/cach-lam-long-nuong-sa-te-cay-gion-ben-moi': '/cach-lam-long-nuong-sa-te',
    '/cach-lam-long-nuong-sa-te-gion-cay-than-hoa-chuan-vi': '/cach-lam-long-nuong-sa-te',
    '/cach-lam-long-nuong-sa-te-cay-gion-rum-than-hoa-thom-lung-moi-nhau': '/cach-lam-long-nuong-sa-te',
  };
  for (const [fromPath, toPath] of Object.entries(EXPLICIT_CONSOLIDATION_REDIRECTS)) {
    addAliasRedirect(fromPath, toPath);
  }

  for (const redirPath of Object.keys(redirectAliases)) {
    delete routes[redirPath];
    const cleanRel = redirPath.replace(/^\//, '');
    const staleHtml = path.join(distDir, `${cleanRel}.html`);
    const staleDir = path.join(distDir, cleanRel);
    try {
      if (fs.existsSync(staleHtml)) fs.unlinkSync(staleHtml);
      if (fs.existsSync(staleDir)) fs.rmSync(staleDir, { recursive: true, force: true });
    } catch {}
  }

  fs.writeFileSync(path.join(distDir, 'redirect-aliases.json'), JSON.stringify(redirectAliases, null, 2), 'utf-8');

  let count = 0;
  for (const [routePath, meta] of Object.entries(routes)) {
    if (meta.isAlias || (meta.canonicalPath && meta.canonicalPath !== meta.path)) {
      continue;
    }
    const cleanSlug = routePath.replace(/^\//, '').replace(/\/$/, '').toLowerCase();
    const isCatHubRoute = routePath.startsWith('/blog/') && Boolean(getBlogCategoryBySlug(routePath));
    const matchedCustomPost = routePath !== '/' && routePath !== '/blog' && !isCatHubRoute ? customPostBySlug.get(cleanSlug) : undefined;

    if (routePath === '/') {
      const customizedHtml = injectMeta(baseHtml, meta, undefined, compactDeletedJson, mergedActiveBlogPosts, imageMetaCache);
      fs.writeFileSync(indexHtmlPath, customizedHtml, 'utf-8');
      count++;
    } else if (routePath === '/blog') {
      const customizedBlogHtml = injectMeta(baseHtml, meta, undefined, compactDeletedJson, mergedActiveBlogPosts, imageMetaCache);
      fs.writeFileSync(path.join(distDir, 'blog-base.html'), customizedBlogHtml, 'utf-8');
      if (process.env.VERCEL || process.env.VERCEL_ENV) {
        // On Vercel, omit static dist/blog.html so /blog hits dynamic /api/seo-page?path=/blog
        const distBlogHtml = path.join(distDir, 'blog.html');
        const distBlogDir = path.join(distDir, 'blog');
        try {
          if (fs.existsSync(distBlogHtml)) fs.unlinkSync(distBlogHtml);
          if (fs.existsSync(path.join(distBlogDir, 'index.html'))) fs.unlinkSync(path.join(distBlogDir, 'index.html'));
        } catch {}
      } else {
        const subDir = path.join(distDir, 'blog');
        if (!fs.existsSync(subDir)) fs.mkdirSync(subDir, { recursive: true });
        fs.writeFileSync(path.join(subDir, 'index.html'), customizedBlogHtml, 'utf-8');
        fs.writeFileSync(path.join(distDir, 'blog.html'), customizedBlogHtml, 'utf-8');
      }
      count++;
    } else if (isCatHubRoute) {
      const cleanSub = routePath.replace(/^\//, '');
      const htmlFlatPath = path.join(distDir, `${cleanSub}.html`);
      const subDir = path.join(distDir, cleanSub);
      if (process.env.VERCEL || process.env.VERCEL_ENV) {
        // On Vercel, omit static dist/blog/<catSlug>.html so category hubs stay live with Firestore posts
        try {
          if (fs.existsSync(htmlFlatPath)) fs.unlinkSync(htmlFlatPath);
          if (fs.existsSync(subDir)) fs.rmSync(subDir, { recursive: true, force: true });
        } catch {}
      } else {
        const customizedHtml = injectMeta(baseHtml, meta, undefined, compactDeletedJson, mergedActiveBlogPosts, imageMetaCache);
        const htmlFlatDir = path.dirname(htmlFlatPath);
        if (!fs.existsSync(htmlFlatDir)) fs.mkdirSync(htmlFlatDir, { recursive: true });
        fs.writeFileSync(htmlFlatPath, customizedHtml, 'utf-8');
        if (!fs.existsSync(subDir)) fs.mkdirSync(subDir, { recursive: true });
        fs.writeFileSync(path.join(subDir, 'index.html'), customizedHtml, 'utf-8');
      }
      count++;
    } else {
      const cleanSub = routePath.replace(/^\//, '');
      const customizedHtml = injectMeta(baseHtml, meta, matchedCustomPost, compactDeletedJson, mergedActiveBlogPosts, imageMetaCache);
      const htmlFlatPath = path.join(distDir, `${cleanSub}.html`);
      const htmlFlatDir = path.dirname(htmlFlatPath);
      if (!fs.existsSync(htmlFlatDir)) {
        fs.mkdirSync(htmlFlatDir, { recursive: true });
      }
      fs.writeFileSync(htmlFlatPath, customizedHtml, 'utf-8');

      const subDir = path.join(distDir, cleanSub);
      if (process.env.VERCEL || process.env.VERCEL_ENV) {
        // On Vercel (cleanUrls: true, trailingSlash: false), keep only dist/<slug>.html to halve HTML storage
        try {
          if (fs.existsSync(subDir)) {
            fs.rmSync(subDir, { recursive: true, force: true });
          }
        } catch {}
      } else {
        if (!fs.existsSync(subDir)) {
          fs.mkdirSync(subDir, { recursive: true });
        }
        fs.writeFileSync(path.join(subDir, 'index.html'), customizedHtml, 'utf-8');
      }
      count++;
    }
  }

  // Load vercel.json redirect sources so sitemap NEVER contains a redirected URL
  const vercelRedirectSources = new Set<string>();
  try {
    const vjPath = path.resolve(process.cwd(), 'vercel.json');
    if (fs.existsSync(vjPath)) {
      const vj = JSON.parse(fs.readFileSync(vjPath, 'utf-8'));
      if (Array.isArray(vj?.redirects)) {
        for (const r of vj.redirects) {
          if (r?.source && typeof r.source === 'string' && !r.source.includes(':') && !r.source.includes('(')) {
            const cleanSrc = ('/' + r.source.replace(/^\/+/, '')).replace(/\/+$/, '').toLowerCase();
            if (cleanSrc && cleanSrc !== '/') {
              vercelRedirectSources.add(cleanSrc);
            }
          }
        }
      }
    }
  } catch {}

  // Generate & update split sitemap index + 3 child sitemaps
  const { indexXml, pagesXml, recipesXml, blogXml, counts } = generateSplitSitemaps(
    routes,
    redirectAliases,
    vercelRedirectSources,
    deletedSet
  );
  fs.writeFileSync(path.join(distDir, 'sitemap-base.xml'), indexXml, 'utf-8');
  fs.writeFileSync(path.join(distDir, 'sitemap-pages-base.xml'), pagesXml, 'utf-8');
  fs.writeFileSync(path.join(distDir, 'sitemap-recipes-base.xml'), recipesXml, 'utf-8');
  fs.writeFileSync(path.join(distDir, 'sitemap-blog-base.xml'), blogXml, 'utf-8');

  const publicDir = path.resolve(process.cwd(), 'public');
  if (fs.existsSync(publicDir)) {
    fs.writeFileSync(path.join(publicDir, 'sitemap.xml'), indexXml, 'utf-8');
    fs.writeFileSync(path.join(publicDir, 'sitemap-pages.xml'), pagesXml, 'utf-8');
    fs.writeFileSync(path.join(publicDir, 'sitemap-recipes.xml'), recipesXml, 'utf-8');
    fs.writeFileSync(path.join(publicDir, 'sitemap-blog.xml'), blogXml, 'utf-8');
  }
  // On Vercel, omit static dist/sitemap*.xml so all sitemap URLs hit dynamic /api/sitemap Serverless Function
  if (process.env.VERCEL || process.env.VERCEL_ENV) {
    for (const f of ['sitemap.xml', 'sitemap-pages.xml', 'sitemap-recipes.xml', 'sitemap-blog.xml']) {
      const target = path.join(distDir, f);
      if (fs.existsSync(target)) {
        fs.unlinkSync(target);
      }
    }
    const distAistudioAssets = path.join(distDir, 'assets', 'aistudio');
    if (fs.existsSync(distAistudioAssets)) {
      fs.rmSync(distAistudioAssets, { recursive: true, force: true });
    }
  } else {
    fs.writeFileSync(path.join(distDir, 'sitemap.xml'), indexXml, 'utf-8');
    fs.writeFileSync(path.join(distDir, 'sitemap-pages.xml'), pagesXml, 'utf-8');
    fs.writeFileSync(path.join(distDir, 'sitemap-recipes.xml'), recipesXml, 'utf-8');
    fs.writeFileSync(path.join(distDir, 'sitemap-blog.xml'), blogXml, 'utf-8');
    const vercelJsonPath = path.resolve(process.cwd(), 'vercel.json');
    if (fs.existsSync(vercelJsonPath)) {
      fs.copyFileSync(vercelJsonPath, path.join(distDir, 'vercel.json'));
    }
  }

  const redirectsContent = '/*    /index.html   200\n';
  fs.writeFileSync(path.join(distDir, '_redirects'), redirectsContent, 'utf-8');
  if (fs.existsSync(publicDir)) {
    fs.writeFileSync(path.join(publicDir, '_redirects'), redirectsContent, 'utf-8');
  }

  console.log(
    `Prerender SEO HTML pages completed: generated ${count} lightweight routes and split sitemaps (pages=${counts.pages}, recipes=${counts.recipes}, blog=${counts.blog})!`
  );
}

generateStaticHtmlPages();
