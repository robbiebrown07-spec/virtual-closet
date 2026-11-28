import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type {
  ApiHealthStatus,
  ClosetItem,
  ClosetStoreData,
  ClothingCategory,
  OwnerId,
  PrimaryView,
} from './types';
import {
  approveEmailCandidates,
  createManualItem,
  deleteClosetItem,
  fetchBootstrap,
  importStoreBackup,
  parseForwardedEmailText,
  regenerateItemFlatLay,
  saveGeminiApiKey,
  saveStoreMeta,
  setEmailCandidatesStatus,
  triggerGmailScan,
  updateClosetItem,
} from './lib/api';
import { classifyTryOnSlot, getDefaultPalette, type OwnerColorPalette } from './lib/best-colors';
import {
  loadOwnerAddedItems,
  loadSyncOverlay,
  mergeItemsWithOverlay,
  saveOwnerAddedItems,
  saveSyncOverlay,
  type OutfitOccasion,
  type PersistentAppOverlay,
} from './lib/persistence';
import { LoadingMark } from './components/AppMark';
import { TopBar } from './components/TopBar';
import { ClosetCatalogView } from './components/ClosetCatalogView';
import { UploadStudioView } from './components/UploadStudioView';
import { EmailApprovalsView } from './components/EmailApprovalsView';
import { PackingTripsView } from './components/PackingTripsView';
import { ItemDetailDrawer } from './components/ItemDetailDrawer';
import { CornerDock } from './components/CornerDock';
import { SettingsDrawer } from './components/SettingsDrawer';
import { TryOn3DView } from './components/TryOn3DView';
import { BestColorsView } from './components/BestColorsView';
import { ImageLightboxModal, type LightboxImageTarget } from './components/ImageLightboxModal';
import { InstallAppModal, type BeforeInstallPromptEvent } from './components/InstallAppModal';
import { GeminiStylistBar } from './components/GeminiStylistBar';

const BRIAR_SAMPLE_ITEMS: ClosetItem[] = [
  {
    id: 'briar-sample-1',
    name: 'Celadon Cashmere Crewneck',
    category: 'Sweaters & Knits',
    subcategory: 'Crewneck Sweater',
    color: 'Celadon Sage',
    colorFamily: 'Green / Olive',
    colorHex: '#8fa696',
    pattern: 'Solid',
    designer: 'Jenni Kayne',
    size: 'S',
    material: '100% Cashmere',
    flatLayUrl: '',
    flatLayMode: 'vector-silhouette',
    source: 'seed-sample',
    isSample: true,
    createdAt: '2026-11-28T00:00:00.000Z',
    updatedAt: '2026-11-28T00:00:00.000Z',
  },
  {
    id: 'briar-sample-2',
    name: 'Tailored Wide-Leg Linen Trouser',
    category: 'Bottoms',
    subcategory: 'Trousers',
    color: 'Warm Sand',
    colorFamily: 'Brown / Tan',
    colorHex: '#d8cbb8',
    pattern: 'Solid',
    designer: 'Sézane',
    size: '4',
    material: '100% European Flax Linen',
    flatLayUrl: '',
    flatLayMode: 'vector-silhouette',
    source: 'seed-sample',
    isSample: true,
    createdAt: '2026-11-28T00:00:00.000Z',
    updatedAt: '2026-11-28T00:00:00.000Z',
  },
];

function readUrlState(fallbackOverlay: PersistentAppOverlay): {
  owner: OwnerId;
  view: PrimaryView;
  category: 'All' | ClothingCategory;
  q: string;
  itemId: string | null;
} {
  const params = new URLSearchParams(window.location.search);
  const o = params.get('owner');
  const owner: OwnerId = o === 'briar' || o === 'robbie' ? o : fallbackOverlay.activeOwner;
  const v = params.get('view');
  const view: PrimaryView =
    v === 'tryon' ||
    v === 'colors' ||
    v === 'trips' ||
    v === 'upload' ||
    v === 'inbox' ||
    v === 'closet'
      ? v
      : fallbackOverlay.activeView;
  const rawCat = params.get('cat');
  const category =
    rawCat === 'Golf & Athletic'
      ? 'All'
      : ((rawCat as 'All' | ClothingCategory | null) ?? 'All');
  const q = params.get('q') ?? '';
  const itemId = params.get('item');
  return { owner, view, category, q, itemId };
}

export const App: React.FC = () => {
  const initialOverlay = useMemo(() => loadSyncOverlay(), []);
  const initialUrl = useMemo(() => readUrlState(initialOverlay), [initialOverlay]);

  const [loading, setLoading] = useState(true);
  const [overlay, setOverlay] = useState<PersistentAppOverlay>({
    ...initialOverlay,
    activeOwner: initialUrl.owner,
    activeView: initialUrl.view,
  });
  const [addedByOwner, setAddedByOwner] = useState<Record<OwnerId, ClosetItem[]>>({
    robbie: [],
    briar: [],
  });
  const [savedPulse, setSavedPulse] = useState(false);

  const [store, setStore] = useState<ClosetStoreData>({
    schemaVersion: 1,
    items: [],
    emailCandidates: [],
    copyOverrides: {},
    scratchpadNotes: '',
  });
  const [seedItems, setSeedItems] = useState<ClosetItem[]>([]);
  const [health, setHealth] = useState<ApiHealthStatus | null>(null);

  const [activeCategory, setActiveCategory] = useState<'All' | ClothingCategory>(
    initialUrl.category,
  );
  const [searchQuery, setSearchQuery] = useState(initialUrl.q);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(initialUrl.itemId);
  const [zoomTarget, setZoomTarget] = useState<LightboxImageTarget | null>(null);

  const [editMode, setEditMode] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalonePwa, setIsStandalonePwa] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as { standalone?: boolean }).standalone === true
    );
  });
  const [peekOriginals, setPeekOriginals] = useState(false);
  const [showSamplesWhenNonEmpty, setShowSamplesWhenNonEmpty] = useState(false);
  const [geminiOpenSignal, setGeminiOpenSignal] = useState(0);
  const [geminiQueuedPrompt, setGeminiQueuedPrompt] = useState<{ id: number; text: string } | null>(
    null,
  );

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsStandalonePwa(true);
      setDeferredInstallPrompt(null);
      setInstallModalOpen(false);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  const triggerSavedIndicator = useCallback(() => {
    setSavedPulse(true);
    if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => setSavedPulse(false), 1800);
  }, []);

  const updateOverlay = useCallback(
    (updater: (prev: PersistentAppOverlay) => PersistentAppOverlay) => {
      setOverlay((prev) => {
        const next = updater(prev);
        saveSyncOverlay(next);
        return next;
      });
      triggerSavedIndicator();
    },
    [triggerSavedIndicator],
  );

  useEffect(() => {
    void Promise.all([
      fetchBootstrap().catch(() => null),
      loadOwnerAddedItems('robbie'),
      loadOwnerAddedItems('briar'),
    ])
      .then(([res, robbieAdded, briarAdded]) => {
        if (res) {
          setStore(res.store);
          setSeedItems(res.seedItems);
          setHealth(res.health);
        }
        setAddedByOwner({ robbie: robbieAdded, briar: briarAdded });
      })
      .finally(() => setLoading(false));
  }, []);

  const activeOwner = overlay.activeOwner;
  const activeView = overlay.activeView;
  const privacyBlur = overlay.privacyBlur;
  const darkMode = overlay.darkMode;
  const ownerState = overlay.owners[activeOwner];

  const setActiveView = useCallback(
    (view: PrimaryView) => {
      updateOverlay((prev) => ({ ...prev, activeView: view }));
    },
    [updateOverlay],
  );

  const setActiveOwner = useCallback(
    (owner: OwnerId) => {
      setSelectedItemId(null);
      setActiveCategory('All');
      updateOverlay((prev) => ({ ...prev, activeOwner: owner }));
    },
    [updateOverlay],
  );

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
    localStorage.setItem('vc_dark_mode', darkMode ? '1' : '0');
  }, [darkMode]);

  useEffect(() => {
    document.documentElement.setAttribute('data-privacy', privacyBlur ? 'blur' : 'clear');
    localStorage.setItem('vc_privacy_blur', privacyBlur ? '1' : '0');
  }, [privacyBlur]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (activeOwner !== 'robbie') params.set('owner', activeOwner);
    if (activeView !== 'tryon') params.set('view', activeView);
    if (activeCategory !== 'All') params.set('cat', activeCategory);
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (selectedItemId) params.set('item', selectedItemId);
    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, '', nextUrl);
  }, [activeOwner, activeView, activeCategory, searchQuery, selectedItemId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setGeminiOpenSignal((s) => s + 1);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (!inInput && e.key === '/' && !zoomTarget) {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setTimeout(() => searchInputRef.current?.focus(), 20);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zoomTarget]);

  const mergedOwnerItems = useMemo(() => {
    const base = activeOwner === 'robbie' ? store.items : [];
    return mergeItemsWithOverlay(base, addedByOwner[activeOwner], ownerState);
  }, [activeOwner, store.items, addedByOwner, ownerState]);

  const usingSampleData = mergedOwnerItems.length === 0 || showSamplesWhenNonEmpty;

  const displayedItems = useMemo(() => {
    const samples = activeOwner === 'briar' ? BRIAR_SAMPLE_ITEMS : seedItems;
    const raw =
      mergedOwnerItems.length === 0
        ? samples
        : showSamplesWhenNonEmpty
          ? [...mergedOwnerItems, ...samples]
          : mergedOwnerItems;
    const archSet = new Set(ownerState.archivedIds);
    return raw.map((it) => (archSet.has(it.id) ? { ...it, archived: true } : it));
  }, [activeOwner, mergedOwnerItems, seedItems, showSamplesWhenNonEmpty, ownerState.archivedIds]);

  const activePalette: OwnerColorPalette = useMemo(
    () => ownerState.paletteOverride ?? getDefaultPalette(activeOwner),
    [ownerState.paletteOverride, activeOwner],
  );

  const effectiveEmails = useMemo(
    () =>
      store.emailCandidates.map((c) =>
        ownerState.emailStatuses[c.id] ? { ...c, status: ownerState.emailStatuses[c.id] } : c,
      ),
    [store.emailCandidates, ownerState.emailStatuses],
  );

  const pendingEmails = useMemo(
    () => effectiveEmails.filter((c) => c.status === 'pending'),
    [effectiveEmails],
  );
  const flaggedReturnsCount = useMemo(
    () => pendingEmails.filter((c) => c.returnDetected).length,
    [pendingEmails],
  );

  const selectedItem = useMemo(
    () => displayedItems.find((i) => i.id === selectedItemId) ?? null,
    [displayedItems, selectedItemId],
  );

  const selectedIdx = useMemo(
    () => (selectedItem ? displayedItems.findIndex((i) => i.id === selectedItem.id) : -1),
    [displayedItems, selectedItem],
  );

  const handleSaveCopyOverride = useCallback(
    (key: string, val: string | null) => {
      const scopedKey = `${activeOwner}.${key}`;
      const nextOverrides = { ...store.copyOverrides };
      if (val === null) delete nextOverrides[scopedKey];
      else nextOverrides[scopedKey] = val;
      setStore((prev) => ({ ...prev, copyOverrides: nextOverrides }));
      void saveStoreMeta({ copyOverrides: nextOverrides });
      triggerSavedIndicator();
    },
    [activeOwner, store.copyOverrides, triggerSavedIndicator],
  );

  const handleItemCreated = useCallback(
    (item: ClosetItem, nextHealth: ApiHealthStatus) => {
      if (activeOwner === 'robbie') {
        setStore((prev) => ({
          ...prev,
          items: [item, ...prev.items.filter((x) => x.id !== item.id)],
        }));
      }
      setAddedByOwner((prev) => {
        const nextList = [item, ...prev[activeOwner].filter((x) => x.id !== item.id)];
        void saveOwnerAddedItems(activeOwner, nextList);
        return { ...prev, [activeOwner]: nextList };
      });
      setHealth(nextHealth);
      triggerSavedIndicator();
    },
    [activeOwner, triggerSavedIndicator],
  );

  const handleUpdateItem = useCallback(
    async (
      id: string,
      patch: Partial<ClosetItem> & { newPhotoDataUrl?: string; newLabelPhotoDataUrl?: string },
    ) => {
      updateOverlay((prev) => ({
        ...prev,
        owners: {
          ...prev.owners,
          [activeOwner]: {
            ...prev.owners[activeOwner],
            itemPatches: {
              ...prev.owners[activeOwner].itemPatches,
              [id]: {
                ...(prev.owners[activeOwner].itemPatches[id] ?? {}),
                ...patch,
                updatedAt: new Date().toISOString(),
              },
            },
          },
        },
      }));

      if (activeOwner === 'robbie') {
        try {
          const { item } = await updateClosetItem(id, patch);
          setStore((prev) => ({
            ...prev,
            items: prev.items.some((x) => x.id === item.id)
              ? prev.items.map((x) => (x.id === item.id ? item : x))
              : [item, ...prev.items],
          }));
        } catch {
          // local overlay already persisted
        }
      }
    },
    [activeOwner, updateOverlay],
  );

  const handleToggleArchive = useCallback(
    (id: string) => {
      updateOverlay((prev) => {
        const curr = prev.owners[activeOwner].archivedIds;
        const nextArch = curr.includes(id) ? curr.filter((x) => x !== id) : [...curr, id];
        return {
          ...prev,
          owners: {
            ...prev.owners,
            [activeOwner]: {
              ...prev.owners[activeOwner],
              archivedIds: nextArch,
            },
          },
        };
      });
    },
    [activeOwner, updateOverlay],
  );

  const handleRegenerateItem = useCallback(async (id: string) => {
    const { item, health: nextHealth } = await regenerateItemFlatLay(id);
    setStore((prev) => ({
      ...prev,
      items: prev.items.map((x) => (x.id === item.id ? item : x)),
    }));
    setHealth(nextHealth);
  }, []);

  const handleDeleteItem = useCallback(
    async (id: string) => {
      updateOverlay((prev) => ({
        ...prev,
        owners: {
          ...prev.owners,
          [activeOwner]: {
            ...prev.owners[activeOwner],
            deletedIds: Array.from(new Set([...prev.owners[activeOwner].deletedIds, id])),
          },
        },
      }));
      if (activeOwner === 'robbie') {
        await deleteClosetItem(id).catch(() => null);
        setStore((prev) => ({
          ...prev,
          items: prev.items.filter((x) => x.id !== id),
        }));
      }
    },
    [activeOwner, updateOverlay],
  );

  const handleQuickAddManual = useCallback(async () => {
    const fallbackItem: ClosetItem = {
      id: `${activeOwner}-manual-${Date.now()}`,
      name: 'New Wardrobe Piece',
      category: activeCategory === 'All' ? 'Tops' : activeCategory,
      subcategory: 'Shirt',
      color: 'Navy',
      colorFamily: 'Navy',
      colorHex: '#1b2a40',
      pattern: 'Solid',
      designer: 'Unknown',
      size: activeOwner === 'briar' ? 'S' : 'M',
      material: '100% Cotton',
      flatLayUrl: '',
      flatLayMode: 'vector-silhouette',
      source: 'manual',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    if (activeOwner === 'robbie') {
      try {
        const { item } = await createManualItem({
          name: fallbackItem.name,
          category: fallbackItem.category,
          subcategory: fallbackItem.subcategory,
          color: fallbackItem.color,
          pattern: fallbackItem.pattern,
          designer: fallbackItem.designer,
          size: fallbackItem.size,
          material: fallbackItem.material,
        });
        setStore((prev) => ({ ...prev, items: [item, ...prev.items] }));
        setSelectedItemId(item.id);
        return;
      } catch {
        // fallback to local added item
      }
    }

    setAddedByOwner((prev) => {
      const next = [fallbackItem, ...prev[activeOwner]];
      void saveOwnerAddedItems(activeOwner, next);
      return { ...prev, [activeOwner]: next };
    });
    setSelectedItemId(fallbackItem.id);
    triggerSavedIndicator();
  }, [activeOwner, activeCategory, triggerSavedIndicator]);

  const handleTryOnItem = useCallback(
    (item: ClosetItem) => {
      const slot = classifyTryOnSlot(item);
      if (!slot) return;
      updateOverlay((prev) => {
        const curId = prev.owners[activeOwner].activeSlots[slot];
        return {
          ...prev,
          activeView: 'tryon',
          owners: {
            ...prev.owners,
            [activeOwner]: {
              ...prev.owners[activeOwner],
              activeSlots: {
                ...prev.owners[activeOwner].activeSlots,
                [slot]: curId === item.id ? null : item.id,
              },
            },
          },
        };
      });
    },
    [activeOwner, updateOverlay],
  );

  const handleRejectOutfitSignature = useCallback(
    (signature: string) => {
      if (!signature) return;
      updateOverlay((prev) => ({
        ...prev,
        owners: {
          ...prev.owners,
          [activeOwner]: {
            ...prev.owners[activeOwner],
            rejectedOutfitSignatures: Array.from(
              new Set([...prev.owners[activeOwner].rejectedOutfitSignatures, signature]),
            ),
          },
        },
      }));
    },
    [activeOwner, updateOverlay],
  );

  return (
    <>
      <TopBar
        activeOwner={activeOwner}
        onSelectOwner={setActiveOwner}
        activeView={activeView}
        onSelectView={setActiveView}
        pendingEmailsCount={pendingEmails.length}
        editMode={editMode}
        onToggleEditMode={() => setEditMode((v) => !v)}
        onOpenSettings={() => setSettingsOpen(true)}
        onAddClothing={() => setActiveView('upload')}
        showInstallButton={!isStandalonePwa}
        onOpenInstallApp={() => setInstallModalOpen(true)}
        savedPulse={savedPulse}
      />

      <main className="main-content">
        <div className="container">
          {!loading && (
            <GeminiStylistBar
              owner={activeOwner}
              activeTab={activeView}
              items={displayedItems}
              palette={activePalette}
              activeSlots={ownerState.activeSlots}
              savedOutfits={ownerState.savedOutfits}
              rejectedSignatures={ownerState.rejectedOutfitSignatures}
              trips={ownerState.trips}
              searchQuery={searchQuery}
              onChangeSearchQuery={setSearchQuery}
              externalInputRef={searchInputRef}
              openSignal={geminiOpenSignal}
              queuedPrompt={geminiQueuedPrompt}
              onWearOutfitSlots={(nextSlots) =>
                updateOverlay((prev) => ({
                  ...prev,
                  activeView: 'tryon',
                  owners: {
                    ...prev.owners,
                    [activeOwner]: { ...prev.owners[activeOwner], activeSlots: { ...nextSlots } },
                  },
                }))
              }
              onSaveOutfitPackage={(name, occasion, slots) =>
                updateOverlay((prev) => ({
                  ...prev,
                  owners: {
                    ...prev.owners,
                    [activeOwner]: {
                      ...prev.owners[activeOwner],
                      savedOutfits: [
                        {
                          id: `outfit-${Date.now()}`,
                          name,
                          occasion,
                          slots: { ...slots },
                          fit: prev.owners[activeOwner].fit,
                          createdAt: new Date().toISOString(),
                        },
                        ...prev.owners[activeOwner].savedOutfits,
                      ],
                    },
                  },
                }))
              }
              onRejectOutfitSignature={handleRejectOutfitSignature}
              onAddOutfitToSuitcase={(title, itemIds) =>
                updateOverlay((prev) => {
                  const curTrips = prev.owners[activeOwner].trips;
                  const first = curTrips[0] ?? {
                    id: `suitcase-${Date.now()}`,
                    name: 'My Suitcase',
                    nights: 3,
                    outfitsNeeded: 4,
                    location: '',
                    outfits: [],
                    itemIds: [],
                    packedIds: [],
                  };
                  const mergedIds = Array.from(new Set([...first.itemIds, ...itemIds]));
                  const existingOutfits = Array.isArray(first.outfits) ? [...first.outfits] : [];
                  const emptyIdx = existingOutfits.findIndex((o) => o.itemIds.length === 0);
                  if (emptyIdx >= 0) {
                    existingOutfits[emptyIdx] = {
                      ...existingOutfits[emptyIdx],
                      label: title,
                      itemIds,
                    };
                  } else {
                    existingOutfits.push({
                      id: `to-${Date.now()}`,
                      label: title,
                      itemIds,
                    });
                  }
                  const nextOutfitsNeeded = Math.max(
                    first.outfitsNeeded ?? 4,
                    existingOutfits.length,
                  );
                  const updatedFirst = {
                    ...first,
                    itemIds: mergedIds,
                    outfits: existingOutfits,
                    outfitsNeeded: nextOutfitsNeeded,
                  };
                  return {
                    ...prev,
                    owners: {
                      ...prev.owners,
                      [activeOwner]: {
                        ...prev.owners[activeOwner],
                        trips: [updatedFirst, ...curTrips.slice(1)],
                      },
                    },
                  };
                })
              }
              onTryOnSingleItem={handleTryOnItem}
              onOpenItem={(it) => setSelectedItemId(it.id)}
            />
          )}

          {loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '64px 0' }}>
              <LoadingMark />
            </div>
          ) : activeView === 'closet' ? (
            <ClosetCatalogView
              items={displayedItems}
              palette={activePalette}
              archivedIds={ownerState.archivedIds}
              activeWornIds={Object.values(ownerState.activeSlots).filter((v): v is string =>
                Boolean(v),
              )}
              pendingEmailsCount={activeOwner === 'robbie' ? pendingEmails.length : 0}
              flaggedReturnsCount={activeOwner === 'robbie' ? flaggedReturnsCount : 0}
              searchQuery={searchQuery}
              onChangeSearch={setSearchQuery}
              searchInputRef={searchInputRef}
              activeCategory={activeCategory}
              onSelectCategory={setActiveCategory}
              peekOriginals={peekOriginals}
              editMode={editMode}
              copyOverrides={store.copyOverrides}
              onSaveCopyOverride={handleSaveCopyOverride}
              onOpenItem={(it) => setSelectedItemId(it.id)}
              onZoomImage={setZoomTarget}
              onGoUpload={() => setActiveView('upload')}
              onGoInbox={() => setActiveView('inbox')}
              onQuickAddManual={() => void handleQuickAddManual()}
              onAskStylist={(prompt) => {
                setGeminiQueuedPrompt((prev) => ({ id: (prev?.id ?? 0) + 1, text: prompt }));
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          ) : activeView === 'tryon' ? (
            <TryOn3DView
              owner={activeOwner}
              items={displayedItems}
              palette={activePalette}
              selectedSlots={ownerState.activeSlots}
              fit={ownerState.fit}
              savedOutfits={ownerState.savedOutfits}
              rejectedSignatures={ownerState.rejectedOutfitSignatures}
              onChangeSlots={(nextSlots) =>
                updateOverlay((prev) => ({
                  ...prev,
                  owners: {
                    ...prev.owners,
                    [activeOwner]: { ...prev.owners[activeOwner], activeSlots: nextSlots },
                  },
                }))
              }
              onChangeFit={(nextFit) =>
                updateOverlay((prev) => ({
                  ...prev,
                  owners: {
                    ...prev.owners,
                    [activeOwner]: { ...prev.owners[activeOwner], fit: nextFit },
                  },
                }))
              }
              onSaveOutfit={(
                name: string,
                occasion: OutfitOccasion,
                slotsOverride?: Record<string, string | null>,
              ) =>
                updateOverlay((prev) => ({
                  ...prev,
                  owners: {
                    ...prev.owners,
                    [activeOwner]: {
                      ...prev.owners[activeOwner],
                      savedOutfits: [
                        {
                          id: `outfit-${Date.now()}`,
                          name,
                          occasion,
                          slots: slotsOverride
                            ? { ...slotsOverride }
                            : prev.owners[activeOwner].activeSlots,
                          fit: prev.owners[activeOwner].fit,
                          createdAt: new Date().toISOString(),
                        },
                        ...prev.owners[activeOwner].savedOutfits,
                      ],
                    },
                  },
                }))
              }
              onRejectOutfitSignature={handleRejectOutfitSignature}
              onDeleteOutfit={(id: string) =>
                updateOverlay((prev) => ({
                  ...prev,
                  owners: {
                    ...prev.owners,
                    [activeOwner]: {
                      ...prev.owners[activeOwner],
                      savedOutfits: prev.owners[activeOwner].savedOutfits.filter((o) => o.id !== id),
                    },
                  },
                }))
              }
              onOpenItem={(it) => setSelectedItemId(it.id)}
              onZoomImage={setZoomTarget}
              onAddClothing={() => setActiveView('upload')}
            />
          ) : activeView === 'colors' ? (
            <BestColorsView
              owner={activeOwner}
              items={displayedItems}
              palette={activePalette}
              onUpdatePalette={(nextPal) =>
                updateOverlay((prev) => ({
                  ...prev,
                  owners: {
                    ...prev.owners,
                    [activeOwner]: { ...prev.owners[activeOwner], paletteOverride: nextPal },
                  },
                }))
              }
              onOpenItem={(it) => setSelectedItemId(it.id)}
              onTryOnItem={handleTryOnItem}
              onZoomImage={setZoomTarget}
            />
          ) : activeView === 'trips' ? (
            <PackingTripsView
              owner={activeOwner}
              items={displayedItems}
              palette={activePalette}
              trips={ownerState.trips}
              onChangeTrips={(nextTrips) =>
                updateOverlay((prev) => ({
                  ...prev,
                  owners: {
                    ...prev.owners,
                    [activeOwner]: { ...prev.owners[activeOwner], trips: nextTrips },
                  },
                }))
              }
              onOpenItem={(it) => setSelectedItemId(it.id)}
              onZoomImage={setZoomTarget}
              onTryOnOutfit={(outfitItemIds) => {
                const nextSlots: Record<string, string | null> = {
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
                for (const id of outfitItemIds) {
                  const found = displayedItems.find((x) => x.id === id);
                  const sl = found ? classifyTryOnSlot(found) : null;
                  if (found && sl) nextSlots[sl] = found.id;
                }
                updateOverlay((prev) => ({
                  ...prev,
                  activeView: 'tryon',
                  owners: {
                    ...prev.owners,
                    [activeOwner]: { ...prev.owners[activeOwner], activeSlots: nextSlots },
                  },
                }));
              }}
            />
          ) : activeView === 'upload' ? (
            <div>
              <button
                type="button"
                className="btn btn--sm"
                style={{ marginBottom: 16 }}
                onClick={() => setActiveView('closet')}
              >
                <ArrowLeft size={14} />
                <span>Back to Closet</span>
              </button>
              <UploadStudioView
                pendingEmails={activeOwner === 'robbie' ? pendingEmails : []}
                onItemCreated={handleItemCreated}
                onOpenItem={(it) => setSelectedItemId(it.id)}
              />
            </div>
          ) : (
            <div>
              <button
                type="button"
                className="btn btn--sm"
                style={{ marginBottom: 16 }}
                onClick={() => setActiveView('closet')}
              >
                <ArrowLeft size={14} />
                <span>Back to Closet</span>
              </button>
              <EmailApprovalsView
                candidates={activeOwner === 'robbie' ? effectiveEmails : []}
                closetItems={mergedOwnerItems}
                gmailConnected={Boolean(health?.gmailConnected)}
                lastScanSummary={store.gmailScanSummary}
                onScanGmail={async () => {
                  const res = await triggerGmailScan(65);
                  setStore(res.store);
                }}
                onApprove={async (ids, mergeIntoItemId) => {
                  updateOverlay((prev) => {
                    const nextMap = { ...prev.owners[activeOwner].emailStatuses };
                    for (const id of ids) nextMap[id] = 'approved';
                    return {
                      ...prev,
                      owners: {
                        ...prev.owners,
                        [activeOwner]: { ...prev.owners[activeOwner], emailStatuses: nextMap },
                      },
                    };
                  });
                  const res = await approveEmailCandidates(ids, mergeIntoItemId);
                  setStore(res.store);
                }}
                onSetStatus={async (ids, status) => {
                  updateOverlay((prev) => {
                    const nextMap = { ...prev.owners[activeOwner].emailStatuses };
                    for (const id of ids) nextMap[id] = status;
                    return {
                      ...prev,
                      owners: {
                        ...prev.owners,
                        [activeOwner]: { ...prev.owners[activeOwner], emailStatuses: nextMap },
                      },
                    };
                  });
                  const res = await setEmailCandidatesStatus(ids, status);
                  setStore(res.store);
                }}
                onParseForwarded={async (rawText) => {
                  const res = await parseForwardedEmailText(rawText);
                  setStore(res.store);
                }}
              />
            </div>
          )}
        </div>
      </main>

      {!loading && usingSampleData && (
        <div
          className="sample-data-pill"
          title="Sample items disappear automatically as soon as real clothing photos are added"
        >
          <span className="sample-data-pill__dot" />
          <span>Sample data</span>
        </div>
      )}

      <CornerDock
        onOpenGemini={() => {
          setGeminiOpenSignal((s) => s + 1);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        peekOriginals={peekOriginals}
        onTogglePeekOriginals={() => setPeekOriginals((v) => !v)}
        privacyBlur={privacyBlur}
        onTogglePrivacyBlur={() =>
          updateOverlay((prev) => ({ ...prev, privacyBlur: !prev.privacyBlur }))
        }
        darkMode={darkMode}
        onToggleDarkMode={() => updateOverlay((prev) => ({ ...prev, darkMode: !prev.darkMode }))}
        scratchpadNotes={ownerState.notes || store.scratchpadNotes}
        onSaveScratchpad={(notes) => {
          updateOverlay((prev) => ({
            ...prev,
            owners: {
              ...prev.owners,
              [activeOwner]: { ...prev.owners[activeOwner], notes },
            },
          }));
          void saveStoreMeta({ scratchpadNotes: notes });
        }}
      />

      {selectedItem && (
        <ItemDetailDrawer
          key={`${selectedItem.id}-${selectedItem.updatedAt}`}
          item={selectedItem}
          isArchived={
            ownerState.archivedIds.includes(selectedItem.id) || Boolean(selectedItem.archived)
          }
          onToggleArchive={handleToggleArchive}
          onZoomImage={setZoomTarget}
          onClose={() => setSelectedItemId(null)}
          onPrev={
            selectedIdx > 0
              ? () => setSelectedItemId(displayedItems[selectedIdx - 1].id)
              : undefined
          }
          onNext={
            selectedIdx >= 0 && selectedIdx < displayedItems.length - 1
              ? () => setSelectedItemId(displayedItems[selectedIdx + 1].id)
              : undefined
          }
          onUpdate={handleUpdateItem}
          onRegenerate={handleRegenerateItem}
          onDelete={handleDeleteItem}
        />
      )}

      {settingsOpen && (
        <SettingsDrawer
          health={health}
          store={store}
          showSamplesWhenNonEmpty={showSamplesWhenNonEmpty}
          onToggleShowSamples={() => setShowSamplesWhenNonEmpty((v) => !v)}
          onSaveApiKey={async (key) => {
            const res = await saveGeminiApiKey(key);
            setHealth(res.health);
          }}
          onImportBackup={async (backup) => {
            const res = await importStoreBackup(backup);
            setStore(res.store);
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {installModalOpen && (
        <InstallAppModal
          deferredPrompt={deferredInstallPrompt}
          onTriggerNativeInstall={() => {
            if (!deferredInstallPrompt) return;
            void deferredInstallPrompt.prompt().then(() => {
              setDeferredInstallPrompt(null);
              setInstallModalOpen(false);
            });
          }}
          onClose={() => setInstallModalOpen(false)}
        />
      )}

      {zoomTarget && (
        <ImageLightboxModal target={zoomTarget} onClose={() => setZoomTarget(null)} />
      )}
    </>
  );
};

export default App;
