import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ApiHealthStatus,
  ClosetItem,
  ClosetStoreData,
  ClothingCategory,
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
import { LoadingMark } from './components/AppMark';
import { TopBar } from './components/TopBar';
import { ClosetCatalogView } from './components/ClosetCatalogView';
import { UploadStudioView } from './components/UploadStudioView';
import { EmailApprovalsView } from './components/EmailApprovalsView';
import { WardrobeBreakdownView } from './components/WardrobeBreakdownView';
import { ItemDetailDrawer } from './components/ItemDetailDrawer';
import { CornerDock } from './components/CornerDock';
import { SettingsDrawer } from './components/SettingsDrawer';
import { TryOn3DView } from './components/TryOn3DView';

function readUrlState(): {
  view: PrimaryView;
  category: 'All' | ClothingCategory;
  q: string;
  itemId: string | null;
} {
  const params = new URLSearchParams(window.location.search);
  const v = params.get('view');
  const view: PrimaryView =
    v === 'tryon' || v === 'upload' || v === 'inbox' || v === 'insights' ? v : 'closet';
  const category = (params.get('cat') as 'All' | ClothingCategory | null) ?? 'All';
  const q = params.get('q') ?? '';
  const itemId = params.get('item');
  return { view, category, q, itemId };
}

export const App: React.FC = () => {
  const initialUrl = useMemo(() => readUrlState(), []);

  const [loading, setLoading] = useState(true);
  const [store, setStore] = useState<ClosetStoreData>({
    schemaVersion: 1,
    items: [],
    emailCandidates: [],
    copyOverrides: {},
    scratchpadNotes: '',
  });
  const [seedItems, setSeedItems] = useState<ClosetItem[]>([]);
  const [health, setHealth] = useState<ApiHealthStatus | null>(null);

  const [activeView, setActiveView] = useState<PrimaryView>(initialUrl.view);
  const [activeCategory, setActiveCategory] = useState<'All' | ClothingCategory>(
    initialUrl.category,
  );
  const [searchQuery, setSearchQuery] = useState(initialUrl.q);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(initialUrl.itemId);

  const [editMode, setEditMode] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [peekOriginals, setPeekOriginals] = useState(false);
  const [privacyBlur, setPrivacyBlur] = useState(
    () => localStorage.getItem('vc_privacy_blur') === '1',
  );
  const [darkMode, setDarkMode] = useState(
    () => localStorage.getItem('vc_dark_mode') === '1',
  );
  const [showSamplesWhenNonEmpty, setShowSamplesWhenNonEmpty] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Bootstrap in a single round-trip
  useEffect(() => {
    void fetchBootstrap()
      .then((res) => {
        setStore(res.store);
        setSeedItems(res.seedItems);
        setHealth(res.health);
      })
      .finally(() => setLoading(false));
  }, []);

  // Sync theme & privacy attributes to <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
    localStorage.setItem('vc_dark_mode', darkMode ? '1' : '0');
  }, [darkMode]);

  useEffect(() => {
    document.documentElement.setAttribute('data-privacy', privacyBlur ? 'blur' : 'clear');
    localStorage.setItem('vc_privacy_blur', privacyBlur ? '1' : '0');
  }, [privacyBlur]);

  // Sync state to URL search params for bookmarking & Back/Forward
  useEffect(() => {
    const params = new URLSearchParams();
    if (activeView !== 'closet') params.set('view', activeView);
    if (activeCategory !== 'All') params.set('cat', activeCategory);
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (selectedItemId) params.set('item', selectedItemId);
    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, '', nextUrl);
  }, [activeView, activeCategory, searchQuery, selectedItemId]);

  // Global '/' or Cmd/Ctrl+K shortcut to focus search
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
        setActiveView('closet');
        setTimeout(() => searchInputRef.current?.focus(), 20);
        return;
      }
      if (!inInput && e.key === '/') {
        e.preventDefault();
        setActiveView('closet');
        setTimeout(() => searchInputRef.current?.focus(), 20);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Determine whether synthetic sample data is active (Blueprint Rule #1)
  const usingSampleData = store.items.length === 0 || showSamplesWhenNonEmpty;

  const displayedItems = useMemo(() => {
    if (store.items.length === 0) return seedItems;
    if (showSamplesWhenNonEmpty) return [...store.items, ...seedItems];
    return store.items;
  }, [store.items, seedItems, showSamplesWhenNonEmpty]);

  const pendingEmails = useMemo(
    () => store.emailCandidates.filter((c) => c.status === 'pending'),
    [store.emailCandidates],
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
      const nextOverrides = { ...store.copyOverrides };
      if (val === null) delete nextOverrides[key];
      else nextOverrides[key] = val;
      setStore((prev) => ({ ...prev, copyOverrides: nextOverrides }));
      void saveStoreMeta({ copyOverrides: nextOverrides });
    },
    [store.copyOverrides],
  );

  const handleItemCreated = useCallback((item: ClosetItem, nextHealth: ApiHealthStatus) => {
    setStore((prev) => ({
      ...prev,
      items: [item, ...prev.items.filter((x) => x.id !== item.id)],
    }));
    setHealth(nextHealth);
  }, []);

  const handleUpdateItem = useCallback(
    async (
      id: string,
      patch: Partial<ClosetItem> & { newPhotoDataUrl?: string; newLabelPhotoDataUrl?: string },
    ) => {
      const { item } = await updateClosetItem(id, patch);
      setStore((prev) => {
        const exists = prev.items.some((x) => x.id === item.id);
        return {
          ...prev,
          items: exists
            ? prev.items.map((x) => (x.id === item.id ? item : x))
            : [item, ...prev.items],
        };
      });
    },
    [],
  );

  const handleRegenerateItem = useCallback(async (id: string) => {
    const { item, health: nextHealth } = await regenerateItemFlatLay(id);
    setStore((prev) => ({
      ...prev,
      items: prev.items.map((x) => (x.id === item.id ? item : x)),
    }));
    setHealth(nextHealth);
  }, []);

  const handleDeleteItem = useCallback(async (id: string) => {
    await deleteClosetItem(id);
    setStore((prev) => ({
      ...prev,
      items: prev.items.filter((x) => x.id !== id),
    }));
  }, []);

  const handleQuickAddManual = useCallback(async () => {
    const { item } = await createManualItem({
      name: 'New Wardrobe Piece',
      category: activeCategory === 'All' ? 'Tops' : activeCategory,
      subcategory: 'Shirt',
      color: 'Navy',
      pattern: 'Solid',
      designer: 'Unknown',
      size: 'M',
      material: '100% Cotton',
    });
    setStore((prev) => ({ ...prev, items: [item, ...prev.items] }));
    setSelectedItemId(item.id);
  }, [activeCategory]);

  return (
    <>
      <TopBar
        activeView={activeView}
        onSelectView={setActiveView}
        pendingEmailsCount={pendingEmails.length}
        editMode={editMode}
        onToggleEditMode={() => setEditMode((v) => !v)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="main-content">
        <div className="container">
          {loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '64px 0' }}>
              <LoadingMark />
            </div>
          ) : activeView === 'closet' ? (
            <ClosetCatalogView
              items={displayedItems}
              pendingEmailsCount={pendingEmails.length}
              flaggedReturnsCount={flaggedReturnsCount}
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
              onGoUpload={() => setActiveView('upload')}
              onGoInbox={() => setActiveView('inbox')}
              onQuickAddManual={() => void handleQuickAddManual()}
            />
          ) : activeView === 'tryon' ? (
            <TryOn3DView
              items={displayedItems}
              onOpenItem={(it) => setSelectedItemId(it.id)}
            />
          ) : activeView === 'upload' ? (
            <UploadStudioView
              pendingEmails={pendingEmails}
              onItemCreated={handleItemCreated}
              onOpenItem={(it) => setSelectedItemId(it.id)}
            />
          ) : activeView === 'inbox' ? (
            <EmailApprovalsView
              candidates={store.emailCandidates}
              closetItems={store.items}
              gmailConnected={Boolean(health?.gmailConnected)}
              lastScanSummary={store.gmailScanSummary}
              onScanGmail={async () => {
                const res = await triggerGmailScan(65);
                setStore(res.store);
              }}
              onApprove={async (ids, mergeIntoItemId) => {
                const res = await approveEmailCandidates(ids, mergeIntoItemId);
                setStore(res.store);
              }}
              onSetStatus={async (ids, status) => {
                const res = await setEmailCandidatesStatus(ids, status);
                setStore(res.store);
              }}
              onParseForwarded={async (rawText) => {
                const res = await parseForwardedEmailText(rawText);
                setStore(res.store);
              }}
            />
          ) : (
            <WardrobeBreakdownView
              items={displayedItems}
              onFilterCategory={(cat) => {
                setActiveCategory(cat);
                setActiveView('closet');
              }}
            />
          )}
        </div>
      </main>

      {/* Subtle Bottom-Left Sample Data Pill (Auto-hides once real items are added!) */}
      {!loading && usingSampleData && (
        <div className="sample-data-pill" title="Sample showcase items disappear automatically as soon as you approve an email purchase or upload a photo">
          <span className="sample-data-pill__dot" />
          <span>Sample data</span>
        </div>
      )}

      <CornerDock
        onFocusSearch={() => {
          setActiveView('closet');
          setTimeout(() => searchInputRef.current?.focus(), 20);
        }}
        peekOriginals={peekOriginals}
        onTogglePeekOriginals={() => setPeekOriginals((v) => !v)}
        privacyBlur={privacyBlur}
        onTogglePrivacyBlur={() => setPrivacyBlur((v) => !v)}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((v) => !v)}
        scratchpadNotes={store.scratchpadNotes}
        onSaveScratchpad={(notes) => {
          setStore((prev) => ({ ...prev, scratchpadNotes: notes }));
          void saveStoreMeta({ scratchpadNotes: notes });
        }}
      />

      {selectedItem && (
        <ItemDetailDrawer
          key={`${selectedItem.id}-${selectedItem.updatedAt}`}
          item={selectedItem}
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
    </>
  );
};

export default App;
