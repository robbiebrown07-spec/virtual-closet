import type { ClosetItem, OwnerId } from '../types';
import {
  classifyTryOnSlot,
  isDressOrOnePiece,
  matchItemToPalette,
  type OwnerColorPalette,
  type TryOnSlotKey,
} from './best-colors';
import type {
  PackingTrip,
  TripDailyForecast,
  TripFormalityVibe,
  TripOutfitCategory,
  TripOutfitCounts,
  TripPlannedOutfit,
} from './persistence';
import { detectGarmentColorBucket, inferItemStyles } from './style-taxonomy';
import { formatShortForecastDay } from './trip-weather';
import {
  inferItemColorShades,
  inferItemFormalities,
  inferItemPatterns,
  inferItemSeasons,
} from './unified-filters';

export type ResolvedClimate = 'Warm' | 'Mild' | 'Cold';

export interface TripOutfitCategoryDef {
  id: TripOutfitCategory;
  label: string;
  shortLabel: string;
  defaultSlotLabel: string;
  accentBg: string;
  accentBorder: string;
  accentText: string;
  vibeMap: TripFormalityVibe;
}

export const TRIP_OUTFIT_CATEGORY_DEFS: ReadonlyArray<TripOutfitCategoryDef> = [
  {
    id: 'casual',
    label: 'Casual',
    shortLabel: 'Casual',
    defaultSlotLabel: 'Casual Daytime',
    accentBg: '#e8f0fe',
    accentBorder: '#aecbfa',
    accentText: '#185abc',
    vibeMap: 'Relaxed',
  },
  {
    id: 'smart-casual',
    label: 'Smart Casual',
    shortLabel: 'Smart Casual',
    defaultSlotLabel: 'Smart Casual',
    accentBg: '#e6f4ea',
    accentBorder: '#a8dab5',
    accentText: '#137333',
    vibeMap: 'Smart Casual',
  },
  {
    id: 'formal',
    label: 'Formal / Dressy',
    shortLabel: 'Formal',
    defaultSlotLabel: 'Formal / Evening',
    accentBg: '#f3e8fd',
    accentBorder: '#d7aefb',
    accentText: '#7627bb',
    vibeMap: 'Business / Formal',
  },
  {
    id: 'swim',
    label: 'Bathing Suits',
    shortLabel: 'Swim',
    defaultSlotLabel: 'Pool / Beach',
    accentBg: '#e4f7fb',
    accentBorder: '#84d9ec',
    accentText: '#006d84',
    vibeMap: 'Relaxed',
  },
  {
    id: 'active',
    label: 'Active / Golf',
    shortLabel: 'Active',
    defaultSlotLabel: 'Active / Golf',
    accentBg: '#fef7e0',
    accentBorder: '#fdd663',
    accentText: '#b06000',
    vibeMap: 'Active / Golf',
  },
];

export function getTripOutfitCategoryDef(cat?: TripOutfitCategory): TripOutfitCategoryDef {
  return (
    TRIP_OUTFIT_CATEGORY_DEFS.find((d) => d.id === cat) ?? TRIP_OUTFIT_CATEGORY_DEFS[0]
  );
}

export function getTotalOutfitCounts(counts?: TripOutfitCounts): number {
  if (!counts) return 0;
  return TRIP_OUTFIT_CATEGORY_DEFS.reduce(
    (sum, def) => sum + Math.max(0, Math.floor(counts[def.id] ?? 0)),
    0,
  );
}

export function isSwimwearItem(item: ClosetItem): boolean {
  const txt = `${item.category} ${item.subcategory} ${item.name}`.toLowerCase();
  return /\b(swim|swimsuit|swimwear|bikini|trunks|board\s*short|bathing\s*suit)\b/.test(txt);
}

export function isBeachFootwearItem(item: ClosetItem): boolean {
  if (item.category !== 'Shoes') return false;
  const sub = item.subcategory.toLowerCase();
  if (/\b(sandal|slide|flip|espadrille)\b/.test(sub)) return true;
  if (/\bsneaker\b/.test(sub)) return false;
  const name = item.name.toLowerCase();
  if (/\bsneaker\b/.test(name)) return false;
  return /\b(sandal|slides|pool\s*slide|flip[\s-]?flop|espadrille|beach)\b/.test(name);
}

export interface PackerDirectives {
  rawPrompt: string;
  wantsRelaxed: boolean;
  wantsDressy: boolean;
  wantsActive: boolean;
  wantsPatternMix: boolean;
  wantsPackLight: boolean;
  wantsBestColors: boolean;
  wantsLayered: boolean;
  wantsDresses: boolean;
  preferredShades: string[];
  preferredColorWords: string[];
  excludedColorWords: string[];
  preferredStyles: string[];
  preferredMaterials: string[];
  noShorts: boolean;
  noJeans: boolean;
  noSneakers: boolean;
  noBlazer: boolean;
  noTie: boolean;
  noDresses: boolean;
  promptClimate: ResolvedClimate | null;
}

export interface OutfitPermutation {
  id: string;
  signature: string;
  itemIds: string[];
  slots: Partial<Record<TryOnSlotKey, string>>;
  score: number;
  title: string;
  rationale: string;
  tags: Array<'Layered' | 'Pattern Mix' | 'Relaxed' | 'Smart Casual' | 'Formal' | 'Active'>;
  weatherFit: ResolvedClimate;
}

export interface VersatilityBooster {
  item: ClosetItem;
  unlockedCount: number;
  reason: string;
}

export interface SmartPackResult {
  itemIds: string[];
  addedIds: string[];
  pinnedIds: string[];
  plannedOutfits: TripPlannedOutfit[];
  permutations: OutfitPermutation[];
  booster: VersatilityBooster | null;
  resolvedClimate: ResolvedClimate;
  summary: string;
}

const COLOR_MAP: Array<{ words: RegExp; shades: string[]; label: string }> = [
  { words: /\b(blue|sky blue|light blue|cobalt|chambray|indigo|slate)\b/, shades: ['navy', 'sky-blue', 'royal-blue'], label: 'blue' },
  { words: /\b(navy|midnight)\b/, shades: ['navy'], label: 'navy' },
  { words: /\b(green|olive|sage|forest|moss|emerald)\b/, shades: ['olive-sage', 'forest-green'], label: 'green' },
  { words: /\b(cream|oatmeal|ivory|ecru|off-white)\b/, shades: ['cream', 'white'], label: 'cream' },
  { words: /\b(white)\b/, shades: ['white'], label: 'white' },
  { words: /\b(tan|khaki|camel|sand|beige|stone)\b/, shades: ['tan-camel'], label: 'tan & camel' },
  { words: /\b(brown|cognac|espresso|walnut)\b/, shades: ['brown-cognac'], label: 'brown' },
  { words: /\b(grey|gray|charcoal|heather)\b/, shades: ['light-grey', 'charcoal'], label: 'grey' },
  { words: /\b(black)\b/, shades: ['black'], label: 'black' },
  { words: /\b(burgundy|wine|maroon|oxblood|plum)\b/, shades: ['burgundy'], label: 'burgundy' },
  { words: /\b(rust|terracotta|orange|gold|mustard)\b/, shades: ['rust-gold'], label: 'rust & earth' },
  { words: /\b(red|pink|coral|salmon|rose)\b/, shades: ['red-pink'], label: 'red/coral' },
  { words: /\b(purple|lavender|lilac|mauve)\b/, shades: ['purple-mauve'], label: 'lavender' },
  {
    words: /\b(earth\s*tones?|earthy)\b/,
    shades: ['olive-sage', 'forest-green', 'tan-camel', 'brown-cognac', 'rust-gold', 'cream'],
    label: 'earth tones',
  },
  {
    words: /\b(neutral|neutrals|tonal)\b/,
    shades: ['navy', 'white', 'cream', 'light-grey', 'charcoal', 'tan-camel', 'brown-cognac'],
    label: 'neutrals',
  },
];

const SIMPLE_COLOR_TOKENS = [
  'black',
  'white',
  'navy',
  'blue',
  'green',
  'olive',
  'tan',
  'khaki',
  'camel',
  'brown',
  'grey',
  'gray',
  'red',
  'pink',
  'burgundy',
  'rust',
  'yellow',
];

export function parsePackerDirectives(rawPrompt: string, owner: OwnerId = 'robbie'): PackerDirectives {
  const q = rawPrompt.trim().toLowerCase();

  const excludedColorWords: string[] = [];
  for (const tok of SIMPLE_COLOR_TOKENS) {
    const rx = new RegExp(`\\b(?:no|not|without|avoid|skip)\\s+(?:any\\s+)?${tok}\\b`);
    if (rx.test(q)) excludedColorWords.push(tok);
  }

  const preferredShades = new Set<string>();
  const preferredColorWords: string[] = [];
  for (const cm of COLOR_MAP) {
    if (cm.words.test(q)) {
      const isExcluded = excludedColorWords.some((ex) => cm.label.includes(ex));
      if (!isExcluded) {
        for (const s of cm.shades) preferredShades.add(s);
        preferredColorWords.push(cm.label);
      }
    }
  }

  const wantsRelaxed =
    /\b(relax|relaxing|relaxed|comfy|comfortable|cozy|casual|easy|laid[-\s]?back|weekend|lounge|chill|soft)\b/.test(
      q,
    );
  const wantsDressy =
    /\b(dressy|dressier|sharp|elevated|dinner|date\s*night|tailored|formal|suit|business|smart|polished|blazer|cocktail)\b/.test(
      q,
    );
  const wantsActive = /\b(golf|sport|sporty|active|athletic|tennis|hike|outdoor|course)\b/.test(q);
  const wantsPatternMix =
    /\b(mix\s*patterns?|pattern\s*mix|pattern\s*play|patterns|patterned|eclectic|stripes?\s+and\s+checks?|plaid|tartan|gingham|floral|bold)\b/.test(
      q,
    );
  const wantsPackLight =
    /\b(pack\s*light|light\s*suitcase|minimal|minimalist|carry[-\s]?on|capsule|fewer\s*items|reuse)\b/.test(
      q,
    );
  const wantsBestColors = /\b(best\s*colors?|flattering|my\s*palette|compliment)\b/.test(q);
  const wantsLayered = /\b(layer|layers|layered|layering|jacket|sweater|cardigan|coat)\b/.test(q);
  const noDresses = /\b(no|without|avoid|skip)\s+(dresses|dress|jumpsuits?|rompers?)\b/.test(q);
  const wantsDresses =
    !noDresses && /\b(dress|dresses|gown|jumpsuit|jumpsuits|romper|one[-\s]?piece)\b/.test(q);

  let promptClimate: ResolvedClimate | null = null;
  const expC = q.match(/(-?\d{1,2})\s*°?\s*c\b/);
  const expF = q.match(/(\d{2,3})\s*°?\s*f\b/);
  const bareDeg = q.match(/(-?\d{1,3})\s*(?:°|degrees?\b)/);
  if (expC) {
    const tc = parseInt(expC[1], 10);
    promptClimate = tc >= 23 ? 'Warm' : tc <= 12 ? 'Cold' : 'Mild';
  } else if (expF) {
    const tf = parseInt(expF[1], 10);
    promptClimate = tf >= 73 ? 'Warm' : tf <= 54 ? 'Cold' : 'Mild';
  } else if (bareDeg) {
    const tv = parseInt(bareDeg[1], 10);
    if (owner === 'briar') {
      promptClimate = tv >= 23 ? 'Warm' : tv <= 12 ? 'Cold' : 'Mild';
    } else {
      promptClimate = tv >= 73 ? 'Warm' : tv <= 54 ? 'Cold' : 'Mild';
    }
  } else if (/\b(hot|warm|summer|humid|beach|tropical|pool|sunny|80s|75)\b/.test(q)) {
    promptClimate = 'Warm';
  } else if (/\b(cold|winter|chilly|freezing|snow|ski|brisk|40s|30s)\b/.test(q)) {
    promptClimate = 'Cold';
  } else if (/\b(mild|spring|fall|autumn|breezy|transitional|60s)\b/.test(q)) {
    promptClimate = 'Mild';
  }

  const preferredStyles: string[] = [];
  if (/\b(preppy|ivy)\b/.test(q)) preferredStyles.push('preppy');
  if (/\b(quiet\s*luxury|old\s*money)\b/.test(q)) preferredStyles.push('quiet-luxury');
  if (/\b(coastal|beach|bellport|hamptons|nautical|resort)\b/.test(q)) {
    preferredStyles.push('coastal', 'resort');
  }
  if (/\b(golf|country\s*club)\b/.test(q)) preferredStyles.push('country-club');
  if (/\b(workwear|rugged|heritage)\b/.test(q)) preferredStyles.push('workwear');
  if (/\b(academic|professor)\b/.test(q)) preferredStyles.push('academic');

  const preferredMaterials: string[] = [];
  if (/\blinen\b/.test(q)) preferredMaterials.push('linen');
  if (/\bcashmere\b/.test(q)) preferredMaterials.push('cashmere');
  if (/\b(wool|merino|donegal|tweed)\b/.test(q)) preferredMaterials.push('wool');
  if (/\bcorduroy\b/.test(q)) preferredMaterials.push('corduroy');
  if (/\b(flannel)\b/.test(q)) preferredMaterials.push('flannel');
  if (/\b(oxford)\b/.test(q)) preferredMaterials.push('oxford');
  if (/\b(silk|satin)\b/.test(q)) preferredMaterials.push('silk');

  return {
    rawPrompt: rawPrompt.trim(),
    wantsRelaxed,
    wantsDressy,
    wantsActive,
    wantsPatternMix,
    wantsPackLight,
    wantsBestColors,
    wantsLayered,
    wantsDresses,
    preferredShades: Array.from(preferredShades),
    preferredColorWords,
    excludedColorWords,
    preferredStyles,
    preferredMaterials,
    noShorts: /\b(no|without|avoid|skip)\s+shorts\b/.test(q),
    noJeans: /\b(no|without|avoid|skip)\s+(jeans|denim)\b/.test(q),
    noSneakers: /\b(no|without|avoid|skip)\s+sneakers\b/.test(q),
    noBlazer: /\b(no|without|avoid|skip)\s+(blazer|suit|jacket)s?\b/.test(q),
    noTie: /\b(no|without|avoid|skip)\s+(a\s+)?ties?\b/.test(q),
    noDresses,
    promptClimate,
  };
}

export function resolveTripClimate(
  trip: Pick<PackingTrip, 'climateOverride' | 'forecast' | 'location'>,
  directives?: PackerDirectives,
): { climate: ResolvedClimate; hasPrecip: boolean } {
  const forecast = trip.forecast ?? [];
  const hasPrecip = forecast.some((d) => d.condition === 'rain' || d.condition === 'snow');

  if (directives?.promptClimate) {
    return { climate: directives.promptClimate, hasPrecip };
  }
  if (trip.climateOverride && trip.climateOverride !== 'Auto') {
    return { climate: trip.climateOverride, hasPrecip };
  }
  if (forecast.length > 0) {
    const avgHighC = forecast.reduce((s, d) => s + d.highC, 0) / forecast.length;
    if (avgHighC >= 23) return { climate: 'Warm', hasPrecip };
    if (avgHighC <= 12.5) return { climate: 'Cold', hasPrecip };
    return { climate: 'Mild', hasPrecip };
  }
  const loc = (trip.location ?? '').toLowerCase();
  if (/miami|cancun|tulum|hawaii|palm beach|caribbean|scottsdale|austin|san diego|rome|athens/.test(loc)) {
    return { climate: 'Warm', hasPrecip: false };
  }
  if (/aspen|zurich|montreal|reykjavik|chicago|boston|alps|vail/.test(loc)) {
    return { climate: 'Cold', hasPrecip: false };
  }
  return { climate: 'Mild', hasPrecip: false };
}

function isPatternedItem(item: ClosetItem): boolean {
  const pats = inferItemPatterns(item);
  return pats.some((p) => p !== 'solid' && p !== 'heathered' && p !== 'textured');
}

function getPatternScaleKind(item: ClosetItem): 'solid' | 'texture' | 'stripe' | 'check' | 'motif' {
  const pats = inferItemPatterns(item);
  if (pats.includes('stripe')) return 'stripe';
  if (pats.includes('gingham') || pats.includes('tartan-plaid') || pats.includes('windowpane') || pats.includes('herringbone')) {
    return 'check';
  }
  if (pats.includes('fair-isle') || pats.includes('critter-club') || pats.includes('botanical-micro') || pats.includes('graphic')) {
    return 'motif';
  }
  if (pats.includes('heathered') || pats.includes('textured')) return 'texture';
  return 'solid';
}

function isPulloverKnit(item: ClosetItem): boolean {
  const txt = `${item.subcategory} ${item.name}`.toLowerCase();
  return (
    (item.category === 'Sweaters & Knits' ||
      /sweater|crewneck|quarter-zip|half-zip|hoodie/.test(txt)) &&
    !/blazer|suit|coat|jacket|vest|cardigan/.test(txt)
  );
}

function canLayerOverTop(top: ClosetItem, outer: ClosetItem): boolean {
  const tTxt = `${top.subcategory} ${top.name}`.toLowerCase();
  const oTxt = `${outer.subcategory} ${outer.name}`.toLowerCase();
  // Don't layer a hoodie under another sweater/blazer
  if (tTxt.includes('hoodie')) return false;
  // Hoodie as outer only works over a tee
  if (oTxt.includes('hoodie') && !/t-shirt|tee/.test(tTxt)) return false;
  // Quarter-zip or crewneck sweater works cleanly over tee, polo, oxford, or dress shirt
  // Suit / blazer works over tee, polo, oxford, dress shirt (skip loud graphic athletic tee under formal suit)
  if (/suit/.test(oTxt) && /athletic|running|dri-fit|swim/.test(tTxt)) return false;
  return true;
}

function canLayerOverDress(dress: ClosetItem, outer: ClosetItem): boolean {
  const dTxt = `${dress.subcategory} ${dress.name} ${dress.material}`.toLowerCase();
  const oTxt = `${outer.subcategory} ${outer.name}`.toLowerCase();
  // Skip hoodies, sweatshirts, and athletic layers over dresses/jumpsuits
  if (/hoodie|sweatshirt|athletic|running|fleece/.test(oTxt)) return false;
  // Skip pullover crewnecks/quarter-zips over formal evening gowns
  if (isPulloverKnit(outer) && /gown|cocktail|formal|evening|halter/.test(dTxt)) return false;
  return true;
}

function isBottomWarmOnly(bottom: ClosetItem): boolean {
  const txt = `${bottom.subcategory} ${bottom.name}`.toLowerCase();
  return /\bshorts\b|swim|trunk/.test(txt);
}

function itemPassesHardExclusions(item: ClosetItem, dir: PackerDirectives): boolean {
  const txt = `${item.name} ${item.color} ${item.colorFamily} ${item.subcategory} ${item.category}`.toLowerCase();
  for (const ex of dir.excludedColorWords) {
    if (txt.includes(ex)) return false;
  }
  if (dir.noShorts && /\bshorts\b|swim|trunk/.test(txt)) return false;
  if (dir.noJeans && /jean|denim/.test(txt)) return false;
  if (dir.noSneakers && /sneaker|running/.test(txt)) return false;
  if (dir.noBlazer && /blazer|suit|sport coat/.test(txt)) return false;
  if (dir.noTie && classifyTryOnSlot(item) === 'neckwear' && /tie/.test(txt)) return false;
  if (dir.noDresses && isDressOrOnePiece(item)) return false;
  return true;
}

function scoreItemForTrip(
  item: ClosetItem,
  slot: TryOnSlotKey,
  climate: ResolvedClimate,
  hasPrecip: boolean,
  vibe: TripFormalityVibe,
  dir: PackerDirectives,
  palette: OwnerColorPalette,
  anchorColors: string[],
): number {
  let score = 40;
  const txt = `${item.name} ${item.subcategory} ${item.category} ${item.material} ${item.color} ${item.notes ?? ''}`.toLowerCase();
  const itemSeasons = inferItemSeasons(item);
  const itemForms = inferItemFormalities(item);
  const itemShades = inferItemColorShades(item);
  const itemStyles = inferItemStyles(item);
  const isDress = isDressOrOnePiece(item);

  // 1. Climate scoring
  if (climate === 'Warm') {
    if (itemSeasons.includes('warm')) score += 24;
    if (/linen|polo|short-sleeve|sleeveless|tank|cami|sundress|romper|mini dress|midi dress|skirt|shorts|t-shirt|tee|sandal|flat|breathable|mesh/.test(txt)) {
      score += 16;
    }
    if (/heavy|parka|topcoat|flannel|corduroy|fair isle|tweed|glove|beanie|wool scarf|cashmere scarf/.test(txt)) {
      score -= 48;
    }
    if (slot === 'outer' && /sweater|cashmere|wool/.test(txt) && !dir.wantsLayered) {
      score -= 18;
    }
  } else if (climate === 'Cold') {
    if (itemSeasons.includes('cold')) score += 24;
    if (/cashmere|wool|merino|donegal|flannel|corduroy|sweater|cardigan|turtleneck|quarter-zip|coat|jacket|blazer|chino|jean|trouser|boot/.test(txt)) {
      score += 16;
    }
    if (/\bshorts\b|romper|swim|trunk|bikini|sandal|slide/.test(txt)) score -= 65;
    if (/linen|short-sleeve|sleeveless|strapless|halter/.test(txt)) score -= 22;
  } else {
    // Mild
    if (itemSeasons.includes('mild') || itemSeasons.includes('year-round')) score += 18;
    if (/oxford|polo|blouse|t-shirt|quarter-zip|sweater|cardigan|blazer|jacket|dress|jumpsuit|skirt|chino|jean|trouser|sneaker|loafer|flat|ankle boot/.test(txt)) {
      score += 14;
    }
    if (/swim|trunk|bikini|slide|heavy parka|glove|beanie/.test(txt)) score -= 45;
  }

  if (hasPrecip && /rain|water|shell|nylon|trench|jacket|coat|boot|leather sneaker/.test(txt)) {
    score += 12;
  }

  // 2. Vibe & Formality scoring
  const effVibe: TripFormalityVibe = dir.wantsRelaxed
    ? 'Relaxed'
    : dir.wantsDressy
      ? 'Smart Casual'
      : dir.wantsActive
        ? 'Active / Golf'
        : vibe;

  if (effVibe === 'Relaxed') {
    if (itemForms.includes('Casual')) score += 20;
    if (/t-shirt|tee|polo|hoodie|cardigan|quarter-zip|sweater|sundress|romper|chino|jean|shorts|skirt|sneaker|flat|sandal|stretch|soft|knit/.test(txt)) {
      score += 18;
    }
    if (/suit|necktie|bow tie|gown|cocktail|formal|dress shoe|stiletto/.test(txt)) score -= 42;
    if (/dress shirt|blazer/.test(txt) && !dir.wantsDressy) score -= 18;
  } else if (effVibe === 'Smart Casual') {
    if (itemForms.includes('Smart Casual')) score += 24;
    if (/oxford|polo|blouse|dress shirt|midi dress|maxi dress|wrap dress|jumpsuit|skirt|cashmere|merino|donegal|cardigan|quarter-zip|blazer|chino|trouser|dark.*jean|loafer|flat|heel|ankle boot|leather sneaker/.test(txt)) {
      score += 18;
    }
    if (/hoodie|graphic|running|swim|bikini|pajama|athletic|nyrr|marathon/.test(txt)) score -= 35;
  } else if (effVibe === 'Business / Formal') {
    if (itemForms.includes('Business / Formal') || itemForms.includes('Smart Casual')) score += 26;
    if (/suit|blazer|blouse|dress shirt|oxford|sheath|midi dress|maxi dress|gown|jumpsuit|trouser|chino|pencil skirt|dress shoe|heel|pointed|loafer|necktie|scarf|belt/.test(txt)) {
      score += 22;
    }
    if (/\bshorts\b|romper|pajama|hoodie|t-shirt|tee|swim|bikini|sandal|slide|graphic/.test(txt)) score -= 50;
  } else if (effVibe === 'Active / Golf') {
    if (itemForms.includes('Active') || itemStyles.includes('country-club')) score += 26;
    if (/polo|performance|quarter-zip|stretch|chino|shorts|skort|legging|sneaker|cap|golf|peter millar|holderness|macade/.test(txt)) {
      score += 24;
    }
    if (/suit|blazer|dress shirt|gown|maxi dress|necktie|loafer|heel|dress shoe/.test(txt)) score -= 42;
  } else {
    // Mixed (versatile smart-casual + casual pieces that dress up or down!)
    if (itemForms.includes('Smart Casual')) score += 18;
    if (itemForms.includes('Casual')) score += 14;
    if (/swim|bikini|pajama|marathon|nyrr|bow tie/.test(txt)) score -= 28;
  }

  // 3. User Natural-Language Directives
  if (dir.wantsDresses && isDress) {
    score += 32;
  }
  if (dir.preferredShades.length > 0) {
    if (dir.preferredShades.some((s) => itemShades.includes(s))) {
      score += 34;
    }
  }
  if (dir.wantsPatternMix) {
    if (isPatternedItem(item)) score += 28;
    else if (getPatternScaleKind(item) === 'texture') score += 10;
  }
  for (const st of dir.preferredStyles) {
    if (itemStyles.includes(st)) score += 24;
  }
  for (const mat of dir.preferredMaterials) {
    if (txt.includes(mat)) score += 26;
  }

  // 4. Personal Best Colors Palette Bonus
  const pm = matchItemToPalette(item, palette);
  if (pm?.isStrongMatch) {
    score += dir.wantsBestColors ? 30 : 12;
  }

  // 5. Capsule Mix-and-Match Versatility Bonus (neutrals on bottoms/shoes pair with everything!)
  const bucket = detectGarmentColorBucket(item);
  const isNeutralAnchor = ['navy', 'white', 'grey', 'camel', 'sand', 'brown', 'black'].includes(bucket);
  if ((slot === 'bottom' || slot === 'shoes' || slot === 'outer') && isNeutralAnchor && dir.preferredShades.length === 0) {
    score += 12;
  }
  if (anchorColors.length > 0) {
    // Reward pieces that harmonize with already-packed items without duplicating exact shade excessively
    if (isNeutralAnchor) score += 8;
    if (anchorColors.includes('navy') && ['camel', 'sand', 'white', 'grey', 'olive', 'burgundy'].includes(bucket)) {
      score += 10;
    }
    if ((anchorColors.includes('camel') || anchorColors.includes('sand')) && ['navy', 'blue', 'white', 'green', 'olive', 'burgundy'].includes(bucket)) {
      score += 10;
    }
  }

  if (item.favorite) score += 6;

  return score;
}

function areColorsHarmonious(a: ClosetItem, b: ClosetItem): number {
  const ba = detectGarmentColorBucket(a);
  const bb = detectGarmentColorBucket(b);
  const neutrals = new Set(['white', 'cream', 'grey', 'camel', 'sand', 'navy', 'black', 'brown']);
  if (ba === bb) {
    // Tonal / monochromatic works nicely if shades differ slightly (e.g. sky blue shirt + navy jeans/blazer)
    return a.color.toLowerCase() !== b.color.toLowerCase() ? 10 : -6;
  }
  if (neutrals.has(ba) || neutrals.has(bb)) return 14;
  // Classic non-neutral pairings (e.g. olive + burgundy/rust, blue + green/tan)
  if (
    (ba === 'blue' && (bb === 'green' || bb === 'burgundy' || bb === 'rust')) ||
    (bb === 'blue' && (ba === 'green' || ba === 'burgundy' || ba === 'rust'))
  ) {
    return 10;
  }
  return 2;
}

/**
 * Generates all valid, stylish Mix & Match outfit permutations from the items currently in a suitcase!
 * Supports BOTH separates (top + bottom + optional layer + shoes) AND standalone/layered Dresses & Jumpsuits
 * (NEVER pairing a dress/jumpsuit/romper with pants/shorts/skirts!).
 */
export function generateSuitcasePermutations(params: {
  suitcaseItems: ClosetItem[];
  climate: ResolvedClimate;
  vibe: TripFormalityVibe;
  directives: PackerDirectives;
  palette: OwnerColorPalette;
  maxPermutations?: number;
}): OutfitPermutation[] {
  const {
    suitcaseItems,
    climate,
    vibe,
    directives: dir,
    palette,
    maxPermutations = 28,
  } = params;

  const bySlot: Record<TryOnSlotKey, ClosetItem[]> = {
    top: [],
    outer: [],
    bottom: [],
    shoes: [],
    eyewear: [],
    belt: [],
    watch: [],
    neckwear: [],
    hat: [],
    gloves: [],
  };

  for (const it of suitcaseItems) {
    const sl = classifyTryOnSlot(it);
    if (sl) bySlot[sl].push(it);
  }

  const dresses = bySlot.top.filter((t) => isDressOrOnePiece(t));
  const separatesTops = bySlot.top.filter((t) => !isDressOrOnePiece(t));

  // Build valid upper-body combos for SEPARATES ONLY: (top only), (pullover knit only), or (top + outer layered)
  const uppers: Array<{ top: ClosetItem | null; outer: ClosetItem | null; layered: boolean }> = [];

  for (const t of separatesTops) {
    if (climate !== 'Cold' || bySlot.outer.length === 0) {
      uppers.push({ top: t, outer: null, layered: false });
    }
    for (const o of bySlot.outer) {
      if (canLayerOverTop(t, o)) {
        uppers.push({ top: t, outer: o, layered: true });
      }
    }
  }
  for (const o of bySlot.outer) {
    if (isPulloverKnit(o) || separatesTops.length === 0) {
      uppers.push({ top: null, outer: o, layered: false });
    }
  }

  const canBuildSeparates = uppers.length > 0 && bySlot.bottom.length > 0;
  const canBuildDresses = dresses.length > 0;

  if (!canBuildSeparates && !canBuildDresses) {
    return [];
  }

  const shoeOptions: Array<ClosetItem | null> =
    bySlot.shoes.length > 0 ? bySlot.shoes : [null];

  const rawPerms: OutfitPermutation[] = [];
  const seenSigs = new Set<string>();

  if (canBuildSeparates) {
    for (const up of uppers) {
      for (const bot of bySlot.bottom) {
        // Skip winter wool coats/heavy sweaters with shorts unless explicitly layered coastal crewneck
        const botIsShorts = isBottomWarmOnly(bot);
        if (botIsShorts && up.outer) {
          const oTxt = `${up.outer.subcategory} ${up.outer.name}`.toLowerCase();
          if (/blazer|suit|coat|parka|tweed|flannel/.test(oTxt)) continue;
        }
        // Skip formal suit jacket with athletic shorts or ripped casual shorts
        if (up.outer && /suit/.test(`${up.outer.subcategory} ${up.outer.name}`.toLowerCase())) {
          const bTxt = `${bot.subcategory} ${bot.name}`.toLowerCase();
          if (/jean|short|swim/.test(bTxt)) continue;
        }

        for (const sh of shoeOptions) {
          if (sh) {
            const shTxt = `${sh.subcategory} ${sh.name}`.toLowerCase();
            if (botIsShorts && /dress|oxford|derby|boot/.test(shTxt)) continue;
            if (
              up.outer &&
              /suit|blazer/.test(`${up.outer.subcategory} ${up.outer.name}`.toLowerCase()) &&
              /slide|sandal|flip|running/.test(shTxt)
            ) {
              continue;
            }
          }

          const corePieces = [up.top, up.outer, bot, sh].filter((x): x is ClosetItem => Boolean(x));

          // Attach best matching accessories from suitcase
          const slots: Partial<Record<TryOnSlotKey, string>> = {};
          if (up.top) slots.top = up.top.id;
          if (up.outer) slots.outer = up.outer.id;
          slots.bottom = bot.id;
          if (sh) slots.shoes = sh.id;

          if (bySlot.belt.length > 0 && !botIsShorts) {
            const shColor = (sh?.color ?? '').toLowerCase();
            const matchedBelt =
              bySlot.belt.find((bl) =>
                shColor.includes('black')
                  ? bl.color.toLowerCase().includes('black')
                  : !bl.color.toLowerCase().includes('black'),
              ) ?? bySlot.belt[0];
            slots.belt = matchedBelt.id;
          }
          if (bySlot.watch.length > 0) {
            slots.watch = bySlot.watch[0].id;
          }
          if (bySlot.eyewear.length > 0 && climate === 'Warm') {
            slots.eyewear = bySlot.eyewear[0].id;
          }
          if (bySlot.neckwear.length > 0 && !dir.noTie) {
            const scarf = bySlot.neckwear.find((n) => /scarf/i.test(`${n.subcategory} ${n.name}`));
            const tie = bySlot.neckwear.find((n) => !/scarf/i.test(`${n.subcategory} ${n.name}`));
            if (
              tie &&
              up.outer &&
              /suit|blazer/.test(`${up.outer.subcategory} ${up.outer.name}`.toLowerCase()) &&
              (vibe === 'Business / Formal' || dir.wantsDressy)
            ) {
              slots.neckwear = tie.id;
            } else if (scarf && climate !== 'Warm' && up.layered) {
              slots.neckwear = scarf.id;
            }
          }
          if (bySlot.hat.length > 0 && climate === 'Cold') {
            const beanie = bySlot.hat.find((h) => h.subcategory.toLowerCase().includes('beanie'));
            if (beanie) slots.hat = beanie.id;
          }

          const coreSig = `${up.top?.id ?? '-'}+${up.outer?.id ?? '-'}+${bot.id}+${sh?.id ?? '-'}`;
          if (seenSigs.has(coreSig)) continue;
          seenSigs.add(coreSig);

          // Score the permutation!
          let sc = 55;
          const primaryUpper = up.outer ?? up.top!;
          sc += areColorsHarmonious(primaryUpper, bot);
          if (up.top && up.outer) {
            sc += areColorsHarmonious(up.top, up.outer);
          }
          if (sh) {
            sc += Math.round(areColorsHarmonious(bot, sh) * 0.5);
          }

          // Pattern scoring (supports both classic balance AND "mix patterns"!)
          const patPieces = corePieces.filter(isPatternedItem);
          const patKinds = new Set(patPieces.map(getPatternScaleKind));
          let isPatternMix = false;
          if (patPieces.length === 2 && patKinds.size === 2) {
            isPatternMix = true;
            sc += dir.wantsPatternMix ? 28 : 6;
          } else if (patPieces.length === 1) {
            sc += dir.wantsPatternMix ? 10 : 12;
          } else if (patPieces.length >= 3) {
            sc -= 22;
          }

          // Preferred color boost across outfit
          if (dir.preferredShades.length > 0) {
            const hasPrefColor = corePieces.some((p) =>
              inferItemColorShades(p).some((s) => dir.preferredShades.includes(s)),
            );
            if (hasPrefColor) sc += 22;
          }

          // Best colors bonus
          const bestCount = corePieces.filter(
            (p) => matchItemToPalette(p, palette)?.isStrongMatch,
          ).length;
          sc += bestCount * (dir.wantsBestColors ? 8 : 4);

          // Climate alignment
          let weatherFit: ResolvedClimate = 'Mild';
          if (botIsShorts || (!up.layered && up.top && /linen|short-sleeve|sleeveless|tank|polo|tee|t-shirt/.test(`${up.top.subcategory} ${up.top.name}`.toLowerCase()))) {
            weatherFit = up.layered ? 'Mild' : 'Warm';
          }
          if (up.layered && up.outer && /coat|cashmere|wool|flannel|tweed|fair isle/.test(`${up.outer.subcategory} ${up.outer.name} ${up.outer.material}`.toLowerCase())) {
            weatherFit = 'Cold';
          }
          if (weatherFit === climate) sc += 14;
          if (climate === 'Cold' && up.layered) sc += 12;
          if (climate === 'Warm' && !up.layered) sc += 12;
          if (dir.wantsLayered && up.layered) sc += 16;

          // Classify tags
          const tags: OutfitPermutation['tags'] = [];
          if (up.layered) tags.push('Layered');
          if (isPatternMix) tags.push('Pattern Mix');

          const allForms = new Set(corePieces.flatMap(inferItemFormalities));
          const hasBlazerOrSuit = Boolean(
            up.outer && /blazer|suit|sport coat/.test(`${up.outer.subcategory} ${up.outer.name}`.toLowerCase()),
          );
          if (hasBlazerOrSuit && slots.neckwear) {
            tags.push('Formal');
          } else if (hasBlazerOrSuit || allForms.has('Smart Casual')) {
            tags.push('Smart Casual');
          }
          if (!hasBlazerOrSuit && (allForms.has('Casual') || botIsShorts)) {
            tags.push('Relaxed');
          }
          if (allForms.has('Active')) {
            tags.push('Active');
          }

          if (dir.wantsRelaxed && tags.includes('Relaxed')) sc += 16;
          if (dir.wantsDressy && (tags.includes('Smart Casual') || tags.includes('Formal'))) sc += 16;

          // Human-readable title & rationale
          const upLabel =
            up.top && up.outer
              ? `${shortGarmentName(up.outer)} over ${shortGarmentName(up.top)}`
              : shortGarmentName(primaryUpper);
          const title = `${upLabel} + ${shortGarmentName(bot)}`;

          const whyBits: string[] = [];
          if (isPatternMix) whyBits.push('Pattern mix');
          else if (up.layered) whyBits.push('Layered');
          if (tags.includes('Formal')) whyBits.push('Tailored');
          else if (tags.includes('Smart Casual')) whyBits.push('Smart casual');
          else whyBits.push('Relaxed');
          if (sh) whyBits.push(`with ${shortGarmentName(sh)}`);

          const itemIds = [
            slots.top,
            slots.outer,
            slots.bottom,
            slots.shoes,
            slots.belt,
            slots.watch,
            slots.eyewear,
            slots.neckwear,
            slots.hat,
          ].filter((x): x is string => Boolean(x));

          rawPerms.push({
            id: `perm-${rawPerms.length + 1}`,
            signature: coreSig,
            itemIds,
            slots,
            score: sc,
            title,
            rationale: whyBits.join(' · '),
            tags,
            weatherFit,
          });
        }
      }
    }
  }

  // Standalone & Layered Dress / Jumpsuit / Romper Permutations (NO bottom slot!)
  if (canBuildDresses) {
    for (const dress of dresses) {
      const dTxt = `${dress.subcategory} ${dress.name} ${dress.material}`.toLowerCase();
      const dressLayers: Array<{ outer: ClosetItem | null; layered: boolean }> = [];
      if (climate !== 'Cold' || bySlot.outer.length === 0) {
        dressLayers.push({ outer: null, layered: false });
      }
      for (const o of bySlot.outer) {
        if (canLayerOverDress(dress, o)) {
          dressLayers.push({ outer: o, layered: true });
        }
      }

      for (const dl of dressLayers) {
        for (const sh of shoeOptions) {
          if (sh) {
            const shTxt = `${sh.subcategory} ${sh.name}`.toLowerCase();
            if (/gown|cocktail|formal|evening/.test(dTxt) && /running|athletic|slide|flip/.test(shTxt)) {
              continue;
            }
            if (/romper|pajama/.test(dTxt) && /stiletto|pump|tall boot/.test(shTxt)) {
              continue;
            }
            if (climate === 'Cold' && /sandal|slide|flip/.test(shTxt)) {
              continue;
            }
          }

          const corePieces = [dress, dl.outer, sh].filter((x): x is ClosetItem => Boolean(x));
          const slots: Partial<Record<TryOnSlotKey, string>> = {
            top: dress.id,
          };
          if (dl.outer) slots.outer = dl.outer.id;
          if (sh) slots.shoes = sh.id;
          if (bySlot.watch.length > 0) slots.watch = bySlot.watch[0].id;
          if (bySlot.eyewear.length > 0 && climate === 'Warm') slots.eyewear = bySlot.eyewear[0].id;
          if (bySlot.neckwear.length > 0 && climate !== 'Warm' && dl.layered) {
            const scarf = bySlot.neckwear.find((n) => /scarf/i.test(`${n.subcategory} ${n.name}`));
            if (scarf) slots.neckwear = scarf.id;
          }
          if (bySlot.hat.length > 0 && climate === 'Cold') {
            const beanie = bySlot.hat.find((h) => h.subcategory.toLowerCase().includes('beanie'));
            if (beanie) slots.hat = beanie.id;
          }

          const coreSig = `dress:${dress.id}+${dl.outer?.id ?? '-'}+${sh?.id ?? '-'}`;
          if (seenSigs.has(coreSig)) continue;
          seenSigs.add(coreSig);

          let sc = 62;
          if (dir.wantsDresses) sc += 20;
          if (dl.outer) sc += areColorsHarmonious(dress, dl.outer);
          if (sh) sc += Math.round(areColorsHarmonious(dress, sh) * 0.7);

          const patPieces = corePieces.filter(isPatternedItem);
          const patKinds = new Set(patPieces.map(getPatternScaleKind));
          let isPatternMix = false;
          if (patPieces.length === 2 && patKinds.size === 2) {
            isPatternMix = true;
            sc += dir.wantsPatternMix ? 26 : 4;
          } else if (patPieces.length === 1) {
            sc += 12;
          }

          if (dir.preferredShades.length > 0) {
            const hasPrefColor = corePieces.some((p) =>
              inferItemColorShades(p).some((s) => dir.preferredShades.includes(s)),
            );
            if (hasPrefColor) sc += 22;
          }

          const bestCount = corePieces.filter(
            (p) => matchItemToPalette(p, palette)?.isStrongMatch,
          ).length;
          sc += bestCount * (dir.wantsBestColors ? 9 : 5);

          let weatherFit: ResolvedClimate = 'Mild';
          if (!dl.layered && /sleeveless|short-sleeve|strapless|halter|mini|romper|linen|sundress/.test(dTxt)) {
            weatherFit = 'Warm';
          } else if (dl.layered && dl.outer && /coat|cashmere|wool|cardigan|tweed/.test(`${dl.outer.subcategory} ${dl.outer.name} ${dl.outer.material}`.toLowerCase())) {
            weatherFit = 'Cold';
          }
          if (weatherFit === climate) sc += 14;
          if (climate === 'Cold' && dl.layered) sc += 12;
          if (climate === 'Warm' && !dl.layered) sc += 12;
          if (dir.wantsLayered && dl.layered) sc += 16;

          const tags: OutfitPermutation['tags'] = [];
          if (dl.layered) tags.push('Layered');
          if (isPatternMix) tags.push('Pattern Mix');

          const allForms = new Set(corePieces.flatMap(inferItemFormalities));
          const hasBlazerOrCoat = Boolean(
            dl.outer && /blazer|coat|tweed/.test(`${dl.outer.subcategory} ${dl.outer.name}`.toLowerCase()),
          );
          if (/gown|cocktail|formal|evening/.test(dTxt)) {
            tags.push('Formal');
          } else if (hasBlazerOrCoat || allForms.has('Smart Casual') || /midi|maxi|jumpsuit|wrap|shirt dress/.test(dTxt)) {
            tags.push('Smart Casual');
          } else {
            tags.push('Relaxed');
          }

          if (dir.wantsRelaxed && tags.includes('Relaxed')) sc += 14;
          if (dir.wantsDressy && (tags.includes('Smart Casual') || tags.includes('Formal'))) sc += 18;

          const title = dl.outer
            ? `${shortGarmentName(dl.outer)} over ${shortGarmentName(dress)}`
            : shortGarmentName(dress);

          const whyBits: string[] = [dl.layered ? 'Layered one-piece' : 'One-piece'];
          if (tags.includes('Formal')) whyBits.push('Evening / formal');
          else if (tags.includes('Smart Casual')) whyBits.push('Smart casual');
          else whyBits.push('Easy resort / casual');
          if (sh) whyBits.push(`with ${shortGarmentName(sh)}`);

          const itemIds = [
            slots.top,
            slots.outer,
            slots.shoes,
            slots.watch,
            slots.eyewear,
            slots.neckwear,
            slots.hat,
          ].filter((x): x is string => Boolean(x));

          rawPerms.push({
            id: `perm-${rawPerms.length + 1}`,
            signature: coreSig,
            itemIds,
            slots,
            score: sc,
            title,
            rationale: whyBits.join(' · '),
            tags,
            weatherFit,
          });
        }
      }
    }
  }

  rawPerms.sort((a, b) => b.score - a.score);
  return rawPerms.slice(0, maxPermutations);
}

function shortGarmentName(it: ClosetItem): string {
  const clean = it.name
    .replace(/\b(Men's|Mens|Women's|Womens|Unisex|Classic|Fit|Slim|Tailored|Stretch)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= 26) return clean;
  return `${it.color.split('/')[0].trim()} ${it.subcategory || it.category}`.trim();
}

/**
 * Picks `outfitsNeeded` diverse daily outfits from `permutations`, matching each day's forecast if available!
 */
export function selectDailyOutfitsFromPermutations(params: {
  permutations: OutfitPermutation[];
  outfitsNeeded: number;
  forecast?: TripDailyForecast[];
  existingLabels?: string[];
  shuffleSeed?: number;
}): TripPlannedOutfit[] {
  const {
    permutations,
    outfitsNeeded,
    forecast = [],
    existingLabels = [],
    shuffleSeed = 0,
  } = params;

  if (permutations.length === 0) return [];

  const chosen: OutfitPermutation[] = [];
  const usedSigs = new Set<string>();
  const usedPrimaryTopCount = new Map<string, number>();

  for (let d = 0; d < outfitsNeeded; d++) {
    const dayFx = forecast[d];
    const dayClimate: ResolvedClimate | null = dayFx
      ? dayFx.highC >= 23
        ? 'Warm'
        : dayFx.highC <= 12.5
          ? 'Cold'
          : 'Mild'
      : null;

    // Score each candidate permutation for Day `d` with diversity + day-specific weather bonus
    const ranked = permutations
      .filter((p) => !usedSigs.has(p.signature) || permutations.length <= chosen.length)
      .map((p, idx) => {
        let dayScore = p.score;
        if (dayClimate && p.weatherFit === dayClimate) dayScore += 14;
        if (dayFx && (dayFx.condition === 'rain' || dayFx.condition === 'snow') && p.tags.includes('Layered')) {
          dayScore += 12;
        }
        const primTop = p.slots.top ?? p.slots.outer ?? '';
        const prevUses = usedPrimaryTopCount.get(primTop) ?? 0;
        // Strongly prefer rotating tops/dresses across days while allowing bottoms/shoes/layers to mix & match!
        dayScore -= prevUses * 26;
        // Deterministic rotation jitter when user clicks "Shuffle Plan"
        if (shuffleSeed > 0) {
          dayScore += ((idx * 17 + d * 13 + shuffleSeed * 31) % 19) - 9;
        }
        return { p, dayScore };
      })
      .sort((a, b) => b.dayScore - a.dayScore);

    const pick = ranked[0]?.p ?? permutations[d % permutations.length];
    chosen.push(pick);
    usedSigs.add(pick.signature);
    const primTop = pick.slots.top ?? pick.slots.outer ?? '';
    if (primTop) usedPrimaryTopCount.set(primTop, (usedPrimaryTopCount.get(primTop) ?? 0) + 1);
  }

  return chosen.map((perm, idx) => {
    const dayFx = forecast[idx];
    const defaultLabel = dayFx
      ? `Day ${idx + 1} · ${formatShortForecastDay(dayFx.date)}`
      : `Day ${idx + 1}`;
    const prevLabel = existingLabels[idx]?.trim();
    const keepCustomLabel =
      prevLabel &&
      !/^Outfit\s+\d+$/i.test(prevLabel) &&
      !/^Day\s+\d+/i.test(prevLabel);

    return {
      id: `slot-${idx + 1}`,
      label: keepCustomLabel ? prevLabel : defaultLabel,
      itemIds: perm.itemIds,
      note: perm.rationale,
    };
  });
}

/**
 * Finds 1 unpacked closet item that unlocks the most additional high-scoring Mix & Match permutations!
 */
export function findBestVersatilityBooster(params: {
  allClosetItems: ClosetItem[];
  packedIds: Set<string>;
  packedItems: ClosetItem[];
  basePermCount: number;
  climate: ResolvedClimate;
  vibe: TripFormalityVibe;
  directives: PackerDirectives;
  palette: OwnerColorPalette;
}): VersatilityBooster | null {
  const {
    allClosetItems,
    packedIds,
    packedItems,
    basePermCount,
    climate,
    vibe,
    directives,
    palette,
  } = params;

  if (packedItems.length < 2) return null;

  // Test top 8 highest-scoring unpacked tops, dresses, layers, or bottoms
  const anchorBuckets = Array.from(new Set(packedItems.map(detectGarmentColorBucket)));
  const candidates = allClosetItems
    .filter((it) => {
      if (it.archived || packedIds.has(it.id)) return false;
      const sl = classifyTryOnSlot(it);
      if (sl !== 'outer' && sl !== 'top' && sl !== 'bottom') return false;
      return itemPassesHardExclusions(it, directives);
    })
    .map((it) => ({
      it,
      s: scoreItemForTrip(
        it,
        classifyTryOnSlot(it)!,
        climate,
        false,
        vibe,
        directives,
        palette,
        anchorBuckets,
      ),
    }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 8);

  let best: VersatilityBooster | null = null;
  for (const { it } of candidates) {
    const nextPerms = generateSuitcasePermutations({
      suitcaseItems: [...packedItems, it],
      climate,
      vibe,
      directives,
      palette,
      maxPermutations: 40,
    });
    const delta = nextPerms.length - basePermCount;
    if (delta >= 2 && (!best || delta > best.unlockedCount)) {
      const sl = classifyTryOnSlot(it);
      const roleWord = isDressOrOnePiece(it)
        ? 'wears solo or layered with your packed jackets & shoes'
        : sl === 'outer'
          ? 'layers over your packed tops & dresses'
          : sl === 'bottom'
            ? 'pairs across your packed tops'
            : 'pairs with your packed bottoms & layers';
      best = {
        item: it,
        unlockedCount: delta,
        reason: `Unlocks +${delta} more mix-and-match outfits (${roleWord})`,
      };
    }
  }
  return best;
}

/**
 * Unified Engine for Option A ("Recommend N Outfits"), Option B ("Fill In the Rest around selected items"),
 * and Option C ("Mix & Match capsule + all outfit permutations") — with optional user input at ANY stage!
 */
export function buildSmartTripSuitcase(params: {
  mode: 'recommend' | 'fill' | 'remix';
  trip: PackingTrip;
  allItems: ClosetItem[];
  palette: OwnerColorPalette;
  promptOverride?: string;
}): SmartPackResult {
  const { mode, trip, allItems, palette, promptOverride } = params;
  const activePool = allItems.filter((i) => !i.archived);
  const byId = new Map(activePool.map((i) => [i.id, i]));
  const inferredOwner: OwnerId = activePool.some((i) => i.owner === 'briar') ? 'briar' : 'robbie';

  const outfitsNeeded = Math.max(1, trip.outfitsNeeded ?? (trip.nights ?? 3) + 1);
  const vibe: TripFormalityVibe = trip.vibe ?? 'Mixed';
  const promptText = promptOverride ?? trip.assistantPrompt ?? '';
  const directives = parsePackerDirectives(promptText, inferredOwner);
  const { climate, hasPrecip } = resolveTripClimate(trip, directives);

  // Determine which items are locked into the suitcase
  const lockedIdList =
    mode === 'fill'
      ? trip.itemIds.filter((id) => byId.has(id))
      : mode === 'remix'
        ? (trip.pinnedIds ?? []).filter((id) => trip.itemIds.includes(id) && byId.has(id))
        : [];

  const lockedSet = new Set(lockedIdList);
  const chosenItems: ClosetItem[] = lockedIdList
    .map((id) => byId.get(id))
    .filter((x): x is ClosetItem => Boolean(x));

  const chosenIds = new Set(lockedIdList);

  const countMatching = (pred: (it: ClosetItem) => boolean) => chosenItems.filter(pred).length;

  // Smart Mix-and-Match Capsule Targets for `outfitsNeeded` days
  const packLight = directives.wantsPackLight;
  const availDresses = activePool.filter(
    (it) => isDressOrOnePiece(it) && itemPassesHardExclusions(it, directives),
  );
  const lockedDresses = countMatching((it) => isDressOrOnePiece(it));

  let targetDresses = lockedDresses;
  if (availDresses.length > 0 && vibe !== 'Active / Golf' && !directives.noDresses) {
    if (directives.wantsDresses) {
      targetDresses = Math.max(
        lockedDresses,
        Math.min(availDresses.length, Math.max(1, Math.ceil(outfitsNeeded * 0.6))),
      );
    } else if (
      outfitsNeeded >= 3 &&
      (climate === 'Warm' ||
        climate === 'Mild' ||
        vibe === 'Smart Casual' ||
        vibe === 'Business / Formal' ||
        vibe === 'Mixed')
    ) {
      const autoDressTarget = outfitsNeeded >= 5 && !packLight ? 2 : 1;
      targetDresses = Math.max(lockedDresses, Math.min(availDresses.length, autoDressTarget));
    }
  }

  const remainingSeparateDays = Math.max(0, outfitsNeeded - targetDresses);
  const targetSepTops =
    remainingSeparateDays === 0
      ? 0
      : remainingSeparateDays === 1
        ? 1
        : packLight
          ? Math.max(1, Math.ceil(remainingSeparateDays * 0.7))
          : Math.min(remainingSeparateDays, Math.max(2, remainingSeparateDays));

  const targetOuters =
    climate === 'Warm'
      ? vibe === 'Business / Formal' || vibe === 'Smart Casual' || directives.wantsLayered
        ? 1
        : outfitsNeeded >= 4
          ? 1
          : 0
      : climate === 'Cold'
        ? Math.min(4, Math.max(2, Math.ceil(outfitsNeeded * 0.6)))
        : Math.min(3, Math.max(1, Math.ceil(outfitsNeeded * 0.5)));

  const targetBottoms =
    remainingSeparateDays === 0
      ? 0
      : remainingSeparateDays === 1
        ? 1
        : packLight
          ? Math.min(3, Math.max(1, Math.ceil(remainingSeparateDays * 0.45)))
          : Math.min(4, Math.max(2, Math.ceil(remainingSeparateDays * 0.55)));

  const targetShoes = outfitsNeeded === 1 || packLight ? 1 : 2;

  const pickBestCustom = (
    sl: TryOnSlotKey,
    neededTotal: number,
    extraFilter?: (it: ClosetItem) => boolean,
  ) => {
    const matchFn = (it: ClosetItem) =>
      classifyTryOnSlot(it) === sl && (!extraFilter || extraFilter(it));
    let have = countMatching(matchFn);
    if (have >= neededTotal) return;

    const candidates = activePool.filter(
      (it) => !chosenIds.has(it.id) && matchFn(it) && itemPassesHardExclusions(it, directives),
    );

    while (have < neededTotal && candidates.length > 0) {
      const anchorBuckets = Array.from(new Set(chosenItems.map(detectGarmentColorBucket)));
      const usedSubcats = new Set(chosenItems.filter(matchFn).map((x) => x.subcategory));
      const usedColors = new Set(chosenItems.filter(matchFn).map((x) => x.color.toLowerCase()));

      let bestIdx = -1;
      let bestScore = -9999;

      for (let i = 0; i < candidates.length; i++) {
        const cand = candidates[i];
        if (chosenIds.has(cand.id)) continue;
        let sc = scoreItemForTrip(
          cand,
          sl,
          climate,
          hasPrecip,
          vibe,
          directives,
          palette,
          anchorBuckets,
        );
        if (usedSubcats.has(cand.subcategory)) sc -= 10;
        if (usedColors.has(cand.color.toLowerCase())) sc -= 14;
        if (vibe === 'Mixed' && have === 1 && (sl === 'bottom' || sl === 'shoes')) {
          const first = chosenItems.find(matchFn);
          if (first && first.subcategory !== cand.subcategory) sc += 12;
        }
        if (sc > bestScore) {
          bestScore = sc;
          bestIdx = i;
        }
      }

      if (bestIdx === -1) break;
      const picked = candidates.splice(bestIdx, 1)[0];
      chosenItems.push(picked);
      chosenIds.add(picked.id);
      have++;
    }
  };

  const counts = trip.outfitCounts;
  const totalRequestedByCat = getTotalOutfitCounts(counts);
  const tripDays = Math.max(
    1,
    trip.days ??
      (trip.forecast && trip.forecast.length > 0 ? trip.forecast.length : (trip.nights ?? 3) + 1),
  );

  // Helper to score & pick items tailored to a specific formality/activity category
  const pickForCategory = (
    cat: TripOutfitCategory,
    sl: TryOnSlotKey,
    neededTotal: number,
    extraFilter?: (it: ClosetItem) => boolean,
  ): ClosetItem[] => {
    const catVibe = getTripOutfitCategoryDef(cat).vibeMap;
    const matchFn = (it: ClosetItem) =>
      classifyTryOnSlot(it) === sl && (!extraFilter || extraFilter(it));
    const already = chosenItems.filter(matchFn);
    if (already.length >= neededTotal) return already.slice(0, neededTotal);

    const candidates = activePool.filter(
      (it) => !chosenIds.has(it.id) && matchFn(it) && (cat === 'swim' || itemPassesHardExclusions(it, directives)),
    );

    const pickedList = [...already];
    while (pickedList.length < neededTotal && candidates.length > 0) {
      const anchorBuckets = Array.from(new Set(chosenItems.map(detectGarmentColorBucket)));
      const usedColors = new Set(pickedList.map((x) => x.color.toLowerCase()));
      let bestIdx = -1;
      let bestScore = -9999;

      for (let i = 0; i < candidates.length; i++) {
        const cand = candidates[i];
        if (chosenIds.has(cand.id)) continue;
        let sc = scoreItemForTrip(
          cand,
          sl,
          cat === 'swim' ? 'Warm' : climate,
          hasPrecip,
          catVibe,
          directives,
          palette,
          anchorBuckets,
        );
        const forms = inferItemFormalities(cand);
        if (cat === 'formal') {
          if (forms.includes('tailored-formal')) sc += 26;
          else if (forms.includes('smart-casual')) sc += 8;
          else sc -= 18;
        } else if (cat === 'smart-casual') {
          if (forms.includes('smart-casual')) sc += 20;
          else if (forms.includes('tailored-formal')) sc += 6;
        } else if (cat === 'casual') {
          if (forms.includes('casual-weekend')) sc += 18;
          if (forms.includes('tailored-formal')) sc -= 16;
        } else if (cat === 'active') {
          if (forms.includes('active-golf')) sc += 26;
          else sc -= 14;
        } else if (cat === 'swim') {
          if (isSwimwearItem(cand)) sc += 30;
          if (isBeachFootwearItem(cand)) sc += 26;
        }
        if (usedColors.has(cand.color.toLowerCase())) sc -= 12;
        if (sc > bestScore) {
          bestScore = sc;
          bestIdx = i;
        }
      }
      if (bestIdx === -1) break;
      const picked = candidates.splice(bestIdx, 1)[0];
      chosenItems.push(picked);
      chosenIds.add(picked.id);
      pickedList.push(picked);
    }
    return pickedList;
  };

  let plannedOutfits: TripPlannedOutfit[] = [];

  if (totalRequestedByCat > 0 && counts) {
    const cFormal = Math.max(0, Math.floor(counts.formal ?? 0));
    const cSmart = Math.max(0, Math.floor(counts['smart-casual'] ?? 0));
    const cCasual = Math.max(0, Math.floor(counts.casual ?? 0));
    const cSwim = Math.max(0, Math.floor(counts.swim ?? 0));
    const cActive = Math.max(0, Math.floor(counts.active ?? 0));

    // 1) Pack swimwear looks first if requested (e.g. 2x Bathing Suits)
    const swimPieces: ClosetItem[] = [];
    if (cSwim > 0) {
      const swimPool = activePool.filter((it) => isSwimwearItem(it));
      const existingSwim = chosenItems.filter((it) => isSwimwearItem(it));
      for (const s of existingSwim) swimPieces.push(s);
      for (const cand of swimPool) {
        if (swimPieces.length >= cSwim) break;
        if (!chosenIds.has(cand.id)) {
          chosenItems.push(cand);
          chosenIds.add(cand.id);
          swimPieces.push(cand);
        }
      }
      pickForCategory('swim', 'shoes', 1, (it) => isBeachFootwearItem(it));
      pickForCategory('swim', 'eyewear', 1);
      if (inferredOwner === 'robbie') {
        pickForCategory('casual', 'top', Math.max(1, Math.min(2, cSwim)), (it) => !isDressOrOnePiece(it));
      }
    }

    // 2) Pack Formal / Dressy items
    if (cFormal > 0) {
      if (inferredOwner === 'briar' && !directives.noDresses) {
        pickForCategory('formal', 'top', Math.min(cFormal, Math.max(1, cFormal)), (it) => isDressOrOnePiece(it) && !isSwimwearItem(it));
      } else {
        pickForCategory('formal', 'outer', Math.min(2, cFormal), (it) => /blazer|suit|jacket|coat/i.test(`${it.subcategory} ${it.name}`));
        pickForCategory('formal', 'top', Math.max(1, cFormal), (it) => !isDressOrOnePiece(it) && !isSwimwearItem(it));
        pickForCategory('formal', 'bottom', Math.min(2, Math.max(1, Math.ceil(cFormal * 0.6))), (it) => !isSwimwearItem(it) && !isBottomWarmOnly(it));
        if (!directives.noTie) pickForCategory('formal', 'neckwear', 1);
      }
      pickForCategory('formal', 'shoes', 1, (it) => !isBeachFootwearItem(it));
      pickForCategory('formal', 'belt', 1);
      pickForCategory('formal', 'watch', 1);
    }

    // 3) Pack Smart Casual items
    if (cSmart > 0) {
      const wantDressSmart = inferredOwner === 'briar' && !directives.noDresses ? Math.ceil(cSmart * 0.4) : 0;
      if (wantDressSmart > 0) {
        pickForCategory('smart-casual', 'top', countMatching((it) => isDressOrOnePiece(it) && !isSwimwearItem(it)) + wantDressSmart, (it) => isDressOrOnePiece(it) && !isSwimwearItem(it));
      }
      const sepSmart = Math.max(0, cSmart - wantDressSmart);
      if (sepSmart > 0) {
        pickForCategory('smart-casual', 'top', countMatching((it) => classifyTryOnSlot(it) === 'top' && !isDressOrOnePiece(it)) + sepSmart, (it) => !isDressOrOnePiece(it) && !isSwimwearItem(it));
        pickForCategory('smart-casual', 'bottom', Math.max(1, Math.min(3, countMatching((it) => classifyTryOnSlot(it) === 'bottom' && !isSwimwearItem(it)) + Math.ceil(sepSmart * 0.5))), (it) => !isSwimwearItem(it));
      }
      if (climate !== 'Warm') {
        pickForCategory('smart-casual', 'outer', Math.max(1, countMatching((it) => classifyTryOnSlot(it) === 'outer')));
      }
      pickForCategory('smart-casual', 'shoes', Math.min(2, Math.max(1, countMatching((it) => classifyTryOnSlot(it) === 'shoes') + 1)));
    }

    // 4) Pack Casual items
    if (cCasual > 0) {
      pickForCategory('casual', 'top', countMatching((it) => classifyTryOnSlot(it) === 'top' && !isDressOrOnePiece(it)) + cCasual, (it) => !isDressOrOnePiece(it) && !isSwimwearItem(it));
      pickForCategory('casual', 'bottom', Math.max(1, countMatching((it) => classifyTryOnSlot(it) === 'bottom' && !isSwimwearItem(it)) + Math.ceil(cCasual * 0.5)), (it) => !isSwimwearItem(it));
      pickForCategory('casual', 'shoes', Math.max(1, countMatching((it) => classifyTryOnSlot(it) === 'shoes')));
    }

    // 5) Pack Active / Golf items
    if (cActive > 0) {
      pickForCategory('active', 'top', countMatching((it) => classifyTryOnSlot(it) === 'top' && !isDressOrOnePiece(it)) + cActive, (it) => !isDressOrOnePiece(it) && !isSwimwearItem(it));
      pickForCategory('active', 'bottom', Math.max(1, countMatching((it) => classifyTryOnSlot(it) === 'bottom' && !isSwimwearItem(it)) + Math.ceil(cActive * 0.5)), (it) => !isSwimwearItem(it));
      pickForCategory('active', 'shoes', Math.max(1, countMatching((it) => classifyTryOnSlot(it) === 'shoes')));
    }

    // Build exact planned outfits for each requested category
    const rawOutfits: Array<{ category: TripOutfitCategory; itemIds: string[]; title: string; note: string; isEvening: boolean }> = [];
    const usedPrimaries = new Set<string>();

    const buildLooksFor = (cat: TripOutfitCategory, n: number) => {
      if (n <= 0) return;
      const catDef = getTripOutfitCategoryDef(cat);
      if (cat === 'swim') {
        const beachShoes = chosenItems.find((it) => isBeachFootwearItem(it)) ?? chosenItems.find((it) => classifyTryOnSlot(it) === 'shoes');
        const shades = chosenItems.find((it) => classifyTryOnSlot(it) === 'eyewear');
        const tee = inferredOwner === 'robbie'
          ? chosenItems.find((it) => classifyTryOnSlot(it) === 'top' && !isDressOrOnePiece(it) && !isSwimwearItem(it))
          : undefined;
        for (let i = 0; i < n; i++) {
          const sw = swimPieces[i % Math.max(1, swimPieces.length)];
          const ids: string[] = [];
          if (sw) ids.push(sw.id);
          if (tee && sw && !isDressOrOnePiece(sw)) ids.push(tee.id);
          if (beachShoes) ids.push(beachShoes.id);
          if (shades) ids.push(shades.id);
          rawOutfits.push({
            category: 'swim',
            itemIds: Array.from(new Set(ids)),
            title: n > 1 ? `Pool / Beach #${i + 1}` : 'Pool / Beach',
            note: 'Bathing Suit',
            isEvening: false,
          });
        }
        return;
      }

      const nonSwimSuitcase = chosenItems.filter((it) => !isSwimwearItem(it));
      const catPerms = generateSuitcasePermutations({
        suitcaseItems: nonSwimSuitcase,
        climate,
        vibe: catDef.vibeMap,
        directives,
        palette,
        maxPermutations: 28,
      });

      const chosenSigs = new Set<string>();
      for (let i = 0; i < n; i++) {
        // Pick highest-scoring unused permutation with a fresh primary top/dress if available
        let pick = catPerms.find((p) => {
          if (chosenSigs.has(p.signature)) return false;
          const prim = p.slots.top ?? p.itemIds[0];
          return prim && !usedPrimaries.has(prim);
        });
        if (!pick) {
          pick = catPerms.find((p) => !chosenSigs.has(p.signature)) ?? catPerms[i % Math.max(1, catPerms.length)];
        }
        if (pick) {
          chosenSigs.add(pick.signature);
          const prim = pick.slots.top ?? pick.itemIds[0];
          if (prim) usedPrimaries.add(prim);
          rawOutfits.push({
            category: cat,
            itemIds: [...pick.itemIds],
            title: n > 1 ? `${catDef.defaultSlotLabel} #${i + 1}` : catDef.defaultSlotLabel,
            note: `${catDef.shortLabel} · ${pick.rationale}`,
            isEvening: cat === 'formal' || cat === 'smart-casual',
          });
        } else {
          rawOutfits.push({
            category: cat,
            itemIds: [],
            title: n > 1 ? `${catDef.defaultSlotLabel} #${i + 1}` : catDef.defaultSlotLabel,
            note: catDef.label,
            isEvening: cat === 'formal' || cat === 'smart-casual',
          });
        }
      }
    };

    // Order daytime activities first, then dressier evening looks so multi-outfit days pair naturally!
    buildLooksFor('swim', cSwim);
    buildLooksFor('active', cActive);
    buildLooksFor('casual', cCasual);
    buildLooksFor('smart-casual', cSmart);
    buildLooksFor('formal', cFormal);

    // Distribute looks smartly across `tripDays` (daytime looks spread across days 1..D, evening looks layered onto days 1..D!)
    const daytimeLooks = rawOutfits.filter((o) => !o.isEvening);
    const eveningLooks = rawOutfits.filter((o) => o.isEvening);
    const assigned: TripPlannedOutfit[] = [];

    const dayBuckets: Array<Array<(typeof rawOutfits)[number]>> = Array.from(
      { length: tripDays },
      () => [],
    );

    daytimeLooks.forEach((look, idx) => {
      dayBuckets[idx % tripDays].push(look);
    });
    eveningLooks.forEach((look, idx) => {
      // Spread evening looks across days, favoring days with fewer looks first when total <= tripDays
      if (rawOutfits.length <= tripDays) {
        const emptyIdx = dayBuckets.findIndex((b) => b.length === 0);
        const target = emptyIdx >= 0 ? emptyIdx : idx % tripDays;
        dayBuckets[target].push(look);
      } else {
        dayBuckets[idx % tripDays].push(look);
      }
    });

    let seq = 1;
    for (let d = 0; d < tripDays; d++) {
      for (const look of dayBuckets[d]) {
        assigned.push({
          id: `slot-${seq++}-${look.category}`,
          dayIndex: d + 1,
          category: look.category,
          label: look.title,
          itemIds: look.itemIds,
          note: look.note,
        });
      }
    }
    plannedOutfits = assigned;
  } else {
    // Classic capsule mode (when no per-formality counts were entered)
    if (targetDresses > 0) {
      pickBestCustom('top', targetDresses, (it) => isDressOrOnePiece(it) && !isSwimwearItem(it));
    }
    pickBestCustom('bottom', targetBottoms, (it) => !isSwimwearItem(it));
    pickBestCustom('top', targetSepTops, (it) => !isDressOrOnePiece(it) && !isSwimwearItem(it));
    pickBestCustom('outer', targetOuters);
    pickBestCustom('shoes', targetShoes);

    const hasNonShortBottom = chosenItems.some(
      (it) => classifyTryOnSlot(it) === 'bottom' && !isBottomWarmOnly(it),
    );
    if (hasNonShortBottom && vibe !== 'Relaxed') {
      pickBestCustom('belt', 1);
    }
    pickBestCustom('watch', 1);
    if (climate === 'Warm') {
      pickBestCustom('eyewear', 1);
    }
    if (vibe === 'Business / Formal' && !directives.noTie) {
      pickBestCustom('neckwear', 1);
    } else if (
      inferredOwner === 'briar' &&
      climate !== 'Warm' &&
      (vibe === 'Smart Casual' || vibe === 'Mixed')
    ) {
      pickBestCustom('neckwear', 1, (it) => /scarf/i.test(`${it.subcategory} ${it.name}`));
    }
  }

  const permutations = generateSuitcasePermutations({
    suitcaseItems: chosenItems.filter((it) => !isSwimwearItem(it)),
    climate,
    vibe,
    directives,
    palette,
    maxPermutations: 28,
  });

  if (plannedOutfits.length === 0) {
    const existingLabels = (trip.outfits ?? []).map((o) => o.label);
    plannedOutfits = selectDailyOutfitsFromPermutations({
      permutations,
      outfitsNeeded,
      forecast: trip.forecast,
      existingLabels,
    }).map((o, idx) => ({
      ...o,
      dayIndex: (idx % tripDays) + 1,
    }));
  }

  const booster = findBestVersatilityBooster({
    allClosetItems: activePool,
    packedIds: chosenIds,
    packedItems: chosenItems,
    basePermCount: permutations.length,
    climate,
    vibe,
    directives,
    palette,
  });

  const addedIds = chosenItems.map((i) => i.id).filter((id) => !lockedSet.has(id));
  const preservedPins =
    mode === 'recommend'
      ? []
      : Array.from(
          new Set([...(trip.pinnedIds ?? []), ...(mode === 'fill' ? lockedIdList : [])]),
        ).filter((id) => chosenIds.has(id));

  const flavorNotes: string[] = [];
  if (totalRequestedByCat > 0 && counts) {
    for (const def of TRIP_OUTFIT_CATEGORY_DEFS) {
      const n = Math.floor(counts[def.id] ?? 0);
      if (n > 0) flavorNotes.push(`${n}× ${def.shortLabel}`);
    }
  }
  if (directives.wantsRelaxed) flavorNotes.push('relaxed comfort');
  if (directives.wantsDresses) flavorNotes.push('dresses & one-pieces');
  if (directives.wantsPatternMix) flavorNotes.push('pattern mixing');
  if (directives.preferredColorWords.length > 0) {
    flavorNotes.push(directives.preferredColorWords.join(' & '));
  }
  if (directives.wantsPackLight) flavorNotes.push('pack-light capsule');

  const summary =
    mode === 'fill' && lockedIdList.length > 0
      ? `Kept your ${lockedIdList.length} selected ${lockedIdList.length === 1 ? 'item' : 'items'}, added ${addedIds.length} coordinating ${addedIds.length === 1 ? 'piece' : 'pieces'}${flavorNotes.length ? ` (${flavorNotes.join(', ')})` : ''}, and built ${plannedOutfits.length} outfits across ${tripDays} ${tripDays === 1 ? 'day' : 'days'}.`
      : `Packed ${chosenItems.length} mix-and-match pieces${flavorNotes.length ? ` (${flavorNotes.join(', ')})` : ''} → ${plannedOutfits.length} outfits across ${tripDays} ${tripDays === 1 ? 'day' : 'days'}.`;

  return {
    itemIds: chosenItems.map((i) => i.id),
    addedIds,
    pinnedIds: preservedPins,
    plannedOutfits,
    permutations,
    booster,
    resolvedClimate: climate,
    summary,
  };
}

/**
 * Builds a single ready-to-wear outfit for a specific formality/activity category
 * (used when the user clicks "+ Add Outfit" on a specific Day in the Trip Planner).
 */
export function buildSingleCategoryOutfit(params: {
  category: TripOutfitCategory;
  suitcaseItems: ClosetItem[];
  allItems: ClosetItem[];
  climate: ResolvedClimate;
  palette: OwnerColorPalette;
  avoidItemIds?: Set<string>;
}): string[] {
  const { category, suitcaseItems, allItems, climate, palette, avoidItemIds = new Set() } = params;
  const activePool = allItems.filter((i) => !i.archived);
  const inferredOwner: OwnerId = activePool.some((i) => i.owner === 'briar') ? 'briar' : 'robbie';

  if (category === 'swim') {
    const swim =
      suitcaseItems.find((i) => isSwimwearItem(i) && !avoidItemIds.has(i.id)) ??
      activePool.find((i) => isSwimwearItem(i) && !avoidItemIds.has(i.id)) ??
      activePool.find((i) => isSwimwearItem(i));
    const shoe =
      suitcaseItems.find((i) => isBeachFootwearItem(i)) ??
      activePool.find((i) => isBeachFootwearItem(i));
    const shades =
      suitcaseItems.find((i) => classifyTryOnSlot(i) === 'eyewear') ??
      activePool.find((i) => classifyTryOnSlot(i) === 'eyewear');
    const out: string[] = [];
    if (swim) out.push(swim.id);
    if (inferredOwner === 'robbie' && swim && !isDressOrOnePiece(swim)) {
      const tee = suitcaseItems.find((i) => classifyTryOnSlot(i) === 'top' && !isDressOrOnePiece(i) && !isSwimwearItem(i));
      if (tee) out.push(tee.id);
    }
    if (shoe) out.push(shoe.id);
    if (shades) out.push(shades.id);
    return Array.from(new Set(out));
  }

  const catDef = getTripOutfitCategoryDef(category);
  const directives = parsePackerDirectives('', inferredOwner);
  const pool = suitcaseItems.filter((i) => !isSwimwearItem(i));
  const perms = generateSuitcasePermutations({
    suitcaseItems: pool.length >= 3 ? pool : activePool.filter((i) => !isSwimwearItem(i)).slice(0, 60),
    climate,
    vibe: catDef.vibeMap,
    directives,
    palette,
    maxPermutations: 16,
  });
  const fresh = perms.find((p) => {
    const prim = p.slots.top ?? p.itemIds[0];
    return prim && !avoidItemIds.has(prim);
  });
  return (fresh ?? perms[0])?.itemIds ?? [];
}

/**
 * Swaps a single packed item in the suitcase with the next-best compatible closet item
 * matching the trip's climate, formality, and optional prompt, and updates any planned outfits using it!
 */
export function swapSingleSuitcaseItem(params: {
  targetItemId: string;
  trip: PackingTrip;
  allItems: ClosetItem[];
  palette: OwnerColorPalette;
  promptOverride?: string;
  excludeIds?: string[];
}): { replacement: ClosetItem; nextItemIds: string[]; nextOutfits: TripPlannedOutfit[] } | null {
  const { targetItemId, trip, allItems, palette, promptOverride, excludeIds = [] } = params;
  const activePool = allItems.filter((i) => !i.archived);
  const byId = new Map(activePool.map((i) => [i.id, i]));
  const target = byId.get(targetItemId);
  if (!target) return null;

  const slot = classifyTryOnSlot(target);
  if (!slot) return null;
  const targetIsDress = isDressOrOnePiece(target);
  const inferredOwner: OwnerId = activePool.some((i) => i.owner === 'briar') ? 'briar' : 'robbie';

  const packedSet = new Set(trip.itemIds);
  const excludeSet = new Set(excludeIds);
  const otherPacked = trip.itemIds
    .filter((id) => id !== targetItemId)
    .map((id) => byId.get(id))
    .filter((x): x is ClosetItem => Boolean(x));

  const directives = parsePackerDirectives(promptOverride ?? trip.assistantPrompt ?? '', inferredOwner);
  const { climate, hasPrecip } = resolveTripClimate(trip, directives);
  const vibe: TripFormalityVibe = trip.vibe ?? 'Mixed';
  const anchorBuckets = Array.from(new Set(otherPacked.map(detectGarmentColorBucket)));

  const allMatching = activePool
    .filter(
      (it) =>
        it.id !== targetItemId &&
        !packedSet.has(it.id) &&
        classifyTryOnSlot(it) === slot &&
        (slot !== 'top' || isDressOrOnePiece(it) === targetIsDress) &&
        itemPassesHardExclusions(it, directives),
    )
    .map((it) => ({
      it,
      score: scoreItemForTrip(
        it,
        slot,
        climate,
        hasPrecip,
        vibe,
        directives,
        palette,
        anchorBuckets,
      ),
    }))
    .sort((a, b) => b.score - a.score);

  if (allMatching.length === 0) return null;
  const fresh = allMatching.filter((c) => !excludeSet.has(c.it.id));
  const replacement = (fresh[0] ?? allMatching[0]).it;

  const nextItemIds = trip.itemIds.map((id) => (id === targetItemId ? replacement.id : id));
  const nextOutfits = (trip.outfits ?? []).map((o) => ({
    ...o,
    itemIds: o.itemIds.map((id) => (id === targetItemId ? replacement.id : id)),
  }));

  return { replacement, nextItemIds, nextOutfits };
}
