import type { ClosetItem } from '../types';
import { classifyTryOnSlot, matchItemToPalette, type OwnerColorPalette, type TryOnSlotKey } from './best-colors';

export interface CompatibleItemMatch {
  item: ClosetItem;
  slot: TryOnSlotKey;
  score: number;
  reason: string;
}

export interface CompatibleSlotGroup {
  slot: TryOnSlotKey;
  label: string;
  isFilled: boolean;
  matches: CompatibleItemMatch[];
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#3b4a62';
  return [
    parseInt(clean.slice(1, 3), 16),
    parseInt(clean.slice(3, 5), 16),
    parseInt(clean.slice(5, 7), 16),
  ];
}

function colorDistance(a: [number, number, number], b: [number, number, number]): number {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function getLuminance(rgb: [number, number, number]): number {
  return 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
}

type LeatherTone = 'black' | 'brown' | 'tan' | 'neutral';

function detectLeatherTone(item: ClosetItem): LeatherTone {
  const txt = `${item.color} ${item.name} ${item.subcategory}`.toLowerCase();
  const rgb = hexToRgb(item.colorHex);
  const luma = getLuminance(rgb);
  if (txt.includes('black') || (luma < 42 && Math.abs(rgb[0] - rgb[2]) < 14)) {
    return 'black';
  }
  if (
    txt.includes('tan') ||
    txt.includes('cognac') ||
    txt.includes('camel') ||
    txt.includes('beige') ||
    txt.includes('sand')
  ) {
    return 'tan';
  }
  if (
    txt.includes('brown') ||
    txt.includes('walnut') ||
    txt.includes('espresso') ||
    txt.includes('tortoise') ||
    rgb[0] - rgb[2] > 24
  ) {
    return 'brown';
  }
  return 'neutral';
}

type FormalityTier = 0 | 1 | 2 | 3; // 0 = Sport/Beach, 1 = Casual, 2 = Smart Casual, 3 = Tailored/Formal

function detectFormalityTier(item: ClosetItem, slot: TryOnSlotKey): FormalityTier {
  const txt = `${item.category} ${item.subcategory} ${item.name}`.toLowerCase();
  if (
    txt.includes('swim') ||
    txt.includes('trunk') ||
    txt.includes('running') ||
    txt.includes('dri-fit') ||
    txt.includes('slide') ||
    txt.includes('flip') ||
    txt.includes('hoodie')
  ) {
    return 0;
  }
  if (
    item.category === 'Tailoring & Formal' ||
    txt.includes('suit') ||
    txt.includes('blazer') ||
    txt.includes('sport coat') ||
    txt.includes('dress') ||
    slot === 'neckwear'
  ) {
    return 3;
  }
  if (
    txt.includes('oxford') ||
    txt.includes('chino') ||
    txt.includes('trouser') ||
    txt.includes('loafer') ||
    txt.includes('cashmere') ||
    txt.includes('quarter') ||
    txt.includes('crewneck') ||
    txt.includes('polo')
  ) {
    return 2;
  }
  return 1;
}

function isBoldPattern(item: ClosetItem): boolean {
  const p = item.pattern;
  if (p === 'Graphic' || p === 'Plaid / Check' || p === 'Stripe' || p === 'Micro-Print') {
    return true;
  }
  const txt = `${item.name} ${item.subcategory}`.toLowerCase();
  return (
    txt.includes('fair isle') ||
    txt.includes('print') ||
    txt.includes('plaid') ||
    txt.includes('gingham') ||
    txt.includes('stripe') ||
    txt.includes('jacquard')
  );
}

function detectColorBucket(item: ClosetItem): string {
  const txt = `${item.colorFamily} ${item.color} ${item.name}`.toLowerCase();
  const rgb = hexToRgb(item.colorHex);
  const luma = getLuminance(rgb);
  if (luma > 212 || txt.includes('white') || txt.includes('ivory') || txt.includes('cream')) return 'white';
  if (txt.includes('oatmeal') || txt.includes('beige') || txt.includes('stone') || txt.includes('sand')) return 'sand';
  if (txt.includes('camel') || txt.includes('tan') || txt.includes('khaki')) return 'camel';
  if (txt.includes('brown') || txt.includes('espresso') || txt.includes('walnut') || txt.includes('cognac')) return 'brown';
  if (txt.includes('navy') || txt.includes('indigo')) return 'navy';
  if (txt.includes('blue') || txt.includes('slate') || txt.includes('chambray') || txt.includes('sky')) return 'blue';
  if (txt.includes('olive') || txt.includes('sage') || txt.includes('forest') || txt.includes('green')) return 'green';
  if (txt.includes('burgundy') || txt.includes('rust') || txt.includes('wine') || txt.includes('red') || txt.includes('terracotta')) return 'rust';
  if (luma < 45 || txt.includes('black')) return 'black';
  if (txt.includes('grey') || txt.includes('gray') || txt.includes('charcoal')) return 'grey';
  return 'neutral';
}

const HARMONIOUS_COLOR_PAIRS: Record<string, string[]> = {
  navy: ['white', 'sand', 'camel', 'blue', 'green', 'grey', 'rust', 'brown'],
  blue: ['navy', 'camel', 'sand', 'grey', 'green', 'white', 'brown'],
  camel: ['navy', 'white', 'blue', 'green', 'brown', 'grey', 'black'],
  sand: ['navy', 'blue', 'green', 'brown', 'grey', 'rust'],
  green: ['navy', 'white', 'sand', 'camel', 'grey', 'blue', 'brown', 'black'],
  grey: ['white', 'navy', 'blue', 'black', 'green', 'rust', 'camel'],
  black: ['white', 'grey', 'camel', 'sand', 'green', 'blue'],
  white: ['navy', 'camel', 'green', 'grey', 'blue', 'black', 'brown', 'rust', 'sand'],
  rust: ['navy', 'sand', 'camel', 'grey', 'white', 'blue'],
  brown: ['white', 'sand', 'camel', 'navy', 'blue', 'green'],
  neutral: ['navy', 'white', 'camel', 'green', 'grey', 'blue'],
};

/**
 * Scores whether `candidate` (in `candSlot`) is menswear-compatible with the
 * currently selected `anchors` (`[slot, item][]`). Returns `null` if incompatible.
 */
export function scoreItemCompatibility(
  candidate: ClosetItem,
  candSlot: TryOnSlotKey,
  anchors: Array<{ slot: TryOnSlotKey; item: ClosetItem }>,
  palette: OwnerColorPalette,
): CompatibleItemMatch | null {
  if (anchors.length === 0) return null;

  let score = 55;
  let reason = 'Versatile match';

  const candSub = `${candidate.category} ${candidate.subcategory} ${candidate.name}`.toLowerCase();
  const candTier = detectFormalityTier(candidate, candSlot);
  const candRgb = hexToRgb(candidate.colorHex);
  const candBucket = detectColorBucket(candidate);
  const candBold = isBoldPattern(candidate);

  const anchorSlots = new Map<TryOnSlotKey, ClosetItem>();
  for (const a of anchors) anchorSlots.set(a.slot, a.item);

  const hasTailoredAnchor = anchors.some(
    (a) => detectFormalityTier(a.item, a.slot) === 3 || a.slot === 'neckwear',
  );
  const hasSportOrShortsAnchor = anchors.some((a) => {
    const t = `${a.item.subcategory} ${a.item.name}`.toLowerCase();
    return (
      detectFormalityTier(a.item, a.slot) === 0 ||
      t.includes('short') ||
      t.includes('swim') ||
      t.includes('trunk')
    );
  });

  // 1. Formality & Silhouette Guardrails
  if (hasTailoredAnchor) {
    if (
      candTier === 0 ||
      candSub.includes('short') ||
      candSub.includes('swim') ||
      candSub.includes('running') ||
      candSub.includes('hoodie') ||
      candSub.includes('t-shirt') ||
      candSub.includes('tee') ||
      candSub.includes('cap') ||
      candSub.includes('beanie')
    ) {
      return null;
    }
    if (candTier >= 2) {
      score += 16;
      reason = 'Tailored smart-casual fit';
    }
  }

  if (hasSportOrShortsAnchor) {
    if (
      candTier === 3 ||
      candSlot === 'neckwear' ||
      candSub.includes('blazer') ||
      candSub.includes('suit') ||
      candSub.includes('topcoat') ||
      candSub.includes('parka') ||
      candSub.includes('dress') ||
      candSub.includes('oxford shoe')
    ) {
      return null;
    }
    if (candSub.includes('polo') || candSub.includes('tee') || candSub.includes('sneaker') || candSub.includes('woven') || candSub.includes('sunglass')) {
      score += 14;
      reason = 'Relaxed warm-weather pairing';
    }
  }

  // 2. Upper-Layer (`top` <-> `outer`) Compatibility
  if (candSlot === 'outer' && anchorSlots.has('top')) {
    const topIt = anchorSlots.get('top')!;
    const topSub = `${topIt.subcategory} ${topIt.name}`.toLowerCase();
    const topIsTee = topSub.includes('t-shirt') || topSub.includes('tee');
    if (topIsTee && (candSub.includes('suit') || candSub.includes('quarter'))) {
      return null;
    }
    if (!topIsTee && (candSub.includes('blazer') || candSub.includes('quarter') || candSub.includes('crewneck') || candSub.includes('jacket'))) {
      score += 18;
      reason = `Layers cleanly over ${topIt.subcategory || 'shirt'}`;
    } else if (topIsTee && (candSub.includes('jacket') || candSub.includes('fleece') || candSub.includes('chore') || candSub.includes('hoodie'))) {
      score += 18;
      reason = `Wears open over ${topIt.subcategory || 'tee'}`;
    }
  }

  if (candSlot === 'top' && anchorSlots.has('outer')) {
    const outIt = anchorSlots.get('outer')!;
    const outSub = `${outIt.subcategory} ${outIt.name}`.toLowerCase();
    const candIsTee = candSub.includes('t-shirt') || candSub.includes('tee');
    if (candIsTee && (outIt.category === 'Tailoring & Formal' || outSub.includes('suit') || outSub.includes('quarter'))) {
      return null;
    }
    if (!candIsTee) {
      score += 16;
      reason = `Collar frames ${outIt.subcategory || 'outer layer'}`;
    }
  }

  if (candSlot === 'neckwear' && anchorSlots.has('top')) {
    const topSub = `${anchorSlots.get('top')!.subcategory} ${anchorSlots.get('top')!.name}`.toLowerCase();
    if (topSub.includes('t-shirt') || topSub.includes('tee') || topSub.includes('polo')) {
      return null;
    }
  }

  // 3. Leather Coordination (`shoes` <-> `belt` <-> `watch`)
  const leatherSlots: TryOnSlotKey[] = ['shoes', 'belt', 'watch'];
  if (leatherSlots.includes(candSlot)) {
    const candTone = detectLeatherTone(candidate);
    const isWovenOrRope =
      candSub.includes('woven') ||
      candSub.includes('rope') ||
      candSub.includes('sneaker') ||
      candSub.includes('canvas');

    for (const ls of leatherSlots) {
      if (ls === candSlot || !anchorSlots.has(ls)) continue;
      const other = anchorSlots.get(ls)!;
      const otherSub = `${other.subcategory} ${other.name}`.toLowerCase();
      const otherWhiteSneaker =
        ls === 'shoes' && otherSub.includes('sneaker') && detectColorBucket(other) === 'white';
      if (otherWhiteSneaker) {
        score += 10;
        continue;
      }
      const otherTone = detectLeatherTone(other);
      if (candTone === 'black' && (otherTone === 'brown' || otherTone === 'tan') && !isWovenOrRope) {
        return null;
      }
      if ((candTone === 'brown' || candTone === 'tan') && otherTone === 'black' && !isWovenOrRope) {
        return null;
      }
      if (candTone !== 'neutral' && candTone === otherTone) {
        score += 28;
        reason = `Matches ${other.color.toLowerCase()} leather`;
      } else if (
        (candTone === 'brown' && otherTone === 'tan') ||
        (candTone === 'tan' && otherTone === 'brown')
      ) {
        score += 20;
        reason = 'Warm brown/tan leather harmony';
      }
    }
  }

  // 4. Pattern Clash Prevention & Garment Color Contrast
  const garmentSlots: TryOnSlotKey[] = ['top', 'outer', 'bottom', 'neckwear'];
  if (garmentSlots.includes(candSlot)) {
    for (const a of anchors) {
      if (!garmentSlots.includes(a.slot) || a.slot === candSlot) continue;

      // Never clash two bold patterns right next to each other
      if (candBold && isBoldPattern(a.item)) {
        return null;
      }
      if (!candBold && isBoldPattern(a.item)) {
        score += 14;
        reason = `Solid anchor balances ${a.item.pattern.toLowerCase()}`;
      }

      const aRgb = hexToRgb(a.item.colorHex);
      const dist = colorDistance(candRgb, aRgb);
      const aBucket = detectColorBucket(a.item);

      // Avoid muddy near-identical top + bottom twins (except deliberate matched suiting!)
      const isMatchedSuit =
        (candSlot === 'bottom' && a.slot === 'outer' && candSub.includes('suit') && a.item.category === 'Tailoring & Formal') ||
        (candSlot === 'outer' && a.slot === 'bottom' && a.item.subcategory.toLowerCase().includes('suit') && candidate.category === 'Tailoring & Formal');

      if (isMatchedSuit && candBucket === aBucket) {
        score += 32;
        reason = 'Matched suit pairing';
        continue;
      }

      if (
        ((candSlot === 'bottom' && (a.slot === 'top' || a.slot === 'outer')) ||
          ((candSlot === 'top' || candSlot === 'outer') && a.slot === 'bottom')) &&
        (dist < 32 || (candBucket === aBucket && candBucket !== 'black'))
      ) {
        return null;
      }

      // Layer contrast between `top` and `outer`
      if (
        ((candSlot === 'top' && a.slot === 'outer') || (candSlot === 'outer' && a.slot === 'top')) &&
        dist < 28
      ) {
        return null;
      }

      const goodPartners = HARMONIOUS_COLOR_PAIRS[aBucket] ?? HARMONIOUS_COLOR_PAIRS.neutral;
      if (goodPartners.includes(candBucket)) {
        score += 18;
        if (reason === 'Versatile match') {
          reason = `Pairs with ${a.item.color}`;
        }
      } else {
        score -= 10;
      }
    }
  } else {
    // Accessories (eyewear, hats, watches, belts) — reward harmony with anchor garment colors
    for (const a of anchors) {
      const aBucket = detectColorBucket(a.item);
      if (candBucket === aBucket || ['brown', 'tan', 'black', 'grey', 'navy'].includes(candBucket)) {
        score += 6;
      }
    }
  }

  // 5. Flattering Color Palette Bonus
  const palMatch = matchItemToPalette(candidate, palette);
  if (palMatch && palMatch.isStrongMatch) {
    score += 9;
  }

  if (score < 52) return null;

  return {
    item: candidate,
    slot: candSlot,
    score,
    reason,
  };
}

export function getCompatibleRecommendationsBySlot(
  allItems: ClosetItem[],
  selectedSlots: Record<string, string | null>,
  slotDefs: Array<{ key: TryOnSlotKey; label: string }>,
  palette: OwnerColorPalette,
): CompatibleSlotGroup[] {
  const byId = new Map<string, ClosetItem>();
  for (const it of allItems) {
    if (!it.archived) byId.set(it.id, it);
  }

  const allAnchors: Array<{ slot: TryOnSlotKey; item: ClosetItem }> = [];
  for (const s of slotDefs) {
    const id = selectedSlots[s.key];
    const it = id ? byId.get(id) : undefined;
    if (it) allAnchors.push({ slot: s.key, item: it });
  }

  if (allAnchors.length === 0) return [];

  const groups: CompatibleSlotGroup[] = [];
  for (const s of slotDefs) {
    const isFilled = Boolean(selectedSlots[s.key]);
    // Score against all OTHER selected anchors (or all anchors when slot is unfilled)
    const anchorsForSlot = allAnchors.filter((a) => a.slot !== s.key);
    const effectiveAnchors = anchorsForSlot.length > 0 ? anchorsForSlot : allAnchors;

    const candidates = allItems.filter(
      (it) => !it.archived && classifyTryOnSlot(it) === s.key && it.id !== selectedSlots[s.key],
    );

    const matches: CompatibleItemMatch[] = [];
    for (const cand of candidates) {
      const m = scoreItemCompatibility(cand, s.key, effectiveAnchors, palette);
      if (m) matches.push(m);
    }

    matches.sort((a, b) => b.score - a.score);
    if (matches.length > 0) {
      groups.push({
        slot: s.key,
        label: s.label,
        isFilled,
        matches,
      });
    }
  }

  // Show unfilled clothing types first so the user immediately sees what completes the outfit!
  groups.sort((a, b) => Number(a.isFilled) - Number(b.isFilled));
  return groups;
}
