import React, { useMemo, useState } from 'react';
import { Archive, Camera, Heart, MailCheck, Maximize2, Plus, Search, SlidersHorizontal, X } from 'lucide-react';
import type { ClosetItem, ClothingCategory, ClothingPattern } from '../types';
import type { OwnerColorPalette } from '../lib/best-colors';
import type { LightboxImageTarget } from './ImageLightboxModal';
import { EditableText } from './EditableText';
import { GarmentFlatLaySvg } from './GarmentFlatLaySvg';

const CATEGORY_ORDER: Array<'All' | ClothingCategory> = [
  'All',
  'Tops',
  'Sweaters & Knits',
  'Bottoms',
  'Outerwear',
  'Tailoring & Formal',
  'Shoes',
  'Accessories',
];

const COLOR_SWATCHES: Array<{ label: string; hex: string }> = [
  { label: 'Navy', hex: '#1f2d44' },
  { label: 'Blue', hex: '#5b8ec9' },
  { label: 'White / Cream', hex: '#f2efe9' },
  { label: 'Grey / Black', hex: '#4a4e54' },
  { label: 'Green / Olive', hex: '#5e6b54' },
  { label: 'Brown / Tan', hex: '#9f876c' },
  { label: 'Red / Rust', hex: '#98432b' },
];

interface ClosetCatalogViewProps {
  items: ClosetItem[];
  palette: OwnerColorPalette;
  archivedIds: string[];
  pendingEmailsCount: number;
  flaggedReturnsCount: number;
  searchQuery: string;
  onChangeSearch: (q: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  activeCategory: 'All' | ClothingCategory;
  onSelectCategory: (cat: 'All' | ClothingCategory) => void;
  peekOriginals: boolean;
  editMode: boolean;
  copyOverrides: Record<string, string>;
  onSaveCopyOverride: (id: string, val: string | null) => void;
  onOpenItem: (item: ClosetItem) => void;
  onZoomImage: (target: LightboxImageTarget) => void;
  onGoUpload: () => void;
  onGoInbox: () => void;
  onQuickAddManual: () => void;
}

export const ClosetCatalogView: React.FC<ClosetCatalogViewProps> = ({
  items,
  archivedIds,
  pendingEmailsCount,
  searchQuery,
  onChangeSearch,
  searchInputRef,
  activeCategory,
  onSelectCategory,
  peekOriginals,
  editMode,
  copyOverrides,
  onSaveCopyOverride,
  onOpenItem,
  onZoomImage,
  onGoUpload,
  onGoInbox,
  onQuickAddManual,
}) => {
  const [selectedColor, setSelectedColor] = useState<string>('All');
  const [selectedPattern, setSelectedPattern] = useState<'All' | ClothingPattern>('All');
  const [selectedDesigner, setSelectedDesigner] = useState<string>('All');
  const [showArchived, setShowArchived] = useState<boolean>(false);
  const [moreFiltersOpen, setMoreFiltersOpen] = useState<boolean>(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const archivedSet = useMemo(() => new Set(archivedIds), [archivedIds]);

  const activeClosetItems = useMemo(
    () => items.filter((i) => !i.archived && !archivedSet.has(i.id)),
    [items, archivedSet],
  );
  const archivedClosetItems = useMemo(
    () => items.filter((i) => Boolean(i.archived) || archivedSet.has(i.id)),
    [items, archivedSet],
  );

  const scopePool = showArchived ? archivedClosetItems : activeClosetItems;

  const designersList = useMemo(() => {
    const counts = new Map<string, number>();
    for (const it of scopePool) {
      const d = it.designer || 'Unknown';
      counts.set(d, (counts.get(d) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([d]) => d);
  }, [scopePool]);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    map.set('All', scopePool.length);
    for (const it of scopePool) {
      map.set(it.category, (map.get(it.category) ?? 0) + 1);
    }
    return map;
  }, [scopePool]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopePool.filter((it) => {
      if (activeCategory !== 'All' && it.category !== activeCategory) return false;
      if (selectedColor !== 'All' && it.colorFamily !== selectedColor) return false;
      if (selectedPattern !== 'All' && it.pattern !== selectedPattern) return false;
      if (selectedDesigner !== 'All' && it.designer !== selectedDesigner) return false;
      if (q) {
        const hay = `${it.name} ${it.category} ${it.subcategory} ${it.color} ${it.pattern} ${it.designer} ${it.size} ${it.material} ${it.notes ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [scopePool, activeCategory, selectedColor, selectedPattern, selectedDesigner, searchQuery]);

  const secondaryFilterCount =
    (selectedColor !== 'All' ? 1 : 0) +
    (selectedPattern !== 'All' ? 1 : 0) +
    (selectedDesigner !== 'All' ? 1 : 0) +
    (showArchived ? 1 : 0);

  const hasActiveFilters =
    activeCategory !== 'All' || secondaryFilterCount > 0 || Boolean(searchQuery.trim());

  return (
    <section aria-labelledby="closet-hero-heading">
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          paddingBottom: 16,
          marginBottom: 18,
          borderBottom: '1px solid var(--line)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
          <EditableText
            id="hero.title"
            fallback="Closet"
            tag="h1"
            className="hero-band__title"
            editMode={editMode}
            overrides={copyOverrides}
            onSaveOverride={onSaveCopyOverride}
          />
          <span style={{ fontSize: 14, color: 'var(--ink-2)', fontWeight: 500 }}>
            {activeClosetItems.length} items
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button id="btn-hero-upload" type="button" className="btn btn--primary" onClick={onGoUpload}>
            <Camera size={15} />
            Add Clothing
          </button>
          {pendingEmailsCount > 0 && (
            <button id="btn-hero-inbox" type="button" className="btn" onClick={onGoInbox}>
              <MailCheck size={15} />
              Inbox ({pendingEmailsCount})
            </button>
          )}
        </div>
      </div>

      <div className="filter-bar">
        <div className="filter-bar__top">
          <div className="filter-bar__search">
            <Search size={16} className="filter-bar__search-icon" />
            <input
              id="closet-search-input"
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => onChangeSearch(e.target.value)}
              placeholder="Search shirt, color, brand, or size..."
              aria-label="Search wardrobe"
            />
            {!searchQuery ? (
              <span className="filter-bar__search-kbd">/</span>
            ) : (
              <button
                type="button"
                onClick={() => onChangeSearch('')}
                style={{
                  position: 'absolute',
                  right: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  border: 'none',
                  background: 'transparent',
                  padding: 4,
                  color: 'var(--ink-muted)',
                }}
                aria-label="Clear search"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <button
            type="button"
            className={`btn ${moreFiltersOpen || secondaryFilterCount > 0 ? 'btn--tonal' : ''}`}
            onClick={() => setMoreFiltersOpen((v) => !v)}
            aria-expanded={moreFiltersOpen}
          >
            <SlidersHorizontal size={15} />
            <span>
              Filters{secondaryFilterCount > 0 ? ` (${secondaryFilterCount})` : ''}
            </span>
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                onSelectCategory('All');
                setSelectedColor('All');
                setSelectedPattern('All');
                setSelectedDesigner('All');
                setShowArchived(false);
                onChangeSearch('');
              }}
            >
              <X size={14} />
              <span>Reset</span>
            </button>
          )}
        </div>

        <div className="filter-bar__pills" role="tablist" aria-label="Clothing categories">
          {CATEGORY_ORDER.map((cat) => {
            const count = categoryCounts.get(cat) ?? 0;
            if (cat !== 'All' && count === 0 && activeCategory !== cat) return null;
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                className={`cat-pill ${active ? 'is-active' : ''}`}
                onClick={() => onSelectCategory(cat)}
              >
                <span>{cat}</span>
                <span className="cat-pill__count">{count}</span>
              </button>
            );
          })}
        </div>

        {moreFiltersOpen && (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              paddingTop: 10,
              borderTop: '1px solid var(--line)',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <select
                id="filter-designer"
                className="filter-bar__select"
                value={selectedDesigner}
                onChange={(e) => setSelectedDesigner(e.target.value)}
                aria-label="Filter by designer"
              >
                <option value="All">All Designers</option>
                {designersList.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <select
                id="filter-pattern"
                className="filter-bar__select"
                value={selectedPattern}
                onChange={(e) => setSelectedPattern(e.target.value as 'All' | ClothingPattern)}
                aria-label="Filter by pattern"
              >
                <option value="All">All Patterns</option>
                <option value="Solid">Solid</option>
                <option value="Stripe">Stripe</option>
                <option value="Plaid / Check">Plaid / Check</option>
                <option value="Heathered / Donegal">Heathered / Donegal</option>
                <option value="Herringbone">Herringbone</option>
                <option value="Waffle / Textured">Waffle / Textured</option>
                <option value="Micro-Print">Micro-Print</option>
                <option value="Graphic">Graphic</option>
              </select>

              <button
                id="btn-add-manual"
                type="button"
                className="btn btn--sm"
                onClick={onQuickAddManual}
              >
                <Plus size={14} />
                Manual Entry
              </button>

              <button
                type="button"
                className={`color-chip ${showArchived ? 'is-active' : ''}`}
                onClick={() => setShowArchived((v) => !v)}
              >
                <Archive size={13} />
                <span>Archive / Donate ({archivedClosetItems.length})</span>
              </button>
            </div>

            <div className="color-swatch-row" aria-label="Filter by color family">
              {COLOR_SWATCHES.map((sw) => {
                const active = selectedColor === sw.label;
                return (
                  <button
                    key={sw.label}
                    type="button"
                    className={`color-chip ${active ? 'is-active' : ''}`}
                    onClick={() => setSelectedColor(active ? 'All' : sw.label)}
                  >
                    <span className="color-chip__dot" style={{ background: sw.hex }} />
                    <span>{sw.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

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
            ) : (
              <button type="button" className="btn btn--primary" onClick={onGoUpload}>
                <Camera size={15} />
                Add Clothing
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="closet-grid">
          {filteredItems.map((item) => {
            const displayUrl =
              peekOriginals && item.originalPhotoUrl ? item.originalPhotoUrl : item.flatLayUrl;
            const showImg = Boolean(displayUrl) && !brokenImages[item.id];

            return (
              <article key={item.id} id={`card-${item.id}`} className="garment-card" style={{ position: 'relative' }}>
                <div className="garment-card__stage" style={{ padding: 0 }}>
                  <button
                    type="button"
                    onClick={() => onOpenItem(item)}
                    aria-label={`Open ${item.name}`}
                    style={{
                      width: '100%',
                      height: '100%',
                      padding: 16,
                      border: 'none',
                      background: 'transparent',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    {showImg ? (
                      <img
                        src={displayUrl}
                        alt={`${item.name} (${item.color}, ${item.designer})`}
                        loading="lazy"
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [item.id]: true }))
                        }
                      />
                    ) : (
                      <div style={{ width: '78%', height: '78%' }}>
                        <GarmentFlatLaySvg
                          category={item.category}
                          subcategory={item.subcategory}
                          colorHex={item.colorHex}
                          pattern={item.pattern}
                        />
                      </div>
                    )}
                  </button>

                  <div className="garment-card__top-badges">
                    <span className="garment-card__mode-pill">{item.subcategory || item.category}</span>
                    {item.favorite && (
                      <Heart size={15} fill="#ea4335" color="#ea4335" aria-label="Favorite" />
                    )}
                  </div>

                  {showImg && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onZoomImage({
                          src: displayUrl,
                          title: item.name,
                          subtitle: `${item.designer !== 'Unknown' ? `${item.designer} · ` : ''}${item.color}${item.size && item.size !== 'Unknown' ? ` · Size ${item.size}` : ''}`,
                        });
                      }}
                      title="Expand & zoom image"
                      aria-label={`Expand and zoom ${item.name}`}
                      style={{
                        position: 'absolute',
                        right: 10,
                        bottom: 10,
                        width: 32,
                        height: 32,
                        borderRadius: 999,
                        border: '1px solid rgba(60,64,67,0.16)',
                        background: 'rgba(255,255,255,0.92)',
                        color: '#3c4043',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
                      }}
                    >
                      <Maximize2 size={14} />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onOpenItem(item)}
                  className="garment-card__body"
                  style={{
                    border: 'none',
                    background: 'transparent',
                    textAlign: 'left',
                    width: '100%',
                    cursor: 'pointer',
                  }}
                >
                  <div className="garment-card__designer-row">
                    <span className="garment-card__designer">
                      {item.designer !== 'Unknown' ? item.designer : item.category}
                    </span>
                    {item.size && item.size !== 'Unknown' && (
                      <span className="garment-card__size-badge">{item.size}</span>
                    )}
                  </div>

                  <div className="garment-card__name">{item.name}</div>

                  <div className="garment-card__specs">
                    <span
                      className="garment-card__swatch"
                      style={{ background: item.colorHex }}
                    />
                    <span>{item.color}</span>
                  </div>
                </button>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
