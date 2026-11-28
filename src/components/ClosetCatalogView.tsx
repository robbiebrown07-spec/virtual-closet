import React, { useMemo, useState } from 'react';
import {
  Archive,
  Camera,
  Heart,
  MailCheck,
  Maximize2,
  Plus,
  Sparkles,
} from 'lucide-react';
import type { ClosetItem, ClothingCategory } from '../types';
import type { OwnerColorPalette } from '../lib/best-colors';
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
  groupItemsByCategorySubcategoryColor,
  isUnifiedFilterEmpty,
  itemMatchesUnifiedFilters,
  type UnifiedFilterState,
} from '../lib/unified-filters';
import type { LightboxImageTarget } from './ImageLightboxModal';
import { GarmentFlatLaySvg } from './GarmentFlatLaySvg';
import { UnifiedFilterBar } from './UnifiedFilterBar';

function categoryToFamilyId(cat: 'All' | ClothingCategory): string | null {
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
  const [filters, setFilters] = useState<UnifiedFilterState>(() => {
    const fam = categoryToFamilyId(activeCategory);
    return fam ? { ...EMPTY_UNIFIED_FILTERS, itemFamilies: [fam] } : EMPTY_UNIFIED_FILTERS;
  });
  const [showArchived, setShowArchived] = useState<boolean>(false);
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
    const out: string[] = [];
    for (const sh of filters.colorShades) {
      if (sh === 'navy') out.push('navy');
      else if (sh === 'sky-blue' || sh === 'royal-blue') out.push('blue');
      else if (sh === 'white' || sh === 'cream') out.push('white');
      else if (sh === 'light-grey' || sh === 'charcoal') out.push('grey');
      else if (sh === 'black') out.push('black');
      else if (sh === 'olive-sage' || sh === 'forest-green') out.push('green');
      else if (sh === 'tan-camel') out.push('camel');
      else if (sh === 'brown-cognac') out.push('brown');
      else if (sh === 'burgundy') out.push('burgundy');
      else if (sh === 'rust-gold' || sh === 'red-pink') out.push('rust');
    }
    if (out.length === 0 && activeWornIds.length > 0) {
      const byId = new Map(scopePool.map((i) => [i.id, i]));
      for (const wid of activeWornIds) {
        const w = byId.get(wid);
        if (w) out.push(detectGarmentColorBucket(w));
      }
    }
    return Array.from(new Set(out));
  }, [filters.colorShades, activeWornIds, scopePool]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopePool.filter((it) => {
      if (!itemMatchesUnifiedFilters(it, filters, palette, anchorBuckets)) return false;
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
  }, [scopePool, filters, palette, anchorBuckets, itemTaxonomyMap, searchQuery]);

  // Default hierarchical grouping: Category -> Subcategory -> Color
  const groupedHierarchy = useMemo(
    () => groupItemsByCategorySubcategoryColor(filteredItems),
    [filteredItems],
  );

  const hasActiveFilters =
    !isUnifiedFilterEmpty(filters) || showArchived || Boolean(searchQuery.trim());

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

  const renderGarmentCard = (item: ClosetItem) => {
    const displayUrl =
      peekOriginals && item.originalPhotoUrl ? item.originalPhotoUrl : item.flatLayUrl;
    const showImg = Boolean(displayUrl) && !brokenImages[item.id];
    const itemStyles = Array.from(itemTaxonomyMap.stylesMap.get(item.id) ?? []);
    const matchedSelectedStyle = itemStyles.find((id) => filters.styles.includes(id));
    const primaryStyleLabel = itemStyles.length
      ? STYLE_DEFINITIONS.find((s) => s.id === (matchedSelectedStyle ?? itemStyles[0]))
          ?.label.split('/')[0]
          .trim()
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
  };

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
          hasExtraActive={showArchived || Boolean(searchQuery.trim())}
          onResetExtra={() => {
            setShowArchived(false);
            onChangeSearch('');
            onSelectCategory('All');
          }}
          trailingActions={
            <>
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

      {/* Quick Category Jump Pills when multiple categories are shown */}
      {groupedHierarchy.length > 1 && (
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
