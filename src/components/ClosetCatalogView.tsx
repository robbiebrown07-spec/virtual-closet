import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Camera,
  Flag,
  MailCheck,
  Plus,
  Sparkles,
  User,
} from 'lucide-react';
import type { ClosetItem, ClothingCategory } from '../types';
import type { OwnerColorPalette } from '../lib/best-colors';
import {
  fetchItemWornIndex,
  publicTryOnAssetUrl,
  type StarterOutfitEntry,
} from '../lib/live-gemini';
import {
  COMBINATION_STYLE_DEFINITIONS,
  detectGarmentColorBucket,
  inferItemMicroCategories,
  inferItemStyles,
  MICRO_CATEGORY_DEFINITIONS,
  STYLE_DEFINITIONS,
} from '../lib/style-taxonomy';
import {
  EMPTY_UNIFIED_FILTERS,
  getSelectedColorAnchorBuckets,
  groupItemsByCategorySubcategoryColor,
  isUnifiedFilterEmpty,
  itemMatchesUnifiedFilters,
  type UnifiedFilterState,
} from '../lib/unified-filters';
import type { LightboxImageTarget } from './ImageLightboxModal';
import { GarmentCard } from './GarmentCard';
import { UnifiedFilterBar } from './UnifiedFilterBar';

function categoryToFamilyId(cat: 'All' | ClothingCategory): string | null {
  if (cat === 'Dresses & One-Pieces') return 'dresses';
  if (cat === 'Tops') return 'shirts';
  if (cat === 'Sweaters & Knits') return 'knits';
  if (cat === 'Outerwear' || cat === 'Tailoring & Formal') return 'jackets-tailoring';
  if (cat === 'Bottoms') return 'bottoms';
  if (cat === 'Shoes') return 'shoes';
  if (cat === 'Accessories') return 'accessories';
  return null;
}

interface ClosetCatalogViewProps {
  items: ClosetItem[];
  palette: OwnerColorPalette;
  archivedIds: string[];
  activeWornIds?: string[];
  glassesOn?: boolean;
  ponytailOn?: boolean;
  pendingEmailsCount: number;
  flaggedReturnsCount: number;
  searchQuery: string;
  onChangeSearch: (q: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  activeCategory: 'All' | ClothingCategory;
  onSelectCategory: (cat: 'All' | ClothingCategory) => void;
  peekOriginals: boolean;
  onTogglePeekOriginals?: () => void;
  editMode: boolean;
  copyOverrides: Record<string, string>;
  onSaveCopyOverride: (id: string, val: string | null) => void;
  onOpenItem: (item: ClosetItem) => void;
  onFlagItem?: (item: ClosetItem) => void;
  onOpenFlaggedDrawer?: () => void;
  onZoomImage: (target: LightboxImageTarget) => void;
  onGoUpload: () => void;
  onGoInbox: () => void;
  onQuickAddManual: () => void;
  onAskStylist?: (prompt: string) => void;
}

export const ClosetCatalogView: React.FC<ClosetCatalogViewProps> = ({
  items,
  palette,
  archivedIds,
  activeWornIds = [],
  glassesOn = false,
  ponytailOn = false,
  pendingEmailsCount,
  searchQuery,
  onChangeSearch,
  activeCategory,
  onSelectCategory,
  peekOriginals,
  onTogglePeekOriginals,
  onOpenItem,
  onFlagItem,
  onOpenFlaggedDrawer,
  onZoomImage,
  onGoUpload,
  onGoInbox,
  onQuickAddManual,
  onAskStylist,
}) => {
  const [filters, setFilters] = useState<UnifiedFilterState>(() => {
    const fam = categoryToFamilyId(activeCategory);
    return fam ? { ...EMPTY_UNIFIED_FILTERS, itemFamilies: [fam] } : EMPTY_UNIFIED_FILTERS;
  });
  const [showArchived, setShowArchived] = useState<boolean>(false);
  const [showFlaggedOnly, setShowFlaggedOnly] = useState<boolean>(false);
  const [showWornCards, setShowWornCards] = useState<boolean>(false);
  const [wornIndex, setWornIndex] = useState<Map<string, StarterOutfitEntry>>(() => new Map());
  const [sortMode, setSortMode] = useState<'category' | 'newest' | 'updated' | 'brand'>('category');

  useEffect(() => {
    let cancelled = false;
    void fetchItemWornIndex().then((idx) => {
      if (!cancelled) setWornIndex(idx);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const archivedSet = useMemo(() => new Set(archivedIds), [archivedIds]);

  const activeClosetItems = useMemo(
    () => items.filter((i) => !i.archived && !archivedSet.has(i.id)),
    [items, archivedSet],
  );
  const archivedClosetItems = useMemo(
    () => items.filter((i) => Boolean(i.archived) || archivedSet.has(i.id)),
    [items, archivedSet],
  );
  const flaggedClosetItems = useMemo(
    () => activeClosetItems.filter((i) => Boolean(i.flagged)),
    [activeClosetItems],
  );

  const scopePool = showArchived ? archivedClosetItems : activeClosetItems;

  const itemTaxonomyMap = useMemo(() => {
    const stylesMap = new Map<string, Set<string>>();
    const microMap = new Map<string, Set<string>>();
    for (const it of scopePool) {
      stylesMap.set(it.id, new Set(inferItemStyles(it)));
      microMap.set(it.id, new Set(inferItemMicroCategories(it)));
    }
    return { stylesMap, microMap };
  }, [scopePool]);

  const anchorBuckets = useMemo(() => {
    const out = getSelectedColorAnchorBuckets(filters);
    if (out.length === 0 && activeWornIds.length > 0) {
      const byId = new Map(scopePool.map((i) => [i.id, i]));
      for (const wid of activeWornIds) {
        const w = byId.get(wid);
        if (w) out.push(detectGarmentColorBucket(w));
      }
    }
    return Array.from(new Set(out));
  }, [filters, activeWornIds, scopePool]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopePool.filter((it) => {
      if (showFlaggedOnly && !it.flagged) return false;
      if (!itemMatchesUnifiedFilters(it, filters, palette, anchorBuckets)) return false;
      if (q) {
        const styleLabels = Array.from(itemTaxonomyMap.stylesMap.get(it.id) ?? [])
          .map((id) => STYLE_DEFINITIONS.find((d) => d.id === id)?.label ?? '')
          .join(' ');
        const microLabels = Array.from(itemTaxonomyMap.microMap.get(it.id) ?? [])
          .map((id) => MICRO_CATEGORY_DEFINITIONS.find((d) => d.id === id)?.label ?? '')
          .join(' ');
        const hay =
          `${it.name} ${it.category} ${it.subcategory} ${it.color} ${it.pattern} ${it.designer} ${it.size} ${it.material} ${it.fitNote ?? ''} ${it.weightNote ?? ''} ${it.notes ?? ''} ${it.flagNote ?? ''} ${(it.flagReasons ?? []).join(' ')} ${styleLabels} ${microLabels}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [scopePool, showFlaggedOnly, filters, palette, anchorBuckets, itemTaxonomyMap, searchQuery]);

  const sortedFlatItems = useMemo(() => {
    if (sortMode === 'category') return filteredItems;
    const copy = [...filteredItems];
    if (sortMode === 'newest') {
      copy.sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
    } else if (sortMode === 'updated') {
      copy.sort(
        (a, b) =>
          Date.parse(b.updatedAt || b.createdAt || '') -
          Date.parse(a.updatedAt || a.createdAt || ''),
      );
    } else if (sortMode === 'brand') {
      copy.sort((a, b) => {
        const da = a.designer && a.designer !== 'Unknown' ? a.designer : 'ZZZ';
        const db = b.designer && b.designer !== 'Unknown' ? b.designer : 'ZZZ';
        return da.localeCompare(db) || a.name.localeCompare(b.name);
      });
    }
    return copy;
  }, [filteredItems, sortMode]);

  // Default hierarchical grouping: Category -> Subcategory -> Color
  const groupedHierarchy = useMemo(
    () => groupItemsByCategorySubcategoryColor(filteredItems),
    [filteredItems],
  );

  const hasActiveFilters =
    !isUnifiedFilterEmpty(filters) || showArchived || showFlaggedOnly || Boolean(searchQuery.trim());

  const activeStyleObj =
    filters.styles.length > 0
      ? STYLE_DEFINITIONS.find((s) => s.id === filters.styles[0])
      : undefined;
  const activeComboObj =
    filters.combos.length > 0
      ? COMBINATION_STYLE_DEFINITIONS.find((c) => c.id === filters.combos[0])
      : undefined;

  const resetAllFilters = () => {
    setFilters(EMPTY_UNIFIED_FILTERS);
    onSelectCategory('All');
    setShowArchived(false);
    setShowFlaggedOnly(false);
    onChangeSearch('');
  };

  const utilBtnStyle = (active = false): React.CSSProperties => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    height: 34,
    padding: '0 11px',
    borderRadius: 999,
    fontSize: 12,
    fontWeight: active ? 600 : 500,
    border: active ? '1px solid var(--accent)' : '1px solid var(--line)',
    background: active ? 'var(--accent-soft)' : 'var(--surface)',
    color: active ? 'var(--accent)' : 'var(--ink-2)',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    flexShrink: 0,
  });

  const resolveWornUrl = (item: ClosetItem): string | undefined => {
    if (!showWornCards) return undefined;
    const ent = wornIndex.get(item.id);
    if (!ent) return undefined;
    const owner = item.owner || 'robbie';
    const rel =
      owner === 'robbie' && glassesOn && ent.glassesImageUrl
        ? ent.glassesImageUrl
        : owner === 'briar' && ponytailOn && ent.ponytailImageUrl
          ? ent.ponytailImageUrl
          : ent.imageUrl;
    return publicTryOnAssetUrl(rel);
  };

  const renderGarmentCard = (item: ClosetItem) => (
    <GarmentCard
      key={item.id}
      item={item}
      isSelected={activeWornIds.includes(item.id)}
      activeFilterStyles={filters.styles}
      peekOriginals={peekOriginals}
      wornPreviewUrl={resolveWornUrl(item)}
      showExtendedMeta
      primaryActionLabel={`Open ${item.name}`}
      onPrimaryClick={onOpenItem}
      onZoomImage={onZoomImage}
      onFlagItem={onFlagItem}
    />
  );

  return (
    <section aria-label="Closet catalog" style={{ paddingBottom: 48 }}>
      <div className="filter-bar" style={{ gap: 10, marginBottom: 14 }}>
        <UnifiedFilterBar
          items={scopePool}
          palette={palette}
          filters={filters}
          onChange={(next) => {
            setFilters(next);
            if (activeCategory !== 'All') onSelectCategory('All');
          }}
          hasExtraActive={showArchived || showFlaggedOnly || Boolean(searchQuery.trim())}
          onResetExtra={() => {
            setShowArchived(false);
            setShowFlaggedOnly(false);
            onChangeSearch('');
            onSelectCategory('All');
          }}
          trailingActions={
            <>
              {wornIndex.size > 0 && (
                <button
                  id="btn-closet-toggle-worn"
                  type="button"
                  onClick={() => {
                    if (peekOriginals && onTogglePeekOriginals) onTogglePeekOriginals();
                    setShowWornCards((v) => !v);
                  }}
                  style={utilBtnStyle(showWornCards && !peekOriginals)}
                  title="Switch Full Closet grid between studio flat-lays and Virtual Try-On avatars"
                >
                  <User size={13} />
                  <span>{showWornCards && !peekOriginals ? 'View: Worn' : 'View: Flat-Lay'}</span>
                </button>
              )}
              {onTogglePeekOriginals && (
                <button
                  id="btn-closet-toggle-originals"
                  type="button"
                  onClick={onTogglePeekOriginals}
                  style={utilBtnStyle(peekOriginals)}
                  title="Compare with the original closet photos from Google Drive"
                >
                  <Camera size={13} />
                  <span>{peekOriginals ? 'Originals: On' : 'Originals'}</span>
                </button>
              )}
              {(flaggedClosetItems.length > 0 || showFlaggedOnly) && (
                <button
                  id="btn-filter-flagged-closet"
                  type="button"
                  onClick={() => setShowFlaggedOnly((v) => !v)}
                  style={
                    showFlaggedOnly
                      ? {
                          ...utilBtnStyle(true),
                          borderColor: '#c5221f',
                          background: '#fce8e6',
                          color: '#b3261e',
                        }
                      : utilBtnStyle(false)
                  }
                >
                  <Flag size={13} fill={showFlaggedOnly ? 'currentColor' : 'none'} />
                  <span>Flagged ({flaggedClosetItems.length})</span>
                </button>
              )}
              {flaggedClosetItems.length > 0 && onOpenFlaggedDrawer && (
                <button
                  type="button"
                  onClick={onOpenFlaggedDrawer}
                  style={utilBtnStyle(false)}
                  title="Copy or manage flagged items list"
                >
                  <span>Fix List</span>
                </button>
              )}
              {pendingEmailsCount > 0 && (
                <button
                  id="btn-hero-inbox"
                  type="button"
                  onClick={onGoInbox}
                  style={utilBtnStyle(false)}
                >
                  <MailCheck size={13} />
                  <span>Inbox ({pendingEmailsCount})</span>
                </button>
              )}
              {(archivedClosetItems.length > 0 || showArchived) && (
                <button
                  type="button"
                  onClick={() => setShowArchived((v) => !v)}
                  style={utilBtnStyle(showArchived)}
                >
                  <Archive size={13} />
                  <span>Archive ({archivedClosetItems.length})</span>
                </button>
              )}
              <button
                id="btn-hero-upload"
                type="button"
                onClick={onGoUpload}
                style={utilBtnStyle(false)}
                title="Add clothing photo"
              >
                <Camera size={13} />
                <span>Add Photo</span>
              </button>
              <button
                id="btn-add-manual"
                type="button"
                onClick={onQuickAddManual}
                style={utilBtnStyle(false)}
                title="Add clothing manually"
              >
                <Plus size={13} />
                <span>Manual</span>
              </button>
              {(activeStyleObj || activeComboObj) && onAskStylist && (
                <button
                  type="button"
                  className="btn btn--sm btn--primary"
                  style={{ flexShrink: 0, height: 34 }}
                  onClick={() => {
                    const parts = [
                      activeComboObj ? activeComboObj.shortLabel.toLowerCase() : '',
                      activeStyleObj ? activeStyleObj.label.toLowerCase() : '',
                    ].filter(Boolean);
                    onAskStylist(`Package 2 complete ${parts.join(' ')} outfits from my closet`);
                  }}
                >
                  <Sparkles size={12} />
                  <span>Build Outfits</span>
                </button>
              )}
            </>
          }
        />
      </div>

      {/* Sort & Summary Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
          marginBottom: 12,
        }}
      >
        <div style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>
          Showing <strong style={{ color: 'var(--ink)' }}>{filteredItems.length}</strong>{' '}
          {filteredItems.length === 1 ? 'piece' : 'pieces'} · Tap any piece to prompt edits or generate ways to wear
        </div>

        <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }} role="group" aria-label="Sort closet items">
          {(
            [
              { id: 'category', label: 'By Category' },
              { id: 'newest', label: 'Newest Added' },
              { id: 'updated', label: 'Recently Edited' },
              { id: 'brand', label: 'Brand A–Z' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSortMode(opt.id)}
              style={utilBtnStyle(sortMode === opt.id)}
            >
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Quick Category Jump Pills when grouped by category */}
      {sortMode === 'category' && groupedHierarchy.length > 1 && (
        <nav
          aria-label="Jump to clothing category"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            overflowX: 'auto',
            paddingBottom: 6,
            marginBottom: 18,
          }}
        >
          {groupedHierarchy.map((grp) => (
            <a
              key={grp.familyId}
              href={`#closet-cat-${grp.familyId}`}
              onClick={(e) => {
                e.preventDefault();
                document
                  .getElementById(`closet-cat-${grp.familyId}`)
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                height: 32,
                padding: '0 12px',
                borderRadius: 999,
                fontSize: 12.5,
                fontWeight: 500,
                background: 'var(--bg-band)',
                border: '1px solid var(--line)',
                color: 'var(--ink)',
                textDecoration: 'none',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              <span>{grp.categoryLabel}</span>
              <span style={{ fontSize: 11.5, color: 'var(--ink-2)' }}>{grp.totalCount}</span>
            </a>
          ))}
        </nav>
      )}

      {filteredItems.length === 0 ? (
        <div
          style={{
            padding: '56px 24px',
            textAlign: 'center',
            borderRadius: 'var(--radius)',
            border: '1px dashed var(--line-strong)',
            background: 'var(--surface-subtle)',
          }}
        >
          <h2 style={{ fontSize: 21, marginBottom: 8 }}>
            {showArchived ? 'No pieces staged in Archive / Donate' : 'No garments match these filters'}
          </h2>
          <p style={{ color: 'var(--ink-2)', marginBottom: 18 }}>
            {showArchived
              ? 'Open any garment and tap Archive / Donate to move items out of your active rotation without deleting them.'
              : 'Clear a filter or add new clothing photos.'}
          </p>
          <div style={{ display: 'inline-flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
            {showArchived ? (
              <button type="button" className="btn btn--primary" onClick={() => setShowArchived(false)}>
                Back to Active Closet
              </button>
            ) : hasActiveFilters ? (
              <button type="button" className="btn btn--primary" onClick={resetAllFilters}>
                Reset Filters
              </button>
            ) : (
              <button type="button" className="btn btn--primary" onClick={onGoUpload}>
                <Camera size={15} />
                Add Clothing
              </button>
            )}
          </div>
        </div>
      ) : sortMode !== 'category' ? (
        <div className="closet-grid">
          {sortedFlatItems.map((item) => renderGarmentCard(item))}
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 36 }}>
          {groupedHierarchy.map((grp) => (
            <section
              key={grp.familyId}
              id={`closet-cat-${grp.familyId}`}
              style={{ scrollMarginTop: 92 }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  justifyContent: 'space-between',
                  gap: 12,
                  paddingBottom: 10,
                  marginBottom: 18,
                  borderBottom: '1px solid var(--line)',
                }}
              >
                <h2
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: 'clamp(19px, 2.2vw, 23px)',
                    fontWeight: 500,
                    letterSpacing: '-0.015em',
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

                    <div className="closet-grid">
                      {sub.items.map((item) => renderGarmentCard(item))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </section>
  );
};
