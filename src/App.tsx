import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Sparkles, X } from 'lucide-react';
import type {
  ApiHealthStatus,
  BriarInterviewSession,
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
import {
  classifyTryOnSlot,
  getDefaultPalette,
  isDressOrOnePiece,
  type OwnerColorPalette,
} from './lib/best-colors';
import {
  loadOwnerAddedItems,
  loadSyncOverlay,
  mergeItemsWithOverlay,
  saveOwnerAddedItems,
  saveSyncOverlay,
  type OutfitOccasion,
  type PersistentAppOverlay,
} from './lib/persistence';
import {
  consumePairingHashFromUrl,
  createFreshCloudSyncConfig,
  fetchEmailToClosetFeed,
  loadCloudSyncConfig,
  mergeRemoteIntoLocalState,
  pullHouseholdSync,
  pushHouseholdSync,
  saveCloudSyncConfig,
  subscribeHouseholdLiveSync,
  type CloudSyncConfig,
  type SyncedHouseholdDoc,
} from './lib/cloud-sync';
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
import { FlagItemModal } from './components/FlagItemModal';
import { FlaggedItemsDrawer, type FlaggedEntry } from './components/FlaggedItemsDrawer';
import { BriarInterviewDock } from './components/BriarInterviewDock';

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
  interview: boolean;
} {
  const params = new URLSearchParams(window.location.search);
  const interview = params.get('interview') === '1';
  const o = params.get('owner');
  const owner: OwnerId =
    o === 'briar' || o === 'robbie' ? o : interview ? 'briar' : fallbackOverlay.activeOwner;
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
  return { owner, view, category, q, itemId, interview };
}

export const App: React.FC = () => {
  const pairedFromHash = useMemo(() => consumePairingHashFromUrl(), []);
  const initialOverlay = useMemo(() => loadSyncOverlay(), []);
  const initialUrl = useMemo(() => readUrlState(initialOverlay), [initialOverlay]);

  const [loading, setLoading] = useState(true);
  const [overlay, setOverlay] = useState<PersistentAppOverlay>(() => {
    const startOverlay: PersistentAppOverlay = {
      ...initialOverlay,
      activeOwner: pairedFromHash?.targetOwner ?? initialUrl.owner,
      activeView: initialUrl.view,
    };
    if (pairedFromHash?.targetOwner) {
      saveSyncOverlay(startOverlay);
    }
    return startOverlay;
  });
  const [addedByOwner, setAddedByOwner] = useState<Record<OwnerId, ClosetItem[]>>({
    robbie: [],
    briar: [],
  });
  const [savedPulse, setSavedPulse] = useState(false);
  const [syncConfig, setSyncConfig] = useState<CloudSyncConfig | null>(
    () => pairedFromHash?.config ?? loadCloudSyncConfig(),
  );
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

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
  const [flagModalTarget, setFlagModalTarget] = useState<{
    owner: OwnerId;
    item: ClosetItem;
  } | null>(null);
  const [flaggedDrawerOpen, setFlaggedDrawerOpen] = useState(false);

  const [editMode, setEditMode] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [interviewOpen, setInterviewOpen] = useState<boolean>(() => initialUrl.interview);
  const [interviewBannerDismissed, setInterviewBannerDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('vc_briar_interview_banner_dismissed') === '1';
  });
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
  const [geminiOpen, setGeminiOpen] = useState<boolean>(() => Boolean(initialUrl.q));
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
  const syncDebounceRef = useRef<number | null>(null);
  const overlayRef = useRef(overlay);
  const addedRef = useRef(addedByOwner);
  const syncCfgRef = useRef(syncConfig);

  useEffect(() => {
    overlayRef.current = overlay;
    addedRef.current = addedByOwner;
    syncCfgRef.current = syncConfig;
  }, [overlay, addedByOwner, syncConfig]);

  const triggerSavedIndicator = useCallback(() => {
    setSavedPulse(true);
    if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => setSavedPulse(false), 1800);
  }, []);

  const scheduleCloudPush = useCallback((nextOverlayArg?: PersistentAppOverlay, nextAddedArg?: Record<OwnerId, ClosetItem[]>) => {
    const cfg = syncCfgRef.current;
    if (!cfg?.enabled) return;
    if (syncDebounceRef.current) window.clearTimeout(syncDebounceRef.current);
    syncDebounceRef.current = window.setTimeout(() => {
      const activeCfg = syncCfgRef.current;
      if (!activeCfg?.enabled) return;
      void pushHouseholdSync({
        config: activeCfg,
        overlay: nextOverlayArg ?? overlayRef.current,
        addedByOwner: nextAddedArg ?? addedRef.current,
      })
        .then(({ updatedConfig }) => {
          syncCfgRef.current = updatedConfig;
          setSyncConfig(updatedConfig);
          setSyncError(null);
        })
        .catch((err: unknown) => {
          setSyncError(err instanceof Error ? err.message : 'Sync failed');
        });
    }, 650);
  }, []);

  const applyRemoteHouseholdDocs = useCallback((docs: SyncedHouseholdDoc[]) => {
    if (docs.length === 0) return;
    let curOverlay = overlayRef.current;
    let curAdded = addedRef.current;
    for (const doc of docs) {
      const merged = mergeRemoteIntoLocalState({
        localOverlay: curOverlay,
        localAdded: curAdded,
        remoteDoc: doc,
      });
      curOverlay = merged.nextOverlay;
      curAdded = merged.nextAdded;
    }
    overlayRef.current = curOverlay;
    addedRef.current = curAdded;
    saveSyncOverlay(curOverlay);
    void saveOwnerAddedItems('robbie', curAdded.robbie);
    void saveOwnerAddedItems('briar', curAdded.briar);
    setOverlay(curOverlay);
    setAddedByOwner(curAdded);
  }, []);

  const syncInFlightRef = useRef<Promise<void> | null>(null);

  const runFullSyncNow = useCallback(
    async (cfgOverride?: CloudSyncConfig, forcePush = false) => {
      if (syncInFlightRef.current && !cfgOverride && !forcePush) {
        await syncInFlightRef.current;
        return;
      }
      if (syncInFlightRef.current) {
        await syncInFlightRef.current.catch(() => undefined);
      }
      const cfg = cfgOverride ?? syncCfgRef.current;
      if (!cfg?.enabled) return;
      const job = (async () => {
        setSyncBusy(true);
        try {
          const { docs, latestRelayAgeSec } = await pullHouseholdSync(cfg);
          if (docs.length > 0) {
            applyRemoteHouseholdDocs(docs);
          }
          if (
            forcePush ||
            docs.length === 0 ||
            latestRelayAgeSec === null ||
            latestRelayAgeSec > 21_600 ||
            Boolean(cfgOverride)
          ) {
            const { updatedConfig } = await pushHouseholdSync({
              config: cfg,
              overlay: overlayRef.current,
              addedByOwner: addedRef.current,
            });
            syncCfgRef.current = updatedConfig;
            setSyncConfig(updatedConfig);
          } else {
            const stamped = { ...cfg, lastSyncedAt: new Date().toISOString() };
            saveCloudSyncConfig(stamped);
            syncCfgRef.current = stamped;
            setSyncConfig(stamped);
          }
          setSyncError(null);
          triggerSavedIndicator();
        } catch (err: unknown) {
          setSyncError(err instanceof Error ? err.message : 'Could not reach sync service');
        } finally {
          setSyncBusy(false);
        }
      })();
      syncInFlightRef.current = job;
      try {
        await job;
      } finally {
        if (syncInFlightRef.current === job) {
          syncInFlightRef.current = null;
        }
      }
    },
    [applyRemoteHouseholdDocs, triggerSavedIndicator],
  );

  // Sync live household config immediately when paired via inline banner or Settings paste box
  useEffect(() => {
    const onPairingUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ config?: CloudSyncConfig; targetOwner?: OwnerId }>)
        .detail;
      if (detail?.config) {
        syncCfgRef.current = detail.config;
        setSyncConfig(detail.config);
        void runFullSyncNow(detail.config);
      } else if (syncCfgRef.current?.enabled) {
        void runFullSyncNow(undefined, true);
      }
    };
    window.addEventListener('vc:pairing-updated', onPairingUpdated);
    return () => window.removeEventListener('vc:pairing-updated', onPairingUpdated);
  }, [runFullSyncNow]);

  const updateOverlay = useCallback(
    (updater: (prev: PersistentAppOverlay) => PersistentAppOverlay, syncRemote = true) => {
      setOverlay((prev) => {
        const rawNext = updater(prev);
        const nowIso = new Date().toISOString();
        const touchedOwner = rawNext.activeOwner;
        const next: PersistentAppOverlay = {
          ...rawNext,
          updatedAt: nowIso,
          owners: {
            ...rawNext.owners,
            [touchedOwner]: {
              ...rawNext.owners[touchedOwner],
              updatedAt: nowIso,
            },
          },
        };
        overlayRef.current = next;
        saveSyncOverlay(next);
        if (syncRemote) {
          scheduleCloudPush(next);
        }
        return next;
      });
      triggerSavedIndicator();
    },
    [scheduleCloudPush, triggerSavedIndicator],
  );

  const pullEmailFeedIntoAdded = useCallback(async () => {
    const emailedItems = await fetchEmailToClosetFeed();
    if (emailedItems.length === 0) return;
    setAddedByOwner((prev) => {
      const delRobbie = new Set(overlayRef.current.owners.robbie.deletedIds);
      const delBriar = new Set(overlayRef.current.owners.briar.deletedIds);
      const byRobbie = new Map(prev.robbie.map((x) => [x.id, x]));
      const byBriar = new Map(prev.briar.map((x) => [x.id, x]));
      let changed = false;
      for (const it of emailedItems) {
        if (!it?.id) continue;
        const ow: OwnerId = it.owner === 'briar' ? 'briar' : 'robbie';
        if (ow === 'briar') {
          if (!delBriar.has(it.id) && !byBriar.has(it.id)) {
            byBriar.set(it.id, it);
            changed = true;
          }
        } else {
          if (!delRobbie.has(it.id) && !byRobbie.has(it.id)) {
            byRobbie.set(it.id, it);
            changed = true;
          }
        }
      }
      if (!changed) return prev;
      const next = {
        robbie: Array.from(byRobbie.values()),
        briar: Array.from(byBriar.values()),
      };
      addedRef.current = next;
      void saveOwnerAddedItems('robbie', next.robbie);
      void saveOwnerAddedItems('briar', next.briar);
      return next;
    });
  }, []);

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
        const initialAdded = { robbie: robbieAdded, briar: briarAdded };
        addedRef.current = initialAdded;
        setAddedByOwner(initialAdded);
        void pullEmailFeedIntoAdded();
      })
      .finally(() => setLoading(false));
  }, [pullEmailFeedIntoAdded]);

  const syncEnabled = Boolean(syncConfig?.enabled);
  const syncTopic = syncConfig?.topic ?? '';
  const syncAesKey = syncConfig?.aesKeyB64 ?? '';
  const syncDeviceId = syncConfig?.deviceId ?? '';

  useEffect(() => {
    if (loading || !syncEnabled || !syncTopic || !syncAesKey) return;
    void runFullSyncNow();
    const sseCfg: CloudSyncConfig = {
      enabled: true,
      deviceId: syncDeviceId,
      topic: syncTopic,
      aesKeyB64: syncAesKey,
    };
    const unsub = subscribeHouseholdLiveSync(sseCfg, (remoteDoc) => {
      applyRemoteHouseholdDocs([remoteDoc]);
      triggerSavedIndicator();
    });
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        void runFullSyncNow();
        void pullEmailFeedIntoAdded();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      unsub();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [
    loading,
    syncEnabled,
    syncTopic,
    syncAesKey,
    syncDeviceId,
    applyRemoteHouseholdDocs,
    runFullSyncNow,
    pullEmailFeedIntoAdded,
    triggerSavedIndicator,
  ]);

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
    if (interviewOpen) params.set('interview', '1');
    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, '', nextUrl);
  }, [activeOwner, activeView, activeCategory, searchQuery, selectedItemId, interviewOpen]);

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
        setGeminiOpen((v) => !v);
        setGeminiOpenSignal((s) => s + 1);
        return;
      }
      if (!inInput && e.key === '/' && !zoomTarget) {
        e.preventDefault();
        setGeminiOpen(true);
        setGeminiOpenSignal((s) => s + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zoomTarget]);

  const mergedOwnerItems = useMemo(() => {
    const base = store.items.filter((it) => (it.owner ?? 'robbie') === activeOwner);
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
        const nextMap = { ...prev, [activeOwner]: nextList };
        addedRef.current = nextMap;
        scheduleCloudPush(undefined, nextMap);
        return nextMap;
      });
      setHealth(nextHealth);
      triggerSavedIndicator();
    },
    [activeOwner, scheduleCloudPush, triggerSavedIndicator],
  );

  const allFlaggedEntries = useMemo<FlaggedEntry[]>(() => {
    const out: FlaggedEntry[] = [];
    for (const ow of ['robbie', 'briar'] as const) {
      const base = store.items.filter((it) => (it.owner ?? 'robbie') === ow);
      const merged = mergeItemsWithOverlay(base, addedByOwner[ow], overlay.owners[ow]);
      const archSet = new Set(overlay.owners[ow].archivedIds);
      for (const it of merged) {
        if (!it.archived && !archSet.has(it.id) && it.flagged) {
          out.push({ owner: ow, item: it });
        }
      }
    }
    return out;
  }, [store.items, addedByOwner, overlay.owners]);

  const handleUpdateItemForOwner = useCallback(
    async (
      targetOwner: OwnerId,
      id: string,
      patch: Partial<ClosetItem> & { newPhotoDataUrl?: string; newLabelPhotoDataUrl?: string },
    ) => {
      updateOverlay((prev) => ({
        ...prev,
        owners: {
          ...prev.owners,
          [targetOwner]: {
            ...prev.owners[targetOwner],
            itemPatches: {
              ...prev.owners[targetOwner].itemPatches,
              [id]: {
                ...(prev.owners[targetOwner].itemPatches[id] ?? {}),
                ...patch,
                updatedAt: new Date().toISOString(),
              },
            },
          },
        },
      }));

      try {
        const { item } = await updateClosetItem(id, patch);
        setStore((prev) => ({
          ...prev,
          items: prev.items.some((x) => x.id === item.id)
            ? prev.items.map((x) => (x.id === item.id ? item : x))
            : [item, ...prev.items],
        }));
      } catch {
        // local overlay already persisted & synced
      }
    },
    [updateOverlay],
  );

  const handleUpdateItem = useCallback(
    async (
      id: string,
      patch: Partial<ClosetItem> & { newPhotoDataUrl?: string; newLabelPhotoDataUrl?: string },
    ) => {
      await handleUpdateItemForOwner(activeOwner, id, patch);
    },
    [activeOwner, handleUpdateItemForOwner],
  );

  const handleToggleArchive = useCallback(
    (id: string) => {
      updateOverlay((prev) => {
        const curr = prev.owners[activeOwner].archivedIds;
        const willArchive = !curr.includes(id);
        const nextArch = willArchive ? [...curr, id] : curr.filter((x) => x !== id);
        const nextStamps = {
          ...(prev.owners[activeOwner].archivedStamps ?? {}),
          [id]: { archived: willArchive, updatedAt: new Date().toISOString() },
        };
        return {
          ...prev,
          owners: {
            ...prev.owners,
            [activeOwner]: {
              ...prev.owners[activeOwner],
              archivedIds: nextArch,
              archivedStamps: nextStamps,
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

  const handleDeleteItemForOwner = useCallback(
    async (targetOwner: OwnerId, id: string) => {
      setSelectedItemId((curr) => (curr === id ? null : curr));
      updateOverlay((prev) => {
        const prevOwner = prev.owners[targetOwner];
        const nextSlots = { ...prevOwner.activeSlots };
        for (const k of Object.keys(nextSlots)) {
          if (nextSlots[k] === id) nextSlots[k] = null;
        }
        return {
          ...prev,
          owners: {
            ...prev.owners,
            [targetOwner]: {
              ...prevOwner,
              activeSlots: nextSlots,
              deletedIds: Array.from(new Set([...prevOwner.deletedIds, id])),
            },
          },
        };
      });
      if (targetOwner === 'robbie') {
        await deleteClosetItem(id).catch(() => null);
        setStore((prev) => ({
          ...prev,
          items: prev.items.filter((x) => x.id !== id),
        }));
      }
    },
    [updateOverlay],
  );

  const handleDeleteItem = useCallback(
    async (id: string) => {
      await handleDeleteItemForOwner(activeOwner, id);
    },
    [activeOwner, handleDeleteItemForOwner],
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
      const nextMap = { ...prev, [activeOwner]: next };
      addedRef.current = nextMap;
      scheduleCloudPush(undefined, nextMap);
      return nextMap;
    });
    setSelectedItemId(fallbackItem.id);
    triggerSavedIndicator();
  }, [activeOwner, activeCategory, scheduleCloudPush, triggerSavedIndicator]);

  const handleTryOnItem = useCallback(
    (item: ClosetItem) => {
      const slot = classifyTryOnSlot(item);
      if (!slot) return;
      updateOverlay((prev) => {
        const curSlots = prev.owners[activeOwner].activeSlots;
        const curId = curSlots[slot];
        const nextVal = curId === item.id ? null : item.id;
        const nextSlots = {
          ...curSlots,
          [slot]: nextVal,
        };
        // Selecting a Dress/One-Piece clears bottom; selecting a Bottom while wearing a Dress clears top!
        if (nextVal) {
          if (slot === 'top' && isDressOrOnePiece(item)) {
            nextSlots.bottom = null;
          } else if (slot === 'bottom' && curSlots.top) {
            const curTopItem = displayedItems.find((x) => x.id === curSlots.top);
            if (isDressOrOnePiece(curTopItem)) {
              nextSlots.top = null;
            }
          }
        }
        return {
          ...prev,
          activeView: 'tryon',
          owners: {
            ...prev.owners,
            [activeOwner]: {
              ...prev.owners[activeOwner],
              activeSlots: nextSlots,
            },
          },
        };
      });
    },
    [activeOwner, displayedItems, updateOverlay],
  );

  const handleTryOnWithStyle = useCallback(
    (item: ClosetItem, styleId?: string) => {
      const slot = classifyTryOnSlot(item);
      if (!slot) return;
      setSelectedItemId(null);
      updateOverlay((prev) => {
        const curSlots = prev.owners[activeOwner].activeSlots;
        const nextSlots = {
          ...curSlots,
          [slot]: item.id,
        };
        if (slot === 'top' && isDressOrOnePiece(item)) {
          nextSlots.bottom = null;
        } else if (slot === 'bottom' && curSlots.top) {
          const curTopItem = displayedItems.find((x) => x.id === curSlots.top);
          if (isDressOrOnePiece(curTopItem)) {
            nextSlots.top = null;
          }
        }
        const nextStyling = { ...(prev.owners[activeOwner].slotStyling ?? {}) };
        if (styleId && styleId !== 'flatlay') {
          nextStyling[slot] = styleId;
        } else {
          delete nextStyling[slot];
        }
        return {
          ...prev,
          activeView: 'tryon',
          owners: {
            ...prev.owners,
            [activeOwner]: {
              ...prev.owners[activeOwner],
              activeSlots: nextSlots,
              slotStyling: nextStyling,
            },
          },
        };
      });
    },
    [activeOwner, displayedItems, updateOverlay],
  );

  const handleSaveBriarInterviewSession = useCallback(
    (session: BriarInterviewSession) => {
      updateOverlay((prev) => {
        const existing = prev.owners.briar.interviewSessions ?? [];
        const nextSessions = [session, ...existing.filter((s) => s.id !== session.id)];
        return {
          ...prev,
          owners: {
            ...prev.owners,
            briar: {
              ...prev.owners.briar,
              interviewSessions: nextSessions,
              updatedAt: new Date().toISOString(),
            },
          },
        };
      }, true);
    },
    [updateOverlay],
  );

  const currentInterviewAppContext = useMemo(() => {
    const viewLabels: Record<PrimaryView, string> = {
      tryon: 'Outfit Builder',
      closet: 'Full Closet',
      colors: 'Your Colors',
      trips: 'Trip Planner',
      upload: 'Upload Studio',
      inbox: 'Email Approvals',
    };
    const wornNames = Object.values(ownerState.activeSlots)
      .filter((id): id is string => Boolean(id))
      .map((id) => displayedItems.find((x) => x.id === id)?.name)
      .filter(Boolean);
    const parts = [`Tab: ${viewLabels[activeView]}`];
    if (wornNames.length > 0) parts.push(`Trying on: ${wornNames.join(', ')}`);
    if (selectedItem) parts.push(`Open item: ${selectedItem.name}`);
    return parts.join(' · ');
  }, [activeView, ownerState.activeSlots, displayedItems, selectedItem]);

  const briarSessions = overlay.owners.briar.interviewSessions ?? [];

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
        flaggedCount={allFlaggedEntries.length}
        onOpenFlagged={() => setFlaggedDrawerOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onAddClothing={() => setActiveView('upload')}
        savedPulse={savedPulse}
      />

      <main className="main-content">
        <div className="container">
          {!loading && activeOwner === 'briar' && !interviewOpen && !interviewBannerDismissed && (
            <div className="notice-banner" style={{ marginBottom: 18 }}>
              <div className="notice-banner__text">
                <Sparkles size={16} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                <span>
                  <strong>Hi Briar!</strong> Testing your Virtual Closet? Start a quick live voice/video chat with Robbie’s AI assistant while you explore so it can build your feedback right in.
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button
                  id="btn-banner-start-interview"
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={() => setInterviewOpen(true)}
                >
                  <Sparkles size={14} />
                  <span>
                    {briarSessions.length > 0
                      ? `Open Interview & Notes (${briarSessions.length})`
                      : 'Start Live Interview'}
                  </span>
                </button>
                <button
                  type="button"
                  className="topbar-icon-btn"
                  style={{ width: 32, height: 32, minWidth: 32, minHeight: 32 }}
                  onClick={() => {
                    setInterviewBannerDismissed(true);
                    localStorage.setItem('vc_briar_interview_banner_dismissed', '1');
                  }}
                  title="Dismiss banner (available anytime in Settings)"
                  aria-label="Dismiss interview banner"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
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
              glassesOn={Boolean(ownerState.glassesOn)}
              ponytailOn={Boolean(ownerState.ponytailOn)}
              pendingEmailsCount={activeOwner === 'robbie' ? pendingEmails.length : 0}
              flaggedReturnsCount={activeOwner === 'robbie' ? flaggedReturnsCount : 0}
              searchQuery={searchQuery}
              onChangeSearch={setSearchQuery}
              searchInputRef={searchInputRef}
              activeCategory={activeCategory}
              onSelectCategory={setActiveCategory}
              peekOriginals={peekOriginals}
              onTogglePeekOriginals={() => setPeekOriginals((v) => !v)}
              editMode={editMode}
              copyOverrides={store.copyOverrides}
              onSaveCopyOverride={handleSaveCopyOverride}
              onOpenItem={(it) => setSelectedItemId(it.id)}
              onFlagItem={(it) => setFlagModalTarget({ owner: activeOwner, item: it })}
              onOpenFlaggedDrawer={() => setFlaggedDrawerOpen(true)}
              onZoomImage={setZoomTarget}
              onGoUpload={() => setActiveView('upload')}
              onGoInbox={() => setActiveView('inbox')}
              onQuickAddManual={() => void handleQuickAddManual()}
              onAskStylist={(prompt) => {
                setGeminiOpen(true);
                setGeminiQueuedPrompt((prev) => ({ id: (prev?.id ?? 0) + 1, text: prompt }));
              }}
            />
          ) : activeView === 'tryon' ? (
            <TryOn3DView
              owner={activeOwner}
              items={displayedItems}
              palette={activePalette}
              selectedSlots={ownerState.activeSlots}
              slotStyling={ownerState.slotStyling ?? {}}
              glassesOn={Boolean(ownerState.glassesOn)}
              ponytailOn={Boolean(ownerState.ponytailOn)}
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
              onChangeSlotStyling={(nextStyling) =>
                updateOverlay((prev) => ({
                  ...prev,
                  owners: {
                    ...prev.owners,
                    [activeOwner]: { ...prev.owners[activeOwner], slotStyling: nextStyling },
                  },
                }))
              }
              onToggleGlasses={(nextGlasses) =>
                updateOverlay((prev) => ({
                  ...prev,
                  owners: {
                    ...prev.owners,
                    [activeOwner]: { ...prev.owners[activeOwner], glassesOn: nextGlasses },
                  },
                }))
              }
              onTogglePonytail={(nextPony) =>
                updateOverlay((prev) => ({
                  ...prev,
                  owners: {
                    ...prev.owners,
                    [activeOwner]: { ...prev.owners[activeOwner], ponytailOn: nextPony },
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
                stylingOverride?: Record<string, string>,
              ) =>
                updateOverlay((prev) => {
                  const nowIso = new Date().toISOString();
                  return {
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
                            styling: stylingOverride
                              ? { ...stylingOverride }
                              : { ...(prev.owners[activeOwner].slotStyling ?? {}) },
                            fit: prev.owners[activeOwner].fit,
                            createdAt: nowIso,
                            updatedAt: nowIso,
                          },
                          ...prev.owners[activeOwner].savedOutfits,
                        ],
                      },
                    },
                  };
                })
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
                      deletedOutfitIds: Array.from(
                        new Set([...(prev.owners[activeOwner].deletedOutfitIds ?? []), id]),
                      ),
                    },
                  },
                }))
              }
              onOpenItem={(it) => setSelectedItemId(it.id)}
              onFlagItem={(it) => setFlagModalTarget({ owner: activeOwner, item: it })}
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
              glassesOn={Boolean(ownerState.glassesOn)}
              ponytailOn={Boolean(ownerState.ponytailOn)}
              onToggleGlasses={() =>
                updateOverlay((prev) => ({
                  ...prev,
                  owners: {
                    ...prev.owners,
                    [activeOwner]: {
                      ...prev.owners[activeOwner],
                      glassesOn: !prev.owners[activeOwner].glassesOn,
                    },
                  },
                }))
              }
              onTogglePonytail={() =>
                updateOverlay((prev) => ({
                  ...prev,
                  owners: {
                    ...prev.owners,
                    [activeOwner]: {
                      ...prev.owners[activeOwner],
                      ponytailOn: !prev.owners[activeOwner].ponytailOn,
                    },
                  },
                }))
              }
              onChangeTrips={(nextTrips) =>
                updateOverlay((prev) => {
                  const nowIso = new Date().toISOString();
                  const prevTrips = prev.owners[activeOwner].trips;
                  const nextIdSet = new Set(nextTrips.map((t) => t.id));
                  const removedIds = prevTrips
                    .map((t) => t.id)
                    .filter((tid) => !nextIdSet.has(tid));
                  const prevById = new Map(prevTrips.map((t) => [t.id, t]));
                  const stampedTrips = nextTrips.map((t) => {
                    const old = prevById.get(t.id);
                    const changed = !old || JSON.stringify(old) !== JSON.stringify(t);
                    return changed ? { ...t, updatedAt: nowIso } : t;
                  });
                  return {
                    ...prev,
                    owners: {
                      ...prev.owners,
                      [activeOwner]: {
                        ...prev.owners[activeOwner],
                        trips: stampedTrips,
                        deletedTripIds: Array.from(
                          new Set([...(prev.owners[activeOwner].deletedTripIds ?? []), ...removedIds]),
                        ),
                      },
                    },
                  };
                })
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
                  gloves: null,
                };
                for (const id of outfitItemIds) {
                  const found = displayedItems.find((x) => x.id === id);
                  const sl = found ? classifyTryOnSlot(found) : null;
                  if (found && sl) nextSlots[sl] = found.id;
                }
                if (nextSlots.top) {
                  const topFound = displayedItems.find((x) => x.id === nextSlots.top);
                  if (isDressOrOnePiece(topFound)) {
                    nextSlots.bottom = null;
                  }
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
                owner={activeOwner}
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

      {!loading && (
        <BriarInterviewDock
          isOpen={interviewOpen}
          onClose={() => setInterviewOpen(false)}
          currentAppContext={currentInterviewAppContext}
          pastSessions={briarSessions}
          onSaveSession={handleSaveBriarInterviewSession}
        />
      )}

      {!loading && (
        <GeminiStylistBar
          isOpen={geminiOpen}
          onClose={() => setGeminiOpen(false)}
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
          onWearOutfitSlots={(nextSlots) => {
            const safeSlots = { ...nextSlots };
            if (safeSlots.top) {
              const topFound = displayedItems.find((x) => x.id === safeSlots.top);
              if (isDressOrOnePiece(topFound)) safeSlots.bottom = null;
            }
            updateOverlay((prev) => ({
              ...prev,
              activeView: 'tryon',
              owners: {
                ...prev.owners,
                [activeOwner]: { ...prev.owners[activeOwner], activeSlots: safeSlots },
              },
            }));
            setGeminiOpen(false);
          }}
          onSaveOutfitPackage={(name, occasion, slots) =>
            updateOverlay((prev) => {
              const nowIso = new Date().toISOString();
              return {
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
                        createdAt: nowIso,
                        updatedAt: nowIso,
                      },
                      ...prev.owners[activeOwner].savedOutfits,
                    ],
                  },
                },
              };
            })
          }
          onRejectOutfitSignature={handleRejectOutfitSignature}
          onAddOutfitToSuitcase={(title, itemIds) =>
            updateOverlay((prev) => {
              const nowIso = new Date().toISOString();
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
                createdAt: nowIso,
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
                updatedAt: nowIso,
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
          onOpenItem={(it) => {
            setSelectedItemId(it.id);
            setGeminiOpen(false);
          }}
        />
      )}

      <CornerDock
        isOpen={geminiOpen}
        onToggleGemini={() => {
          setGeminiOpen((v) => !v);
          setGeminiOpenSignal((s) => s + 1);
        }}
      />

      {selectedItem && (
        <ItemDetailDrawer
          key={selectedItem.id}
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
          onOpenFlagModal={(it) => setFlagModalTarget({ owner: activeOwner, item: it })}
          onTryOnWithStyle={handleTryOnWithStyle}
          onUpdate={handleUpdateItem}
          onRegenerate={handleRegenerateItem}
          onDelete={handleDeleteItem}
        />
      )}

      {settingsOpen && (
        <SettingsDrawer
          health={health}
          store={store}
          syncConfig={syncConfig}
          syncBusy={syncBusy}
          syncError={syncError}
          onEnableSync={async () => {
            const cfg = syncConfig
              ? { ...syncConfig, enabled: true }
              : createFreshCloudSyncConfig();
            saveCloudSyncConfig(cfg);
            setSyncConfig(cfg);
            await runFullSyncNow(cfg);
            return syncCfgRef.current ?? cfg;
          }}
          onDisableSync={() => {
            if (!syncConfig) return;
            const paused = { ...syncConfig, enabled: false };
            saveCloudSyncConfig(paused);
            setSyncConfig(paused);
          }}
          onSyncNow={async () => {
            await runFullSyncNow(undefined, true);
          }}
          onSaveSyncGistToken={async (token) => {
            const base = syncConfig ?? createFreshCloudSyncConfig();
            const nextCfg: CloudSyncConfig = {
              ...base,
              enabled: true,
              gistToken: token,
              gistId: undefined,
            };
            saveCloudSyncConfig(nextCfg);
            setSyncConfig(nextCfg);
            await runFullSyncNow(nextCfg);
          }}
          flaggedCount={allFlaggedEntries.length}
          onOpenFlagged={() => setFlaggedDrawerOpen(true)}
          briarInterviewCount={briarSessions.length}
          onOpenBriarInterview={() => setInterviewOpen(true)}
          showSamplesWhenNonEmpty={showSamplesWhenNonEmpty}
          onToggleShowSamples={() => setShowSamplesWhenNonEmpty((v) => !v)}
          editMode={editMode}
          onToggleEditMode={() => setEditMode((v) => !v)}
          showInstallButton={!isStandalonePwa}
          onOpenInstallApp={() => setInstallModalOpen(true)}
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

      {flaggedDrawerOpen && (
        <FlaggedItemsDrawer
          entries={allFlaggedEntries}
          defaultOwnerFilter={activeOwner}
          onEditFlag={(owner, item) => setFlagModalTarget({ owner, item })}
          onEditItemDetails={(owner, item) => {
            setFlaggedDrawerOpen(false);
            if (owner !== activeOwner) setActiveOwner(owner);
            setSelectedItemId(item.id);
          }}
          onResolveFlag={(owner, itemId) =>
            handleUpdateItemForOwner(owner, itemId, {
              flagged: false,
              flagReasons: [],
              flagNote: '',
              flaggedAt: '',
            })
          }
          onDeleteItem={(owner, itemId) => handleDeleteItemForOwner(owner, itemId)}
          onClose={() => setFlaggedDrawerOpen(false)}
        />
      )}

      {flagModalTarget && (
        <FlagItemModal
          item={flagModalTarget.item}
          onSaveFlag={async ({ flagged, flagReasons, flagNote }) => {
            await handleUpdateItemForOwner(flagModalTarget.owner, flagModalTarget.item.id, {
              flagged,
              flagReasons,
              flagNote,
              flaggedAt: flagged ? new Date().toISOString() : '',
            });
          }}
          onDeleteItem={async (it) => {
            await handleDeleteItemForOwner(flagModalTarget.owner, it.id);
          }}
          onEditItemDetails={(it) => {
            if (flagModalTarget.owner !== activeOwner) {
              setActiveOwner(flagModalTarget.owner);
            }
            setSelectedItemId(it.id);
          }}
          onClose={() => setFlagModalTarget(null)}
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
