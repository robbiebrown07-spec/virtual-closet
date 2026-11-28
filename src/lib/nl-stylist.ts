import type {
  ClosetItem,
  StylistCatalogItemSummary,
  StylistQueryPayload,
  StylistTripContext,
} from '../types';
import {
  classifyTryOnSlot,
  matchItemToPalette,
  type OwnerColorPalette,
  type TryOnSlotKey,
} from './best-colors';
import { scoreItemCompatibility } from './compatibility';
import type { OutfitOccasion } from './persistence';
import {
  detectTaxonomiesInPrompt,
  inferItemMicroCategories,
  inferItemStyles,
} from './style-taxonomy';

export type { StylistCatalogItemSummary, StylistQueryPayload, StylistTripContext };

export interface StylistOutfitPackage {
  id: string;
  title: string;
  occasion: OutfitOccasion;
  weather: 'Warm' | 'Mild' | 'Cold';
  formality: 'Casual' | 'Smart Casual' | 'Formal';
  rationale: string;
  slots: Record<TryOnSlotKey, string | null>;
  anchorIds: string[];
}

export interface StylistSearchResponse {
  answer: string;
  mode: 'gemini' | 'local';
  modelUsed?: string;
  outfits: StylistOutfitPackage[];
  matchedItemIds: string[];
  followUpSuggestions: string[];
}

const ALL_SLOTS: TryOnSlotKey[] = [
  'top',
  'outer',
  'bottom',
  'shoes',
  'eyewear',
  'belt',
  'watch',
  'neckwear',
  'hat',
];

export function emptySlotMap(): Record<TryOnSlotKey, string | null> {
  return {
    top: null,
    outer: null,
    bottom: null,
    shoes: null,
    eyewear: null,
    belt: null,
    watch: null,
    neckwear: null,
    hat: null,
  };
}

export function buildCatalogSummary(
  items: ClosetItem[],
  palette: OwnerColorPalette,
): StylistCatalogItemSummary[] {
  return items
    .filter((it) => !it.archived)
    .map((it) => {
      const pal = matchItemToPalette(it, palette);
      return {
        id: it.id,
        name: it.name,
        category: it.category,
        subcategory: it.subcategory,
        slot: classifyTryOnSlot(it),
        color: it.color,
        colorFamily: it.colorFamily,
        pattern: it.pattern,
        designer: it.designer,
        material: it.material,
        season: it.season,
        formality: it.formality,
        bestColor: pal && pal.isStrongMatch ? pal.swatch.name : undefined,
        styles: inferItemStyles(it),
        microCategories: inferItemMicroCategories(it),
      };
    });
}

function normalizeOccasion(val?: string): OutfitOccasion {
  const v = (val ?? '').toLowerCase();
  if (v.includes('work') || v.includes('office') || v.includes('business') || v.includes('formal')) {
    return 'Work';
  }
  if (v.includes('date') || v.includes('dinner') || v.includes('evening') || v.includes('wedding')) {
    return 'Date Night';
  }
  if (v.includes('golf') || v.includes('course')) return 'Golf';
  if (v.includes('bellport') || v.includes('coastal') || v.includes('beach')) return 'Bellport';
  return 'Weekend';
}

function normalizeWeather(val?: string): 'Warm' | 'Mild' | 'Cold' {
  const v = (val ?? '').toLowerCase();
  if (v.includes('warm') || v.includes('hot') || v.includes('summer')) return 'Warm';
  if (v.includes('cold') || v.includes('winter') || v.includes('chilly') || v.includes('freez')) {
    return 'Cold';
  }
  return 'Mild';
}

function normalizeFormality(val?: string): 'Casual' | 'Smart Casual' | 'Formal' {
  const v = (val ?? '').toLowerCase();
  if (v.includes('formal') || v.includes('suit') || v.includes('tailor')) return 'Formal';
  if (v.includes('smart') || v.includes('date') || v.includes('work') || v.includes('office')) {
    return 'Smart Casual';
  }
  return 'Casual';
}

export function resolveEffectiveAnchorIds(
  query: string,
  includePreselected: boolean,
  anchorIds: string[],
  items: ClosetItem[],
): string[] {
  const q = query.toLowerCase();
  const explicitScratch =
    /\b(from scratch|ignore (what|selected|worn|current)|without (pre-?selected|selected|worn)|fresh outfit|brand new outfit)\b/.test(
      q,
    );
  const explicitUseSelected =
    /\b(this|these|current|wearing|worn|selected|around my|with my|keep the|keep my)\b/.test(q);

  const byId = new Map(items.map((i) => [i.id, i]));
  const resultIds: string[] = [];

  if (!explicitScratch && (includePreselected || explicitUseSelected)) {
    for (const id of anchorIds) {
      if (byId.has(id) && !resultIds.includes(id)) resultIds.push(id);
    }
  }

  // Also detect if the prompt explicitly names a distinctive closet item (e.g. "mallard", "fair isle", "herringbone suit")
  const distinctivePhrases: Array<{ rx: RegExp; match: (it: ClosetItem) => boolean }> = [
    {
      rx: /\bfair\s*isle\b/,
      match: (it) => `${it.name} ${it.subcategory}`.toLowerCase().includes('fair isle'),
    },
    {
      rx: /\bmallard|duck\b/,
      match: (it) => `${it.name}`.toLowerCase().includes('mallard'),
    },
    {
      rx: /\bherringbone\s+(suit|blazer)\b/,
      match: (it) => `${it.name} ${it.pattern}`.toLowerCase().includes('herringbone') && it.category === 'Tailoring & Formal',
    },
    {
      rx: /\bdonegal\b/,
      match: (it) => `${it.name} ${it.pattern}`.toLowerCase().includes('donegal'),
    },
  ];

  for (const dp of distinctivePhrases) {
    if (dp.rx.test(q)) {
      const hit = items.find((it) => !it.archived && dp.match(it));
      if (hit && !resultIds.includes(hit.id)) {
        resultIds.push(hit.id);
      }
    }
  }

  return resultIds;
}

/**
 * Validates and repairs raw outfit packages (from Gemini or local logic) so every item ID is
 * verified against `items`, anchored pre-selected items remain locked in their slots, and
 * core slots (`top`/`outer`, `bottom`, `shoes`) are complete when available.
 */
export function normalizeAndRepairOutfits(
  rawOutfits: Array<{
    title?: string;
    occasion?: string;
    weather?: string;
    formality?: string;
    rationale?: string;
    slots?: Partial<Record<string, string | null>>;
    itemIds?: string[];
  }>,
  items: ClosetItem[],
  effectiveAnchorIds: string[],
  palette: OwnerColorPalette,
): StylistOutfitPackage[] {
  const activeItems = items.filter((i) => !i.archived);
  const byId = new Map(activeItems.map((i) => [i.id, i]));

  const anchorBySlot = new Map<TryOnSlotKey, ClosetItem>();
  for (const aid of effectiveAnchorIds) {
    const it = byId.get(aid);
    const sl = it ? classifyTryOnSlot(it) : null;
    if (it && sl && !anchorBySlot.has(sl)) {
      anchorBySlot.set(sl, it);
    }
  }

  const repaired: StylistOutfitPackage[] = [];

  rawOutfits.forEach((raw, idx) => {
    const slots = emptySlotMap();

    // 1. Place any flat itemIds list into slots
    if (Array.isArray(raw.itemIds)) {
      for (const rawId of raw.itemIds) {
        const it = byId.get(rawId);
        const sl = it ? classifyTryOnSlot(it) : null;
        if (it && sl && !slots[sl]) slots[sl] = it.id;
      }
    }

    // 2. Place explicit slot map entries (verifying actual slot compatibility)
    if (raw.slots && typeof raw.slots === 'object') {
      for (const k of ALL_SLOTS) {
        const candId = raw.slots[k];
        if (!candId) continue;
        const it = byId.get(candId);
        if (!it) continue;
        const trueSlot = classifyTryOnSlot(it) ?? k;
        slots[trueSlot] = it.id;
      }
    }

    // 3. Enforce pre-selected anchor items!
    for (const [sl, anchorIt] of anchorBySlot.entries()) {
      slots[sl] = anchorIt.id;
    }

    // 4. Ensure core outfit completeness (at least 1 upper garment + bottom + shoes if closet has them)
    const currentAnchors = (): Array<{ slot: TryOnSlotKey; item: ClosetItem }> =>
      ALL_SLOTS.filter((s) => slots[s] && byId.has(slots[s]!)).map((s) => ({
        slot: s,
        item: byId.get(slots[s]!)!,
      }));

    const pickBestForSlot = (targetSlot: TryOnSlotKey, avoidIds: Set<string>): ClosetItem | null => {
      const pool = activeItems.filter(
        (it) => classifyTryOnSlot(it) === targetSlot && !avoidIds.has(it.id),
      );
      if (pool.length === 0) return null;
      const anchors = currentAnchors();
      if (anchors.length === 0) return pool[idx % pool.length];
      const scored = pool
        .map((it) => scoreItemCompatibility(it, targetSlot, anchors, palette))
        .filter((m): m is NonNullable<typeof m> => m !== null)
        .sort((a, b) => b.score - a.score);
      if (scored.length > 0) {
        return scored[Math.min(idx, scored.length - 1)].item;
      }
      return pool[idx % pool.length];
    };

    const usedAcrossPrior = new Set<string>();
    for (const prev of repaired) {
      if (prev.slots.top && !anchorBySlot.has('top')) usedAcrossPrior.add(prev.slots.top);
      if (prev.slots.outer && !anchorBySlot.has('outer')) usedAcrossPrior.add(prev.slots.outer);
    }

    if (!slots.top && !slots.outer) {
      const pickedTop = pickBestForSlot('top', usedAcrossPrior);
      if (pickedTop) slots.top = pickedTop.id;
    }
    if (!slots.bottom) {
      const pickedBot = pickBestForSlot('bottom', new Set());
      if (pickedBot) slots.bottom = pickedBot.id;
    }
    if (!slots.shoes) {
      const pickedShoes = pickBestForSlot('shoes', new Set());
      if (pickedShoes) slots.shoes = pickedShoes.id;
    }

    const validCount = ALL_SLOTS.filter((s) => Boolean(slots[s])).length;
    if (validCount === 0) return;

    repaired.push({
      id: `ai-pkg-${Date.now()}-${idx}`,
      title: raw.title?.trim() || `Curated Look ${idx + 1}`,
      occasion: normalizeOccasion(raw.occasion),
      weather: normalizeWeather(raw.weather),
      formality: normalizeFormality(raw.formality),
      rationale:
        raw.rationale?.trim() ||
        'Balanced proportions, coordinated leather tones, and flattering palette harmony.',
      slots,
      anchorIds: Array.from(anchorBySlot.values()).map((i) => i.id),
    });
  });

  return repaired;
}

// ============================================================================
// TIER-3 DETERMINISTIC NATURAL-LANGUAGE STYLIST & OUTFIT PACKAGER
// ============================================================================

const COLOR_SYNONYMS: Array<{ label: string; rx: RegExp; matchText: RegExp }> = [
  { label: 'navy', rx: /\bnavy|indigo|midnight\b/, matchText: /navy|indigo|midnight/ },
  { label: 'blue', rx: /\bblue|sky|chambray|slate blue|cobalt|french blue\b/, matchText: /blue|sky|chambray|cobalt/ },
  { label: 'green', rx: /\bgreen|olive|sage|forest|moss|pine|celadon|eucalyptus\b/, matchText: /green|olive|sage|forest|moss|pine|celadon/ },
  { label: 'camel/tan', rx: /\bcamel|tan|khaki|sand|oatmeal|beige|stone|chino\b/, matchText: /camel|tan|khaki|sand|oatmeal|beige|stone/ },
  { label: 'brown', rx: /\bbrown|espresso|walnut|cognac|tortoise|taupe\b/, matchText: /brown|espresso|walnut|cognac|tortoise|taupe/ },
  { label: 'rust/burgundy', rx: /\brust|terracotta|burgundy|oxblood|wine|maroon|brick|red|plum\b/, matchText: /rust|terracotta|burgundy|oxblood|wine|maroon|brick|red|plum/ },
  { label: 'grey/charcoal', rx: /\bgrey|gray|charcoal|heather|slate\b/, matchText: /grey|gray|charcoal|heather|slate/ },
  { label: 'white/cream', rx: /\bwhite|cream|ivory|ecru|bone\b/, matchText: /white|cream|ivory|ecru|bone/ },
  { label: 'black', rx: /\bblack|onyx|obsidian\b/, matchText: /\bblack|onyx|obsidian/ },
];

const GARMENT_KEYWORDS: Array<{ label: string; rx: RegExp; matchItem: (it: ClosetItem) => boolean }> = [
  { label: 'sweaters & knits', rx: /\bsweater|sweaters|knit|knits|crewneck|cashmere|cardigan|pullover\b/, matchItem: (it) => it.category === 'Sweaters & Knits' || /sweater|crewneck|cashmere|cardigan/.test(`${it.subcategory} ${it.name}`.toLowerCase()) },
  { label: 'quarter-zips', rx: /\bquarter[- ]?zip|half[- ]?zip|q[- ]?zip\b/, matchItem: (it) => /quarter|half-zip|half zip/.test(`${it.subcategory} ${it.name}`.toLowerCase()) },
  { label: 'jackets & coats', rx: /\bjacket|jackets|coat|coats|outerwear|parka|puffer|fleece|vest|chore|rain\b/, matchItem: (it) => it.category === 'Outerwear' || /jacket|coat|parka|puffer|fleece|vest|chore/.test(`${it.subcategory} ${it.name}`.toLowerCase()) },
  { label: 'blazers & suits', rx: /\bblazer|blazers|suit|suits|sport coat|tailoring|formal\b/, matchItem: (it) => it.category === 'Tailoring & Formal' || /blazer|suit|sport coat/.test(`${it.subcategory} ${it.name}`.toLowerCase()) },
  { label: 'button-down shirts', rx: /\bshirt|shirts|oxford|button[- ]?down|dress shirt|linen shirt|poplin|flannel\b/, matchItem: (it) => it.category === 'Tops' && !/t-shirt|tee|polo/.test(`${it.subcategory} ${it.name}`.toLowerCase()) },
  { label: 'polos', rx: /\bpolo|polos\b/, matchItem: (it) => /polo/.test(`${it.subcategory} ${it.name}`.toLowerCase()) },
  { label: 't-shirts & tees', rx: /\bt-shirt|t-shirts|tee|tees\b/, matchItem: (it) => /t-shirt|tee/.test(`${it.subcategory} ${it.name}`.toLowerCase()) },
  { label: 'pants & trousers', rx: /\bpant|pants|trouser|trousers|chino|chinos|slacks\b/, matchItem: (it) => it.category === 'Bottoms' && !/short|swim|trunk|jean|denim/.test(`${it.subcategory} ${it.name}`.toLowerCase()) },
  { label: 'jeans & denim', rx: /\bjean|jeans|denim|selvedge\b/, matchItem: (it) => /jean|denim|selvedge/.test(`${it.subcategory} ${it.name} ${it.material}`.toLowerCase()) },
  { label: 'shorts', rx: /\bshort|shorts|swim|trunks\b/, matchItem: (it) => /short|swim|trunk/.test(`${it.subcategory} ${it.name}`.toLowerCase()) },
  { label: 'shoes & footwear', rx: /\bshoe|shoes|sneaker|sneakers|loafer|loafers|boot|boots|slide|slides|footwear\b/, matchItem: (it) => it.category === 'Shoes' },
  { label: 'belts', rx: /\bbelt|belts\b/, matchItem: (it) => /belt/.test(`${it.subcategory} ${it.name}`.toLowerCase()) },
  { label: 'watches & bracelets', rx: /\bwatch|watches|bracelet|wrist\b/, matchItem: (it) => /watch|bracelet|cuff|shackle/.test(`${it.subcategory} ${it.name}`.toLowerCase()) },
  { label: 'sunglasses & glasses', rx: /\bsunglass|sunglasses|glasses|eyewear|eyeglass|wayfarer|optical\b/, matchItem: (it) => /sunglass|eyeglass|optical|glasses|wayfarer/.test(`${it.subcategory} ${it.name}`.toLowerCase()) },
  { label: 'ties & neckwear', rx: /\btie|ties|necktie|bow tie|scarf\b/, matchItem: (it) => /tie|bow|scarf/.test(`${it.subcategory} ${it.name}`.toLowerCase()) },
];

export function runLocalStylistSearch(
  payload: StylistQueryPayload,
  items: ClosetItem[],
  palette: OwnerColorPalette,
): StylistSearchResponse {
  const activeItems = items.filter((i) => !i.archived);
  const byId = new Map(activeItems.map((i) => [i.id, i]));
  const rawQ = payload.query.trim();
  const q = rawQ.toLowerCase();

  const effectiveAnchorIds = resolveEffectiveAnchorIds(
    rawQ,
    payload.includePreselected,
    payload.anchorIds,
    activeItems,
  );
  const anchorItems = effectiveAnchorIds
    .map((id) => byId.get(id))
    .filter((x): x is ClosetItem => Boolean(x));

  // Parse requested outfit count (e.g. "3 outfits", "pack 4 looks", "two outfits")
  let requestedCount = 0;
  const numMatch =
    q.match(/\b(\d+)\s+(?:[\w-]+\s+){0,2}(?:outfits?|looks?|combinations?|options?|ways)\b/) ??
    q.match(/\bpack\s+(\d+)\b/);
  if (numMatch) {
    requestedCount = Math.max(1, Math.min(5, parseInt(numMatch[1], 10)));
  } else if (/\b(two|couple)\s+(?:[\w-]+\s+){0,2}(?:outfits?|looks?)\b/.test(q)) {
    requestedCount = 2;
  } else if (/\bthree\s+(?:[\w-]+\s+){0,2}(?:outfits?|looks?)\b/.test(q)) {
    requestedCount = 3;
  } else if (/\bfour\s+(?:[\w-]+\s+){0,2}(?:outfits?|looks?)\b/.test(q)) {
    requestedCount = 4;
  }

  const wantsOutfits =
    requestedCount > 0 ||
    anchorItems.length > 0 ||
    /\b(outfit|outfits|wear|look|looks|pair|goes with|match with|style|build|package|pack|suitcase|trip|weekend|dinner|date|wedding|work|office|golf|layer|layered|around)\b/.test(
      q,
    );

  // Detect negations ("no black", "without shorts", "not white", "avoiding jeans")
  const excludedColors: RegExp[] = [];
  for (const c of COLOR_SYNONYMS) {
    const negRx = new RegExp(
      `\\b(?:no|not|without|avoid|avoiding|skip|except|other than)\\s+(?:\\w+\\s+){0,2}(?:${c.rx.source.replace(/^\\b|\\b$/g, '')})\\b`,
    );
    if (negRx.test(q)) excludedColors.push(c.matchText);
  }
  const excludeShorts = /\b(?:no|not|without|avoid|skip)\s+(?:\w+\s+)?shorts\b/.test(q);
  const excludeJeans = /\b(?:no|not|without|avoid|skip)\s+(?:\w+\s+)?(?:jeans|denim)\b/.test(q);
  const excludeSneakers = /\b(?:no|not|without|avoid|skip)\s+(?:\w+\s+)?sneakers\b/.test(q);

  // Detect positive color & attribute filters
  const wantedColors = COLOR_SYNONYMS.filter(
    (c) => c.rx.test(q) && !excludedColors.includes(c.matchText),
  );
  const wantsBestColors =
    /\bbest color|best colors|flatter|flattering|my palette|my colors\b/.test(q) ||
    payload.activeTab === 'colors';
  const wantedGarments = GARMENT_KEYWORDS.filter((g) => g.rx.test(q));

  // Weather & temperature detection
  let targetWeather: 'Warm' | 'Mild' | 'Cold' = 'Mild';
  const tempFMatch = q.match(/(\d{2})\s*°?\s*f\b/);
  const tempCMatch = q.match(/(-?\d{1,2})\s*°?\s*c\b/);
  if (tempFMatch) {
    const tf = parseInt(tempFMatch[1], 10);
    targetWeather = tf >= 73 ? 'Warm' : tf <= 54 ? 'Cold' : 'Mild';
  } else if (tempCMatch) {
    const tc = parseInt(tempCMatch[1], 10);
    targetWeather = tc >= 23 ? 'Warm' : tc <= 12 ? 'Cold' : 'Mild';
  } else if (/\bwarm|hot|summer|sunny|humid|beach|pool|tropical|july|august\b/.test(q)) {
    targetWeather = 'Warm';
  } else if (/\bcold|winter|chilly|freezing|snow|ski|december|january|february|brisk|coat\b/.test(q)) {
    targetWeather = 'Cold';
  } else if (payload.tripContext?.forecastSummary) {
    const fs = payload.tripContext.forecastSummary.toLowerCase();
    if (fs.includes('warm') || fs.includes('hot')) targetWeather = 'Warm';
    else if (fs.includes('cold') || fs.includes('snow')) targetWeather = 'Cold';
  }

  // Formality & occasion detection
  let targetFormality: 'Casual' | 'Smart Casual' | 'Formal' = 'Smart Casual';
  let targetOccasion: OutfitOccasion = 'Weekend';
  if (/\bwedding|formal|suit|tie|black tie|interview|boardroom\b/.test(q)) {
    targetFormality = 'Formal';
    targetOccasion = /\bwedding|dinner|evening\b/.test(q) ? 'Date Night' : 'Work';
  } else if (/\bwork|office|business|meeting|friday\b/.test(q)) {
    targetFormality = 'Smart Casual';
    targetOccasion = 'Work';
  } else if (/\bdate|dinner|anniversary|drinks|cocktail|restaurant\b/.test(q)) {
    targetFormality = 'Smart Casual';
    targetOccasion = 'Date Night';
  } else if (/\bgolf|course|tee time|country club\b/.test(q)) {
    targetFormality = 'Casual';
    targetOccasion = 'Golf';
  } else if (/\bbellport|coastal|hamptons|beach|boat\b/.test(q)) {
    targetFormality = /\bdinner\b/.test(q) ? 'Smart Casual' : 'Casual';
    targetOccasion = 'Bellport';
  } else if (/\bcasual|weekend|errands|coffee|relaxed|travel|flight|sunday\b/.test(q)) {
    targetFormality = 'Casual';
    targetOccasion = 'Weekend';
  }

  const wantsLayering =
    /\blayer|layered|layering|over a|under a|jacket|blazer|sweater|quarter[- ]?zip|chilly|rain|fall|autumn|cold\b/.test(
      q,
    ) || targetWeather === 'Cold' || targetFormality === 'Formal';

  // Material / pattern tokens
  const matTokens = [
    'linen',
    'cashmere',
    'merino',
    'wool',
    'cotton',
    'supima',
    'pique',
    'oxford',
    'corduroy',
    'suede',
    'leather',
    'fleece',
    'chambray',
    'stripe',
    'striped',
    'plaid',
    'check',
    'gingham',
    'herringbone',
    'graphic',
    'solid',
  ].filter((tok) => q.includes(tok));

  // Brand tokens dynamically matched against closet designers
  const designers = Array.from(
    new Set(activeItems.map((i) => i.designer).filter((d) => d && d !== 'Unknown')),
  );
  const matchedDesigners = designers.filter((d) => q.includes(d.toLowerCase()));

  const passesGuardrails = (it: ClosetItem): boolean => {
    const blob = `${it.name} ${it.subcategory} ${it.color} ${it.colorFamily} ${it.material} ${it.pattern}`.toLowerCase();
    for (const ex of excludedColors) {
      if (ex.test(blob)) return false;
    }
    if (excludeShorts && /short|swim|trunk/.test(blob)) return false;
    if (excludeJeans && /jean|denim|selvedge/.test(blob)) return false;
    if (excludeSneakers && /sneaker/.test(blob)) return false;
    return true;
  };

  const detectedTax = detectTaxonomiesInPrompt(rawQ);
  const compatTaxOpts = detectedTax.combinationStyleId
    ? { combinationStyleId: detectedTax.combinationStyleId }
    : undefined;

  // Score every closet item for search relevance
  const scoredMatches: Array<{ item: ClosetItem; score: number }> = [];
  for (const it of activeItems) {
    if (!passesGuardrails(it)) continue;
    let s = 0;
    const blob = `${it.name} ${it.category} ${it.subcategory} ${it.color} ${it.colorFamily} ${it.designer} ${it.material} ${it.pattern}`.toLowerCase();
    const pal = matchItemToPalette(it, palette);
    const isBest = Boolean(pal && pal.isStrongMatch);

    if (detectedTax.styleId && inferItemStyles(it).includes(detectedTax.styleId)) {
      s += 36;
    }
    if (detectedTax.microCategoryId && inferItemMicroCategories(it).includes(detectedTax.microCategoryId)) {
      s += 42;
    }

    if (wantedGarments.length > 0) {
      if (wantedGarments.some((g) => g.matchItem(it))) s += 35;
      else if (!wantsOutfits) continue;
    }
    if (wantedColors.length > 0) {
      if (wantedColors.some((c) => c.matchText.test(blob))) s += 30;
      else if (!wantsOutfits && wantedGarments.length > 0) continue;
    }
    if (matchedDesigners.length > 0) {
      if (matchedDesigners.includes(it.designer)) s += 35;
      else if (!wantsOutfits) continue;
    }
    if (matTokens.length > 0) {
      const hits = matTokens.filter((t) => blob.includes(t.replace('striped', 'stripe'))).length;
      if (hits > 0) s += hits * 22;
      else if (!wantsOutfits && wantedColors.length === 0 && wantedGarments.length === 0) continue;
    }
    if (wantsBestColors) {
      if (isBest) s += 24;
      else if (!wantsOutfits && wantedColors.length === 0) continue;
    } else if (isBest) {
      s += 6;
    }

    // General token overlap for free-form words
    const freeWords = q
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/\s+/)
      .filter(
        (w) =>
          w.length >= 3 &&
          ![
            'the',
            'and',
            'for',
            'with',
            'without',
            'that',
            'what',
            'which',
            'can',
            'you',
            'give',
            'build',
            'make',
            'pack',
            'show',
            'find',
            'all',
            'outfit',
            'outfits',
            'look',
            'looks',
            'wear',
            'clothes',
            'clothing',
            'items',
            'pieces',
            'best',
            'colors',
            'color',
            'around',
            'selected',
            'preselected',
          ].includes(w),
      );
    for (const fw of freeWords) {
      if (blob.includes(fw)) s += 14;
    }

    if (anchorItems.length > 0 && !effectiveAnchorIds.includes(it.id)) {
      const sl = classifyTryOnSlot(it);
      if (sl) {
        const comp = scoreItemCompatibility(
          it,
          sl,
          anchorItems
            .map((a) => ({ slot: classifyTryOnSlot(a)!, item: a }))
            .filter((a) => Boolean(a.slot)),
          palette,
          compatTaxOpts,
        );
        if (comp) s += Math.round(comp.score * 0.25);
      }
    }

    if (s > 0) scoredMatches.push({ item: it, score: s });
  }

  scoredMatches.sort((a, b) => b.score - a.score);
  const matchedItemIds = scoredMatches.slice(0, 24).map((m) => m.item.id);

  // Build 1..N complete, distinct outfit packages
  const outfitsToBuild = wantsOutfits || Boolean(detectedTax.combinationStyleId) || Boolean(detectedTax.styleId)
    ? Math.max(1, requestedCount || (q.includes('trip') || q.includes('pack') ? 3 : anchorItems.length > 0 ? 2 : 2))
    : 0;

  const builtRawOutfits: Array<{
    title: string;
    occasion: OutfitOccasion;
    weather: 'Warm' | 'Mild' | 'Cold';
    formality: 'Casual' | 'Smart Casual' | 'Formal';
    rationale: string;
    slots: Record<TryOnSlotKey, string | null>;
  }> = [];

  if (outfitsToBuild > 0) {
    const anchorSlotMap = new Map<TryOnSlotKey, ClosetItem>();
    for (const a of anchorItems) {
      const sl = classifyTryOnSlot(a);
      if (sl && !anchorSlotMap.has(sl)) anchorSlotMap.set(sl, a);
    }

    const usedPrimaryIds = new Set<string>();

    const selectCandidateForSlot = (
      slot: TryOnSlotKey,
      currentSlots: Record<TryOnSlotKey, string | null>,
      outfitIdx: number,
      preferQueryMatch: boolean,
    ): ClosetItem | null => {
      if (anchorSlotMap.has(slot)) return anchorSlotMap.get(slot)!;

      const currentAnchors = ALL_SLOTS.filter((s) => currentSlots[s] && byId.has(currentSlots[s]!)).map(
        (s) => ({ slot: s, item: byId.get(currentSlots[s]!)! }),
      );

      const slotPool = activeItems.filter((it) => {
        if (classifyTryOnSlot(it) !== slot) return false;
        if (!passesGuardrails(it)) return false;
        const sub = `${it.subcategory} ${it.name}`.toLowerCase();

        if (slot === 'bottom') {
          const isShort = /short|swim|trunk/.test(sub);
          if (targetWeather === 'Warm' && targetFormality === 'Casual' && outfitIdx === 0 && activeItems.some((x) => /short/.test(`${x.subcategory} ${x.name}`.toLowerCase()))) {
            return isShort || /linen|chino/.test(sub);
          }
          if (targetWeather === 'Cold' || targetFormality === 'Formal' || targetOccasion === 'Work') {
            if (isShort) return false;
          }
        }
        if (slot === 'outer') {
          if (targetFormality === 'Formal') {
            return it.category === 'Tailoring & Formal' || /blazer|suit|sport coat/.test(sub);
          }
          if (targetWeather === 'Warm' && !wantsLayering) return false;
        }
        if (slot === 'top' && (wantsLayering || currentSlots.outer)) {
          if (targetFormality === 'Formal' && /t-shirt|tee|polo/.test(sub)) return false;
        }
        return true;
      });

      if (slotPool.length === 0) return null;

      const matchRank = new Map(scoredMatches.map((m, i) => [m.item.id, Math.max(0, 40 - i)]));

      const candidatesScored = slotPool
        .map((it) => {
          let total = 50;
          if (currentAnchors.length > 0) {
            const comp = scoreItemCompatibility(it, slot, currentAnchors, palette, compatTaxOpts);
            if (!comp) return null;
            total = comp.score;
          } else {
            const pal = matchItemToPalette(it, palette);
            if (pal && pal.isStrongMatch) total += 15;
          }
          if (preferQueryMatch && matchRank.has(it.id)) {
            total += matchRank.get(it.id)! * 0.9;
          }
          if (wantedColors.some((c) => c.matchText.test(`${it.color} ${it.name}`.toLowerCase()))) {
            total += 22;
          }
          // Encourage distinct tops/sweaters across multiple outfits while allowing smart trouser/shoe reuse on trips
          if ((slot === 'top' || slot === 'outer') && usedPrimaryIds.has(it.id)) {
            total -= 65;
          } else if (slot === 'bottom' && usedPrimaryIds.has(it.id) && !q.includes('reus')) {
            total -= 22;
          }
          return { item: it, score: total };
        })
        .filter((x): x is { item: ClosetItem; score: number } => x !== null)
        .sort((a, b) => b.score - a.score);

      if (candidatesScored.length === 0) return slotPool[outfitIdx % slotPool.length];
      const pickIdx = currentAnchors.length === 0 ? Math.min(outfitIdx, candidatesScored.length - 1) : 0;
      const chosen = candidatesScored[pickIdx].item;
      usedPrimaryIds.add(chosen.id);
      return chosen;
    };

    for (let i = 0; i < outfitsToBuild; i++) {
      const slots = emptySlotMap();
      for (const [sl, aIt] of anchorSlotMap.entries()) {
        slots[sl] = aIt.id;
      }

      // Decide upper-body structure: single top, single sweater, or layered top + outer
      const shouldLayerThis =
        wantsLayering ||
        Boolean(slots.top && slots.outer) ||
        (targetWeather === 'Cold' && i === 0) ||
        (targetWeather === 'Mild' && i === 1 && activeItems.some((x) => classifyTryOnSlot(x) === 'outer'));

      if (!slots.top && (targetWeather === 'Warm' || shouldLayerThis || !slots.outer)) {
        const topPick = selectCandidateForSlot('top', slots, i, true);
        if (topPick) slots.top = topPick.id;
      }
      if (!slots.outer && (shouldLayerThis || !slots.top)) {
        const outPick = selectCandidateForSlot('outer', slots, i, true);
        if (outPick) slots.outer = outPick.id;
      }
      if (!slots.bottom) {
        const botPick = selectCandidateForSlot('bottom', slots, i, true);
        if (botPick) slots.bottom = botPick.id;
      }
      if (!slots.shoes) {
        const shoePick = selectCandidateForSlot('shoes', slots, i, false);
        if (shoePick) slots.shoes = shoePick.id;
      }

      // Thoughtful realistic accessories when appropriate
      const botIt = slots.bottom ? byId.get(slots.bottom) : null;
      const wearingShorts = botIt && /short|swim|trunk/.test(`${botIt.subcategory} ${botIt.name}`.toLowerCase());
      if (!slots.belt && (!wearingShorts || q.includes('belt')) && (targetFormality !== 'Casual' || q.includes('belt'))) {
        const beltPick = selectCandidateForSlot('belt', slots, i, false);
        if (beltPick) slots.belt = beltPick.id;
      }
      if (!slots.watch && (q.includes('watch') || targetFormality !== 'Casual' || i === 0)) {
        const watchPick = selectCandidateForSlot('watch', slots, i, false);
        if (watchPick) slots.watch = watchPick.id;
      }
      if (!slots.eyewear && (targetWeather === 'Warm' || q.includes('sunglass') || q.includes('glasses'))) {
        const eyePick = selectCandidateForSlot('eyewear', slots, i, false);
        if (eyePick) slots.eyewear = eyePick.id;
      }
      if (!slots.neckwear && (q.includes('tie') || (targetFormality === 'Formal' && i === 0 && q.includes('suit')))) {
        const tiePick = selectCandidateForSlot('neckwear', slots, i, false);
        if (tiePick) slots.neckwear = tiePick.id;
      }

      const heroUpper = (slots.outer ? byId.get(slots.outer) : null) ?? (slots.top ? byId.get(slots.top) : null);
      const underTop = slots.outer && slots.top ? byId.get(slots.top) : null;
      const botPiece = slots.bottom ? byId.get(slots.bottom) : null;

      const titleParts: string[] = [];
      if (heroUpper) titleParts.push(heroUpper.name);
      if (underTop) titleParts.push(`over ${underTop.subcategory || underTop.name}`);
      else if (botPiece) titleParts.push(`& ${botPiece.name}`);
      const title = titleParts.join(' ').slice(0, 62) || `${targetOccasion} Look ${i + 1}`;

      const reasons: string[] = [];
      if (anchorItems.length > 0) {
        reasons.push(`Anchored around ${anchorItems.map((a) => a.name).join(' + ')}`);
      }
      if (underTop && heroUpper) {
        reasons.push(`layered ${heroUpper.color.toLowerCase()} over ${underTop.color.toLowerCase()} for depth`);
      } else if (heroUpper && botPiece) {
        reasons.push(`${heroUpper.color} paired with ${botPiece.color} contrast`);
      }
      if (slots.belt || slots.watch) {
        reasons.push('coordinated leather & wrist hardware');
      }

      builtRawOutfits.push({
        title,
        occasion: targetOccasion,
        weather: targetWeather,
        formality: targetFormality,
        rationale: reasons.join(' · ') || 'Harmonious menswear proportions and flattering color balance.',
        slots,
      });
    }
  }

  const repairedOutfits = normalizeAndRepairOutfits(
    builtRawOutfits,
    activeItems,
    effectiveAnchorIds,
    palette,
  );

  // Compose crisp grounded stylist answer
  let answer = '';
  const isCountQuestion = /\b(how many|count|do i own|do i have)\b/.test(q);
  if (isCountQuestion) {
    const desc =
      wantedGarments.map((g) => g.label).join(', ') ||
      wantedColors.map((c) => c.label).join(', ') ||
      'matching pieces';
    answer = `You have ${scoredMatches.length} ${desc} in ${payload.owner === 'briar' ? "Briar's" : 'your'} closet${
      wantsBestColors ? ' within your Best Colors palette' : ''
    }${scoredMatches.length > 0 ? `, led by ${scoredMatches.slice(0, 3).map((m) => m.item.name).join(', ')}.` : '.'}`;
  } else if (repairedOutfits.length > 0 && anchorItems.length > 0) {
    answer = `Packaged ${repairedOutfits.length} ${repairedOutfits.length === 1 ? 'outfit' : 'outfits'} anchored around ${anchorItems
      .map((a) => a.name)
      .join(' and ')}, matching leather tones, ${targetWeather.toLowerCase()}-weather weight, and ${targetFormality.toLowerCase()} proportions.`;
  } else if (repairedOutfits.length > 0) {
    answer = `Put together ${repairedOutfits.length} ${targetFormality.toLowerCase()} ${targetWeather.toLowerCase()}-weather ${
      repairedOutfits.length === 1 ? 'outfit' : 'outfits'
    } from ${payload.owner === 'briar' ? "Briar's" : 'your'} closet${
      scoredMatches.length > 0 ? ` plus ${scoredMatches.length} matching individual pieces below.` : '.'
    }`;
  } else if (scoredMatches.length > 0) {
    answer = `Found ${scoredMatches.length} matching pieces in ${payload.owner === 'briar' ? "Briar's" : 'your'} closet, including ${scoredMatches
      .slice(0, 3)
      .map((m) => `${m.item.name} (${m.item.color})`)
      .join(', ')}.`;
  } else {
    answer = `No exact single-item matches found for "${rawQ}" — try broadening a color or fabric filter, or ask me to build complete outfits for any weather or occasion.`;
  }

  const followUpSuggestions =
    anchorItems.length > 0
      ? [
          'Build 2 warmer layered versions keeping these selected items',
          'Swap into a dressier smart-casual dinner version',
          'Start fresh without pre-selected items for a weekend trip',
        ]
      : [
          'Give me 3 smart-casual outfits in my Best Colors without black',
          'Layer an open jacket over a patterned shirt with jeans and a belt',
          'Pack 4 outfits for a mild weekend reusing 2 pairs of pants',
        ];

  return {
    answer,
    mode: 'local',
    outfits: repairedOutfits,
    matchedItemIds,
    followUpSuggestions,
  };
}
