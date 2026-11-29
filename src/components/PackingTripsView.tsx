import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Check,
  Clipboard,
  Cloud,
  CloudRain,
  CloudSnow,
  CloudSun,
  Layers,
  MapPin,
  Maximize2,
  Minus,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Shuffle,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { ClosetItem, ClothingCategory, OwnerId } from '../types';
import type { OwnerColorPalette } from '../lib/best-colors';
import type {
  PackingTrip,
  TripClimateChoice,
  TripDailyForecast,
  TripFormalityVibe,
  TripPlannedOutfit,
} from '../lib/persistence';
import {
  buildSmartTripSuitcase,
  findBestVersatilityBooster,
  generateSuitcasePermutations,
  parsePackerDirectives,
  resolveTripClimate,
  selectDailyOutfitsFromPermutations,
  swapSingleSuitcaseItem,
  type OutfitPermutation,
} from '../lib/trip-packer';
import {
  EMPTY_UNIFIED_FILTERS,
  itemMatchesUnifiedFilters,
  type UnifiedFilterState,
} from '../lib/unified-filters';
import {
  convertTempForOwner,
  fetchOrEstimateTripWeather,
  formatShortForecastDay,
  ownerTempUnit,
} from '../lib/trip-weather';
import { DestinationAutocompleteInput } from './DestinationAutocompleteInput';
import { GarmentFlatLaySvg } from './GarmentFlatLaySvg';
import type { LightboxImageTarget } from './ImageLightboxModal';
import { UnifiedFilterBar } from './UnifiedFilterBar';

function itemImgSrc(it: ClosetItem): string {
  return it.flatLayUrl || it.originalPhotoUrl || '';
}

const ItemThumb: React.FC<{ item: ClosetItem }> = ({ item }) => {
  const src = itemImgSrc(item);
  if (src) {
    return (
      <img
        src={src}
        alt={item.name}
        loading="lazy"
        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
      />
    );
  }
  return (
    <GarmentFlatLaySvg
      category={item.category}
      subcategory={item.subcategory}
      colorHex={item.colorHex}
      pattern={item.pattern}
    />
  );
};

interface PackingTripsViewProps {
  owner: OwnerId;
  items: ClosetItem[];
  palette: OwnerColorPalette;
  trips: PackingTrip[];
  onChangeTrips: (next: PackingTrip[]) => void;
  onOpenItem: (item: ClosetItem) => void;
  onZoomImage: (target: LightboxImageTarget) => void;
  onTryOnOutfit?: (itemIds: string[]) => void;
}

type SuitcaseTab = 'outfits' | 'suitcase' | 'select';
type PermutationFilter =
  | 'all'
  | 'extra'
  | 'Layered'
  | 'Pattern Mix'
  | 'Relaxed'
  | 'Smart Casual';

const PACK_CHECKLIST_GROUPS: Array<{ label: string; match: ClothingCategory[] }> = [
  { label: 'Dresses & One-Pieces', match: ['Dresses & One-Pieces'] },
  { label: 'Shirts & Tops', match: ['Tops'] },
  { label: 'Sweaters & Knits', match: ['Sweaters & Knits'] },
  { label: 'Jackets & Tailoring', match: ['Outerwear', 'Tailoring & Formal'] },
  { label: 'Bottoms', match: ['Bottoms'] },
  { label: 'Shoes', match: ['Shoes'] },
  { label: 'Accessories', match: ['Accessories'] },
];

const CLIMATE_CHOICES: TripClimateChoice[] = ['Auto', 'Warm', 'Mild', 'Cold'];

const VIBE_CHOICES: TripFormalityVibe[] = [
  'Mixed',
  'Relaxed',
  'Smart Casual',
  'Business / Formal',
  'Active / Golf',
];

const QUICK_PROMPT_CHIPS: Array<{ label: string; phrase: string }> = [
  { label: 'Relaxing clothes', phrase: 'relaxing clothes' },
  { label: 'Something blue', phrase: 'something blue' },
  { label: 'Mix patterns', phrase: 'mix patterns' },
  { label: 'Pack light', phrase: 'pack light' },
  { label: 'Best colors', phrase: 'best colors' },
  { label: 'No shorts', phrase: 'no shorts' },
];

function renderWeatherIcon(cond: TripDailyForecast['condition']) {
  if (cond === 'rain') return <CloudRain size={16} style={{ color: '#2563eb' }} />;
  if (cond === 'snow') return <CloudSnow size={16} style={{ color: '#60a5fa' }} />;
  if (cond === 'cloudy') return <Cloud size={16} style={{ color: '#64748b' }} />;
  if (cond === 'partly-cloudy') return <CloudSun size={16} style={{ color: '#d97706' }} />;
  return <Sun size={16} style={{ color: '#eab308' }} />;
}

function defaultDates(): { start: string; end: string } {
  const s = new Date();
  s.setDate(s.getDate() + 2);
  const e = new Date(s.getTime());
  e.setDate(e.getDate() + 3);
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { start: fmt(s), end: fmt(e) };
}

function addDaysIso(iso: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return '';
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function inclusiveTripDays(startIso?: string, endIso?: string): number | null {
  if (!startIso || !endIso) return null;
  const ms = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startIso.trim());
  const me = /^(\d{4})-(\d{2})-(\d{2})$/.exec(endIso.trim());
  if (!ms || !me) return null;
  const s = Date.UTC(Number(ms[1]), Number(ms[2]) - 1, Number(ms[3]));
  const e = Date.UTC(Number(me[1]), Number(me[2]) - 1, Number(me[3]));
  if (e < s) return null;
  const diffDays = Math.round((e - s) / 86_400_000) + 1;
  return Math.max(1, Math.min(21, diffDays));
}

function sameIdSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((x) => setA.has(x));
}

export const PackingTripsView: React.FC<PackingTripsViewProps> = ({
  owner,
  items,
  palette,
  trips,
  onChangeTrips,
  onOpenItem,
  onZoomImage,
  onTryOnOutfit,
}) => {
  const [activeTripId, setActiveTripId] = useState<string>(() => trips[0]?.id ?? '');
  const [suitcaseTab, setSuitcaseTab] = useState<SuitcaseTab>('outfits');
  const [newTripOpen, setNewTripOpen] = useState<boolean>(false);
  const [newTripName, setNewTripName] = useState<string>('');
  const [newTripOutfits, setNewTripOutfits] = useState<number>(4);
  const [newTripLocation, setNewTripLocation] = useState<string>('');

  const [tripFilters, setTripFilters] = useState<UnifiedFilterState>(EMPTY_UNIFIED_FILTERS);
  const [selectQuery, setSelectQuery] = useState<string>('');

  const [pickingForOutfitIdx, setPickingForOutfitIdx] = useState<number | null>(null);
  const [outfitPickerSource, setOutfitPickerSource] = useState<'suitcase' | 'closet'>('suitcase');
  const [outfitPickerQuery, setOutfitPickerQuery] = useState<string>('');
  const [outfitPickerFilters, setOutfitPickerFilters] =
    useState<UnifiedFilterState>(EMPTY_UNIFIED_FILTERS);

  const [permFilter, setPermFilter] = useState<PermutationFilter>('all');
  const [showAllPerms, setShowAllPerms] = useState<boolean>(false);
  const [shuffleSeed, setShuffleSeed] = useState<number>(1);
  const [swapHistory, setSwapHistory] = useState<string[]>([]);

  const [wxLoading, setWxLoading] = useState<boolean>(false);

  const activeItems = useMemo(() => items.filter((i) => !i.archived), [items]);
  const itemsById = useMemo(() => new Map(activeItems.map((i) => [i.id, i])), [activeItems]);

  const activeTrip = useMemo(
    () => trips.find((t) => t.id === activeTripId) ?? trips[0] ?? null,
    [trips, activeTripId],
  );

  const updateActiveTrip = (updater: (curr: PackingTrip) => PackingTrip) => {
    if (!activeTrip) return;
    onChangeTrips(trips.map((t) => (t.id === activeTrip.id ? updater(t) : t)));
  };

  const outfitsNeeded = Math.max(1, activeTrip?.outfitsNeeded ?? (activeTrip?.nights ?? 3) + 1);
  const activeVibe: TripFormalityVibe = activeTrip?.vibe ?? 'Mixed';
  const activeClimateChoice: TripClimateChoice = activeTrip?.climateOverride ?? 'Auto';
  const promptText = activeTrip?.assistantPrompt ?? '';

  const directives = useMemo(() => parsePackerDirectives(promptText), [promptText]);
  const resolvedClimateInfo = useMemo(
    () =>
      activeTrip
        ? resolveTripClimate(activeTrip, directives)
        : { climate: 'Mild' as const, hasPrecip: false },
    [activeTrip, directives],
  );

  // Materialize N outfit slots matching outfitsNeeded while keeping any saved outfit items/labels
  const outfitSlots: TripPlannedOutfit[] = useMemo(() => {
    if (!activeTrip) return [];
    const existing = activeTrip.outfits ?? [];
    const out: TripPlannedOutfit[] = [];
    for (let i = 0; i < outfitsNeeded; i++) {
      const ex = existing[i];
      const dayFx = activeTrip.forecast?.[i];
      out.push(
        ex ?? {
          id: `slot-${i + 1}`,
          label: dayFx ? `Day ${i + 1} · ${formatShortForecastDay(dayFx.date)}` : `Day ${i + 1}`,
          itemIds: [],
        },
      );
    }
    return out;
  }, [activeTrip, outfitsNeeded]);

  const filledOutfitsCount = useMemo(
    () => outfitSlots.filter((o) => o.itemIds.some((id) => itemsById.has(id))).length,
    [outfitSlots, itemsById],
  );

  const suitcaseItems = useMemo(
    () =>
      (activeTrip?.itemIds ?? [])
        .map((id) => itemsById.get(id))
        .filter((x): x is ClosetItem => Boolean(x)),
    [activeTrip, itemsById],
  );

  const pinnedSet = useMemo(() => new Set(activeTrip?.pinnedIds ?? []), [activeTrip]);
  const pinnedInSuitcaseCount = useMemo(
    () => suitcaseItems.filter((it) => pinnedSet.has(it.id)).length,
    [suitcaseItems, pinnedSet],
  );

  // Live Mix & Match Permutations generated from the items currently in the suitcase!
  const permutations: OutfitPermutation[] = useMemo(() => {
    if (suitcaseItems.length === 0) return [];
    return generateSuitcasePermutations({
      suitcaseItems,
      climate: resolvedClimateInfo.climate,
      vibe: activeVibe,
      directives,
      palette,
      maxPermutations: 30,
    });
  }, [suitcaseItems, resolvedClimateInfo.climate, activeVibe, directives, palette]);

  // Live 1-Piece Versatility Booster suggestion
  const booster = useMemo(() => {
    if (suitcaseItems.length < 3) return null;
    const packedIds = new Set(suitcaseItems.map((i) => i.id));
    return findBestVersatilityBooster({
      allClosetItems: activeItems,
      packedIds,
      packedItems: suitcaseItems,
      basePermCount: permutations.length,
      climate: resolvedClimateInfo.climate,
      vibe: activeVibe,
      directives,
      palette,
    });
  }, [
    suitcaseItems,
    activeItems,
    permutations.length,
    resolvedClimateInfo.climate,
    activeVibe,
    directives,
    palette,
  ]);

  // Count how many planned outfits each suitcase item is worn in (showing capsule reuse!)
  const itemOutfitUseCount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const o of outfitSlots) {
      for (const id of o.itemIds) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
    return counts;
  }, [outfitSlots]);

  const [packEditMode, setPackEditMode] = useState<boolean>(false);
  const [copiedNotesToast, setCopiedNotesToast] = useState<boolean>(false);

  const packedSet = useMemo(() => new Set(activeTrip?.packedIds ?? []), [activeTrip]);
  const packedCount = useMemo(
    () => suitcaseItems.filter((i) => packedSet.has(i.id)).length,
    [suitcaseItems, packedSet],
  );

  const groupedPackSections = useMemo(() => {
    const assigned = new Set<string>();
    const sections = PACK_CHECKLIST_GROUPS.map((grp) => {
      const grpItems = suitcaseItems.filter((it) => {
        if (grp.match.includes(it.category)) {
          assigned.add(it.id);
          return true;
        }
        return false;
      });
      return {
        label: grp.label,
        items: grpItems,
        packedInGroup: grpItems.filter((it) => packedSet.has(it.id)).length,
      };
    }).filter((s) => s.items.length > 0);

    const uncategorized = suitcaseItems.filter((it) => !assigned.has(it.id));
    if (uncategorized.length > 0) {
      sections.push({
        label: 'Other Essentials',
        items: uncategorized,
        packedInGroup: uncategorized.filter((it) => packedSet.has(it.id)).length,
      });
    }
    return sections;
  }, [suitcaseItems, packedSet]);

  const handleSetAllPacked = (packAll: boolean) => {
    updateActiveTrip((curr) => ({
      ...curr,
      packedIds: packAll ? suitcaseItems.map((it) => it.id) : [],
    }));
  };

  const handleCopyPackListToNotes = async () => {
    if (!activeTrip || suitcaseItems.length === 0) return;
    const lines: string[] = [
      `${activeTrip.name}${activeTrip.location ? ` — ${activeTrip.location}` : ''} (${packedCount}/${suitcaseItems.length} packed)`,
      '',
    ];
    for (const sec of groupedPackSections) {
      lines.push(`${sec.label.toUpperCase()} (${sec.packedInGroup}/${sec.items.length})`);
      for (const it of sec.items) {
        const box = packedSet.has(it.id) ? '☑' : '☐';
        lines.push(`${box} ${it.name} (${it.color})`);
      }
      lines.push('');
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n').trim());
      setCopiedNotesToast(true);
      window.setTimeout(() => setCopiedNotesToast(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  // Map which day(s) each permutation is currently assigned to
  const permDayAssignments = useMemo(() => {
    const map = new Map<string, number[]>();
    for (const perm of permutations) {
      const days: number[] = [];
      outfitSlots.forEach((slot, idx) => {
        if (slot.itemIds.length > 0 && sameIdSet(slot.itemIds, perm.itemIds)) {
          days.push(idx + 1);
        }
      });
      if (days.length > 0) map.set(perm.id, days);
    }
    return map;
  }, [permutations, outfitSlots]);

  const filteredPermutations = useMemo(() => {
    if (permFilter === 'all') return permutations;
    if (permFilter === 'extra') {
      return permutations.filter((p) => !permDayAssignments.has(p.id));
    }
    return permutations.filter((p) => p.tags.includes(permFilter));
  }, [permutations, permFilter, permDayAssignments]);

  const visiblePermutations = showAllPerms
    ? filteredPermutations
    : filteredPermutations.slice(0, 10);

  const handleRunSmartPack = (
    mode: 'recommend' | 'fill' | 'remix',
    promptOverride?: string,
  ) => {
    if (!activeTrip) return;
    const res = buildSmartTripSuitcase({
      mode,
      trip: activeTrip,
      allItems: activeItems,
      palette,
      promptOverride,
    });
    updateActiveTrip((curr) => ({
      ...curr,
      assistantPrompt: promptOverride ?? curr.assistantPrompt,
      itemIds: res.itemIds,
      pinnedIds: res.pinnedIds,
      outfits: res.plannedOutfits,
      packedIds: curr.packedIds.filter((id) => res.itemIds.includes(id)),
      lastSummary: res.summary,
    }));
    setSuitcaseTab('outfits');
    setPickingForOutfitIdx(null);
  };

  const handleShuffleDailyPlan = () => {
    if (!activeTrip || permutations.length === 0) return;
    const nextSeed = shuffleSeed + 1;
    setShuffleSeed(nextSeed);
    const nextPlanned = selectDailyOutfitsFromPermutations({
      permutations,
      outfitsNeeded,
      forecast: activeTrip.forecast,
      existingLabels: outfitSlots.map((o) => o.label),
      shuffleSeed: nextSeed,
    });
    updateActiveTrip((curr) => ({
      ...curr,
      outfits: nextPlanned,
      lastSummary: `Remixed your ${outfitsNeeded} daily outfits across ${permutations.length} mix-and-match combinations from the same ${suitcaseItems.length} packed items.`,
    }));
  };

  const handleCycleSingleDayOutfit = (dayIdx: number) => {
    if (permutations.length === 0) return;
    const currentSlot = outfitSlots[dayIdx];
    const currentPermIdx = permutations.findIndex((p) =>
      sameIdSet(p.itemIds, currentSlot?.itemIds ?? []),
    );
    // Prefer a permutation not already assigned to another day if possible
    const otherDayItemLists = outfitSlots
      .filter((_, idx) => idx !== dayIdx)
      .map((s) => s.itemIds);
    let chosenPerm: OutfitPermutation | null = null;
    for (let offset = 1; offset <= permutations.length; offset++) {
      const cand = permutations[(Math.max(0, currentPermIdx) + offset) % permutations.length];
      const usedElsewhere = otherDayItemLists.some((ids) => sameIdSet(ids, cand.itemIds));
      if (!usedElsewhere) {
        chosenPerm = cand;
        break;
      }
    }
    const nextPerm =
      chosenPerm ?? permutations[(Math.max(0, currentPermIdx) + 1) % permutations.length];
    updateActiveTrip((curr) => ({
      ...curr,
      outfits: outfitSlots.map((slot, idx) =>
        idx === dayIdx
          ? { ...slot, itemIds: nextPerm.itemIds, note: nextPerm.rationale }
          : slot,
      ),
    }));
  };

  const handleAssignPermutationToDay = (perm: OutfitPermutation, dayIdx: number) => {
    if (dayIdx < 0 || dayIdx >= outfitsNeeded) return;
    updateActiveTrip((curr) => ({
      ...curr,
      outfits: outfitSlots.map((slot, idx) =>
        idx === dayIdx ? { ...slot, itemIds: perm.itemIds, note: perm.rationale } : slot,
      ),
    }));
  };

  const handleAcceptBooster = () => {
    if (!activeTrip || !booster) return;
    const nextItemIds = Array.from(new Set([...activeTrip.itemIds, booster.item.id]));
    const nextItems = nextItemIds
      .map((id) => itemsById.get(id))
      .filter((x): x is ClosetItem => Boolean(x));
    const nextPerms = generateSuitcasePermutations({
      suitcaseItems: nextItems,
      climate: resolvedClimateInfo.climate,
      vibe: activeVibe,
      directives,
      palette,
      maxPermutations: 30,
    });
    const nextPlanned = selectDailyOutfitsFromPermutations({
      permutations: nextPerms,
      outfitsNeeded,
      forecast: activeTrip.forecast,
      existingLabels: outfitSlots.map((o) => o.label),
    });
    updateActiveTrip((curr) => ({
      ...curr,
      itemIds: nextItemIds,
      outfits: nextPlanned,
      lastSummary: `Added ${booster.item.name} (+1 piece) → unlocked ${nextPerms.length} total mix-and-match combinations!`,
    }));
  };

  const handleToggleQuickPromptChip = (phrase: string) => {
    const curr = promptText.trim();
    const rx = new RegExp(`\\b${phrase.replace(/\s+/g, '\\s+')}\\b`, 'i');
    let nextPrompt: string;
    if (rx.test(curr)) {
      nextPrompt = curr
        .replace(rx, '')
        .replace(/\s*,\s*,/g, ',')
        .replace(/^[\s,]+|[\s,]+$/g, '')
        .replace(/\s{2,}/g, ' ');
    } else {
      nextPrompt = curr ? `${curr}, ${phrase}` : phrase;
    }
    updateActiveTrip((t) => ({ ...t, assistantPrompt: nextPrompt }));
  };

  const handleSwapSingleItem = (targetItemId: string) => {
    if (!activeTrip) return;
    const res = swapSingleSuitcaseItem({
      targetItemId,
      trip: activeTrip,
      allItems: activeItems,
      palette,
      excludeIds: swapHistory,
    });
    if (!res) return;
    setSwapHistory((prev) => [...prev.slice(-10), targetItemId, res.replacement.id]);
    const oldItem = itemsById.get(targetItemId);
    updateActiveTrip((curr) => ({
      ...curr,
      itemIds: res.nextItemIds,
      outfits: res.nextOutfits,
      pinnedIds: (curr.pinnedIds ?? []).filter((id) => id !== targetItemId),
      packedIds: curr.packedIds.filter((id) => id !== targetItemId),
      lastSummary: `Swapped ${oldItem?.name ?? 'item'} → ${res.replacement.name}.`,
    }));
  };

  const handleTogglePinItem = (itemId: string) => {
    updateActiveTrip((curr) => {
      const pins = curr.pinnedIds ?? [];
      const has = pins.includes(itemId);
      return {
        ...curr,
        pinnedIds: has ? pins.filter((x) => x !== itemId) : [...pins, itemId],
      };
    });
  };

  const handleClearSuitcase = () => {
    updateActiveTrip((curr) => ({
      ...curr,
      itemIds: [],
      pinnedIds: [],
      packedIds: [],
      outfits: [],
      lastSummary: undefined,
    }));
    setPickingForOutfitIdx(null);
  };

  const handleCreateTripSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTripName.trim();
    if (!trimmed) return;
    const defs = defaultDates();
    const endForOutfits = addDaysIso(defs.start, Math.max(1, newTripOutfits - 1));
    let forecast: TripDailyForecast[] | undefined;
    let forecastSource: 'live' | 'seasonal' | undefined;
    if (newTripLocation.trim()) {
      const res = await fetchOrEstimateTripWeather(
        newTripLocation.trim(),
        defs.start,
        endForOutfits || defs.end,
      );
      forecast = res.days;
      forecastSource = res.source;
    }
    const created: PackingTrip = {
      id: `trip-${Date.now()}`,
      name: trimmed,
      nights: Math.max(1, newTripOutfits - 1),
      outfitsNeeded: Math.max(1, newTripOutfits),
      location: newTripLocation.trim() || undefined,
      startDate: newTripLocation.trim() ? defs.start : undefined,
      endDate: newTripLocation.trim() ? endForOutfits || defs.end : undefined,
      forecast,
      forecastSource,
      vibe: 'Mixed',
      climateOverride: 'Auto',
      pinnedIds: [],
      outfits: [],
      itemIds: [],
      packedIds: [],
      createdAt: new Date().toISOString(),
    };
    onChangeTrips([created, ...trips]);
    setActiveTripId(created.id);
    setNewTripName('');
    setNewTripLocation('');
    setNewTripOpen(false);
    setSuitcaseTab('outfits');
  };

  const handleAdjustOutfitsNeeded = (delta: number) => {
    const nextN = Math.max(1, Math.min(21, outfitsNeeded + delta));
    updateActiveTrip((curr) => ({
      ...curr,
      nights: Math.max(1, nextN - 1),
      outfitsNeeded: nextN,
    }));
  };

  // Manually toggling an item in `+ Add From Closet` adds it to `itemIds` AND auto-pins it so Option B keeps it!
  const toggleItemInSuitcase = (itemId: string) => {
    updateActiveTrip((curr) => {
      const exists = curr.itemIds.includes(itemId);
      const nextIds = exists
        ? curr.itemIds.filter((x) => x !== itemId)
        : [...curr.itemIds, itemId];
      const currPins = curr.pinnedIds ?? [];
      const nextPins = exists
        ? currPins.filter((x) => x !== itemId)
        : Array.from(new Set([...currPins, itemId]));
      const nextPacked = exists
        ? curr.packedIds.filter((x) => x !== itemId)
        : curr.packedIds;
      const nextOutfits = exists
        ? (curr.outfits ?? []).map((o) => ({
            ...o,
            itemIds: o.itemIds.filter((x) => x !== itemId),
          }))
        : curr.outfits;
      return {
        ...curr,
        itemIds: nextIds,
        pinnedIds: nextPins,
        packedIds: nextPacked,
        outfits: nextOutfits,
      };
    });
  };

  const togglePacked = (itemId: string) => {
    updateActiveTrip((curr) => {
      const isP = curr.packedIds.includes(itemId);
      return {
        ...curr,
        packedIds: isP ? curr.packedIds.filter((x) => x !== itemId) : [...curr.packedIds, itemId],
      };
    });
  };

  const toggleItemInOutfitSlot = (slotIdx: number, itemId: string) => {
    updateActiveTrip((curr) => {
      const nextSlots = outfitSlots.map((slot, idx) => {
        if (idx !== slotIdx) return slot;
        const has = slot.itemIds.includes(itemId);
        return {
          ...slot,
          itemIds: has ? slot.itemIds.filter((x) => x !== itemId) : [...slot.itemIds, itemId],
        };
      });
      const nextSuitcaseIds = curr.itemIds.includes(itemId)
        ? curr.itemIds
        : [...curr.itemIds, itemId];
      return {
        ...curr,
        itemIds: nextSuitcaseIds,
        outfits: nextSlots,
      };
    });
  };

  const handleRenameOutfitSlot = (slotIdx: number, nextLabel: string) => {
    updateActiveTrip((curr) => ({
      ...curr,
      outfits: outfitSlots.map((slot, idx) =>
        idx === slotIdx ? { ...slot, label: nextLabel } : slot,
      ),
    }));
  };

  const savedTripLocations = useMemo(
    () =>
      Array.from(
        new Set(trips.map((t) => (t.location ?? '').trim()).filter((v) => v.length > 0)),
      ),
    [trips],
  );

  const handleFetchForecast = async (
    overrideLocation?: string,
    overrideStart?: string,
    overrideEnd?: string,
  ) => {
    if (!activeTrip) return;
    const loc = (overrideLocation ?? activeTrip.location ?? '').trim();
    if (!loc) return;
    const defs = defaultDates();
    const start = overrideStart || activeTrip.startDate || defs.start;
    const rawEnd = overrideEnd || activeTrip.endDate || addDaysIso(start, Math.max(1, outfitsNeeded - 1));
    const end = rawEnd > start ? rawEnd : addDaysIso(start, 1);
    const derivedDays = inclusiveTripDays(start, end);
    setWxLoading(true);
    try {
      const res = await fetchOrEstimateTripWeather(loc, start, end);
      updateActiveTrip((curr) => ({
        ...curr,
        location: loc,
        startDate: start,
        endDate: end,
        outfitsNeeded: derivedDays ?? curr.outfitsNeeded,
        nights: derivedDays ? Math.max(1, derivedDays - 1) : curr.nights,
        forecast: res.days,
        forecastSource: res.source,
      }));
    } finally {
      setWxLoading(false);
    }
  };

  const selectCandidates = useMemo(() => {
    const q = selectQuery.trim().toLowerCase();
    return activeItems.filter((it) => {
      if (!itemMatchesUnifiedFilters(it, tripFilters, palette)) return false;
      if (!q) return true;
      return `${it.name} ${it.designer} ${it.color} ${it.subcategory} ${it.material} ${it.pattern} ${it.notes ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [activeItems, tripFilters, palette, selectQuery]);

  const outfitPickerBase = outfitPickerSource === 'suitcase' ? suitcaseItems : activeItems;

  const outfitPickerPool = useMemo(() => {
    const q = outfitPickerQuery.trim().toLowerCase();
    return outfitPickerBase.filter((it) => {
      if (!itemMatchesUnifiedFilters(it, outfitPickerFilters, palette)) return false;
      if (!q) return true;
      return `${it.name} ${it.designer} ${it.color} ${it.category} ${it.subcategory} ${it.material}`
        .toLowerCase()
        .includes(q);
    });
  }, [outfitPickerBase, outfitPickerFilters, palette, outfitPickerQuery]);

  const unit = ownerTempUnit(owner);

  // Determine the single clearest primary action for the Smart Suitcase Co-Pilot
  const primaryCoPilotMode: 'recommend' | 'fill' | 'remix' =
    suitcaseItems.length === 0
      ? 'recommend'
      : filledOutfitsCount < outfitsNeeded
        ? 'fill'
        : pinnedInSuitcaseCount > 0
          ? 'remix'
          : 'recommend';

  const primaryCoPilotLabel =
    suitcaseItems.length === 0
      ? `Recommend ${outfitsNeeded} ${outfitsNeeded === 1 ? 'Outfit' : 'Outfits'}`
      : filledOutfitsCount < outfitsNeeded
        ? `Fill In the Rest (Keep ${suitcaseItems.length} Selected)`
        : pinnedInSuitcaseCount > 0
          ? `Update Around ${pinnedInSuitcaseCount} Pinned`
          : `Update ${outfitsNeeded} Outfits`;

  return (
    <section aria-labelledby="trips-heading" style={{ paddingBottom: 64, minWidth: 0 }}>
      {/* Clean Editorial Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div>
          <h1
            id="trips-heading"
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 'clamp(24px, 2.8vw, 32px)',
              fontWeight: 500,
              letterSpacing: '-0.02em',
              margin: 0,
            }}
          >
            {owner === 'briar' ? 'Briar’s Trip Planner' : 'Trip Planner'}
          </h1>
          <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--ink-2)' }}>
            Auto-recommend outfits, pack around favorite pieces, or mix and match combinations.
          </p>
        </div>

        <button
          type="button"
          className="btn btn--primary btn--sm"
          onClick={() => setNewTripOpen((v) => !v)}
        >
          <Plus size={14} />
          <span>New Trip</span>
        </button>
      </div>

      {/* Inline New Trip Composer */}
      {newTripOpen && (
        <form
          onSubmit={(e) => void handleCreateTripSubmit(e)}
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius)',
            padding: 16,
            marginBottom: 18,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            gap: 12,
            boxShadow: 'var(--shadow-1)',
          }}
        >
          <label style={{ flex: '1 1 180px', minWidth: 0, fontSize: 12, color: 'var(--ink-2)' }}>
            Trip Name
            <input
              type="text"
              required
              value={newTripName}
              onChange={(e) => setNewTripName(e.target.value)}
              placeholder="e.g., Bellport Weekend, London..."
              style={{
                marginTop: 4,
                width: '100%',
                height: 38,
                padding: '0 12px',
                borderRadius: 12,
                border: '1px solid var(--line-strong)',
                background: 'var(--bg)',
                color: 'var(--ink)',
                fontSize: 13,
              }}
            />
          </label>
          <label style={{ width: 120, fontSize: 12, color: 'var(--ink-2)' }}>
            Days / Outfits
            <input
              type="number"
              min={1}
              max={21}
              value={newTripOutfits}
              onChange={(e) => setNewTripOutfits(Math.max(1, parseInt(e.target.value, 10) || 1))}
              style={{
                marginTop: 4,
                width: '100%',
                height: 38,
                padding: '0 12px',
                borderRadius: 12,
                border: '1px solid var(--line-strong)',
                background: 'var(--bg)',
                color: 'var(--ink)',
                fontSize: 13,
              }}
            />
          </label>
          <div style={{ flex: '1 1 200px', minWidth: 0, fontSize: 12, color: 'var(--ink-2)' }}>
            <span>Trip Destination (Optional)</span>
            <DestinationAutocompleteInput
              value={newTripLocation}
              onChange={setNewTripLocation}
              savedLocations={savedTripLocations}
              placeholder="Select or type city…"
              height={38}
              borderRadius={12}
              ariaLabel="New trip destination city"
            />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="submit" className="btn btn--sm btn--primary" style={{ height: 38 }}>
              Create Trip
            </button>
            <button
              type="button"
              className="btn btn--sm"
              style={{ height: 38 }}
              onClick={() => setNewTripOpen(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Trip Selector Pills (shown when user has multiple trips) */}
      {trips.length > 1 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            overflowX: 'auto',
            paddingBottom: 8,
            marginBottom: 16,
            maxWidth: '100%',
          }}
        >
          {trips.map((t) => {
            const active = activeTrip?.id === t.id;
            const oNeeded = t.outfitsNeeded ?? (t.nights ?? 3) + 1;
            return (
              <button
                key={t.id}
                type="button"
                className={`btn btn--sm ${active ? 'btn--primary' : ''}`}
                style={{ flexShrink: 0, whiteSpace: 'nowrap' }}
                onClick={() => {
                  setActiveTripId(t.id);
                  setPickingForOutfitIdx(null);
                }}
              >
                <Briefcase size={13} />
                <span>{t.name}</span>
                <span style={{ opacity: 0.78, fontSize: 12 }}>
                  · {oNeeded} {oNeeded === 1 ? 'outfit' : 'outfits'}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {!activeTrip ? (
        <div
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius)',
            padding: 36,
            textAlign: 'center',
          }}
        >
          <p style={{ fontSize: 14, color: 'var(--ink-2)', marginBottom: 14 }}>
            Create a trip to build your suitcase, recommend outfits, and explore mix-and-match looks.
          </p>
          <button type="button" className="btn btn--primary" onClick={() => setNewTripOpen(true)}>
            <Plus size={15} />
            <span>Create First Trip</span>
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 16, minWidth: 0 }}>
          {/* =================================================================
              ZONE 1: TRIP SETUP (Destination, Dates, Outfits Count, Climate & Vibe)
             ================================================================= */}
          <div
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--line)',
              borderRadius: 'var(--radius)',
              padding: '16px 20px',
              boxShadow: 'var(--shadow-1)',
              minWidth: 0,
            }}
          >
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'flex-end',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'flex-end',
                  gap: 10,
                  flex: '1 1 320px',
                  minWidth: 0,
                }}
              >
                <div style={{ flex: '1 1 200px', minWidth: 0, fontSize: 12, color: 'var(--ink-2)' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <MapPin size={12} /> Destination
                  </span>
                  <DestinationAutocompleteInput
                    value={activeTrip.location ?? ''}
                    onChange={(nextLoc) =>
                      updateActiveTrip((curr) => ({ ...curr, location: nextLoc }))
                    }
                    onSelectCity={(opt) => {
                      void handleFetchForecast(opt.label);
                    }}
                    onPressEnter={() => {
                      void handleFetchForecast();
                    }}
                    savedLocations={savedTripLocations}
                    placeholder="Select or type city (e.g., Bellport, London)…"
                    height={36}
                    borderRadius={10}
                    ariaLabel="Trip destination city"
                  />
                </div>

                <label style={{ width: 136, fontSize: 12, color: 'var(--ink-2)' }}>
                  Start Date
                  <input
                    type="date"
                    value={activeTrip.startDate ?? ''}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      const defaultSpan = Math.max(1, outfitsNeeded - 1);
                      const nextEnd = nextStart
                        ? activeTrip.endDate && activeTrip.endDate > nextStart
                          ? activeTrip.endDate
                          : addDaysIso(nextStart, defaultSpan)
                        : activeTrip.endDate;
                      const derivedDays = inclusiveTripDays(nextStart, nextEnd);
                      updateActiveTrip((curr) => ({
                        ...curr,
                        startDate: nextStart,
                        endDate: nextEnd,
                        outfitsNeeded: derivedDays ?? curr.outfitsNeeded,
                        nights: derivedDays ? Math.max(1, derivedDays - 1) : curr.nights,
                      }));
                      if (nextStart && nextEnd && (activeTrip.location ?? '').trim()) {
                        void handleFetchForecast(undefined, nextStart, nextEnd);
                      }
                    }}
                    style={{
                      marginTop: 4,
                      width: '100%',
                      height: 36,
                      padding: '0 10px',
                      borderRadius: 10,
                      border: '1px solid var(--line-strong)',
                      background: 'var(--bg)',
                      color: 'var(--ink)',
                      fontSize: 12.5,
                    }}
                  />
                </label>

                <label style={{ width: 136, fontSize: 12, color: 'var(--ink-2)' }}>
                  End Date
                  <input
                    type="date"
                    min={activeTrip.startDate ? addDaysIso(activeTrip.startDate, 1) : undefined}
                    value={activeTrip.endDate ?? ''}
                    onFocus={() => {
                      if (!activeTrip.endDate && activeTrip.startDate) {
                        const nextMinEnd = addDaysIso(
                          activeTrip.startDate,
                          Math.max(1, outfitsNeeded - 1),
                        );
                        updateActiveTrip((curr) => ({ ...curr, endDate: nextMinEnd }));
                      }
                    }}
                    onChange={(e) => {
                      const rawEnd = e.target.value;
                      const startIso = activeTrip.startDate ?? '';
                      const nextEnd =
                        startIso && rawEnd && rawEnd <= startIso
                          ? addDaysIso(startIso, 1)
                          : rawEnd;
                      const derivedDays = inclusiveTripDays(startIso, nextEnd);
                      updateActiveTrip((curr) => ({
                        ...curr,
                        endDate: nextEnd,
                        outfitsNeeded: derivedDays ?? curr.outfitsNeeded,
                        nights: derivedDays ? Math.max(1, derivedDays - 1) : curr.nights,
                      }));
                      if (startIso && nextEnd && (activeTrip.location ?? '').trim()) {
                        void handleFetchForecast(undefined, startIso, nextEnd);
                      }
                    }}
                    style={{
                      marginTop: 4,
                      width: '100%',
                      height: 36,
                      padding: '0 10px',
                      borderRadius: 10,
                      border: '1px solid var(--line-strong)',
                      background: 'var(--bg)',
                      color: 'var(--ink)',
                      fontSize: 12.5,
                    }}
                  />
                </label>

                {/* Outfits Needed Stepper right alongside Dates */}
                <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                  <span>Outfits</span>
                  <div
                    style={{
                      marginTop: 4,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      height: 36,
                      padding: '0 6px',
                      borderRadius: 10,
                      background: 'var(--bg)',
                      border: '1px solid var(--line-strong)',
                    }}
                  >
                    <button
                      type="button"
                      className="btn btn--sm"
                      aria-label="Fewer outfits"
                      onClick={() => handleAdjustOutfitsNeeded(-1)}
                      disabled={outfitsNeeded <= 1}
                      style={{ width: 26, height: 26, padding: 0, borderRadius: 7 }}
                    >
                      <Minus size={12} />
                    </button>
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 13.5,
                        fontWeight: 700,
                        minWidth: 20,
                        textAlign: 'center',
                        color: 'var(--ink)',
                      }}
                    >
                      {outfitsNeeded}
                    </span>
                    <button
                      type="button"
                      className="btn btn--sm"
                      aria-label="More outfits"
                      onClick={() => handleAdjustOutfitsNeeded(1)}
                      disabled={outfitsNeeded >= 21}
                      style={{ width: 26, height: 26, padding: 0, borderRadius: 7 }}
                    >
                      <Plus size={12} />
                    </button>
                  </div>
                </div>

                {(activeTrip.location ?? '').trim().length > 0 && (
                  <button
                    type="button"
                    className="btn btn--sm"
                    style={{ height: 36 }}
                    disabled={wxLoading}
                    onClick={() => void handleFetchForecast()}
                  >
                    <CloudSun size={14} />
                    <span>{wxLoading ? 'Loading…' : 'Forecast'}</span>
                  </button>
                )}
              </div>

              {trips.length > 1 && (
                <button
                  type="button"
                  className="btn btn--sm"
                  style={{ height: 36 }}
                  onClick={() => {
                    const next = trips.filter((t) => t.id !== activeTrip.id);
                    onChangeTrips(next);
                    setActiveTripId(next[0]?.id ?? '');
                  }}
                  title="Delete trip"
                >
                  <Trash2 size={13} />
                </button>
              )}
            </div>

            {/* Compact Climate & Dress Vibe Selector Strip */}
            <div
              style={{
                marginTop: 14,
                paddingTop: 12,
                borderTop: '1px solid var(--line)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 16,
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                <span
                  style={{
                    fontSize: 11.5,
                    fontWeight: 700,
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                    color: 'var(--ink-2)',
                    marginRight: 2,
                  }}
                >
                  Climate
                </span>
                {CLIMATE_CHOICES.map((c) => {
                  const active = activeClimateChoice === c;
                  const label =
                    c === 'Auto' ? `Auto (${resolvedClimateInfo.climate})` : c;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() =>
                        updateActiveTrip((curr) => ({ ...curr, climateOverride: c }))
                      }
                      style={{
                        height: 28,
                        padding: '0 10px',
                        borderRadius: 999,
                        border: active
                          ? '1.5px solid var(--accent)'
                          : '1px solid var(--line-strong)',
                        background: active ? 'var(--accent-soft)' : 'var(--bg)',
                        color: active ? 'var(--accent)' : 'var(--ink-2)',
                        fontSize: 12,
                        fontWeight: active ? 600 : 500,
                        cursor: 'pointer',
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                <span
                  style={{
                    fontSize: 11.5,
                    fontWeight: 700,
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                    color: 'var(--ink-2)',
                    marginRight: 2,
                  }}
                >
                  Formality
                </span>
                {VIBE_CHOICES.map((v) => {
                  const active = activeVibe === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => updateActiveTrip((curr) => ({ ...curr, vibe: v }))}
                      style={{
                        height: 28,
                        padding: '0 10px',
                        borderRadius: 999,
                        border: active
                          ? '1.5px solid var(--accent)'
                          : '1px solid var(--line-strong)',
                        background: active ? 'var(--accent-soft)' : 'var(--bg)',
                        color: active ? 'var(--accent)' : 'var(--ink-2)',
                        fontSize: 12,
                        fontWeight: active ? 600 : 500,
                        cursor: 'pointer',
                      }}
                    >
                      {v}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Daily Forecast Strip */}
            {activeTrip.forecast && activeTrip.forecast.length > 0 && (
              <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--line)' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    marginBottom: 8,
                  }}
                >
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-2)' }}>
                    Daily High / Low ({unit}) · {activeTrip.location}
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                    {activeTrip.forecastSource === 'live' ? 'Live Forecast' : 'Typical for Dates'}
                  </span>
                </div>

                <div
                  style={{
                    display: 'flex',
                    gap: 8,
                    overflowX: 'auto',
                    paddingBottom: 4,
                    maxWidth: '100%',
                  }}
                >
                  {activeTrip.forecast.map((day) => {
                    const hi = convertTempForOwner(day.highC, owner);
                    const lo = convertTempForOwner(day.lowC, owner);
                    return (
                      <div
                        key={day.date}
                        style={{
                          flex: '0 0 auto',
                          minWidth: 104,
                          padding: '8px 11px',
                          borderRadius: 12,
                          background: 'var(--bg)',
                          border: '1px solid var(--line)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 3,
                        }}
                      >
                        <span style={{ fontSize: 11.5, color: 'var(--ink-2)', fontWeight: 500 }}>
                          {formatShortForecastDay(day.date)}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {renderWeatherIcon(day.condition)}
                          <span
                            style={{
                              fontFamily: 'var(--font-mono)',
                              fontSize: 13,
                              fontWeight: 700,
                              color: 'var(--ink)',
                            }}
                          >
                            {hi}° / {lo}°{unit.replace('°', '')}
                          </span>
                        </div>
                        <span style={{ fontSize: 11.5, color: 'var(--ink-2)' }}>{day.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* =================================================================
              ZONE 2: UNIFIED SMART SUITCASE CO-PILOT (Autonomous OR User-Guided)
             ================================================================= */}
          <div
            style={{
              background:
                'linear-gradient(135deg, var(--accent-soft) 0%, var(--surface) 58%)',
              border: '1px solid var(--line-strong)',
              borderRadius: 'var(--radius)',
              padding: '16px 20px',
              boxShadow: 'var(--shadow-1)',
              minWidth: 0,
              display: 'grid',
              gap: 12,
            }}
          >
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <div>
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 11.5,
                    fontWeight: 700,
                    letterSpacing: '0.07em',
                    textTransform: 'uppercase',
                    color: 'var(--accent)',
                  }}
                >
                  <Sparkles size={13} />
                  <span>Smart Suitcase Co-Pilot</span>
                </div>
                <p style={{ margin: '3px 0 0', fontSize: 13, color: 'var(--ink-2)' }}>
                  Leave blank to let the app decide from climate &amp; formality, or add any styling note at any stage.
                </p>
              </div>
            </div>

            {/* Natural-Language Direction Input + Context-Aware Primary Action */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <div style={{ position: 'relative', flex: '1 1 260px', minWidth: 0 }}>
                <input
                  type="text"
                  value={promptText}
                  onChange={(e) =>
                    updateActiveTrip((curr) => ({ ...curr, assistantPrompt: e.target.value }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleRunSmartPack(primaryCoPilotMode);
                    }
                  }}
                  placeholder='Optional: "I want relaxing clothes", "mix patterns", "something blue", "pack light"…'
                  aria-label="Optional styling preferences for trip recommendations"
                  style={{
                    width: '100%',
                    height: 42,
                    padding: promptText ? '0 34px 0 14px' : '0 14px',
                    borderRadius: 999,
                    border: '1px solid var(--line-strong)',
                    background: 'var(--surface)',
                    color: 'var(--ink)',
                    fontSize: 13,
                  }}
                />
                {promptText && (
                  <button
                    type="button"
                    aria-label="Clear styling note"
                    onClick={() =>
                      updateActiveTrip((curr) => ({ ...curr, assistantPrompt: '' }))
                    }
                    style={{
                      position: 'absolute',
                      right: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      width: 22,
                      height: 22,
                      borderRadius: '50%',
                      border: 'none',
                      background: 'var(--bg-band)',
                      color: 'var(--ink-2)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <X size={12} />
                  </button>
                )}
              </div>

              <button
                type="button"
                className="btn btn--primary"
                style={{ height: 42, padding: '0 18px', fontWeight: 600 }}
                onClick={() => handleRunSmartPack(primaryCoPilotMode)}
              >
                <Sparkles size={15} />
                <span>{primaryCoPilotLabel}</span>
              </button>

              {suitcaseItems.length === 0 ? (
                <button
                  type="button"
                  className="btn"
                  style={{ height: 42 }}
                  onClick={() => setSuitcaseTab('select')}
                >
                  <Plus size={14} />
                  <span>Pick Items First</span>
                </button>
              ) : (
                <>
                  {primaryCoPilotMode !== 'fill' && (
                    <button
                      type="button"
                      className="btn"
                      style={{ height: 42 }}
                      onClick={() => handleRunSmartPack('fill')}
                      title="Keep every item currently in your suitcase and fill any missing pieces"
                    >
                      <span>Keep All {suitcaseItems.length} &amp; Fill</span>
                    </button>
                  )}
                  {primaryCoPilotMode !== 'recommend' && (
                    <button
                      type="button"
                      className="btn"
                      style={{ height: 42 }}
                      onClick={() => handleRunSmartPack('recommend')}
                      title="Replace unpinned suitcase items with a fresh recommendation"
                    >
                      <RefreshCw size={13} />
                      <span>Start Fresh</span>
                    </button>
                  )}
                </>
              )}
            </div>

            {/* 1-Tap Quick Prompt Chips */}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 11.5, color: 'var(--ink-2)', marginRight: 2 }}>
                Quick ideas:
              </span>
              {QUICK_PROMPT_CHIPS.map((chip) => {
                const isSelected = new RegExp(
                  `\\b${chip.phrase.replace(/\s+/g, '\\s+')}\\b`,
                  'i',
                ).test(promptText);
                return (
                  <button
                    key={chip.phrase}
                    type="button"
                    onClick={() => handleToggleQuickPromptChip(chip.phrase)}
                    style={{
                      height: 26,
                      padding: '0 10px',
                      borderRadius: 999,
                      border: isSelected
                        ? '1.5px solid var(--accent)'
                        : '1px solid var(--line-strong)',
                      background: isSelected ? 'var(--accent-soft)' : 'var(--surface)',
                      color: isSelected ? 'var(--accent)' : 'var(--ink-2)',
                      fontSize: 11.5,
                      fontWeight: isSelected ? 600 : 500,
                      cursor: 'pointer',
                    }}
                  >
                    {isSelected ? `✓ ${chip.label}` : `+ ${chip.label}`}
                  </button>
                );
              })}
            </div>

            {/* Outcome Summary Line */}
            {activeTrip.lastSummary && (
              <div
                style={{
                  padding: '9px 13px',
                  borderRadius: 12,
                  background: 'var(--surface)',
                  border: '1px solid var(--line)',
                  fontSize: 12.5,
                  color: 'var(--ink)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <span>{activeTrip.lastSummary}</span>
                {suitcaseItems.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearSuitcase}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--ink-2)',
                      fontSize: 12,
                      textDecoration: 'underline',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    Reset suitcase
                  </button>
                )}
              </div>
            )}
          </div>

          {/* =================================================================
              ZONE 3: UNIFIED 3-TAB SUITCASE WORKSPACE
             ================================================================= */}
          <div
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--line)',
              borderRadius: 'var(--radius)',
              padding: 'clamp(16px, 2.5vw, 24px)',
              boxShadow: 'var(--shadow-1)',
              minWidth: 0,
            }}
          >
            {/* Clean 3-Step Tab Switcher */}
            <div
              role="tablist"
              aria-label="Trip suitcase views"
              style={{
                display: 'inline-flex',
                flexWrap: 'wrap',
                gap: 4,
                padding: 4,
                borderRadius: 999,
                background: 'var(--bg-band)',
                border: '1px solid var(--line)',
                marginBottom: 20,
                maxWidth: '100%',
              }}
            >
              {(
                [
                  {
                    id: 'outfits' as SuitcaseTab,
                    label: 'Outfits & Mix-and-Match',
                    badge:
                      permutations.length > 0
                        ? `${filledOutfitsCount}/${outfitsNeeded} · ${permutations.length} combos`
                        : `${filledOutfitsCount}/${outfitsNeeded}`,
                  },
                  {
                    id: 'suitcase' as SuitcaseTab,
                    label: 'Pack Bag',
                    badge:
                      packedCount > 0
                        ? `${packedCount}/${suitcaseItems.length} ✓`
                        : `${suitcaseItems.length}`,
                  },
                  {
                    id: 'select' as SuitcaseTab,
                    label: '+ Add From Closet',
                    badge: null,
                  },
                ] as const
              ).map((tb) => {
                const active = suitcaseTab === tb.id;
                return (
                  <button
                    key={tb.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSuitcaseTab(tb.id)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '8px 14px',
                      borderRadius: 999,
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: 13,
                      fontWeight: active ? 600 : 500,
                      background: active ? 'var(--surface)' : 'transparent',
                      color: active ? 'var(--ink)' : 'var(--ink-2)',
                      boxShadow: active ? 'var(--shadow-1)' : 'none',
                    }}
                  >
                    <span>{tb.label}</span>
                    {tb.badge !== null && (
                      <span
                        style={{
                          padding: '1px 7px',
                          borderRadius: 999,
                          fontSize: 11,
                          fontFamily: 'var(--font-mono)',
                          background: active ? 'var(--accent-soft)' : 'var(--surface)',
                          color: active ? 'var(--accent)' : 'var(--ink-2)',
                        }}
                      >
                        {tb.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* ==============================================================
                TAB 1: OUTFITS & MIX-AND-MATCH (Unifies Options A, B, and C!)
               ============================================================== */}
            {suitcaseTab === 'outfits' && (
              <div>
                {suitcaseItems.length === 0 ? (
                  /* Empty Suitcase: 3 Dead-Simple Starting Paths */
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))',
                      gap: 14,
                    }}
                  >
                    {/* Path A */}
                    <div
                      style={{
                        padding: 18,
                        borderRadius: 18,
                        border: '1px solid var(--line)',
                        background: 'var(--bg)',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 14,
                      }}
                    >
                      <div>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            letterSpacing: '0.07em',
                            textTransform: 'uppercase',
                            color: 'var(--accent)',
                          }}
                        >
                          Option A · Instant Plan
                        </span>
                        <h3
                          style={{
                            fontFamily: 'var(--font-display)',
                            fontSize: 17,
                            fontWeight: 500,
                            margin: '6px 0 4px',
                          }}
                        >
                          Recommend {outfitsNeeded} Outfits
                        </h3>
                        <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink-2)' }}>
                          Automatically selects a {resolvedClimateInfo.climate.toLowerCase()} {activeVibe.toLowerCase()} suitcase and builds {outfitsNeeded} complete outfits.
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        onClick={() => handleRunSmartPack('recommend')}
                      >
                        <Sparkles size={14} />
                        <span>Recommend {outfitsNeeded} Outfits</span>
                      </button>
                    </div>

                    {/* Path B */}
                    <div
                      style={{
                        padding: 18,
                        borderRadius: 18,
                        border: '1px solid var(--line)',
                        background: 'var(--bg)',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 14,
                      }}
                    >
                      <div>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            letterSpacing: '0.07em',
                            textTransform: 'uppercase',
                            color: '#1e8e3e',
                          }}
                        >
                          Option B · Start With Favorites
                        </span>
                        <h3
                          style={{
                            fontFamily: 'var(--font-display)',
                            fontSize: 17,
                            fontWeight: 500,
                            margin: '6px 0 4px',
                          }}
                        >
                          Pick Items &amp; Fill In the Rest
                        </h3>
                        <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink-2)' }}>
                          Choose any pieces you know you want to bring, then click &ldquo;Fill In the Rest&rdquo; to complete your suitcase.
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn btn--sm"
                        onClick={() => setSuitcaseTab('select')}
                      >
                        <Plus size={14} />
                        <span>Pick Items From Closet</span>
                      </button>
                    </div>

                    {/* Path C */}
                    <div
                      style={{
                        padding: 18,
                        borderRadius: 18,
                        border: '1px solid var(--line)',
                        background: 'var(--bg)',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 14,
                      }}
                    >
                      <div>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            letterSpacing: '0.07em',
                            textTransform: 'uppercase',
                            color: '#b06000',
                          }}
                        >
                          Option C · Capsule Permutations
                        </span>
                        <h3
                          style={{
                            fontFamily: 'var(--font-display)',
                            fontSize: 17,
                            fontWeight: 500,
                            margin: '6px 0 4px',
                          }}
                        >
                          Pack Light &amp; Mix-and-Match
                        </h3>
                        <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink-2)' }}>
                          Packs a tight interchangeable capsule and shows every valid outfit combination you can wear.
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn btn--sm"
                        onClick={() => {
                          const nextPrompt = promptText.toLowerCase().includes('pack light')
                            ? promptText
                            : promptText
                              ? `${promptText}, pack light`
                              : 'pack light';
                          handleRunSmartPack('recommend', nextPrompt);
                        }}
                      >
                        <Layers size={14} />
                        <span>Build Mix-and-Match Capsule</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'grid', gap: 26 }}>
                    {/* Option B Helper Banner when user has packed items but hasn't filled all N outfits yet */}
                    {filledOutfitsCount < outfitsNeeded && (
                      <div
                        style={{
                          padding: '12px 16px',
                          borderRadius: 16,
                          background: 'var(--accent-soft)',
                          border: '1px solid var(--accent)',
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                        }}
                      >
                        <span style={{ fontSize: 13, color: 'var(--ink)' }}>
                          <strong>
                            {suitcaseItems.length}{' '}
                            {suitcaseItems.length === 1 ? 'item' : 'items'}
                          </strong>{' '}
                          currently in your packing list ({filledOutfitsCount} of {outfitsNeeded}{' '}
                          outfits planned). Want the app to pack the missing pieces and build all{' '}
                          {outfitsNeeded} outfits?
                        </span>
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={() => handleRunSmartPack('fill')}
                        >
                          <Sparkles size={13} />
                          <span>Fill In the Rest</span>
                        </button>
                      </div>
                    )}

                    {/* --------------------------------------------------------
                        SUBSECTION A: YOUR N PLANNED DAILY OUTFITS
                       -------------------------------------------------------- */}
                    <div>
                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          marginBottom: 12,
                        }}
                      >
                        <div>
                          <h3
                            style={{
                              fontFamily: 'var(--font-display)',
                              fontSize: 18,
                              fontWeight: 500,
                              margin: 0,
                            }}
                          >
                            Planned Outfits ({filledOutfitsCount} of {outfitsNeeded})
                          </h3>
                          <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--ink-2)' }}>
                            Pieces with a <span style={{ fontFamily: 'var(--font-mono)' }}>×2</span>{' '}
                            badge are reused across outfits while packed once in your suitcase.
                          </p>
                        </div>

                        {permutations.length > 1 && (
                          <button
                            type="button"
                            className="btn btn--sm"
                            onClick={handleShuffleDailyPlan}
                            title="Shuffle daily looks using only your currently packed suitcase items"
                          >
                            <Shuffle size={13} />
                            <span>Remix {outfitsNeeded}-Day Plan</span>
                          </button>
                        )}
                      </div>

                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns:
                            'repeat(auto-fill, minmax(min(100%, 310px), 1fr))',
                          gap: 14,
                        }}
                      >
                        {outfitSlots.map((slot, idx) => {
                          const slotItems = slot.itemIds
                            .map((id) => itemsById.get(id))
                            .filter((x): x is ClosetItem => Boolean(x));
                          const isPicking = pickingForOutfitIdx === idx;

                          return (
                            <div
                              key={slot.id}
                              style={{
                                borderRadius: 18,
                                border: isPicking
                                  ? '2px solid var(--accent)'
                                  : '1px solid var(--line)',
                                background: 'var(--bg)',
                                padding: 14,
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 10,
                              }}
                            >
                              {/* Outfit Card Header */}
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'flex-start',
                                  justifyContent: 'space-between',
                                  gap: 8,
                                }}
                              >
                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <input
                                    type="text"
                                    value={slot.label}
                                    aria-label={`Outfit ${idx + 1} name`}
                                    onChange={(e) => handleRenameOutfitSlot(idx, e.target.value)}
                                    style={{
                                      fontFamily: 'var(--font-display)',
                                      fontSize: 15,
                                      fontWeight: 600,
                                      color: 'var(--ink)',
                                      background: 'transparent',
                                      border: 'none',
                                      padding: '2px 4px',
                                      borderRadius: 6,
                                      width: '100%',
                                    }}
                                  />
                                  {slot.note && (
                                    <div
                                      style={{
                                        fontSize: 11.5,
                                        color: 'var(--ink-2)',
                                        paddingLeft: 4,
                                        marginTop: 1,
                                      }}
                                    >
                                      {slot.note}
                                    </div>
                                  )}
                                </div>

                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 5,
                                    flexShrink: 0,
                                  }}
                                >
                                  {permutations.length > 1 && (
                                    <button
                                      type="button"
                                      className="btn btn--sm"
                                      onClick={() => handleCycleSingleDayOutfit(idx)}
                                      title="Swap to another mix-and-match combination from your suitcase"
                                      style={{ padding: '0 8px', height: 30 }}
                                    >
                                      <RefreshCw size={12} />
                                      <span>Swap</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className={`btn btn--sm ${isPicking ? 'btn--primary' : ''}`}
                                    onClick={() =>
                                      setPickingForOutfitIdx(isPicking ? null : idx)
                                    }
                                    style={{ padding: '0 9px', height: 30 }}
                                  >
                                    {isPicking ? <Check size={12} /> : <Plus size={12} />}
                                    <span>{isPicking ? 'Done' : 'Edit'}</span>
                                  </button>
                                  {slotItems.length > 0 && onTryOnOutfit && (
                                    <button
                                      type="button"
                                      className="btn btn--sm"
                                      onClick={() =>
                                        onTryOnOutfit(slotItems.map((x) => x.id))
                                      }
                                      title="Open in Outfit Builder"
                                      style={{ padding: '0 9px', height: 30 }}
                                    >
                                      <span>Try On</span>
                                      <ArrowRight size={12} />
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Outfit Visual Flat-Lay Strip */}
                              {slotItems.length === 0 ? (
                                <button
                                  type="button"
                                  onClick={() => setPickingForOutfitIdx(idx)}
                                  style={{
                                    padding: '18px 12px',
                                    borderRadius: 12,
                                    border: '1px dashed var(--line-strong)',
                                    background: 'var(--surface)',
                                    color: 'var(--ink-2)',
                                    fontSize: 12.5,
                                    cursor: 'pointer',
                                    textAlign: 'center',
                                  }}
                                >
                                  + Assign items or click &ldquo;Fill In the Rest&rdquo; above
                                </button>
                              ) : (
                                <div
                                  style={{
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    gap: 8,
                                  }}
                                >
                                  {slotItems.map((it) => {
                                    const reuseCount = itemOutfitUseCount.get(it.id) ?? 1;
                                    return (
                                      <div
                                        key={it.id}
                                        style={{
                                          position: 'relative',
                                          width: 64,
                                          height: 64,
                                          borderRadius: 12,
                                          background: '#ffffff',
                                          border: '1px solid var(--line)',
                                          padding: 5,
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                        }}
                                      >
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const src = itemImgSrc(it);
                                            if (src) {
                                              onZoomImage({
                                                src,
                                                title: it.name,
                                                subtitle: `${it.designer} · ${it.color}`,
                                              });
                                            } else {
                                              onOpenItem(it);
                                            }
                                          }}
                                          style={{
                                            width: '100%',
                                            height: '100%',
                                            border: 'none',
                                            background: 'transparent',
                                            padding: 0,
                                            cursor: 'zoom-in',
                                          }}
                                          title={`${it.name} (click to zoom)`}
                                        >
                                          <ItemThumb item={it} />
                                        </button>

                                        {reuseCount > 1 && (
                                          <span
                                            title={`Reused in ${reuseCount} outfits (packed once)`}
                                            style={{
                                              position: 'absolute',
                                              top: 4,
                                              left: 4,
                                              padding: '1px 5px',
                                              borderRadius: 999,
                                              background: 'var(--accent-soft)',
                                              color: 'var(--accent)',
                                              fontSize: 9.5,
                                              fontFamily: 'var(--font-mono)',
                                              fontWeight: 700,
                                            }}
                                          >
                                            ×{reuseCount}
                                          </span>
                                        )}

                                        <button
                                          type="button"
                                          aria-label={`Remove ${it.name} from ${slot.label}`}
                                          onClick={() => toggleItemInOutfitSlot(idx, it.id)}
                                          style={{
                                            position: 'absolute',
                                            top: 3,
                                            right: 3,
                                            width: 18,
                                            height: 18,
                                            borderRadius: '50%',
                                            border: 'none',
                                            background: 'rgba(32,33,36,0.68)',
                                            color: '#ffffff',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            cursor: 'pointer',
                                            padding: 0,
                                          }}
                                        >
                                          <X size={10} />
                                        </button>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Inline Piece Picker Drawer when editing a specific day's outfit */}
                      {pickingForOutfitIdx !== null && outfitSlots[pickingForOutfitIdx] && (
                        <div
                          style={{
                            marginTop: 16,
                            padding: 16,
                            borderRadius: 18,
                            border: '1.5px solid var(--accent)',
                            background: 'var(--surface)',
                            boxShadow: 'var(--shadow-2)',
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              flexWrap: 'wrap',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 10,
                              marginBottom: 12,
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <Layers size={16} style={{ color: 'var(--accent)' }} />
                              <strong style={{ fontSize: 14 }}>
                                Edit Pieces for {outfitSlots[pickingForOutfitIdx].label}
                              </strong>
                            </div>

                            <div
                              style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                alignItems: 'center',
                                gap: 6,
                              }}
                            >
                              <button
                                type="button"
                                className={`btn btn--sm ${outfitPickerSource === 'suitcase' ? 'btn--primary' : ''}`}
                                onClick={() => setOutfitPickerSource('suitcase')}
                              >
                                Packed Suitcase ({suitcaseItems.length})
                              </button>
                              <button
                                type="button"
                                className={`btn btn--sm ${outfitPickerSource === 'closet' ? 'btn--primary' : ''}`}
                                onClick={() => setOutfitPickerSource('closet')}
                              >
                                Full Closet ({activeItems.length})
                              </button>
                              <button
                                type="button"
                                className="btn btn--sm"
                                onClick={() => setPickingForOutfitIdx(null)}
                              >
                                Done
                              </button>
                            </div>
                          </div>

                          <div
                            style={{
                              display: 'grid',
                              gap: 10,
                              marginBottom: 12,
                            }}
                          >
                            <input
                              type="search"
                              value={outfitPickerQuery}
                              onChange={(e) => setOutfitPickerQuery(e.target.value)}
                              placeholder="Search piece to add or toggle…"
                              style={{
                                width: '100%',
                                maxWidth: 340,
                                height: 34,
                                padding: '0 12px',
                                borderRadius: 999,
                                border: '1px solid var(--line-strong)',
                                background: 'var(--bg)',
                                color: 'var(--ink)',
                                fontSize: 12.5,
                              }}
                            />
                            <UnifiedFilterBar
                              items={outfitPickerBase}
                              palette={palette}
                              filters={outfitPickerFilters}
                              onChange={setOutfitPickerFilters}
                            />
                          </div>

                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns:
                                'repeat(auto-fill, minmax(min(100%, 116px), 1fr))',
                              gap: 8,
                              maxHeight: 300,
                              overflowY: 'auto',
                              paddingRight: 4,
                            }}
                          >
                            {outfitPickerPool.slice(0, 60).map((cand) => {
                              const inThisOutfit =
                                outfitSlots[pickingForOutfitIdx].itemIds.includes(cand.id);
                              const totalUses = itemOutfitUseCount.get(cand.id) ?? 0;
                              return (
                                <button
                                  key={cand.id}
                                  type="button"
                                  onClick={() =>
                                    toggleItemInOutfitSlot(pickingForOutfitIdx, cand.id)
                                  }
                                  style={{
                                    textAlign: 'left',
                                    padding: 7,
                                    borderRadius: 12,
                                    border: inThisOutfit
                                      ? '2px solid var(--accent)'
                                      : '1px solid var(--line)',
                                    background: inThisOutfit
                                      ? 'var(--accent-soft)'
                                      : 'var(--bg)',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 4,
                                    position: 'relative',
                                  }}
                                >
                                  <div
                                    style={{
                                      width: '100%',
                                      aspectRatio: '1 / 1',
                                      borderRadius: 8,
                                      background: '#ffffff',
                                      padding: 4,
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                    }}
                                  >
                                    <ItemThumb item={cand} />
                                  </div>
                                  <div
                                    style={{
                                      fontSize: 11,
                                      fontWeight: 600,
                                      color: 'var(--ink)',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    {cand.name}
                                  </div>
                                  {totalUses > 0 && (
                                    <span style={{ fontSize: 10, color: 'var(--accent)' }}>
                                      In {totalUses} {totalUses === 1 ? 'outfit' : 'outfits'}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* --------------------------------------------------------
                        SUBSECTION B: MIX & MATCH PERMUTATIONS EXPLORER (Option C!)
                       -------------------------------------------------------- */}
                    <div
                      style={{
                        paddingTop: 20,
                        borderTop: '1px solid var(--line)',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          marginBottom: 12,
                        }}
                      >
                        <div>
                          <h3
                            style={{
                              fontFamily: 'var(--font-display)',
                              fontSize: 18,
                              fontWeight: 500,
                              margin: 0,
                            }}
                          >
                            Mix &amp; Match Combinations ({permutations.length})
                          </h3>
                          <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--ink-2)' }}>
                            {permutations.length > 0
                              ? `Your ${suitcaseItems.length} packed items create ${permutations.length} wearable outfit combinations — assign any look to a day or try it on.`
                              : 'Pack at least 1 top/sweater and 1 bottom to unlock automatic mix-and-match permutations.'}
                          </p>
                        </div>

                        {/* Permutation Filter Pills */}
                        {permutations.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                            {(
                              [
                                { id: 'all' as PermutationFilter, label: `All (${permutations.length})` },
                                { id: 'extra' as PermutationFilter, label: 'Backup Combos' },
                                { id: 'Layered' as PermutationFilter, label: 'Layered' },
                                { id: 'Pattern Mix' as PermutationFilter, label: 'Pattern Mix' },
                                { id: 'Relaxed' as PermutationFilter, label: 'Relaxed' },
                                { id: 'Smart Casual' as PermutationFilter, label: 'Smart Casual' },
                              ] as const
                            ).map((pf) => {
                              const active = permFilter === pf.id;
                              return (
                                <button
                                  key={pf.id}
                                  type="button"
                                  onClick={() => setPermFilter(pf.id)}
                                  style={{
                                    height: 28,
                                    padding: '0 10px',
                                    borderRadius: 999,
                                    border: active
                                      ? '1.5px solid var(--accent)'
                                      : '1px solid var(--line-strong)',
                                    background: active ? 'var(--accent-soft)' : 'var(--bg)',
                                    color: active ? 'var(--accent)' : 'var(--ink-2)',
                                    fontSize: 12,
                                    fontWeight: active ? 600 : 500,
                                    cursor: 'pointer',
                                  }}
                                >
                                  {pf.label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* 1-Piece Versatility Booster Callout */}
                      {booster && (
                        <div
                          style={{
                            marginBottom: 14,
                            padding: '10px 14px',
                            borderRadius: 14,
                            background: 'var(--bg)',
                            border: '1px solid var(--line-strong)',
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 12,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                            <div
                              style={{
                                width: 42,
                                height: 42,
                                borderRadius: 10,
                                background: '#ffffff',
                                border: '1px solid var(--line)',
                                padding: 3,
                                flexShrink: 0,
                              }}
                            >
                              <ItemThumb item={booster.item} />
                            </div>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink)' }}>
                                +1 Piece Capsule Booster: {booster.item.name}
                              </div>
                              <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                                {booster.reason}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            className="btn btn--sm"
                            onClick={handleAcceptBooster}
                          >
                            <Plus size={13} />
                            <span>Pack &amp; Unlock +{booster.unlockedCount} Looks</span>
                          </button>
                        </div>
                      )}

                      {filteredPermutations.length === 0 ? (
                        <div
                          style={{
                            padding: 20,
                            borderRadius: 14,
                            background: 'var(--bg)',
                            border: '1px dashed var(--line-strong)',
                            textAlign: 'center',
                            fontSize: 13,
                            color: 'var(--ink-2)',
                          }}
                        >
                          {permutations.length === 0 ? (
                            <button
                              type="button"
                              className="btn btn--primary btn--sm"
                              onClick={() => handleRunSmartPack('fill')}
                            >
                              <Sparkles size={13} />
                              <span>Fill Missing Pieces to Generate Combinations</span>
                            </button>
                          ) : (
                            <span>No combinations match this filter — try &ldquo;All&rdquo;.</span>
                          )}
                        </div>
                      ) : (
                        <>
                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns:
                                'repeat(auto-fill, minmax(min(100%, 265px), 1fr))',
                              gap: 12,
                            }}
                          >
                            {visiblePermutations.map((perm, pIdx) => {
                              const permItems = perm.itemIds
                                .map((id) => itemsById.get(id))
                                .filter((x): x is ClosetItem => Boolean(x));
                              const assignedDays = permDayAssignments.get(perm.id) ?? [];

                              return (
                                <div
                                  key={perm.id}
                                  style={{
                                    padding: 12,
                                    borderRadius: 16,
                                    border:
                                      assignedDays.length > 0
                                        ? '1.5px solid var(--accent)'
                                        : '1px solid var(--line)',
                                    background: 'var(--bg)',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'space-between',
                                    gap: 10,
                                  }}
                                >
                                  <div>
                                    <div
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: 6,
                                        marginBottom: 6,
                                      }}
                                    >
                                      <span
                                        style={{
                                          fontSize: 11,
                                          fontFamily: 'var(--font-mono)',
                                          color: 'var(--ink-2)',
                                          fontWeight: 600,
                                        }}
                                      >
                                        Combo #{pIdx + 1}
                                      </span>
                                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                        {assignedDays.map((dNum) => (
                                          <span
                                            key={dNum}
                                            style={{
                                              padding: '1px 7px',
                                              borderRadius: 999,
                                              background: 'var(--accent-soft)',
                                              color: 'var(--accent)',
                                              fontSize: 10.5,
                                              fontWeight: 700,
                                            }}
                                          >
                                            Day {dNum}
                                          </span>
                                        ))}
                                        {perm.tags.slice(0, 2).map((tg) => (
                                          <span
                                            key={tg}
                                            style={{
                                              padding: '1px 7px',
                                              borderRadius: 999,
                                              background: 'var(--surface)',
                                              border: '1px solid var(--line)',
                                              color: 'var(--ink-2)',
                                              fontSize: 10.5,
                                            }}
                                          >
                                            {tg}
                                          </span>
                                        ))}
                                      </div>
                                    </div>

                                    {/* Thumbnails */}
                                    <div
                                      style={{
                                        display: 'flex',
                                        gap: 5,
                                        overflowX: 'auto',
                                        paddingBottom: 2,
                                      }}
                                    >
                                      {permItems.slice(0, 5).map((it) => (
                                        <button
                                          key={it.id}
                                          type="button"
                                          onClick={() => {
                                            const src = itemImgSrc(it);
                                            if (src) {
                                              onZoomImage({
                                                src,
                                                title: it.name,
                                                subtitle: `${it.designer} · ${it.color}`,
                                              });
                                            } else {
                                              onOpenItem(it);
                                            }
                                          }}
                                          style={{
                                            width: 48,
                                            height: 48,
                                            flexShrink: 0,
                                            borderRadius: 9,
                                            background: '#ffffff',
                                            border: '1px solid var(--line)',
                                            padding: 3,
                                            cursor: 'zoom-in',
                                          }}
                                          title={it.name}
                                        >
                                          <ItemThumb item={it} />
                                        </button>
                                      ))}
                                    </div>

                                    <div
                                      style={{
                                        marginTop: 7,
                                        fontSize: 12.5,
                                        fontWeight: 600,
                                        color: 'var(--ink)',
                                        lineHeight: 1.3,
                                      }}
                                    >
                                      {perm.title}
                                    </div>
                                    <div style={{ fontSize: 11.5, color: 'var(--ink-2)', marginTop: 2 }}>
                                      {perm.rationale}
                                    </div>
                                  </div>

                                  <div
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      gap: 6,
                                    }}
                                  >
                                    <select
                                      aria-label={`Assign ${perm.title} to a trip day`}
                                      value=""
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        if (val !== '') {
                                          handleAssignPermutationToDay(perm, Number(val));
                                        }
                                      }}
                                      style={{
                                        height: 30,
                                        padding: '0 8px',
                                        borderRadius: 999,
                                        border: '1px solid var(--line-strong)',
                                        background: 'var(--surface)',
                                        color: 'var(--ink)',
                                        fontSize: 11.5,
                                        fontWeight: 500,
                                        cursor: 'pointer',
                                        flex: 1,
                                        minWidth: 0,
                                      }}
                                    >
                                      <option value="">Use for Day…</option>
                                      {outfitSlots.map((sl, dIdx) => (
                                        <option key={sl.id} value={dIdx}>
                                          {sl.label}
                                        </option>
                                      ))}
                                    </select>

                                    {onTryOnOutfit && (
                                      <button
                                        type="button"
                                        className="btn btn--sm"
                                        onClick={() => onTryOnOutfit(perm.itemIds)}
                                        style={{ height: 30, padding: '0 10px', flexShrink: 0 }}
                                      >
                                        <span>Try On</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {filteredPermutations.length > 10 && (
                            <div style={{ marginTop: 12, textAlign: 'center' }}>
                              <button
                                type="button"
                                className="btn btn--sm"
                                onClick={() => setShowAllPerms((v) => !v)}
                              >
                                {showAllPerms
                                  ? 'Show Top 10 Combinations'
                                  : `Show All ${filteredPermutations.length} Combinations`}
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ==============================================================
                TAB 2: PACKING LIST (Check off, Pin to keep, 1-Tap Swap, Remove)
               ============================================================== */}
            {suitcaseTab === 'suitcase' && (
              <div>
                {suitcaseItems.length === 0 ? (
                  <div
                    style={{
                      padding: '32px 20px',
                      borderRadius: 18,
                      background: 'var(--bg)',
                      border: '1px dashed var(--line-strong)',
                      textAlign: 'center',
                    }}
                  >
                    <p style={{ fontSize: 14, color: 'var(--ink-2)', margin: '0 0 14px' }}>
                      Your packing list is empty. Let the app recommend {outfitsNeeded} outfits or pick your favorite pieces first.
                    </p>
                    <div
                      style={{
                        display: 'inline-flex',
                        flexWrap: 'wrap',
                        justifyContent: 'center',
                        gap: 8,
                      }}
                    >
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        onClick={() => handleRunSmartPack('recommend')}
                      >
                        <Sparkles size={14} />
                        <span>Recommend {outfitsNeeded} Outfits</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn--sm"
                        onClick={() => setSuitcaseTab('select')}
                      >
                        <Plus size={14} />
                        <span>Add Items From Closet</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    {/* Visual Packing Progress + 1-Tap Actions */}
                    <div
                      style={{
                        padding: '14px 16px',
                        borderRadius: 18,
                        border: '1px solid var(--line)',
                        background: 'var(--bg)',
                        marginBottom: 18,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          marginBottom: 10,
                        }}
                      >
                        <div>
                          <div
                            style={{
                              fontFamily: 'var(--font-display)',
                              fontSize: 16,
                              fontWeight: 600,
                              color: 'var(--ink)',
                            }}
                          >
                            {packedCount} / {suitcaseItems.length} packed
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 2 }}>
                            Tap any row to check items off as they go into your bag.
                          </div>
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                          <button
                            type="button"
                            className="btn btn--sm"
                            onClick={() => void handleCopyPackListToNotes()}
                            style={{
                              borderColor: copiedNotesToast ? '#1e8e3e' : undefined,
                              color: copiedNotesToast ? '#1e8e3e' : undefined,
                            }}
                          >
                            {copiedNotesToast ? <Check size={13} /> : <Clipboard size={13} />}
                            <span>{copiedNotesToast ? 'Copied!' : 'Copy to Notes'}</span>
                          </button>

                          <button
                            type="button"
                            className="btn btn--sm"
                            onClick={() =>
                              handleSetAllPacked(packedCount < suitcaseItems.length)
                            }
                          >
                            <span>
                              {packedCount < suitcaseItems.length ? 'Check All' : 'Reset Checks'}
                            </span>
                          </button>

                          <button
                            type="button"
                            className="btn btn--sm"
                            onClick={() => setPackEditMode((v) => !v)}
                            style={{
                              borderColor: packEditMode ? 'var(--accent)' : undefined,
                              background: packEditMode ? 'var(--accent-soft)' : undefined,
                              color: packEditMode ? 'var(--accent)' : undefined,
                            }}
                          >
                            <span>{packEditMode ? 'Done Editing' : 'Edit List'}</span>
                          </button>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div
                        style={{
                          height: 8,
                          borderRadius: 999,
                          background: 'var(--bg-band)',
                          overflow: 'hidden',
                          border: '1px solid var(--line)',
                        }}
                      >
                        <div
                          style={{
                            width: `${Math.round((packedCount / Math.max(1, suitcaseItems.length)) * 100)}%`,
                            height: '100%',
                            background: '#34a853',
                            borderRadius: 999,
                            transition: 'width 220ms cubic-bezier(0.2, 0, 0, 1)',
                          }}
                        />
                      </div>

                      {packEditMode && (
                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: 8,
                            marginTop: 12,
                            paddingTop: 12,
                            borderTop: '1px solid var(--line)',
                          }}
                        >
                          <button
                            type="button"
                            className="btn btn--sm"
                            onClick={() => setSuitcaseTab('select')}
                          >
                            <Plus size={13} />
                            <span>Add More Items</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            onClick={() => handleRunSmartPack('fill')}
                          >
                            <Sparkles size={13} />
                            <span>Fill In Missing Pieces</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Category-Grouped Thumb-Friendly Checklist */}
                    <div style={{ display: 'grid', gap: 18 }}>
                      {groupedPackSections.map((sec) => (
                        <div key={sec.label}>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              marginBottom: 8,
                              padding: '0 4px',
                            }}
                          >
                            <span
                              style={{
                                fontSize: 12,
                                fontWeight: 700,
                                letterSpacing: '0.07em',
                                textTransform: 'uppercase',
                                color: 'var(--ink-2)',
                              }}
                            >
                              {sec.label}
                            </span>
                            <span
                              style={{
                                fontSize: 12,
                                fontFamily: 'var(--font-mono)',
                                color:
                                  sec.packedInGroup === sec.items.length
                                    ? '#1e8e3e'
                                    : 'var(--ink-2)',
                                fontWeight: 600,
                              }}
                            >
                              {sec.packedInGroup}/{sec.items.length}
                            </span>
                          </div>

                          <div style={{ display: 'grid', gap: 8 }}>
                            {sec.items.map((it) => {
                              const isPacked = packedSet.has(it.id);
                              const isPinned = pinnedSet.has(it.id);
                              const useCount = itemOutfitUseCount.get(it.id) ?? 0;

                              return (
                                <div
                                  key={it.id}
                                  role={!packEditMode ? 'checkbox' : undefined}
                                  aria-checked={!packEditMode ? isPacked : undefined}
                                  tabIndex={!packEditMode ? 0 : undefined}
                                  onClick={
                                    !packEditMode ? () => togglePacked(it.id) : undefined
                                  }
                                  onKeyDown={
                                    !packEditMode
                                      ? (e) => {
                                          if (e.key === ' ' || e.key === 'Enter') {
                                            e.preventDefault();
                                            togglePacked(it.id);
                                          }
                                        }
                                      : undefined
                                  }
                                  style={{
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    alignItems: 'center',
                                    gap: 12,
                                    minHeight: 62,
                                    padding: '8px 14px',
                                    borderRadius: 14,
                                    border: isPacked
                                      ? '1.5px solid rgba(30, 142, 62, 0.42)'
                                      : '1px solid var(--line)',
                                    background: isPacked
                                      ? 'rgba(52, 168, 83, 0.08)'
                                      : 'var(--bg)',
                                    cursor: !packEditMode ? 'pointer' : 'default',
                                    userSelect: 'none',
                                  }}
                                >
                                  <button
                                    type="button"
                                    aria-label={
                                      isPacked
                                        ? `Unmark ${it.name} packed`
                                        : `Mark ${it.name} packed`
                                    }
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      togglePacked(it.id);
                                    }}
                                    style={{
                                      width: 28,
                                      height: 28,
                                      borderRadius: 8,
                                      border: isPacked
                                        ? 'none'
                                        : '1.5px solid var(--line-strong)',
                                      background: isPacked ? '#1e8e3e' : 'var(--surface)',
                                      color: '#ffffff',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      cursor: 'pointer',
                                      flexShrink: 0,
                                    }}
                                  >
                                    {isPacked && <Check size={16} />}
                                  </button>

                                  <div
                                    style={{
                                      width: 46,
                                      height: 46,
                                      borderRadius: 10,
                                      border: '1px solid var(--line)',
                                      background: '#ffffff',
                                      padding: 3,
                                      flexShrink: 0,
                                    }}
                                  >
                                    <ItemThumb item={it} />
                                  </div>

                                  <div
                                    style={{
                                      flex: '1 1 150px',
                                      minWidth: 0,
                                    }}
                                  >
                                    <div
                                      style={{
                                        fontSize: 14,
                                        fontWeight: 600,
                                        color: 'var(--ink)',
                                        textDecoration: isPacked ? 'line-through' : 'none',
                                        opacity: isPacked ? 0.68 : 1,
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        whiteSpace: 'nowrap',
                                      }}
                                    >
                                      {it.name}
                                    </div>
                                    <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                                      {it.designer !== 'Unknown' ? `${it.designer} · ` : ''}
                                      {it.color}
                                    </div>
                                  </div>

                                  {useCount > 0 && !packEditMode && (
                                    <span
                                      style={{
                                        padding: '3px 8px',
                                        borderRadius: 999,
                                        background: 'var(--accent-soft)',
                                        color: 'var(--accent)',
                                        fontSize: 11,
                                        fontWeight: 600,
                                        flexShrink: 0,
                                      }}
                                    >
                                      {useCount}× worn
                                    </span>
                                  )}

                                  {packEditMode && (
                                    <div
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 6,
                                        flexShrink: 0,
                                      }}
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <button
                                        type="button"
                                        className="btn btn--sm"
                                        onClick={() => handleTogglePinItem(it.id)}
                                        style={{
                                          height: 32,
                                          padding: '0 10px',
                                          borderColor: isPinned ? 'var(--accent)' : undefined,
                                          background: isPinned
                                            ? 'var(--accent-soft)'
                                            : undefined,
                                          color: isPinned ? 'var(--accent)' : undefined,
                                        }}
                                      >
                                        <Pin size={12} />
                                        <span>{isPinned ? 'Pinned' : 'Pin'}</span>
                                      </button>

                                      <button
                                        type="button"
                                        className="btn btn--sm"
                                        onClick={() => handleSwapSingleItem(it.id)}
                                        style={{ height: 32, padding: '0 10px' }}
                                      >
                                        <RefreshCw size={12} />
                                        <span>Swap</span>
                                      </button>

                                      <button
                                        type="button"
                                        aria-label={`Remove ${it.name} from suitcase`}
                                        onClick={() => toggleItemInSuitcase(it.id)}
                                        style={{
                                          width: 32,
                                          height: 32,
                                          borderRadius: '50%',
                                          border: '1px solid var(--line)',
                                          background: 'var(--surface)',
                                          color: 'var(--ink-2)',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          cursor: 'pointer',
                                          flexShrink: 0,
                                        }}
                                      >
                                        <X size={13} />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ==============================================================
                TAB 3: + ADD FROM CLOSET (Option B Direct Picker + "Fill In the Rest")
               ============================================================== */}
            {suitcaseTab === 'select' && (
              <div>
                {/* Live Option B Bar right inside the picker as soon as 1+ item is selected */}
                {suitcaseItems.length > 0 && (
                  <div
                    style={{
                      marginBottom: 16,
                      padding: '12px 16px',
                      borderRadius: 16,
                      background: 'var(--accent-soft)',
                      border: '1px solid var(--accent)',
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {suitcaseItems.slice(0, 5).map((it) => (
                          <div
                            key={it.id}
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: 8,
                              background: '#ffffff',
                              border: '1px solid var(--line)',
                              padding: 2,
                            }}
                          >
                            <ItemThumb item={it} />
                          </div>
                        ))}
                      </div>
                      <span style={{ fontSize: 13, color: 'var(--ink)' }}>
                        <strong>
                          {suitcaseItems.length}{' '}
                          {suitcaseItems.length === 1 ? 'piece' : 'pieces'}
                        </strong>{' '}
                        in Packing List (auto-pinned). Ready for the app to fill in the remaining items?
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        onClick={() => handleRunSmartPack('fill')}
                      >
                        <Sparkles size={13} />
                        <span>Fill In the Rest ({outfitsNeeded} Outfits)</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn--sm"
                        onClick={() => setSuitcaseTab('suitcase')}
                      >
                        <span>View Packing List</span>
                      </button>
                    </div>
                  </div>
                )}

                <div style={{ display: 'grid', gap: 10, marginBottom: 16 }}>
                  <div style={{ position: 'relative', maxWidth: 380 }}>
                    <Search
                      size={14}
                      style={{
                        position: 'absolute',
                        left: 12,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: 'var(--ink-2)',
                      }}
                    />
                    <input
                      type="search"
                      value={selectQuery}
                      onChange={(e) => setSelectQuery(e.target.value)}
                      placeholder="Search your closet to add to suitcase…"
                      style={{
                        width: '100%',
                        height: 38,
                        padding: '0 12px 0 34px',
                        borderRadius: 999,
                        border: '1px solid var(--line-strong)',
                        background: 'var(--bg)',
                        color: 'var(--ink)',
                        fontSize: 13,
                      }}
                    />
                  </div>

                  <UnifiedFilterBar
                    items={activeItems}
                    palette={palette}
                    filters={tripFilters}
                    onChange={setTripFilters}
                    trailingActions={
                      <span style={{ fontSize: 12, color: 'var(--ink-2)', fontFamily: 'var(--font-mono)' }}>
                        {selectCandidates.length} {selectCandidates.length === 1 ? 'item' : 'items'}
                      </span>
                    }
                  />
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 148px), 1fr))',
                    gap: 12,
                  }}
                >
                  {selectCandidates.map((cand) => {
                    const inSuitcase = activeTrip.itemIds.includes(cand.id);
                    const zoomSrc = itemImgSrc(cand);
                    return (
                      <div
                        key={cand.id}
                        style={{
                          position: 'relative',
                          borderRadius: 16,
                          border: inSuitcase
                            ? '2px solid var(--accent)'
                            : '1px solid var(--line)',
                          background: inSuitcase ? 'var(--accent-soft)' : 'var(--bg)',
                          padding: 10,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => toggleItemInSuitcase(cand.id)}
                          style={{
                            width: '100%',
                            textAlign: 'left',
                            background: 'transparent',
                            border: 'none',
                            padding: 0,
                            cursor: 'pointer',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 6,
                          }}
                        >
                          <div
                            style={{
                              width: '100%',
                              aspectRatio: '1 / 1',
                              borderRadius: 10,
                              background: '#ffffff',
                              padding: 6,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <ItemThumb item={cand} />
                          </div>
                          <div
                            style={{
                              fontSize: 12,
                              fontWeight: 600,
                              color: 'var(--ink)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {cand.name}
                          </div>
                          <div
                            style={{
                              fontSize: 11,
                              color: 'var(--ink-2)',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                            }}
                          >
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                minWidth: 0,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              <span
                                style={{
                                  width: 8,
                                  height: 8,
                                  borderRadius: '50%',
                                  background: cand.colorHex,
                                  border: '1px solid rgba(0,0,0,0.16)',
                                  flexShrink: 0,
                                }}
                              />
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {cand.color}
                              </span>
                            </span>
                            <span
                              style={{
                                fontWeight: 700,
                                color: inSuitcase ? 'var(--accent)' : 'var(--ink-2)',
                              }}
                            >
                              {inSuitcase ? '✓ Added' : '+ Pack'}
                            </span>
                          </div>
                        </button>

                        {zoomSrc && (
                          <button
                            type="button"
                            aria-label={`Zoom ${cand.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onZoomImage({
                                src: zoomSrc,
                                title: cand.name,
                                subtitle: `${cand.designer} · ${cand.color}`,
                              });
                            }}
                            style={{
                              position: 'absolute',
                              top: 14,
                              right: 14,
                              width: 24,
                              height: 24,
                              borderRadius: '50%',
                              border: '1px solid var(--line)',
                              background: 'rgba(255,255,255,0.9)',
                              color: '#3c4043',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'zoom-in',
                              padding: 0,
                            }}
                          >
                            <Maximize2 size={11} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
