import type { ClosetItem, OwnerId } from '../types';
import {
  classifyTryOnSlot,
  isDressOrOnePiece,
  matchItemToPalette,
  type OwnerColorPalette,
  type TryOnSlotKey,
} from './best-colors';
import type { TripPlannedOutfit } from './persistence';
import { detectGarmentColorBucket } from './style-taxonomy';
import {
  generateSuitcasePermutations,
  isBeachFootwearItem,
  isSwimwearItem,
  parsePackerDirectives,
  type ResolvedClimate,
} from './trip-packer';

export interface ParsedPackingEntry {
  rawLine: string;
  label: string;
  count: number;
  ignored: boolean;
  ignoreReason?: string;
}

export interface PackingListLineMatch {
  entry: ParsedPackingEntry;
  matchedItems: ClosetItem[];
  shortfall: number;
}

export interface PackingListImportResult {
  itemIds: string[];
  plannedOutfits: TripPlannedOutfit[];
  lineMatches: PackingListLineMatch[];
  skippedLines: ParsedPackingEntry[];
  days: number;
  inferredDays: number | null;
  summary: string;
}

const HEADER_ONLY_RX =
  /^(clothes|clothing|apparel|wardrobe|packing\s*list|to\s*pack|essentials|misc|outfits?)$/i;

const IGNORE_BASICS_RX =
  /\b(underwear|underpants|boxers?|briefs?|panties|undies|bras?|bralettes?|socks?|no[-\s]?show\s*socks?|undershirts?|toiletries|toothbrush|toothpaste|deodorant|sunscreen|shampoo|razor|charger|chargers|cables?|passport|wallet|keys|meds|medication|contacts|retainer|glasses\s*case|laundry\s*bag)\b/i;

function cleanLinePrefix(line: string): string {
  return line
    .replace(/^\[\s*[xX✓]?\s*\]\s*/, '')
    .replace(/^[\s•·\-*–—☐☑✓✔○◯◦]+\s*/, '')
    .replace(/^\d+[.)]\s+/, '')
    .trim();
}

export function parsePackingListText(rawText: string): {
  entries: ParsedPackingEntry[];
  inferredDays: number | null;
} {
  const rawLines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const entries: ParsedPackingEntry[] = [];
  let inferredDays: number | null = null;

  for (const rawLine of rawLines) {
    // Check explicit "N days" / "N nights" hint on any line
    const daysHint = /\b(\d{1,2})\s*(?:days?|nights?)\b/i.exec(rawLine);
    if (daysHint) {
      const n = parseInt(daysHint[1], 10);
      if (n >= 1 && n <= 21) inferredDays = n;
      // If the line is ONLY a duration like "7 days" or "Trip: 7 days", don't treat as clothing
      if (/^(?:trip|for|duration)?\s*:?\s*\d{1,2}\s*(?:days?|nights?)\s*$/i.test(rawLine)) {
        continue;
      }
    }

    const cleaned = cleanLinePrefix(rawLine);
    if (!cleaned || HEADER_ONLY_RX.test(cleaned)) continue;

    let count = 1;
    let label = cleaned;

    // Trailing count: "Polos x3", "Shorts × 5", "Long pants (2)", "T shirts - 3"
    const trailX = /\s*(?:x|×|\*)\s*(\d{1,2})\s*$/i.exec(label);
    const trailParen = /\s*\(\s*(\d{1,2})\s*\)\s*$/.exec(label);
    const trailDash = /\s*[-–:]\s*(\d{1,2})\s*$/.exec(label);
    const leadX = /^(\d{1,2})\s*(?:x|×|\*|pairs?\s+of)?\s+(.+)$/i.exec(label);

    if (trailX) {
      count = Math.max(1, Math.min(14, parseInt(trailX[1], 10)));
      label = label.slice(0, trailX.index).trim();
    } else if (trailParen) {
      count = Math.max(1, Math.min(14, parseInt(trailParen[1], 10)));
      label = label.slice(0, trailParen.index).trim();
    } else if (trailDash) {
      count = Math.max(1, Math.min(14, parseInt(trailDash[1], 10)));
      label = label.slice(0, trailDash.index).trim();
    } else if (leadX) {
      count = Math.max(1, Math.min(14, parseInt(leadX[1], 10)));
      label = leadX[2].trim();
    }

    if (!label) continue;

    const isIgnored = IGNORE_BASICS_RX.test(label);
    if (isIgnored && /\b(underwear|boxers?|briefs?|panties|undies)\b/i.test(label) && count > 1) {
      // e.g. "Underwear x7" strongly hints at a 7-day trip!
      if (!inferredDays) inferredDays = Math.min(21, count);
    }

    entries.push({
      rawLine,
      label,
      count,
      ignored: isIgnored,
      ignoreReason: isIgnored ? 'Basics / non-closet item' : undefined,
    });
  }

  return { entries, inferredDays };
}

function isAthleticShorts(it: ClosetItem): boolean {
  const txt = `${it.subcategory} ${it.name} ${it.designer}`.toLowerCase();
  return /\b(running|athletic|gym|dri-?fit|asics|nike|new balance|c9|champion|workout)\b/.test(txt);
}

function isHeavyWinterKnit(it: ClosetItem): boolean {
  const txt = `${it.subcategory} ${it.name} ${it.material} ${it.weightNote ?? ''}`.toLowerCase();
  return /\b(chunky|heavy|fair\s*isle|donegal|parka|puffer|turtleneck|cable\s*knit|winter)\b/.test(
    txt,
  );
}

function isLongSleeveShirt(it: ClosetItem): boolean {
  const txt = `${it.subcategory} ${it.name}`.toLowerCase();
  return /\b(long[-\s]?sleeve|henley|oxford|flannel)\b/.test(txt);
}

function isNonSwimShorts(it: ClosetItem): boolean {
  if (it.category !== 'Bottoms' || isSwimwearItem(it)) return false;
  const txt = `${it.subcategory} ${it.name}`.toLowerCase();
  return /\bshorts\b/.test(txt);
}

function isLongPants(it: ClosetItem): boolean {
  if (it.category !== 'Bottoms' || isSwimwearItem(it) || isNonSwimShorts(it)) return false;
  const txt = `${it.subcategory} ${it.name}`.toLowerCase();
  return !/\b(skirt|skort)\b/.test(txt);
}

function isBaseballCap(it: ClosetItem): boolean {
  if (it.category !== 'Accessories') return false;
  const txt = `${it.subcategory} ${it.name}`.toLowerCase();
  if (/\b(beanie|knit\s*hat|winter\s*hat)\b/.test(txt)) return false;
  return /\b(cap|caps|baseball|trucker|hat)\b/.test(txt);
}

function isSunglasses(it: ClosetItem): boolean {
  if (it.category !== 'Accessories') return false;
  const txt = `${it.subcategory} ${it.name}`.toLowerCase();
  if (/\b(optical|eyeglasses|prescription)\b/.test(txt)) return false;
  return /\b(sunglass|shades|wayfarer|aviator)\b/.test(txt);
}

function isPoloItem(it: ClosetItem): boolean {
  const txt = `${it.subcategory} ${it.name}`.toLowerCase();
  return /\bpolo\b/.test(txt);
}

function isTShirtItem(it: ClosetItem): boolean {
  if (it.category !== 'Tops') return false;
  const txt = `${it.subcategory} ${it.name}`.toLowerCase();
  if (/\b(polo|button|oxford|dress\s*shirt|hoodie|sweatshirt|blouse|sweater)\b/.test(txt)) {
    return false;
  }
  return /\b(t-?shirt|tee|henley)\b/.test(txt);
}

function isSweatshirtOrHoodie(it: ClosetItem): boolean {
  const txt = `${it.subcategory} ${it.name}`.toLowerCase();
  return /\b(sweatshirt|hoodie|hooded|pullover|quarter-?zip|fleece)\b/.test(txt);
}

function isSweaterItem(it: ClosetItem): boolean {
  if (it.category !== 'Sweaters & Knits') return false;
  const txt = `${it.subcategory} ${it.name}`.toLowerCase();
  if (/\b(hoodie|sweatshirt|polo)\b/.test(txt)) return false;
  return true;
}

const STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'of',
  'for',
  'with',
  'pair',
  'pairs',
  'light',
  'lightweight',
  'heavy',
  'warm',
  'cool',
  'nice',
  'casual',
  'dressy',
  'extra',
  'more',
  'some',
  'long',
  'short',
]);

/**
 * Scores how well a specific ClosetItem satisfies a single packing list request line.
 * Returns -Infinity if the item is not a valid candidate for that line.
 */
function scoreCandidateForLine(
  item: ClosetItem,
  queryRaw: string,
  palette: OwnerColorPalette,
  alreadyChosenForLine: ClosetItem[],
): number {
  const q = queryRaw.toLowerCase().trim();
  const txt = `${item.name} ${item.designer} ${item.category} ${item.subcategory} ${item.color} ${item.material} ${item.notes ?? ''}`.toLowerCase();

  const wantsLight = /\b(light|lightweight|thin|summer|breezy|breathable)\b/.test(q);
  const wantsWarm = /\b(heavy|warm|winter|thick|chunky|wool)\b/.test(q);
  const wantsAthletic = /\b(athletic|gym|running|workout|sport|golf|active)\b/.test(q);
  const wantsDressy = /\b(dress|formal|nice|tailored|suit|evening|dinner)\b/.test(q);

  // Extract distinctive tokens (e.g. brand names like "vivaia", colors like "white", "navy")
  const tokens = q
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));

  let score = 0;

  // 1. Specific garment type gating (prevents matching wrong categories!)
  if (/\b(sandals?|slides?|flip[\s-]?flops?|beach\s*shoes?)\b/.test(q)) {
    if (!isBeachFootwearItem(item)) return -Infinity;
    score += 100;
  } else if (/\b(sneakers?|trainers?|tennis\s*shoes?|running\s*shoes?)\b/.test(q)) {
    if (item.category !== 'Shoes' || isBeachFootwearItem(item)) return -Infinity;
    if (!/\b(sneaker|runner|trainer|mesh|knit|urban|slider)\b/.test(txt)) return -Infinity;
    score += 95;
  } else if (/\b(dress\s*shoes?|loafers?|oxfords?|heels?|flats?|boots?|shoes?)\b/.test(q)) {
    if (item.category !== 'Shoes') return -Infinity;
    if (/\bboots?\b/.test(q) && !/\bboot\b/.test(txt)) return -Infinity;
    if (/\bheels?\b/.test(q) && !/\bheel|wedge|pump\b/.test(txt)) return -Infinity;
    if (/\bloafers?\b/.test(q) && !/\bloafer|moccasin\b/.test(txt)) return -Infinity;
    if (/\bflats?\b/.test(q) && !/\bflat|ballet\b/.test(txt)) return -Infinity;
    score += 90;
  } else if (/\b(baseball\s*hat|baseball\s*cap|trucker\s*hat|ball\s*cap|caps?)\b/.test(q)) {
    if (!isBaseballCap(item)) return -Infinity;
    score += 100;
    if (/\b(linen|cotton|canvas)\b/.test(txt)) score += 14;
    if (/\bwool\b/.test(txt) && !wantsWarm) score -= 12;
  } else if (/\b(beanies?|winter\s*hat)\b/.test(q)) {
    if (item.category !== 'Accessories' || !/\bbeanie\b/.test(txt)) return -Infinity;
    score += 100;
  } else if (/\bhats?\b/.test(q)) {
    if (item.category !== 'Accessories' || classifyTryOnSlot(item) !== 'hat') return -Infinity;
    score += 90;
  } else if (/\b(sunglasses|shades)\b/.test(q)) {
    if (!isSunglasses(item)) return -Infinity;
    score += 100;
    if (/\b(ray-?ban|le\s*specs|tortoiseshell|classic)\b/.test(txt)) score += 12;
  } else if (/\b(bathing\s*suits?|swim\s*suits?|swimsuits?|swim\s*trunks?|trunks|bikinis?|swimwear)\b/.test(q)) {
    if (!isSwimwearItem(item)) return -Infinity;
    score += 100;
  } else if (/\bshorts?\b/.test(q)) {
    if (!isNonSwimShorts(item)) return -Infinity;
    score += 100;
    if (wantsAthletic) {
      if (isAthleticShorts(item)) score += 25;
      else score -= 15;
    } else {
      // Standard packing list "Shorts x5" favors chino/casual/linen/denim shorts over running shorts
      if (isAthleticShorts(item)) score -= 35;
      if (/\b(chino|linen|denim|tailored|technical|cotton)\b/.test(txt)) score += 18;
      if (/\b(lounge)\b/.test(txt)) score -= 8;
    }
  } else if (/\b(long\s*pants?|trousers?|chinos?|slacks|pants?)\b/.test(q)) {
    if (!isLongPants(item)) return -Infinity;
    score += 100;
    if (wantsDressy) {
      if (/\b(dress|tailored|trouser)\b/.test(txt)) score += 22;
    } else {
      // Prefer versatile chinos/trousers over heavy winter corduroy or dark winter denim
      if (/\b(chino|linen|cotton|trouser)\b/.test(txt)) score += 20;
      if (/\b(corduroy|flannel)\b/.test(txt) && !wantsWarm) score -= 20;
      if (/\b(jeans|denim)\b/.test(txt)) score += 4;
    }
  } else if (/\b(jeans|denim)\b/.test(q)) {
    if (!isLongPants(item) || !/\b(jeans|denim)\b/.test(txt)) return -Infinity;
    score += 100;
  } else if (/\bpolos?\b/.test(q)) {
    if (!isPoloItem(item)) return -Infinity;
    score += 100;
    if (/\blong[-\s]?sleeve\b/.test(q)) {
      if (isLongSleeveShirt(item)) score += 20;
    } else {
      if (isLongSleeveShirt(item)) score -= 22;
      if (item.category === 'Tops') score += 12;
    }
  } else if (/\b(t[-\s]?shirts?|tees?)\b/.test(q)) {
    if (!isTShirtItem(item)) return -Infinity;
    score += 100;
    if (isLongSleeveShirt(item) && !/\blong\b/.test(q)) score -= 24;
    if (/\b(graphic|marathon|liberty|nyrr|books|wave|cotopaxi|sag harbor|north fork)\b/.test(txt)) {
      score -= 10;
    } else {
      score += 16; // Clean solid crewneck tees mix & match best for a starting draft!
    }
  } else if (/\b(button[-\s]?downs?|dress\s*shirts?|oxfords?|collared\s*shirts?)\b/.test(q)) {
    if (item.category !== 'Tops' || !/\b(button|oxford|dress\s*shirt|linen\s*shirt)\b/.test(txt)) {
      return -Infinity;
    }
    score += 100;
  } else if (/\b(blouses?|tanks?|tank\s*tops?|camis?|tops?)\b/.test(q)) {
    if (item.category !== 'Tops') return -Infinity;
    if (/\btank\b/.test(q) && !/\btank|sleeveless|cami\b/.test(txt)) return -Infinity;
    if (/\bblouse\b/.test(q) && !/\bblouse|shirt|top\b/.test(txt)) return -Infinity;
    score += 90;
  } else if (/\b(dresses?|sundresses?|maxi|midi|mini|jumpsuits?|rompers?)\b/.test(q)) {
    if (!isDressOrOnePiece(item) || isSwimwearItem(item)) return -Infinity;
    score += 100;
  } else if (/\bskirts?\b/.test(q)) {
    if (item.category !== 'Bottoms' || !/\bskirt\b/.test(txt)) return -Infinity;
    score += 100;
  } else if (/\b(sweatshirts?|hoodies?|pullovers?|quarter[-\s]?zips?)\b/.test(q)) {
    if (!isSweatshirtOrHoodie(item)) return -Infinity;
    score += 100;
    if (/\bsweatshirt\b/.test(q) && !/\bhoodie\b/.test(q)) {
      if (/\bsweatshirt\b/.test(txt)) score += 32;
      else if (/\bhooded\s*long[-\s]?sleeve|knit\s*hoodie\b/.test(txt)) score += 16;
      else if (/\bfleece\s*jacket\b/.test(txt)) score -= 25;
    }
    if (/\bhoodie\b/.test(q) && /\bhoodie\b/.test(txt)) score += 25;
    if (wantsLight) {
      if (/\b(crewneck\s*sweatshirt|hooded\s*long|knit\s*hoodie|light)\b/.test(txt)) score += 18;
      if (/\b(fleece\s*jacket|parka|heavy)\b/.test(txt)) score -= 25;
    }
  } else if (/\b(sweaters?|cardigans?|knits?|jumpers?)\b/.test(q)) {
    if (!isSweaterItem(item)) return -Infinity;
    score += 100;
    if (/\bcardigan\b/.test(q) && !/\bcardigan\b/.test(txt)) return -Infinity;
    if (wantsLight) {
      if (/\b(merino|fine-?knit|cashmere|cotton|linen|v-?neck)\b/.test(txt)) score += 26;
      if (isHeavyWinterKnit(item)) score -= 35;
    } else if (wantsWarm) {
      if (isHeavyWinterKnit(item)) score += 20;
    }
  } else if (/\b(blazers?|sport\s*coats?|suits?|jackets?|coats?|rain\s*jackets?)\b/.test(q)) {
    if (item.category !== 'Outerwear' && item.category !== 'Tailoring & Formal') return -Infinity;
    if (/\b(blazer|sport\s*coat|suit)\b/.test(q) && !/\b(blazer|suit|sport\s*coat)\b/.test(txt)) {
      return -Infinity;
    }
    if (/\brain\b/.test(q) && !/\b(rain|shell|waterproof|wind)\b/.test(txt)) return -Infinity;
    score += 100;
  } else if (/\b(pajamas?|pjs?|sleepwear)\b/.test(q)) {
    if (!/\b(pajama|sleep|lounge)\b/.test(txt)) return -Infinity;
    score += 100;
  } else if (/\b(belts?|watches?|ties?|bow\s*ties?|scarves?|scarf|gloves?)\b/.test(q)) {
    if (item.category !== 'Accessories') return -Infinity;
    if (/\bbelt\b/.test(q) && classifyTryOnSlot(item) !== 'belt') return -Infinity;
    if (/\bwatch\b/.test(q) && classifyTryOnSlot(item) !== 'watch') return -Infinity;
    if (/\b(tie|scarf|scarves)\b/.test(q) && classifyTryOnSlot(item) !== 'neckwear') return -Infinity;
    if (/\bgloves?\b/.test(q) && classifyTryOnSlot(item) !== 'gloves') return -Infinity;
    score += 95;
  } else {
    // Generic fuzzy token fallback (for custom lines like "Linen shirt", "Brooks Brothers", etc.)
    let tokenHits = 0;
    for (const tok of tokens) {
      if (txt.includes(tok)) tokenHits++;
    }
    if (tokenHits === 0) return -Infinity;
    score += tokenHits * 45;
  }

  // 2. Brand / specific keyword boost (e.g., "Vivaia sneakers" -> VIVAIA scores +140!)
  for (const tok of tokens) {
    if (item.designer.toLowerCase().includes(tok)) score += 140;
    else if (item.name.toLowerCase().includes(tok)) score += 42;
    else if (item.color.toLowerCase().includes(tok)) score += 28;
    else if (item.material.toLowerCase().includes(tok)) score += 20;
  }

  // 3. Palette harmony boost
  const pal = matchItemToPalette(item, palette);
  if (pal?.isStrongMatch) score += 14;
  else if (pal && pal.distance < 36) score += 8;

  // 4. Color & pattern diversity across items picked for the SAME line (e.g., Shorts x5, Polos x3)
  const bucket = detectGarmentColorBucket(item);
  const sameBucketCount = alreadyChosenForLine.filter(
    (c) => detectGarmentColorBucket(c) === bucket,
  ).length;
  score -= sameBucketCount * 24;

  // Avoid duplicate item names (e.g., two identical Navy Performance Chino Shorts)
  const sameName = alreadyChosenForLine.some(
    (c) => c.name.trim().toLowerCase() === item.name.trim().toLowerCase(),
  );
  if (sameName) score -= 50;

  return score;
}

/**
 * Finds all compatible same-type items in the owner's closet for 1-tap swapping
 * (e.g. swapping one pair of shorts for another pair of shorts, one polo for another polo, etc.).
 */
export function getSameTypeSwapCandidates(params: {
  targetItem: ClosetItem;
  allItems: ClosetItem[];
  packedIds: Set<string>;
  palette: OwnerColorPalette;
}): { groupLabel: string; candidates: ClosetItem[] } {
  const { targetItem, allItems, packedIds, palette } = params;
  const activePool = allItems.filter(
    (it) => !it.archived && it.id !== targetItem.id && !packedIds.has(it.id),
  );

  let groupLabel = targetItem.subcategory || targetItem.category;
  let filterFn: (it: ClosetItem) => boolean;

  if (isSwimwearItem(targetItem)) {
    groupLabel = 'Bathing Suits';
    filterFn = isSwimwearItem;
  } else if (isNonSwimShorts(targetItem)) {
    groupLabel = 'Shorts';
    filterFn = isNonSwimShorts;
  } else if (isLongPants(targetItem)) {
    groupLabel = 'Long Pants';
    filterFn = isLongPants;
  } else if (isPoloItem(targetItem)) {
    groupLabel = 'Polos';
    filterFn = isPoloItem;
  } else if (isTShirtItem(targetItem)) {
    groupLabel = 'T-Shirts';
    filterFn = isTShirtItem;
  } else if (isBeachFootwearItem(targetItem)) {
    groupLabel = 'Sandals & Slides';
    filterFn = isBeachFootwearItem;
  } else if (targetItem.category === 'Shoes') {
    groupLabel = 'Shoes & Sneakers';
    filterFn = (it) => it.category === 'Shoes' && !isBeachFootwearItem(it);
  } else if (isBaseballCap(targetItem)) {
    groupLabel = 'Hats & Caps';
    filterFn = isBaseballCap;
  } else if (isSunglasses(targetItem)) {
    groupLabel = 'Sunglasses';
    filterFn = isSunglasses;
  } else if (isSweatshirtOrHoodie(targetItem)) {
    groupLabel = 'Sweatshirts & Hoodies';
    filterFn = isSweatshirtOrHoodie;
  } else if (isSweaterItem(targetItem)) {
    groupLabel = 'Sweaters';
    filterFn = isSweaterItem;
  } else if (isDressOrOnePiece(targetItem)) {
    groupLabel = 'Dresses & One-Pieces';
    filterFn = (it) => isDressOrOnePiece(it) && !isSwimwearItem(it);
  } else {
    const slot: TryOnSlotKey | null = classifyTryOnSlot(targetItem);
    filterFn = (it) =>
      it.category === targetItem.category &&
      (slot ? classifyTryOnSlot(it) === slot : true);
  }

  let matched = activePool.filter(filterFn);
  // Broad fallback if exact subtype had 0 extras (e.g., only 1 pair of sandals in closet)
  if (matched.length === 0) {
    const slot = classifyTryOnSlot(targetItem);
    matched = activePool.filter((it) =>
      slot ? classifyTryOnSlot(it) === slot : it.category === targetItem.category,
    );
  }

  matched.sort((a, b) => {
    const pa = matchItemToPalette(a, palette);
    const pb = matchItemToPalette(b, palette);
    const scoreOf = (m: typeof pa) => (m?.isStrongMatch ? 3 : m && m.distance < 36 ? 2 : 1);
    const diff = scoreOf(pb) - scoreOf(pa);
    if (diff !== 0) return diff;
    return a.name.localeCompare(b.name);
  });

  return { groupLabel, candidates: matched };
}

/**
 * Matches a parsed packing list to real items in the user's closet, then builds
 * Day 1..N outfits showing how all packed pieces combine across the trip!
 */
export function buildSuitcaseFromPackingList(params: {
  rawText: string;
  days?: number;
  allItems: ClosetItem[];
  palette: OwnerColorPalette;
  owner: OwnerId;
}): PackingListImportResult {
  const { rawText, allItems, palette, owner } = params;
  const activePool = allItems.filter((it) => !it.archived);

  const { entries, inferredDays } = parsePackingListText(rawText);
  const days = Math.max(1, Math.min(21, params.days ?? inferredDays ?? 5));

  const usedIds = new Set<string>();
  const lineMatches: PackingListLineMatch[] = [];
  const skippedLines: ParsedPackingEntry[] = [];
  const chosenItems: ClosetItem[] = [];

  for (const entry of entries) {
    if (entry.ignored) {
      skippedLines.push(entry);
      continue;
    }
    const pickedForLine: ClosetItem[] = [];
    for (let k = 0; k < entry.count; k++) {
      let bestItem: ClosetItem | null = null;
      let bestScore = -Infinity;
      for (const cand of activePool) {
        if (usedIds.has(cand.id)) continue;
        const sc = scoreCandidateForLine(cand, entry.label, palette, pickedForLine);
        if (sc > bestScore) {
          bestScore = sc;
          bestItem = cand;
        }
      }
      if (bestItem && bestScore > -Infinity) {
        usedIds.add(bestItem.id);
        pickedForLine.push(bestItem);
        chosenItems.push(bestItem);
      } else {
        break;
      }
    }
    lineMatches.push({
      entry,
      matchedItems: pickedForLine,
      shortfall: Math.max(0, entry.count - pickedForLine.length),
    });
  }

  // Infer climate for outfit permutation scoring based on packed pieces
  const shortsCount = chosenItems.filter(isNonSwimShorts).length;
  const swimItems = chosenItems.filter(isSwimwearItem);
  const longPantsItems = chosenItems.filter(isLongPants);
  const layerItems = chosenItems.filter((it) => classifyTryOnSlot(it) === 'outer');
  const climate: ResolvedClimate =
    shortsCount >= 2 || swimItems.length >= 1 ? 'Warm' : 'Mild';

  const nonSwimItems = chosenItems.filter((it) => !isSwimwearItem(it));
  const sneakers = chosenItems.find(
    (it) => it.category === 'Shoes' && !isBeachFootwearItem(it),
  );
  const sunglasses = chosenItems.find(isSunglasses);
  const hat = chosenItems.find(isBaseballCap);
  const tops = chosenItems.filter(
    (it) => classifyTryOnSlot(it) === 'top' && !isSwimwearItem(it),
  );
  const shorts = chosenItems.filter(isNonSwimShorts);

  // Build Day 1 .. Day N combinations showing maximum variety across the packed pieces!
  const directives = parsePackerDirectives('', owner);
  const perms = generateSuitcasePermutations({
    suitcaseItems: nonSwimItems,
    climate,
    vibe: 'Mixed',
    directives,
    palette,
    maxPermutations: 40,
  });

  const plannedOutfits: TripPlannedOutfit[] = [];
  let seq = 1;

  // 1. Daytime outfit for every day (Day 1..N) — rotate cleanly across shorts & tops (or best permutations)
  const usedDayComboSigs = new Set<string>();
  for (let d = 1; d <= days; d++) {
    let dayItemIds: string[] = [];
    let dayNote = 'Daytime look from your packing list';

    if (shorts.length > 0 && tops.length > 0) {
      const top = tops[(d - 1) % tops.length];
      const bot = shorts[(d - 1) % shorts.length];
      const ids: string[] = [top.id];
      if (!isDressOrOnePiece(top)) ids.push(bot.id);
      if (sneakers) ids.push(sneakers.id);
      if (sunglasses) ids.push(sunglasses.id);
      if (hat && d % 2 === 1) ids.push(hat.id);
      dayItemIds = Array.from(new Set(ids));
      dayNote = `${top.name} + ${bot.name}`;
    } else if (perms.length > 0) {
      const pick =
        perms.find((p) => !usedDayComboSigs.has(p.signature)) ??
        perms[(d - 1) % perms.length];
      usedDayComboSigs.add(pick.signature);
      dayItemIds = [...pick.itemIds];
      dayNote = pick.rationale;
    }

    plannedOutfits.push({
      id: `imp-${seq++}-day${d}`,
      dayIndex: d,
      category: 'casual',
      label: `Day ${d} · Daytime`,
      itemIds: dayItemIds,
      note: dayNote,
    });
  }

  // 2. Pool / Beach outfits for every packed bathing suit (spread evenly across the trip days, barefoot by default!)
  swimItems.forEach((sw, idx) => {
    const targetDay =
      days >= swimItems.length * 2
        ? Math.min(days, idx * 2 + 1)
        : (idx % days) + 1;
    const ids: string[] = [sw.id];
    if (owner === 'robbie' && !isDressOrOnePiece(sw) && tops.length > 0) {
      const tee =
        tops.find(isTShirtItem) ?? tops[idx % tops.length];
      if (tee) ids.push(tee.id);
    }
    if (sunglasses) ids.push(sunglasses.id);
    if (hat && idx % 2 === 0) ids.push(hat.id);

    plannedOutfits.push({
      id: `imp-${seq++}-swim${idx + 1}`,
      dayIndex: targetDay,
      category: 'swim',
      label: swimItems.length > 1 ? `Pool / Beach #${idx + 1}` : 'Pool / Beach',
      itemIds: Array.from(new Set(ids)),
      note: `${sw.name} · Barefoot`,
    });
  });

  // 3. Evening / Breezy looks using packed Long Pants + Polos + Light Sweater / Light Sweatshirt
  const eveningCount = Math.min(
    days,
    Math.max(longPantsItems.length, layerItems.length),
  );
  if (longPantsItems.length > 0 && (tops.length > 0 || layerItems.length > 0)) {
    const dressierTops = [
      ...tops.filter(isPoloItem),
      ...tops.filter((t) => !isPoloItem(t)),
    ];
    for (let eIdx = 0; eIdx < eveningCount; eIdx++) {
      // Pair evening looks on alternate days (Day 2, 4, 6...) when possible
      const targetDay =
        days >= eveningCount * 2
          ? Math.min(days, eIdx * 2 + 2)
          : ((eIdx + 1) % days) + 1;
      const pant = longPantsItems[eIdx % longPantsItems.length];
      const top = dressierTops[eIdx % Math.max(1, dressierTops.length)];
      const layer = layerItems.length > 0 ? layerItems[eIdx % layerItems.length] : undefined;

      const ids: string[] = [];
      if (top) ids.push(top.id);
      if (layer) ids.push(layer.id);
      ids.push(pant.id);
      if (sneakers) ids.push(sneakers.id);

      plannedOutfits.push({
        id: `imp-${seq++}-eve${eIdx + 1}`,
        dayIndex: targetDay,
        category: 'smart-casual',
        label: eveningCount > 1 ? `Evening / Dinner #${eIdx + 1}` : 'Evening / Dinner',
        itemIds: Array.from(new Set(ids)),
        note: [layer?.name, top?.name, pant.name].filter(Boolean).join(' + '),
      });
    }
  }

  // Sort planned outfits cleanly by dayIndex
  plannedOutfits.sort((a, b) => (a.dayIndex ?? 1) - (b.dayIndex ?? 1));

  const skippedText =
    skippedLines.length > 0
      ? ` (skipped ${skippedLines.map((s) => s.rawLine).join(', ')})`
      : '';
  const summary = `Matched ${chosenItems.length} closet items from your packing list${skippedText} → ${plannedOutfits.length} outfits across ${days} ${days === 1 ? 'day' : 'days'}. Tap ⇄ on any tile to swap it.`;

  return {
    itemIds: chosenItems.map((i) => i.id),
    plannedOutfits,
    lineMatches,
    skippedLines,
    days,
    inferredDays,
    summary,
  };
}
