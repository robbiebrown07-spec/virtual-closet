import type {
  BriarInterviewSession,
  ClosetItem,
  EmailApprovalStatus,
  OwnerId,
  PrimaryView,
} from '../types';
import type { OwnerColorPalette } from './best-colors';

export type OutfitOccasion = 'Work' | 'Weekend' | 'Golf' | 'Date Night' | 'Bellport';

export interface SavedOutfit {
  id: string;
  name: string;
  occasion: OutfitOccasion;
  slots: Record<string, string | null>;
  styling?: Record<string, string>;
  fit: 'slim' | 'tailored' | 'relaxed';
  createdAt: string;
  updatedAt?: string;
}

export interface TripDailyForecast {
  date: string;
  highC: number;
  lowC: number;
  condition: 'sunny' | 'partly-cloudy' | 'cloudy' | 'rain' | 'snow';
  label: string;
}

export type TripFormalityVibe =
  | 'Mixed'
  | 'Relaxed'
  | 'Smart Casual'
  | 'Business / Formal'
  | 'Active / Golf';

export type TripClimateChoice = 'Auto' | 'Warm' | 'Mild' | 'Cold';

export type TripOutfitCategory =
  | 'casual'
  | 'smart-casual'
  | 'formal'
  | 'swim'
  | 'active';

export type TripOutfitCounts = Partial<Record<TripOutfitCategory, number>>;

export interface TripPlannedOutfit {
  id: string;
  label: string;
  dayIndex?: number;
  category?: TripOutfitCategory;
  itemIds: string[];
  note?: string;
}

export interface PackingTrip {
  id: string;
  name: string;
  nights: number;
  days?: number;
  outfitsNeeded?: number;
  outfitCounts?: TripOutfitCounts;
  location?: string;
  startDate?: string;
  endDate?: string;
  forecast?: TripDailyForecast[];
  forecastSource?: 'live' | 'seasonal';
  vibe?: TripFormalityVibe;
  climateOverride?: TripClimateChoice;
  pinnedIds?: string[];
  assistantPrompt?: string;
  lastSummary?: string;
  outfits?: TripPlannedOutfit[];
  itemIds: string[];
  packedIds: string[];
  createdAt: string;
  updatedAt?: string;
}

export interface OwnerOverlayState {
  itemPatches: Record<string, Partial<ClosetItem>>;
  deletedIds: string[];
  archivedIds: string[];
  archivedStamps?: Record<string, { archived: boolean; updatedAt: string }>;
  deletedOutfitIds?: string[];
  deletedTripIds?: string[];
  emailStatuses: Record<string, EmailApprovalStatus>;
  savedOutfits: SavedOutfit[];
  rejectedOutfitSignatures: string[];
  trips: PackingTrip[];
  paletteOverride: OwnerColorPalette | null;
  activeSlots: Record<string, string | null>;
  slotStyling?: Record<string, string>;
  glassesOn?: boolean;
  ponytailOn?: boolean;
  interviewSessions?: BriarInterviewSession[];
  fit: 'slim' | 'tailored' | 'relaxed';
  notes: string;
  updatedAt?: string;
}

export interface PersistentAppOverlay {
  schemaVersion: 1;
  headOnMigratedV8?: boolean;
  tripsCleanedV9?: boolean;
  outfitBuilderFirstV10?: boolean;
  emptyAvatarDefaultV11?: boolean;
  starterOutfitsSeededV12?: boolean;
  activeOwner: OwnerId;
  activeView: PrimaryView;
  privacyBlur: boolean;
  darkMode: boolean;
  updatedAt: string;
  owners: Record<OwnerId, OwnerOverlayState>;
}

const LS_KEY = 'vc_persistent_overlay_v1';
const IDB_NAME = 'VirtualClosetUserDB';
const IDB_STORE = 'owner_media_v1';
const SUGGESTED_TRIP_IDS = new Set([
  'trip-bellport',
  'trip-golf',
  'trip-work',
  'briar-trip-bellport',
]);

export const EMPTY_ACTIVE_SLOTS: Record<string, string | null> = {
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

function emptyOwnerOverlay(
  defaultSlots: Record<string, string | null>,
  defaultTrips: PackingTrip[],
): OwnerOverlayState {
  return {
    itemPatches: {},
    deletedIds: [],
    archivedIds: [],
    emailStatuses: {},
    savedOutfits: [],
    rejectedOutfitSignatures: [],
    trips: defaultTrips,
    paletteOverride: null,
    activeSlots: defaultSlots,
    slotStyling: {},
    glassesOn: false,
    ponytailOn: false,
    interviewSessions: [],
    fit: 'tailored',
    notes: '',
  };
}

const DEFAULT_STARTER_OUTFITS: Record<OwnerId, SavedOutfit[]> = {
  briar: [
    {
      id: 'starter-briar-work-blazer',
      name: 'Navy Blazer + Sézane Knit + Chelsea Boots',
      occasion: 'Work',
      slots: {
        ...EMPTY_ACTIVE_SLOTS,
        top: 'briar-9273',
        outer: 'briar-9377',
        bottom: 'briar-9143',
        shoes: 'briar-9522',
      },
      styling: {},
      fit: 'tailored',
      createdAt: '2026-12-04T00:00:00.000Z',
    },
    {
      id: 'starter-briar-weekend-rose',
      name: 'Dusty Rose Cardigan + Striped Trousers',
      occasion: 'Weekend',
      slots: {
        ...EMPTY_ACTIVE_SLOTS,
        top: 'briar-9272',
        outer: 'briar-9341',
        bottom: 'briar-9142',
        shoes: 'briar-9516',
      },
      styling: {},
      fit: 'tailored',
      createdAt: '2026-12-04T00:00:01.000Z',
    },
    {
      id: 'starter-briar-moto-knot',
      name: 'Floral Midi + Moto Jacket (Knotted Scarf)',
      occasion: 'Date Night',
      slots: {
        ...EMPTY_ACTIVE_SLOTS,
        top: 'briar-9418',
        outer: 'briar-9372',
        neckwear: 'briar-9567',
        shoes: 'briar-9526',
      },
      styling: { neckwear: 'classic-knot' },
      fit: 'tailored',
      createdAt: '2026-12-04T00:00:02.000Z',
    },
    {
      id: 'starter-briar-moto-drape',
      name: 'Floral Midi + Moto Jacket (Draped Scarf)',
      occasion: 'Date Night',
      slots: {
        ...EMPTY_ACTIVE_SLOTS,
        top: 'briar-9418',
        outer: 'briar-9372',
        neckwear: 'briar-9567',
        shoes: 'briar-9526',
      },
      styling: { neckwear: 'loose-drape' },
      fit: 'tailored',
      createdAt: '2026-12-04T00:00:03.000Z',
    },
  ],
  robbie: [
    {
      id: 'starter-robbie-corduroy',
      name: 'Brown Corduroy Coat + Blue Gingham + Slim Jeans',
      occasion: 'Date Night',
      slots: {
        ...EMPTY_ACTIVE_SLOTS,
        top: 'drive-8934',
        outer: 'drive-8876',
        bottom: 'drive-8840',
        shoes: 'drive-9039',
      },
      styling: {},
      fit: 'slim',
      createdAt: '2026-12-04T00:00:00.000Z',
    },
    {
      id: 'starter-robbie-olive-merino',
      name: 'Olive Merino Crewneck + Tan Chinos',
      occasion: 'Weekend',
      slots: {
        ...EMPTY_ACTIVE_SLOTS,
        outer: 'drive-9111',
        bottom: 'drive-8768',
        shoes: 'drive-9040',
      },
      styling: {},
      fit: 'slim',
      createdAt: '2026-12-04T00:00:01.000Z',
    },
  ],
};

function normalizeOwnerState(
  base: OwnerOverlayState,
  incoming?: Partial<OwnerOverlayState>,
  resetToEmptyAvatar?: boolean,
  stripSuggestedTrips?: boolean,
  seedStartersForOwner?: OwnerId,
): OwnerOverlayState {
  const merged = { ...base, ...(incoming ?? {}) };
  merged.archivedIds = Array.isArray(merged.archivedIds) ? merged.archivedIds : [];
  merged.rejectedOutfitSignatures = Array.isArray(merged.rejectedOutfitSignatures)
    ? Array.from(new Set(merged.rejectedOutfitSignatures))
    : [];
  merged.slotStyling = merged.slotStyling && typeof merged.slotStyling === 'object' ? merged.slotStyling : {};
  merged.glassesOn = Boolean(merged.glassesOn);
  merged.interviewSessions = Array.isArray(merged.interviewSessions) ? merged.interviewSessions : [];

  let rawTrips = Array.isArray(merged.trips) ? merged.trips : [];
  if (stripSuggestedTrips) {
    rawTrips = rawTrips.filter((t) => !SUGGESTED_TRIP_IDS.has(t.id));
  }
  merged.trips =
    rawTrips.length > 0
      ? rawTrips.map((t) => ({
          ...t,
          outfitsNeeded: Math.max(1, t.outfitsNeeded ?? (t.nights ?? 3) + 1),
          outfits: Array.isArray(t.outfits) ? t.outfits : [],
          itemIds: Array.from(new Set(Array.isArray(t.itemIds) ? t.itemIds : [])),
          packedIds: Array.isArray(t.packedIds) ? t.packedIds : [],
        }))
      : base.trips;
  merged.savedOutfits = Array.isArray(merged.savedOutfits)
    ? merged.savedOutfits.map((o) => ({
        ...o,
        occasion: o.occasion ?? 'Weekend',
      }))
    : [];

  if (seedStartersForOwner) {
    const deletedSet = new Set(merged.deletedOutfitIds ?? []);
    const existingIds = new Set(merged.savedOutfits.map((o) => o.id));
    const toAdd = DEFAULT_STARTER_OUTFITS[seedStartersForOwner].filter(
      (st) => !deletedSet.has(st.id) && !existingIds.has(st.id),
    );
    if (toAdd.length > 0) {
      merged.savedOutfits = [...merged.savedOutfits, ...toAdd];
    }
  }

  if (resetToEmptyAvatar) {
    merged.activeSlots = { ...EMPTY_ACTIVE_SLOTS };
  } else {
    merged.activeSlots = { ...EMPTY_ACTIVE_SLOTS, ...(merged.activeSlots ?? {}) };
  }
  return merged;
}

export function loadSyncOverlay(): PersistentAppOverlay {
  const robbieBase = emptyOwnerOverlay(
    { ...EMPTY_ACTIVE_SLOTS },
    [
      {
        id: 'suitcase-default',
        name: 'My Suitcase',
        nights: 3,
        outfitsNeeded: 4,
        outfits: [],
        itemIds: [],
        packedIds: [],
        createdAt: '2026-11-28T00:00:00.000Z',
      },
    ],
  );
  robbieBase.savedOutfits = [...DEFAULT_STARTER_OUTFITS.robbie];
  robbieBase.fit = 'slim';

  const briarBase = emptyOwnerOverlay(
    { ...EMPTY_ACTIVE_SLOTS },
    [
      {
        id: 'briar-suitcase-default',
        name: 'My Suitcase',
        nights: 3,
        outfitsNeeded: 4,
        outfits: [],
        itemIds: [],
        packedIds: [],
        createdAt: '2026-11-28T00:00:00.000Z',
      },
    ],
  );
  briarBase.savedOutfits = [...DEFAULT_STARTER_OUTFITS.briar];

  const fallback: PersistentAppOverlay = {
    schemaVersion: 1,
    headOnMigratedV8: true,
    tripsCleanedV9: true,
    outfitBuilderFirstV10: true,
    emptyAvatarDefaultV11: true,
    starterOutfitsSeededV12: true,
    activeOwner: 'robbie',
    activeView: 'tryon',
    privacyBlur: localStorage.getItem('vc_privacy_blur') === '1',
    darkMode: localStorage.getItem('vc_dark_mode') === '1',
    updatedAt: new Date().toISOString(),
    owners: {
      robbie: robbieBase,
      briar: briarBase,
    },
  };

  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistentAppOverlay>;
    const rawValidView =
      parsed.activeView === 'closet' ||
      parsed.activeView === 'tryon' ||
      parsed.activeView === 'colors' ||
      parsed.activeView === 'trips' ||
      parsed.activeView === 'upload' ||
      parsed.activeView === 'inbox'
        ? parsed.activeView
        : 'tryon';
    const validView = !parsed.outfitBuilderFirstV10 ? 'tryon' : rawValidView;
    const shouldResetAvatar = !parsed.emptyAvatarDefaultV11;
    const shouldStripSuggested = !parsed.tripsCleanedV9;
    const shouldSeedStarters = !parsed.starterOutfitsSeededV12;
    return {
      ...fallback,
      ...parsed,
      headOnMigratedV8: true,
      tripsCleanedV9: true,
      outfitBuilderFirstV10: true,
      emptyAvatarDefaultV11: true,
      starterOutfitsSeededV12: true,
      activeView: validView,
      owners: {
        robbie: normalizeOwnerState(
          fallback.owners.robbie,
          parsed.owners?.robbie,
          shouldResetAvatar,
          shouldStripSuggested,
          shouldSeedStarters ? 'robbie' : undefined,
        ),
        briar: normalizeOwnerState(
          fallback.owners.briar,
          parsed.owners?.briar,
          shouldResetAvatar,
          shouldStripSuggested,
          shouldSeedStarters ? 'briar' : undefined,
        ),
      },
    };
  } catch {
    return fallback;
  }
}

export function saveSyncOverlay(next: PersistentAppOverlay): void {
  try {
    const stamped: PersistentAppOverlay = {
      ...next,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(LS_KEY, JSON.stringify(stamped));
  } catch {
    // ignore storage quota errors; IndexedDB backs up large items
  }
}

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadIdbValue<T>(key: string): Promise<T | null> {
  try {
    const db = await openMediaDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const r = tx.objectStore(IDB_STORE).get(key);
      r.onsuccess = () => resolve((r.result as T | undefined) ?? null);
      r.onerror = () => reject(r.error);
    });
  } catch {
    return null;
  }
}

export async function saveIdbValue<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore IDB unavailable
  }
}

export async function loadOwnerAddedItems(owner: OwnerId): Promise<ClosetItem[]> {
  const res = await loadIdbValue<ClosetItem[]>(`added_items_${owner}`);
  return Array.isArray(res) ? res : [];
}

export async function saveOwnerAddedItems(owner: OwnerId, items: ClosetItem[]): Promise<void> {
  await saveIdbValue(`added_items_${owner}`, items);
}

/**
 * Applies durable user patches & deletions onto base catalog items so edits
 * survive reloads AND future catalog/image updates.
 */
function normalizeLegacyCategory(item: ClosetItem): ClosetItem {
  const rawCat = item.category as string;
  if (rawCat !== 'Golf & Athletic') return item;
  const txt = `${item.subcategory ?? ''} ${item.name ?? ''}`.toLowerCase();
  const nextCat =
    txt.includes('short') ||
    txt.includes('trunk') ||
    txt.includes('swim') ||
    txt.includes('pant') ||
    txt.includes('trouser') ||
    txt.includes('chino')
      ? 'Bottoms'
      : txt.includes('quarter') || txt.includes('sweater') || txt.includes('hoodie')
        ? 'Sweaters & Knits'
        : txt.includes('jacket') || txt.includes('vest') || txt.includes('coat')
          ? 'Outerwear'
          : txt.includes('shoe') || txt.includes('sneaker')
            ? 'Shoes'
            : txt.includes('hat') || txt.includes('cap') || txt.includes('belt')
              ? 'Accessories'
              : 'Tops';
  return {
    ...item,
    category: nextCat,
    subcategory: item.subcategory === 'Golf Polo' ? 'Polo Shirt' : item.subcategory,
  };
}

export function mergeItemsWithOverlay(
  baseItems: ClosetItem[],
  addedItems: ClosetItem[],
  ownerState: OwnerOverlayState,
): ClosetItem[] {
  const delSet = new Set(ownerState.deletedIds);
  const baseIds = new Set(baseItems.map((b) => b.id));
  const uniqueAdded = addedItems
    .filter((a) => !delSet.has(a.id) && !baseIds.has(a.id))
    .map((a) =>
      normalizeLegacyCategory(
        ownerState.itemPatches[a.id] ? { ...a, ...ownerState.itemPatches[a.id] } : a,
      ),
    );

  const patchedBase = baseItems
    .filter((b) => !delSet.has(b.id))
    .map((b) =>
      normalizeLegacyCategory(
        ownerState.itemPatches[b.id] ? { ...b, ...ownerState.itemPatches[b.id] } : b,
      ),
    );

  return [...uniqueAdded, ...patchedBase];
}
