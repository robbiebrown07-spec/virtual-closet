import type { ClosetItem, OwnerId } from '../types';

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

export interface OwnerColorPalette {
  headline: string;
  pillars: string[];
  lede: string;
  bigPictureTitle: string;
  bigPictureBody: string;
  bigPictureEmphasis: string;
  connectNote: string;
  portraitUrl?: string;
  groups: PaletteGroup[];
}

export const ROBBIE_DEFAULT_PALETTE: OwnerColorPalette = {
  headline: 'Your Best Colors',
  pillars: ['Rich', 'Natural', 'Versatile', 'Confident'],
  lede: 'With dark hair, a well-defined beard, and blue-green eyes, you look best in rich, muted, earthy colors. These shades bring out your eyes, complement your complexion, and feel natural and effortless.',
  bigPictureTitle: 'The big picture',
  bigPictureBody:
    'Think earthy, complex colors with depth. These shades are mostly warm and muted, and they all work well together — making it easy to build a versatile wardrobe.',
  bigPictureEmphasis: 'Less about bright and loud. More about rich and real.',
  connectNote:
    'These colors share a warm, earthy, muted quality. They’re rich rather than bright, and all work harmoniously together — so you can mix and match with confidence.',
  portraitUrl: '/tryon/robbie_palette_portrait.jpg',
  groups: [
    {
      id: 'greens',
      title: 'Greens',
      subtitle: 'A Great Strength',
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
      subtitle: 'Foundation Pieces',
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
  headline: 'Briar’s Best Colors',
  pillars: ['Luminous', 'Refined', 'Effortless', 'Cohesive'],
  lede: 'Customize Briar’s personal palette below or choose a seasonal preset — every swatch automatically links to matching garments as Briar’s closet grows.',
  bigPictureTitle: 'Personalize anytime',
  bigPictureBody:
    'Tap any swatch to edit its shade or add new favorites. Every color update saves automatically across reloads and updates.',
  bigPictureEmphasis: 'Built to mix, layer, and travel effortlessly.',
  connectNote:
    'Once Briar’s wardrobe photos are uploaded, each piece is automatically matched against these signature tones.',
  groups: [
    {
      id: 'neutrals',
      title: 'Core Neutrals',
      subtitle: 'Foundation',
      swatches: [
        { id: 'ivory', name: 'Soft Ivory', hex: '#f5f1e8' },
        { id: 'sand', name: 'Warm Sand', hex: '#d8cbb8' },
        { id: 'espresso', name: 'Espresso', hex: '#3e3028' },
        { id: 'ink-navy', name: 'Midnight Navy', hex: '#1d293d' },
      ],
    },
    {
      id: 'greens-blues',
      title: 'Botanicals & Coastal Blues',
      swatches: [
        { id: 'celadon', name: 'Celadon Sage', hex: '#8fa696' },
        { id: 'olive-silk', name: 'Olive Silk', hex: '#616a46' },
        { id: 'french-blue', name: 'French Blue', hex: '#5d7b9d' },
        { id: 'aegean', name: 'Aegean Teal', hex: '#285864' },
      ],
    },
    {
      id: 'warm-accents',
      title: 'Warm Rose & Berry Accents',
      swatches: [
        { id: 'dusty-rose', name: 'Dusty Rose', hex: '#b97c7e' },
        { id: 'terracotta-blush', name: 'Terracotta Blush', hex: '#c16f57' },
        { id: 'merlot', name: 'Deep Berry', hex: '#68293c' },
      ],
    },
  ],
};

export function getDefaultPalette(owner: OwnerId): OwnerColorPalette {
  return owner === 'briar' ? BRIAR_DEFAULT_PALETTE : ROBBIE_DEFAULT_PALETTE;
}

function hexToLab(hex: string): [number, number, number] {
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

/**
 * Matches a garment to the closest swatch in the owner's Best Colors palette
 * using perceptual CIE LAB Delta-E + keyword affinity.
 */
export function matchItemToPalette(
  item: ClosetItem,
  palette: OwnerColorPalette,
): SwatchMatchResult | null {
  const allSwatches: Array<{ swatch: PaletteSwatch; groupTitle: string }> = [];
  for (const g of palette.groups) {
    for (const s of g.swatches) {
      allSwatches.push({ swatch: s, groupTitle: g.title });
    }
  }
  if (allSwatches.length === 0) return null;

  const itemLab = hexToLab(item.colorHex);
  const colorLower = `${item.color} ${item.name}`.toLowerCase();

  let best: SwatchMatchResult | null = null;
  for (const entry of allSwatches) {
    const sLab = hexToLab(entry.swatch.hex);
    const dL = itemLab[0] - sLab[0];
    const dA = itemLab[1] - sLab[1];
    const dB = itemLab[2] - sLab[2];
    let dist = Math.sqrt(dL * dL * 0.75 + dA * dA + dB * dB);

    // Semantic boost when the garment explicitly names the palette shade (e.g. "Olive", "Sage", "Navy", "Oatmeal")
    const swLower = entry.swatch.name.toLowerCase();
    if (colorLower.includes(swLower)) {
      dist *= 0.55;
    }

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

export type TryOnSlotKey = 'top' | 'outer' | 'bottom' | 'neckwear' | 'shoes';

export function classifyTryOnSlot(item: ClosetItem): TryOnSlotKey | null {
  const sub = `${item.subcategory} ${item.name}`.toLowerCase();
  if (item.category === 'Shoes') return 'shoes';
  if (item.category === 'Bottoms') return 'bottom';
  if (sub.includes('tie') || sub.includes('bow')) return 'neckwear';
  if (item.category === 'Accessories') return null;
  if (
    item.category === 'Sweaters & Knits' ||
    item.category === 'Outerwear' ||
    item.category === 'Tailoring & Formal' ||
    sub.includes('sweater') ||
    sub.includes('blazer') ||
    sub.includes('jacket') ||
    sub.includes('coat') ||
    sub.includes('vest') ||
    sub.includes('cardigan')
  ) {
    return 'outer';
  }
  return 'top';
}
