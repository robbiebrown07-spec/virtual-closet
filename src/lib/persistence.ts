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
}

export interface TripDailyForecast {
  date: string;
  highC: number;
  lowC: number;
  condition: 'sunny' | 'partly-cloudy' | 'cloudy' | 'rain' | 'snow';
  label: string;
}

export interface TripPlannedOutfit {
  id: string;
  label: string;
  itemIds: string[];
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
  outfits?: TripPlannedOutfit[];
  itemIds: string[];
  packedIds: string[];
  createdAt: string;
}

export interface OwnerOverlayState {
  itemPatches: Record<string, Partial<ClosetItem>>;
  deletedIds: string[];
  archivedIds: string[];
  emailStatuses: Record<string, EmailApprovalStatus>;
  savedOutfits: SavedOutfit[];
  trips: PackingTrip[];
  paletteOverride: OwnerColorPalette | null;
  activeSlots: Record<string, string | null>;
  fit: 'slim' | 'tailored' | 'relaxed';
  notes: string;
}

export interface PersistentAppOverlay {
  schemaVersion: 1;
  headOnMigratedV8?: boolean;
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
  migrateOldDefaultSlots?: boolean,
): OwnerOverlayState {
  const merged = { ...base, ...(incoming ?? {}) };
  merged.archivedIds = Array.isArray(merged.archivedIds) ? merged.archivedIds : [];
  merged.trips =
    Array.isArray(merged.trips) && merged.trips.length > 0
      ? merged.trips.map((t) => ({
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
  if (migrateOldDefaultSlots) {
    const s = merged.activeSlots ?? {};
    const wasOldV4Default = s.top === 'drive-8763' && s.outer === 'drive-9109' && !s.bottom;
    const wasOldV6Default = s.top === 'drive-8898' && s.bottom === 'drive-8771';
    if (wasOldV4Default || wasOldV6Default) {
      merged.activeSlots = { ...base.activeSlots };
    }
  }
  return merged;
}

export function loadSyncOverlay(): PersistentAppOverlay {
  const fallback: PersistentAppOverlay = {
    schemaVersion: 1,
    headOnMigratedV8: true,
    activeOwner: 'robbie',
    activeView: 'closet',
    privacyBlur: localStorage.getItem('vc_privacy_blur') === '1',
    darkMode: localStorage.getItem('vc_dark_mode') === '1',
    updatedAt: new Date().toISOString(),
    owners: {
      robbie: emptyOwnerOverlay(
        {
          top: 'drive-8763',
          outer: null,
          bottom: 'drive-8840',
          shoes: 'drive-9040',
          eyewear: null,
          belt: null,
          watch: 'drive-8772',
          neckwear: null,
          hat: null,
        },
        [
          {
            id: 'trip-bellport',
            name: 'Bellport Weekend',
            nights: 3,
            outfitsNeeded: 4,
            location: 'Bellport, NY',
            outfits: [
              {
                id: 'to-1',
                label: 'Outfit 1 · Friday Arrival',
                itemIds: ['drive-8763', 'drive-8840', 'drive-9040'],
              },
              {
                id: 'to-2',
                label: 'Outfit 2 · Saturday Dinner',
                itemIds: ['drive-9109', 'drive-8840', 'drive-8778'],
              },
            ],
            itemIds: ['drive-9109', 'drive-8763', 'drive-9112', 'drive-8840', 'drive-9040', 'drive-8778'],
            packedIds: ['drive-9109'],
            createdAt: '2026-11-28T00:00:00.000Z',
          },
          {
            id: 'trip-golf',
            name: 'Golf Weekend',
            nights: 2,
            outfitsNeeded: 3,
            itemIds: ['drive-8763', 'drive-8770', 'drive-9040', 'drive-9110'],
            packedIds: [],
            createdAt: '2026-11-28T00:00:00.000Z',
          },
          {
            id: 'trip-work',
            name: 'Business Trip',
            nights: 3,
            outfitsNeeded: 3,
            itemIds: ['drive-8877', 'drive-8898', 'drive-8769', 'drive-9107', 'drive-8942'],
            packedIds: [],
            createdAt: '2026-11-28T00:00:00.000Z',
          },
        ],
      ),
      briar: emptyOwnerOverlay(
        {
          top: null,
          outer: null,
          bottom: null,
          shoes: null,
          eyewear: null,
          belt: null,
          watch: null,
          neckwear: null,
          hat: null,
        },
        [
          {
            id: 'briar-trip-bellport',
            name: 'Bellport Weekend',
            nights: 3,
            itemIds: ['briar-sample-1', 'briar-sample-2'],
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
    const validView =
      parsed.activeView === 'closet' ||
      parsed.activeView === 'tryon' ||
      parsed.activeView === 'colors' ||
      parsed.activeView === 'trips' ||
      parsed.activeView === 'upload' ||
      parsed.activeView === 'inbox'
        ? parsed.activeView
        : 'closet';
    const shouldMigrateSlots = !parsed.headOnMigratedV8;
    return {
      ...fallback,
      ...parsed,
      headOnMigratedV8: true,
      activeView: validView,
      owners: {
        robbie: normalizeOwnerState(
          fallback.owners.robbie,
          parsed.owners?.robbie,
          shouldMigrateSlots,
        ),
        briar: normalizeOwnerState(fallback.owners.briar, parsed.owners?.briar, false),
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
export function mergeItemsWithOverlay(
  baseItems: ClosetItem[],
  addedItems: ClosetItem[],
  ownerState: OwnerOverlayState,
): ClosetItem[] {
  const delSet = new Set(ownerState.deletedIds);
  const baseIds = new Set(baseItems.map((b) => b.id));
  const uniqueAdded = addedItems
    .filter((a) => !delSet.has(a.id) && !baseIds.has(a.id))
    .map((a) => (ownerState.itemPatches[a.id] ? { ...a, ...ownerState.itemPatches[a.id] } : a));

  const patchedBase = baseItems
    .filter((b) => !delSet.has(b.id))
    .map((b) => (ownerState.itemPatches[b.id] ? { ...b, ...ownerState.itemPatches[b.id] } : b));

  return [...uniqueAdded, ...patchedBase];
}
