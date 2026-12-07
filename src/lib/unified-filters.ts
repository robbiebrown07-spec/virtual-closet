import type { ClosetItem } from '../types';
import {
  classifyTryOnSlot,
  getOutfitSubcategoryLabel,
  matchCanonicalSubcategory,
  matchItemToPalette,
  type OwnerColorPalette,
  type TryOnSlotKey,
} from './best-colors';
import {
  COMBINATION_STYLE_DEFINITIONS,
  detectGarmentColorBucket,
  inferItemStyles,
  itemMatchesCombinationStyleInCloset,
  outfitMatchesCombinationStyle,
  outfitMatchesStyle,
  STYLE_DEFINITIONS,
  STYLE_GROUPS,
} from './style-taxonomy';

export type MeceFilterSectionId =
  | 'item'
  | 'color'
  | 'formality'
  | 'weather'
  | 'coverage'
  | 'material'
  | 'pattern'
  | 'style'
  | 'occasion'
  | 'brand';

export type GarmentCueId =
  | 'short-sleeve'
  | 'long-sleeve'
  | 'sweater'
  | 'jacket'
  | 'long-pants'
  | 'shorts'
  | 'skirt'
  | 'dress';

export interface UnifiedFilterState {
  itemFamilies: string[];
  itemSubcategories: string[];
  bestColorsOnly: boolean;
  neutralOnly: boolean;
  colorFamilies: string[];
  colorShades: string[];
  garmentCues: GarmentCueId[];
  materials: string[];
  patterns: string[];
  formalities: string[];
  styles: string[];
  combos: string[];
  seasons: string[];
  occasions: string[];
  brands: string[];
}

export const EMPTY_UNIFIED_FILTERS: UnifiedFilterState = {
  itemFamilies: [],
  itemSubcategories: [],
  bestColorsOnly: false,
  neutralOnly: false,
  colorFamilies: [],
  colorShades: [],
  garmentCues: [],
  materials: [],
  patterns: [],
  formalities: [],
  styles: [],
  combos: [],
  seasons: [],
  occasions: [],
  brands: [],
};

export function isUnifiedFilterEmpty(f: UnifiedFilterState): boolean {
  return (
    f.itemFamilies.length === 0 &&
    f.itemSubcategories.length === 0 &&
    !f.bestColorsOnly &&
    !f.neutralOnly &&
    f.colorFamilies.length === 0 &&
    f.colorShades.length === 0 &&
    f.garmentCues.length === 0 &&
    f.materials.length === 0 &&
    f.patterns.length === 0 &&
    f.formalities.length === 0 &&
    f.styles.length === 0 &&
    f.combos.length === 0 &&
    f.seasons.length === 0 &&
    f.occasions.length === 0 &&
    f.brands.length === 0
  );
}

export function countActiveColorSelections(f: UnifiedFilterState): number {
  const narrowedFamilies = new Set(
    f.colorShades
      .map((shId) => COLOR_SHADE_DEFS.find((s) => s.id === shId)?.familyId)
      .filter((x): x is string => Boolean(x)),
  );
  const unnarrowedBroadCount = f.colorFamilies.filter((fid) => !narrowedFamilies.has(fid)).length;
  return (
    (f.bestColorsOnly ? 1 : 0) +
    (f.neutralOnly ? 1 : 0) +
    unnarrowedBroadCount +
    f.colorShades.length
  );
}

export function countActiveUnifiedFilters(
  f: UnifiedFilterState,
  ignoreItemFilters = false,
): number {
  return (
    (ignoreItemFilters ? 0 : f.itemFamilies.length + f.itemSubcategories.length) +
    countActiveColorSelections(f) +
    f.garmentCues.length +
    f.materials.length +
    f.patterns.length +
    f.formalities.length +
    f.styles.length +
    f.combos.length +
    f.seasons.length +
    f.occasions.length +
    f.brands.length
  );
}

export function toggleArrayValue(arr: string[], val: string): string[] {
  return arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val];
}

// ============================================================================
// 1. CLOTHING ITEM (6 MECE Garment Families -> Detailed Sub-Items)
// ============================================================================
export interface ItemFamilyDef {
  id: string;
  label: string;
  defaultSlot: TryOnSlotKey;
  subcategories: string[];
}

export const ITEM_FAMILY_DEFS: ItemFamilyDef[] = [
  {
    id: 'dresses',
    label: 'Dresses & One-Pieces',
    defaultSlot: 'top',
    subcategories: [
      'Midi Dresses',
      'Mini Dresses',
      'Maxi Dresses',
      'Dresses',
      'Jumpsuits & Rompers',
      'Pajamas & Sets',
      'Swimsuits',
    ],
  },
  {
    id: 'shirts',
    label: 'Shirts & Tops',
    defaultSlot: 'top',
    subcategories: [
      'Polos',
      'T-Shirts',
      'Blouses',
      'Tank Tops',
      'Long-Sleeve Tops',
      'Button-Down Shirts',
      'Oxfords',
      'Dress Shirts',
      'Short-Sleeve Shirts',
      'Casual Shirts',
    ],
  },
  {
    id: 'knits',
    label: 'Sweaters & Knits',
    defaultSlot: 'outer',
    subcategories: ['Sweaters', 'Cardigans', 'Quarter-Zips', 'Hoodies', 'Sweatshirts'],
  },
  {
    id: 'jackets-tailoring',
    label: 'Jackets & Tailoring',
    defaultSlot: 'outer',
    subcategories: ['Blazers', 'Jackets', 'Coats', 'Vests', 'Suits'],
  },
  {
    id: 'bottoms',
    label: 'Bottoms',
    defaultSlot: 'bottom',
    subcategories: [
      'Skirts',
      'Chinos',
      'Jeans',
      'Wide-Leg Pants',
      'Leggings',
      'Sweatpants',
      'Shorts',
      'Swim Trunks',
      'Trousers',
    ],
  },
  {
    id: 'shoes',
    label: 'Shoes',
    defaultSlot: 'shoes',
    subcategories: ['Heels', 'Flats', 'Sneakers', 'Loafers', 'Dress Shoes', 'Boots', 'Sandals & Slides'],
  },
  {
    id: 'accessories',
    label: 'Accessories',
    defaultSlot: 'neckwear',
    subcategories: [
      'Neckties',
      'Bow Ties',
      'Pocket Squares',
      'Scarves',
      'Hats',
      'Caps',
      'Beanies',
      'Watches',
      'Bracelets',
      'Belts',
      'Suspenders',
      'Sunglasses',
      'Eyeglasses',
      'Gloves',
    ],
  },
];

export function familyAndSubToClothingCategory(
  familyId: string,
  subLabel: string,
): ClosetItem['category'] {
  const canonical = matchCanonicalSubcategory(subLabel);
  if (canonical) return canonical.clothingCategory;
  if (familyId === 'dresses') return 'Dresses & One-Pieces';
  if (familyId === 'shirts') return 'Tops';
  if (familyId === 'knits') return 'Sweaters & Knits';
  if (familyId === 'jackets-tailoring') {
    const low = subLabel.toLowerCase();
    return low.includes('blazer') || low.includes('suit') ? 'Tailoring & Formal' : 'Outerwear';
  }
  if (familyId === 'bottoms') return 'Bottoms';
  if (familyId === 'shoes') return 'Shoes';
  return 'Accessories';
}

export function classifyItemFamilyAndSub(item: ClosetItem): {
  familyId: string;
  subcategoryLabel: string;
  slot: TryOnSlotKey | null;
} {
  const canonical = matchCanonicalSubcategory(item.subcategory);
  if (canonical) {
    return {
      familyId: canonical.familyId,
      subcategoryLabel: canonical.subcategoryLabel,
      slot: canonical.slot,
    };
  }
  const slot = classifyTryOnSlot(item);
  if (slot === 'top') {
    const subLbl = getOutfitSubcategoryLabel(item, 'top');
    const isDress =
      item.category === 'Dresses & One-Pieces' ||
      [
        'Midi Dresses',
        'Mini Dresses',
        'Maxi Dresses',
        'Dresses',
        'Jumpsuits & Rompers',
        'Pajamas & Sets',
        'Swimsuits',
      ].includes(subLbl);
    return {
      familyId: isDress ? 'dresses' : 'shirts',
      subcategoryLabel: subLbl,
      slot,
    };
  }
  if (slot === 'outer') {
    const subLbl = getOutfitSubcategoryLabel(item, 'outer');
    const isKnit =
      subLbl === 'Sweaters' ||
      subLbl === 'Cardigans' ||
      subLbl === 'Quarter-Zips' ||
      subLbl === 'Hoodies' ||
      subLbl === 'Sweatshirts' ||
      item.category === 'Sweaters & Knits';
    return {
      familyId: isKnit ? 'knits' : 'jackets-tailoring',
      subcategoryLabel: subLbl,
      slot,
    };
  }
  if (slot === 'bottom') {
    return {
      familyId: 'bottoms',
      subcategoryLabel: getOutfitSubcategoryLabel(item, 'bottom'),
      slot,
    };
  }
  if (slot === 'shoes') {
    return {
      familyId: 'shoes',
      subcategoryLabel: getOutfitSubcategoryLabel(item, 'shoes'),
      slot,
    };
  }
  if (slot) {
    return {
      familyId: 'accessories',
      subcategoryLabel: getOutfitSubcategoryLabel(item, slot),
      slot,
    };
  }
  const subRaw = item.subcategory.toLowerCase();
  if (subRaw.includes('glove')) {
    return { familyId: 'accessories', subcategoryLabel: 'Gloves', slot: null };
  }
  return {
    familyId: 'accessories',
    subcategoryLabel: item.subcategory || 'Accessories',
    slot: null,
  };
}

export function subLabelToTryOnSlot(subLabel: string): TryOnSlotKey | null {
  const fam = ITEM_FAMILY_DEFS.find((f) => f.subcategories.includes(subLabel));
  if (fam) {
    if (fam.id === 'dresses' || fam.id === 'shirts') return 'top';
    if (fam.id === 'knits' || fam.id === 'jackets-tailoring') return 'outer';
    if (fam.id === 'bottoms') return 'bottom';
    if (fam.id === 'shoes') return 'shoes';
  }
  if (subLabel === 'Sunglasses' || subLabel === 'Eyeglasses') return 'eyewear';
  if (subLabel === 'Belts' || subLabel === 'Suspenders') return 'belt';
  if (subLabel === 'Watches' || subLabel === 'Bracelets') return 'watch';
  if (
    subLabel === 'Neckties' ||
    subLabel === 'Bow Ties' ||
    subLabel === 'Pocket Squares' ||
    subLabel === 'Scarves'
  ) {
    return 'neckwear';
  }
  if (subLabel === 'Hats' || subLabel === 'Caps' || subLabel === 'Beanies') return 'hat';
  if (subLabel === 'Gloves') return 'gloves';
  return null;
}

// ============================================================================
// 2. COLOR (Broad Color Families -> Optional Specific Shades)
// ============================================================================
export interface ColorFamilyDef {
  id: string;
  label: string;
  defaultHex: string;
  swatch: string;
  storeColorFamily: string;
  shadeIds: string[];
}

export interface ColorShadeDef {
  id: string;
  familyId: string;
  label: string;
  itemColorName: string;
  hex: string;
  swatch?: string;
  neutral?: boolean;
}

export const COLOR_FAMILY_DEFS: ColorFamilyDef[] = [
  {
    id: 'blue',
    label: 'Blue',
    defaultHex: '#2563eb',
    swatch: '#2563eb',
    storeColorFamily: 'Blue',
    shadeIds: ['navy', 'sky-blue', 'royal-blue', 'teal-slate'],
  },
  {
    id: 'white',
    label: 'White',
    defaultHex: '#f7f7f5',
    swatch: '#f7f7f5',
    storeColorFamily: 'White / Cream',
    shadeIds: ['white', 'cream'],
  },
  {
    id: 'grey',
    label: 'Grey',
    defaultHex: '#8e939c',
    swatch: '#8e939c',
    storeColorFamily: 'Grey / Black',
    shadeIds: ['light-grey', 'charcoal'],
  },
  {
    id: 'black',
    label: 'Black',
    defaultHex: '#1d1f22',
    swatch: '#1d1f22',
    storeColorFamily: 'Grey / Black',
    shadeIds: ['black'],
  },
  {
    id: 'brown',
    label: 'Brown & Tan',
    defaultHex: '#8c6239',
    swatch: '#8c6239',
    storeColorFamily: 'Brown / Tan',
    shadeIds: ['tan-camel', 'camel-cognac', 'brown-cognac'],
  },
  {
    id: 'green',
    label: 'Green',
    defaultHex: '#3d6b48',
    swatch: '#3d6b48',
    storeColorFamily: 'Green / Olive',
    shadeIds: ['olive-sage', 'forest-green'],
  },
  {
    id: 'red',
    label: 'Red',
    defaultHex: '#b8323e',
    swatch: '#b8323e',
    storeColorFamily: 'Red / Rust',
    shadeIds: ['true-red', 'burgundy'],
  },
  {
    id: 'pink',
    label: 'Pink',
    defaultHex: '#e07a9a',
    swatch: '#e07a9a',
    storeColorFamily: 'Other',
    shadeIds: ['blush-rose', 'coral-pink'],
  },
  {
    id: 'orange-yellow',
    label: 'Orange & Yellow',
    defaultHex: '#d97724',
    swatch: '#d97724',
    storeColorFamily: 'Red / Rust',
    shadeIds: ['rust-gold', 'yellow-gold'],
  },
  {
    id: 'purple',
    label: 'Purple',
    defaultHex: '#7e6591',
    swatch: '#7e6591',
    storeColorFamily: 'Other',
    shadeIds: ['lavender-mauve', 'plum-purple'],
  },
  {
    id: 'multi',
    label: 'Multicolor',
    defaultHex: '#6366f1',
    swatch: 'conic-gradient(#e11d48, #f59e0b, #10b981, #2563eb, #8b5cf6, #e11d48)',
    storeColorFamily: 'Other',
    shadeIds: ['multi'],
  },
];

export const COLOR_SHADE_DEFS: ColorShadeDef[] = [
  { id: 'navy', familyId: 'blue', label: 'Navy', itemColorName: 'Navy', hex: '#1e2f4d', neutral: true },
  { id: 'sky-blue', familyId: 'blue', label: 'Light & Sky Blue', itemColorName: 'Sky Blue', hex: '#78aed3' },
  { id: 'royal-blue', familyId: 'blue', label: 'Cobalt & Medium Blue', itemColorName: 'Royal Blue', hex: '#2f62c4' },
  { id: 'teal-slate', familyId: 'blue', label: 'Slate & Teal Blue', itemColorName: 'Slate Blue', hex: '#3b7a8c' },
  { id: 'white', familyId: 'white', label: 'Crisp White', itemColorName: 'White', hex: '#f7f7f5', neutral: true },
  { id: 'cream', familyId: 'white', label: 'Ivory, Cream & Oatmeal', itemColorName: 'Cream', hex: '#e8dfd0', neutral: true },
  { id: 'light-grey', familyId: 'grey', label: 'Light & Heather Grey', itemColorName: 'Heather Grey', hex: '#b6bac0', neutral: true },
  { id: 'charcoal', familyId: 'grey', label: 'Charcoal & Dark Grey', itemColorName: 'Charcoal', hex: '#494e56', neutral: true },
  { id: 'black', familyId: 'black', label: 'Black', itemColorName: 'Black', hex: '#1d1f22', neutral: true },
  { id: 'tan-camel', familyId: 'brown', label: 'Tan, Khaki & Beige', itemColorName: 'Tan', hex: '#c8af8c', neutral: true },
  { id: 'camel-cognac', familyId: 'brown', label: 'Camel & Cognac', itemColorName: 'Camel', hex: '#b06d3b', neutral: true },
  { id: 'brown-cognac', familyId: 'brown', label: 'Dark & Chocolate Brown', itemColorName: 'Dark Brown', hex: '#5a3825', neutral: true },
  { id: 'olive-sage', familyId: 'green', label: 'Olive & Sage', itemColorName: 'Olive', hex: '#6a7857' },
  { id: 'forest-green', familyId: 'green', label: 'Forest & Dark Green', itemColorName: 'Forest Green', hex: '#1f563a' },
  { id: 'true-red', familyId: 'red', label: 'Red & Crimson', itemColorName: 'Red', hex: '#c93535' },
  { id: 'burgundy', familyId: 'red', label: 'Burgundy & Wine', itemColorName: 'Burgundy', hex: '#6e2233' },
  { id: 'blush-rose', familyId: 'pink', label: 'Blush & Dusty Rose', itemColorName: 'Dusty Rose', hex: '#d89aa9' },
  { id: 'coral-pink', familyId: 'pink', label: 'Coral & Bright Pink', itemColorName: 'Pink', hex: '#e05772' },
  { id: 'rust-gold', familyId: 'orange-yellow', label: 'Rust, Terracotta & Orange', itemColorName: 'Terracotta', hex: '#c45d2e' },
  { id: 'yellow-gold', familyId: 'orange-yellow', label: 'Yellow, Mustard & Gold', itemColorName: 'Mustard Gold', hex: '#d9a528' },
  { id: 'lavender-mauve', familyId: 'purple', label: 'Lavender & Mauve', itemColorName: 'Lavender', hex: '#9c82b0' },
  { id: 'plum-purple', familyId: 'purple', label: 'Plum & Deep Purple', itemColorName: 'Plum', hex: '#5d3766' },
  {
    id: 'multi',
    familyId: 'multi',
    label: 'Multicolor',
    itemColorName: 'Multicolor',
    hex: '#6366f1',
    swatch: 'conic-gradient(#e11d48, #f59e0b, #10b981, #2563eb, #8b5cf6, #e11d48)',
  },
];

const SHADE_TO_FAMILY_MAP = new Map<string, string>(
  COLOR_SHADE_DEFS.map((s) => [s.id, s.familyId]),
);

const NEUTRAL_SHADE_IDS = new Set(
  COLOR_SHADE_DEFS.filter((c) => c.neutral).map((c) => c.id),
);

export function inferItemColorShades(item: ClosetItem): string[] {
  const col = `${item.color} ${item.secondaryColor ?? ''}`.toLowerCase();
  const txt = col.trim() ? col : item.name.toLowerCase();
  const fam = (item.colorFamily || '').toLowerCase();
  const out = new Set<string>();

  if (/\bmulti\b|multicolor|multi-color/.test(txt)) out.add('multi');

  if (/\bnavy\b|midnight|indigo/.test(txt) || fam === 'navy') out.add('navy');
  if (/light blue|sky|ice blue|powder blue|baby blue|chambray|celeste|periwinkle/.test(txt)) {
    out.add('sky-blue');
  }
  if (/teal|slate blue|turquoise|aqua|petrol/.test(txt)) {
    out.add('teal-slate');
  }
  if (
    (/\bblue\b|cobalt|royal|denim/.test(txt) || fam === 'blue') &&
    !out.has('sky-blue') &&
    !out.has('navy') &&
    !out.has('teal-slate')
  ) {
    out.add('royal-blue');
  }

  if (/\bwhite\b|optic/.test(txt) && !/off-white|warm white/.test(txt)) out.add('white');
  if (/cream|ivory|oatmeal|oat|ecru|off-white|warm white|natural|bone|champagne/.test(txt)) {
    out.add('cream');
  }
  if (
    (fam === 'white / cream' || fam === 'white/cream') &&
    !out.has('white') &&
    !out.has('cream')
  ) {
    out.add('white');
  }

  if (/charcoal|graphite|dark grey|dark gray|gunmetal/.test(txt)) out.add('charcoal');
  if (/\bblack\b|onyx|jet/.test(txt)) out.add('black');
  if (
    (/\bgrey\b|\bgray\b|silver|heather grey|heather gray|ash|pewter/.test(txt) ||
      fam === 'grey / black' ||
      fam === 'grey/black') &&
    !out.has('charcoal') &&
    !out.has('black')
  ) {
    out.add('light-grey');
  }

  if (/olive|sage|moss|army|khaki green|celadon|seafoam|mint|spruce|eucalyptus/.test(txt)) {
    out.add('olive-sage');
  }
  if (
    /forest|hunter|pine|emerald|kelly|dark green|\bgreen\b/.test(txt) &&
    !out.has('olive-sage')
  ) {
    out.add('forest-green');
  }
  if (
    (fam === 'green / olive' || fam === 'green/olive') &&
    !out.has('olive-sage') &&
    !out.has('forest-green')
  ) {
    out.add('olive-sage');
  }

  if (/\btan\b|khaki|sand|beige|stone|taupe|nude/.test(txt) && !/tan brown/.test(txt)) {
    out.add('tan-camel');
  }
  if (/camel|cognac|amber|caramel|saddle|rust brown|terra brown/.test(txt)) {
    out.add('camel-cognac');
  }
  if (
    /\bbrown\b|chestnut|espresso|chocolate|walnut|mahogany|tortoise/.test(txt) &&
    !out.has('camel-cognac')
  ) {
    out.add('brown-cognac');
  }
  if (
    (fam === 'brown / tan' || fam === 'brown/tan') &&
    !out.has('tan-camel') &&
    !out.has('camel-cognac') &&
    !out.has('brown-cognac')
  ) {
    out.add('tan-camel');
  }

  if (/burgundy|maroon|wine|merlot|oxblood|bordeaux/.test(txt)) out.add('burgundy');
  if (/\bred\b|crimson|scarlet|cherry|ruby/.test(txt) && !out.has('burgundy')) {
    out.add('true-red');
  }
  if (/blush|dusty rose|dusty pink|light pink|rose|pale pink|mauve pink/.test(txt)) {
    out.add('blush-rose');
  }
  if (
    /\bpink\b|coral|salmon|berry|hot pink|fuchsia|magenta/.test(txt) &&
    !out.has('blush-rose')
  ) {
    out.add('coral-pink');
  }
  if (/rust|terracotta|burnt|orange|copper/.test(txt)) {
    out.add('rust-gold');
  }
  if (/mustard|gold|yellow|ochre|lemon/.test(txt)) {
    out.add('yellow-gold');
  }
  if (
    (fam === 'red / rust' || fam === 'red/rust') &&
    !out.has('burgundy') &&
    !out.has('true-red') &&
    !out.has('rust-gold') &&
    !out.has('blush-rose') &&
    !out.has('coral-pink')
  ) {
    out.add('true-red');
  }

  if (/plum|aubergine|eggplant|deep purple/.test(txt)) out.add('plum-purple');
  if (/purple|lavender|lilac|violet|mauve|fig/.test(txt) && !out.has('plum-purple')) {
    out.add('lavender-mauve');
  }

  if (out.size === 0) {
    const b = detectGarmentColorBucket(item);
    if (b === 'navy') out.add('navy');
    else if (b === 'blue') out.add('royal-blue');
    else if (b === 'white') out.add('white');
    else if (b === 'black') out.add('black');
    else if (b === 'grey') out.add('light-grey');
    else if (b === 'green') out.add('olive-sage');
    else if (b === 'camel' || b === 'sand') out.add('tan-camel');
    else if (b === 'brown') out.add('brown-cognac');
    else if (b === 'rust') out.add('rust-gold');
    else out.add('navy');
  }

  return Array.from(out);
}

export function inferItemColorFamilies(item: ClosetItem): string[] {
  const fams = new Set<string>();
  for (const sh of inferItemColorShades(item)) {
    const fid = SHADE_TO_FAMILY_MAP.get(sh);
    if (fid) fams.add(fid);
  }
  return Array.from(fams);
}

export function shadesMatchColorSelection(
  itemShades: string[],
  filters: Pick<UnifiedFilterState, 'colorFamilies' | 'colorShades'>,
): boolean {
  if (filters.colorFamilies.length === 0 && filters.colorShades.length === 0) {
    return true;
  }
  const narrowedFamilies = new Set<string>();
  for (const shId of filters.colorShades) {
    const fid = SHADE_TO_FAMILY_MAP.get(shId);
    if (fid) narrowedFamilies.add(fid);
  }
  const broadOnlyFamilies = new Set(
    filters.colorFamilies.filter((fid) => !narrowedFamilies.has(fid)),
  );
  for (const sh of itemShades) {
    if (filters.colorShades.includes(sh)) return true;
    const fid = SHADE_TO_FAMILY_MAP.get(sh);
    if (fid && broadOnlyFamilies.has(fid)) return true;
  }
  return false;
}

export function getSelectedColorAnchorBuckets(
  filters: Pick<UnifiedFilterState, 'colorFamilies' | 'colorShades'>,
): string[] {
  const out = new Set<string>();
  const activeShades = new Set<string>(filters.colorShades);
  const narrowedFamilies = new Set<string>();
  for (const sh of filters.colorShades) {
    const fid = SHADE_TO_FAMILY_MAP.get(sh);
    if (fid) narrowedFamilies.add(fid);
  }
  for (const fid of filters.colorFamilies) {
    if (!narrowedFamilies.has(fid)) {
      const fam = COLOR_FAMILY_DEFS.find((f) => f.id === fid);
      for (const sh of fam?.shadeIds ?? []) activeShades.add(sh);
    }
  }
  for (const sh of activeShades) {
    if (sh === 'navy') out.add('navy');
    else if (sh === 'sky-blue' || sh === 'royal-blue' || sh === 'teal-slate') out.add('blue');
    else if (sh === 'white' || sh === 'cream') out.add('white');
    else if (sh === 'light-grey' || sh === 'charcoal') out.add('grey');
    else if (sh === 'black') out.add('black');
    else if (sh === 'olive-sage' || sh === 'forest-green') out.add('green');
    else if (sh === 'tan-camel' || sh === 'camel-cognac') out.add('camel');
    else if (sh === 'brown-cognac') out.add('brown');
    else if (sh === 'burgundy') out.add('burgundy');
    else if (sh === 'rust-gold' || sh === 'yellow-gold' || sh === 'true-red' || sh === 'blush-rose' || sh === 'coral-pink') {
      out.add('rust');
    }
  }
  return Array.from(out);
}

// ============================================================================
// 3. MATERIAL (17 Detailed Fabrics & Constructions — Strictly Physical Materials)
// ============================================================================
export interface MaterialFilterDef {
  id: string;
  label: string;
  group: 'Woven & Breathable' | 'Knits & Wool' | 'Structured, Tech & Leather';
}

export const MATERIAL_FILTER_GROUPS: Array<MaterialFilterDef['group']> = [
  'Woven & Breathable',
  'Knits & Wool',
  'Structured, Tech & Leather',
];

export const MATERIAL_FILTER_DEFS: MaterialFilterDef[] = [
  // Woven & Breathable
  { id: 'cotton', label: 'Cotton & Supima', group: 'Woven & Breathable' },
  { id: 'oxford-poplin', label: 'Oxford & Poplin Cloth', group: 'Woven & Breathable' },
  { id: 'pique-mesh', label: 'Piqué & Knit Mesh', group: 'Woven & Breathable' },
  { id: 'linen', label: 'Linen & Flax', group: 'Woven & Breathable' },
  { id: 'silk', label: 'Silk', group: 'Woven & Breathable' },

  // Knits & Wool
  { id: 'cashmere', label: 'Cashmere', group: 'Knits & Wool' },
  { id: 'merino-wool', label: 'Merino & Fine Wool', group: 'Knits & Wool' },
  { id: 'donegal-tweed', label: 'Donegal & Wool Tweed', group: 'Knits & Wool' },
  { id: 'waffle-knit', label: 'Waffle & Thermal Knit', group: 'Knits & Wool' },
  { id: 'fleece-terry', label: 'Fleece & French Terry', group: 'Knits & Wool' },

  // Structured, Tech & Leather
  { id: 'performance-tech', label: 'Performance & Tech Stretch', group: 'Structured, Tech & Leather' },
  { id: 'chino-twill', label: 'Cotton Twill & Chino', group: 'Structured, Tech & Leather' },
  { id: 'denim-chambray', label: 'Denim & Chambray', group: 'Structured, Tech & Leather' },
  { id: 'corduroy', label: 'Corduroy', group: 'Structured, Tech & Leather' },
  { id: 'flannel', label: 'Flannel & Brushed Cotton', group: 'Structured, Tech & Leather' },
  { id: 'leather-suede', label: 'Leather, Suede & Woven', group: 'Structured, Tech & Leather' },
  { id: 'nylon-shell', label: 'Nylon, Swim & Weather Shell', group: 'Structured, Tech & Leather' },
];

export function inferItemMaterials(item: ClosetItem): string[] {
  const mat = (item.material || '').toLowerCase();
  const txt = `${mat} ${item.name} ${item.subcategory} ${item.notes ?? ''}`.toLowerCase();
  const out = new Set<string>();

  if (/linen|flax/.test(txt)) out.add('linen');
  if (/cashmere/.test(txt)) out.add('cashmere');
  if (/donegal|tweed|herringbone wool/.test(txt)) out.add('donegal-tweed');
  if (/merino|lambswool|\bwool\b|seawool/.test(txt)) out.add('merino-wool');
  if (/oxford|poplin|broadcloth|pinpoint/.test(txt)) out.add('oxford-poplin');
  if (/pique|piqué|mesh|knit sneaker|3d breathable/.test(txt)) out.add('pique-mesh');
  if (/waffle|thermal/.test(txt)) out.add('waffle-knit');
  if (/fleece|french terry|sweatshirt|hoodie/.test(txt) && item.category !== 'Outerwear') {
    out.add('fleece-terry');
  }
  if (
    /performance|dri-fit|quick-dry|warpstreme|stretch|polyester|spandex|elastane|technical|athletic/.test(
      txt,
    )
  ) {
    out.add('performance-tech');
  }
  if (/twill|chino|gabardine/.test(txt)) out.add('chino-twill');
  if (/denim|jean|selvedge|chambray/.test(txt)) out.add('denim-chambray');
  if (/corduroy/.test(txt)) out.add('corduroy');
  if (/flannel|brushed/.test(txt)) out.add('flannel');
  if (/silk|satin|grenadine|repp/.test(txt) || item.subcategory === 'Necktie' || item.subcategory === 'Bow Tie') {
    out.add('silk');
  }
  if (/leather|suede|calfskin|nubuck|braided/.test(txt)) out.add('leather-suede');
  if (/nylon|swim|trunk|ripstop|gore-tex|rain|waterproof|shell|down|quilted/.test(txt)) {
    out.add('nylon-shell');
  }
  if (/cotton|jersey|supima|pima/.test(txt)) out.add('cotton');

  if (out.size === 0) {
    const sub = item.subcategory.toLowerCase();
    if (sub.includes('t-shirt') || sub.includes('polo') || sub.includes('shirt')) out.add('cotton');
    else if (sub.includes('chino') || sub.includes('cap')) out.add('chino-twill');
    else if (sub.includes('belt') || sub.includes('watch')) out.add('leather-suede');
    else if (sub.includes('sweater')) out.add('merino-wool');
    else out.add('cotton');
  }

  return Array.from(out);
}

// ============================================================================
// 4. PATTERN (13 Detailed Patterns, Weaves & Motifs — Strictly Visual Pattern)
// ============================================================================
export interface PatternFilterDef {
  id: string;
  label: string;
  group: 'Solids & Weaves' | 'Stripes & Checks' | 'Prints & Motifs';
}

export const PATTERN_FILTER_GROUPS: Array<PatternFilterDef['group']> = [
  'Solids & Weaves',
  'Stripes & Checks',
  'Prints & Motifs',
];

export const PATTERN_FILTER_DEFS: PatternFilterDef[] = [
  // Solids & Weaves
  { id: 'solid', label: 'Solid', group: 'Solids & Weaves' },
  { id: 'heathered', label: 'Heathered, Marl & Fleck', group: 'Solids & Weaves' },
  { id: 'textured', label: 'Textured, Waffle & Cable', group: 'Solids & Weaves' },

  // Stripes & Checks
  { id: 'stripe', label: 'Stripes (Repp, Breton, Pinstripe)', group: 'Stripes & Checks' },
  { id: 'gingham', label: 'Gingham & Micro-Check', group: 'Stripes & Checks' },
  { id: 'tartan-plaid', label: 'Tartan & Plaid', group: 'Stripes & Checks' },
  { id: 'windowpane', label: 'Windowpane & Glen Check', group: 'Stripes & Checks' },
  { id: 'herringbone', label: 'Herringbone & Houndstooth', group: 'Stripes & Checks' },

  // Prints & Motifs
  { id: 'fair-isle', label: 'Fair Isle & Nordic', group: 'Prints & Motifs' },
  { id: 'critter-club', label: 'Critter, Emblem & Club Motif', group: 'Prints & Motifs' },
  { id: 'botanical-micro', label: 'Botanical, Tropical & Micro-Print', group: 'Prints & Motifs' },
  { id: 'graphic', label: 'Graphic & Souvenir Print', group: 'Prints & Motifs' },
  { id: 'colorblock', label: 'Colorblock', group: 'Prints & Motifs' },
];

export function inferItemPatterns(item: ClosetItem): string[] {
  const pat = item.pattern;
  const txt = `${item.name} ${item.subcategory} ${item.pattern} ${item.notes ?? ''}`.toLowerCase();
  const out = new Set<string>();

  if (pat === 'Solid' && !/gingham|tartan|plaid|stripe|graphic|print|fair isle/.test(txt)) {
    out.add('solid');
  }
  if (pat === 'Heathered / Donegal' || /heather|marl|donegal|fleck|melange/.test(txt)) {
    out.add('heathered');
  }
  if (pat === 'Waffle / Textured' || /waffle|cable|ribbed|pique|piqué|textured|corduroy/.test(txt)) {
    out.add('textured');
  }
  if (pat === 'Stripe' || /stripe|breton|repp|pinstripe|seersucker/.test(txt)) {
    out.add('stripe');
  }
  if (/gingham|micro-check|micro check|tattersall/.test(txt)) {
    out.add('gingham');
  }
  if (pat === 'Tartan' || /tartan|plaid|black watch|madras|buffalo check/.test(txt)) {
    out.add('tartan-plaid');
  }
  if (/windowpane|glen check|prince of wales|houndstooth/.test(txt)) {
    out.add('windowpane');
  }
  if (pat === 'Plaid / Check' && !out.has('gingham') && !out.has('tartan-plaid') && !out.has('windowpane')) {
    out.add('gingham');
  }
  if (pat === 'Herringbone' || /herringbone|houndstooth/.test(txt)) {
    out.add('herringbone');
  }
  if (/fair isle|nordic|ski jacquard/.test(txt)) {
    out.add('fair-isle');
  }
  if (/mallard|duck|\bdog\b|puppy|pineapple|parrot|embroidered|crest|emblem|polka|dot|paisley/.test(txt)) {
    out.add('critter-club');
  }
  if (pat === 'Micro-Print' || /floral|daisy|leaf|palm|lemon|umbrella|tropical|botanical|geometric|micro-print/.test(txt)) {
    out.add('botanical-micro');
  }
  if (pat === 'Graphic' || /graphic|liberty|mohonk|cotopaxi|books are magic|marathon|nyrr|surf|logo/.test(txt)) {
    out.add('graphic');
  }
  if (pat === 'Colorblock' || /colorblock|color-block|two-tone/.test(txt)) {
    out.add('colorblock');
  }

  if (out.size === 0) out.add('solid');
  return Array.from(out);
}

// ============================================================================
// 5. FORMALITY & STYLE (Formality + 20 Aesthetics + 15 Pairing Formulas)
// ============================================================================
export const FORMALITY_DEFS: Array<{ id: string; label: string }> = [
  { id: 'Casual', label: 'Casual' },
  { id: 'Smart Casual', label: 'Smart Casual' },
  { id: 'Business / Formal', label: 'Business & Formal' },
  { id: 'Active', label: 'Active & Golf' },
];

export function inferItemFormalities(item: ClosetItem): string[] {
  const out = new Set<string>();
  if (item.formality) out.add(item.formality);
  const txt = `${item.name} ${item.subcategory} ${item.category} ${item.notes ?? ''}`.toLowerCase();

  if (/running|dri-fit|athletic|gym|marathon|nyrr|workout|swim|golf/.test(txt)) {
    out.add('Active');
  }
  if (
    item.category === 'Tailoring & Formal' ||
    /blazer|suit|dress shirt|necktie|bow tie|pocket square/.test(txt)
  ) {
    out.add('Business / Formal');
    out.add('Smart Casual');
  }
  if (/oxford|chino|cashmere|merino|quarter-zip|polo|loafer/.test(txt)) {
    out.add('Smart Casual');
  }
  if (/t-shirt|tee|hoodie|shorts|jeans|sneaker|cap|beanie/.test(txt)) {
    out.add('Casual');
  }
  if (out.size === 0) out.add('Casual');
  return Array.from(out);
}

export { STYLE_DEFINITIONS, STYLE_GROUPS, COMBINATION_STYLE_DEFINITIONS };

// ============================================================================
// 6. WEATHER & CLOTHING WEIGHT + COVERAGE & LAYERS + OCCASION
// ============================================================================
export interface WeatherWeightDef {
  id: string;
  label: string;
  chipLabel: string;
  weatherSummary: string;
  clothingSummary: string;
}

export const SEASON_DEFS: WeatherWeightDef[] = [
  {
    id: 'warm',
    label: 'Warm Weather · Light Clothes',
    chipLabel: 'Warm Weather (Light Clothes)',
    weatherSummary: 'Hot or warm outside',
    clothingSummary: 'Breathable tees, polos, linen & shorts',
  },
  {
    id: 'mild',
    label: 'Mild Weather · Midweight',
    chipLabel: 'Mild Weather (Midweight)',
    weatherSummary: 'Comfortable / mild outside',
    clothingSummary: 'Everyday shirts, chinos & light layers',
  },
  {
    id: 'cold',
    label: 'Cold Weather · Warm Layers',
    chipLabel: 'Cold Weather (Warm Layers)',
    weatherSummary: 'Chilly or cold outside',
    clothingSummary: 'Sweaters, wool, flannel, corduroy & coats',
  },
  {
    id: 'year-round',
    label: 'All-Season Staples',
    chipLabel: 'All-Season Staples',
    weatherSummary: 'Any forecast',
    clothingSummary: 'Core year-round pieces',
  },
];

export type GarmentCueZone = 'top' | 'outer' | 'bottom' | 'dress';

export interface GarmentCueDef {
  id: GarmentCueId;
  label: string;
  group: 'Sleeve Length' | 'Outer Layers' | 'Bottoms & One-Pieces';
  zone: GarmentCueZone;
}

export const GARMENT_CUE_GROUPS: Array<GarmentCueDef['group']> = [
  'Sleeve Length',
  'Outer Layers',
  'Bottoms & One-Pieces',
];

export const GARMENT_CUE_DEFS: GarmentCueDef[] = [
  { id: 'short-sleeve', label: 'Short-Sleeve Top', group: 'Sleeve Length', zone: 'top' },
  { id: 'long-sleeve', label: 'Long-Sleeve Top', group: 'Sleeve Length', zone: 'top' },
  { id: 'sweater', label: 'Sweater / Knit', group: 'Outer Layers', zone: 'outer' },
  { id: 'jacket', label: 'Jacket / Blazer', group: 'Outer Layers', zone: 'outer' },
  { id: 'long-pants', label: 'Long Pants', group: 'Bottoms & One-Pieces', zone: 'bottom' },
  { id: 'shorts', label: 'Shorts', group: 'Bottoms & One-Pieces', zone: 'bottom' },
  { id: 'skirt', label: 'Skirt', group: 'Bottoms & One-Pieces', zone: 'bottom' },
  { id: 'dress', label: 'Dress / Jumpsuit', group: 'Bottoms & One-Pieces', zone: 'dress' },
];

export function inferItemGarmentCues(item: ClosetItem): GarmentCueId[] {
  const out = new Set<GarmentCueId>();
  const txt = `${item.subcategory} ${item.name} ${item.category}`.toLowerCase();
  const { familyId, subcategoryLabel } = classifyItemFamilyAndSub(item);

  if (familyId === 'dresses' && subcategoryLabel !== 'Swimsuits') {
    out.add('dress');
  }

  if (familyId === 'shirts') {
    const isShort =
      !txt.includes('long-sleeve') &&
      !txt.includes('long sleeve') &&
      (txt.includes('short-sleeve') ||
        txt.includes('short sleeve') ||
        txt.includes('polo') ||
        txt.includes('t-shirt') ||
        txt.includes('tee') ||
        txt.includes('tank') ||
        txt.includes('camisole') ||
        txt.includes('sleeveless'));
    const isLong =
      !((txt.includes('short-sleeve') || txt.includes('short sleeve')) && !txt.includes('long')) &&
      (txt.includes('long-sleeve') ||
        txt.includes('long sleeve') ||
        txt.includes('henley') ||
        txt.includes('oxford') ||
        txt.includes('dress shirt') ||
        txt.includes('button-down') ||
        txt.includes('casual shirt') ||
        txt.includes('flannel') ||
        txt.includes('linen shirt') ||
        txt.includes('chambray') ||
        (subcategoryLabel === 'Blouses' && !isShort));
    if (isShort) out.add('short-sleeve');
    if (isLong) out.add('long-sleeve');
  }

  if (
    (familyId === 'knits' ||
      item.category === 'Sweaters & Knits' ||
      /sweater|crewneck|quarter-zip|half-zip|cardigan|hoodie|sweatshirt|seawool|cashmere|merino|donegal/.test(
        txt,
      )) &&
    !/blazer|suit|sport coat|parka|topcoat/.test(txt)
  ) {
    out.add('sweater');
  }

  if (
    familyId === 'jackets-tailoring' ||
    item.category === 'Outerwear' ||
    item.category === 'Tailoring & Formal' ||
    /blazer|suit|sport coat|jacket|coat|parka|vest|overshirt|chore/.test(txt)
  ) {
    out.add('jacket');
  }

  if (familyId === 'bottoms') {
    if (subcategoryLabel === 'Skirts' || /\bskirt\b/.test(txt)) {
      out.add('skirt');
    } else if (
      subcategoryLabel === 'Shorts' ||
      subcategoryLabel === 'Swim Trunks' ||
      /\bshorts\b|swim|trunk/.test(txt)
    ) {
      out.add('shorts');
    } else {
      out.add('long-pants');
    }
  }

  return Array.from(out);
}

function familyIdToGarmentCueZone(familyId?: string): GarmentCueZone | null {
  if (familyId === 'shirts') return 'top';
  if (familyId === 'knits' || familyId === 'jackets-tailoring') return 'outer';
  if (familyId === 'bottoms') return 'bottom';
  if (familyId === 'dresses') return 'dress';
  return null;
}

export const OCCASION_DEFS: Array<{ id: string; label: string }> = [
  { id: 'Work', label: 'Work & Office' },
  { id: 'Weekend', label: 'Weekend & Casual' },
  { id: 'Date Night', label: 'Date Night & Dinner' },
  { id: 'Golf', label: 'Golf & Country Club' },
  { id: 'Bellport', label: 'Coastal, Bellport & Resort' },
];

export function inferItemSeasons(item: ClosetItem): string[] {
  const out = new Set<string>();
  const s = (item.season || '').toLowerCase();
  const txt = `${item.name} ${item.subcategory} ${item.material} ${item.notes ?? ''}`.toLowerCase();

  if (s.includes('spring') || s.includes('summer') || /shorts|swim|linen|short-sleeve|sunglass|sandal|slide/.test(txt)) {
    out.add('warm');
  }
  if (s.includes('fall') || s.includes('winter') || /coat|sweater|cashmere|flannel|corduroy|fair isle|scarf|beanie|glove|tweed/.test(txt)) {
    out.add('cold');
  }
  if (s.includes('year-round') || /oxford|chino|jeans|t-shirt|polo|blazer|quarter-zip|sneaker|hoodie/.test(txt)) {
    out.add('mild');
    out.add('year-round');
  }
  if (out.size === 0) out.add('year-round');
  return Array.from(out);
}

export function inferItemOccasions(item: ClosetItem): string[] {
  const out = new Set<string>();
  const txt = `${item.name} ${item.subcategory} ${item.category} ${item.material} ${item.notes ?? ''}`.toLowerCase();
  const styles = inferItemStyles(item);

  if (
    item.category === 'Tailoring & Formal' ||
    /oxford|dress shirt|chino|blazer|suit|necktie|belt|watch/.test(txt)
  ) {
    out.add('Work');
  }
  if (
    styles.includes('country-club') ||
    /polo|quarter-zip|chino|shorts|cap|performance|golf|holderness|peter millar|macade/.test(txt)
  ) {
    out.add('Golf');
  }
  if (
    styles.includes('coastal') ||
    styles.includes('resort') ||
    styles.includes('coastal-surf') ||
    /linen|swim|shorts|short-sleeve|sunglass|bracelet|slide|sandal|polo|tee/.test(txt)
  ) {
    out.add('Bellport');
  }
  if (
    /blazer|cashmere|donegal|merino|dress shirt|oxford|jeans|chino|watch|bow tie|loafer/.test(txt)
  ) {
    out.add('Date Night');
  }
  if (!/suit|bow tie|tuxedo/.test(txt)) {
    out.add('Weekend');
  }
  return Array.from(out);
}

// ============================================================================
// UNIFIED ITEM & OUTFIT MATCHERS (100% Standardized Across All 4 Tabs!)
// ============================================================================
export function itemMatchesUnifiedFilters(
  item: ClosetItem,
  filters: UnifiedFilterState,
  palette: OwnerColorPalette,
  anchorColorBuckets: string[] = [],
  options?: { ignoreItemCategory?: boolean; activeCategoryFamilyId?: string },
): boolean {
  // 1. Clothing Item
  if (!options?.ignoreItemCategory) {
    if (filters.itemFamilies.length > 0 || filters.itemSubcategories.length > 0) {
      const { familyId, subcategoryLabel } = classifyItemFamilyAndSub(item);
      const famOk =
        filters.itemFamilies.length > 0 && filters.itemFamilies.includes(familyId);
      const subOk =
        filters.itemSubcategories.length > 0 &&
        filters.itemSubcategories.includes(subcategoryLabel);
      if (filters.itemSubcategories.length > 0) {
        const subFamilyIds = new Set(
          filters.itemSubcategories
            .map((sub) => ITEM_FAMILY_DEFS.find((f) => f.subcategories.includes(sub))?.id)
            .filter(Boolean),
        );
        const standaloneFamilies = filters.itemFamilies.filter((fid) => !subFamilyIds.has(fid));
        if (!subOk && !standaloneFamilies.includes(familyId)) return false;
      } else if (!famOk) {
        return false;
      }
    }
  }

  // 1b. Coverage & Layers (garmentCues)
  if (filters.garmentCues.length > 0) {
    const itemCues = inferItemGarmentCues(item);
    const scopedFam =
      options?.activeCategoryFamilyId ??
      (filters.itemFamilies.length === 1 ? filters.itemFamilies[0] : undefined);
    if (scopedFam) {
      const targetZone = familyIdToGarmentCueZone(scopedFam);
      if (targetZone) {
        const relevantSelectedCues = filters.garmentCues.filter(
          (cid) => GARMENT_CUE_DEFS.find((d) => d.id === cid)?.zone === targetZone,
        );
        if (
          relevantSelectedCues.length > 0 &&
          !relevantSelectedCues.some((c) => itemCues.includes(c))
        ) {
          return false;
        }
      }
    } else if (!filters.garmentCues.some((c) => itemCues.includes(c))) {
      return false;
    }
  }

  // 2. Color
  if (filters.bestColorsOnly) {
    const pm = matchItemToPalette(item, palette);
    if (!pm || !pm.isStrongMatch) return false;
  }
  const itemShades = inferItemColorShades(item);
  if (filters.neutralOnly && !itemShades.some((s) => NEUTRAL_SHADE_IDS.has(s))) {
    return false;
  }
  if (!shadesMatchColorSelection(itemShades, filters)) {
    return false;
  }

  // 3. Material
  if (filters.materials.length > 0) {
    const itemMats = inferItemMaterials(item);
    if (!filters.materials.some((m) => itemMats.includes(m))) return false;
  }

  // 4. Pattern
  if (filters.patterns.length > 0) {
    const itemPats = inferItemPatterns(item);
    if (!filters.patterns.some((p) => itemPats.includes(p))) return false;
  }

  // 5. Style (Formality + Aesthetic + Pairing Formula)
  if (filters.formalities.length > 0) {
    const itemForms = inferItemFormalities(item);
    if (!filters.formalities.some((fm) => itemForms.includes(fm))) return false;
  }
  if (filters.styles.length > 0) {
    const itemStyles = inferItemStyles(item);
    if (!filters.styles.some((st) => itemStyles.includes(st))) return false;
  }
  if (filters.combos.length > 0) {
    const effectiveAnchors =
      anchorColorBuckets.length > 0 ? anchorColorBuckets : getSelectedColorAnchorBuckets(filters);
    if (
      !filters.combos.some((cb) =>
        itemMatchesCombinationStyleInCloset(item, cb, effectiveAnchors),
      )
    ) {
      return false;
    }
  }

  // 6. Weather & Occasion
  if (filters.seasons.length > 0) {
    const itemSeasons = inferItemSeasons(item);
    if (!filters.seasons.some((sn) => itemSeasons.includes(sn))) return false;
  }
  if (filters.occasions.length > 0) {
    const itemOccs = inferItemOccasions(item);
    if (!filters.occasions.some((oc) => itemOccs.includes(oc))) return false;
  }

  // 7. Brand
  if (filters.brands.length > 0) {
    const brand = item.designer && item.designer !== 'Unknown' ? item.designer : 'Unbranded';
    if (!filters.brands.includes(brand)) return false;
  }

  return true;
}

export function outfitMatchesUnifiedFilters(
  pieces: ClosetItem[],
  filters: UnifiedFilterState,
  palette: OwnerColorPalette,
  meta?: { weather?: 'Warm' | 'Mild' | 'Cold'; formality?: string; occasion?: string },
): boolean {
  if (pieces.length === 0 && !isUnifiedFilterEmpty(filters)) return false;

  // 1. Clothing Item: outfit contains at least one piece matching selected family/sub-item
  if (filters.itemFamilies.length > 0 || filters.itemSubcategories.length > 0) {
    const anyPieceMatchesItem = pieces.some((p) =>
      itemMatchesUnifiedFilters(
        p,
        { ...EMPTY_UNIFIED_FILTERS, itemFamilies: filters.itemFamilies, itemSubcategories: filters.itemSubcategories },
        palette,
      ),
    );
    if (!anyPieceMatchesItem) return false;
  }

  // 1b. Coverage & Layers: outfit satisfies each selected zone
  if (filters.garmentCues.length > 0) {
    const byZone = new Map<GarmentCueZone, GarmentCueId[]>();
    for (const cid of filters.garmentCues) {
      const def = GARMENT_CUE_DEFS.find((d) => d.id === cid);
      if (!def) continue;
      const arr = byZone.get(def.zone) ?? [];
      arr.push(cid);
      byZone.set(def.zone, arr);
    }
    for (const zoneCues of byZone.values()) {
      const zoneMatched = pieces.some((p) => {
        const pc = inferItemGarmentCues(p);
        return zoneCues.some((c) => pc.includes(c));
      });
      if (!zoneMatched) return false;
    }
  }

  // 2. Color
  if (filters.bestColorsOnly) {
    const strongCount = pieces.filter((p) => matchItemToPalette(p, palette)?.isStrongMatch).length;
    if (strongCount === 0) return false;
  }
  if (filters.neutralOnly) {
    const allNeutral = pieces.every((p) =>
      inferItemColorShades(p).some((s) => NEUTRAL_SHADE_IDS.has(s)),
    );
    if (!allNeutral) return false;
  }
  if (filters.colorFamilies.length > 0 || filters.colorShades.length > 0) {
    const hasColorMatch = pieces.some((p) =>
      shadesMatchColorSelection(inferItemColorShades(p), filters),
    );
    if (!hasColorMatch) return false;
  }

  // 3. Material
  if (filters.materials.length > 0) {
    const hasMat = pieces.some((p) => {
      const ms = inferItemMaterials(p);
      return filters.materials.some((m) => ms.includes(m));
    });
    if (!hasMat) return false;
  }

  // 4. Pattern
  if (filters.patterns.length > 0) {
    const hasPat = pieces.some((p) => {
      const ps = inferItemPatterns(p);
      return filters.patterns.some((pt) => ps.includes(pt));
    });
    if (!hasPat) return false;
  }

  // 5. Style
  if (filters.formalities.length > 0) {
    const metaFormMatch =
      meta?.formality &&
      filters.formalities.some(
        (fm) =>
          fm.toLowerCase() === meta.formality!.toLowerCase() ||
          (fm === 'Business / Formal' && meta.formality === 'Formal'),
      );
    const pieceFormMatch = pieces.some((p) =>
      filters.formalities.some((fm) => inferItemFormalities(p).includes(fm)),
    );
    if (!metaFormMatch && !pieceFormMatch) return false;
  }
  if (filters.styles.length > 0) {
    if (!filters.styles.some((st) => outfitMatchesStyle(pieces, st))) return false;
  }
  if (filters.combos.length > 0) {
    if (!filters.combos.some((cb) => outfitMatchesCombinationStyle(pieces, cb))) return false;
  }

  // 6. Weather & Occasion
  if (filters.seasons.length > 0) {
    const metaWeatherMap: Record<string, string> = {
      Warm: 'warm',
      Mild: 'mild',
      Cold: 'cold',
    };
    const mappedWx = meta?.weather ? metaWeatherMap[meta.weather] : undefined;
    const wxOk = mappedWx ? filters.seasons.includes(mappedWx) : false;
    const pieceSeasonOk =
      !mappedWx &&
      pieces.some((p) => filters.seasons.some((sn) => inferItemSeasons(p).includes(sn)));
    if (!wxOk && !pieceSeasonOk) return false;
  }
  if (filters.occasions.length > 0) {
    const metaOccOk = meta?.occasion ? filters.occasions.includes(meta.occasion) : false;
    const pieceOccOk =
      !meta?.occasion &&
      pieces.some((p) => filters.occasions.some((oc) => inferItemOccasions(p).includes(oc)));
    if (!metaOccOk && !pieceOccOk) return false;
  }

  // 7. Brand
  if (filters.brands.length > 0) {
    const hasBrand = pieces.some((p) => {
      const b = p.designer && p.designer !== 'Unknown' ? p.designer : 'Unbranded';
      return filters.brands.includes(b);
    });
    if (!hasBrand) return false;
  }

  return true;
}

// ============================================================================
// HUMAN-READABLE ACTIVE CHIP DESCRIPTORS (for Clear/Remove Pill Strip)
// ============================================================================
export interface ActiveFilterChip {
  key: string;
  category: string;
  label: string;
  hex?: string;
  remove: (prev: UnifiedFilterState) => UnifiedFilterState;
}

export function getActiveFilterChips(
  filters: UnifiedFilterState,
  options?: { hideItemChips?: boolean },
): ActiveFilterChip[] {
  const chips: ActiveFilterChip[] = [];

  if (!options?.hideItemChips) {
    for (const fid of filters.itemFamilies) {
      const def = ITEM_FAMILY_DEFS.find((d) => d.id === fid);
      chips.push({
        key: `fam:${fid}`,
        category: 'Item',
        label: def?.label ?? fid,
        remove: (prev) => ({
          ...prev,
          itemFamilies: prev.itemFamilies.filter((x) => x !== fid),
        }),
      });
    }
    for (const sub of filters.itemSubcategories) {
      chips.push({
        key: `sub:${sub}`,
        category: 'Item',
        label: sub,
        remove: (prev) => ({
          ...prev,
          itemSubcategories: prev.itemSubcategories.filter((x) => x !== sub),
        }),
      });
    }
  }

  if (filters.bestColorsOnly) {
    chips.push({
      key: 'color:best',
      category: 'Color',
      label: '★ Your Colors',
      remove: (prev) => ({ ...prev, bestColorsOnly: false }),
    });
  }
  if (filters.neutralOnly) {
    chips.push({
      key: 'color:neutral',
      category: 'Color',
      label: 'Neutral Staples',
      remove: (prev) => ({ ...prev, neutralOnly: false }),
    });
  }
  for (const fid of filters.colorFamilies) {
    const fam = COLOR_FAMILY_DEFS.find((c) => c.id === fid);
    const childSet = new Set(fam?.shadeIds ?? []);
    chips.push({
      key: `colorfam:${fid}`,
      category: 'Color',
      label: fam?.label ?? fid,
      hex: fam?.swatch ?? fam?.defaultHex,
      remove: (prev) => ({
        ...prev,
        colorFamilies: prev.colorFamilies.filter((x) => x !== fid),
        colorShades: prev.colorShades.filter((s) => !childSet.has(s)),
      }),
    });
  }
  for (const shId of filters.colorShades) {
    const def = COLOR_SHADE_DEFS.find((c) => c.id === shId);
    chips.push({
      key: `shade:${shId}`,
      category: 'Shade',
      label: def?.label ?? shId,
      hex: def?.swatch ?? def?.hex,
      remove: (prev) => ({
        ...prev,
        colorShades: prev.colorShades.filter((x) => x !== shId),
      }),
    });
  }

  for (const fm of filters.formalities) {
    const def = FORMALITY_DEFS.find((f) => f.id === fm);
    chips.push({
      key: `form:${fm}`,
      category: 'Formality',
      label: def?.label ?? fm,
      remove: (prev) => ({
        ...prev,
        formalities: prev.formalities.filter((x) => x !== fm),
      }),
    });
  }

  for (const snId of filters.seasons) {
    const def = SEASON_DEFS.find((s) => s.id === snId);
    chips.push({
      key: `season:${snId}`,
      category: 'Weather',
      label: def?.chipLabel ?? def?.label ?? snId,
      remove: (prev) => ({
        ...prev,
        seasons: prev.seasons.filter((x) => x !== snId),
      }),
    });
  }

  for (const cueId of filters.garmentCues) {
    const def = GARMENT_CUE_DEFS.find((g) => g.id === cueId);
    chips.push({
      key: `cue:${cueId}`,
      category: 'Coverage',
      label: def?.label ?? cueId,
      remove: (prev) => ({
        ...prev,
        garmentCues: prev.garmentCues.filter((x) => x !== cueId),
      }),
    });
  }

  for (const matId of filters.materials) {
    const def = MATERIAL_FILTER_DEFS.find((m) => m.id === matId);
    chips.push({
      key: `mat:${matId}`,
      category: 'Material',
      label: def?.label ?? matId,
      remove: (prev) => ({
        ...prev,
        materials: prev.materials.filter((x) => x !== matId),
      }),
    });
  }

  for (const patId of filters.patterns) {
    const def = PATTERN_FILTER_DEFS.find((p) => p.id === patId);
    chips.push({
      key: `pat:${patId}`,
      category: 'Pattern',
      label: def?.label ?? patId,
      remove: (prev) => ({
        ...prev,
        patterns: prev.patterns.filter((x) => x !== patId),
      }),
    });
  }

  for (const stId of filters.styles) {
    const def = STYLE_DEFINITIONS.find((s) => s.id === stId);
    chips.push({
      key: `style:${stId}`,
      category: 'Style',
      label: def?.label ?? stId,
      remove: (prev) => ({
        ...prev,
        styles: prev.styles.filter((x) => x !== stId),
      }),
    });
  }
  for (const cbId of filters.combos) {
    const def = COMBINATION_STYLE_DEFINITIONS.find((c) => c.id === cbId);
    chips.push({
      key: `combo:${cbId}`,
      category: 'Pairing',
      label: def?.shortLabel ?? cbId,
      remove: (prev) => ({
        ...prev,
        combos: prev.combos.filter((x) => x !== cbId),
      }),
    });
  }

  for (const ocId of filters.occasions) {
    const def = OCCASION_DEFS.find((o) => o.id === ocId);
    chips.push({
      key: `occ:${ocId}`,
      category: 'Occasion',
      label: def?.label ?? ocId,
      remove: (prev) => ({
        ...prev,
        occasions: prev.occasions.filter((x) => x !== ocId),
      }),
    });
  }

  for (const br of filters.brands) {
    chips.push({
      key: `brand:${br}`,
      category: 'Brand',
      label: br,
      remove: (prev) => ({
        ...prev,
        brands: prev.brands.filter((x) => x !== br),
      }),
    });
  }

  return chips;
}

// ============================================================================
// DEFAULT HIERARCHICAL ORDERING: CATEGORY -> SUBCATEGORY -> COLOR
// ============================================================================

const COLOR_SHADE_SORT_RANK: Record<string, number> = {
  white: 1,
  cream: 2,
  'light-grey': 3,
  charcoal: 4,
  black: 5,
  navy: 6,
  'sky-blue': 7,
  'royal-blue': 8,
  'teal-slate': 9,
  'olive-sage': 10,
  'forest-green': 11,
  'tan-camel': 12,
  'camel-cognac': 13,
  'brown-cognac': 14,
  burgundy: 15,
  'true-red': 16,
  'blush-rose': 17,
  'coral-pink': 18,
  'rust-gold': 19,
  'yellow-gold': 20,
  'lavender-mauve': 21,
  'plum-purple': 22,
  multi: 23,
};

function hexLuma(hex: string): number {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#606875';
  const r = parseInt(clean.slice(1, 3), 16);
  const g = parseInt(clean.slice(3, 5), 16);
  const b = parseInt(clean.slice(5, 7), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

export function getPrimaryColorRank(item: ClosetItem): number {
  const shades = inferItemColorShades(item);
  let best = 99;
  for (const sh of shades) {
    const r = COLOR_SHADE_SORT_RANK[sh] ?? 99;
    if (r < best) best = r;
  }
  return best;
}

export function compareItemsByColor(a: ClosetItem, b: ClosetItem): number {
  const ra = getPrimaryColorRank(a);
  const rb = getPrimaryColorRank(b);
  if (ra !== rb) return ra - rb;
  const colCmp = (a.color || '').localeCompare(b.color || '');
  if (colCmp !== 0) return colCmp;
  const lumDiff = hexLuma(b.colorHex) - hexLuma(a.colorHex);
  if (Math.abs(lumDiff) > 4) return lumDiff;
  return a.name.localeCompare(b.name);
}

export interface SubcategoryColorGroup {
  subcategory: string;
  slot: TryOnSlotKey | null;
  items: ClosetItem[];
}

export interface CategoryHierarchyGroup {
  familyId: string;
  categoryLabel: string;
  totalCount: number;
  subcategories: SubcategoryColorGroup[];
}

export function groupItemsByCategorySubcategoryColor(
  items: ClosetItem[],
): CategoryHierarchyGroup[] {
  const byFam = new Map<string, Map<string, { slot: TryOnSlotKey | null; list: ClosetItem[] }>>();

  for (const it of items) {
    const { familyId, subcategoryLabel, slot } = classifyItemFamilyAndSub(it);
    let subMap = byFam.get(familyId);
    if (!subMap) {
      subMap = new Map();
      byFam.set(familyId, subMap);
    }
    let entry = subMap.get(subcategoryLabel);
    if (!entry) {
      entry = { slot, list: [] };
      subMap.set(subcategoryLabel, entry);
    }
    entry.list.push(it);
  }

  const groups: CategoryHierarchyGroup[] = [];

  for (const fam of ITEM_FAMILY_DEFS) {
    const subMap = byFam.get(fam.id);
    if (!subMap || subMap.size === 0) continue;

    const orderedSubNames = Array.from(subMap.keys()).sort((a, b) => {
      const ia = fam.subcategories.indexOf(a);
      const ib = fam.subcategories.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });

    const subcategories: SubcategoryColorGroup[] = [];
    let totalCount = 0;

    for (const subName of orderedSubNames) {
      const entry = subMap.get(subName)!;
      const sorted = [...entry.list].sort(compareItemsByColor);
      if (sorted.length > 0) {
        subcategories.push({
          subcategory: subName,
          slot: entry.slot ?? subLabelToTryOnSlot(subName) ?? fam.defaultSlot,
          items: sorted,
        });
        totalCount += sorted.length;
      }
    }

    if (subcategories.length > 0) {
      groups.push({
        familyId: fam.id,
        categoryLabel: fam.label,
        totalCount,
        subcategories,
      });
    }
  }

  return groups;
}

const CANONICAL_SIGNATURE_SLOTS: TryOnSlotKey[] = [
  'top',
  'outer',
  'bottom',
  'shoes',
  'belt',
  'watch',
  'eyewear',
  'neckwear',
  'hat',
];

export function computeOutfitSignature(slots: Partial<Record<string, string | null>>): string {
  return CANONICAL_SIGNATURE_SLOTS.map((k) => `${k}:${slots[k] ?? '-'}`).join('|');
}

