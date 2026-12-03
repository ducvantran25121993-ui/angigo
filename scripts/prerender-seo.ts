import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { getAllSeoRoutes, RouteSeoMeta } from '../src/data/seoRoutes';
import { INITIAL_DISHES } from '../src/data/dishes';
import { INITIAL_BLOG_POSTS } from '../src/data/blogPosts';
import { getDishRecipe } from '../src/data/recipes';
import {
  getRecipeSlug,
  formatRecipeIngredientsForSchema,
  findDishByRecipeSlug,
  getRecipeRating,
} from '../src/data/recipeSlugs';
import { buildFullArticleSsrHtml } from '../src/utils/ssrArticleHtml';
import {
  buildAiAdvisorSsrHtml,
  buildAiAdvisorSchemaJsonLd,
  buildBlogIndexSsrHtml,
  buildBlogIndexSchemaJsonLd,
  BlogSsrCardItem,
} from '../src/utils/ssrPageContent';

function parseMinutesToIso(str?: string): string {
  if (!str) return 'PT30M';
  const match = str.match(/(\d+)/);
  if (!match) return 'PT30M';
  const mins = parseInt(match[1], 10);
  if (str.includes('giờ') || /\b\d+\s*h\b/i.test(str)) {
    return `PT${mins}H`;
  }
  return `PT${mins}M`;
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

  const tasks: Promise<void>[] = [];
  const imagesDir = path.join(publicDir, 'images');
  if (fs.existsSync(imagesDir)) {
    for (const file of fs.readdirSync(imagesDir)) {
      if (/\.(jpe?g|png|webp)$/i.test(file) && !file.startsWith('.')) {
        tasks.push(scanFile(path.join(imagesDir, file), `/images/${file}`));
      }
    }
  }
  for (const rootImg of ['og-home.jpg', 'logo.png']) {
    const p = path.join(publicDir, rootImg);
    if (fs.existsSync(p)) {
      tasks.push(scanFile(p, `/${rootImg}`));
    }
  }
  await Promise.all(tasks);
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

  if (meta.noIndex || matchedCustomPost?.noIndex) {
    updatedHtml = updatedHtml.replace(
      /<meta\s+name="robots"\s+content=".*?"\s*\/?>/i,
      `<meta name="robots" content="noindex, nofollow" />`
    );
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
    const publishedTime = '2026-09-28T08:00:00+07:00';
    const modifiedTime = matchedCustomPost?.updatedAt
      ? String(matchedCustomPost.updatedAt)
      : meta.lastmod
        ? `${meta.lastmod}T09:00:00+07:00`
        : '2026-09-30T00:00:00+07:00';
    const articleSection = matchedCustomPost?.category || 'Bí quyết ẩm thực';
    const authorName = matchedCustomPost?.author?.name || 'Hôm Nay Ăn Gì';
    updatedHtml = updatedHtml.replace(
      /<meta\s+property="og:type"\s+content=".*?"\s*\/?>/i,
      `<meta property="og:type" content="article" />\n    <meta property="article:published_time" content="${escapeXml(publishedTime)}" />\n    <meta property="article:modified_time" content="${escapeXml(modifiedTime)}" />\n    <meta property="article:author" content="${escapeXml(authorName)}" />\n    <meta property="article:section" content="${escapeXml(articleSection)}" />`
    );

    const isRecipeRoute = (meta.path.startsWith('/cach-nau-') || meta.path.startsWith('/cach-lam-')) && meta.path !== '/cach-nau-mon-ngon';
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
            "prepTime": parseMinutesToIso(recipe?.prepTime),
            "cookTime": parseMinutesToIso(recipe?.cookTime),
            "totalTime": parseMinutesToIso(recipe?.totalTime),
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

      updatedHtml = updatedHtml.replace(
        '</head>',
        `    <script id="recipe-jsonld" type="application/ld+json">\n${JSON.stringify(recipeSchema, null, 2)}\n    </script>\n  </head>`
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
            "name": matchedCustomPost?.author?.name || "Bếp Trưởng Hôm Nay Ăn Gì",
            "jobTitle": matchedCustomPost?.author?.role || "Chuyên gia ẩm thực"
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
              "name": "Blog Ẩm Thực",
              "item": "https://angigio.com/blog"
            },
            {
              "@type": "ListItem",
              "position": 3,
              "name": cleanArtTitle,
              "item": canonicalUrl
            }
          ]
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
  const cleanPath = meta.path.replace(/\/$/, '') || '/';
  const slug = cleanPath.replace(/^\//, '').replace(/^\/?blog\//, '').toLowerCase().trim();
  const isRecipeOrArticle = meta.isArticle || meta.path.startsWith('/cach-nau-') || meta.path.startsWith('/cach-lam-');

  if (compactDeletedJson && compactDeletedJson.length <= 8192 && (cleanPath === '/' || cleanPath === '/blog' || meta.isArticle)) {
    updatedHtml = updatedHtml.replace(
      '</head>',
      `    <script>window.__INITIAL_DELETED_POSTS__ = ${compactDeletedJson};</script>\n  </head>`
    );
  }

  // Inject route-specific JSON-LD for /ai-goi-y-mon-an and /blog
  if (cleanPath === '/ai-goi-y-mon-an') {
    const aiSchema = buildAiAdvisorSchemaJsonLd();
    updatedHtml = updatedHtml.replace(
      '</head>',
      `    <script id="ai-advisor-jsonld" type="application/ld+json">\n${JSON.stringify(aiSchema, null, 2)}\n    </script>\n  </head>`
    );
  } else if (cleanPath === '/blog') {
    const blogSchema = buildBlogIndexSchemaJsonLd(allActiveBlogPosts || []);
    updatedHtml = updatedHtml.replace(
      '</head>',
      `    <script id="blog-index-jsonld" type="application/ld+json">\n${JSON.stringify(blogSchema, null, 2)}\n    </script>\n  </head>`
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
  } else if (cleanPath === '/blog') {
    fullArticleHtmlWrapper = buildBlogIndexSsrHtml(allActiveBlogPosts || []);
  } else if ((meta.path.startsWith('/cach-nau-') || meta.path.startsWith('/cach-lam-')) && meta.path !== '/cach-nau-mon-ngon') {
    const td = INITIAL_DISHES.find(d => `/${getRecipeSlug(d)}` === meta.path || meta.path === `/${d.id}`) || findDishByRecipeSlug(meta.path, INITIAL_DISHES);
    if (td) {
      const rec = getDishRecipe(td);
      if (rec?.seoTitle) pageH1 = rec.seoTitle;
      const ssrRating = getRecipeRating(td.id, rec);
      const dimAttrs = cachedImgMeta
        ? ` width="${cachedImgMeta.width}" height="${cachedImgMeta.height}"`
        : '';
      extraContent += `<figure style="margin: 0 0 1.25rem 0;"><img src="${escapeXml(absMetaImage)}" alt="${safeImageAlt}"${dimAttrs} fetchpriority="high" decoding="async" style="width: 100%; max-width: 680px; height: auto; border-radius: 1rem; object-fit: cover;" /></figure>`;
      extraContent += `<p style="font-size: 0.9rem; color: #b45309; font-weight: 700; margin: 0 0 1rem 0;">&#9733; ${escapeXml(ssrRating.ratingValue)}/5 (${ssrRating.reviewCount} đánh giá)</p>`;
      if (rec?.ingredients) {
        extraContent += `<h2>Nguyên liệu chuẩn bị</h2><ul>${rec.ingredients.flatMap(g => g.items).slice(0, 12).map(i => `<li>${escapeXml(i)}</li>`).join('')}</ul>`;
      }
      if (rec?.steps) {
        extraContent += `<h2>Các bước nấu chi tiết</h2><ol>${rec.steps.map(s => `<li><strong>${escapeXml(s.title)}</strong>: ${escapeXml(s.description)}</li>`).join('')}</ol>`;
      }
    }
  } else if (cleanPath === '/quan-ngon') {
    extraContent = `<div><h3>Địa chỉ ẩm thực và top nhà hàng chuẩn vị 3 miền</h3><p>Khám phá quán ngon nổi tiếng tại TP.HCM (Quận 1, Quận 3, Bình Thạnh), Hà Nội (Hoàn Kiếm, Cầu Giấy, Đống Đa), Đà Nẵng. Đặt món giao tận nơi qua ShopeeFood, GrabFood, BeFood và chỉ đường chi tiết.</p></div>`;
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

  const staticTrustFooterSrOnly = `<footer class="sr-only"><nav aria-label="Liên kết chân trang"><a href="/blog">Blog Ẩm Thực</a> <a href="/gioi-thieu">Giới Thiệu</a> <a href="/lien-he">Liên Hệ</a> <a href="/chinh-sach-bao-mat">Chính Sách Bảo Mật</a> <a href="/dieu-khoan-su-dung">Điều Khoản Sử Dụng</a> <a href="https://www.facebook.com/homnayanmongigio/" rel="noopener noreferrer">Facebook</a> <a href="https://www.tiktok.com/@gocnhacuaduc" rel="noopener noreferrer">TikTok</a> <a href="https://www.pinterest.com/homnayangigio/" rel="noopener noreferrer">Pinterest</a> <a href="https://www.instagram.com/homnayangigio/" rel="noopener noreferrer">Instagram</a> <a href="https://zalo.me/0385522474" rel="noopener noreferrer">Zalo</a></nav><p>Liên hệ: <a href="mailto:tranduc474@gmail.com">tranduc474@gmail.com</a></p></footer>`;
  const staticTrustFooterVisible = `<footer style="margin-top: 2rem; padding-top: 1rem; border-top: 1px solid #e7e5e4; font-size: 0.85rem; color: #57534e;"><nav aria-label="Liên kết chân trang" style="display: flex; flex-wrap: wrap; gap: 0.75rem 1.25rem;"><a href="/" style="color: #ea580c;">Trang Chủ</a><a href="/blog" style="color: #ea580c;">Blog Ẩm Thực</a><a href="/gioi-thieu" style="color: #ea580c;">Giới Thiệu</a><a href="/lien-he" style="color: #ea580c;">Liên Hệ</a><a href="/chinh-sach-bao-mat" style="color: #ea580c;">Chính Sách Bảo Mật</a><a href="/dieu-khoan-su-dung" style="color: #ea580c;">Điều Khoản Sử Dụng</a></nav></footer>`;

  const pageDesc = effectiveDesc || '';
  const crawlerHeader = fullArticleHtmlWrapper
    ? fullArticleHtmlWrapper
    : isRecipeOrArticle
      ? `<header id="prerender-content" style="max-width: 56rem; margin: 2rem auto; padding: 0 1rem; font-family: 'Be Vietnam Pro', system-ui, sans-serif; color: #1c1917;"><h1 style="font-size: 1.75rem; font-weight: 800; line-height: 1.3; margin-bottom: 0.75rem; color: #0c0a09;">${escapeXml(pageH1)}</h1><p style="color: #57534e; font-size: 0.95rem; line-height: 1.6; margin-bottom: 1.25rem;">${escapeXml(pageDesc)}</p>${extraContent}${staticTrustFooterVisible}<div style="margin-top: 1rem; font-size: 0.8rem; color: #a8a29e;">Đang tải giao diện công thức...</div></header>`
      : `<header class="sr-only"><h1>${escapeXml(pageH1)}</h1><p>${escapeXml(pageDesc)}</p>${extraContent}</header>${staticTrustFooterSrOnly}`;

  if (updatedHtml.includes('<div id="root">')) {
    updatedHtml = updatedHtml.replace(
      /<div id="root">[\s\S]*?<\/div>/,
      `<div id="root">\n      ${crawlerHeader}\n    </div>`
    );
  }

  return updatedHtml;
}

function generateSitemapXml(
  routes: Record<string, RouteSeoMeta>,
  redirectAliases: Record<string, string> = {},
  vercelRedirectSources: Set<string> = new Set()
) {
  const urlEntries = Object.values(routes)
    .filter((meta: RouteSeoMeta) => {
      if (meta.isAlias || meta.noIndex) return false;
      const clean = (meta.path || '/').replace(/\/+$/, '').toLowerCase() || '/';
      if (clean === '/admin' || clean === '/quan-tri') return false;
      if (meta.canonicalPath && meta.canonicalPath.replace(/\/+$/, '').toLowerCase() !== clean) return false;
      if (redirectAliases[clean] || vercelRedirectSources.has(clean)) return false;
      return true;
    })
    .map((meta: RouteSeoMeta) => {
    const loc = `https://angigio.com${meta.path === '/' ? '/' : meta.path}`;
    const lastmod = meta.lastmod || '2026-09-24';
    const changefreq = meta.changefreq || 'weekly';
    const priority = meta.priority !== undefined ? meta.priority.toFixed(2) : '0.80';
    const imageLoc = meta.image?.startsWith('http') ? meta.image : `https://angigio.com${meta.image}`;
    const imageTitle = escapeXml(meta.imageAlt || meta.title);

    return `  <url>
    <loc>${escapeXml(loc)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
    <image:image>
      <image:loc>${escapeXml(imageLoc)}</image:loc>
      <image:title>${imageTitle}</image:title>
    </image:image>
  </url>`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urlEntries.join('\n')}
</urlset>
`;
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
              title: p.seoTitle?.trim() || `${p.title} | Blog Ẩm Thực Hôm Nay Ăn Gì`,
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
        category: cp.category,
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
      category: p.category,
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
    const matchedCustomPost = routePath !== '/' && routePath !== '/blog' ? customPostBySlug.get(cleanSlug) : undefined;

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
    } else {
      const cleanSub = routePath.replace(/^\//, '');
      const subDir = path.join(distDir, cleanSub);
      if (!fs.existsSync(subDir)) {
        fs.mkdirSync(subDir, { recursive: true });
      }
      const customizedHtml = injectMeta(baseHtml, meta, matchedCustomPost, compactDeletedJson, mergedActiveBlogPosts, imageMetaCache);
      fs.writeFileSync(path.join(subDir, 'index.html'), customizedHtml, 'utf-8');
      const htmlFlatPath = path.join(distDir, `${cleanSub}.html`);
      const htmlFlatDir = path.dirname(htmlFlatPath);
      if (!fs.existsSync(htmlFlatDir)) {
        fs.mkdirSync(htmlFlatDir, { recursive: true });
      }
      fs.writeFileSync(htmlFlatPath, customizedHtml, 'utf-8');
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

  // Generate & update sitemap.xml + sitemap-base.xml
  const sitemapXml = generateSitemapXml(routes, redirectAliases, vercelRedirectSources);
  fs.writeFileSync(path.join(distDir, 'sitemap-base.xml'), sitemapXml, 'utf-8');
  const publicDir = path.resolve(process.cwd(), 'public');
  if (fs.existsSync(publicDir)) {
    fs.writeFileSync(path.join(publicDir, 'sitemap.xml'), sitemapXml, 'utf-8');
  }
  // On Vercel, omit static dist/sitemap.xml so /sitemap.xml always hits dynamic /api/sitemap Serverless Function
  if (process.env.VERCEL || process.env.VERCEL_ENV) {
    const distSitemap = path.join(distDir, 'sitemap.xml');
    if (fs.existsSync(distSitemap)) {
      fs.unlinkSync(distSitemap);
    }
  } else {
    fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemapXml, 'utf-8');
  }

  // Copy vercel.json and create _redirects for static hosts
  const vercelJsonPath = path.resolve(process.cwd(), 'vercel.json');
  if (fs.existsSync(vercelJsonPath)) {
    fs.copyFileSync(vercelJsonPath, path.join(distDir, 'vercel.json'));
  }
  const redirectsContent = '/*    /index.html   200\n';
  fs.writeFileSync(path.join(distDir, '_redirects'), redirectsContent, 'utf-8');
  if (fs.existsSync(publicDir)) {
    fs.writeFileSync(path.join(publicDir, '_redirects'), redirectsContent, 'utf-8');
  }

  console.log(`Prerender SEO HTML pages completed: generated ${count} lightweight routes and updated sitemap!`);
}

generateStaticHtmlPages();
