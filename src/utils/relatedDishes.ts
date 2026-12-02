import { Dish } from '../types';
import type { BlogPost } from '../data/blogPosts';

function normalizeLowerVi(input: string): string {
  return (input || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeAsciiVi(input: string): string {
  return (input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasExactViPhrase(haystackVi: string, phrase: string): boolean {
  const norm = normalizeLowerVi(phrase);
  if (!norm) return false;
  const escaped = norm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\s)${escaped}(?:\\s|$)`, 'iu').test(haystackVi);
}

function hasSlugPhrase(haystackAscii: string, phrase: string): boolean {
  const norm = normalizeAsciiVi(phrase);
  if (!norm) return false;
  const escaped = norm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\s)${escaped}(?:\\s|$)`, 'i').test(haystackAscii);
}

function pickDishesByIds(dishes: Dish[], ids: string[]): Dish[] {
  const map = new Map(dishes.map((d) => [d.id, d]));
  const picked: Dish[] = [];
  for (const id of ids) {
    const found = map.get(id);
    if (found) picked.push(found);
  }
  return picked;
}

export function isDrinkFocusedPost(post: BlogPost, relatedDishes: Dish[]): boolean {
  const signalAscii = normalizeAsciiVi(
    [post.title, post.slug, post.focusKeyword || '', ...(post.tags || [])].join(' ')
  );
  const hasDrinkKeyword =
    hasSlugPhrase(signalAscii, 'cafe') ||
    hasSlugPhrase(signalAscii, 'ca phe') ||
    hasSlugPhrase(signalAscii, 'coffee') ||
    hasSlugPhrase(signalAscii, 'tra sua') ||
    hasSlugPhrase(signalAscii, 'do uong') ||
    hasSlugPhrase(signalAscii, 'quan nuoc');

  return hasDrinkKeyword && relatedDishes.length > 0 && relatedDishes.every((d) => d.category === 'do_uong');
}

export function getRelatedDishesForPost(post: BlogPost | null | undefined, dishes: Dish[]): Dish[] {
  if (!post || !dishes.length) return [];

  // 1. Respect explicit non-empty relatedDishIds attached to the post
  if (Array.isArray(post.relatedDishIds) && post.relatedDishIds.length > 0) {
    const explicit = pickDishesByIds(dishes, post.relatedDishIds);
    if (explicit.length > 0) return explicit.slice(0, 4);
  }

  const primaryVi = normalizeLowerVi(
    [post.title, post.focusKeyword || '', ...(post.tags || [])].join(' ')
  );
  const fullVi = normalizeLowerVi(
    [post.title, post.focusKeyword || '', ...(post.tags || []), post.excerpt || '', post.category || ''].join(' ')
  );
  const slugAscii = normalizeAsciiVi(post.slug);
  const fullAscii = normalizeAsciiVi(
    [post.title, post.slug, post.focusKeyword || '', ...(post.tags || []), post.excerpt || ''].join(' ')
  );

  // 2. Topic-specific curated dish sets (accent-sensitive Vietnamese + strict slug boundaries)
  const topicRules: Array<{ match: () => boolean; ids: string[] }> = [
    // Cafe, specialty coffee, milk tea & drinks
    {
      match: () =>
        hasSlugPhrase(fullAscii, 'cafe') ||
        hasExactViPhrase(fullVi, 'cà phê') ||
        hasSlugPhrase(fullAscii, 'ca phe') ||
        hasSlugPhrase(fullAscii, 'coffee') ||
        hasExactViPhrase(fullVi, 'trà sữa') ||
        hasExactViPhrase(fullVi, 'đồ uống'),
      ids: ['ca-phe-muoi-hue', 'ca-phe-sua-da-sai-gon', 'tra-o-long-sua-nuong', 'tra-dao-cam-sa'],
    },
    // Vegetarian / Vegan
    {
      match: () =>
        hasExactViPhrase(primaryVi, 'chay') ||
        hasExactViPhrase(primaryVi, 'món chay') ||
        hasExactViPhrase(primaryVi, 'đồ chay') ||
        hasSlugPhrase(slugAscii, 'chay'),
      ids: ['com-chay-suon-non-kho-tieu', 'canh-chua-chay', 'lau-nam-chay', 'banh-xeo-chay'],
    },
    // Light, healthy, anti-greasy ("ăn gì cho đỡ ngán", salad, gỏi)
    {
      match: () =>
        hasExactViPhrase(primaryVi, 'đỡ ngán') ||
        hasExactViPhrase(primaryVi, 'giải ngấy') ||
        hasExactViPhrase(primaryVi, 'thanh đạm') ||
        hasExactViPhrase(primaryVi, 'đổi vị') && hasExactViPhrase(primaryVi, 'ngán') ||
        hasSlugPhrase(slugAscii, 'do ngan') ||
        hasSlugPhrase(slugAscii, 'healthy') ||
        hasSlugPhrase(slugAscii, 'salad'),
      ids: ['goi-ngo-sen-tom-thit', 'goi-xoai-xanh-ca-sac', 'canh-chua-ca-loc', 'salad-uc-ga-ap-chao'],
    },
    // Fish & Seafood dishes ("cá" with accent, never collides with "cả nhà")
    {
      match: () =>
        hasExactViPhrase(primaryVi, 'cá') ||
        hasExactViPhrase(primaryVi, 'món cá') ||
        hasExactViPhrase(primaryVi, 'các món cá') ||
        hasExactViPhrase(primaryVi, 'hải sản') ||
        hasSlugPhrase(slugAscii, 'mon ca') ||
        hasSlugPhrase(slugAscii, 'ca lam mon gi'),
      ids: ['com-ca-kho-to', 'canh-chua-ca-loc', 'bun-ca-cay-hai-phong', 'goi-xoai-xanh-ca-sac'],
    },
    // Egg dishes
    {
      match: () =>
        hasExactViPhrase(primaryVi, 'trứng') ||
        hasExactViPhrase(primaryVi, 'món trứng') ||
        hasSlugPhrase(slugAscii, 'trung lam mon gi'),
      ids: ['com-thit-kho-tau', 'bot-chien-gion-trung-doi', 'salad-bo-trung-long-dao', 'banh-flan-caramen-cafe'],
    },
    // Chicken
    {
      match: () =>
        hasExactViPhrase(primaryVi, 'gà') ||
        hasExactViPhrase(primaryVi, 'thịt gà') ||
        hasSlugPhrase(slugAscii, 'thit ga'),
      ids: ['com-ga-xoi-mo', 'pho-ga-ta-la-chanh', 'ga-nuong-com-lam', 'ga-ran-gion-cay'],
    },
    // Beef
    {
      match: () =>
        hasExactViPhrase(primaryVi, 'bò') ||
        hasExactViPhrase(primaryVi, 'thịt bò') ||
        hasSlugPhrase(slugAscii, 'thit bo'),
      ids: ['pho-bo-tai-lan', 'com-rang-dua-bo', 'bo-bit-tet-sot-tieu', 'pho-cuon-thit-bo'],
    },
    // Soup / Hotpot / Porridge (placed before generic pork so "thịt heo nấu canh" suggests soups!)
    {
      match: () =>
        hasExactViPhrase(primaryVi, 'canh') ||
        hasExactViPhrase(primaryVi, 'món canh') ||
        hasExactViPhrase(primaryVi, 'lẩu') ||
        hasExactViPhrase(primaryVi, 'cháo') ||
        hasSlugPhrase(slugAscii, 'nau canh'),
      ids: ['canh-chua-ca-loc', 'bao-tu-ham-tieu', 'chao-suon-sun-quay', 'lau-thai-hai-san'],
    },
    // Pork ear (tai heo)
    {
      match: () => hasExactViPhrase(primaryVi, 'tai heo') || hasSlugPhrase(slugAscii, 'tai heo'),
      ids: ['tai-heo-sot-thai-chua-cay', 'goi-ngo-sen-tom-thit', 'nem-chua-ran-ha-noi', 'bun-dau-mam-tom'],
    },
    // Pork knuckle / hock (giò heo / chân giò)
    {
      match: () =>
        hasExactViPhrase(primaryVi, 'giò heo') ||
        hasExactViPhrase(primaryVi, 'chân giò') ||
        hasSlugPhrase(slugAscii, 'gio heo'),
      ids: ['gio-heo-chien-gion', 'bun-bo-hue-dac-biet', 'bao-tu-ham-tieu', 'canh-chua-ca-loc'],
    },
    // Pork ribs / cutlet (sườn heo / cốt lết)
    {
      match: () =>
        hasExactViPhrase(primaryVi, 'sườn') ||
        hasExactViPhrase(primaryVi, 'sườn heo') ||
        hasExactViPhrase(primaryVi, 'sườn non') ||
        hasExactViPhrase(primaryVi, 'cốt lết') ||
        hasSlugPhrase(slugAscii, 'suon heo') ||
        hasSlugPhrase(slugAscii, 'cot let'),
      ids: ['com-tam-suon-bi-cha', 'suon-nuong-bbq', 'com-suon-cay-thai-lan', 'chao-suon-sun-quay'],
    },
    // Air fryer / Grill / Crispy fried
    {
      match: () =>
        hasExactViPhrase(primaryVi, 'nồi chiên không dầu') ||
        hasExactViPhrase(primaryVi, 'nướng') ||
        hasSlugPhrase(slugAscii, 'noi chien khong dau'),
      ids: ['suon-nuong-bbq', 'ga-nuong-com-lam', 'gio-heo-chien-gion', 'dau-hu-chien-gion'],
    },
    // Braised pork (thịt kho)
    {
      match: () =>
        hasExactViPhrase(primaryVi, 'thịt kho') ||
        hasExactViPhrase(primaryVi, 'món kho') ||
        hasSlugPhrase(slugAscii, 'kho gi ngon'),
      ids: ['com-thit-kho-tau', 'com-ca-kho-to', 'com-tam-suon-bi-cha', 'heo-quay-banh-hoi'],
    },
    // Stir-fry with pork vs general stir-fry
    {
      match: () => hasExactViPhrase(primaryVi, 'thịt heo xào') || hasSlugPhrase(slugAscii, 'thit heo xao'),
      ids: ['com-thit-kho-tau', 'bun-thit-nuong-cha-gio', 'com-tam-suon-bi-cha', 'salad-rau-mam-bo-xao'],
    },
    {
      match: () => hasExactViPhrase(primaryVi, 'món xào') || hasExactViPhrase(primaryVi, 'xào'),
      ids: ['com-rang-dua-bo', 'salad-rau-mam-bo-xao', 'oc-huong-xao-bo-toi', 'nui-xao-bo-sot-ca'],
    },
    // Boiled pork & pork prep tips (luộc thịt / khử mùi)
    {
      match: () =>
        hasExactViPhrase(primaryVi, 'thịt luộc') ||
        hasExactViPhrase(primaryVi, 'luộc thịt') ||
        hasExactViPhrase(primaryVi, 'khử mùi'),
      ids: ['goi-cuon-tom-thit', 'com-thit-kho-tau', 'heo-quay-banh-hoi', 'bun-dau-mam-tom'],
    },
    // General Pork (ba chỉ, thịt nạc, thịt băm, thịt heo)
    {
      match: () =>
        hasExactViPhrase(primaryVi, 'thịt heo') ||
        hasExactViPhrase(primaryVi, 'ba chỉ') ||
        hasExactViPhrase(primaryVi, 'thịt nạc') ||
        hasExactViPhrase(primaryVi, 'thịt băm') ||
        hasExactViPhrase(primaryVi, 'thịt xay'),
      ids: ['com-thit-kho-tau', 'com-tam-suon-bi-cha', 'bun-cha-ha-noi', 'heo-quay-banh-hoi'],
    },
    // Pizza / Pasta / Western food
    {
      match: () =>
        hasSlugPhrase(fullAscii, 'pizza') ||
        hasExactViPhrase(fullVi, 'mì ý') ||
        hasSlugPhrase(fullAscii, 'pasta'),
      ids: ['pizza-hai-san-pesto', 'mi-y-bolognese', 'mi-y-carbonara', 'hamburger-bo-pho-mai'],
    },
    // Snacks / Desserts
    {
      match: () =>
        hasExactViPhrase(primaryVi, 'ăn vặt') ||
        hasExactViPhrase(primaryVi, 'tráng miệng') ||
        hasExactViPhrase(primaryVi, 'chè'),
      ids: ['banh-trang-tron-sa-te', 'che-khuc-bach-thanh-mat', 'tau-hu-tran-chau-duong-den', 'banh-flan-caramen-cafe'],
    },
    // Budget meal (100k / tiết kiệm)
    {
      match: () =>
        hasSlugPhrase(fullAscii, '100k') ||
        hasExactViPhrase(primaryVi, '100 nghìn') ||
        hasExactViPhrase(primaryVi, 'tiết kiệm'),
      ids: ['com-thit-kho-tau', 'canh-chua-ca-loc', 'dau-hu-chien-gion', 'com-ca-kho-to'],
    },
    // Weekend menu
    {
      match: () => hasExactViPhrase(primaryVi, 'cuối tuần'),
      ids: ['lau-thai-hai-san', 'suon-nuong-bbq', 'bun-cha-ha-noi', 'goi-ngo-sen-tom-thit'],
    },
    // Beginner-friendly meals
    {
      match: () => hasExactViPhrase(primaryVi, 'mới bắt đầu') || hasExactViPhrase(primaryVi, 'dễ làm'),
      ids: ['com-thit-kho-tau', 'pho-ga-ta-la-chanh', 'canh-chua-ca-loc', 'com-chien-duong-chau'],
    },
    // Daily family menu ("hôm nay ăn gì", "trưa nay ăn gì", "tối nay ăn gì", "mâm cơm")
    {
      match: () =>
        hasExactViPhrase(primaryVi, 'thực đơn') ||
        hasExactViPhrase(primaryVi, 'mâm cơm') ||
        hasExactViPhrase(primaryVi, 'hôm nay ăn gì') ||
        hasExactViPhrase(primaryVi, 'trưa nay ăn gì') ||
        hasExactViPhrase(primaryVi, 'tối nay ăn gì') ||
        hasExactViPhrase(primaryVi, 'món ngon mỗi ngày'),
      ids: ['com-tam-suon-bi-cha', 'com-ca-kho-to', 'canh-chua-ca-loc', 'goi-ngo-sen-tom-thit'],
    },
  ];

  for (const rule of topicRules) {
    if (rule.match()) {
      const matched = pickDishesByIds(dishes, rule.ids);
      if (matched.length > 0) return matched;
    }
  }

  // 3. Dynamic token-overlap fallback using accent-preserving Vietnamese words
  const stopWords = new Set([
    'món', 'ngon', 'cách', 'làm', 'nấu', 'ăn', 'gì', 'hôm', 'nay', 'cho', 'của', 'và', 'với',
    'tại', 'nhà', 'dễ', 'nhất', 'chuẩn', 'vị', 'gợi', 'ý', 'bữa', 'cơm', 'gia', 'đình',
    'cả', 'review', 'top', 'quán', 'đẹp', 'chill', 'sài', 'gòn', 'tphcm', 'mỗi', 'ngày', 'để',
  ]);
  const tokens = Array.from(new Set(primaryVi.split(' ').filter((t) => t.length >= 2 && !stopWords.has(t))));

  if (tokens.length > 0) {
    const scored = dishes
      .map((dish) => {
        const dishTextVi = normalizeLowerVi(
          `${dish.vietnameseName || ''} ${dish.name} ${dish.description} ${(dish.popularTags || []).join(' ')} ${dish.searchKeyword || ''}`
        );
        let score = 0;
        for (const token of tokens) {
          if (hasExactViPhrase(dishTextVi, token)) {
            score += token.length >= 3 ? 3 : 1;
          }
        }
        return { dish, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score);

    if (scored.length > 0) {
      return scored.slice(0, 4).map((s) => s.dish);
    }
  }

  // 4. Balanced final fallback
  return pickDishesByIds(dishes, ['com-tam-suon-bi-cha', 'pho-bo-tai-lan', 'goi-ngo-sen-tom-thit', 'ca-phe-sua-da-sai-gon']);
}
