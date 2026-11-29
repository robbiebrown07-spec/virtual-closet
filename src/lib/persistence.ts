import type { ClosetItem, EmailApprovalStatus, OwnerId, PrimaryView } from '../types';
import type { OwnerColorPalette } from './best-colors';

export type OutfitOccasion = 'Work' | 'Weekend' | 'Golf' | 'Date Night' | 'Bellport';

export interface SavedOutfit {
  id: string;
  name: string;
  occasion: OutfitOccasion;
  slots: Record<string, string | null>;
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

export interface TripPlannedOutfit {
  id: string;
  label: string;
  itemIds: string[];
  note?: string;
}

export interface PackingTrip {
  id: string;
  name: string;
  nights: number;
  outfitsNeeded?: number;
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
    fit: 'tailored',
    notes: '',
  };
}

function normalizeOwnerState(
  base: OwnerOverlayState,
  incoming?: Partial<OwnerOverlayState>,
  resetToEmptyAvatar?: boolean,
  stripSuggestedTrips?: boolean,
): OwnerOverlayState {
  const merged = { ...base, ...(incoming ?? {}) };
  merged.archivedIds = Array.isArray(merged.archivedIds) ? merged.archivedIds : [];
  merged.rejectedOutfitSignatures = Array.isArray(merged.rejectedOutfitSignatures)
    ? Array.from(new Set(merged.rejectedOutfitSignatures))
    : [];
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
  if (resetToEmptyAvatar) {
    merged.activeSlots = { ...EMPTY_ACTIVE_SLOTS };
  } else {
    merged.activeSlots = { ...EMPTY_ACTIVE_SLOTS, ...(merged.activeSlots ?? {}) };
  }
  return merged;
}

export function loadSyncOverlay(): PersistentAppOverlay {
  const fallback: PersistentAppOverlay = {
    schemaVersion: 1,
    headOnMigratedV8: true,
    tripsCleanedV9: true,
    outfitBuilderFirstV10: true,
    emptyAvatarDefaultV11: true,
    activeOwner: 'robbie',
    activeView: 'tryon',
    privacyBlur: localStorage.getItem('vc_privacy_blur') === '1',
    darkMode: localStorage.getItem('vc_dark_mode') === '1',
    updatedAt: new Date().toISOString(),
    owners: {
      robbie: emptyOwnerOverlay(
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
      ),
      briar: emptyOwnerOverlay(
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
      ),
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
    return {
      ...fallback,
      ...parsed,
      headOnMigratedV8: true,
      tripsCleanedV9: true,
      outfitBuilderFirstV10: true,
      emptyAvatarDefaultV11: true,
      activeView: validView,
      owners: {
        robbie: normalizeOwnerState(
          fallback.owners.robbie,
          parsed.owners?.robbie,
          shouldResetAvatar,
          shouldStripSuggested,
        ),
        briar: normalizeOwnerState(
          fallback.owners.briar,
          parsed.owners?.briar,
          shouldResetAvatar,
          shouldStripSuggested,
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

export async function loadOwnerAddedItems(owner: OwnerId): Promise<ClosetItem[]> {
  try {
    const db = await openMediaDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const r = tx.objectStore(IDB_STORE).get(`added_items_${owner}`);
      r.onsuccess = () => resolve(Array.isArray(r.result) ? (r.result as ClosetItem[]) : []);
      r.onerror = () => reject(r.error);
    });
  } catch {
    return [];
  }
}

export async function saveOwnerAddedItems(owner: OwnerId, items: ClosetItem[]): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(items, `added_items_${owner}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore IDB unavailable
  }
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
