import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  CloudSun,
  Eye,
  Flag,
  Layers,
  MapPin,
  Maximize2,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  ThumbsDown,
  Trash2,
  X,
} from 'lucide-react';
import type { ClosetItem, OwnerId } from '../types';
import {
  classifyTryOnSlot,
  isDressOrOnePiece,
  type OwnerColorPalette,
  type TryOnSlotKey,
} from '../lib/best-colors';
import {
  generateBuilderSuggestions,
  type BuilderFormalityChoice,
  type BuilderGarmentCue,
  type BuilderWarmthChoice,
} from '../lib/builder-ai';
import { loadDeviceGeminiKey } from '../lib/cloud-sync';
import { scoreItemCompatibility } from '../lib/compatibility';
import {
  computeAiTryOnCacheKey,
  GeminiQuotaOrKeyError,
  generateAiVirtualTryOn,
  getItemWearPresets,
  getMasterAvatarUrl,
  loadCachedAiTryOn,
  lookupStarterTryOnUrl,
} from '../lib/live-gemini';
import type { OutfitOccasion, SavedOutfit } from '../lib/persistence';
import { detectGarmentColorBucket } from '../lib/style-taxonomy';
import {
  classifyItemFamilyAndSub,
  computeOutfitSignature,
  EMPTY_UNIFIED_FILTERS,
  groupItemsByCategorySubcategoryColor,
  isUnifiedFilterEmpty,
  ITEM_FAMILY_DEFS,
  itemMatchesUnifiedFilters,
  outfitMatchesUnifiedFilters,
  type UnifiedFilterState,
} from '../lib/unified-filters';
import { GarmentCard } from './GarmentCard';
import { GarmentFlatLaySvg } from './GarmentFlatLaySvg';
import type { LightboxImageTarget } from './ImageLightboxModal';
import { InlineZoomStage } from './InlineZoomStage';
import { UnifiedFilterBar } from './UnifiedFilterBar';

interface TryOn3DViewProps {
  owner: OwnerId;
  items: ClosetItem[];
  palette: OwnerColorPalette;
  selectedSlots: Record<string, string | null>;
  slotStyling?: Record<string, string>;
  glassesOn?: boolean;
  ponytailOn?: boolean;
  fit: 'slim' | 'tailored' | 'relaxed';
  savedOutfits: SavedOutfit[];
  rejectedSignatures: string[];
  onChangeSlots: (next: Record<string, string | null>) => void;
  onChangeSlotStyling?: (next: Record<string, string>) => void;
  onToggleGlasses?: (next: boolean) => void;
  onTogglePonytail?: (next: boolean) => void;
  onChangeFit: (next: 'slim' | 'tailored' | 'relaxed') => void;
  onSaveOutfit: (
    name: string,
    occasion: OutfitOccasion,
    slotsOverride?: Record<string, string | null>,
    stylingOverride?: Record<string, string>,
  ) => void;
  onRejectOutfitSignature: (signature: string) => void;
  onDeleteOutfit: (id: string) => void;
  onOpenItem: (item: ClosetItem) => void;
  onFlagItem?: (item: ClosetItem) => void;
  onZoomImage: (target: LightboxImageTarget) => void;
  onAddClothing?: () => void;
}

type TryOnMode = 'mixer' | 'outfits';
type BuilderStep = 'input' | 'suggestions';

const OCCASIONS: OutfitOccasion[] = ['Work', 'Weekend', 'Golf', 'Date Night', 'Bellport'];

const ORDERED_SLOTS: TryOnSlotKey[] = [
  'top',
  'outer',
  'bottom',
  'shoes',
  'eyewear',
  'belt',
  'watch',
  'neckwear',
  'hat',
  'gloves',
];

const FORMALITY_OPTIONS: BuilderFormalityChoice[] = [
  'Any',
  'Casual',
  'Smart Casual',
  'Business / Formal',
  'Active / Golf',
];

const WARMTH_OPTIONS: BuilderWarmthChoice[] = ['Any', 'Warm', 'Mild', 'Cold'];

const GARMENT_CUE_OPTIONS: Array<{ id: BuilderGarmentCue; label: string }> = [
  { id: 'short-sleeve', label: 'Short-Sleeve Shirt' },
  { id: 'long-sleeve', label: 'Long-Sleeve Shirt' },
  { id: 'sweater', label: 'Sweater / Knit' },
  { id: 'jacket', label: 'Jacket / Blazer' },
  { id: 'long-pants', label: 'Long Pants' },
  { id: 'shorts', label: 'Shorts' },
];

export const TryOn3DView: React.FC<TryOn3DViewProps> = ({
  owner,
  items,
  palette,
  selectedSlots,
  slotStyling = {},
  glassesOn = false,
  ponytailOn = false,
  savedOutfits,
  rejectedSignatures,
  onChangeSlots,
  onChangeSlotStyling,
  onToggleGlasses,
  onTogglePonytail,
  onChangeFit,
  onSaveOutfit,
  onRejectOutfitSignature,
  onDeleteOutfit,
  onOpenItem,
  onFlagItem,
  onZoomImage,
  onAddClothing,
}) => {
  const [mode, setMode] = useState<TryOnMode>('mixer');
  const [builderStep, setBuilderStep] = useState<BuilderStep>('input');
  const [stageZoom, setStageZoom] = useState<number>(1);

  // Step A: Your Input (Outfit Goal + Wardrobe Browser)
  const [goalFormality, setGoalFormality] = useState<BuilderFormalityChoice>('Any');
  const [goalWarmth, setGoalWarmth] = useState<BuilderWarmthChoice>('Any');
  const [goalCues, setGoalCues] = useState<BuilderGarmentCue[]>([]);
  const [goalDescription, setGoalDescription] = useState<string>('');

  const [activeCategoryFamily, setActiveCategoryFamily] = useState<string>('all');
  const [activeSubcategory, setActiveSubcategory] = useState<string>('All');
  const [slotSearch, setSlotSearch] = useState<string>('');
  const [mixerFilters, setMixerFilters] = useState<UnifiedFilterState>(EMPTY_UNIFIED_FILTERS);
  const [compatibleOnly, setCompatibleOnly] = useState<boolean>(false);
  const [flaggedOnly, setFlaggedOnly] = useState<boolean>(false);

  // Step B: AI Suggestions
  const [suggestionSeed, setSuggestionSeed] = useState<number>(0);
  const [previewSuggestionSig, setPreviewSuggestionSig] = useState<string | null>(null);

  const [saveComposerOpen, setSaveComposerOpen] = useState<boolean>(false);
  const [newOutfitName, setNewOutfitName] = useState<string>('');
  const [newOutfitOccasion, setNewOutfitOccasion] = useState<OutfitOccasion>('Weekend');
  const [savedFilters, setSavedFilters] = useState<UnifiedFilterState>(EMPTY_UNIFIED_FILTERS);

  // AI Virtual Try-On state
  const [renderedTryOnUrl, setRenderedTryOnUrl] = useState<string | null>(null);
  const [renderedForKey, setRenderedForKey] = useState<string>('');
  const [renderingAi, setRenderingAi] = useState<boolean>(false);
  const [renderNotice, setRenderNotice] = useState<{
    text: string;
    needsKey?: boolean;
  } | null>(null);

  const [avatarOutOfView, setAvatarOutOfView] = useState<boolean>(false);
  const [topbarBottom, setTopbarBottom] = useState<number>(96);
  const [morningWeather, setMorningWeather] = useState<{
    tempC: number;
    label: string;
    city: string;
  }>({ tempC: 12, label: 'Crisp & Clear', city: 'Local' });

  const avatarStageCardRef = useRef<HTMLDivElement | null>(null);
  const rightPanelRef = useRef<HTMLDivElement | null>(null);
  const autoRenderTimerRef = useRef<number | null>(null);

  const loadMorningWeather = useCallback(
    async (
      lat: number,
      lon: number,
      city: string,
    ): Promise<{ tempC: number; label: string; city: string } | null> => {
      try {
        const resp = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&temperature_unit=celsius&timezone=auto`,
        );
        if (!resp.ok) return null;
        const data = (await resp.json()) as {
          current?: { temperature_2m?: number; weather_code?: number };
        };
        const tC = data.current?.temperature_2m;
        const code = data.current?.weather_code ?? 0;
        if (typeof tC !== 'number') return null;
        const cond =
          code >= 71
            ? 'Snowy'
            : code >= 51
              ? 'Rainy'
              : code >= 3
                ? 'Partly Cloudy'
                : 'Clear';
        return { tempC: tC, label: cond, city };
      } catch {
        return null;
      }
    },
    [],
  );

  useEffect(() => {
    let active = true;
    let lat = 40.7128;
    let lon = -74.006;
    let city = 'NYC';
    try {
      const saved = localStorage.getItem('vc_weather_coords_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as { lat: number; lon: number; city?: string };
        if (typeof parsed.lat === 'number' && typeof parsed.lon === 'number') {
          lat = parsed.lat;
          lon = parsed.lon;
          city = parsed.city || 'My Area';
        }
      }
    } catch {
      // ignore
    }
    void loadMorningWeather(lat, lon, city).then((res) => {
      if (active && res) setMorningWeather(res);
    });
    return () => {
      active = false;
    };
  }, [loadMorningWeather]);

  const handleLocateWeather = useCallback(() => {
    if (!('geolocation' in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          localStorage.setItem(
            'vc_weather_coords_v1',
            JSON.stringify({ lat: latitude, lon: longitude, city: 'My Area' }),
          );
        } catch {
          // ignore
        }
        void loadMorningWeather(latitude, longitude, 'My Area').then((res) => {
          if (res) setMorningWeather(res);
        });
      },
      () => undefined,
      { timeout: 6000 },
    );
  }, [loadMorningWeather]);

  useEffect(() => {
    const el = avatarStageCardRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const updateTopbar = () => {
      const tb = document.querySelector('.topbar');
      if (tb) setTopbarBottom(Math.round(tb.getBoundingClientRect().bottom));
    };
    updateTopbar();
    const obs = new IntersectionObserver(
      ([entry]) => {
        updateTopbar();
        // On desktop (>880px), the left avatar column is CSS sticky; on mobile (<=880px), show compact sticky bar!
        setAvatarOutOfView(!entry.isIntersecting && window.innerWidth <= 880);
      },
      { threshold: 0.08 },
    );
    obs.observe(el);
    window.addEventListener('resize', updateTopbar, { passive: true });
    return () => {
      obs.disconnect();
      window.removeEventListener('resize', updateTopbar);
    };
  }, [mode]);

  const itemsById = useMemo(() => {
    const m = new Map<string, ClosetItem>();
    for (const it of items) m.set(it.id, it);
    return m;
  }, [items]);

  const activeNonArchivedItems = useMemo(
    () => items.filter((it) => !it.archived),
    [items],
  );

  const rejectedSet = useMemo(() => new Set(rejectedSignatures), [rejectedSignatures]);

  const aiSuggestions = useMemo(
    () =>
      generateBuilderSuggestions({
        goal: {
          lockedSlots: selectedSlots,
          formality: goalFormality,
          warmth: goalWarmth,
          cues: goalCues,
          description: goalDescription,
        },
        items: activeNonArchivedItems,
        palette,
        rejectedSignatures: rejectedSet,
        desiredCount: 4,
        seed: suggestionSeed,
      }),
    [
      selectedSlots,
      goalFormality,
      goalWarmth,
      goalCues,
      goalDescription,
      activeNonArchivedItems,
      palette,
      rejectedSet,
      suggestionSeed,
    ],
  );

  const activePreviewSuggestion = useMemo(() => {
    if (aiSuggestions.length === 0) return null;
    if (previewSuggestionSig) {
      const match = aiSuggestions.find((s) => s.signature === previewSuggestionSig);
      if (match) return match;
    }
    return aiSuggestions[0];
  }, [aiSuggestions, previewSuggestionSig]);

  const effectiveAvatarSlots: Record<string, string | null> = useMemo(() => {
    if (mode === 'mixer' && builderStep === 'suggestions' && activePreviewSuggestion) {
      return activePreviewSuggestion.slots;
    }
    return selectedSlots;
  }, [mode, builderStep, activePreviewSuggestion, selectedSlots]);

  const effectiveSlotStyling: Record<string, string> = useMemo(() => {
    if (mode === 'mixer' && builderStep === 'suggestions') {
      return {};
    }
    return slotStyling;
  }, [mode, builderStep, slotStyling]);

  const activeSelectedEntries = useMemo(() => {
    const list: Array<{ slot: TryOnSlotKey; item: ClosetItem }> = [];
    for (const s of ORDERED_SLOTS) {
      const id = selectedSlots[s];
      const it = id ? itemsById.get(id) : undefined;
      if (it) list.push({ slot: s, item: it });
    }
    return list;
  }, [selectedSlots, itemsById]);

  const avatarDisplayedEntries = useMemo(() => {
    const list: Array<{ slot: TryOnSlotKey; item: ClosetItem }> = [];
    for (const s of ORDERED_SLOTS) {
      const id = effectiveAvatarSlots[s];
      const it = id ? itemsById.get(id) : undefined;
      if (it) list.push({ slot: s, item: it });
    }
    return list;
  }, [effectiveAvatarSlots, itemsById]);

  const avatarDisplayedCount = avatarDisplayedEntries.length;

  const currentCacheKey = useMemo(
    () => computeAiTryOnCacheKey(owner, effectiveAvatarSlots, effectiveSlotStyling),
    [owner, effectiveAvatarSlots, effectiveSlotStyling],
  );

  const fullVariantTag = `${owner === 'robbie' && glassesOn ? 'g1' : 'g0'}|${owner === 'briar' && ponytailOn ? 'p1' : 'p0'}`;

  const triggerLiveTryOnRender = useCallback(
    async (forceRegenerate = false) => {
      if (avatarDisplayedCount === 0) return;
      setRenderingAi(true);
      setRenderNotice(null);
      try {
        const res = await generateAiVirtualTryOn({
          owner,
          itemsById,
          slots: effectiveAvatarSlots,
          slotStyling: effectiveSlotStyling,
          glassesOn,
          ponytailOn,
          forceRegenerate,
        });
        setRenderedTryOnUrl(res.imageUrl);
        setRenderedForKey(`${currentCacheKey}|${fullVariantTag}`);
      } catch (err) {
        if (err instanceof GeminiQuotaOrKeyError) {
          setRenderNotice({
            text: err.message,
            needsKey: false,
          });
        } else {
          setRenderNotice({
            text: err instanceof Error ? err.message : 'Could not render try-on right now.',
          });
        }
      } finally {
        setRenderingAi(false);
      }
    },
    [
      avatarDisplayedCount,
      owner,
      itemsById,
      effectiveAvatarSlots,
      effectiveSlotStyling,
      glassesOn,
      ponytailOn,
      currentCacheKey,
      fullVariantTag,
    ],
  );

  // Instant lookup from Starter Manifest & IndexedDB Cache + Debounced Auto-Render when AI key is ready!
  useEffect(() => {
    let cancelled = false;
    if (autoRenderTimerRef.current) {
      window.clearTimeout(autoRenderTimerRef.current);
      autoRenderTimerRef.current = null;
    }

    if (avatarDisplayedCount === 0) {
      setRenderedTryOnUrl(null);
      setRenderedForKey('');
      setRenderNotice(null);
      setRenderingAi(false);
      return;
    }

    const fullViewKey = `${currentCacheKey}|${fullVariantTag}`;

    void (async () => {
      const starter = await lookupStarterTryOnUrl(
        owner,
        effectiveAvatarSlots,
        effectiveSlotStyling,
        glassesOn,
        ponytailOn,
      );
      if (cancelled) return;
      if (starter) {
        setRenderedTryOnUrl(starter);
        setRenderedForKey(fullViewKey);
        setRenderNotice(null);
        setRenderingAi(false);
        return;
      }

      const cached = await loadCachedAiTryOn(currentCacheKey, owner, glassesOn, ponytailOn);
      if (cancelled) return;
      if (cached) {
        setRenderedTryOnUrl(cached);
        setRenderedForKey(fullViewKey);
        setRenderNotice(null);
        setRenderingAi(false);
        return;
      }

      // Not cached yet — clear stale outfit image and auto-trigger live Gemini render if device key exists!
      setRenderedTryOnUrl(null);
      setRenderedForKey('');
      if (loadDeviceGeminiKey()) {
        autoRenderTimerRef.current = window.setTimeout(() => {
          if (!cancelled) {
            void triggerLiveTryOnRender(false);
          }
        }, 850);
      }
    })();

    return () => {
      cancelled = true;
      if (autoRenderTimerRef.current) {
        window.clearTimeout(autoRenderTimerRef.current);
      }
    };
  }, [
    avatarDisplayedCount,
    currentCacheKey,
    fullVariantTag,
    owner,
    glassesOn,
    ponytailOn,
    effectiveAvatarSlots,
    effectiveSlotStyling,
    triggerLiveTryOnRender,
  ]);

  const masterAvatarUrl = useMemo(
    () => getMasterAvatarUrl(owner, glassesOn, ponytailOn),
    [owner, glassesOn, ponytailOn],
  );
  const fullViewKeyNow = `${currentCacheKey}|${fullVariantTag}`;
  const isShowingRenderedOutfit =
    avatarDisplayedCount > 0 && Boolean(renderedTryOnUrl) && renderedForKey === fullViewKeyNow;
  const activeStageImgUrl = isShowingRenderedOutfit && renderedTryOnUrl ? renderedTryOnUrl : masterAvatarUrl;

  const handleZoomCurrentTryOn = useCallback(() => {
    setStageZoom((prev) => (prev < 1.9 ? 2.3 : prev < 3.1 ? 3.3 : 1));
  }, []);

  // Equipped items that offer optional "How to Wear" customization pills
  const customizableEquippedItems = useMemo(() => {
    if (mode === 'mixer' && builderStep === 'suggestions') return [];
    return activeSelectedEntries
      .map(({ slot, item }) => {
        const presets = getItemWearPresets(item, owner);
        return presets.length > 1 ? { slot, item, presets } : null;
      })
      .filter(
        (
          x,
        ): x is {
          slot: TryOnSlotKey;
          item: ClosetItem;
          presets: ReturnType<typeof getItemWearPresets>;
        } => x !== null,
      );
  }, [mode, builderStep, activeSelectedEntries, owner]);

  const wornAnchorBuckets = useMemo(
    () =>
      Array.from(
        new Set(activeSelectedEntries.map(({ item }) => detectGarmentColorBucket(item))),
      ),
    [activeSelectedEntries],
  );

  const baseFilteredPool = useMemo(() => {
    const q = slotSearch.trim().toLowerCase();
    return activeNonArchivedItems.filter((it) => {
      if (!itemMatchesUnifiedFilters(it, mixerFilters, palette, wornAnchorBuckets)) {
        return false;
      }
      if (compatibleOnly && activeSelectedEntries.length > 0) {
        const sl = classifyTryOnSlot(it);
        if (!sl) return false;
        const anchors = activeSelectedEntries.filter((e) => e.slot !== sl);
        if (anchors.length > 0 && !scoreItemCompatibility(it, sl, anchors, palette)) {
          return false;
        }
      }
      if (!q) return true;
      return `${it.name} ${it.designer} ${it.color} ${it.subcategory} ${it.category} ${it.material} ${it.pattern} ${it.fitNote ?? ''} ${it.weightNote ?? ''} ${it.notes ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [
    activeNonArchivedItems,
    mixerFilters,
    palette,
    wornAnchorBuckets,
    compatibleOnly,
    activeSelectedEntries,
    slotSearch,
  ]);

  const categoryFamilyCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const it of baseFilteredPool) {
      const { familyId } = classifyItemFamilyAndSub(it);
      counts.set(familyId, (counts.get(familyId) ?? 0) + 1);
    }
    return counts;
  }, [baseFilteredPool]);

  const activeFamilyDef = useMemo(
    () =>
      activeCategoryFamily === 'all'
        ? null
        : (ITEM_FAMILY_DEFS.find((f) => f.id === activeCategoryFamily) ?? null),
    [activeCategoryFamily],
  );

  const subcategoryPillsForFamily = useMemo(() => {
    if (!activeFamilyDef) return [];
    const counts = new Map<string, number>();
    for (const it of baseFilteredPool) {
      const { familyId, subcategoryLabel } = classifyItemFamilyAndSub(it);
      if (familyId === activeFamilyDef.id) {
        counts.set(subcategoryLabel, (counts.get(subcategoryLabel) ?? 0) + 1);
      }
    }
    const ordered = Array.from(counts.keys()).sort((a, b) => {
      const ia = activeFamilyDef.subcategories.indexOf(a);
      const ib = activeFamilyDef.subcategories.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
    return ordered.map((label) => ({ label, count: counts.get(label) ?? 0 }));
  }, [activeFamilyDef, baseFilteredPool]);

  const flaggedPoolCount = useMemo(
    () => activeNonArchivedItems.filter((it) => Boolean(it.flagged)).length,
    [activeNonArchivedItems],
  );

  const displayedStepAItems = useMemo(() => {
    return baseFilteredPool.filter((it) => {
      if (flaggedOnly && !it.flagged) return false;
      if (activeCategoryFamily === 'all') return true;
      const { familyId, subcategoryLabel } = classifyItemFamilyAndSub(it);
      if (familyId !== activeCategoryFamily) return false;
      if (activeSubcategory !== 'All' && subcategoryLabel !== activeSubcategory) return false;
      return true;
    });
  }, [baseFilteredPool, flaggedOnly, activeCategoryFamily, activeSubcategory]);

  const groupedStepAHierarchy = useMemo(
    () => groupItemsByCategorySubcategoryColor(displayedStepAItems),
    [displayedStepAItems],
  );

  const savedOutfitSignatures = useMemo(
    () => new Set(savedOutfits.map((o) => computeOutfitSignature(o.slots))),
    [savedOutfits],
  );
  const savedOutfitNames = useMemo(
    () => new Set(savedOutfits.map((o) => o.name.trim().toLowerCase())),
    [savedOutfits],
  );

  const savedItemsPool = useMemo(() => {
    const seen = new Set<string>();
    const list: ClosetItem[] = [];
    for (const so of savedOutfits) {
      for (const id of Object.values(so.slots)) {
        if (!id || seen.has(id)) continue;
        const it = itemsById.get(id);
        if (it) {
          seen.add(id);
          list.push(it);
        }
      }
    }
    return list.length > 0 ? list : activeNonArchivedItems;
  }, [savedOutfits, itemsById, activeNonArchivedItems]);

  const filteredSavedOutfits = useMemo(
    () =>
      savedOutfits.filter((o) => {
        const pieceList = Object.values(o.slots)
          .filter((id): id is string => Boolean(id))
          .map((id) => itemsById.get(id))
          .filter((it): it is ClosetItem => Boolean(it));
        return outfitMatchesUnifiedFilters(pieceList, savedFilters, palette, {
          occasion: o.occasion ?? 'Weekend',
        });
      }),
    [savedOutfits, savedFilters, palette, itemsById],
  );

  const handleToggleItemSelection = (it: ClosetItem) => {
    const slot = classifyTryOnSlot(it);
    if (!slot) return;
    const nextVal = selectedSlots[slot] === it.id ? null : it.id;
    const nextSlots: Record<string, string | null> = {
      ...selectedSlots,
      [slot]: nextVal,
    };
    if (nextVal) {
      if (slot === 'top' && isDressOrOnePiece(it)) {
        nextSlots.bottom = null;
      } else if (slot === 'bottom' && selectedSlots.top) {
        const curTop = itemsById.get(selectedSlots.top);
        if (isDressOrOnePiece(curTop)) {
          nextSlots.top = null;
        }
      }
    }
    onChangeSlots(nextSlots);
    // Reset custom slot styling for cleared/replaced slot unless item has defaultWearVariantId
    if (onChangeSlotStyling) {
      const nextSt = { ...slotStyling };
      if (nextVal && it.defaultWearVariantId) {
        nextSt[slot] = it.defaultWearVariantId;
      } else {
        delete nextSt[slot];
      }
      onChangeSlotStyling(nextSt);
    }
  };

  const handleClearAllSelected = () => {
    setCompatibleOnly(false);
    onChangeSlots({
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
    });
    onChangeSlotStyling?.({});
  };

  const handleCommitSaveOutfit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newOutfitName.trim();
    if (!trimmed) return;
    onSaveOutfit(trimmed, newOutfitOccasion, effectiveAvatarSlots, effectiveSlotStyling);
    setNewOutfitName('');
    setSaveComposerOpen(false);
    setMode('outfits');
  };

  const chipToggleStyle = (active: boolean): React.CSSProperties => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    height: 30,
    padding: '0 11px',
    borderRadius: 999,
    fontSize: 12,
    fontWeight: active ? 600 : 500,
    border: active ? '1px solid var(--accent)' : '1px solid var(--line)',
    background: active ? 'var(--accent-soft)' : 'var(--surface)',
    color: active ? 'var(--accent)' : 'var(--ink)',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    flexShrink: 0,
  });

  const stepGoalSummaryParts = useMemo(() => {
    const parts: string[] = [];
    if (activeSelectedEntries.length > 0) {
      parts.push(
        `${activeSelectedEntries.length} ${activeSelectedEntries.length === 1 ? 'piece' : 'pieces'} picked`,
      );
    }
    if (goalFormality !== 'Any') parts.push(goalFormality);
    if (goalWarmth !== 'Any') parts.push(`${goalWarmth} weather`);
    for (const c of goalCues) {
      const def = GARMENT_CUE_OPTIONS.find((o) => o.id === c);
      if (def) parts.push(def.label);
    }
    if (goalDescription.trim()) parts.push(`“${goalDescription.trim()}”`);
    return parts;
  }, [activeSelectedEntries.length, goalFormality, goalWarmth, goalCues, goalDescription]);

  const formattedTemp =
    owner === 'briar'
      ? `${Math.round(morningWeather.tempC)}°C`
      : `${Math.round((morningWeather.tempC * 9) / 5 + 32)}°F`;
  const weatherWarmth: BuilderWarmthChoice =
    morningWeather.tempC <= 10 ? 'Cold' : morningWeather.tempC >= 22.5 ? 'Warm' : 'Mild';

  const handleQuickWeatherPick = (formality: BuilderFormalityChoice) => {
    setMode('mixer');
    setGoalWarmth(weatherWarmth);
    setGoalFormality(formality);
    setBuilderStep('suggestions');
    setPreviewSuggestionSig(null);
    setSuggestionSeed((s) => s + 1);
    setTimeout(() => {
      rightPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  return (
    <section aria-label="Outfit Builder" style={{ paddingBottom: 48, minWidth: 0 }}>
      {/* Sticky Mini-Avatar Strip While Scrolling on Mobile (<= 880px) */}
      {avatarOutOfView && (
        <div
          role="region"
          aria-label="Live outfit preview bar"
          style={{
            position: 'fixed',
            top: topbarBottom + 6,
            left: 12,
            right: 12,
            zIndex: 31,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            padding: '6px 10px 6px 8px',
            borderRadius: 999,
            background: 'rgba(255, 255, 255, 0.96)',
            backdropFilter: 'blur(10px)',
            border: '1px solid var(--line-strong)',
            boxShadow: 'var(--shadow-2)',
          }}
        >
          <button
            type="button"
            onClick={() =>
              avatarStageCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
            }
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              border: 'none',
              background: 'transparent',
              padding: 0,
              cursor: 'pointer',
              minWidth: 0,
              textAlign: 'left',
            }}
            title="Scroll up to view full avatar"
          >
            <span
              style={{
                width: 36,
                height: 44,
                borderRadius: 10,
                background: '#ffffff',
                border: '1px solid #dadce0',
                overflow: 'hidden',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <img
                src={activeStageImgUrl}
                alt="Mini avatar preview"
                style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top' }}
              />
            </span>
            <span style={{ minWidth: 0 }}>
              <strong
                style={{
                  display: 'block',
                  fontSize: 12.5,
                  color: '#202124',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {renderingAi
                  ? 'Rendering Try-On…'
                  : avatarDisplayedCount === 0
                    ? 'Studio Avatar'
                    : `${avatarDisplayedCount} ${avatarDisplayedCount === 1 ? 'piece' : 'pieces'} selected`}
              </strong>
              <span style={{ display: 'block', fontSize: 11, color: '#5f6368' }}>
                Tap to view avatar
              </span>
            </span>
          </button>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            {owner === 'robbie' && onToggleGlasses && (
              <button
                type="button"
                className="btn btn--sm"
                style={{
                  height: 32,
                  padding: '0 10px',
                  background: glassesOn ? '#e8f0fe' : '#f8f9fa',
                  color: glassesOn ? '#1a73e8' : '#202124',
                  borderColor: glassesOn ? '#aecbfa' : '#dadce0',
                }}
                onClick={() => onToggleGlasses(!glassesOn)}
              >
                <span>{glassesOn ? 'Glasses: On' : 'Glasses: Off'}</span>
              </button>
            )}
            {owner === 'briar' && onTogglePonytail && (
              <button
                type="button"
                className="btn btn--sm"
                style={{
                  height: 32,
                  padding: '0 10px',
                  background: ponytailOn ? '#e8f0fe' : '#f8f9fa',
                  color: ponytailOn ? '#1a73e8' : '#202124',
                  borderColor: ponytailOn ? '#aecbfa' : '#dadce0',
                }}
                onClick={() => onTogglePonytail(!ponytailOn)}
              >
                <span>{ponytailOn ? 'Hair: Ponytail' : 'Hair: Down'}</span>
              </button>
            )}
            {avatarDisplayedCount > 0 && !isShowingRenderedOutfit && !renderingAi ? (
              <button
                type="button"
                className="btn btn--primary btn--sm"
                style={{ height: 32, padding: '0 12px' }}
                onClick={() => void triggerLiveTryOnRender(false)}
              >
                <Sparkles size={12} />
                <span>Try On</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn btn--primary btn--sm"
                style={{ height: 32, padding: '0 12px' }}
                onClick={() => {
                  avatarStageCardRef.current?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'center',
                  });
                  setStageZoom((prev) => (prev < 1.9 ? 2.3 : prev));
                }}
              >
                <Maximize2 size={12} />
                <span>Zoom</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Clean Mode Tabs + 1-Tap Morning Weather Card */}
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
        <div
          className="segmented-tabs"
          role="tablist"
          aria-label="Outfit Builder views"
          style={{ maxWidth: '100%', overflowX: 'auto' }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'mixer'}
            className={`segmented-tabs__tab ${mode === 'mixer' ? 'is-active' : ''}`}
            onClick={() => setMode('mixer')}
          >
            <Layers size={14} style={{ marginRight: 5 }} />
            <span>Build an Outfit</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'outfits'}
            className={`segmented-tabs__tab ${mode === 'outfits' ? 'is-active' : ''}`}
            onClick={() => setMode('outfits')}
          >
            <Bookmark size={14} style={{ marginRight: 5 }} />
            <span>Saved Outfits</span>
            {savedOutfits.length > 0 && (
              <span className="segmented-tabs__badge">{savedOutfits.length}</span>
            )}
          </button>
        </div>

        {/* 1-Tap Morning Weather Card */}
        {mode === 'mixer' && (
          <div
            style={{
              display: 'inline-flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 8,
              padding: '6px 10px 6px 12px',
              borderRadius: 999,
              background: 'var(--surface)',
              border: '1px solid var(--line)',
              fontSize: 12.5,
              maxWidth: '100%',
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                color: 'var(--ink)',
                fontWeight: 500,
              }}
            >
              <CloudSun size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
              <span>
                {formattedTemp} · {morningWeather.label}
              </span>
            </span>

            <button
              type="button"
              onClick={handleLocateWeather}
              title="Use my current location for weather"
              aria-label="Use my current location for weather"
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--ink-2)',
                padding: 2,
                display: 'inline-flex',
                cursor: 'pointer',
              }}
            >
              <MapPin size={13} />
            </button>

            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <button
                type="button"
                className="btn btn--sm"
                style={{ height: 28, padding: '0 10px', fontSize: 12 }}
                onClick={() => handleQuickWeatherPick('Smart Casual')}
              >
                Work
              </button>
              <button
                type="button"
                className="btn btn--sm"
                style={{ height: 28, padding: '0 10px', fontSize: 12 }}
                onClick={() => handleQuickWeatherPick('Casual')}
              >
                Casual
              </button>
            </span>
          </div>
        )}
      </div>

      {/* Desktop Two-Column Split with Sticky Avatar Stage on Left */}
      <div className="tryon-split-layout">
        <div
          ref={avatarStageCardRef}
          className="tryon-sticky-stage"
          style={{
            minWidth: 0,
            background: '#ffffff',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius)',
            padding: '12px 14px 14px',
            boxShadow: 'var(--shadow-1)',
          }}
        >
          {/* Top Stage Controls: Status Badge + Robbie Glasses Toggle + Zoom + Save Look */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              marginBottom: 8,
              flexWrap: 'wrap',
            }}
          >
            <span
              style={{
                fontSize: 12,
                fontWeight: 600,
                padding: '4px 10px',
                borderRadius: 999,
                background: isShowingRenderedOutfit
                  ? '#e6f4ea'
                  : renderingAi
                    ? '#e8f0fe'
                    : '#f1f3f4',
                color: isShowingRenderedOutfit
                  ? '#137333'
                  : renderingAi
                    ? '#1a73e8'
                    : '#202124',
              }}
            >
              {renderingAi
                ? 'Rendering AI Try-On…'
                : isShowingRenderedOutfit
                  ? '✓ AI Virtual Try-On'
                  : avatarDisplayedCount === 0
                    ? 'Studio Avatar'
                    : `${avatarDisplayedCount} Selected`}
            </span>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {owner === 'robbie' && onToggleGlasses && (
                <button
                  id="btn-robbie-glasses-toggle"
                  type="button"
                  className="btn btn--sm"
                  style={{
                    background: glassesOn ? '#e8f0fe' : '#f8f9fa',
                    color: glassesOn ? '#1a73e8' : '#202124',
                    borderColor: glassesOn ? '#aecbfa' : '#dadce0',
                  }}
                  onClick={() => onToggleGlasses(!glassesOn)}
                  title="Toggle your tortoiseshell optical glasses on or off"
                >
                  <Eye size={13} />
                  <span>{glassesOn ? 'Glasses: On' : 'Glasses: Off'}</span>
                </button>
              )}

              {owner === 'briar' && onTogglePonytail && (
                <button
                  id="btn-briar-hair-toggle"
                  type="button"
                  className="btn btn--sm"
                  style={{
                    background: ponytailOn ? '#e8f0fe' : '#f8f9fa',
                    color: ponytailOn ? '#1a73e8' : '#202124',
                    borderColor: ponytailOn ? '#aecbfa' : '#dadce0',
                  }}
                  onClick={() => onTogglePonytail(!ponytailOn)}
                  title="Switch Briar's hair between down and ponytail"
                >
                  <Sparkles size={13} />
                  <span>{ponytailOn ? 'Hair: Ponytail' : 'Hair: Down'}</span>
                </button>
              )}

              <button
                id="btn-tryon-inline-zoom"
                type="button"
                className="btn btn--sm"
                style={{
                  background: stageZoom > 1.01 ? '#e8f0fe' : '#f8f9fa',
                  color: stageZoom > 1.01 ? '#1a73e8' : '#202124',
                  borderColor: stageZoom > 1.01 ? '#aecbfa' : '#dadce0',
                }}
                onClick={handleZoomCurrentTryOn}
                title="Zoom sharp within this window (click again to zoom closer or reset)"
              >
                <Maximize2 size={13} />
                <span>{stageZoom > 1.01 ? `Zoom ${stageZoom.toFixed(1)}×` : 'Zoom'}</span>
              </button>

              {avatarDisplayedCount > 0 && (
                <button
                  type="button"
                  className="btn btn--sm"
                  style={{ background: '#f8f9fa', color: '#202124', borderColor: '#dadce0' }}
                  onClick={() => setSaveComposerOpen((v) => !v)}
                >
                  <Bookmark size={13} />
                  <span>Save Look</span>
                </button>
              )}
            </div>
          </div>

          {saveComposerOpen && (
            <form
              onSubmit={handleCommitSaveOutfit}
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
                padding: 10,
                marginBottom: 10,
                borderRadius: 14,
                background: '#f8f9fa',
                border: '1px solid #dadce0',
              }}
            >
              <input
                type="text"
                value={newOutfitName}
                onChange={(e) => setNewOutfitName(e.target.value)}
                placeholder="Outfit name..."
                required
                style={{
                  flex: '1 1 150px',
                  minWidth: 0,
                  height: 36,
                  padding: '0 12px',
                  borderRadius: 999,
                  border: '1px solid #dadce0',
                  background: '#ffffff',
                  color: '#202124',
                  fontSize: 13,
                }}
              />
              <select
                value={newOutfitOccasion}
                onChange={(e) => setNewOutfitOccasion(e.target.value as OutfitOccasion)}
                aria-label="Outfit occasion"
                style={{
                  height: 36,
                  padding: '0 10px',
                  borderRadius: 999,
                  border: '1px solid #dadce0',
                  background: '#ffffff',
                  color: '#202124',
                  fontSize: 13,
                }}
              >
                {OCCASIONS.map((occ) => (
                  <option key={occ} value={occ}>
                    {occ}
                  </option>
                ))}
              </select>
              <button type="submit" className="btn btn--sm btn--primary">
                Save
              </button>
            </form>
          )}

          {/* Pure #FFFFFF Ultra-HD Studio Avatar / AI Virtual Try-On Stage with In-Window Zoom & Pan */}
          <InlineZoomStage
            key={owner}
            src={activeStageImgUrl}
            alt={
              owner === 'briar'
                ? 'Briar studio virtual try-on avatar'
                : 'Robbie studio virtual try-on avatar'
            }
            aspectRatio="3 / 4"
            minHeight={365}
            maxHeight="min(60dvh, 530px)"
            dimmed={renderingAi}
            zoom={stageZoom}
            onChangeZoom={setStageZoom}
          >
            {/* Selected Pieces Overlay Dock when clothes are picked */}
            {avatarDisplayedCount > 0 && !isShowingRenderedOutfit && (
              <div
                data-no-stage-drag="true"
                onClick={(e) => e.stopPropagation()}
                style={{
                  position: 'absolute',
                  bottom: 10,
                  left: 10,
                  right: 10,
                  zIndex: 5,
                  padding: '8px 10px',
                  borderRadius: 14,
                  background: 'rgba(255, 255, 255, 0.95)',
                  border: '1px solid #dadce0',
                  boxShadow: '0 4px 16px rgba(32, 33, 36, 0.1)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', gap: 6, overflowX: 'auto', maxWidth: '100%' }}>
                  {avatarDisplayedEntries.map(({ slot, item }) => (
                    <span
                      key={slot}
                      title={item.name}
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 8,
                        border: '1px solid #dadce0',
                        background: '#ffffff',
                        padding: 3,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {item.flatLayUrl ? (
                        <img
                          src={item.flatLayUrl}
                          alt={item.name}
                          style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                        />
                      ) : (
                        <GarmentFlatLaySvg
                          category={item.category}
                          subcategory={item.subcategory}
                          colorHex={item.colorHex}
                          pattern={item.pattern}
                        />
                      )}
                    </span>
                  ))}
                </div>

                <button
                  id="btn-render-ai-tryon"
                  type="button"
                  className="btn btn--sm btn--primary"
                  disabled={renderingAi}
                  onClick={() => void triggerLiveTryOnRender(false)}
                >
                  {renderingAi ? <RefreshCw size={13} /> : <Sparkles size={13} />}
                  <span>{renderingAi ? 'Rendering…' : 'Render AI Try-On'}</span>
                </button>
              </div>
            )}

            {isShowingRenderedOutfit && !renderingAi && (
              <button
                data-no-stage-drag="true"
                type="button"
                className="btn btn--sm"
                onClick={(e) => {
                  e.stopPropagation();
                  void triggerLiveTryOnRender(true);
                }}
                title="Re-render fresh AI Try-On"
                style={{
                  position: 'absolute',
                  bottom: 10,
                  right: 10,
                  zIndex: 5,
                  background: 'rgba(255,255,255,0.92)',
                  color: '#3c4043',
                  borderColor: '#dadce0',
                  fontSize: 11.5,
                  height: 28,
                  padding: '0 9px',
                }}
              >
                <RefreshCw size={11} />
                <span>Re-render</span>
              </button>
            )}
          </InlineZoomStage>

          {/* Subtle Optional "How to Wear" Styling Customization Pills */}
          {customizableEquippedItems.length > 0 && onChangeSlotStyling && (
            <div
              data-testid="how-to-wear-controls"
              style={{
                marginTop: 10,
                padding: '9px 10px',
                borderRadius: 12,
                background: '#f8f9fa',
                border: '1px solid #e8eaed',
                display: 'grid',
                gap: 7,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: 11,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: '#5f6368',
                }}
              >
                <SlidersHorizontal size={12} />
                <span>How to Wear (Optional)</span>
              </div>
              {customizableEquippedItems.map(({ slot, item, presets }) => {
                const currentStyleId =
                  slotStyling[slot] || presets.find((p) => p.isDefault)?.id || presets[0]?.id || '';
                return (
                  <div
                    key={slot}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 12,
                        color: '#202124',
                        fontWeight: 500,
                        minWidth: 0,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.name}
                    </span>
                    <select
                      aria-label={`How to wear ${item.name}`}
                      value={currentStyleId}
                      onChange={(e) => {
                        const val = e.target.value;
                        const next = { ...slotStyling, [slot]: val };
                        onChangeSlotStyling(next);
                      }}
                      style={{
                        height: 28,
                        padding: '0 8px',
                        borderRadius: 999,
                        border: '1px solid #dadce0',
                        background: '#ffffff',
                        color: '#1a73e8',
                        fontSize: 11.5,
                        fontWeight: 600,
                        maxWidth: 165,
                        flexShrink: 0,
                      }}
                    >
                      {presets.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          )}

          {renderNotice && (
            <div
              style={{
                marginTop: 10,
                padding: '9px 11px',
                borderRadius: 12,
                background: '#fef7e0',
                border: '1px solid #fde293',
                color: '#3c4043',
                fontSize: 12,
                lineHeight: 1.4,
              }}
            >
              <span>{renderNotice.text}</span>
            </div>
          )}
        </div>

        {/* Right Panel: 2-Step Build an Outfit (A. Your Input -> B. AI Suggestions) OR Saved Outfits */}
        <div ref={rightPanelRef} className="builder-right-panel">
          {mode === 'outfits' ? (
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  marginBottom: 12,
                }}
              >
                <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 600, margin: 0 }}>
                  Saved Outfits
                </h2>
                {avatarDisplayedCount > 0 && (
                  <button
                    type="button"
                    className="btn btn--sm btn--primary"
                    onClick={() => setSaveComposerOpen(true)}
                  >
                    <Bookmark size={13} />
                    <span>Save Current</span>
                  </button>
                )}
              </div>

              <div style={{ marginBottom: 12 }}>
                <UnifiedFilterBar
                  items={savedItemsPool}
                  palette={palette}
                  filters={savedFilters}
                  onChange={setSavedFilters}
                />
              </div>

              {filteredSavedOutfits.length === 0 ? (
                <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--ink-2)', fontSize: 13.5 }}>
                  {!isUnifiedFilterEmpty(savedFilters) ? (
                    <>
                      No saved outfits match these filters.{' '}
                      <button
                        type="button"
                        className="btn btn--sm"
                        style={{ marginLeft: 8 }}
                        onClick={() => setSavedFilters(EMPTY_UNIFIED_FILTERS)}
                      >
                        Reset Filters
                      </button>
                    </>
                  ) : (
                    <>
                      No saved outfits yet. Use <strong>Build an Outfit</strong> to pick pieces or generate{' '}
                      <strong>AI Suggestions</strong>, then tap <strong>Save</strong>.
                    </>
                  )}
                </div>
              ) : (
                <div style={{ display: 'grid', gap: 10 }}>
                  {filteredSavedOutfits.map((so) => {
                    const pieceList = Object.values(so.slots)
                      .filter((id): id is string => Boolean(id))
                      .map((id) => itemsById.get(id))
                      .filter((it): it is ClosetItem => Boolean(it));

                    return (
                      <div
                        key={so.id}
                        style={{
                          padding: 12,
                          borderRadius: 16,
                          border: '1px solid var(--line)',
                          background: 'var(--bg)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                          minWidth: 0,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>{so.name}</div>
                            <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                              {so.occasion ?? 'Weekend'} · {pieceList.length}{' '}
                              {pieceList.length === 1 ? 'item' : 'items'}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                            <button
                              type="button"
                              className="btn btn--sm btn--primary"
                              onClick={() => {
                                onChangeSlots(so.slots);
                                onChangeSlotStyling?.(so.styling ?? {});
                                onChangeFit(so.fit);
                                setBuilderStep('input');
                                setMode('mixer');
                              }}
                            >
                              Try On
                            </button>
                            <button
                              type="button"
                              className="btn btn--sm"
                              onClick={() => onDeleteOutfit(so.id)}
                              aria-label={`Delete outfit ${so.name}`}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>

                        {pieceList.length > 0 && (
                          <div style={{ display: 'flex', gap: 8, overflowX: 'auto' }}>
                            {pieceList.map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => onOpenItem(p)}
                                style={{
                                  width: 48,
                                  height: 48,
                                  borderRadius: 10,
                                  background: '#ffffff',
                                  border: '1px solid var(--line)',
                                  padding: 4,
                                  cursor: 'pointer',
                                  flexShrink: 0,
                                }}
                                title={p.name}
                              >
                                {p.flatLayUrl ? (
                                  <img
                                    src={p.flatLayUrl}
                                    alt={p.name}
                                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                  />
                                ) : (
                                  <GarmentFlatLaySvg
                                    category={p.category}
                                    subcategory={p.subcategory}
                                    colorHex={p.colorHex}
                                    pattern={p.pattern}
                                  />
                                )}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div style={{ minWidth: 0, display: 'grid', gap: 14 }}>
              {/* 2-Step Progress Switcher: A. YOUR INPUT | B. AI SUGGESTIONS */}
              <div
                role="tablist"
                aria-label="Outfit Builder steps"
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 8,
                  padding: 4,
                  borderRadius: 14,
                  background: 'var(--bg-band)',
                  border: '1px solid var(--line)',
                }}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={builderStep === 'input'}
                  onClick={() => setBuilderStep('input')}
                  style={{
                    padding: '9px 10px',
                    borderRadius: 10,
                    border: builderStep === 'input' ? '1px solid var(--accent)' : '1px solid transparent',
                    background: builderStep === 'input' ? 'var(--surface)' : 'transparent',
                    color: builderStep === 'input' ? 'var(--accent)' : 'var(--ink-2)',
                    fontWeight: 700,
                    fontSize: 12.5,
                    cursor: 'pointer',
                    boxShadow: builderStep === 'input' ? 'var(--shadow-1)' : 'none',
                    textAlign: 'left',
                  }}
                >
                  <div>A. Your Input</div>
                  <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--ink-2)', marginTop: 1 }}>
                    {activeSelectedEntries.length > 0
                      ? `${activeSelectedEntries.length} selected`
                      : 'Pick clothes & goal'}
                  </div>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={builderStep === 'suggestions'}
                  onClick={() => {
                    setBuilderStep('suggestions');
                    if (aiSuggestions[0]) setPreviewSuggestionSig(aiSuggestions[0].signature);
                  }}
                  style={{
                    padding: '9px 10px',
                    borderRadius: 10,
                    border:
                      builderStep === 'suggestions'
                        ? '1px solid var(--accent)'
                        : '1px solid transparent',
                    background: builderStep === 'suggestions' ? 'var(--surface)' : 'transparent',
                    color: builderStep === 'suggestions' ? 'var(--accent)' : 'var(--ink-2)',
                    fontWeight: 700,
                    fontSize: 12.5,
                    cursor: 'pointer',
                    boxShadow: builderStep === 'suggestions' ? 'var(--shadow-1)' : 'none',
                    textAlign: 'left',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Sparkles size={13} />
                    <span>B. AI Suggestions</span>
                  </div>
                  <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--ink-2)', marginTop: 1 }}>
                    {aiSuggestions.length} {aiSuggestions.length === 1 ? 'option' : 'options'} ready
                  </div>
                </button>
              </div>

              {builderStep === 'input' ? (
                /* =============================================================
                   STEP A: YOUR INPUT (Outfit Goal + Hierarchical Closet Picker)
                   ============================================================= */
                <div style={{ display: 'grid', gap: 14, minWidth: 0 }}>
                  <div
                    style={{
                      padding: 14,
                      borderRadius: 16,
                      background: 'var(--bg-band)',
                      border: '1px solid var(--line)',
                      display: 'grid',
                      gap: 11,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>
                        Pick any clothes below and/or describe the outfit
                      </div>
                      {(goalFormality !== 'Any' ||
                        goalWarmth !== 'Any' ||
                        goalCues.length > 0 ||
                        Boolean(goalDescription.trim())) && (
                        <button
                          type="button"
                          onClick={() => {
                            setGoalFormality('Any');
                            setGoalWarmth('Any');
                            setGoalCues([]);
                            setGoalDescription('');
                          }}
                          style={{
                            border: 'none',
                            background: 'none',
                            color: 'var(--accent)',
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: 'pointer',
                            padding: 0,
                          }}
                        >
                          Reset goal
                        </button>
                      )}
                    </div>

                    {/* Selected Clothes Chips */}
                    {activeSelectedEntries.length > 0 && (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          overflowX: 'auto',
                          paddingBottom: 2,
                          maxWidth: '100%',
                        }}
                      >
                        {activeSelectedEntries.map(({ slot, item }) => (
                          <span
                            key={slot}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              padding: '4px 8px 4px 10px',
                              borderRadius: 999,
                              fontSize: 12,
                              background: 'var(--accent-soft)',
                              border: '1px solid var(--accent)',
                              color: 'var(--accent)',
                              fontWeight: 600,
                              whiteSpace: 'nowrap',
                              flexShrink: 0,
                            }}
                          >
                            <span
                              style={{
                                maxWidth: 135,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {item.name}
                            </span>
                            {onFlagItem && (
                              <button
                                type="button"
                                onClick={() => onFlagItem(item)}
                                aria-label={`Flag issue with ${item.name}`}
                                title={item.flagged ? 'Edit flagged issue' : 'Flag incorrect item'}
                                style={{
                                  border: 'none',
                                  background: 'transparent',
                                  color: item.flagged ? '#c5221f' : 'inherit',
                                  opacity: item.flagged ? 1 : 0.78,
                                  padding: 0,
                                  display: 'inline-flex',
                                  cursor: 'pointer',
                                }}
                              >
                                <Flag size={12} fill={item.flagged ? 'currentColor' : 'none'} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                onChangeSlots({ ...selectedSlots, [slot]: null });
                                if (onChangeSlotStyling && slotStyling[slot]) {
                                  const next = { ...slotStyling };
                                  delete next[slot];
                                  onChangeSlotStyling(next);
                                }
                              }}
                              aria-label={`Unselect ${item.name}`}
                              style={{
                                border: 'none',
                                background: 'transparent',
                                color: 'inherit',
                                padding: 0,
                                display: 'inline-flex',
                                cursor: 'pointer',
                              }}
                            >
                              <X size={13} />
                            </button>
                          </span>
                        ))}
                        <button
                          type="button"
                          className="btn btn--sm"
                          style={{ flexShrink: 0 }}
                          onClick={handleClearAllSelected}
                        >
                          <RotateCcw size={12} />
                          <span>Clear</span>
                        </button>
                      </div>
                    )}

                    {/* Formality Row */}
                    <div style={{ display: 'grid', gap: 5 }}>
                      <div
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          color: 'var(--ink-2)',
                        }}
                      >
                        Formality
                      </div>
                      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
                        {FORMALITY_OPTIONS.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setGoalFormality(opt)}
                            style={chipToggleStyle(goalFormality === opt)}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Warmth Row */}
                    <div style={{ display: 'grid', gap: 5 }}>
                      <div
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          color: 'var(--ink-2)',
                        }}
                      >
                        Warmth
                      </div>
                      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
                        {WARMTH_OPTIONS.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setGoalWarmth(opt)}
                            style={chipToggleStyle(goalWarmth === opt)}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Clothing Silhouette / Layer Cues */}
                    <div style={{ display: 'grid', gap: 5 }}>
                      <div
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          color: 'var(--ink-2)',
                        }}
                      >
                        Clothing Preferences (Optional)
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {GARMENT_CUE_OPTIONS.map((cue) => {
                          const act = goalCues.includes(cue.id);
                          return (
                            <button
                              key={cue.id}
                              type="button"
                              onClick={() =>
                                setGoalCues((prev) =>
                                  prev.includes(cue.id)
                                    ? prev.filter((c) => c !== cue.id)
                                    : [...prev, cue.id],
                                )
                              }
                              style={chipToggleStyle(act)}
                            >
                              {act && <Check size={12} />}
                              <span>{cue.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Free-Text Outfit Description + Step B CTA */}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        setBuilderStep('suggestions');
                        if (aiSuggestions[0]) setPreviewSuggestionSig(aiSuggestions[0].signature);
                      }}
                      style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}
                    >
                      <input
                        type="text"
                        value={goalDescription}
                        onChange={(e) => setGoalDescription(e.target.value)}
                        placeholder="Describe your outfit (e.g., relaxed dinner, sweater + chinos, something blue)..."
                        style={{
                          flex: '1 1 200px',
                          minWidth: 0,
                          height: 38,
                          padding: '0 13px',
                          borderRadius: 999,
                          border: '1px solid var(--line-strong)',
                          background: 'var(--surface)',
                          color: 'var(--ink)',
                          fontSize: 13,
                        }}
                      />
                      <button
                        type="submit"
                        className="btn btn--primary"
                        style={{ height: 38, padding: '0 16px', flexShrink: 0 }}
                      >
                        <Sparkles size={14} />
                        <span>
                          {activeSelectedEntries.length > 0
                            ? 'Fill In the Rest'
                            : 'See AI Suggestions'}
                        </span>
                        <ArrowRight size={14} />
                      </button>
                    </form>
                  </div>

                  {/* Step A Closet Browser Controls */}
                  <div style={{ display: 'grid', gap: 8, minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        gap: 6,
                        overflowX: 'auto',
                        paddingBottom: 4,
                        maxWidth: '100%',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveCategoryFamily('all');
                          setActiveSubcategory('All');
                        }}
                        style={chipToggleStyle(activeCategoryFamily === 'all')}
                      >
                        <span>All Categories</span>
                        <span style={{ opacity: 0.7 }}>{baseFilteredPool.length}</span>
                      </button>
                      {ITEM_FAMILY_DEFS.map((fam) => {
                        const cnt = categoryFamilyCounts.get(fam.id) ?? 0;
                        if (cnt === 0 && activeCategoryFamily !== fam.id) return null;
                        const isAct = activeCategoryFamily === fam.id;
                        return (
                          <button
                            key={fam.id}
                            type="button"
                            onClick={() => {
                              setActiveCategoryFamily(isAct ? 'all' : fam.id);
                              setActiveSubcategory('All');
                            }}
                            style={chipToggleStyle(isAct)}
                          >
                            <span>{fam.label}</span>
                            <span style={{ opacity: 0.7 }}>{cnt}</span>
                          </button>
                        );
                      })}
                    </div>

                    {subcategoryPillsForFamily.length > 0 && (
                      <div
                        role="group"
                        aria-label="Subcategory filters"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          overflowX: 'auto',
                          paddingBottom: 4,
                          maxWidth: '100%',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveSubcategory('All')}
                          style={chipToggleStyle(activeSubcategory === 'All')}
                        >
                          All {activeFamilyDef?.label}
                        </button>
                        {subcategoryPillsForFamily.map((sub) => (
                          <button
                            key={sub.label}
                            type="button"
                            onClick={() =>
                              setActiveSubcategory((prev) =>
                                prev === sub.label ? 'All' : sub.label,
                              )
                            }
                            style={chipToggleStyle(activeSubcategory === sub.label)}
                          >
                            <span>{sub.label}</span>
                            <span style={{ opacity: 0.7 }}>{sub.count}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, minWidth: 0 }}>
                      <input
                        type="search"
                        value={slotSearch}
                        onChange={(e) => setSlotSearch(e.target.value)}
                        placeholder="Filter closet by color, brand, fabric..."
                        style={{
                          flex: '1 1 160px',
                          minWidth: 0,
                          height: 34,
                          padding: '0 12px',
                          borderRadius: 999,
                          border: '1px solid var(--line-strong)',
                          background: 'var(--bg)',
                          color: 'var(--ink)',
                          fontSize: 12.5,
                        }}
                      />
                      {activeSelectedEntries.length > 0 && (
                        <button
                          type="button"
                          className={`btn btn--sm ${compatibleOnly ? 'btn--primary' : ''}`}
                          onClick={() => setCompatibleOnly((v) => !v)}
                        >
                          <Sparkles size={13} />
                          <span>{compatibleOnly ? 'Compatible Only' : 'Filter Compatible'}</span>
                        </button>
                      )}
                      {(flaggedPoolCount > 0 || flaggedOnly) && (
                        <button
                          type="button"
                          className="btn btn--sm"
                          onClick={() => setFlaggedOnly((v) => !v)}
                          style={
                            flaggedOnly
                              ? { background: '#fce8e6', borderColor: '#c5221f', color: '#b3261e' }
                              : undefined
                          }
                        >
                          <Flag size={13} fill={flaggedOnly ? 'currentColor' : 'none'} />
                          <span>Flagged ({flaggedPoolCount})</span>
                        </button>
                      )}
                      {onAddClothing && (
                        <button
                          type="button"
                          className="btn btn--sm"
                          onClick={onAddClothing}
                          title="Upload any clothing photo to try on"
                        >
                          <Plus size={13} />
                          <span>Add Item</span>
                        </button>
                      )}
                    </div>

                    <UnifiedFilterBar
                      items={activeNonArchivedItems}
                      palette={palette}
                      filters={mixerFilters}
                      onChange={setMixerFilters}
                      hideItemSection
                      hasExtraActive={
                        activeCategoryFamily !== 'all' ||
                        activeSubcategory !== 'All' ||
                        compatibleOnly ||
                        flaggedOnly ||
                        Boolean(slotSearch.trim())
                      }
                      onResetExtra={() => {
                        setActiveCategoryFamily('all');
                        setActiveSubcategory('All');
                        setCompatibleOnly(false);
                        setFlaggedOnly(false);
                        setSlotSearch('');
                      }}
                    />
                  </div>

                  {groupedStepAHierarchy.length === 0 ? (
                    <div
                      style={{
                        padding: 24,
                        textAlign: 'center',
                        fontSize: 13,
                        color: 'var(--ink-2)',
                      }}
                    >
                      {owner === 'briar'
                        ? 'No matching pieces for these filters.'
                        : 'No matching clothes for these filters.'}
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gap: 36 }}>
                      {groupedStepAHierarchy.map((grp) => (
                        <section key={grp.familyId} style={{ display: 'grid', gap: 20 }}>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'baseline',
                              justifyContent: 'space-between',
                              gap: 12,
                              paddingBottom: 10,
                              borderBottom: '1px solid var(--line)',
                            }}
                          >
                            <h2
                              style={{
                                fontFamily: 'var(--font-display)',
                                fontSize: 'clamp(19px, 2.2vw, 24px)',
                                fontWeight: 500,
                                letterSpacing: '-0.02em',
                                margin: 0,
                                color: 'var(--ink)',
                              }}
                            >
                              {grp.categoryLabel}
                            </h2>
                            <span style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>
                              {grp.totalCount} {grp.totalCount === 1 ? 'piece' : 'pieces'}
                            </span>
                          </div>

                          <div style={{ display: 'grid', gap: 24 }}>
                            {grp.subcategories.map((sub) => (
                              <div key={sub.subcategory}>
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 8,
                                    marginBottom: 10,
                                  }}
                                >
                                  <h3
                                    style={{
                                      fontSize: 12.5,
                                      fontWeight: 700,
                                      textTransform: 'uppercase',
                                      letterSpacing: '0.06em',
                                      color: 'var(--ink-2)',
                                      margin: 0,
                                    }}
                                  >
                                    {sub.subcategory}
                                  </h3>
                                  <span style={{ fontSize: 12, color: 'var(--ink-2)', opacity: 0.75 }}>
                                    · {sub.items.length}
                                  </span>
                                </div>

                                <div className="closet-grid closet-grid--builder">
                                  {sub.items.map((it) => {
                                    const itemSlot = classifyTryOnSlot(it);
                                    const isSelected = Boolean(
                                      itemSlot && selectedSlots[itemSlot] === it.id,
                                    );
                                    return (
                                      <GarmentCard
                                        key={it.id}
                                        item={it}
                                        isSelected={isSelected}
                                        activeFilterStyles={mixerFilters.styles}
                                        primaryActionLabel={`Select ${it.name}`}
                                        onPrimaryClick={handleToggleItemSelection}
                                        onZoomImage={onZoomImage}
                                        onFlagItem={onFlagItem}
                                      />
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        </section>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                /* =============================================================
                   STEP B: AI SUGGESTIONS
                   ============================================================= */
                <div style={{ display: 'grid', gap: 12, minWidth: 0 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      flexWrap: 'wrap',
                      padding: '10px 12px',
                      borderRadius: 14,
                      background: 'var(--bg-band)',
                      border: '1px solid var(--line)',
                    }}
                  >
                    <div style={{ fontSize: 12.5, color: 'var(--ink-2)', minWidth: 0 }}>
                      {stepGoalSummaryParts.length > 0 ? (
                        <>
                          <strong style={{ color: 'var(--ink)' }}>Goal:</strong>{' '}
                          {stepGoalSummaryParts.join(' · ')}
                        </>
                      ) : (
                        'Showing versatile outfit combinations from your closet'
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      <button
                        type="button"
                        className="btn btn--sm"
                        onClick={() => setBuilderStep('input')}
                      >
                        <ArrowLeft size={13} />
                        <span>Edit Input</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn--sm"
                        onClick={() => setSuggestionSeed((s) => s + 1)}
                      >
                        <RefreshCw size={13} />
                        <span>More Options</span>
                      </button>
                    </div>
                  </div>

                  {aiSuggestions.length === 0 ? (
                    <div
                      style={{
                        padding: '28px 16px',
                        textAlign: 'center',
                        borderRadius: 16,
                        border: '1px dashed var(--line-strong)',
                        color: 'var(--ink-2)',
                        fontSize: 13.5,
                      }}
                    >
                      <p style={{ margin: '0 0 12px' }}>
                        No remaining outfit combinations match those exact constraints without
                        reusing rejected outfits.
                      </p>
                      <button
                        type="button"
                        className="btn btn--sm btn--primary"
                        onClick={() => setBuilderStep('input')}
                      >
                        <ArrowLeft size={13} />
                        <span>Adjust Your Input</span>
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gap: 12 }}>
                      {aiSuggestions.map((sug) => {
                        const isPreviewing = activePreviewSuggestion?.signature === sug.signature;
                        const isSaved =
                          savedOutfitSignatures.has(sug.signature) ||
                          savedOutfitNames.has(sug.title.trim().toLowerCase());
                        const lockedSet = new Set<TryOnSlotKey>(sug.lockedSlotKeys);
                        const pieces = ORDERED_SLOTS.map((sl) => {
                          const id = sug.slots[sl];
                          const item = id ? itemsById.get(id) : undefined;
                          return item ? { slot: sl, item, locked: lockedSet.has(sl) } : null;
                        }).filter(
                          (
                            x,
                          ): x is { slot: TryOnSlotKey; item: ClosetItem; locked: boolean } =>
                            x !== null,
                        );

                        return (
                          <div
                            key={sug.id}
                            style={{
                              padding: 12,
                              borderRadius: 16,
                              border: isPreviewing
                                ? '2px solid var(--accent)'
                                : '1px solid var(--line)',
                              background: isPreviewing ? 'var(--accent-soft)' : 'var(--bg)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 9,
                              minWidth: 0,
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                justifyContent: 'space-between',
                                gap: 8,
                              }}
                            >
                              <button
                                type="button"
                                onClick={() => setPreviewSuggestionSig(sug.signature)}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  padding: 0,
                                  textAlign: 'left',
                                  cursor: 'pointer',
                                  minWidth: 0,
                                }}
                              >
                                <div
                                  style={{
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                    color: 'var(--accent)',
                                    marginBottom: 2,
                                  }}
                                >
                                  {sug.weather} · {sug.formality} · {sug.occasion}
                                </div>
                                <div
                                  style={{
                                    fontSize: 14,
                                    fontWeight: 600,
                                    color: 'var(--ink)',
                                    lineHeight: 1.3,
                                  }}
                                >
                                  {sug.title}
                                </div>
                                {sug.rationale && (
                                  <div
                                    style={{
                                      fontSize: 12,
                                      color: 'var(--ink-2)',
                                      marginTop: 2,
                                    }}
                                  >
                                    {sug.rationale}
                                  </div>
                                )}
                              </button>
                            </div>

                            <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 2 }}>
                              {pieces.map(({ slot, item, locked }) => (
                                <button
                                  key={`${sug.id}-${slot}`}
                                  type="button"
                                  onClick={() => onOpenItem(item)}
                                  title={`${item.name}${locked ? ' (Selected in Step A)' : ''}`}
                                  style={{
                                    width: 54,
                                    height: 54,
                                    flexShrink: 0,
                                    padding: 5,
                                    borderRadius: 10,
                                    background: '#ffffff',
                                    border: locked
                                      ? '2px solid var(--accent)'
                                      : '1px solid var(--line)',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                >
                                  {item.flatLayUrl ? (
                                    <img
                                      src={item.flatLayUrl}
                                      alt={item.name}
                                      style={{
                                        width: '100%',
                                        height: '100%',
                                        objectFit: 'contain',
                                      }}
                                    />
                                  ) : (
                                    <GarmentFlatLaySvg
                                      category={item.category}
                                      subcategory={item.subcategory}
                                      colorHex={item.colorHex}
                                      pattern={item.pattern}
                                    />
                                  )}
                                </button>
                              ))}
                            </div>

                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                              <button
                                type="button"
                                className={`btn btn--sm ${isPreviewing ? 'btn--primary' : ''}`}
                                onClick={() => setPreviewSuggestionSig(sug.signature)}
                              >
                                {isPreviewing ? <Check size={12} /> : null}
                                <span>{isPreviewing ? 'On Avatar' : 'Preview'}</span>
                              </button>

                              <button
                                type="button"
                                className={`btn btn--sm ${isSaved ? 'btn--tonal' : 'btn--primary'}`}
                                disabled={isSaved}
                                onClick={() => {
                                  if (!isSaved) {
                                    onSaveOutfit(sug.title, sug.occasion, sug.slots, {});
                                  }
                                }}
                              >
                                {isSaved ? <Check size={12} /> : <Bookmark size={12} />}
                                <span>{isSaved ? 'Saved' : 'Save'}</span>
                              </button>

                              <button
                                type="button"
                                className="btn btn--sm"
                                onClick={() => {
                                  onChangeSlots(sug.slots);
                                  setBuilderStep('input');
                                }}
                                title="Load these pieces into Step A to swap individual items"
                              >
                                <span>Edit Pieces</span>
                              </button>

                              <button
                                type="button"
                                className="btn btn--sm"
                                onClick={() => onRejectOutfitSignature(sug.signature)}
                                title="Downvote — won't show this outfit again"
                                aria-label={`Downvote ${sug.title}`}
                                style={{ marginLeft: 'auto' }}
                              >
                                <ThumbsDown size={13} />
                                <span>Reject</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
