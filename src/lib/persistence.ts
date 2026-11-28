import type { ClosetItem, EmailApprovalStatus, OwnerId, PrimaryView } from '../types';
import type { OwnerColorPalette } from './best-colors';

export interface SavedOutfit {
  id: string;
  name: string;
  slots: Record<string, string | null>;
  fit: 'slim' | 'tailored' | 'relaxed';
  createdAt: string;
}

export interface OwnerOverlayState {
  itemPatches: Record<string, Partial<ClosetItem>>;
  deletedIds: string[];
  emailStatuses: Record<string, EmailApprovalStatus>;
  savedOutfits: SavedOutfit[];
  paletteOverride: OwnerColorPalette | null;
  activeSlots: Record<string, string | null>;
  fit: 'slim' | 'tailored' | 'relaxed';
  notes: string;
}

export interface PersistentAppOverlay {
  schemaVersion: 1;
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

function emptyOwnerOverlay(defaultSlots: Record<string, string | null>): OwnerOverlayState {
  return {
    itemPatches: {},
    deletedIds: [],
    emailStatuses: {},
    savedOutfits: [],
    paletteOverride: null,
    activeSlots: defaultSlots,
    fit: 'tailored',
    notes: '',
  };
}

export function loadSyncOverlay(): PersistentAppOverlay {
  const fallback: PersistentAppOverlay = {
    schemaVersion: 1,
    activeOwner: 'robbie',
    activeView: 'closet',
    privacyBlur: localStorage.getItem('vc_privacy_blur') === '1',
    darkMode: localStorage.getItem('vc_dark_mode') === '1',
    updatedAt: new Date().toISOString(),
    owners: {
      robbie: emptyOwnerOverlay({
        top: 'drive-8763',
        outer: 'drive-9109',
        bottom: null,
        neckwear: null,
        shoes: null,
      }),
      briar: emptyOwnerOverlay({
        top: null,
        outer: null,
        bottom: null,
        neckwear: null,
        shoes: null,
      }),
    },
  };

  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistentAppOverlay>;
    return {
      ...fallback,
      ...parsed,
      owners: {
        robbie: { ...fallback.owners.robbie, ...(parsed.owners?.robbie ?? {}) },
        briar: { ...fallback.owners.briar, ...(parsed.owners?.briar ?? {}) },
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
