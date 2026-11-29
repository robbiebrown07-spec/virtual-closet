import type { ClosetItem } from '../types';

export type BriarBox = readonly [number, number, number, number];

export const BRIAR_HAIR_BOX: BriarBox = [480, 250, 320, 340] as const;

export const BRIAR_SHAPE_META: Readonly<Record<string, { file: string; box: BriarBox; isOpen: boolean }>> = {
  'tank': { file: 'shape_tank.webp', box: [340, 250, 600, 740], isOpen: false },
  'tee': { file: 'shape_tee.webp', box: [340, 250, 600, 740], isOpen: false },
  'blouse_ss': { file: 'shape_blouse_ss.webp', box: [340, 250, 600, 740], isOpen: false },
  'buttondown': { file: 'shape_buttondown.webp', box: [340, 250, 600, 740], isOpen: false },
  'lstee': { file: 'shape_lstee.webp', box: [340, 250, 600, 740], isOpen: false },
  'vneck': { file: 'shape_vneck.webp', box: [340, 250, 600, 740], isOpen: false },
  'cardigan': { file: 'shape_cardigan.webp', box: [340, 250, 600, 740], isOpen: true },
  'blazer': { file: 'shape_blazer.webp', box: [340, 250, 600, 740], isOpen: true },
  'jacket': { file: 'shape_jacket.webp', box: [340, 250, 600, 740], isOpen: true },
  'puffer': { file: 'shape_puffer.webp', box: [340, 250, 600, 740], isOpen: true },
  'vest': { file: 'shape_vest.webp', box: [340, 250, 600, 740], isOpen: true },
  'coat': { file: 'shape_coat.webp', box: [340, 250, 600, 1080], isOpen: true },
  'shorts': { file: 'shape_shorts.webp', box: [340, 680, 600, 960], isOpen: false },
  'miniskirt': { file: 'shape_miniskirt.webp', box: [340, 680, 600, 960], isOpen: false },
  'midiskirt': { file: 'shape_midiskirt.webp', box: [340, 680, 600, 960], isOpen: false },
  'slim_pants': { file: 'shape_slim_pants.webp', box: [340, 680, 600, 960], isOpen: false },
  'wide_pants': { file: 'shape_wide_pants.webp', box: [340, 680, 600, 960], isOpen: false },
  'minidress_ss': { file: 'shape_minidress_ss.webp', box: [340, 250, 600, 1340], isOpen: false },
  'minidress_ls': { file: 'shape_minidress_ls.webp', box: [340, 250, 600, 1340], isOpen: false },
  'mididress_sl': { file: 'shape_mididress_sl.webp', box: [340, 250, 600, 1340], isOpen: false },
  'mididress_ss': { file: 'shape_mididress_ss.webp', box: [340, 250, 600, 1340], isOpen: false },
  'maxidress': { file: 'shape_maxidress.webp', box: [340, 250, 600, 1340], isOpen: false },
  'jumpsuit': { file: 'shape_jumpsuit.webp', box: [340, 250, 600, 1340], isOpen: false },
  'swimsuit': { file: 'shape_swimsuit.webp', box: [340, 250, 600, 1340], isOpen: false },
  'acc_scarf': { file: 'shape_acc_scarf.webp', box: [460, 230, 360, 480], isOpen: false },
  'acc_belt': { file: 'shape_acc_belt.webp', box: [450, 700, 380, 130], isOpen: false },
  'acc_hat': { file: 'shape_acc_hat.webp', box: [480, 20, 320, 240], isOpen: false },
};

export const BRIAR_SHOE_META: Readonly<Record<string, { file: string; box: BriarBox }>> = {
  'heels': { file: 'shoe_heels.png', box: [420, 1140, 440, 560] },
  'sneakers': { file: 'shoe_sneakers.png', box: [420, 1140, 440, 560] },
  'flats': { file: 'shoe_flats.png', box: [420, 1140, 440, 560] },
  'sandals': { file: 'shoe_sandals.png', box: [420, 1140, 440, 560] },
  'ankle_boots': { file: 'shoe_ankle_boots.png', box: [420, 1140, 440, 560] },
  'tall_boots': { file: 'shoe_tall_boots.png', box: [420, 1140, 440, 560] },
};

export interface BriarFittedMeta {
  file: string;
  shape: string;
  box: BriarBox;
  isOpen: boolean;
}

// Populated strictly with real AI Virtual Try-On cutouts (no pixel-warped raw flat-lay overlays).
export const BRIAR_FITTED_ITEMS: Readonly<Record<string, BriarFittedMeta>> = {};

export function pickBriarShapeKey(item: ClosetItem, slot: 'top' | 'outer' | 'bottom' | 'belt' | 'neckwear' | 'hat'): string {
  const sub = (item.subcategory || '').toLowerCase();
  const name = (item.name || '').toLowerCase();
  const notes = (item.notes || '').toLowerCase();
  const txt = `${sub} ${name} ${notes}`;

  if (slot === 'belt') return 'acc_belt';
  if (slot === 'neckwear') return 'acc_scarf';
  if (slot === 'hat') return 'acc_hat';

  if (slot === 'bottom') {
    if (sub.includes('skirt') || name.includes('skirt')) {
      return txt.includes('mini length') || name.includes('mini') ? 'miniskirt' : 'midiskirt';
    }
    if (sub.includes('short')) return 'shorts';
    if (sub.includes('wide') || name.includes('wide') || name.includes('palazzo') || name.includes('culotte')) {
      return 'wide_pants';
    }
    return 'slim_pants';
  }

  if (slot === 'outer') {
    if (sub.includes('blazer') || name.includes('blazer')) return 'blazer';
    if (sub.includes('cardigan') || name.includes('cardigan')) return 'cardigan';
    if (sub.includes('vest') || name.includes('vest')) return 'vest';
    if (name.includes('puffer') || name.includes('down')) return 'puffer';
    if (sub.includes('coat') || name.includes('coat') || name.includes('trench') || txt.includes('midi length') || txt.includes('full length')) {
      return 'coat';
    }
    if (item.category === 'Sweaters & Knits' || sub.includes('sweater') || sub.includes('sweatshirt') || sub.includes('hoodie')) {
      if (txt.includes('v-neck')) return 'vneck';
      return 'lstee';
    }
    return 'jacket';
  }

  // slot === 'top' (includes Dresses & One-Pieces + Shirts & Tops)
  if (item.category === 'Dresses & One-Pieces' || sub.includes('dress') || sub.includes('swim') || sub.includes('jumpsuit') || sub.includes('romper')) {
    if (sub.includes('swim') || name.includes('bikini') || name.includes('swimsuit')) return 'swimsuit';
    if (sub.includes('jumpsuit') || name.includes('jumpsuit')) return 'jumpsuit';
    if (sub.includes('romper') || name.includes('romper') || name.includes('pajama')) return 'minidress_ss';
    if (sub.includes('maxi') || txt.includes('maxi length') || name.includes('maxi')) return 'maxidress';
    if (sub.includes('mini') || txt.includes('mini length') || name.includes('mini')) {
      return txt.includes('long-sleeve') || name.includes('long-sleeve') ? 'minidress_ls' : 'minidress_ss';
    }
    if (txt.includes('sleeveless') || name.includes('sleeveless')) return 'mididress_sl';
    if (txt.includes('long-sleeve') && name.includes('wrap')) return 'minidress_ls';
    return 'mididress_ss';
  }

  if (sub.includes('tank') || txt.includes('sleeveless')) return 'tank';
  if (sub.includes('t-shirt') || name.includes('tee')) {
    return txt.includes('long-sleeve') ? 'lstee' : 'tee';
  }
  if (sub.includes('button-down') || name.includes('button-down')) {
    return txt.includes('short-sleeve') ? 'blouse_ss' : 'buttondown';
  }
  if (sub.includes('blouse')) {
    return txt.includes('long-sleeve') ? 'buttondown' : 'blouse_ss';
  }
  if (sub.includes('long-sleeve') || txt.includes('long-sleeve')) return 'lstee';
  if (txt.includes('v-neck')) return 'blouse_ss';
  return 'tee';
}

export function pickBriarShoeKey(item: ClosetItem): string {
  const sub = (item.subcategory || '').toLowerCase();
  const name = (item.name || '').toLowerCase();
  const notes = (item.notes || '').toLowerCase();
  const txt = `${sub} ${name} ${notes}`;
  if (sub.includes('boot') || name.includes('boot')) {
    if (txt.includes('ankle') || txt.includes('chelsea') || txt.includes('bootie')) return 'ankle_boots';
    return 'tall_boots';
  }
  if (sub.includes('sneaker') || name.includes('sneaker') || name.includes('trainer')) return 'sneakers';
  if (sub.includes('sandal') || sub.includes('slide') || name.includes('sandal') || name.includes('slide') || name.includes('flip')) {
    return 'sandals';
  }
  if (sub.includes('heel') || name.includes('heel') || name.includes('pump') || name.includes('stiletto') || name.includes('wedge')) {
    return 'heels';
  }
  return 'flats';
}
