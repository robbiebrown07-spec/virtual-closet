import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Briefcase,
  Check,
  Clipboard,
  Cloud,
  CloudRain,
  CloudSnow,
  CloudSun,
  FileText,
  Layers,
  Loader2,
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
  Upload,
  User,
  X,
} from 'lucide-react';
import type { ClosetItem, ClothingCategory, OwnerId } from '../types';
import type { OwnerColorPalette } from '../lib/best-colors';
import { extractPackingListFromImage } from '../lib/live-gemini';
import {
  buildSuitcaseFromPackingList,
  getSameTypeSwapCandidates,
  parsePackingListText,
} from '../lib/packing-list-import';
import type {
  PackingTrip,
  TripClimateChoice,
  TripDailyForecast,
  TripFormalityVibe,
  TripOutfitCategory,
  TripOutfitCounts,
  TripPlannedOutfit,
} from '../lib/persistence';
import {
  TRIP_OUTFIT_CATEGORY_DEFS,
  buildSingleCategoryOutfit,
  buildSmartTripSuitcase,
  findBestVersatilityBooster,
  generateSuitcasePermutations,
  getTotalOutfitCounts,
  getTripOutfitCategoryDef,
  isSwimwearItem,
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
import { TripInlineTryOnCard } from './TripInlineTryOnCard';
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
  glassesOn?: boolean;
  ponytailOn?: boolean;
  onToggleGlasses?: () => void;
  onTogglePonytail?: () => void;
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
  glassesOn = false,
  ponytailOn = false,
  onToggleGlasses,
  onTogglePonytail,
}) => {
  const [activeTripId, setActiveTripId] = useState<string>(() => trips[0]?.id ?? '');
  const [suitcaseTab, setSuitcaseTab] = useState<SuitcaseTab>('outfits');
  const [newTripOpen, setNewTripOpen] = useState<boolean>(false);
  const [newTripName, setNewTripName] = useState<string>('');
  const [newTripOutfits, setNewTripOutfits] = useState<number>(4);
  const [newTripLocation, setNewTripLocation] = useState<string>('');

  const [tripFilters, setTripFilters] = useState<UnifiedFilterState>(EMPTY_UNIFIED_FILTERS);
  const [selectQuery, setSelectQuery] = useState<string>('');

  const [editingOutfitId, setEditingOutfitId] = useState<string | null>(null);
  const [outfitPickerSource, setOutfitPickerSource] = useState<'suitcase' | 'closet'>('suitcase');
  const [outfitPickerQuery, setOutfitPickerQuery] = useState<string>('');
  const [outfitPickerFilters, setOutfitPickerFilters] =
    useState<UnifiedFilterState>(EMPTY_UNIFIED_FILTERS);

  const [previewOutfitId, setPreviewOutfitId] = useState<string | null>(null);
  const [adHocPreviewOutfit, setAdHocPreviewOutfit] = useState<TripPlannedOutfit | null>(null);
  const [renderTriggerToken, setRenderTriggerToken] = useState<number>(0);
  const [addingOutfitForDay, setAddingOutfitForDay] = useState<number | null>(null);
  const tryOnCardRef = useRef<HTMLDivElement | null>(null);
  const nextOutfitSeqRef = useRef<number>(1);
  const importFileRef = useRef<HTMLInputElement | null>(null);

  const [importListOpen, setImportListOpen] = useState<boolean>(false);
  const [importTripName, setImportTripName] = useState<string>('');
  const [importDays, setImportDays] = useState<number>(7);
  const [importListText, setImportListText] = useState<string>('');
  const [importOcrLoading, setImportOcrLoading] = useState<boolean>(false);
  const [importOcrError, setImportOcrError] = useState<string | null>(null);

  const [swappingItemId, setSwappingItemId] = useState<string | null>(null);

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

  const tripDays = Math.max(
    1,
    Math.min(
      21,
      activeTrip?.days ??
        (activeTrip?.forecast?.length ? activeTrip.forecast.length : undefined) ??
        (activeTrip?.nights ? activeTrip.nights + 1 : undefined) ??
        4,
    ),
  );
  const outfitCounts: TripOutfitCounts = useMemo(
    () => activeTrip?.outfitCounts ?? {},
    [activeTrip?.outfitCounts],
  );
  const totalRequestedByCat = useMemo(() => getTotalOutfitCounts(outfitCounts), [outfitCounts]);
  const outfitsNeeded =
    totalRequestedByCat > 0
      ? totalRequestedByCat
      : Math.max(1, activeTrip?.outfitsNeeded ?? tripDays);

  const activeVibe: TripFormalityVibe = activeTrip?.vibe ?? 'Mixed';
  const activeClimateChoice: TripClimateChoice = activeTrip?.climateOverride ?? 'Auto';
  const promptText = activeTrip?.assistantPrompt ?? '';

  const directives = useMemo(() => parsePackerDirectives(promptText, owner), [promptText, owner]);
  const resolvedClimateInfo = useMemo(
    () =>
      activeTrip
        ? resolveTripClimate(activeTrip, directives)
        : { climate: 'Mild' as const, hasPrecip: false },
    [activeTrip, directives],
  );

  // Materialize planned outfits preserving multiple outfits per day (via dayIndex 1..tripDays)
  const outfitSlots: TripPlannedOutfit[] = useMemo(() => {
    if (!activeTrip) return [];
    const existing = activeTrip.outfits ?? [];
    if (existing.length > 0) {
      return existing.map((o, idx) => {
        const dIdx =
          typeof o.dayIndex === 'number' && o.dayIndex >= 1
            ? Math.min(tripDays, Math.floor(o.dayIndex))
            : (idx % tripDays) + 1;
        return { ...o, dayIndex: dIdx };
      });
    }
    const out: TripPlannedOutfit[] = [];
    for (let d = 1; d <= tripDays; d++) {
      const dayFx = activeTrip.forecast?.[d - 1];
      out.push({
        id: `slot-day-${d}`,
        dayIndex: d,
        label: dayFx ? `Day ${d} · ${formatShortForecastDay(dayFx.date)}` : `Day ${d}`,
        itemIds: [],
      });
    }
    return out;
  }, [activeTrip, tripDays]);

  const outfitsByDay = useMemo(() => {
    const map = new Map<number, TripPlannedOutfit[]>();
    for (let d = 1; d <= tripDays; d++) map.set(d, []);
    for (const o of outfitSlots) {
      const d = Math.max(1, Math.min(tripDays, o.dayIndex ?? 1));
      const arr = map.get(d);
      if (arr) arr.push(o);
    }
    return map;
  }, [outfitSlots, tripDays]);

  const filledOutfitsCount = useMemo(
    () => outfitSlots.filter((o) => o.itemIds.some((id) => itemsById.has(id))).length,
    [outfitSlots, itemsById],
  );

  // Combine saved outfits with any ad-hoc combo previewed from Mix & Match
  const tryOnCandidateOutfits = useMemo(() => {
    if (adHocPreviewOutfit && !outfitSlots.some((o) => o.id === adHocPreviewOutfit.id)) {
      return [adHocPreviewOutfit, ...outfitSlots];
    }
    return outfitSlots;
  }, [adHocPreviewOutfit, outfitSlots]);

  const activePreviewOutfit = useMemo(() => {
    if (previewOutfitId) {
      const exact = tryOnCandidateOutfits.find((o) => o.id === previewOutfitId);
      if (exact) return exact;
    }
    return outfitSlots.find((o) => o.itemIds.length > 0) ?? outfitSlots[0] ?? null;
  }, [previewOutfitId, tryOnCandidateOutfits, outfitSlots]);

  const previewItemIdSet = useMemo(
    () => new Set(activePreviewOutfit?.itemIds ?? []),
    [activePreviewOutfit],
  );

  const editingOutfit = useMemo(
    () => (editingOutfitId ? outfitSlots.find((o) => o.id === editingOutfitId) ?? null : null),
    [editingOutfitId, outfitSlots],
  );

  const suitcaseItems = useMemo(
    () =>
      (activeTrip?.itemIds ?? [])
        .map((id) => itemsById.get(id))
        .filter((x): x is ClosetItem => Boolean(x)),
    [activeTrip, itemsById],
  );

  const suitcaseBreakdownSummary = useMemo(() => {
    if (suitcaseItems.length === 0) return '';
    let tops = 0;
    let bottoms = 0;
    let dresses = 0;
    let swim = 0;
    let shoes = 0;
    let layers = 0;
    let acc = 0;
    for (const it of suitcaseItems) {
      if (isSwimwearItem(it)) swim++;
      else if (it.category === 'Dresses & One-Pieces') dresses++;
      else if (it.category === 'Tops') tops++;
      else if (it.category === 'Bottoms') bottoms++;
      else if (it.category === 'Shoes') shoes++;
      else if (
        it.category === 'Outerwear' ||
        it.category === 'Sweaters & Knits' ||
        it.category === 'Tailoring & Formal'
      )
        layers++;
      else acc++;
    }
    const parts: string[] = [];
    if (dresses > 0) parts.push(`${dresses} ${dresses === 1 ? 'Dress' : 'Dresses'}`);
    if (tops > 0) parts.push(`${tops} ${tops === 1 ? 'Top' : 'Tops'}`);
    if (bottoms > 0) parts.push(`${bottoms} ${bottoms === 1 ? 'Bottom' : 'Bottoms'}`);
    if (layers > 0) parts.push(`${layers} ${layers === 1 ? 'Layer' : 'Layers'}`);
    if (swim > 0) parts.push(`${swim} Swim`);
    if (shoes > 0) parts.push(`${shoes} ${shoes === 1 ? 'Shoe' : 'Shoes'}`);
    if (acc > 0) parts.push(`${acc} Acc`);
    return parts.join(' · ');
  }, [suitcaseItems]);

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
          const dNum = slot.dayIndex ?? idx + 1;
          if (!days.includes(dNum)) days.push(dNum);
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

  const scrollToInlineTryOnIfNarrow = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1020) {
      tryOnCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handlePreviewOutfitInline = (outfitId: string, triggerRender = true) => {
    setAdHocPreviewOutfit(null);
    setPreviewOutfitId(outfitId);
    if (triggerRender) {
      setRenderTriggerToken((t) => t + 1);
    }
    scrollToInlineTryOnIfNarrow();
  };

  const handlePreviewComboInline = (perm: OutfitPermutation) => {
    const matchingSlot = outfitSlots.find(
      (o) => o.itemIds.length > 0 && sameIdSet(o.itemIds, perm.itemIds),
    );
    if (matchingSlot) {
      handlePreviewOutfitInline(matchingSlot.id, true);
      return;
    }
    const synthetic: TripPlannedOutfit = {
      id: `preview-combo-${perm.id}`,
      dayIndex: 1,
      label: perm.title,
      itemIds: perm.itemIds,
      note: perm.rationale,
    };
    setAdHocPreviewOutfit(synthetic);
    setPreviewOutfitId(synthetic.id);
    setRenderTriggerToken((t) => t + 1);
    scrollToInlineTryOnIfNarrow();
  };

  const handleRunSmartPack = (
    mode: 'recommend' | 'fill' | 'remix',
    promptOverride?: string,
  ) => {
    if (!activeTrip) return;
    const res = buildSmartTripSuitcase({
      mode,
      trip: { ...activeTrip, days: tripDays, outfitsNeeded },
      allItems: activeItems,
      palette,
      promptOverride,
    });
    updateActiveTrip((curr) => ({
      ...curr,
      days: tripDays,
      outfitsNeeded: Math.max(res.plannedOutfits.length, outfitsNeeded),
      assistantPrompt: promptOverride ?? curr.assistantPrompt,
      itemIds: res.itemIds,
      pinnedIds: res.pinnedIds,
      outfits: res.plannedOutfits,
      packedIds: curr.packedIds.filter((id) => res.itemIds.includes(id)),
      lastSummary: res.summary,
    }));
    setAdHocPreviewOutfit(null);
    setPreviewOutfitId(res.plannedOutfits[0]?.id ?? null);
    setSuitcaseTab('outfits');
    setEditingOutfitId(null);
    setAddingOutfitForDay(null);
  };

  const handleAdjustOutfitCount = (cat: TripOutfitCategory, delta: number) => {
    updateActiveTrip((curr) => {
      const prevCounts: TripOutfitCounts = { ...(curr.outfitCounts ?? {}) };
      const currVal = Math.max(0, Math.floor(prevCounts[cat] ?? 0));
      const nextVal = Math.max(0, Math.min(14, currVal + delta));
      if (nextVal === 0) {
        delete prevCounts[cat];
      } else {
        prevCounts[cat] = nextVal;
      }
      const nextTotal = getTotalOutfitCounts(prevCounts);
      return {
        ...curr,
        outfitCounts: prevCounts,
        outfitsNeeded: nextTotal > 0 ? nextTotal : (curr.days ?? tripDays),
      };
    });
  };

  const handleClearOutfitCounts = () => {
    updateActiveTrip((curr) => ({
      ...curr,
      outfitCounts: {},
      outfitsNeeded: curr.days ?? tripDays,
    }));
  };

  const handleAdjustTripDays = (delta: number) => {
    const nextDays = Math.max(1, Math.min(21, tripDays + delta));
    updateActiveTrip((curr) => {
      const nextEnd = curr.startDate
        ? addDaysIso(curr.startDate, Math.max(1, nextDays - 1))
        : curr.endDate;
      const customTotal = getTotalOutfitCounts(curr.outfitCounts);
      return {
        ...curr,
        days: nextDays,
        nights: Math.max(1, nextDays - 1),
        endDate: nextEnd,
        outfitsNeeded: customTotal > 0 ? customTotal : nextDays,
      };
    });
  };

  const handleAddOutfitToDay = (dayNum: number, category?: TripOutfitCategory) => {
    if (!activeTrip) return;
    const sameDayOutfits = outfitsByDay.get(dayNum) ?? [];
    const avoidIds = new Set<string>(sameDayOutfits.flatMap((o) => o.itemIds));
    const suggestedIds = category
      ? buildSingleCategoryOutfit({
          category,
          suitcaseItems,
          allItems: activeItems,
          climate: resolvedClimateInfo.climate,
          palette,
          avoidItemIds: avoidIds,
        })
      : [];
    const catDef = category ? getTripOutfitCategoryDef(category) : null;
    const seq = nextOutfitSeqRef.current++;
    const newId = `outfit-d${dayNum}-${outfitSlots.length + 1}-${seq}`;
    const newOutfit: TripPlannedOutfit = {
      id: newId,
      dayIndex: dayNum,
      category,
      label: catDef
        ? `Day ${dayNum} · ${catDef.defaultSlotLabel}`
        : `Day ${dayNum} · Outfit ${sameDayOutfits.length + 1}`,
      itemIds: suggestedIds,
      note: catDef ? `${catDef.label} look` : undefined,
    };

    updateActiveTrip((curr) => {
      const nextOutfits = [...outfitSlots, newOutfit];
      const nextItemIds = Array.from(new Set([...curr.itemIds, ...suggestedIds]));
      return {
        ...curr,
        days: tripDays,
        itemIds: nextItemIds,
        outfits: nextOutfits,
        outfitsNeeded: Math.max(curr.outfitsNeeded ?? 1, nextOutfits.length),
      };
    });
    setAddingOutfitForDay(null);
    setAdHocPreviewOutfit(null);
    setPreviewOutfitId(newId);
    if (!category || suggestedIds.length === 0) {
      setEditingOutfitId(newId);
    }
  };

  const handleRemoveOutfitById = (outfitId: string) => {
    updateActiveTrip((curr) => {
      const nextOutfits = outfitSlots.filter((o) => o.id !== outfitId);
      return {
        ...curr,
        outfits: nextOutfits,
      };
    });
    if (editingOutfitId === outfitId) setEditingOutfitId(null);
    if (previewOutfitId === outfitId) setPreviewOutfitId(null);
  };

  const handleCycleOutfitCategory = (outfitId: string) => {
    updateActiveTrip((curr) => ({
      ...curr,
      outfits: outfitSlots.map((slot) => {
        if (slot.id !== outfitId) return slot;
        const currIdx = TRIP_OUTFIT_CATEGORY_DEFS.findIndex((d) => d.id === slot.category);
        const nextDef =
          TRIP_OUTFIT_CATEGORY_DEFS[(currIdx + 1) % TRIP_OUTFIT_CATEGORY_DEFS.length];
        return { ...slot, category: nextDef.id };
      }),
    }));
  };

  const handleShuffleDailyPlan = () => {
    if (!activeTrip || permutations.length === 0) return;
    const nextSeed = shuffleSeed + 1;
    setShuffleSeed(nextSeed);
    const nonSwimOutfits = outfitSlots.filter((o) => o.category !== 'swim');
    const nextNonSwim = selectDailyOutfitsFromPermutations({
      permutations,
      outfitsNeeded: Math.max(1, nonSwimOutfits.length),
      forecast: activeTrip.forecast,
      existingLabels: nonSwimOutfits.map((o) => o.label),
      shuffleSeed: nextSeed,
    });
    let cursor = 0;
    const merged = outfitSlots.map((slot) => {
      if (slot.category === 'swim') return slot;
      const replacement = nextNonSwim[cursor++];
      return replacement
        ? { ...slot, itemIds: replacement.itemIds, note: replacement.note }
        : slot;
    });
    updateActiveTrip((curr) => ({
      ...curr,
      outfits: merged,
      lastSummary: `Remixed your ${merged.length} outfits across ${permutations.length} mix-and-match combinations from the same ${suitcaseItems.length} packed items.`,
    }));
  };

  const handleCycleSingleOutfit = (outfitId: string) => {
    const currentSlot = outfitSlots.find((o) => o.id === outfitId);
    if (!currentSlot) return;

    // Special handling for swimwear slots: cycle through available bathing suits
    if (currentSlot.category === 'swim') {
      const avoidIds = new Set(currentSlot.itemIds);
      const nextSwimIds = buildSingleCategoryOutfit({
        category: 'swim',
        suitcaseItems,
        allItems: activeItems,
        climate: resolvedClimateInfo.climate,
        palette,
        avoidItemIds: avoidIds,
      });
      if (nextSwimIds.length > 0) {
        updateActiveTrip((curr) => ({
          ...curr,
          itemIds: Array.from(new Set([...curr.itemIds, ...nextSwimIds])),
          outfits: outfitSlots.map((slot) =>
            slot.id === outfitId ? { ...slot, itemIds: nextSwimIds } : slot,
          ),
        }));
      }
      return;
    }

    if (permutations.length === 0) return;
    const currentPermIdx = permutations.findIndex((p) =>
      sameIdSet(p.itemIds, currentSlot.itemIds),
    );
    const otherItemLists = outfitSlots
      .filter((o) => o.id !== outfitId)
      .map((s) => s.itemIds);
    let chosenPerm: OutfitPermutation | null = null;
    for (let offset = 1; offset <= permutations.length; offset++) {
      const cand = permutations[(Math.max(0, currentPermIdx) + offset) % permutations.length];
      const usedElsewhere = otherItemLists.some((ids) => sameIdSet(ids, cand.itemIds));
      if (!usedElsewhere) {
        chosenPerm = cand;
        break;
      }
    }
    const nextPerm =
      chosenPerm ?? permutations[(Math.max(0, currentPermIdx) + 1) % permutations.length];
    updateActiveTrip((curr) => ({
      ...curr,
      outfits: outfitSlots.map((slot) =>
        slot.id === outfitId
          ? { ...slot, itemIds: nextPerm.itemIds, note: nextPerm.rationale }
          : slot,
      ),
    }));
  };

  const handleAssignPermutationToOutfit = (perm: OutfitPermutation, targetValue: string) => {
    if (targetValue.startsWith('add-day-')) {
      const dayNum = Number(targetValue.replace('add-day-', ''));
      if (!Number.isFinite(dayNum) || dayNum < 1) return;
      const newId = `outfit-d${dayNum}-${Date.now()}`;
      const newSlot: TripPlannedOutfit = {
        id: newId,
        dayIndex: dayNum,
        label: `Day ${dayNum} · ${perm.title}`,
        itemIds: perm.itemIds,
        note: perm.rationale,
      };
      updateActiveTrip((curr) => ({
        ...curr,
        outfits: [...outfitSlots, newSlot],
      }));
      setPreviewOutfitId(newId);
      return;
    }

    updateActiveTrip((curr) => ({
      ...curr,
      outfits: outfitSlots.map((slot) =>
        slot.id === targetValue
          ? { ...slot, itemIds: perm.itemIds, note: perm.rationale }
          : slot,
      ),
    }));
    setPreviewOutfitId(targetValue);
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
    updateActiveTrip((curr) => ({
      ...curr,
      itemIds: nextItemIds,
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

  const handleReplaceItemDirectly = (oldItemId: string, newItemId: string) => {
    if (!activeTrip || oldItemId === newItemId) return;
    const oldItem = itemsById.get(oldItemId);
    const newItem = itemsById.get(newItemId);
    if (!newItem) return;
    updateActiveTrip((curr) => {
      const nextItemIds = Array.from(
        new Set(curr.itemIds.map((id) => (id === oldItemId ? newItemId : id))),
      );
      const nextOutfits = (curr.outfits ?? []).map((o) => ({
        ...o,
        itemIds: Array.from(
          new Set(o.itemIds.map((id) => (id === oldItemId ? newItemId : id))),
        ),
      }));
      return {
        ...curr,
        itemIds: nextItemIds,
        outfits: nextOutfits,
        pinnedIds: (curr.pinnedIds ?? []).map((id) => (id === oldItemId ? newItemId : id)),
        packedIds: curr.packedIds.filter((id) => id !== oldItemId),
        lastSummary: `Swapped ${oldItem?.name ?? 'item'} → ${newItem.name} across your suitcase & outfits.`,
      };
    });
    setSwappingItemId(null);
  };

  const swapPanelData = useMemo(() => {
    if (!swappingItemId || !activeTrip) return null;
    const targetItem = itemsById.get(swappingItemId);
    if (!targetItem) return null;
    const packedIds = new Set(activeTrip.itemIds);
    const { groupLabel, candidates } = getSameTypeSwapCandidates({
      targetItem,
      allItems: activeItems,
      packedIds,
      palette,
    });
    return { targetItem, groupLabel, candidates };
  }, [swappingItemId, activeTrip, itemsById, activeItems, palette]);

  const importParsedPreview = useMemo(() => {
    if (!importListText.trim()) return null;
    const { entries, inferredDays } = parsePackingListText(importListText);
    const activeEntries = entries.filter((e) => !e.ignored);
    const skippedEntries = entries.filter((e) => e.ignored);
    const totalCount = activeEntries.reduce((sum, e) => sum + e.count, 0);
    return { activeEntries, skippedEntries, totalCount, inferredDays };
  }, [importListText]);

  const handleUploadPackingListPhoto = async (file: File) => {
    setImportOcrLoading(true);
    setImportOcrError(null);
    try {
      const extracted = await extractPackingListFromImage(file);
      setImportListText(extracted);
      const { inferredDays } = parsePackingListText(extracted);
      if (inferredDays) {
        setImportDays(inferredDays);
      }
    } catch (err) {
      setImportOcrError(
        err instanceof Error ? err.message : 'Could not read that packing list image.',
      );
    } finally {
      setImportOcrLoading(false);
    }
  };

  const handleGenerateFromPackingList = (e: React.FormEvent) => {
    e.preventDefault();
    if (!importListText.trim()) return;
    const res = buildSuitcaseFromPackingList({
      rawText: importListText,
      days: importDays,
      allItems: activeItems,
      palette,
      owner,
    });
    const tripTitle =
      importTripName.trim() || `${res.days}-Day Packing List`;
    const nowIso = new Date().toISOString();
    const newTripId = `trip-list-${nextOutfitSeqRef.current++}-${Math.floor(Date.now() / 1000)}`;
    const created: PackingTrip = {
      id: newTripId,
      name: tripTitle,
      days: res.days,
      nights: Math.max(1, res.days - 1),
      outfitsNeeded: Math.max(1, res.plannedOutfits.length),
      outfitCounts: {},
      vibe: 'Mixed',
      climateOverride: 'Auto',
      pinnedIds: [],
      itemIds: res.itemIds,
      outfits: res.plannedOutfits,
      packedIds: [],
      lastSummary: res.summary,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    onChangeTrips([created, ...trips]);
    setActiveTripId(created.id);
    setPreviewOutfitId(res.plannedOutfits[0]?.id ?? null);
    setAdHocPreviewOutfit(null);
    setEditingOutfitId(null);
    setSwappingItemId(null);
    setImportListOpen(false);
    setSuitcaseTab('outfits');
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
    setEditingOutfitId(null);
    setPreviewOutfitId(null);
    setAdHocPreviewOutfit(null);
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
      days: Math.max(1, newTripOutfits),
      nights: Math.max(1, newTripOutfits - 1),
      outfitsNeeded: Math.max(1, newTripOutfits),
      outfitCounts: {},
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

  const toggleItemInOutfitSlot = (outfitId: string, itemId: string) => {
    updateActiveTrip((curr) => {
      const nextSlots = outfitSlots.map((slot) => {
        if (slot.id !== outfitId) return slot;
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

  const handleRenameOutfitSlot = (outfitId: string, nextLabel: string) => {
    updateActiveTrip((curr) => ({
      ...curr,
      outfits: outfitSlots.map((slot) =>
        slot.id === outfitId ? { ...slot, label: nextLabel } : slot,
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
    const rawEnd = overrideEnd || activeTrip.endDate || addDaysIso(start, Math.max(1, tripDays - 1));
    const end = rawEnd > start ? rawEnd : addDaysIso(start, 1);
    const derivedDays = inclusiveTripDays(start, end);
    setWxLoading(true);
    try {
      const res = await fetchOrEstimateTripWeather(loc, start, end);
      updateActiveTrip((curr) => {
        const customTotal = getTotalOutfitCounts(curr.outfitCounts);
        return {
          ...curr,
          location: loc,
          startDate: start,
          endDate: end,
          days: derivedDays ?? curr.days ?? tripDays,
          outfitsNeeded: customTotal > 0 ? customTotal : (derivedDays ?? curr.outfitsNeeded),
          nights: derivedDays ? Math.max(1, derivedDays - 1) : curr.nights,
          forecast: res.days,
          forecastSource: res.source,
        };
      });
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

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className={`btn btn--sm ${importListOpen ? 'btn--primary' : ''}`}
            data-testid="open-import-packing-list-btn"
            onClick={() => {
              setImportListOpen((v) => !v);
              setNewTripOpen(false);
            }}
          >
            <Upload size={14} />
            <span>Import Packing List</span>
          </button>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => {
              setNewTripOpen((v) => !v);
              setImportListOpen(false);
            }}
          >
            <Plus size={14} />
            <span>New Trip</span>
          </button>
        </div>
      </div>

      {/* Inline Import Packing List Composer (Upload Photo/Screenshot OR Paste Text) */}
      {importListOpen && (
        <form
          data-testid="import-packing-list-panel"
          onSubmit={handleGenerateFromPackingList}
          style={{
            background: 'var(--surface)',
            border: '1.5px solid var(--accent)',
            borderRadius: 'var(--radius)',
            padding: 18,
            marginBottom: 18,
            display: 'grid',
            gap: 12,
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
            }}
          >
            <div>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 12,
                  fontWeight: 700,
                  letterSpacing: '0.05em',
                  textTransform: 'uppercase',
                  color: 'var(--accent)',
                }}
              >
                <FileText size={13} />
                <span>Import Packing List</span>
              </div>
              <p style={{ margin: '3px 0 0', fontSize: 12.5, color: 'var(--ink-2)' }}>
                Upload a screenshot of your packing list or paste it below. We’ll draft a matching suitcase from your closet (skipping basics like underwear) and show day-by-day outfit combinations you can swap in 1 tap.
              </p>
            </div>

            <div>
              <input
                ref={importFileRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadPackingListPhoto(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                className="btn btn--sm"
                disabled={importOcrLoading}
                onClick={() => importFileRef.current?.click()}
              >
                {importOcrLoading ? (
                  <Loader2 size={14} className="spin" />
                ) : (
                  <Upload size={14} />
                )}
                <span>{importOcrLoading ? 'Reading List…' : 'Upload List Screenshot'}</span>
              </button>
            </div>
          </div>

          {importOcrError && (
            <div
              style={{
                padding: '8px 12px',
                borderRadius: 10,
                background: '#fce8e6',
                color: '#c5221f',
                fontSize: 12,
              }}
            >
              {importOcrError}
            </div>
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <label style={{ flex: '1 1 220px', minWidth: 0, fontSize: 12, color: 'var(--ink-2)' }}>
              Trip Name
              <input
                type="text"
                value={importTripName}
                onChange={(e) => setImportTripName(e.target.value)}
                placeholder="e.g., 7-Day Warm Weather Trip"
                style={{
                  marginTop: 4,
                  width: '100%',
                  height: 36,
                  padding: '0 12px',
                  borderRadius: 10,
                  border: '1px solid var(--line-strong)',
                  background: 'var(--bg)',
                  color: 'var(--ink)',
                  fontSize: 13,
                }}
              />
            </label>

            <label style={{ width: 120, fontSize: 12, color: 'var(--ink-2)' }}>
              Trip Days
              <input
                type="number"
                min={1}
                max={21}
                value={importDays}
                onChange={(e) =>
                  setImportDays(Math.max(1, Math.min(21, parseInt(e.target.value, 10) || 1)))
                }
                style={{
                  marginTop: 4,
                  width: '100%',
                  height: 36,
                  padding: '0 12px',
                  borderRadius: 10,
                  border: '1px solid var(--line-strong)',
                  background: 'var(--bg)',
                  color: 'var(--ink)',
                  fontSize: 13,
                }}
              />
            </label>
          </div>

          <label style={{ fontSize: 12, color: 'var(--ink-2)' }}>
            Packing List Items (one per line — quantities like &ldquo;Polos x3&rdquo; or &ldquo;Shorts x5&rdquo; supported)
            <textarea
              data-testid="import-packing-list-textarea"
              rows={6}
              value={importListText}
              onChange={(e) => {
                const next = e.target.value;
                setImportListText(next);
                const { inferredDays } = parsePackingListText(next);
                if (inferredDays) setImportDays(inferredDays);
              }}
              placeholder={
                'Sandals\nVivaia sneakers\nBaseball hat\nSunglasses\nPolos x3\nT shirts x3\nShorts x5\nBathing suits x3\nLong pants x2\nLight sweater\nLight sweatshirt'
              }
              style={{
                marginTop: 4,
                width: '100%',
                padding: '10px 12px',
                borderRadius: 12,
                border: '1px solid var(--line-strong)',
                background: 'var(--bg)',
                color: 'var(--ink)',
                fontSize: 13,
                fontFamily: 'inherit',
                resize: 'vertical',
                lineHeight: 1.45,
              }}
            />
          </label>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>
              {importParsedPreview ? (
                <span>
                  Detected <strong>{importParsedPreview.totalCount}</strong> closet items across{' '}
                  <strong>{importDays}</strong> {importDays === 1 ? 'day' : 'days'}
                  {importParsedPreview.skippedEntries.length > 0 && (
                    <>
                      {' '}
                      · skipping{' '}
                      {importParsedPreview.skippedEntries.map((s) => s.rawLine).join(', ')}
                    </>
                  )}
                </span>
              ) : (
                <span>Upload a screenshot or paste your list to generate a starting suitcase.</span>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="submit"
                className="btn btn--primary btn--sm"
                data-testid="submit-import-packing-list-btn"
                disabled={!importListText.trim()}
              >
                <Sparkles size={14} />
                <span>Generate Suitcase &amp; Outfits</span>
              </button>
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => setImportListOpen(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}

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
            const dCount = t.days ?? (t.nights ? t.nights + 1 : 4);
            return (
              <button
                key={t.id}
                type="button"
                className={`btn btn--sm ${active ? 'btn--primary' : ''}`}
                style={{ flexShrink: 0, whiteSpace: 'nowrap' }}
                onClick={() => {
                  setActiveTripId(t.id);
                  setEditingOutfitId(null);
                  setPreviewOutfitId(null);
                  setAdHocPreviewOutfit(null);
                  setAddingOutfitForDay(null);
                }}
              >
                <Briefcase size={13} />
                <span>{t.name}</span>
                <span style={{ opacity: 0.78, fontSize: 12 }}>
                  · {dCount} {dCount === 1 ? 'day' : 'days'}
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
              ZONE 1: TRIP SETUP (Destination, Dates, Days, Climate & Formality Counts)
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
                      const defaultSpan = Math.max(1, tripDays - 1);
                      const nextEnd = nextStart
                        ? activeTrip.endDate && activeTrip.endDate > nextStart
                          ? activeTrip.endDate
                          : addDaysIso(nextStart, defaultSpan)
                        : activeTrip.endDate;
                      const derivedDays = inclusiveTripDays(nextStart, nextEnd);
                      updateActiveTrip((curr) => {
                        const customTotal = getTotalOutfitCounts(curr.outfitCounts);
                        return {
                          ...curr,
                          startDate: nextStart,
                          endDate: nextEnd,
                          days: derivedDays ?? curr.days ?? tripDays,
                          outfitsNeeded:
                            customTotal > 0 ? customTotal : (derivedDays ?? curr.outfitsNeeded),
                          nights: derivedDays ? Math.max(1, derivedDays - 1) : curr.nights,
                        };
                      });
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
                          Math.max(1, tripDays - 1),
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
                      updateActiveTrip((curr) => {
                        const customTotal = getTotalOutfitCounts(curr.outfitCounts);
                        return {
                          ...curr,
                          endDate: nextEnd,
                          days: derivedDays ?? curr.days ?? tripDays,
                          outfitsNeeded:
                            customTotal > 0 ? customTotal : (derivedDays ?? curr.outfitsNeeded),
                          nights: derivedDays ? Math.max(1, derivedDays - 1) : curr.nights,
                        };
                      });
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

                {/* Trip Days Stepper right alongside Dates */}
                <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                  <span>Days</span>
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
                      aria-label="Fewer days"
                      onClick={() => handleAdjustTripDays(-1)}
                      disabled={tripDays <= 1}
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
                      {tripDays}
                    </span>
                    <button
                      type="button"
                      className="btn btn--sm"
                      aria-label="More days"
                      onClick={() => handleAdjustTripDays(1)}
                      disabled={tripDays >= 21}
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

            {/* Outfits Needed by Formality & Activity */}
            <div
              data-testid="trip-outfit-counts-bar"
              style={{
                marginTop: 14,
                paddingTop: 12,
                borderTop: '1px solid var(--line)',
                display: 'grid',
                gap: 10,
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
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: 700,
                      letterSpacing: '0.04em',
                      textTransform: 'uppercase',
                      color: 'var(--ink-2)',
                    }}
                  >
                    Outfits Needed by Type
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                    Set exact counts (e.g. 3× Formal, 2× Bathing Suits)
                  </span>
                </div>

                {totalRequestedByCat > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                    <span
                      style={{
                        padding: '3px 10px',
                        borderRadius: 999,
                        background: 'var(--accent-soft)',
                        color: 'var(--accent)',
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      {totalRequestedByCat} {totalRequestedByCat === 1 ? 'outfit' : 'outfits'}:{' '}
                      {TRIP_OUTFIT_CATEGORY_DEFS.filter((d) => (outfitCounts[d.id] ?? 0) > 0)
                        .map((d) => `${outfitCounts[d.id]}× ${d.shortLabel}`)
                        .join(' · ')}
                    </span>
                    <button
                      type="button"
                      onClick={handleClearOutfitCounts}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--ink-2)',
                        fontSize: 12,
                        textDecoration: 'underline',
                        cursor: 'pointer',
                      }}
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      style={{ height: 30, padding: '0 12px' }}
                      onClick={() =>
                        handleRunSmartPack(suitcaseItems.length > 0 ? 'fill' : 'recommend')
                      }
                    >
                      <Sparkles size={12} />
                      <span>Build Packing Plan</span>
                    </button>
                  </div>
                )}
              </div>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                {TRIP_OUTFIT_CATEGORY_DEFS.map((cat) => {
                  const val = Math.max(0, Math.floor(outfitCounts[cat.id] ?? 0));
                  const active = val > 0;
                  return (
                    <div
                      key={cat.id}
                      data-testid={`outfit-count-${cat.id}`}
                      style={{
                        flex: '1 1 196px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '7px 11px',
                        borderRadius: 12,
                        border: active
                          ? `1.5px solid ${cat.accentBorder}`
                          : '1px solid var(--line-strong)',
                        background: active ? cat.accentBg : 'var(--bg)',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: 12.5,
                            fontWeight: active ? 700 : 600,
                            color: active ? cat.accentText : 'var(--ink)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {cat.label}
                        </div>
                      </div>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                        <button
                          type="button"
                          aria-label={`Fewer ${cat.label}`}
                          disabled={val <= 0}
                          onClick={() => handleAdjustOutfitCount(cat.id, -1)}
                          style={{
                            width: 24,
                            height: 24,
                            borderRadius: 7,
                            border: '1px solid var(--line-strong)',
                            background: 'var(--surface)',
                            color: 'var(--ink)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: val <= 0 ? 'not-allowed' : 'pointer',
                            opacity: val <= 0 ? 0.4 : 1,
                            padding: 0,
                          }}
                        >
                          <Minus size={11} />
                        </button>
                        <span
                          data-testid={`outfit-count-val-${cat.id}`}
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: 13,
                            fontWeight: 700,
                            minWidth: 18,
                            textAlign: 'center',
                            color: active ? cat.accentText : 'var(--ink)',
                          }}
                        >
                          {val}
                        </span>
                        <button
                          type="button"
                          aria-label={`More ${cat.label}`}
                          disabled={val >= 14}
                          onClick={() => handleAdjustOutfitCount(cat.id, 1)}
                          style={{
                            width: 24,
                            height: 24,
                            borderRadius: 7,
                            border: '1px solid var(--line-strong)',
                            background: 'var(--surface)',
                            color: 'var(--ink)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: val >= 14 ? 'not-allowed' : 'pointer',
                            padding: 0,
                          }}
                        >
                          <Plus size={11} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Compact Climate & Overall Vibe Selector Strip */}
            <div
              style={{
                marginTop: 12,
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
                  Overall Vibe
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
                  <div style={{ display: 'grid', gap: 24 }}>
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
                        TOP COMPACT COLLECTION STRIP: ALL SELECTED PIECES AT ONCE
                       -------------------------------------------------------- */}
                    <div
                      data-testid="trip-selected-collection"
                      style={{
                        padding: '14px 16px',
                        borderRadius: 18,
                        border: '1px solid var(--line)',
                        background: 'var(--bg)',
                        display: 'grid',
                        gap: 10,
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
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 8 }}>
                          <h3
                            style={{
                              fontFamily: 'var(--font-display)',
                              fontSize: 15.5,
                              fontWeight: 600,
                              margin: 0,
                              color: 'var(--ink)',
                            }}
                          >
                            Selected for This Trip ({suitcaseItems.length}{' '}
                            {suitcaseItems.length === 1 ? 'piece' : 'pieces'})
                          </h3>
                          {suitcaseBreakdownSummary && (
                            <span style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                              {suitcaseBreakdownSummary}
                            </span>
                          )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn--sm"
                            style={{ height: 30, padding: '0 10px' }}
                            onClick={() => setSuitcaseTab('select')}
                          >
                            <Plus size={12} />
                            <span>Add Items</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn--sm"
                            style={{ height: 30, padding: '0 10px' }}
                            onClick={() => setSuitcaseTab('suitcase')}
                          >
                            <span>Pack Bag ({packedCount}/{suitcaseItems.length})</span>
                          </button>
                        </div>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          gap: 7,
                        }}
                      >
                        {suitcaseItems.map((it) => {
                          const reuseCount = itemOutfitUseCount.get(it.id) ?? 0;
                          const inActivePreview = previewItemIdSet.has(it.id);
                          const isPinned = pinnedSet.has(it.id);
                          return (
                            <div
                              key={it.id}
                              data-testid={`selected-tile-${it.id}`}
                              style={{
                                position: 'relative',
                                width: 54,
                                height: 54,
                                borderRadius: 11,
                                background: '#ffffff',
                                border: inActivePreview
                                  ? '2px solid var(--accent)'
                                  : '1px solid var(--line)',
                                boxShadow: inActivePreview
                                  ? '0 0 0 2px var(--accent-soft)'
                                  : 'none',
                                padding: 4,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                transition: 'border-color 0.15s ease',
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
                                title={`${it.name} (${it.color})${reuseCount > 0 ? ` · worn in ${reuseCount} outfit${reuseCount === 1 ? '' : 's'}` : ''}`}
                              >
                                <ItemThumb item={it} />
                              </button>

                              {reuseCount > 1 && (
                                <span
                                  title={`Worn in ${reuseCount} outfits`}
                                  style={{
                                    position: 'absolute',
                                    bottom: 2,
                                    left: 2,
                                    padding: '0px 4px',
                                    borderRadius: 999,
                                    background: 'var(--accent-soft)',
                                    color: 'var(--accent)',
                                    fontSize: 9,
                                    fontFamily: 'var(--font-mono)',
                                    fontWeight: 700,
                                    lineHeight: '14px',
                                  }}
                                >
                                  ×{reuseCount}
                                </span>
                              )}

                              {isPinned && (
                                <span
                                  title="Pinned must-pack item"
                                  style={{
                                    position: 'absolute',
                                    top: 2,
                                    left: 2,
                                    width: 14,
                                    height: 14,
                                    borderRadius: '50%',
                                    background: 'var(--accent)',
                                    color: '#ffffff',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                >
                                  <Pin size={8} />
                                </span>
                              )}

                              <button
                                type="button"
                                aria-label={`Swap ${it.name}`}
                                data-testid={`swap-tile-${it.id}`}
                                onClick={() =>
                                  setSwappingItemId((curr) => (curr === it.id ? null : it.id))
                                }
                                title={`Swap ${it.name} for another item of the same type`}
                                style={{
                                  position: 'absolute',
                                  bottom: 2,
                                  right: 2,
                                  width: 17,
                                  height: 17,
                                  borderRadius: '50%',
                                  border:
                                    swappingItemId === it.id
                                      ? '1px solid var(--accent)'
                                      : '1px solid rgba(32,33,36,0.18)',
                                  background:
                                    swappingItemId === it.id ? 'var(--accent)' : 'rgba(255,255,255,0.94)',
                                  color: swappingItemId === it.id ? '#ffffff' : 'var(--ink)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  cursor: 'pointer',
                                  padding: 0,
                                }}
                              >
                                <ArrowLeftRight size={9} />
                              </button>

                              <button
                                type="button"
                                aria-label={`Remove ${it.name} from trip`}
                                onClick={() => toggleItemInSuitcase(it.id)}
                                style={{
                                  position: 'absolute',
                                  top: 2,
                                  right: 2,
                                  width: 16,
                                  height: 16,
                                  borderRadius: '50%',
                                  border: 'none',
                                  background: 'rgba(32,33,36,0.66)',
                                  color: '#ffffff',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  cursor: 'pointer',
                                  padding: 0,
                                }}
                              >
                                <X size={9} />
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      {/* 1-Tap Same-Type Item Swap Drawer */}
                      {swapPanelData && (
                        <div
                          data-testid="same-type-swap-drawer"
                          style={{
                            marginTop: 4,
                            padding: 12,
                            borderRadius: 14,
                            border: '1.5px solid var(--accent)',
                            background: 'var(--surface)',
                            display: 'grid',
                            gap: 10,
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
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                              <ArrowLeftRight size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>
                                Swap <strong>{swapPanelData.targetItem.name}</strong> for another{' '}
                                {swapPanelData.groupLabel} ({swapPanelData.candidates.length} available)
                              </span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              {swapPanelData.candidates.length > 0 && (
                                <button
                                  type="button"
                                  className="btn btn--sm"
                                  style={{ height: 28, fontSize: 11.5 }}
                                  onClick={() =>
                                    handleReplaceItemDirectly(
                                      swapPanelData.targetItem.id,
                                      swapPanelData.candidates[0].id,
                                    )
                                  }
                                >
                                  <RefreshCw size={11} />
                                  <span>Auto-Swap</span>
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn btn--sm"
                                style={{ height: 28, fontSize: 11.5 }}
                                onClick={() => setSwappingItemId(null)}
                              >
                                Close
                              </button>
                            </div>
                          </div>

                          {swapPanelData.candidates.length === 0 ? (
                            <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                              No other {swapPanelData.groupLabel.toLowerCase()} available outside your current suitcase.
                            </div>
                          ) : (
                            <div
                              style={{
                                display: 'grid',
                                gridTemplateColumns:
                                  'repeat(auto-fill, minmax(min(100%, 108px), 1fr))',
                                gap: 8,
                                maxHeight: 240,
                                overflowY: 'auto',
                                paddingRight: 4,
                              }}
                            >
                              {swapPanelData.candidates.slice(0, 36).map((cand) => (
                                <button
                                  key={cand.id}
                                  type="button"
                                  data-testid={`swap-candidate-${cand.id}`}
                                  onClick={() =>
                                    handleReplaceItemDirectly(swapPanelData.targetItem.id, cand.id)
                                  }
                                  style={{
                                    textAlign: 'left',
                                    padding: 6,
                                    borderRadius: 10,
                                    border: '1px solid var(--line)',
                                    background: 'var(--bg)',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 4,
                                  }}
                                >
                                  <div
                                    style={{
                                      width: '100%',
                                      aspectRatio: '1 / 1',
                                      borderRadius: 7,
                                      background: '#ffffff',
                                      padding: 3,
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                    }}
                                  >
                                    <ItemThumb item={cand} />
                                  </div>
                                  <div
                                    style={{
                                      fontSize: 10.5,
                                      fontWeight: 600,
                                      color: 'var(--ink)',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                    }}
                                    title={cand.name}
                                  >
                                    {cand.name}
                                  </div>
                                  <span style={{ fontSize: 9.5, color: 'var(--ink-2)' }}>
                                    {cand.color}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* --------------------------------------------------------
                        SUBSECTION A: DAY-BY-DAY MULTI-OUTFIT + INLINE AVATAR TRY-ON
                       -------------------------------------------------------- */}
                    <div className="trip-planner-split">
                      {/* LEFT COLUMN: DAY-BY-DAY ITINERARY */}
                      <div style={{ minWidth: 0, display: 'grid', gap: 14 }}>
                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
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
                              Day-by-Day Outfits ({filledOutfitsCount}{' '}
                              {filledOutfitsCount === 1 ? 'outfit' : 'outfits'} across {tripDays}{' '}
                              {tripDays === 1 ? 'day' : 'days'})
                            </h3>
                            <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--ink-2)' }}>
                              Add multiple outfits to any day (e.g., daytime swim + evening formal) and tap <strong>Try On</strong> to preview on your avatar right here.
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
                              <span>Remix Plan</span>
                            </button>
                          )}
                        </div>

                        {Array.from({ length: tripDays }, (_, idx) => idx + 1).map((dayNum) => {
                          const dayOutfits = outfitsByDay.get(dayNum) ?? [];
                          const dayFx = activeTrip.forecast?.[dayNum - 1];
                          const isAddingHere = addingOutfitForDay === dayNum;
                          const hi = dayFx ? convertTempForOwner(dayFx.highC, owner) : null;
                          const lo = dayFx ? convertTempForOwner(dayFx.lowC, owner) : null;

                          return (
                            <div
                              key={dayNum}
                              data-testid={`trip-day-card-${dayNum}`}
                              style={{
                                borderRadius: 18,
                                border: '1px solid var(--line)',
                                background: 'var(--bg)',
                                padding: 14,
                                display: 'grid',
                                gap: 10,
                              }}
                            >
                              {/* Day Header */}
                              <div
                                style={{
                                  display: 'flex',
                                  flexWrap: 'wrap',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: 8,
                                }}
                              >
                                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                                  <span
                                    style={{
                                      fontFamily: 'var(--font-display)',
                                      fontSize: 16,
                                      fontWeight: 600,
                                      color: 'var(--ink)',
                                    }}
                                  >
                                    Day {dayNum}
                                  </span>
                                  {dayFx && (
                                    <span
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 5,
                                        fontSize: 12,
                                        color: 'var(--ink-2)',
                                        padding: '2px 8px',
                                        borderRadius: 999,
                                        background: 'var(--surface)',
                                        border: '1px solid var(--line)',
                                      }}
                                    >
                                      {renderWeatherIcon(dayFx.condition)}
                                      <span>{formatShortForecastDay(dayFx.date)}</span>
                                      <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--ink)' }}>
                                        {hi}°/{lo}°{unit.replace('°', '')}
                                      </span>
                                    </span>
                                  )}
                                  <span
                                    style={{
                                      fontSize: 11.5,
                                      fontFamily: 'var(--font-mono)',
                                      color: 'var(--ink-2)',
                                    }}
                                  >
                                    {dayOutfits.length}{' '}
                                    {dayOutfits.length === 1 ? 'outfit' : 'outfits'}
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  className={`btn btn--sm ${isAddingHere ? 'btn--primary' : ''}`}
                                  data-testid={`add-outfit-day-${dayNum}`}
                                  onClick={() =>
                                    setAddingOutfitForDay(isAddingHere ? null : dayNum)
                                  }
                                  style={{ height: 29, padding: '0 10px', fontSize: 12 }}
                                >
                                  <Plus size={12} />
                                  <span>Add Outfit</span>
                                </button>
                              </div>

                              {/* Inline Category Picker when adding another outfit to this day */}
                              {isAddingHere && (
                                <div
                                  data-testid={`add-outfit-picker-day-${dayNum}`}
                                  style={{
                                    padding: '10px 12px',
                                    borderRadius: 12,
                                    background: 'var(--surface)',
                                    border: '1.5px solid var(--accent)',
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    alignItems: 'center',
                                    gap: 6,
                                  }}
                                >
                                  <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--ink-2)', marginRight: 4 }}>
                                    Pick outfit type for Day {dayNum}:
                                  </span>
                                  {TRIP_OUTFIT_CATEGORY_DEFS.map((cat) => (
                                    <button
                                      key={cat.id}
                                      type="button"
                                      onClick={() => handleAddOutfitToDay(dayNum, cat.id)}
                                      style={{
                                        height: 28,
                                        padding: '0 10px',
                                        borderRadius: 999,
                                        border: `1px solid ${cat.accentBorder}`,
                                        background: cat.accentBg,
                                        color: cat.accentText,
                                        fontSize: 12,
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                      }}
                                    >
                                      + {cat.label}
                                    </button>
                                  ))}
                                  <button
                                    type="button"
                                    onClick={() => handleAddOutfitToDay(dayNum)}
                                    style={{
                                      height: 28,
                                      padding: '0 10px',
                                      borderRadius: 999,
                                      border: '1px solid var(--line-strong)',
                                      background: 'var(--bg)',
                                      color: 'var(--ink-2)',
                                      fontSize: 12,
                                      fontWeight: 500,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    + Empty Slot
                                  </button>
                                </div>
                              )}

                              {/* Outfits inside Day K */}
                              {dayOutfits.length === 0 ? (
                                <button
                                  type="button"
                                  onClick={() => setAddingOutfitForDay(dayNum)}
                                  style={{
                                    padding: '14px 12px',
                                    borderRadius: 12,
                                    border: '1px dashed var(--line-strong)',
                                    background: 'var(--surface)',
                                    color: 'var(--ink-2)',
                                    fontSize: 12.5,
                                    cursor: 'pointer',
                                    textAlign: 'center',
                                  }}
                                >
                                  + Add an outfit for Day {dayNum}
                                </button>
                              ) : (
                                <div style={{ display: 'grid', gap: 10 }}>
                                  {dayOutfits.map((slot) => {
                                    const slotItems = slot.itemIds
                                      .map((id) => itemsById.get(id))
                                      .filter((x): x is ClosetItem => Boolean(x));
                                    const isPicking = editingOutfitId === slot.id;
                                    const isPreviewed = activePreviewOutfit?.id === slot.id;
                                    const catDef = slot.category
                                      ? getTripOutfitCategoryDef(slot.category)
                                      : null;

                                    return (
                                      <div
                                        key={slot.id}
                                        data-testid={`day-outfit-card-${slot.id}`}
                                        style={{
                                          borderRadius: 14,
                                          border: isPicking
                                            ? '2px solid var(--accent)'
                                            : isPreviewed
                                              ? '1.5px solid var(--accent)'
                                              : '1px solid var(--line)',
                                          background: 'var(--surface)',
                                          padding: 12,
                                          display: 'flex',
                                          flexDirection: 'column',
                                          gap: 10,
                                        }}
                                      >
                                        {/* Outfit Row Header */}
                                        <div
                                          style={{
                                            display: 'flex',
                                            flexWrap: 'wrap',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: 8,
                                          }}
                                        >
                                          <div
                                            style={{
                                              display: 'flex',
                                              alignItems: 'center',
                                              gap: 6,
                                              flex: '1 1 160px',
                                              minWidth: 0,
                                            }}
                                          >
                                            <button
                                              type="button"
                                              onClick={() => handleCycleOutfitCategory(slot.id)}
                                              title="Click to change formality/activity tag"
                                              style={{
                                                flexShrink: 0,
                                                padding: '2px 8px',
                                                borderRadius: 999,
                                                border: catDef
                                                  ? `1px solid ${catDef.accentBorder}`
                                                  : '1px solid var(--line-strong)',
                                                background: catDef
                                                  ? catDef.accentBg
                                                  : 'var(--bg)',
                                                color: catDef
                                                  ? catDef.accentText
                                                  : 'var(--ink-2)',
                                                fontSize: 11,
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                              }}
                                            >
                                              {catDef ? catDef.shortLabel : 'Tag'}
                                            </button>

                                            <input
                                              type="text"
                                              value={slot.label}
                                              aria-label={`Outfit ${slot.label} name`}
                                              onChange={(e) =>
                                                handleRenameOutfitSlot(slot.id, e.target.value)
                                              }
                                              style={{
                                                fontFamily: 'var(--font-display)',
                                                fontSize: 14,
                                                fontWeight: 600,
                                                color: 'var(--ink)',
                                                background: 'transparent',
                                                border: 'none',
                                                padding: '2px 4px',
                                                borderRadius: 6,
                                                width: '100%',
                                                minWidth: 0,
                                              }}
                                            />
                                          </div>

                                          <div
                                            style={{
                                              display: 'flex',
                                              alignItems: 'center',
                                              gap: 5,
                                              flexShrink: 0,
                                            }}
                                          >
                                            {slotItems.length > 0 && (
                                              <button
                                                type="button"
                                                className={`btn btn--sm ${isPreviewed ? 'btn--primary' : ''}`}
                                                onClick={() =>
                                                  handlePreviewOutfitInline(slot.id, true)
                                                }
                                                title="Try this outfit on your avatar right here"
                                                style={{ padding: '0 9px', height: 28, fontSize: 12 }}
                                              >
                                                <User size={12} />
                                                <span>{isPreviewed ? 'Trying On' : 'Try On'}</span>
                                              </button>
                                            )}
                                            {(permutations.length > 1 || slot.category === 'swim') && (
                                              <button
                                                type="button"
                                                className="btn btn--sm"
                                                onClick={() => handleCycleSingleOutfit(slot.id)}
                                                title="Swap to another combination"
                                                style={{ padding: '0 8px', height: 28, fontSize: 12 }}
                                              >
                                                <RefreshCw size={11} />
                                                <span>Swap</span>
                                              </button>
                                            )}
                                            <button
                                              type="button"
                                              className={`btn btn--sm ${isPicking ? 'btn--primary' : ''}`}
                                              onClick={() =>
                                                setEditingOutfitId(isPicking ? null : slot.id)
                                              }
                                              style={{ padding: '0 8px', height: 28, fontSize: 12 }}
                                            >
                                              {isPicking ? <Check size={11} /> : <Plus size={11} />}
                                              <span>{isPicking ? 'Done' : 'Edit'}</span>
                                            </button>
                                            {outfitSlots.length > 1 && (
                                              <button
                                                type="button"
                                                aria-label={`Remove ${slot.label}`}
                                                onClick={() => handleRemoveOutfitById(slot.id)}
                                                title="Remove this outfit from day"
                                                style={{
                                                  width: 26,
                                                  height: 28,
                                                  borderRadius: 8,
                                                  border: '1px solid var(--line)',
                                                  background: 'transparent',
                                                  color: 'var(--ink-2)',
                                                  display: 'inline-flex',
                                                  alignItems: 'center',
                                                  justifyContent: 'center',
                                                  cursor: 'pointer',
                                                  padding: 0,
                                                }}
                                              >
                                                <X size={12} />
                                              </button>
                                            )}
                                          </div>
                                        </div>

                                        {/* Outfit Piece Tiles */}
                                        {slotItems.length === 0 ? (
                                          <button
                                            type="button"
                                            onClick={() => setEditingOutfitId(slot.id)}
                                            style={{
                                              padding: '12px 10px',
                                              borderRadius: 10,
                                              border: '1px dashed var(--line-strong)',
                                              background: 'var(--bg)',
                                              color: 'var(--ink-2)',
                                              fontSize: 12,
                                              cursor: 'pointer',
                                              textAlign: 'center',
                                            }}
                                          >
                                            + Click Edit to pick pieces for this outfit
                                          </button>
                                        ) : (
                                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                                            {slotItems.map((it) => {
                                              const reuseCount = itemOutfitUseCount.get(it.id) ?? 1;
                                              return (
                                                <div
                                                  key={it.id}
                                                  style={{
                                                    position: 'relative',
                                                    width: 58,
                                                    height: 58,
                                                    borderRadius: 11,
                                                    background: '#ffffff',
                                                    border: '1px solid var(--line)',
                                                    padding: 4,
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
                                                      title={`Reused in ${reuseCount} outfits`}
                                                      style={{
                                                        position: 'absolute',
                                                        top: 3,
                                                        left: 3,
                                                        padding: '0px 4px',
                                                        borderRadius: 999,
                                                        background: 'var(--accent-soft)',
                                                        color: 'var(--accent)',
                                                        fontSize: 9,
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
                                                    onClick={() =>
                                                      toggleItemInOutfitSlot(slot.id, it.id)
                                                    }
                                                    style={{
                                                      position: 'absolute',
                                                      top: 2,
                                                      right: 2,
                                                      width: 16,
                                                      height: 16,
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
                                                    <X size={9} />
                                                  </button>
                                                </div>
                                              );
                                            })}
                                          </div>
                                        )}

                                        {/* Inline Piece Picker Drawer right inside this outfit when editing */}
                                        {isPicking && editingOutfit && (
                                          <div
                                            style={{
                                              marginTop: 4,
                                              padding: 12,
                                              borderRadius: 14,
                                              border: '1px solid var(--accent)',
                                              background: 'var(--bg)',
                                            }}
                                          >
                                            <div
                                              style={{
                                                display: 'flex',
                                                flexWrap: 'wrap',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                gap: 8,
                                                marginBottom: 10,
                                              }}
                                            >
                                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                                <Layers size={14} style={{ color: 'var(--accent)' }} />
                                                <strong style={{ fontSize: 13 }}>
                                                  Edit Pieces · {editingOutfit.label}
                                                </strong>
                                              </div>
                                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                                                <button
                                                  type="button"
                                                  className={`btn btn--sm ${outfitPickerSource === 'suitcase' ? 'btn--primary' : ''}`}
                                                  onClick={() => setOutfitPickerSource('suitcase')}
                                                  style={{ height: 28, fontSize: 11.5 }}
                                                >
                                                  Trip ({suitcaseItems.length})
                                                </button>
                                                <button
                                                  type="button"
                                                  className={`btn btn--sm ${outfitPickerSource === 'closet' ? 'btn--primary' : ''}`}
                                                  onClick={() => setOutfitPickerSource('closet')}
                                                  style={{ height: 28, fontSize: 11.5 }}
                                                >
                                                  Closet ({activeItems.length})
                                                </button>
                                                <button
                                                  type="button"
                                                  className="btn btn--sm"
                                                  onClick={() => setEditingOutfitId(null)}
                                                  style={{ height: 28, fontSize: 11.5 }}
                                                >
                                                  Done
                                                </button>
                                              </div>
                                            </div>

                                            <div style={{ display: 'grid', gap: 8, marginBottom: 10 }}>
                                              <input
                                                type="search"
                                                value={outfitPickerQuery}
                                                onChange={(e) => setOutfitPickerQuery(e.target.value)}
                                                placeholder="Search piece to add or remove…"
                                                style={{
                                                  width: '100%',
                                                  maxWidth: 320,
                                                  height: 32,
                                                  padding: '0 12px',
                                                  borderRadius: 999,
                                                  border: '1px solid var(--line-strong)',
                                                  background: 'var(--surface)',
                                                  color: 'var(--ink)',
                                                  fontSize: 12,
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
                                                  'repeat(auto-fill, minmax(min(100%, 104px), 1fr))',
                                                gap: 7,
                                                maxHeight: 260,
                                                overflowY: 'auto',
                                                paddingRight: 4,
                                              }}
                                            >
                                              {outfitPickerPool.slice(0, 60).map((cand) => {
                                                const inThisOutfit = editingOutfit.itemIds.includes(
                                                  cand.id,
                                                );
                                                const totalUses =
                                                  itemOutfitUseCount.get(cand.id) ?? 0;
                                                return (
                                                  <button
                                                    key={cand.id}
                                                    type="button"
                                                    onClick={() =>
                                                      toggleItemInOutfitSlot(slot.id, cand.id)
                                                    }
                                                    style={{
                                                      textAlign: 'left',
                                                      padding: 6,
                                                      borderRadius: 10,
                                                      border: inThisOutfit
                                                        ? '2px solid var(--accent)'
                                                        : '1px solid var(--line)',
                                                      background: inThisOutfit
                                                        ? 'var(--accent-soft)'
                                                        : 'var(--surface)',
                                                      cursor: 'pointer',
                                                      display: 'flex',
                                                      flexDirection: 'column',
                                                      gap: 4,
                                                    }}
                                                  >
                                                    <div
                                                      style={{
                                                        width: '100%',
                                                        aspectRatio: '1 / 1',
                                                        borderRadius: 7,
                                                        background: '#ffffff',
                                                        padding: 3,
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                      }}
                                                    >
                                                      <ItemThumb item={cand} />
                                                    </div>
                                                    <div
                                                      style={{
                                                        fontSize: 10.5,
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
                                                      <span
                                                        style={{
                                                          fontSize: 9.5,
                                                          color: 'var(--accent)',
                                                        }}
                                                      >
                                                        In {totalUses}{' '}
                                                        {totalUses === 1 ? 'outfit' : 'outfits'}
                                                      </span>
                                                    )}
                                                  </button>
                                                );
                                              })}
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* RIGHT COLUMN: STICKY INLINE AVATAR TRY-ON STUDIO */}
                      <div className="trip-tryon-sticky">
                        <TripInlineTryOnCard
                          owner={owner}
                          itemsById={itemsById}
                          outfits={tryOnCandidateOutfits}
                          selectedOutfitId={activePreviewOutfit?.id ?? null}
                          onSelectOutfitId={(oid) => {
                            setPreviewOutfitId(oid);
                          }}
                          renderTriggerToken={renderTriggerToken}
                          glassesOn={glassesOn}
                          ponytailOn={ponytailOn}
                          onToggleGlasses={onToggleGlasses}
                          onTogglePonytail={onTogglePonytail}
                          onOpenItem={onOpenItem}
                          onZoomImage={onZoomImage}
                          onOpenInOutfitBuilder={onTryOnOutfit}
                          cardRef={tryOnCardRef}
                        />
                      </div>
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
                                          handleAssignPermutationToOutfit(perm, val);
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
                                      <optgroup label="Replace existing outfit">
                                        {outfitSlots.map((sl) => (
                                          <option key={sl.id} value={sl.id}>
                                            {sl.label}
                                          </option>
                                        ))}
                                      </optgroup>
                                      <optgroup label="Add as extra outfit on day">
                                        {Array.from({ length: tripDays }, (_, idx) => idx + 1).map(
                                          (dNum) => (
                                            <option key={`add-day-${dNum}`} value={`add-day-${dNum}`}>
                                              + Add to Day {dNum}
                                            </option>
                                          ),
                                        )}
                                      </optgroup>
                                    </select>

                                    <button
                                      type="button"
                                      className="btn btn--sm"
                                      onClick={() => handlePreviewComboInline(perm)}
                                      title="Try this combination on your avatar right in this tab"
                                      style={{ height: 30, padding: '0 10px', flexShrink: 0 }}
                                    >
                                      <User size={12} />
                                      <span>Try On</span>
                                    </button>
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
