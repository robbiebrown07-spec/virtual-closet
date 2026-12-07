import type { ClosetItem, OwnerId } from '../types';

export type ColorRating = 'best' | 'avoid' | 'neutral';

export interface PaletteSwatch {
  id: string;
  name: string;
  hex: string;
}

export interface PaletteGroup {
  id: string;
  title: string;
  subtitle?: string;
  swatches: PaletteSwatch[];
}

export interface SpectrumSquare {
  id: string;
  name: string;
  hex: string;
  family: string;
  robbie: ColorRating;
  briar: ColorRating;
}

export interface OwnerColorPalette {
  owner?: OwnerId;
  headline: string;
  lede: string;
  groups: PaletteGroup[];
  /** Optional custom overrides keyed by SpectrumSquare.id */
  spectrumOverrides?: Record<string, ColorRating>;
}

/**
 * 72-shade full clothing color spectrum arranged smoothly across color families
 * from light to deep so the user can view all possible colors as compact squares
 * with green borders on Best Colors and red borders on Worst / Avoid Colors.
 */
export const ALL_SPECTRUM_SQUARES: SpectrumSquare[] = [
  // Row 1: Whites, Creams & Tans (9)
  { id: 'stark-white', name: 'Optic Stark White', hex: '#ffffff', family: 'Whites & Neutrals', robbie: 'avoid', briar: 'avoid' },
  { id: 'ivory', name: 'Soft Ivory', hex: '#f7f4eb', family: 'Whites & Neutrals', robbie: 'neutral', briar: 'best' },
  { id: 'cream', name: 'Cream', hex: '#f0ece1', family: 'Whites & Neutrals', robbie: 'best', briar: 'best' },
  { id: 'oatmeal', name: 'Oatmeal', hex: '#dcd2c0', family: 'Whites & Neutrals', robbie: 'best', briar: 'best' },
  { id: 'sand', name: 'Warm Sand', hex: '#d5c6b0', family: 'Whites & Neutrals', robbie: 'neutral', briar: 'best' },
  { id: 'khaki', name: 'Khaki', hex: '#c3b091', family: 'Whites & Neutrals', robbie: 'neutral', briar: 'neutral' },
  { id: 'camel', name: 'Camel', hex: '#a5825d', family: 'Whites & Neutrals', robbie: 'best', briar: 'neutral' },
  { id: 'taupe', name: 'Taupe', hex: '#867a6c', family: 'Whites & Neutrals', robbie: 'best', briar: 'neutral' },
  { id: 'espresso', name: 'Espresso Brown', hex: '#433228', family: 'Whites & Neutrals', robbie: 'neutral', briar: 'best' },

  // Row 2: Greys & Blacks (9)
  { id: 'icy-silver', name: 'Icy Silver', hex: '#e3e8ee', family: 'Greys & Blacks', robbie: 'avoid', briar: 'avoid' },
  { id: 'light-grey', name: 'Light Heather Grey', hex: '#c8ccd0', family: 'Greys & Blacks', robbie: 'neutral', briar: 'neutral' },
  { id: 'cool-grey', name: 'Cool Ash Grey', hex: '#9ea5ae', family: 'Greys & Blacks', robbie: 'neutral', briar: 'neutral' },
  { id: 'warm-gray', name: 'Warm Gray', hex: '#807e77', family: 'Greys & Blacks', robbie: 'best', briar: 'best' },
  { id: 'pewter', name: 'Pewter', hex: '#64686d', family: 'Greys & Blacks', robbie: 'neutral', briar: 'neutral' },
  { id: 'slate-grey', name: 'Slate Grey', hex: '#4f565e', family: 'Greys & Blacks', robbie: 'neutral', briar: 'neutral' },
  { id: 'charcoal', name: 'Charcoal', hex: '#3d3f40', family: 'Greys & Blacks', robbie: 'best', briar: 'best' },
  { id: 'off-black', name: 'Washed Black', hex: '#26282a', family: 'Greys & Blacks', robbie: 'neutral', briar: 'neutral' },
  { id: 'jet-black', name: 'Stark Jet Black', hex: '#0d0d0f', family: 'Greys & Blacks', robbie: 'avoid', briar: 'avoid' },

  // Row 3: Greens & Olives (9)
  { id: 'neon-lime', name: 'Highlighter Lime', hex: '#a8ff1a', family: 'Greens', robbie: 'avoid', briar: 'avoid' },
  { id: 'electric-green', name: 'Neon Kelly Green', hex: '#18d249', family: 'Greens', robbie: 'avoid', briar: 'avoid' },
  { id: 'icy-mint', name: 'Icy Pastel Mint', hex: '#c4f5e2', family: 'Greens', robbie: 'avoid', briar: 'neutral' },
  { id: 'sage', name: 'Sage', hex: '#859982', family: 'Greens', robbie: 'best', briar: 'best' },
  { id: 'eucalyptus', name: 'Eucalyptus', hex: '#6a877c', family: 'Greens', robbie: 'best', briar: 'best' },
  { id: 'olive', name: 'Olive', hex: '#5c603d', family: 'Greens', robbie: 'best', briar: 'best' },
  { id: 'moss', name: 'Moss', hex: '#5b6244', family: 'Greens', robbie: 'best', briar: 'neutral' },
  { id: 'hunter', name: 'Hunter Green', hex: '#2f523b', family: 'Greens', robbie: 'neutral', briar: 'neutral' },
  { id: 'forest-green', name: 'Forest Green', hex: '#244232', family: 'Greens', robbie: 'best', briar: 'best' },

  // Row 4: Teals & Light-to-Mid Blues (9)
  { id: 'electric-cyan', name: 'Electric Cyan', hex: '#00e1ff', family: 'Blues & Teals', robbie: 'avoid', briar: 'avoid' },
  { id: 'baby-blue', name: 'Pastel Baby Blue', hex: '#bce0fd', family: 'Blues & Teals', robbie: 'avoid', briar: 'neutral' },
  { id: 'sky-blue', name: 'Oxford Sky Blue', hex: '#8db3d8', family: 'Blues & Teals', robbie: 'neutral', briar: 'best' },
  { id: 'chambray', name: 'Chambray Blue', hex: '#6c8ead', family: 'Blues & Teals', robbie: 'neutral', briar: 'best' },
  { id: 'slate-blue', name: 'Slate Blue', hex: '#586978', family: 'Blues & Teals', robbie: 'best', briar: 'best' },
  { id: 'denim', name: 'Denim Blue', hex: '#3d556e', family: 'Blues & Teals', robbie: 'best', briar: 'neutral' },
  { id: 'petrol-blue', name: 'Petrol Blue', hex: '#164b60', family: 'Blues & Teals', robbie: 'best', briar: 'best' },
  { id: 'deep-teal', name: 'Deep Teal', hex: '#133e46', family: 'Blues & Teals', robbie: 'best', briar: 'best' },
  { id: 'sea-teal', name: 'Coastal Teal', hex: '#2d6e73', family: 'Blues & Teals', robbie: 'neutral', briar: 'best' },

  // Row 5: Deep Blues & Navies (9)
  { id: 'electric-royal', name: 'Electric Cobalt', hex: '#1442ff', family: 'Blues & Teals', robbie: 'avoid', briar: 'avoid' },
  { id: 'royal-blue', name: 'Bright Royal Blue', hex: '#2556b8', family: 'Blues & Teals', robbie: 'neutral', briar: 'neutral' },
  { id: 'french-blue', name: 'French Blue', hex: '#46688f', family: 'Blues & Teals', robbie: 'neutral', briar: 'best' },
  { id: 'indigo', name: 'Raw Indigo', hex: '#283856', family: 'Blues & Teals', robbie: 'neutral', briar: 'neutral' },
  { id: 'navy', name: 'Navy', hex: '#1b2a40', family: 'Blues & Teals', robbie: 'best', briar: 'best' },
  { id: 'midnight', name: 'Midnight Navy', hex: '#141e30', family: 'Blues & Teals', robbie: 'neutral', briar: 'best' },
  { id: 'steel-navy', name: 'Muted Steel Navy', hex: '#324254', family: 'Blues & Teals', robbie: 'neutral', briar: 'neutral' },
  { id: 'dusty-blue', name: 'Dusty Blue', hex: '#73899c', family: 'Blues & Teals', robbie: 'neutral', briar: 'best' },
  { id: 'ice-aqua', name: 'Neon Aqua', hex: '#5affea', family: 'Blues & Teals', robbie: 'avoid', briar: 'avoid' },

  // Row 6: Yellows, Golds & Oranges (9)
  { id: 'highlighter-yellow', name: 'Neon Yellow', hex: '#f8ff14', family: 'Yellows & Oranges', robbie: 'avoid', briar: 'avoid' },
  { id: 'canary-yellow', name: 'Bright Canary', hex: '#ffdf2b', family: 'Yellows & Oranges', robbie: 'avoid', briar: 'avoid' },
  { id: 'pastel-lemon', name: 'Icy Lemon', hex: '#fff7b2', family: 'Yellows & Oranges', robbie: 'avoid', briar: 'neutral' },
  { id: 'ochre', name: 'Warm Ochre', hex: '#c49133', family: 'Yellows & Oranges', robbie: 'neutral', briar: 'neutral' },
  { id: 'mustard', name: 'Muted Mustard', hex: '#b58428', family: 'Yellows & Oranges', robbie: 'neutral', briar: 'neutral' },
  { id: 'amber-brown', name: 'Cognac / Amber', hex: '#9c5b2b', family: 'Yellows & Oranges', robbie: 'neutral', briar: 'neutral' },
  { id: 'safety-orange', name: 'Safety Neon Orange', hex: '#ff5d00', family: 'Yellows & Oranges', robbie: 'avoid', briar: 'avoid' },
  { id: 'terracotta', name: 'Terracotta', hex: '#c2613d', family: 'Reds & Oranges', robbie: 'best', briar: 'best' },
  { id: 'rust', name: 'Rust', hex: '#a94b27', family: 'Reds & Oranges', robbie: 'best', briar: 'neutral' },

  // Row 7: Reds, Corals & Pinks (9)
  { id: 'neon-coral', name: 'Neon Coral', hex: '#ff5263', family: 'Reds & Oranges', robbie: 'avoid', briar: 'avoid' },
  { id: 'firetruck-red', name: 'Bright Scarlet Red', hex: '#ef1a1a', family: 'Reds & Oranges', robbie: 'avoid', briar: 'avoid' },
  { id: 'bubblegum-pink', name: 'Bubblegum Pink', hex: '#ff85c2', family: 'Reds & Oranges', robbie: 'avoid', briar: 'avoid' },
  { id: 'icy-pink', name: 'Icy Baby Pink', hex: '#ffd6e8', family: 'Reds & Oranges', robbie: 'avoid', briar: 'neutral' },
  { id: 'dusty-rose', name: 'Dusty Rose', hex: '#b87b7c', family: 'Reds & Oranges', robbie: 'neutral', briar: 'best' },
  { id: 'salmon-clay', name: 'Muted Clay', hex: '#b86c58', family: 'Reds & Oranges', robbie: 'neutral', briar: 'best' },
  { id: 'brick', name: 'Brick', hex: '#8d3b27', family: 'Reds & Oranges', robbie: 'best', briar: 'neutral' },
  { id: 'oxblood', name: 'Oxblood', hex: '#642224', family: 'Reds & Oranges', robbie: 'best', briar: 'best' },
  { id: 'burgundy', name: 'Burgundy', hex: '#581f22', family: 'Reds & Oranges', robbie: 'best', briar: 'best' },

  // Row 8: Purples, Plums & Berries (9)
  { id: 'hot-magenta', name: 'Hot Magenta', hex: '#f500a3', family: 'Purples', robbie: 'avoid', briar: 'avoid' },
  { id: 'bright-violet', name: 'Electric Violet', hex: '#8c1eff', family: 'Purples', robbie: 'avoid', briar: 'avoid' },
  { id: 'pastel-lavender', name: 'Icy Lavender', hex: '#decbff', family: 'Purples', robbie: 'avoid', briar: 'neutral' },
  { id: 'mauve', name: 'Muted Mauve', hex: '#967182', family: 'Purples', robbie: 'neutral', briar: 'best' },
  { id: 'muted-wine', name: 'Muted Wine', hex: '#6b3c4b', family: 'Purples', robbie: 'best', briar: 'best' },
  { id: 'plum', name: 'Plum', hex: '#5d3549', family: 'Purples', robbie: 'best', briar: 'best' },
  { id: 'aubergine', name: 'Aubergine', hex: '#472c40', family: 'Purples', robbie: 'best', briar: 'neutral' },
  { id: 'blackberry', name: 'Deep Blackberry', hex: '#352233', family: 'Purples', robbie: 'neutral', briar: 'neutral' },
  { id: 'heather-plum', name: 'Heather Fig', hex: '#755365', family: 'Purples', robbie: 'neutral', briar: 'best' },
];

export const ROBBIE_DEFAULT_PALETTE: OwnerColorPalette = {
  headline: 'Your Colors',
  lede: 'Muted earth, forest, and coastal tones that flatter your natural coloring.',
  groups: [
    {
      id: 'greens',
      title: 'Greens',
      swatches: [
        { id: 'olive', name: 'Olive', hex: '#5c603d' },
        { id: 'moss', name: 'Moss', hex: '#5b6244' },
        { id: 'forest-green', name: 'Forest Green', hex: '#244232' },
        { id: 'sage', name: 'Sage', hex: '#859982' },
        { id: 'eucalyptus', name: 'Eucalyptus', hex: '#6a877c' },
      ],
    },
    {
      id: 'blues',
      title: 'Blues',
      swatches: [
        { id: 'navy', name: 'Navy', hex: '#1b2a40' },
        { id: 'petrol-blue', name: 'Petrol Blue', hex: '#164b60' },
        { id: 'deep-teal', name: 'Deep Teal', hex: '#133e46' },
        { id: 'slate-blue', name: 'Slate Blue', hex: '#586978' },
        { id: 'denim', name: 'Denim', hex: '#3d556e' },
      ],
    },
    {
      id: 'reds-oranges',
      title: 'Reds & Oranges',
      swatches: [
        { id: 'burgundy', name: 'Burgundy', hex: '#581f22' },
        { id: 'oxblood', name: 'Oxblood', hex: '#642224' },
        { id: 'brick', name: 'Brick', hex: '#8d3b27' },
        { id: 'rust', name: 'Rust', hex: '#a94b27' },
        { id: 'terracotta', name: 'Terracotta', hex: '#c2613d' },
      ],
    },
    {
      id: 'neutrals',
      title: 'Neutrals',
      swatches: [
        { id: 'charcoal', name: 'Charcoal', hex: '#3d3f40' },
        { id: 'warm-gray', name: 'Warm Gray', hex: '#807e77' },
        { id: 'taupe', name: 'Taupe', hex: '#867a6c' },
        { id: 'camel', name: 'Camel', hex: '#a5825d' },
        { id: 'oatmeal', name: 'Oatmeal', hex: '#dcd2c0' },
        { id: 'cream', name: 'Cream', hex: '#f0ece1' },
      ],
    },
    {
      id: 'purples',
      title: 'Purples',
      swatches: [
        { id: 'aubergine', name: 'Aubergine', hex: '#472c40' },
        { id: 'plum', name: 'Plum', hex: '#5d3549' },
        { id: 'muted-wine', name: 'Muted Wine', hex: '#6b3c4b' },
      ],
    },
  ],
};

export const BRIAR_DEFAULT_PALETTE: OwnerColorPalette = {
  owner: 'briar',
  headline: 'Briar’s Colors',
  lede: 'Soft botanicals, coastal blues, and warm neutrals.',
  groups: [
    {
      id: 'neutrals',
      title: 'Neutrals',
      swatches: [
        { id: 'ivory', name: 'Soft Ivory', hex: '#f7f4eb' },
        { id: 'cream', name: 'Cream', hex: '#f0ece1' },
        { id: 'sand', name: 'Warm Sand', hex: '#d5c6b0' },
        { id: 'charcoal', name: 'Charcoal', hex: '#3d3f40' },
        { id: 'navy', name: 'Navy', hex: '#1b2a40' },
      ],
    },
    {
      id: 'greens-blues',
      title: 'Greens & Blues',
      swatches: [
        { id: 'sage', name: 'Sage', hex: '#859982' },
        { id: 'olive', name: 'Olive', hex: '#5c603d' },
        { id: 'french-blue', name: 'French Blue', hex: '#46688f' },
        { id: 'petrol-blue', name: 'Petrol Blue', hex: '#164b60' },
      ],
    },
    {
      id: 'warm-accents',
      title: 'Rose & Berry',
      swatches: [
        { id: 'dusty-rose', name: 'Dusty Rose', hex: '#b87b7c' },
        { id: 'terracotta', name: 'Terracotta', hex: '#c2613d' },
        { id: 'plum', name: 'Plum', hex: '#5d3549' },
      ],
    },
  ],
};

export function getDefaultPalette(owner: OwnerId): OwnerColorPalette {
  return owner === 'briar' ? BRIAR_DEFAULT_PALETTE : ROBBIE_DEFAULT_PALETTE;
}

export function getSquareRating(
  sq: SpectrumSquare,
  owner: OwnerId,
  palette: OwnerColorPalette,
): ColorRating {
  const override = palette.spectrumOverrides?.[sq.id];
  if (override) return override;
  return owner === 'briar' ? sq.briar : sq.robbie;
}

export function hexToLab(hex: string): [number, number, number] {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#556070';
  let r = parseInt(clean.slice(1, 3), 16) / 255;
  let g = parseInt(clean.slice(3, 5), 16) / 255;
  let b = parseInt(clean.slice(5, 7), 16) / 255;

  r = r > 0.04045 ? Math.pow((r + 0.055) / 1.055, 2.4) : r / 12.92;
  g = g > 0.04045 ? Math.pow((g + 0.055) / 1.055, 2.4) : g / 12.92;
  b = b > 0.04045 ? Math.pow((b + 0.055) / 1.055, 2.4) : b / 12.92;

  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;

  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export interface SwatchMatchResult {
  swatch: PaletteSwatch;
  groupTitle: string;
  distance: number;
  isStrongMatch: boolean;
}

function inferSemanticColorGroup(
  item: ClosetItem,
):
  | 'white'
  | 'cream'
  | 'tan_beige'
  | 'brown'
  | 'grey'
  | 'black'
  | 'green'
  | 'navy'
  | 'blue'
  | 'yellow'
  | 'orange_rust'
  | 'pink'
  | 'red_burgundy'
  | 'purple'
  | null {
  const col = (item.color || '').toLowerCase();
  const txt = `${col} ${item.name.toLowerCase()}`;

  // Prioritize explicit item.color first so e.g. "White" with "Green Stripe" or "Club Navy" with "Red Plaid" stays true to its primary ground color!
  if (/^\s*(white|off-white|ivory|optic white)\b/.test(col)) return 'white';
  if (/^\s*(cream|oatmeal|ecru|bone)\b/.test(col)) return 'cream';
  if (/\b(pink|blush|rose)\b/.test(col)) return 'pink';
  if (/\b(mauve|plum|purple|lavender|violet|aubergine|fig|blackberry)\b/.test(col)) return 'purple';
  if (/\b(burgundy|oxblood|maroon|wine)\b/.test(col)) return 'red_burgundy';
  if (/\b(terracotta|rust|brick|burnt orange|orange|coral)\b/.test(col)) return 'orange_rust';
  if (/\b(red|crimson|scarlet)\b/.test(col)) return 'red_burgundy';
  if (/\b(yellow|lemon|canary|mustard|ochre|gold)\b/.test(col)) return 'yellow';
  if (/\b(olive|sage|moss|forest|hunter|pine|spruce|mint|seafoam|eucalyptus|lime|green)\b/.test(col) && !/\bnavy\b/.test(col)) {
    return 'green';
  }
  if (/\b(navy|midnight|indigo)\b/.test(col)) return 'navy';
  if (/\b(blue|sky|chambray|slate blue|cobalt|royal|periwinkle|teal|denim|aqua|cyan)\b/.test(col)) {
    return 'blue';
  }
  if (/\b(brown|chestnut|espresso|chocolate|walnut|cognac|tortoise|tortoiseshell)\b/.test(col)) {
    return 'brown';
  }
  if (/\b(beige|sand|khaki|tan|camel|taupe|stone|chino)\b/.test(col)) return 'tan_beige';
  if (/\b(black|onyx|jet)\b/.test(col) && !/\bgrey|gray\b/.test(col)) return 'black';
  if (/\b(grey|gray|charcoal|gunmetal|pewter|silver|ash)\b/.test(col)) return 'grey';

  // Fallback to item name if color was generic/multitonal
  if (/\b(pink|blush|rose)\b/.test(txt)) return 'pink';
  if (/\b(olive|sage|forest|green)\b/.test(txt)) return 'green';
  if (/\b(navy)\b/.test(txt)) return 'navy';
  if (/\b(blue|chambray)\b/.test(txt)) return 'blue';
  return null;
}

function semanticPenaltyForSquare(
  sem: ReturnType<typeof inferSemanticColorGroup>,
  sqId: string,
  sqFamily: string,
): number {
  if (!sem) return 0;
  switch (sem) {
    case 'white':
      return ['stark-white', 'ivory', 'cream'].includes(sqId) ? 0 : 60;
    case 'cream':
      return ['cream', 'ivory', 'oatmeal', 'sand'].includes(sqId) ? 0 : 60;
    case 'tan_beige':
      return ['oatmeal', 'sand', 'khaki', 'camel', 'taupe'].includes(sqId) ? 0 : 60;
    case 'brown':
      return ['espresso', 'camel', 'taupe', 'amber-brown'].includes(sqId) ? 0 : 60;
    case 'grey':
      return sqFamily === 'Greys & Blacks' && sqId !== 'jet-black' ? 0 : 60;
    case 'black':
      return ['off-black', 'jet-black', 'charcoal'].includes(sqId) ? 0 : 60;
    case 'green':
      return sqFamily === 'Greens' || sqId === 'deep-teal' ? 0 : 60;
    case 'navy':
      if (['navy', 'midnight', 'indigo', 'steel-navy', 'denim'].includes(sqId)) return 0;
      if (sqFamily === 'Blues & Teals') return 18;
      return 60;
    case 'blue':
      return sqFamily === 'Blues & Teals' ? 0 : 60;
    case 'yellow':
      return ['highlighter-yellow', 'canary-yellow', 'pastel-lemon', 'ochre', 'mustard'].includes(
        sqId,
      )
        ? 0
        : 60;
    case 'orange_rust':
      return ['terracotta', 'rust', 'salmon-clay', 'neon-coral', 'safety-orange', 'brick', 'ochre'].includes(
        sqId,
      )
        ? 0
        : 60;
    case 'pink':
      return ['icy-pink', 'dusty-rose', 'bubblegum-pink', 'neon-coral', 'salmon-clay'].includes(sqId)
        ? 0
        : 60;
    case 'red_burgundy':
      return ['firetruck-red', 'neon-coral', 'brick', 'oxblood', 'burgundy', 'salmon-clay', 'muted-wine'].includes(
        sqId,
      )
        ? 0
        : 60;
    case 'purple':
      return sqFamily === 'Purples' || sqId === 'burgundy' ? 0 : 60;
  }
}

export function matchItemToHex(
  item: ClosetItem,
  targetHex: string,
  targetName: string,
  targetSquareId?: string,
  targetFamily?: string,
): number {
  const itemLab = hexToLab(item.colorHex);
  const sLab = hexToLab(targetHex);
  const dL = itemLab[0] - sLab[0];
  const dA = itemLab[1] - sLab[1];
  const dB = itemLab[2] - sLab[2];
  let dist = Math.sqrt(dL * dL * 0.75 + dA * dA + dB * dB);
  const colorLower = `${item.color} ${item.name}`.toLowerCase();
  const swLower = targetName.toLowerCase();
  if (colorLower.includes(swLower)) dist *= 0.55;

  if (targetSquareId && targetFamily) {
    const sem = inferSemanticColorGroup(item);
    dist += semanticPenaltyForSquare(sem, targetSquareId, targetFamily);
  }
  return dist;
}

export function matchItemToPalette(
  item: ClosetItem,
  palette: OwnerColorPalette,
): SwatchMatchResult | null {
  const sqById = new Map(ALL_SPECTRUM_SQUARES.map((s) => [s.id, s]));
  const bestSquares = ALL_SPECTRUM_SQUARES.filter(
    (sq) =>
      (palette.spectrumOverrides?.[sq.id] ?? (palette.owner === 'briar' ? sq.briar : sq.robbie)) ===
      'best',
  );
  const allSwatches: Array<{ swatch: PaletteSwatch; groupTitle: string; family: string }> = [];
  for (const g of palette.groups) {
    for (const s of g.swatches) {
      const refSq = sqById.get(s.id);
      allSwatches.push({
        swatch: s,
        groupTitle: g.title,
        family: refSq?.family ?? g.title,
      });
    }
  }
  for (const bsq of bestSquares) {
    if (!allSwatches.some((x) => x.swatch.id === bsq.id)) {
      allSwatches.push({
        swatch: { id: bsq.id, name: bsq.name, hex: bsq.hex },
        groupTitle: bsq.family,
        family: bsq.family,
      });
    }
  }
  if (allSwatches.length === 0) return null;

  let best: SwatchMatchResult | null = null;
  for (const entry of allSwatches) {
    const dist = matchItemToHex(
      item,
      entry.swatch.hex,
      entry.swatch.name,
      entry.swatch.id,
      entry.family,
    );
    if (!best || dist < best.distance) {
      best = {
        swatch: entry.swatch,
        groupTitle: entry.groupTitle,
        distance: dist,
        isStrongMatch: dist <= 19.5,
      };
    }
  }
  return best;
}

export type TryOnSlotKey =
  | 'top'
  | 'outer'
  | 'bottom'
  | 'shoes'
  | 'eyewear'
  | 'belt'
  | 'watch'
  | 'neckwear'
  | 'hat'
  | 'gloves';

export interface CanonicalSubcategoryMatch {
  familyId:
    | 'dresses'
    | 'shirts'
    | 'knits'
    | 'jackets-tailoring'
    | 'bottoms'
    | 'shoes'
    | 'accessories';
  subcategoryLabel: string;
  slot: TryOnSlotKey | null;
  clothingCategory: ClosetItem['category'];
}

const CANONICAL_SUBCATEGORY_ENTRIES: CanonicalSubcategoryMatch[] = [
  // Dresses & One-Pieces
  { familyId: 'dresses', subcategoryLabel: 'Midi Dresses', slot: 'top', clothingCategory: 'Dresses & One-Pieces' },
  { familyId: 'dresses', subcategoryLabel: 'Mini Dresses', slot: 'top', clothingCategory: 'Dresses & One-Pieces' },
  { familyId: 'dresses', subcategoryLabel: 'Maxi Dresses', slot: 'top', clothingCategory: 'Dresses & One-Pieces' },
  { familyId: 'dresses', subcategoryLabel: 'Dresses', slot: 'top', clothingCategory: 'Dresses & One-Pieces' },
  { familyId: 'dresses', subcategoryLabel: 'Jumpsuits & Rompers', slot: 'top', clothingCategory: 'Dresses & One-Pieces' },
  { familyId: 'dresses', subcategoryLabel: 'Swimsuits', slot: 'top', clothingCategory: 'Dresses & One-Pieces' },
  // Shirts & Tops
  { familyId: 'shirts', subcategoryLabel: 'Polos', slot: 'top', clothingCategory: 'Tops' },
  { familyId: 'shirts', subcategoryLabel: 'T-Shirts', slot: 'top', clothingCategory: 'Tops' },
  { familyId: 'shirts', subcategoryLabel: 'Blouses', slot: 'top', clothingCategory: 'Tops' },
  { familyId: 'shirts', subcategoryLabel: 'Tank Tops', slot: 'top', clothingCategory: 'Tops' },
  { familyId: 'shirts', subcategoryLabel: 'Long-Sleeve Tops', slot: 'top', clothingCategory: 'Tops' },
  { familyId: 'shirts', subcategoryLabel: 'Button-Down Shirts', slot: 'top', clothingCategory: 'Tops' },
  { familyId: 'shirts', subcategoryLabel: 'Oxfords', slot: 'top', clothingCategory: 'Tops' },
  { familyId: 'shirts', subcategoryLabel: 'Dress Shirts', slot: 'top', clothingCategory: 'Tops' },
  { familyId: 'shirts', subcategoryLabel: 'Short-Sleeve Shirts', slot: 'top', clothingCategory: 'Tops' },
  { familyId: 'shirts', subcategoryLabel: 'Casual Shirts', slot: 'top', clothingCategory: 'Tops' },
  // Sweaters & Knits
  { familyId: 'knits', subcategoryLabel: 'Sweaters', slot: 'outer', clothingCategory: 'Sweaters & Knits' },
  { familyId: 'knits', subcategoryLabel: 'Cardigans', slot: 'outer', clothingCategory: 'Sweaters & Knits' },
  { familyId: 'knits', subcategoryLabel: 'Quarter-Zips', slot: 'outer', clothingCategory: 'Sweaters & Knits' },
  { familyId: 'knits', subcategoryLabel: 'Hoodies', slot: 'outer', clothingCategory: 'Sweaters & Knits' },
  { familyId: 'knits', subcategoryLabel: 'Sweatshirts', slot: 'outer', clothingCategory: 'Sweaters & Knits' },
  // Jackets & Tailoring
  { familyId: 'jackets-tailoring', subcategoryLabel: 'Blazers', slot: 'outer', clothingCategory: 'Tailoring & Formal' },
  { familyId: 'jackets-tailoring', subcategoryLabel: 'Jackets', slot: 'outer', clothingCategory: 'Outerwear' },
  { familyId: 'jackets-tailoring', subcategoryLabel: 'Coats', slot: 'outer', clothingCategory: 'Outerwear' },
  { familyId: 'jackets-tailoring', subcategoryLabel: 'Vests', slot: 'outer', clothingCategory: 'Outerwear' },
  { familyId: 'jackets-tailoring', subcategoryLabel: 'Suits', slot: 'outer', clothingCategory: 'Tailoring & Formal' },
  // Bottoms
  { familyId: 'bottoms', subcategoryLabel: 'Skirts', slot: 'bottom', clothingCategory: 'Bottoms' },
  { familyId: 'bottoms', subcategoryLabel: 'Chinos', slot: 'bottom', clothingCategory: 'Bottoms' },
  { familyId: 'bottoms', subcategoryLabel: 'Jeans', slot: 'bottom', clothingCategory: 'Bottoms' },
  { familyId: 'bottoms', subcategoryLabel: 'Wide-Leg Pants', slot: 'bottom', clothingCategory: 'Bottoms' },
  { familyId: 'bottoms', subcategoryLabel: 'Leggings', slot: 'bottom', clothingCategory: 'Bottoms' },
  { familyId: 'bottoms', subcategoryLabel: 'Sweatpants', slot: 'bottom', clothingCategory: 'Bottoms' },
  { familyId: 'bottoms', subcategoryLabel: 'Shorts', slot: 'bottom', clothingCategory: 'Bottoms' },
  { familyId: 'bottoms', subcategoryLabel: 'Swim Trunks', slot: 'bottom', clothingCategory: 'Bottoms' },
  { familyId: 'bottoms', subcategoryLabel: 'Trousers', slot: 'bottom', clothingCategory: 'Bottoms' },
  // Shoes
  { familyId: 'shoes', subcategoryLabel: 'Heels', slot: 'shoes', clothingCategory: 'Shoes' },
  { familyId: 'shoes', subcategoryLabel: 'Flats', slot: 'shoes', clothingCategory: 'Shoes' },
  { familyId: 'shoes', subcategoryLabel: 'Sneakers', slot: 'shoes', clothingCategory: 'Shoes' },
  { familyId: 'shoes', subcategoryLabel: 'Loafers', slot: 'shoes', clothingCategory: 'Shoes' },
  { familyId: 'shoes', subcategoryLabel: 'Dress Shoes', slot: 'shoes', clothingCategory: 'Shoes' },
  { familyId: 'shoes', subcategoryLabel: 'Boots', slot: 'shoes', clothingCategory: 'Shoes' },
  { familyId: 'shoes', subcategoryLabel: 'Sandals & Slides', slot: 'shoes', clothingCategory: 'Shoes' },
  // Accessories
  { familyId: 'accessories', subcategoryLabel: 'Neckties', slot: 'neckwear', clothingCategory: 'Accessories' },
  { familyId: 'accessories', subcategoryLabel: 'Bow Ties', slot: 'neckwear', clothingCategory: 'Accessories' },
  { familyId: 'accessories', subcategoryLabel: 'Pocket Squares', slot: 'neckwear', clothingCategory: 'Accessories' },
  { familyId: 'accessories', subcategoryLabel: 'Scarves', slot: 'neckwear', clothingCategory: 'Accessories' },
  { familyId: 'accessories', subcategoryLabel: 'Hats', slot: 'hat', clothingCategory: 'Accessories' },
  { familyId: 'accessories', subcategoryLabel: 'Caps', slot: 'hat', clothingCategory: 'Accessories' },
  { familyId: 'accessories', subcategoryLabel: 'Beanies', slot: 'hat', clothingCategory: 'Accessories' },
  { familyId: 'accessories', subcategoryLabel: 'Watches', slot: 'watch', clothingCategory: 'Accessories' },
  { familyId: 'accessories', subcategoryLabel: 'Bracelets', slot: 'watch', clothingCategory: 'Accessories' },
  { familyId: 'accessories', subcategoryLabel: 'Belts', slot: 'belt', clothingCategory: 'Accessories' },
  { familyId: 'accessories', subcategoryLabel: 'Suspenders', slot: 'belt', clothingCategory: 'Accessories' },
  { familyId: 'accessories', subcategoryLabel: 'Sunglasses', slot: 'eyewear', clothingCategory: 'Accessories' },
  { familyId: 'accessories', subcategoryLabel: 'Eyeglasses', slot: 'eyewear', clothingCategory: 'Accessories' },
  { familyId: 'accessories', subcategoryLabel: 'Gloves', slot: 'gloves', clothingCategory: 'Accessories' },
];

const CANONICAL_SUBCATEGORY_BY_LOWER = new Map<string, CanonicalSubcategoryMatch>(
  CANONICAL_SUBCATEGORY_ENTRIES.map((entry) => [entry.subcategoryLabel.toLowerCase(), entry]),
);

export function matchCanonicalSubcategory(subcategory: string): CanonicalSubcategoryMatch | null {
  const key = subcategory.trim().toLowerCase();
  if (!key) return null;
  return CANONICAL_SUBCATEGORY_BY_LOWER.get(key) ?? null;
}

export function isDressOrOnePiece(item: ClosetItem | null | undefined): boolean {
  if (!item) return false;
  if (item.category === 'Dresses & One-Pieces') return true;
  const sub = `${item.subcategory} ${item.name}`.toLowerCase();
  return (
    sub.includes('dress') &&
    !sub.includes('dress shirt') &&
    !sub.includes('dress shoe') &&
    !sub.includes('dress pant')
  ) || sub.includes('jumpsuit') || sub.includes('romper') || sub.includes('swimsuit');
}

export function classifyTryOnSlot(item: ClosetItem): TryOnSlotKey | null {
  const canonical = matchCanonicalSubcategory(item.subcategory);
  if (canonical) return canonical.slot;
  const sub = `${item.subcategory} ${item.name}`.toLowerCase();
  const subOnly = item.subcategory.toLowerCase();
  if (item.category === 'Dresses & One-Pieces') return 'top';
  if (item.category === 'Shoes') return 'shoes';
  if (item.category === 'Bottoms') return 'bottom';
  if (
    sub.includes('sunglass') ||
    sub.includes('eyeglass') ||
    sub.includes('optical') ||
    sub.includes('glasses') ||
    sub.includes('wayfarer')
  ) {
    return 'eyewear';
  }
  if (
    subOnly.includes('glove') ||
    subOnly.includes('mitten') ||
    (item.category === 'Accessories' && (sub.includes('glove') || sub.includes('mitten')))
  ) {
    return 'gloves';
  }
  if (
    subOnly.includes('hat') ||
    subOnly.includes('cap') ||
    subOnly.includes('beanie') ||
    subOnly.includes('visor') ||
    (item.category === 'Accessories' &&
      (/\bhat\b/.test(sub) ||
        /\bcap\b/.test(sub) ||
        sub.includes('beanie') ||
        sub.includes('fedora') ||
        sub.includes('visor')))
  ) {
    return 'hat';
  }
  if (
    subOnly.includes('watch') ||
    subOnly.includes('bracelet') ||
    (item.category === 'Accessories' &&
      (sub.includes('watch') || sub.includes('bracelet') || sub.includes('cuff')))
  ) {
    return 'watch';
  }
  if (
    subOnly.includes('belt') ||
    subOnly.includes('suspender') ||
    (item.category === 'Accessories' && (sub.includes('belt') || sub.includes('suspender')))
  ) {
    return 'belt';
  }
  if (
    subOnly.includes('tie') ||
    subOnly.includes('scarf') ||
    subOnly.includes('pocket square') ||
    (item.category === 'Accessories' &&
      (/\btie\b/.test(sub) ||
        sub.includes('bow tie') ||
        sub.includes('necktie') ||
        sub.includes('pocket square') ||
        sub.includes('scarf')))
  ) {
    return 'neckwear';
  }
  if (item.category === 'Accessories') return null;
  if (
    subOnly.includes('skirt') ||
    subOnly.includes('legging') ||
    subOnly.includes('sweatpant') ||
    subOnly.includes('shorts') ||
    subOnly.includes('trunk') ||
    subOnly.includes('chino') ||
    subOnly.includes('jean') ||
    subOnly.includes('trouser') ||
    subOnly.includes('pant')
  ) {
    return 'bottom';
  }
  if (
    (subOnly.includes('polo') ||
      subOnly.includes('t-shirt') ||
      subOnly.includes('blouse') ||
      subOnly.includes('tank') ||
      subOnly.includes('button-down') ||
      subOnly.includes('long-sleeve top') ||
      subOnly.includes('short-sleeve top') ||
      subOnly.includes('oxford') ||
      subOnly.includes('dress shirt') ||
      subOnly.includes('short-sleeve shirt') ||
      subOnly.includes('long-sleeve shirt') ||
      subOnly.includes('casual shirt')) &&
    !sub.includes('hoodie') &&
    !sub.includes('hooded') &&
    !sub.includes('quarter-zip') &&
    !sub.includes('sweater') &&
    !sub.includes('blazer') &&
    !sub.includes('jacket') &&
    !sub.includes('cardigan')
  ) {
    return 'top';
  }
  if (
    item.category === 'Sweaters & Knits' ||
    item.category === 'Outerwear' ||
    item.category === 'Tailoring & Formal' ||
    sub.includes('sweater') ||
    sub.includes('sweatshirt') ||
    sub.includes('blazer') ||
    sub.includes('jacket') ||
    sub.includes('coat') ||
    sub.includes('vest') ||
    sub.includes('cardigan') ||
    sub.includes('hoodie') ||
    sub.includes('hooded') ||
    sub.includes('quarter-zip')
  ) {
    return 'outer';
  }
  return 'top';
}

export function getOutfitSubcategoryLabel(item: ClosetItem, slot: TryOnSlotKey): string {
  const canonical = matchCanonicalSubcategory(item.subcategory);
  if (canonical) return canonical.subcategoryLabel;
  const sub = `${item.subcategory} ${item.name}`.toLowerCase();
  const subOnly = item.subcategory.toLowerCase();

  if (slot === 'top') {
    if (isDressOrOnePiece(item)) {
      if (subOnly.includes('swim') || sub.includes('bikini') || sub.includes('swimsuit')) return 'Swimsuits';
      if (subOnly.includes('pajama') || sub.includes('pajama set') || subOnly.includes('two-piece')) return 'Pajamas & Sets';
      if (subOnly.includes('jumpsuit') || subOnly.includes('romper')) return 'Jumpsuits & Rompers';
      if (subOnly.includes('maxi')) return 'Maxi Dresses';
      if (subOnly.includes('mini')) return 'Mini Dresses';
      if (subOnly.includes('midi')) return 'Midi Dresses';
      return 'Dresses';
    }
    if (subOnly.includes('blouse')) return 'Blouses';
    if (subOnly.includes('tank')) return 'Tank Tops';
    if (subOnly.includes('button-down') || subOnly.includes('button down')) return 'Button-Down Shirts';
    if (subOnly.includes('long-sleeve top')) return 'Long-Sleeve Tops';
    if (subOnly.includes('polo') || /\bpolo\b/.test(sub)) return 'Polos';
    if (subOnly.includes('t-shirt') || subOnly.includes('tee') || subOnly.includes('short-sleeve top')) return 'T-Shirts';
    if (subOnly.includes('oxford')) return 'Oxfords';
    if (subOnly.includes('dress shirt')) return 'Dress Shirts';
    if (subOnly.includes('short-sleeve')) return 'Short-Sleeve Shirts';
    if (subOnly.includes('long-sleeve') || subOnly.includes('casual shirt')) return 'Casual Shirts';
    return item.subcategory || 'Shirts';
  }
  if (slot === 'outer') {
    if (subOnly.includes('blazer') || sub.includes('sport coat')) return 'Blazers';
    if (subOnly.includes('suit')) return 'Suits';
    if (subOnly.includes('cardigan') || sub.includes('cardigan')) return 'Cardigans';
    if (sub.includes('quarter-zip') || sub.includes('half-zip') || sub.includes('half zip')) {
      return 'Quarter-Zips';
    }
    if (sub.includes('hoodie') || sub.includes('hooded')) return 'Hoodies';
    if (subOnly.includes('sweatshirt')) return 'Sweatshirts';
    if (sub.includes('sweater')) return 'Sweaters';
    if (subOnly.includes('vest')) return 'Vests';
    if (sub.includes('coat') || sub.includes('parka') || sub.includes('trench')) return 'Coats';
    if (sub.includes('jacket') || sub.includes('kimono')) return 'Jackets';
    return item.subcategory || 'Outerwear';
  }
  if (slot === 'bottom') {
    if (subOnly.includes('skirt')) return 'Skirts';
    if (subOnly.includes('wide-leg') || subOnly.includes('wide leg')) return 'Wide-Leg Pants';
    if (subOnly.includes('legging')) return 'Leggings';
    if (subOnly.includes('sweatpant')) return 'Sweatpants';
    if (subOnly.includes('chino')) return 'Chinos';
    if (subOnly.includes('jean') || sub.includes('denim')) return 'Jeans';
    if (subOnly.includes('trouser')) return 'Trousers';
    if (sub.includes('swim') || sub.includes('trunk')) return 'Swim Trunks';
    if (subOnly.includes('short')) return 'Shorts';
    return item.subcategory || 'Bottoms';
  }
  if (slot === 'shoes') {
    if (subOnly.includes('heel') || subOnly.includes('pump')) return 'Heels';
    if (subOnly.includes('flat')) return 'Flats';
    if (subOnly.includes('sneaker')) return 'Sneakers';
    if (subOnly.includes('sandal') || subOnly.includes('slide')) return 'Sandals & Slides';
    if (subOnly.includes('loafer')) return 'Loafers';
    if (subOnly.includes('boot')) return 'Boots';
    if (subOnly.includes('dress') || subOnly.includes('oxford') || subOnly.includes('derby')) {
      return 'Dress Shoes';
    }
    return item.subcategory || 'Shoes';
  }
  if (slot === 'eyewear') {
    return sub.includes('sunglass') || sub.includes('wayfarer') ? 'Sunglasses' : 'Eyeglasses';
  }
  if (slot === 'belt') {
    return sub.includes('suspender') ? 'Suspenders' : 'Belts';
  }
  if (slot === 'watch') {
    return sub.includes('bracelet') || sub.includes('cuff') ? 'Bracelets' : 'Watches';
  }
  if (slot === 'neckwear') {
    if (sub.includes('bow tie') || sub.includes('bowtie')) return 'Bow Ties';
    if (sub.includes('pocket square')) return 'Pocket Squares';
    if (sub.includes('scarf')) return 'Scarves';
    return 'Neckties';
  }
  if (slot === 'hat') {
    if (sub.includes('beanie')) return 'Beanies';
    if (subOnly.includes('hat') && !sub.includes('baseball')) return 'Hats';
    return 'Caps';
  }
  if (slot === 'gloves') {
    return 'Gloves';
  }
  return item.subcategory || 'Other';
}
