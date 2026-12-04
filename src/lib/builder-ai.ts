import type { ClosetItem } from '../types';
import {
  classifyTryOnSlot,
  isDressOrOnePiece,
  matchItemToPalette,
  type OwnerColorPalette,
  type TryOnSlotKey,
} from './best-colors';
import { scoreItemCompatibility } from './compatibility';
import type { OutfitOccasion } from './persistence';
import { detectGarmentColorBucket, inferItemStyles } from './style-taxonomy';
import { parsePackerDirectives } from './trip-packer';
import {
  computeOutfitSignature,
  type GarmentCueId,
  inferItemColorShades,
  inferItemFormalities,
  inferItemPatterns,
  inferItemSeasons,
  shadesMatchColorSelection,
} from './unified-filters';

export type BuilderFormalityChoice =
  | 'Any'
  | 'Casual'
  | 'Smart Casual'
  | 'Business / Formal'
  | 'Active / Golf';

export type BuilderWarmthChoice = 'Any' | 'Warm' | 'Mild' | 'Cold';

export type BuilderGarmentCue = GarmentCueId;

export interface BuilderInputGoal {
  lockedSlots: Record<string, string | null>;
  formality: BuilderFormalityChoice;
  warmth: BuilderWarmthChoice;
  cues: BuilderGarmentCue[];
  description: string;
  colorFilter?: {
    colorFamilies: string[];
    colorShades: string[];
  };
}

export interface BuilderSuggestedOutfit {
  id: string;
  signature: string;
  title: string;
  rationale: string;
  occasion: OutfitOccasion;
  weather: 'Warm' | 'Mild' | 'Cold';
  formality: 'Casual' | 'Smart Casual' | 'Formal';
  slots: Record<TryOnSlotKey, string | null>;
  lockedSlotKeys: TryOnSlotKey[];
  score: number;
}

const ORDERED_SLOTS: TryOnSlotKey[] = [
  'top',
  'outer',
  'bottom',
  'shoes',
  'belt',
  'watch',
  'eyewear',
  'neckwear',
  'hat',
  'gloves',
];

function emptySlots(): Record<TryOnSlotKey, string | null> {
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
    gloves: null,
  };
}

function isShortSleeveTop(it: ClosetItem): boolean {
  const txt = `${it.subcategory} ${it.name}`.toLowerCase();
  if (txt.includes('long-sleeve') || txt.includes('long sleeve')) return false;
  return (
    txt.includes('short-sleeve') ||
    txt.includes('short sleeve') ||
    txt.includes('polo') ||
    txt.includes('t-shirt') ||
    txt.includes('tee')
  );
}

function isLongSleeveTop(it: ClosetItem): boolean {
  const txt = `${it.subcategory} ${it.name}`.toLowerCase();
  if ((txt.includes('short-sleeve') || txt.includes('short sleeve')) && !txt.includes('long')) {
    return false;
  }
  return (
    txt.includes('long-sleeve') ||
    txt.includes('long sleeve') ||
    txt.includes('henley') ||
    txt.includes('oxford') ||
    txt.includes('dress shirt') ||
    txt.includes('button-down') ||
    txt.includes('casual shirt') ||
    txt.includes('flannel') ||
    txt.includes('linen shirt') ||
    txt.includes('chambray')
  );
}

function isSweaterOrKnitOuter(it: ClosetItem): boolean {
  const txt = `${it.subcategory} ${it.name}`.toLowerCase();
  return (
    (it.category === 'Sweaters & Knits' ||
      /sweater|crewneck|quarter-zip|half-zip|cardigan|hoodie|seawool|cashmere|merino|donegal/.test(
        txt,
      )) &&
    !/blazer|suit|sport coat|parka|topcoat/.test(txt)
  );
}

function isJacketOrBlazerOuter(it: ClosetItem): boolean {
  const txt = `${it.subcategory} ${it.name}`.toLowerCase();
  return (
    it.category === 'Outerwear' ||
    it.category === 'Tailoring & Formal' ||
    /blazer|suit|sport coat|jacket|coat|parka|vest|overshirt|chore/.test(txt)
  );
}

function isShortsBottom(it: ClosetItem): boolean {
  const txt = `${it.subcategory} ${it.name}`.toLowerCase();
  return /\bshorts\b|swim|trunk/.test(txt);
}

function shortPieceLabel(it: ClosetItem): string {
  const cleaned = it.name
    .replace(/\b(Men's|Mens|Unisex|Classic|Fit|Slim|Tailored|Stretch)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= 28) return cleaned;
  return `${it.color.split('/')[0].trim()} ${it.subcategory || it.category}`.trim();
}

/**
 * Generates diverse, high-taste AI outfit suggestions around the user's Step A inputs,
 * strictly excluding any outfit signature in `rejectedSignatures` or `excludeSignatures`.
 */
export function generateBuilderSuggestions(params: {
  goal: BuilderInputGoal;
  items: ClosetItem[];
  palette: OwnerColorPalette;
  rejectedSignatures: Set<string>;
  excludeSignatures?: Set<string>;
  desiredCount?: number;
  seed?: number;
}): BuilderSuggestedOutfit[] {
  const {
    goal,
    items,
    palette,
    rejectedSignatures,
    excludeSignatures = new Set<string>(),
    desiredCount = 4,
    seed = 0,
  } = params;

  const activePool = items.filter((i) => !i.archived);
  const byId = new Map(activePool.map((i) => [i.id, i]));
  const dir = parsePackerDirectives(goal.description);
  const qLow = goal.description.trim().toLowerCase();

  // Combine explicit Step A pills + natural-language cues from the description box
  const cues = new Set<BuilderGarmentCue>(goal.cues);
  if (/\bshort[-\s]?sleeve\b/.test(qLow)) cues.add('short-sleeve');
  if (/\blong[-\s]?sleeve\b/.test(qLow)) cues.add('long-sleeve');
  if (/\b(sweater|knit|crewneck|quarter[-\s]?zip|cardigan|cashmere)\b/.test(qLow)) {
    cues.add('sweater');
  }
  if (/\b(jacket|blazer|coat|sport\s*coat|suit|overshirt)\b/.test(qLow) && !dir.noBlazer) {
    cues.add('jacket');
  }
  if (/\b(long\s+pants?|trousers?|chinos?|jeans?|slacks|pants)\b/.test(qLow) || dir.noShorts) {
    cues.add('long-pants');
  }
  if (/\bshorts\b/.test(qLow) && !dir.noShorts) {
    cues.add('shorts');
  }

  const effWarmth: 'Warm' | 'Mild' | 'Cold' =
    goal.warmth !== 'Any'
      ? goal.warmth
      : dir.promptClimate
        ? dir.promptClimate
        : cues.has('shorts') || (cues.has('short-sleeve') && !cues.has('sweater') && !cues.has('jacket'))
          ? 'Warm'
          : cues.has('sweater') || cues.has('jacket')
            ? 'Cold'
            : 'Mild';

  const effFormality: BuilderFormalityChoice =
    goal.formality !== 'Any'
      ? goal.formality
      : dir.wantsDressy
        ? /\b(suit|formal|wedding|tie|business)\b/.test(qLow)
          ? 'Business / Formal'
          : 'Smart Casual'
        : dir.wantsRelaxed
          ? 'Casual'
          : dir.wantsActive
            ? 'Active / Golf'
            : 'Any';

  // Extract locked items from Step A
  const lockedMap = emptySlots();
  const lockedSlotKeys: TryOnSlotKey[] = [];
  for (const sl of ORDERED_SLOTS) {
    const id = goal.lockedSlots[sl];
    if (id && byId.has(id)) {
      lockedMap[sl] = id;
      lockedSlotKeys.push(sl);
    }
  }

  // Score candidate items for each unlocked slot
  const scoreCandidate = (it: ClosetItem, sl: TryOnSlotKey): number => {
    const txt = `${it.name} ${it.subcategory} ${it.category} ${it.material} ${it.color} ${it.designer} ${it.notes ?? ''}`.toLowerCase();

    // Hard exclusions from description
    for (const ex of dir.excludedColorWords) {
      if (txt.includes(ex)) return -9999;
    }
    if (dir.noJeans && /jean|denim/.test(txt)) return -9999;
    if (dir.noSneakers && /sneaker|running/.test(txt)) return -9999;
    if (dir.noBlazer && /blazer|suit|sport coat/.test(txt)) return -9999;
    if (dir.noTie && sl === 'neckwear') return -9999;

    // Hard silhouette cues from Coverage & Layers filter
    if (sl === 'bottom') {
      const sh = isShortsBottom(it);
      const isSkirt = /\bskirt\b/.test(txt);
      if (cues.has('long-pants') && !cues.has('shorts') && !cues.has('skirt') && (sh || isSkirt)) {
        return -9999;
      }
      if (cues.has('shorts') && !cues.has('long-pants') && !cues.has('skirt') && !sh) {
        return -9999;
      }
      if (cues.has('skirt') && !cues.has('long-pants') && !cues.has('shorts') && !isSkirt) {
        return -9999;
      }
      if (effWarmth === 'Cold' && sh && !cues.has('shorts')) return -9999;
      if (effFormality === 'Business / Formal' && sh) return -9999;
    }
    if (sl === 'top') {
      const isOnePiece = isDressOrOnePiece(it);
      if (cues.has('dress') && !cues.has('short-sleeve') && !cues.has('long-sleeve') && !isOnePiece) {
        return -9999;
      }
      if (!cues.has('dress')) {
        if (cues.has('short-sleeve') && !cues.has('long-sleeve') && !isShortSleeveTop(it)) {
          return -9999;
        }
        if (cues.has('long-sleeve') && !cues.has('short-sleeve') && !isLongSleeveTop(it)) {
          return -9999;
        }
      }
    }
    if (sl === 'outer') {
      const isSw = isSweaterOrKnitOuter(it);
      const isJk = isJacketOrBlazerOuter(it);
      if (cues.has('sweater') && !cues.has('jacket') && !isSw) return -9999;
      if (cues.has('jacket') && !cues.has('sweater') && !isJk) return -9999;
    }

    let sc = 50;
    const itemSeasons = inferItemSeasons(it);
    const itemForms = inferItemFormalities(it);
    const itemShades = inferItemColorShades(it);
    const itemStyles = inferItemStyles(it);
    const itemPats = inferItemPatterns(it);

    // Warmth scoring
    if (effWarmth === 'Warm') {
      if (itemSeasons.includes('warm')) sc += 22;
      if (/linen|polo|short-sleeve|t-shirt|tee|shorts|breathable/.test(txt)) sc += 15;
      if (/heavy|parka|flannel|corduroy|fair isle|tweed|beanie/.test(txt)) sc -= 45;
    } else if (effWarmth === 'Cold') {
      if (itemSeasons.includes('cold')) sc += 22;
      if (/sweater|cashmere|wool|merino|donegal|flannel|corduroy|jacket|coat|blazer|chino|jean|boot/.test(txt)) {
        sc += 15;
      }
      if (/linen|swim|sandal|slide/.test(txt)) sc -= 35;
    } else {
      if (itemSeasons.includes('mild') || itemSeasons.includes('year-round')) sc += 18;
      if (/swim|heavy parka|beanie/.test(txt)) sc -= 35;
    }

    // Formality scoring
    if (effFormality === 'Casual') {
      if (itemForms.includes('Casual')) sc += 22;
      if (/suit|necktie|bow tie|dress shoe/.test(txt)) sc -= 45;
    } else if (effFormality === 'Smart Casual') {
      if (itemForms.includes('Smart Casual')) sc += 26;
      if (/oxford|polo|cashmere|merino|donegal|quarter-zip|blazer|chino|trouser|loafer|leather sneaker/.test(txt)) {
        sc += 16;
      }
      if (/graphic|running|swim|nyrr|marathon|hoodie/.test(txt)) sc -= 38;
    } else if (effFormality === 'Business / Formal') {
      if (itemForms.includes('Business / Formal') || itemForms.includes('Smart Casual')) sc += 28;
      if (/suit|blazer|dress shirt|oxford|trouser|chino|dress shoe|loafer|necktie|belt/.test(txt)) {
        sc += 24;
      }
      if (/t-shirt|tee|hoodie|shorts|swim|sandal|slide|graphic/.test(txt)) sc -= 55;
    } else if (effFormality === 'Active / Golf') {
      if (itemForms.includes('Active') || itemStyles.includes('country-club')) sc += 28;
      if (/polo|performance|quarter-zip|stretch|chino|shorts|sneaker|cap|golf/.test(txt)) sc += 22;
      if (/suit|blazer|dress shirt|necktie|loafer|dress shoe/.test(txt)) sc -= 45;
    }

    // Color & pattern cues from description + active Color filter
    if (dir.preferredShades.length > 0 && dir.preferredShades.some((s) => itemShades.includes(s))) {
      sc += 34;
    }
    if (
      goal.colorFilter &&
      (goal.colorFilter.colorFamilies.length > 0 || goal.colorFilter.colorShades.length > 0) &&
      shadesMatchColorSelection(itemShades, goal.colorFilter)
    ) {
      sc += 32;
    }
    if (dir.wantsPatternMix && itemPats.some((p) => p !== 'solid')) {
      sc += 24;
    }
    for (const st of dir.preferredStyles) {
      if (itemStyles.includes(st)) sc += 24;
    }
    for (const mat of dir.preferredMaterials) {
      if (txt.includes(mat)) sc += 26;
    }

    // Direct keyword hits against item name/subcategory/brand
    const kwTokens = qLow
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !['want', 'wear', 'with', 'outfit', 'something', 'clothes', 'look'].includes(w));
    for (const kw of kwTokens) {
      if (txt.includes(kw)) sc += 14;
    }

    // Best Colors bonus
    if (matchItemToPalette(it, palette)?.isStrongMatch) {
      sc += dir.wantsBestColors ? 28 : 10;
    }

    return sc;
  };

  const candidatesBySlot: Record<TryOnSlotKey, ClosetItem[]> = {
    top: [],
    outer: [],
    bottom: [],
    shoes: [],
    belt: [],
    watch: [],
    eyewear: [],
    neckwear: [],
    hat: [],
    gloves: [],
  };

  for (const sl of ORDERED_SLOTS) {
    if (lockedMap[sl]) {
      candidatesBySlot[sl] = [byId.get(lockedMap[sl]!)!];
      continue;
    }
    const scored = activePool
      .filter((it) => classifyTryOnSlot(it) === sl)
      .map((it) => ({ it, s: scoreCandidate(it, sl) }))
      .filter((x) => x.s > -1000)
      .sort((a, b) => b.s - a.s);
    candidatesBySlot[sl] = scored.slice(0, 14).map((x) => x.it);
  }

  // Decide whether outer layer should be included when unlocked
  const wantsOuterAlways =
    Boolean(lockedMap.outer) ||
    cues.has('sweater') ||
    cues.has('jacket') ||
    dir.wantsLayered ||
    effWarmth === 'Cold' ||
    effFormality === 'Business / Formal';

  const results: BuilderSuggestedOutfit[] = [];
  const usedPrimaryIds = new Map<string, number>();
  const maxAttempts = 48;

  for (let attempt = 0; attempt < maxAttempts && results.length < desiredCount; attempt++) {
    const slots = { ...lockedMap };
    const rot = attempt + seed * 5;

    const currentAnchors = (): Array<{ slot: TryOnSlotKey; item: ClosetItem }> =>
      ORDERED_SLOTS.filter((s) => Boolean(slots[s]) && byId.has(slots[s]!)).map((s) => ({
        slot: s,
        item: byId.get(slots[s]!)!,
      }));

    const pickCompatible = (
      sl: TryOnSlotKey,
      preferFresh: boolean,
      offsetIndex: number,
    ): ClosetItem | null => {
      const pool = candidatesBySlot[sl];
      if (pool.length === 0) return null;
      const anchors = currentAnchors();
      const ranked = pool
        .map((cand, idx) => {
          const baseRank = Math.max(0, 28 - idx * 2);
          let compatScore = 68;
          if (anchors.length > 0) {
            const cm = scoreItemCompatibility(cand, sl, anchors, palette);
            if (!cm) return null;
            compatScore = cm.score;
          }
          const uses = usedPrimaryIds.get(cand.id) ?? 0;
          const diversityAdj = preferFresh ? -uses * 28 : -uses * 10;
          const jitter = ((idx * 13 + offsetIndex * 19) % 15) - 7;
          return { cand, total: compatScore + baseRank + diversityAdj + jitter };
        })
        .filter((x): x is { cand: ClosetItem; total: number } => x !== null)
        .sort((a, b) => b.total - a.total);

      if (ranked.length === 0) return pool[offsetIndex % pool.length];
      return ranked[0].cand;
    };

    // Determine upper-body structure for this option (solo top vs solo pullover sweater vs layered top + outer)
    const includeOuter =
      wantsOuterAlways || (effWarmth === 'Mild' && attempt % 2 === 1 && candidatesBySlot.outer.length > 0);

    if (includeOuter && !slots.outer) {
      const pickedOuter = pickCompatible('outer', true, rot);
      if (pickedOuter) slots.outer = pickedOuter.id;
    }

    const outerObj = slots.outer ? byId.get(slots.outer) : undefined;
    const outerNeedsShirtUnder =
      outerObj &&
      (isJacketOrBlazerOuter(outerObj) ||
        /quarter-zip|half-zip|cardigan|vest/.test(`${outerObj.subcategory} ${outerObj.name}`.toLowerCase()) ||
        cues.has('short-sleeve') ||
        cues.has('long-sleeve'));

    if (!slots.top && (!outerObj || outerNeedsShirtUnder || attempt % 3 === 2)) {
      const pickedTop = pickCompatible('top', true, rot + 1);
      if (pickedTop) slots.top = pickedTop.id;
    }

    const topObj = slots.top ? byId.get(slots.top) : undefined;
    const wearingDress = isDressOrOnePiece(topObj);
    if (wearingDress) {
      slots.bottom = null;
    } else if (!slots.bottom) {
      const pickedBottom = pickCompatible('bottom', attempt > 0, rot + 2);
      if (pickedBottom) slots.bottom = pickedBottom.id;
    }

    if (!slots.shoes) {
      const pickedShoes = pickCompatible('shoes', attempt > 1, rot + 3);
      if (pickedShoes) slots.shoes = pickedShoes.id;
    }

    // Tasteful accessories when unlocked
    const botObj = slots.bottom ? byId.get(slots.bottom) : undefined;
    const wearingShorts = botObj ? isShortsBottom(botObj) : false;

    if (
      !slots.belt &&
      !wearingShorts &&
      (effFormality === 'Business / Formal' ||
        effFormality === 'Smart Casual' ||
        attempt % 2 === 0)
    ) {
      const pickedBelt = pickCompatible('belt', false, rot);
      if (pickedBelt) slots.belt = pickedBelt.id;
    }

    if (!slots.watch && attempt % 2 === 0) {
      const pickedWatch = pickCompatible('watch', false, rot + 1);
      if (pickedWatch) slots.watch = pickedWatch.id;
    }

    if (!slots.eyewear && effWarmth === 'Warm' && attempt % 2 === 1) {
      const pickedEye = pickCompatible('eyewear', false, rot);
      if (pickedEye) slots.eyewear = pickedEye.id;
    }

    if (
      !slots.neckwear &&
      !dir.noTie &&
      outerObj &&
      /blazer|suit|sport coat/.test(`${outerObj.subcategory} ${outerObj.name}`.toLowerCase()) &&
      effFormality === 'Business / Formal'
    ) {
      const pickedTie = pickCompatible('neckwear', false, rot);
      if (pickedTie) slots.neckwear = pickedTie.id;
    }

    // Must have at least an upper + bottom
    if ((!slots.top && !slots.outer) || !slots.bottom) continue;

    const sig = computeOutfitSignature(slots);
    if (rejectedSignatures.has(sig) || excludeSignatures.has(sig)) continue;
    if (results.some((r) => r.signature === sig)) continue;

    // Also ensure core 3-piece visual combination differs across the 4 cards!
    const coreKey = `${slots.top ?? '-'}+${slots.outer ?? '-'}+${slots.bottom ?? '-'}`;
    if (results.some((r) => `${r.slots.top ?? '-'}+${r.slots.outer ?? '-'}+${r.slots.bottom ?? '-'}` === coreKey)) {
      continue;
    }

    // Record usage so next cards diversify
    for (const k of ['top', 'outer', 'bottom', 'shoes'] as TryOnSlotKey[]) {
      const pid = slots[k];
      if (pid && !lockedSlotKeys.includes(k)) {
        usedPrimaryIds.set(pid, (usedPrimaryIds.get(pid) ?? 0) + 1);
      }
    }

    const topIt = slots.top ? byId.get(slots.top) : undefined;
    const outIt = slots.outer ? byId.get(slots.outer) : undefined;
    const botIt = slots.bottom ? byId.get(slots.bottom)! : undefined;
    const shoeIt = slots.shoes ? byId.get(slots.shoes) : undefined;

    const upperTitle =
      topIt && outIt
        ? `${shortPieceLabel(outIt)} over ${shortPieceLabel(topIt)}`
        : shortPieceLabel((outIt ?? topIt)!);
    const title = botIt ? `${upperTitle} + ${shortPieceLabel(botIt)}` : upperTitle;

    const allPieces = ORDERED_SLOTS.map((s) => (slots[s] ? byId.get(slots[s]!) : undefined)).filter(
      (x): x is ClosetItem => Boolean(x),
    );
    const bestColorHits = allPieces.filter((p) => matchItemToPalette(p, palette)?.isStrongMatch).length;
    const colorBuckets = Array.from(new Set(allPieces.slice(0, 3).map(detectGarmentColorBucket)));

    const whyParts: string[] = [];
    if (lockedSlotKeys.length > 0) {
      whyParts.push(
        `Built around your ${lockedSlotKeys.length === 1 ? 'selected piece' : `${lockedSlotKeys.length} selected pieces`}`,
      );
    }
    if (topIt && outIt) whyParts.push('layered warmth');
    else if (wearingShorts) whyParts.push('breezy warm-weather cut');
    if (colorBuckets.length > 0) whyParts.push(`${colorBuckets.join(' + ')} harmony`);
    if (bestColorHits >= 2) whyParts.push(`${bestColorHits} in Your Colors`);
    if (shoeIt) whyParts.push(`finished with ${shortPieceLabel(shoeIt)}`);

    const occasion: OutfitOccasion =
      effFormality === 'Business / Formal'
        ? 'Work'
        : effFormality === 'Active / Golf'
          ? 'Golf'
          : effFormality === 'Smart Casual'
            ? 'Date Night'
            : wearingShorts
              ? 'Bellport'
              : 'Weekend';

    const cardFormality: 'Casual' | 'Smart Casual' | 'Formal' =
      effFormality === 'Business / Formal'
        ? 'Formal'
        : effFormality === 'Smart Casual'
          ? 'Smart Casual'
          : outIt && /blazer|suit/.test(`${outIt.subcategory} ${outIt.name}`.toLowerCase())
            ? 'Smart Casual'
            : 'Casual';

    results.push({
      id: `sug-${sig}`,
      signature: sig,
      title,
      rationale: whyParts.join(' · '),
      occasion,
      weather: effWarmth,
      formality: cardFormality,
      slots,
      lockedSlotKeys,
      score: 90 - results.length * 2,
    });
  }

  return results;
}
