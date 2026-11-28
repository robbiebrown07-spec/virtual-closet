import React, { useMemo, useState } from 'react';
import {
  Archive,
  Camera,
  Heart,
  Layers,
  MailCheck,
  Maximize2,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import type { ClosetItem, ClothingCategory, ClothingPattern } from '../types';
import { matchItemToPalette, type OwnerColorPalette } from '../lib/best-colors';
import {
  COMBINATION_STYLE_DEFINITIONS,
  detectGarmentColorBucket,
  inferItemMicroCategories,
  inferItemStyles,
  itemMatchesCombinationStyleInCloset,
  MICRO_CATEGORY_DEFINITIONS,
  MICRO_CATEGORY_GROUPS,
  STYLE_DEFINITIONS,
  STYLE_GROUPS,
} from '../lib/style-taxonomy';
import type { LightboxImageTarget } from './ImageLightboxModal';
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

const COLOR_SWATCHES: Array<{ label: string; hex: string; bucket: string }> = [
  { label: 'Navy', hex: '#1f2d44', bucket: 'navy' },
  { label: 'Blue', hex: '#5b8ec9', bucket: 'blue' },
  { label: 'White / Cream', hex: '#f2efe9', bucket: 'white' },
  { label: 'Grey / Black', hex: '#4a4e54', bucket: 'grey' },
  { label: 'Green / Olive', hex: '#5e6b54', bucket: 'green' },
  { label: 'Brown / Tan', hex: '#9f876c', bucket: 'camel' },
  { label: 'Red / Rust', hex: '#98432b', bucket: 'rust' },
];

interface ClosetCatalogViewProps {
  items: ClosetItem[];
  palette: OwnerColorPalette;
  archivedIds: string[];
  activeWornIds?: string[];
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
  onAskStylist?: (prompt: string) => void;
}

export const ClosetCatalogView: React.FC<ClosetCatalogViewProps> = ({
  items,
  palette,
  archivedIds,
  activeWornIds = [],
  pendingEmailsCount,
  searchQuery,
  onChangeSearch,
  activeCategory,
  onSelectCategory,
  peekOriginals,
  onOpenItem,
  onZoomImage,
  onGoUpload,
  onGoInbox,
  onQuickAddManual,
  onAskStylist,
}) => {
  const [selectedColor, setSelectedColor] = useState<string>('All');
  const [selectedPattern, setSelectedPattern] = useState<'All' | ClothingPattern>('All');
  const [selectedDesigner, setSelectedDesigner] = useState<string>('All');
  const [selectedStyle, setSelectedStyle] = useState<string>('All');
  const [selectedMicroCat, setSelectedMicroCat] = useState<string>('All');
  const [selectedComboStyle, setSelectedComboStyle] = useState<string>('All');
  const [bestColorsOnly, setBestColorsOnly] = useState<boolean>(false);
  const [showArchived, setShowArchived] = useState<boolean>(false);
  const [moreFiltersOpen, setMoreFiltersOpen] = useState<boolean>(false);
  const [taxonomyBrowserOpen, setTaxonomyBrowserOpen] = useState<boolean>(false);
  const [taxonomyTab, setTaxonomyTab] = useState<'styles' | 'categories' | 'combinations'>('styles');
  const [taxonomySearch, setTaxonomySearch] = useState<string>('');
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

  // Precompute style & micro-category memberships for fast counts & filtering
  const itemTaxonomyMap = useMemo(() => {
    const stylesMap = new Map<string, Set<string>>();
    const microMap = new Map<string, Set<string>>();
    const styleCounts = new Map<string, number>();
    const microCounts = new Map<string, number>();

    for (const it of scopePool) {
      const sList = inferItemStyles(it);
      const mList = inferItemMicroCategories(it);
      stylesMap.set(it.id, new Set(sList));
      microMap.set(it.id, new Set(mList));
      for (const s of sList) styleCounts.set(s, (styleCounts.get(s) ?? 0) + 1);
      for (const m of mList) microCounts.set(m, (microCounts.get(m) ?? 0) + 1);
    }

    return { stylesMap, microMap, styleCounts, microCounts };
  }, [scopePool]);

  const anchorBuckets = useMemo(() => {
    const out: string[] = [];
    if (selectedColor !== 'All') {
      const sw = COLOR_SWATCHES.find((s) => s.label === selectedColor);
      if (sw) out.push(sw.bucket);
    } else if (activeWornIds.length > 0) {
      const byId = new Map(scopePool.map((i) => [i.id, i]));
      for (const wid of activeWornIds) {
        const w = byId.get(wid);
        if (w) out.push(detectGarmentColorBucket(w));
      }
    }
    return Array.from(new Set(out));
  }, [selectedColor, activeWornIds, scopePool]);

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
      if (selectedStyle !== 'All' && !itemTaxonomyMap.stylesMap.get(it.id)?.has(selectedStyle)) {
        return false;
      }
      if (selectedMicroCat !== 'All' && !itemTaxonomyMap.microMap.get(it.id)?.has(selectedMicroCat)) {
        return false;
      }
      if (
        selectedComboStyle !== 'All' &&
        !itemMatchesCombinationStyleInCloset(it, selectedComboStyle, anchorBuckets)
      ) {
        return false;
      }
      if (bestColorsOnly) {
        const pm = matchItemToPalette(it, palette);
        if (!pm || !pm.isStrongMatch) return false;
      }
      if (q) {
        const styleLabels = Array.from(itemTaxonomyMap.stylesMap.get(it.id) ?? [])
          .map((id) => STYLE_DEFINITIONS.find((d) => d.id === id)?.label ?? '')
          .join(' ');
        const microLabels = Array.from(itemTaxonomyMap.microMap.get(it.id) ?? [])
          .map((id) => MICRO_CATEGORY_DEFINITIONS.find((d) => d.id === id)?.label ?? '')
          .join(' ');
        const hay =
          `${it.name} ${it.category} ${it.subcategory} ${it.color} ${it.pattern} ${it.designer} ${it.size} ${it.material} ${it.notes ?? ''} ${styleLabels} ${microLabels}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    scopePool,
    activeCategory,
    selectedColor,
    selectedPattern,
    selectedDesigner,
    selectedStyle,
    selectedMicroCat,
    selectedComboStyle,
    bestColorsOnly,
    palette,
    anchorBuckets,
    itemTaxonomyMap,
    searchQuery,
  ]);

  const secondaryFilterCount =
    (selectedColor !== 'All' ? 1 : 0) +
    (selectedPattern !== 'All' ? 1 : 0) +
    (selectedDesigner !== 'All' ? 1 : 0) +
    (selectedStyle !== 'All' ? 1 : 0) +
    (selectedMicroCat !== 'All' ? 1 : 0) +
    (selectedComboStyle !== 'All' ? 1 : 0) +
    (bestColorsOnly ? 1 : 0) +
    (showArchived ? 1 : 0);

  const hasActiveFilters =
    activeCategory !== 'All' || secondaryFilterCount > 0 || Boolean(searchQuery.trim());

  const activeStyleObj = STYLE_DEFINITIONS.find((s) => s.id === selectedStyle);
  const activeMicroObj = MICRO_CATEGORY_DEFINITIONS.find((m) => m.id === selectedMicroCat);
  const activeComboObj = COMBINATION_STYLE_DEFINITIONS.find((c) => c.id === selectedComboStyle);

  const resetAllFilters = () => {
    onSelectCategory('All');
    setSelectedColor('All');
    setSelectedPattern('All');
    setSelectedDesigner('All');
    setSelectedStyle('All');
    setSelectedMicroCat('All');
    setSelectedComboStyle('All');
    setBestColorsOnly(false);
    setShowArchived(false);
    onChangeSearch('');
  };

  const taxQ = taxonomySearch.trim().toLowerCase();

  return (
    <section aria-label="Closet catalog">
      <div className="filter-bar" style={{ gap: 10, marginBottom: 14 }}>
        {/* Single Combined Horizontal Rail: Nested Filters Trigger + Category Pills */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            minWidth: 0,
          }}
        >
          <button
            id="btn-closet-filters"
            type="button"
            className={`cat-pill ${moreFiltersOpen || secondaryFilterCount > 0 ? 'is-active' : ''}`}
            onClick={() => setMoreFiltersOpen((v) => !v)}
            aria-expanded={moreFiltersOpen}
            style={{ flexShrink: 0 }}
          >
            <SlidersHorizontal size={14} />
            <span>Filters</span>
            {secondaryFilterCount > 0 && (
              <span className="cat-pill__count">{secondaryFilterCount}</span>
            )}
          </button>

          <div
            className="filter-bar__pills"
            role="tablist"
            aria-label="Clothing categories"
            style={{ flex: 1, minWidth: 0, paddingBottom: 0 }}
          >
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
                  style={{ flexShrink: 0 }}
                >
                  <span>{cat}</span>
                  <span className="cat-pill__count">{count}</span>
                </button>
              );
            })}

            {pendingEmailsCount > 0 && (
              <button
                id="btn-hero-inbox"
                type="button"
                className="cat-pill"
                onClick={onGoInbox}
                style={{ flexShrink: 0 }}
              >
                <MailCheck size={13} />
                <span>Inbox</span>
                <span className="cat-pill__count">{pendingEmailsCount}</span>
              </button>
            )}
          </div>
        </div>

        {/* Nested Collapsible Filter Drawer (Combines Style, Motif, Combination, Color, Brand, Pattern & Archive) */}
        {moreFiltersOpen && (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 18,
              background: 'var(--surface)',
              border: '1px solid var(--line-strong)',
              boxShadow: 'var(--shadow-1)',
              display: 'grid',
              gap: 10,
            }}
          >
            {/* Row 1: Best Colors + Color Swatches */}
            <div className="color-swatch-row" aria-label="Filter by color family">
              <button
                type="button"
                className={`color-chip ${bestColorsOnly ? 'is-active' : ''}`}
                onClick={() => setBestColorsOnly((v) => !v)}
              >
                <Sparkles size={12} />
                <span>Best Colors</span>
              </button>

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

            {/* Row 2: Compact Nested Selects for Style, Motif/Fabric, Combination, Brand & Pattern */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))',
                gap: 8,
              }}
            >
              <select
                id="filter-style"
                className="filter-bar__select"
                style={{ height: 36, fontSize: 12.5, padding: '0 10px' }}
                value={selectedStyle}
                onChange={(e) => setSelectedStyle(e.target.value)}
                aria-label="Filter by aesthetic style"
              >
                <option value="All">Style: All ({STYLE_DEFINITIONS.length})</option>
                {STYLE_GROUPS.map((grp) => (
                  <optgroup key={grp} label={grp}>
                    {STYLE_DEFINITIONS.filter((s) => s.group === grp).map((s) => {
                      const cnt = itemTaxonomyMap.styleCounts.get(s.id) ?? 0;
                      return (
                        <option key={s.id} value={s.id}>
                          {s.label} ({cnt})
                        </option>
                      );
                    })}
                  </optgroup>
                ))}
              </select>

              <select
                id="filter-micro-cat"
                className="filter-bar__select"
                style={{ height: 36, fontSize: 12.5, padding: '0 10px' }}
                value={selectedMicroCat}
                onChange={(e) => setSelectedMicroCat(e.target.value)}
                aria-label="Filter by detailed category, motif, or fabric"
              >
                <option value="All">Motif / Fabric: All ({MICRO_CATEGORY_DEFINITIONS.length})</option>
                {MICRO_CATEGORY_GROUPS.map((grp) => (
                  <optgroup key={grp} label={grp}>
                    {MICRO_CATEGORY_DEFINITIONS.filter((m) => m.group === grp).map((m) => {
                      const cnt = itemTaxonomyMap.microCounts.get(m.id) ?? 0;
                      return (
                        <option key={m.id} value={m.id}>
                          {m.label} ({cnt})
                        </option>
                      );
                    })}
                  </optgroup>
                ))}
              </select>

              <select
                id="filter-combo-style"
                className="filter-bar__select"
                style={{ height: 36, fontSize: 12.5, padding: '0 10px' }}
                value={selectedComboStyle}
                onChange={(e) => setSelectedComboStyle(e.target.value)}
                aria-label="Filter by outfit combination style"
              >
                <option value="All">Combination: All ({COMBINATION_STYLE_DEFINITIONS.length})</option>
                {COMBINATION_STYLE_DEFINITIONS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>

              <select
                id="filter-designer"
                className="filter-bar__select"
                style={{ height: 36, fontSize: 12.5, padding: '0 10px' }}
                value={selectedDesigner}
                onChange={(e) => setSelectedDesigner(e.target.value)}
                aria-label="Filter by designer"
              >
                <option value="All">Brand: All Designers</option>
                {designersList.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <select
                id="filter-pattern"
                className="filter-bar__select"
                style={{ height: 36, fontSize: 12.5, padding: '0 10px' }}
                value={selectedPattern}
                onChange={(e) => setSelectedPattern(e.target.value as 'All' | ClothingPattern)}
                aria-label="Filter by pattern"
              >
                <option value="All">Pattern: All</option>
                <option value="Solid">Solid</option>
                <option value="Stripe">Stripe</option>
                <option value="Tartan">Tartan</option>
                <option value="Plaid / Check">Plaid / Check</option>
                <option value="Heathered / Donegal">Heathered / Donegal</option>
                <option value="Herringbone">Herringbone</option>
                <option value="Waffle / Textured">Waffle / Textured</option>
                <option value="Micro-Print">Micro-Print</option>
                <option value="Graphic">Graphic</option>
                <option value="Colorblock">Colorblock</option>
              </select>
            </div>

            {/* Row 3: Nested Tag Browser Toggle + Utility Actions */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                paddingTop: 4,
                borderTop: '1px solid var(--line)',
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                <button
                  type="button"
                  className={`color-chip ${taxonomyBrowserOpen ? 'is-active' : ''}`}
                  onClick={() => setTaxonomyBrowserOpen((v) => !v)}
                  aria-expanded={taxonomyBrowserOpen}
                >
                  <Tag size={12} />
                  <span>{taxonomyBrowserOpen ? 'Hide Tag Directory' : 'Browse All Tags'}</span>
                </button>

                <button
                  type="button"
                  className={`color-chip ${showArchived ? 'is-active' : ''}`}
                  onClick={() => setShowArchived((v) => !v)}
                >
                  <Archive size={12} />
                  <span>Archive ({archivedClosetItems.length})</span>
                </button>

                <button
                  id="btn-hero-upload"
                  type="button"
                  className="color-chip"
                  onClick={onGoUpload}
                >
                  <Camera size={12} />
                  <span>Add Photo</span>
                </button>

                <button
                  id="btn-add-manual"
                  type="button"
                  className="color-chip"
                  onClick={onQuickAddManual}
                >
                  <Plus size={12} />
                  <span>Manual Entry</span>
                </button>
              </div>

              <div style={{ display: 'flex', gap: 6 }}>
                {hasActiveFilters && (
                  <button type="button" className="btn btn--sm" onClick={resetAllFilters}>
                    <X size={13} />
                    <span>Reset</span>
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn--sm btn--primary"
                  onClick={() => setMoreFiltersOpen(false)}
                >
                  Done
                </button>
              </div>
            </div>

            {/* Optional Nested Visual Tag Directory */}
            {taxonomyBrowserOpen && (
              <div
                style={{
                  padding: 12,
                  borderRadius: 14,
                  background: 'var(--bg-band)',
                  border: '1px solid var(--line)',
                  display: 'grid',
                  gap: 10,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className={`btn btn--sm ${taxonomyTab === 'styles' ? 'btn--primary' : ''}`}
                      onClick={() => setTaxonomyTab('styles')}
                    >
                      Styles ({STYLE_DEFINITIONS.length})
                    </button>
                    <button
                      type="button"
                      className={`btn btn--sm ${taxonomyTab === 'categories' ? 'btn--primary' : ''}`}
                      onClick={() => setTaxonomyTab('categories')}
                    >
                      Motifs &amp; Fabrics ({MICRO_CATEGORY_DEFINITIONS.length})
                    </button>
                    <button
                      type="button"
                      className={`btn btn--sm ${taxonomyTab === 'combinations' ? 'btn--primary' : ''}`}
                      onClick={() => setTaxonomyTab('combinations')}
                    >
                      Combinations ({COMBINATION_STYLE_DEFINITIONS.length})
                    </button>
                  </div>

                  <input
                    type="search"
                    value={taxonomySearch}
                    onChange={(e) => setTaxonomySearch(e.target.value)}
                    placeholder="Filter tags…"
                    style={{
                      flex: '0 1 200px',
                      height: 30,
                      padding: '0 10px',
                      borderRadius: 999,
                      border: '1px solid var(--line-strong)',
                      background: 'var(--surface)',
                      color: 'var(--ink)',
                      fontSize: 12,
                    }}
                  />
                </div>

                {taxonomyTab === 'styles' && (
                  <div style={{ display: 'grid', gap: 8 }}>
                    {STYLE_GROUPS.map((grp) => {
                      const entries = STYLE_DEFINITIONS.filter(
                        (s) =>
                          s.group === grp &&
                          (!taxQ || `${s.label} ${s.description}`.toLowerCase().includes(taxQ)),
                      );
                      if (entries.length === 0) return null;
                      return (
                        <div key={grp}>
                          <div
                            style={{
                              fontSize: 11,
                              fontWeight: 700,
                              textTransform: 'uppercase',
                              letterSpacing: '0.06em',
                              color: 'var(--ink-2)',
                              marginBottom: 4,
                            }}
                          >
                            {grp}
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                            {entries.map((s) => {
                              const active = selectedStyle === s.id;
                              const cnt = itemTaxonomyMap.styleCounts.get(s.id) ?? 0;
                              return (
                                <button
                                  key={s.id}
                                  type="button"
                                  className={`color-chip ${active ? 'is-active' : ''}`}
                                  onClick={() => setSelectedStyle(active ? 'All' : s.id)}
                                  title={s.description}
                                >
                                  <span>{s.label}</span>
                                  <span style={{ opacity: 0.7, fontSize: 11 }}>({cnt})</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {taxonomyTab === 'categories' && (
                  <div style={{ display: 'grid', gap: 8 }}>
                    {MICRO_CATEGORY_GROUPS.map((grp) => {
                      const entries = MICRO_CATEGORY_DEFINITIONS.filter(
                        (m) =>
                          m.group === grp &&
                          (!taxQ || `${m.label} ${m.description}`.toLowerCase().includes(taxQ)),
                      );
                      if (entries.length === 0) return null;
                      return (
                        <div key={grp}>
                          <div
                            style={{
                              fontSize: 11,
                              fontWeight: 700,
                              textTransform: 'uppercase',
                              letterSpacing: '0.06em',
                              color: 'var(--ink-2)',
                              marginBottom: 4,
                            }}
                          >
                            {grp}
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                            {entries.map((m) => {
                              const active = selectedMicroCat === m.id;
                              const cnt = itemTaxonomyMap.microCounts.get(m.id) ?? 0;
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  className={`color-chip ${active ? 'is-active' : ''}`}
                                  onClick={() => setSelectedMicroCat(active ? 'All' : m.id)}
                                  title={m.description}
                                >
                                  <span>{m.label}</span>
                                  <span style={{ opacity: 0.7, fontSize: 11 }}>({cnt})</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {taxonomyTab === 'combinations' && (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                      gap: 6,
                    }}
                  >
                    {COMBINATION_STYLE_DEFINITIONS.filter(
                      (c) => !taxQ || `${c.label} ${c.description}`.toLowerCase().includes(taxQ),
                    ).map((c) => {
                      const active = selectedComboStyle === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setSelectedComboStyle(active ? 'All' : c.id)}
                          style={{
                            textAlign: 'left',
                            padding: '8px 10px',
                            borderRadius: 12,
                            border: active ? '2px solid var(--accent)' : '1px solid var(--line)',
                            background: active ? 'var(--accent-soft)' : 'var(--surface)',
                            cursor: 'pointer',
                            display: 'grid',
                            gap: 2,
                          }}
                        >
                          <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink)' }}>
                            {c.label}
                          </span>
                          <span style={{ fontSize: 11.5, color: 'var(--ink-2)', lineHeight: 1.3 }}>
                            {c.description}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Slim 1-Line Active Filter Pills (Only shown when nested filters are active & drawer is closed) */}
        {!moreFiltersOpen && secondaryFilterCount > 0 && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 6,
            }}
          >
            {bestColorsOnly && (
              <span className="color-chip is-active">
                <span>Best Colors</span>
                <button
                  type="button"
                  onClick={() => setBestColorsOnly(false)}
                  aria-label="Clear Best Colors"
                  style={{ border: 'none', background: 'none', color: 'inherit', padding: 0, cursor: 'pointer', display: 'inline-flex' }}
                >
                  <X size={12} />
                </button>
              </span>
            )}
            {selectedColor !== 'All' && (
              <span className="color-chip is-active">
                <span>{selectedColor}</span>
                <button
                  type="button"
                  onClick={() => setSelectedColor('All')}
                  aria-label="Clear color filter"
                  style={{ border: 'none', background: 'none', color: 'inherit', padding: 0, cursor: 'pointer', display: 'inline-flex' }}
                >
                  <X size={12} />
                </button>
              </span>
            )}
            {activeStyleObj && (
              <span className="color-chip is-active">
                <span>{activeStyleObj.label}</span>
                <button
                  type="button"
                  onClick={() => setSelectedStyle('All')}
                  aria-label="Clear style filter"
                  style={{ border: 'none', background: 'none', color: 'inherit', padding: 0, cursor: 'pointer', display: 'inline-flex' }}
                >
                  <X size={12} />
                </button>
              </span>
            )}
            {activeMicroObj && (
              <span className="color-chip is-active">
                <span>{activeMicroObj.label}</span>
                <button
                  type="button"
                  onClick={() => setSelectedMicroCat('All')}
                  aria-label="Clear motif filter"
                  style={{ border: 'none', background: 'none', color: 'inherit', padding: 0, cursor: 'pointer', display: 'inline-flex' }}
                >
                  <X size={12} />
                </button>
              </span>
            )}
            {activeComboObj && (
              <span className="color-chip is-active">
                <Layers size={11} />
                <span>{activeComboObj.shortLabel}</span>
                <button
                  type="button"
                  onClick={() => setSelectedComboStyle('All')}
                  aria-label="Clear combination filter"
                  style={{ border: 'none', background: 'none', color: 'inherit', padding: 0, cursor: 'pointer', display: 'inline-flex' }}
                >
                  <X size={12} />
                </button>
              </span>
            )}
            {selectedDesigner !== 'All' && (
              <span className="color-chip is-active">
                <span>{selectedDesigner}</span>
                <button
                  type="button"
                  onClick={() => setSelectedDesigner('All')}
                  aria-label="Clear designer filter"
                  style={{ border: 'none', background: 'none', color: 'inherit', padding: 0, cursor: 'pointer', display: 'inline-flex' }}
                >
                  <X size={12} />
                </button>
              </span>
            )}
            {selectedPattern !== 'All' && (
              <span className="color-chip is-active">
                <span>{selectedPattern}</span>
                <button
                  type="button"
                  onClick={() => setSelectedPattern('All')}
                  aria-label="Clear pattern filter"
                  style={{ border: 'none', background: 'none', color: 'inherit', padding: 0, cursor: 'pointer', display: 'inline-flex' }}
                >
                  <X size={12} />
                </button>
              </span>
            )}
            {showArchived && (
              <span className="color-chip is-active">
                <span>Archive</span>
                <button
                  type="button"
                  onClick={() => setShowArchived(false)}
                  aria-label="Exit archive view"
                  style={{ border: 'none', background: 'none', color: 'inherit', padding: 0, cursor: 'pointer', display: 'inline-flex' }}
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {(activeStyleObj || activeMicroObj || activeComboObj) && onAskStylist && (
              <button
                type="button"
                className="btn btn--sm btn--primary"
                style={{ padding: '3px 10px', fontSize: 12 }}
                onClick={() => {
                  const parts = [
                    activeComboObj ? activeComboObj.shortLabel.toLowerCase() : '',
                    activeStyleObj ? activeStyleObj.label.toLowerCase() : '',
                    activeMicroObj ? `featuring ${activeMicroObj.label.toLowerCase()}` : '',
                  ].filter(Boolean);
                  onAskStylist(`Package 2 complete ${parts.join(' ')} outfits from my closet`);
                }}
              >
                <Sparkles size={12} />
                <span>Build Outfits</span>
              </button>
            )}

            <button
              type="button"
              onClick={resetAllFilters}
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--ink-2)',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
                padding: '2px 6px',
              }}
            >
              Reset all
            </button>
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
      ) : (
        <div className="closet-grid">
          {filteredItems.map((item) => {
            const displayUrl =
              peekOriginals && item.originalPhotoUrl ? item.originalPhotoUrl : item.flatLayUrl;
            const showImg = Boolean(displayUrl) && !brokenImages[item.id];
            const itemStyles = Array.from(itemTaxonomyMap.stylesMap.get(item.id) ?? []);
            const primaryStyleLabel = itemStyles.length
              ? STYLE_DEFINITIONS.find(
                  (s) => s.id === (selectedStyle !== 'All' && itemStyles.includes(selectedStyle) ? selectedStyle : itemStyles[0]),
                )?.label.split('/')[0].trim()
              : null;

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
                        style={{ width: '88%', height: '88%', objectFit: 'contain' }}
                        onError={() => setBrokenImages((prev) => ({ ...prev, [item.id]: true }))}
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

                  <span
                    className="garment-card__cat-badge"
                    style={{ pointerEvents: 'none' }}
                  >
                    {item.subcategory || item.category}
                  </span>

                  {item.favorite && (
                    <span
                      style={{
                        position: 'absolute',
                        top: 10,
                        right: 10,
                        color: 'var(--g-red)',
                        pointerEvents: 'none',
                      }}
                    >
                      <Heart size={15} fill="currentColor" />
                    </span>
                  )}

                  {showImg && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onZoomImage({
                          src: displayUrl,
                          title: item.name,
                          subtitle: `${item.designer !== 'Unknown' ? `${item.designer} · ` : ''}${item.color}`,
                        });
                      }}
                      aria-label={`Expand ${item.name}`}
                      title="Expand & zoom"
                      style={{
                        position: 'absolute',
                        bottom: 10,
                        right: 10,
                        width: 32,
                        height: 32,
                        borderRadius: '50%',
                        border: '1px solid var(--line-strong)',
                        background: 'rgba(255, 255, 255, 0.94)',
                        color: '#202124',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
                        cursor: 'pointer',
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
                    width: '100%',
                    border: 'none',
                    background: 'transparent',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <div className="garment-card__meta-top">
                    <span className="garment-card__designer">
                      {item.designer !== 'Unknown' ? item.designer : item.category}
                    </span>
                    {item.size && item.size !== 'Unknown' && (
                      <span className="garment-card__size">{item.size}</span>
                    )}
                  </div>

                  <h3 className="garment-card__name">{item.name}</h3>

                  <div
                    className="garment-card__color-row"
                    style={{ justifyContent: 'space-between', gap: 6 }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                      <span
                        className="garment-card__swatch"
                        style={{ background: item.colorHex }}
                      />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.color}
                      </span>
                    </span>
                    {primaryStyleLabel && (
                      <span
                        style={{
                          fontSize: 11,
                          padding: '1px 7px',
                          borderRadius: 999,
                          background: 'var(--bg-band)',
                          border: '1px solid var(--line)',
                          color: 'var(--ink-2)',
                          flexShrink: 0,
                        }}
                      >
                        {primaryStyleLabel}
                      </span>
                    )}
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
