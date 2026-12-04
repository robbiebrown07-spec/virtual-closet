import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, RotateCcw, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import type { ClosetItem } from '../types';
import { matchItemToPalette, type OwnerColorPalette, type TryOnSlotKey } from '../lib/best-colors';
import {
  classifyItemFamilyAndSub,
  COLOR_FAMILY_DEFS,
  COLOR_SHADE_DEFS,
  COMBINATION_STYLE_DEFINITIONS,
  countActiveColorSelections,
  countActiveUnifiedFilters,
  EMPTY_UNIFIED_FILTERS,
  FORMALITY_DEFS,
  GARMENT_CUE_DEFS,
  GARMENT_CUE_GROUPS,
  type GarmentCueId,
  getActiveFilterChips,
  inferItemColorFamilies,
  inferItemColorShades,
  inferItemFormalities,
  inferItemGarmentCues,
  inferItemMaterials,
  inferItemOccasions,
  inferItemPatterns,
  inferItemSeasons,
  ITEM_FAMILY_DEFS,
  MATERIAL_FILTER_DEFS,
  MATERIAL_FILTER_GROUPS,
  type MeceFilterSectionId,
  OCCASION_DEFS,
  PATTERN_FILTER_DEFS,
  PATTERN_FILTER_GROUPS,
  SEASON_DEFS,
  STYLE_DEFINITIONS,
  STYLE_GROUPS,
  subLabelToTryOnSlot,
  toggleArrayValue,
  type UnifiedFilterState,
} from '../lib/unified-filters';
import { inferItemStyles } from '../lib/style-taxonomy';

interface UnifiedFilterBarProps {
  items: ClosetItem[];
  palette: OwnerColorPalette;
  filters: UnifiedFilterState;
  onChange: (next: UnifiedFilterState) => void;
  slotBoundMode?: {
    activeSlot: TryOnSlotKey;
    activeSubcategory: string;
    onSelectSlotAndSub: (slot: TryOnSlotKey, subcategory: string) => void;
  };
  /** Hide the Clothing Item dropdown when top-level Category/Subcategory pills are already displayed above */
  hideItemSection?: boolean;
  trailingActions?: React.ReactNode;
  onResetExtra?: () => void;
  hasExtraActive?: boolean;
}

const SECONDARY_SECTIONS: Array<{ id: MeceFilterSectionId; label: string }> = [
  { id: 'material', label: 'Material' },
  { id: 'pattern', label: 'Pattern' },
  { id: 'style', label: 'Style' },
  { id: 'occasion', label: 'Occasion' },
  { id: 'brand', label: 'Brand' },
];

export const UnifiedFilterBar: React.FC<UnifiedFilterBarProps> = ({
  items,
  palette,
  filters,
  onChange,
  slotBoundMode,
  hideItemSection = false,
  trailingActions,
  onResetExtra,
  hasExtraActive = false,
}) => {
  const [openSection, setOpenSection] = useState<MeceFilterSectionId | null>(null);
  const [brandQuery, setBrandQuery] = useState('');
  const [styleSubTab, setStyleSubTab] = useState<'aesthetic' | 'pairing'>('aesthetic');

  // Precompute facet counts across the item pool so every sub-category pill shows accurate live counts
  const facetCounts = useMemo(() => {
    const familyCounts = new Map<string, number>();
    const subCounts = new Map<string, number>();
    let bestColorCount = 0;
    let neutralCount = 0;
    const colorFamilyCounts = new Map<string, number>();
    const shadeCounts = new Map<string, number>();
    const cueCounts = new Map<GarmentCueId, number>();
    const materialCounts = new Map<string, number>();
    const patternCounts = new Map<string, number>();
    const formalityCounts = new Map<string, number>();
    const styleCounts = new Map<string, number>();
    const seasonCounts = new Map<string, number>();
    const occasionCounts = new Map<string, number>();
    const brandCounts = new Map<string, number>();

    const neutralIds = new Set(COLOR_SHADE_DEFS.filter((c) => c.neutral).map((c) => c.id));

    for (const it of items) {
      const { familyId, subcategoryLabel } = classifyItemFamilyAndSub(it);
      familyCounts.set(familyId, (familyCounts.get(familyId) ?? 0) + 1);
      subCounts.set(subcategoryLabel, (subCounts.get(subcategoryLabel) ?? 0) + 1);

      if (matchItemToPalette(it, palette)?.isStrongMatch) bestColorCount++;
      const shades = inferItemColorShades(it);
      if (shades.some((s) => neutralIds.has(s))) neutralCount++;
      for (const s of shades) shadeCounts.set(s, (shadeCounts.get(s) ?? 0) + 1);
      for (const cf of inferItemColorFamilies(it)) {
        colorFamilyCounts.set(cf, (colorFamilyCounts.get(cf) ?? 0) + 1);
      }
      for (const cue of inferItemGarmentCues(it)) {
        cueCounts.set(cue, (cueCounts.get(cue) ?? 0) + 1);
      }

      for (const m of inferItemMaterials(it)) {
        materialCounts.set(m, (materialCounts.get(m) ?? 0) + 1);
      }
      for (const p of inferItemPatterns(it)) {
        patternCounts.set(p, (patternCounts.get(p) ?? 0) + 1);
      }
      for (const fm of inferItemFormalities(it)) {
        formalityCounts.set(fm, (formalityCounts.get(fm) ?? 0) + 1);
      }
      for (const st of inferItemStyles(it)) {
        styleCounts.set(st, (styleCounts.get(st) ?? 0) + 1);
      }
      for (const sn of inferItemSeasons(it)) {
        seasonCounts.set(sn, (seasonCounts.get(sn) ?? 0) + 1);
      }
      for (const oc of inferItemOccasions(it)) {
        occasionCounts.set(oc, (occasionCounts.get(oc) ?? 0) + 1);
      }

      const br = it.designer && it.designer !== 'Unknown' ? it.designer : 'Unbranded';
      brandCounts.set(br, (brandCounts.get(br) ?? 0) + 1);
    }

    const sortedBrands = Array.from(brandCounts.entries())
      .sort((a, b) => {
        if (a[0] === 'Unbranded') return 1;
        if (b[0] === 'Unbranded') return -1;
        return b[1] - a[1] || a[0].localeCompare(b[0]);
      })
      .map(([name, count]) => ({ name, count }));

    return {
      familyCounts,
      subCounts,
      bestColorCount,
      neutralCount,
      colorFamilyCounts,
      shadeCounts,
      cueCounts,
      materialCounts,
      patternCounts,
      formalityCounts,
      styleCounts,
      seasonCounts,
      occasionCounts,
      sortedBrands,
    };
  }, [items, palette]);

  const sectionActiveCount = (sec: MeceFilterSectionId): number => {
    if (sec === 'item') {
      if (slotBoundMode) {
        return slotBoundMode.activeSubcategory !== 'All' ? 1 : 0;
      }
      return filters.itemFamilies.length + filters.itemSubcategories.length;
    }
    if (sec === 'color') return countActiveColorSelections(filters);
    if (sec === 'formality') return filters.formalities.length;
    if (sec === 'weather') return filters.seasons.length;
    if (sec === 'coverage') return filters.garmentCues.length;
    if (sec === 'material') return filters.materials.length;
    if (sec === 'pattern') return filters.patterns.length;
    if (sec === 'style') return filters.styles.length + filters.combos.length;
    if (sec === 'occasion') return filters.occasions.length;
    if (sec === 'brand') return filters.brands.length;
    return 0;
  };

  const totalActive = countActiveUnifiedFilters(filters, Boolean(slotBoundMode)) +
    (slotBoundMode && slotBoundMode.activeSubcategory !== 'All' ? 1 : 0);

  const chips = useMemo(
    () => getActiveFilterChips(filters, { hideItemChips: Boolean(slotBoundMode) }),
    [filters, slotBoundMode],
  );

  // When a single Clothing Item family is chosen in non-slot-bound views (Full Closet, Outfits, Trips),
  // surface its clickable sub-items right underneath the top rail!
  const singleSelectedFamily = useMemo(() => {
    if (slotBoundMode || openSection === 'item') return null;
    if (filters.itemFamilies.length === 1) {
      return ITEM_FAMILY_DEFS.find((f) => f.id === filters.itemFamilies[0]) ?? null;
    }
    return null;
  }, [slotBoundMode, openSection, filters.itemFamilies]);

  // When a single multi-shade Broad Color (e.g., Blue) is chosen and the Color panel is closed,
  // surface its optional specific shades (e.g., All Blue, Navy, Light & Sky Blue...) right underneath!
  const singleSelectedColorFamily = useMemo(() => {
    if (openSection === 'color') return null;
    if (filters.colorFamilies.length === 1) {
      const fam = COLOR_FAMILY_DEFS.find((f) => f.id === filters.colorFamilies[0]) ?? null;
      if (fam && fam.shadeIds.length > 1) return fam;
    }
    return null;
  }, [openSection, filters.colorFamilies]);

  const filteredBrands = useMemo(() => {
    const q = brandQuery.trim().toLowerCase();
    if (!q) return facetCounts.sortedBrands;
    return facetCounts.sortedBrands.filter((b) => b.name.toLowerCase().includes(q));
  }, [facetCounts.sortedBrands, brandQuery]);

  const pillBtnStyle = (active: boolean): React.CSSProperties => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    height: 32,
    padding: '0 11px',
    borderRadius: 999,
    fontSize: 12,
    fontWeight: active ? 600 : 500,
    border: active ? '1px solid var(--accent)' : '1px solid var(--line)',
    background: active ? 'var(--accent-soft)' : 'var(--bg)',
    color: active ? 'var(--accent)' : 'var(--ink)',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    flexShrink: 0,
  });

  const primarySections: Array<{ id: MeceFilterSectionId; label: string }> = [
    ...(hideItemSection ? [] : [{ id: 'item' as const, label: 'Clothing Item' }]),
    { id: 'color', label: 'Color' },
    { id: 'formality', label: 'Formality' },
    { id: 'weather', label: 'Weather & Weight' },
    { id: 'coverage', label: 'Coverage & Layers' },
  ];

  const secondaryActiveCount = SECONDARY_SECTIONS.reduce(
    (sum, s) => sum + sectionActiveCount(s.id),
    0,
  );
  const isSecondaryOpen =
    openSection !== null && SECONDARY_SECTIONS.some((s) => s.id === openSection);

  return (
    <div style={{ display: 'grid', gap: 8, minWidth: 0 }}>
      {/* Clean Top Filter Rail: Category/Item + Color + Single "Filters" Button */}
      <div
        role="toolbar"
        aria-label="Wardrobe filters"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          overflowX: 'auto',
          paddingBottom: 2,
          minWidth: 0,
          maxWidth: '100%',
        }}
      >
        {primarySections.map((sec) => {
          const cnt = sectionActiveCount(sec.id);
          const isOpen = openSection === sec.id;
          const highlighted = isOpen || cnt > 0;
          return (
            <button
              key={sec.id}
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenSection((prev) => (prev === sec.id ? null : sec.id))}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                height: 34,
                padding: '0 12px',
                borderRadius: 999,
                fontSize: 12.5,
                fontWeight: highlighted ? 600 : 500,
                border: highlighted ? '1px solid var(--accent)' : '1px solid var(--line)',
                background: highlighted ? 'var(--accent-soft)' : 'var(--surface)',
                color: highlighted ? 'var(--accent)' : 'var(--ink)',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              <span>{sec.label}</span>
              {cnt > 0 && (
                <span
                  style={{
                    minWidth: 18,
                    height: 18,
                    padding: '0 5px',
                    borderRadius: 999,
                    background: 'var(--accent)',
                    color: '#ffffff',
                    fontSize: 11,
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {cnt}
                </span>
              )}
              <ChevronDown
                size={13}
                style={{
                  opacity: 0.72,
                  transform: isOpen ? 'rotate(180deg)' : 'none',
                  transition: 'transform 140ms ease',
                }}
              />
            </button>
          );
        })}

        {/* Single Collapsed "Filters" Button for Material, Pattern, Style, Season & Brand */}
        <button
          type="button"
          aria-expanded={isSecondaryOpen}
          onClick={() => {
            if (isSecondaryOpen) {
              setOpenSection(null);
            } else {
              const firstActive = SECONDARY_SECTIONS.find((s) => sectionActiveCount(s.id) > 0);
              setOpenSection(firstActive ? firstActive.id : 'material');
            }
          }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            height: 34,
            padding: '0 12px',
            borderRadius: 999,
            fontSize: 12.5,
            fontWeight: isSecondaryOpen || secondaryActiveCount > 0 ? 600 : 500,
            border:
              isSecondaryOpen || secondaryActiveCount > 0
                ? '1px solid var(--accent)'
                : '1px solid var(--line)',
            background:
              isSecondaryOpen || secondaryActiveCount > 0
                ? 'var(--accent-soft)'
                : 'var(--surface)',
            color:
              isSecondaryOpen || secondaryActiveCount > 0 ? 'var(--accent)' : 'var(--ink)',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          <SlidersHorizontal size={13} />
          <span>More Filters</span>
          {secondaryActiveCount > 0 && (
            <span
              style={{
                minWidth: 18,
                height: 18,
                padding: '0 5px',
                borderRadius: 999,
                background: 'var(--accent)',
                color: '#ffffff',
                fontSize: 11,
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {secondaryActiveCount}
            </span>
          )}
        </button>

        {(totalActive > 0 || hasExtraActive) && (
          <button
            type="button"
            onClick={() => {
              onChange(EMPTY_UNIFIED_FILTERS);
              if (slotBoundMode) {
                slotBoundMode.onSelectSlotAndSub(slotBoundMode.activeSlot, 'All');
              }
              onResetExtra?.();
              setOpenSection(null);
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              height: 34,
              padding: '0 11px',
              borderRadius: 999,
              fontSize: 12,
              fontWeight: 600,
              border: '1px solid var(--line)',
              background: 'var(--surface)',
              color: 'var(--ink-2)',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            <RotateCcw size={12} />
            <span>Reset</span>
          </button>
        )}

        {trailingActions}
      </div>

      {/* Quick Sub-Category Strip when 1 Clothing Family is Selected */}
      {singleSelectedFamily && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            overflowX: 'auto',
            paddingBottom: 2,
            maxWidth: '100%',
          }}
        >
          <button
            type="button"
            onClick={() => onChange({ ...filters, itemSubcategories: [] })}
            style={pillBtnStyle(filters.itemSubcategories.length === 0)}
          >
            All {singleSelectedFamily.label}{' '}
            <span style={{ opacity: 0.68 }}>
              {facetCounts.familyCounts.get(singleSelectedFamily.id) ?? 0}
            </span>
          </button>
          {singleSelectedFamily.subcategories.map((sub) => {
            const cnt = facetCounts.subCounts.get(sub) ?? 0;
            if (cnt === 0 && !filters.itemSubcategories.includes(sub)) return null;
            const active = filters.itemSubcategories.includes(sub);
            return (
              <button
                key={sub}
                type="button"
                onClick={() =>
                  onChange({
                    ...filters,
                    itemSubcategories: toggleArrayValue(filters.itemSubcategories, sub),
                  })
                }
                style={pillBtnStyle(active)}
              >
                <span>{sub}</span>
                <span style={{ opacity: 0.68 }}>{cnt}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Quick Specific-Shade Strip when 1 Broad Color (e.g., Blue) is Selected */}
      {singleSelectedColorFamily && (
        <div
          role="group"
          aria-label={`Refine ${singleSelectedColorFamily.label} shades`}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            overflowX: 'auto',
            paddingBottom: 2,
            maxWidth: '100%',
          }}
        >
          {(() => {
            const childSet = new Set(singleSelectedColorFamily.shadeIds);
            const hasNarrow = filters.colorShades.some((s) => childSet.has(s));
            const famCnt = facetCounts.colorFamilyCounts.get(singleSelectedColorFamily.id) ?? 0;
            return (
              <>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...filters,
                      colorShades: filters.colorShades.filter((s) => !childSet.has(s)),
                    })
                  }
                  style={pillBtnStyle(!hasNarrow)}
                >
                  <span
                    style={{
                      width: 11,
                      height: 11,
                      borderRadius: '50%',
                      background: singleSelectedColorFamily.swatch,
                      border: '1px solid rgba(0,0,0,0.18)',
                      flexShrink: 0,
                    }}
                  />
                  <span>All {singleSelectedColorFamily.label}</span>
                  <span style={{ opacity: 0.68 }}>{famCnt}</span>
                </button>
                {singleSelectedColorFamily.shadeIds.map((shId) => {
                  const shDef = COLOR_SHADE_DEFS.find((s) => s.id === shId);
                  if (!shDef) return null;
                  const cnt = facetCounts.shadeCounts.get(shId) ?? 0;
                  if (cnt === 0 && !filters.colorShades.includes(shId)) return null;
                  const active = filters.colorShades.includes(shId);
                  return (
                    <button
                      key={shId}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...filters,
                          colorShades: toggleArrayValue(filters.colorShades, shId),
                        })
                      }
                      style={pillBtnStyle(active)}
                    >
                      <span
                        style={{
                          width: 11,
                          height: 11,
                          borderRadius: '50%',
                          background: shDef.swatch ?? shDef.hex,
                          border: '1px solid rgba(0,0,0,0.18)',
                          flexShrink: 0,
                        }}
                      />
                      <span>{shDef.label}</span>
                      <span style={{ opacity: 0.68 }}>{cnt}</span>
                    </button>
                  );
                })}
              </>
            );
          })()}
        </div>
      )}

      {/* Expanded Filter Panel */}
      {openSection && (
        <div
          style={{
            padding: '12px 14px',
            borderRadius: 18,
            background: 'var(--surface)',
            border: '1px solid var(--line-strong)',
            boxShadow: 'var(--shadow-1)',
            display: 'grid',
            gap: 12,
            minWidth: 0,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            {isSecondaryOpen ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                  overflowX: 'auto',
                  maxWidth: 'calc(100% - 64px)',
                  paddingBottom: 2,
                }}
              >
                {SECONDARY_SECTIONS.map((sec) => {
                  const cnt = sectionActiveCount(sec.id);
                  const act = openSection === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => setOpenSection(sec.id)}
                      style={pillBtnStyle(act)}
                    >
                      <span>{sec.label}</span>
                      {cnt > 0 && <span style={{ fontWeight: 700 }}>({cnt})</span>}
                    </button>
                  );
                })}
              </div>
            ) : (
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  color: 'var(--accent)',
                }}
              >
                {openSection === 'item'
                  ? 'Clothing Item'
                  : openSection === 'color'
                    ? 'Color'
                    : openSection === 'formality'
                      ? 'Formality'
                      : openSection === 'weather'
                        ? 'Outdoor Weather & Clothing Weight'
                        : 'Coverage & Layers'}
              </span>
            )}
            <button
              type="button"
              onClick={() => setOpenSection(null)}
              style={{
                height: 26,
                padding: '0 10px',
                borderRadius: 999,
                border: '1px solid var(--line)',
                background: 'var(--bg)',
                color: 'var(--ink-2)',
                fontSize: 11.5,
                fontWeight: 600,
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              Done
            </button>
          </div>

          {/* 1. CLOTHING ITEM PANEL */}
          {openSection === 'item' && (
            <div style={{ display: 'grid', gap: 10 }}>
              {ITEM_FAMILY_DEFS.map((fam) => {
                const famCnt = facetCounts.familyCounts.get(fam.id) ?? 0;
                const famSelected = slotBoundMode
                  ? slotBoundMode.activeSubcategory === 'All' &&
                    (fam.id === 'accessories'
                      ? ['eyewear', 'belt', 'watch', 'neckwear', 'hat'].includes(
                          slotBoundMode.activeSlot,
                        )
                      : slotBoundMode.activeSlot === fam.defaultSlot)
                  : filters.itemFamilies.includes(fam.id) &&
                    !fam.subcategories.some((s) => filters.itemSubcategories.includes(s));

                const visibleSubs = fam.subcategories.filter(
                  (s) =>
                    (facetCounts.subCounts.get(s) ?? 0) > 0 ||
                    filters.itemSubcategories.includes(s) ||
                    slotBoundMode?.activeSubcategory === s,
                );
                if (famCnt === 0 && visibleSubs.length === 0) return null;

                return (
                  <div
                    key={fam.id}
                    style={{
                      display: 'grid',
                      gap: 6,
                      paddingBottom: 8,
                      borderBottom: '1px solid var(--line)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => {
                          if (slotBoundMode) {
                            slotBoundMode.onSelectSlotAndSub(fam.defaultSlot, 'All');
                            setOpenSection(null);
                            return;
                          }
                          const already = filters.itemFamilies.includes(fam.id);
                          onChange({
                            ...filters,
                            itemFamilies: toggleArrayValue(filters.itemFamilies, fam.id),
                            itemSubcategories: already
                              ? filters.itemSubcategories.filter(
                                  (s) => !fam.subcategories.includes(s),
                                )
                              : filters.itemSubcategories,
                          });
                        }}
                        style={{
                          ...pillBtnStyle(famSelected),
                          fontWeight: 700,
                        }}
                      >
                        <span>All {fam.label}</span>
                        <span style={{ opacity: 0.68 }}>{famCnt}</span>
                      </button>

                      {visibleSubs.map((sub) => {
                        const subCnt = facetCounts.subCounts.get(sub) ?? 0;
                        const isSubAct = slotBoundMode
                          ? slotBoundMode.activeSubcategory === sub
                          : filters.itemSubcategories.includes(sub);
                        return (
                          <button
                            key={sub}
                            type="button"
                            onClick={() => {
                              if (slotBoundMode) {
                                const targetSlot = subLabelToTryOnSlot(sub) ?? fam.defaultSlot;
                                slotBoundMode.onSelectSlotAndSub(
                                  targetSlot,
                                  slotBoundMode.activeSubcategory === sub ? 'All' : sub,
                                );
                                setOpenSection(null);
                                return;
                              }
                              onChange({
                                ...filters,
                                itemSubcategories: toggleArrayValue(
                                  filters.itemSubcategories,
                                  sub,
                                ),
                              });
                            }}
                            style={pillBtnStyle(isSubAct)}
                          >
                            <span>{sub}</span>
                            <span style={{ opacity: 0.68 }}>{subCnt}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 2. COLOR PANEL */}
          {openSection === 'color' && (
            <div style={{ display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...filters, bestColorsOnly: !filters.bestColorsOnly })
                  }
                  style={pillBtnStyle(filters.bestColorsOnly)}
                >
                  <Sparkles size={13} />
                  <span>Your Colors ({facetCounts.bestColorCount})</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ ...filters, neutralOnly: !filters.neutralOnly })}
                  style={pillBtnStyle(filters.neutralOnly)}
                >
                  <span>Neutral Staples ({facetCounts.neutralCount})</span>
                </button>
              </div>

              {/* Step 1: Broad Color Families (e.g., Blue, White, Grey, Green...) */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {COLOR_FAMILY_DEFS.map((cf) => {
                  const cnt = facetCounts.colorFamilyCounts.get(cf.id) ?? 0;
                  const childSet = new Set(cf.shadeIds);
                  const hasChildShade = filters.colorShades.some((s) => childSet.has(s));
                  const act = filters.colorFamilies.includes(cf.id) || hasChildShade;
                  if (cnt === 0 && !act) return null;
                  return (
                    <button
                      key={cf.id}
                      type="button"
                      onClick={() => {
                        if (act) {
                          onChange({
                            ...filters,
                            colorFamilies: filters.colorFamilies.filter((x) => x !== cf.id),
                            colorShades: filters.colorShades.filter((s) => !childSet.has(s)),
                          });
                        } else {
                          onChange({
                            ...filters,
                            colorFamilies: [...filters.colorFamilies, cf.id],
                          });
                        }
                      }}
                      style={pillBtnStyle(act)}
                    >
                      <span
                        style={{
                          width: 12,
                          height: 12,
                          borderRadius: '50%',
                          background: cf.swatch,
                          border: '1px solid rgba(0,0,0,0.18)',
                          flexShrink: 0,
                        }}
                      />
                      <span>{cf.label}</span>
                      <span style={{ opacity: 0.68 }}>{cnt}</span>
                    </button>
                  );
                })}
              </div>

              {/* Step 2: Optional Specific Shades for Selected Broad Colors (e.g., Blue -> All Blue, Navy, Light & Sky Blue...) */}
              {COLOR_FAMILY_DEFS.filter((cf) => {
                if (cf.shadeIds.length <= 1) return false;
                const childSet = new Set(cf.shadeIds);
                return (
                  filters.colorFamilies.includes(cf.id) ||
                  filters.colorShades.some((s) => childSet.has(s))
                );
              }).map((cf) => {
                const childSet = new Set(cf.shadeIds);
                const visibleShades = cf.shadeIds
                  .map((id) => COLOR_SHADE_DEFS.find((s) => s.id === id))
                  .filter((s): s is (typeof COLOR_SHADE_DEFS)[number] => Boolean(s))
                  .filter(
                    (s) =>
                      (facetCounts.shadeCounts.get(s.id) ?? 0) > 0 ||
                      filters.colorShades.includes(s.id),
                  );
                if (visibleShades.length <= 1) return null;
                const hasSpecificSelected = filters.colorShades.some((s) => childSet.has(s));
                const famCnt = facetCounts.colorFamilyCounts.get(cf.id) ?? 0;

                return (
                  <div
                    key={`refine-${cf.id}`}
                    style={{
                      display: 'grid',
                      gap: 6,
                      padding: '9px 11px',
                      borderRadius: 12,
                      background: 'var(--bg)',
                      border: '1px solid var(--line)',
                    }}
                  >
                    <div
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        color: 'var(--ink-2)',
                      }}
                    >
                      Specific {cf.label} shades <span style={{ fontWeight: 500, textTransform: 'none' }}>(optional)</span>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...filters,
                            colorFamilies: filters.colorFamilies.includes(cf.id)
                              ? filters.colorFamilies
                              : [...filters.colorFamilies, cf.id],
                            colorShades: filters.colorShades.filter((s) => !childSet.has(s)),
                          })
                        }
                        style={pillBtnStyle(!hasSpecificSelected)}
                      >
                        <span
                          style={{
                            width: 11,
                            height: 11,
                            borderRadius: '50%',
                            background: cf.swatch,
                            border: '1px solid rgba(0,0,0,0.18)',
                            flexShrink: 0,
                          }}
                        />
                        <span>All {cf.label}</span>
                        <span style={{ opacity: 0.68 }}>{famCnt}</span>
                      </button>
                      {visibleShades.map((sh) => {
                        const cnt = facetCounts.shadeCounts.get(sh.id) ?? 0;
                        const act = filters.colorShades.includes(sh.id);
                        return (
                          <button
                            key={sh.id}
                            type="button"
                            onClick={() => {
                              const nextShades = toggleArrayValue(filters.colorShades, sh.id);
                              const nextFams = filters.colorFamilies.includes(cf.id)
                                ? filters.colorFamilies
                                : [...filters.colorFamilies, cf.id];
                              onChange({
                                ...filters,
                                colorFamilies: nextFams,
                                colorShades: nextShades,
                              });
                            }}
                            style={pillBtnStyle(act)}
                          >
                            <span
                              style={{
                                width: 11,
                                height: 11,
                                borderRadius: '50%',
                                background: sh.swatch ?? sh.hex,
                                border: '1px solid rgba(0,0,0,0.18)',
                                flexShrink: 0,
                              }}
                            />
                            <span>{sh.label}</span>
                            <span style={{ opacity: 0.68 }}>{cnt}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 2B. FORMALITY PANEL */}
          {openSection === 'formality' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {FORMALITY_DEFS.map((fm) => {
                const cnt = facetCounts.formalityCounts.get(fm.id) ?? 0;
                const act = filters.formalities.includes(fm.id);
                return (
                  <button
                    key={fm.id}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...filters,
                        formalities: toggleArrayValue(filters.formalities, fm.id),
                      })
                    }
                    style={pillBtnStyle(act)}
                  >
                    {act && <Check size={12} />}
                    <span>{fm.label}</span>
                    <span style={{ opacity: 0.68 }}>{cnt}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* 2C. WEATHER & CLOTHING WEIGHT PANEL */}
          {openSection === 'weather' && (
            <div style={{ display: 'grid', gap: 8 }}>
              <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                Pick the outdoor weather — we match the right clothing weight automatically:
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(215px, 1fr))',
                  gap: 8,
                }}
              >
                {SEASON_DEFS.map((sn) => {
                  const cnt = facetCounts.seasonCounts.get(sn.id) ?? 0;
                  const act = filters.seasons.includes(sn.id);
                  return (
                    <button
                      key={sn.id}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...filters,
                          seasons: toggleArrayValue(filters.seasons, sn.id),
                        })
                      }
                      style={{
                        padding: '9px 11px',
                        borderRadius: 12,
                        border: act ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                        background: act ? 'var(--accent-soft)' : 'var(--bg)',
                        textAlign: 'left',
                        cursor: 'pointer',
                        display: 'grid',
                        gap: 2,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 6,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 12.5,
                            fontWeight: 600,
                            color: act ? 'var(--accent)' : 'var(--ink)',
                          }}
                        >
                          {sn.label}
                        </span>
                        <span style={{ fontSize: 11.5, color: 'var(--ink-2)' }}>{cnt}</span>
                      </div>
                      <span style={{ fontSize: 11.5, color: 'var(--ink-2)', lineHeight: 1.35 }}>
                        {sn.weatherSummary} → {sn.clothingSummary}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 2D. COVERAGE & LAYERS PANEL */}
          {openSection === 'coverage' && (
            <div style={{ display: 'grid', gap: 10 }}>
              {GARMENT_CUE_GROUPS.map((grp) => {
                const list = GARMENT_CUE_DEFS.filter(
                  (g) =>
                    g.group === grp &&
                    ((facetCounts.cueCounts.get(g.id) ?? 0) > 0 ||
                      filters.garmentCues.includes(g.id)),
                );
                if (list.length === 0) return null;
                return (
                  <div key={grp} style={{ display: 'grid', gap: 5 }}>
                    <div
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        color: 'var(--ink-2)',
                      }}
                    >
                      {grp}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {list.map((cue) => {
                        const cnt = facetCounts.cueCounts.get(cue.id) ?? 0;
                        const act = filters.garmentCues.includes(cue.id);
                        return (
                          <button
                            key={cue.id}
                            type="button"
                            onClick={() =>
                              onChange({
                                ...filters,
                                garmentCues: toggleArrayValue(
                                  filters.garmentCues,
                                  cue.id,
                                ) as GarmentCueId[],
                              })
                            }
                            style={pillBtnStyle(act)}
                          >
                            {act && <Check size={12} />}
                            <span>{cue.label}</span>
                            <span style={{ opacity: 0.68 }}>{cnt}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 3. MATERIAL PANEL */}
          {openSection === 'material' && (
            <div style={{ display: 'grid', gap: 10 }}>
              {MATERIAL_FILTER_GROUPS.map((grp) => {
                const list = MATERIAL_FILTER_DEFS.filter(
                  (m) =>
                    m.group === grp &&
                    ((facetCounts.materialCounts.get(m.id) ?? 0) > 0 ||
                      filters.materials.includes(m.id)),
                );
                if (list.length === 0) return null;
                return (
                  <div key={grp} style={{ display: 'grid', gap: 5 }}>
                    <div
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        color: 'var(--ink-2)',
                      }}
                    >
                      {grp}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {list.map((m) => {
                        const cnt = facetCounts.materialCounts.get(m.id) ?? 0;
                        const act = filters.materials.includes(m.id);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() =>
                              onChange({
                                ...filters,
                                materials: toggleArrayValue(filters.materials, m.id),
                              })
                            }
                            style={pillBtnStyle(act)}
                          >
                            {act && <Check size={12} />}
                            <span>{m.label}</span>
                            <span style={{ opacity: 0.68 }}>{cnt}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 4. PATTERN PANEL */}
          {openSection === 'pattern' && (
            <div style={{ display: 'grid', gap: 10 }}>
              {PATTERN_FILTER_GROUPS.map((grp) => {
                const list = PATTERN_FILTER_DEFS.filter(
                  (p) =>
                    p.group === grp &&
                    ((facetCounts.patternCounts.get(p.id) ?? 0) > 0 ||
                      filters.patterns.includes(p.id)),
                );
                if (list.length === 0) return null;
                return (
                  <div key={grp} style={{ display: 'grid', gap: 5 }}>
                    <div
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        color: 'var(--ink-2)',
                      }}
                    >
                      {grp}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {list.map((p) => {
                        const cnt = facetCounts.patternCounts.get(p.id) ?? 0;
                        const act = filters.patterns.includes(p.id);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() =>
                              onChange({
                                ...filters,
                                patterns: toggleArrayValue(filters.patterns, p.id),
                              })
                            }
                            style={pillBtnStyle(act)}
                          >
                            {act && <Check size={12} />}
                            <span>{p.label}</span>
                            <span style={{ opacity: 0.68 }}>{cnt}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 5. STYLE PANEL (Aesthetic Styles · Outfit Pairing Formulas) */}
          {openSection === 'style' && (
            <div style={{ display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {(
                  [
                    { id: 'aesthetic', label: `Aesthetics (${STYLE_DEFINITIONS.length})` },
                    { id: 'pairing', label: `Pairing Formulas (${COMBINATION_STYLE_DEFINITIONS.length})` },
                  ] as const
                ).map((tb) => (
                  <button
                    key={tb.id}
                    type="button"
                    onClick={() => setStyleSubTab(tb.id)}
                    style={{
                      height: 28,
                      padding: '0 11px',
                      borderRadius: 999,
                      fontSize: 12,
                      fontWeight: 600,
                      border:
                        styleSubTab === tb.id
                          ? '1px solid var(--accent)'
                          : '1px solid var(--line)',
                      background: styleSubTab === tb.id ? 'var(--accent)' : 'var(--bg)',
                      color: styleSubTab === tb.id ? '#ffffff' : 'var(--ink-2)',
                      cursor: 'pointer',
                    }}
                  >
                    {tb.label}
                  </button>
                ))}
              </div>

              {styleSubTab === 'aesthetic' && (
                <div style={{ display: 'grid', gap: 8 }}>
                  {STYLE_GROUPS.map((grp) => {
                    const list = STYLE_DEFINITIONS.filter(
                      (s) =>
                        s.group === grp &&
                        ((facetCounts.styleCounts.get(s.id) ?? 0) > 0 ||
                          filters.styles.includes(s.id)),
                    );
                    if (list.length === 0) return null;
                    return (
                      <div key={grp} style={{ display: 'grid', gap: 5 }}>
                        <div
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            letterSpacing: '0.05em',
                            color: 'var(--ink-2)',
                          }}
                        >
                          {grp}
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          {list.map((s) => {
                            const cnt = facetCounts.styleCounts.get(s.id) ?? 0;
                            const act = filters.styles.includes(s.id);
                            return (
                              <button
                                key={s.id}
                                type="button"
                                title={s.description}
                                onClick={() =>
                                  onChange({
                                    ...filters,
                                    styles: toggleArrayValue(filters.styles, s.id),
                                  })
                                }
                                style={pillBtnStyle(act)}
                              >
                                {act && <Check size={12} />}
                                <span>{s.label}</span>
                                <span style={{ opacity: 0.68 }}>{cnt}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {styleSubTab === 'pairing' && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(205px, 1fr))',
                    gap: 8,
                  }}
                >
                  {COMBINATION_STYLE_DEFINITIONS.map((cb) => {
                    const act = filters.combos.includes(cb.id);
                    return (
                      <button
                        key={cb.id}
                        type="button"
                        onClick={() =>
                          onChange({
                            ...filters,
                            combos: toggleArrayValue(filters.combos, cb.id),
                          })
                        }
                        style={{
                          padding: '8px 10px',
                          borderRadius: 12,
                          border: act ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                          background: act ? 'var(--accent-soft)' : 'var(--bg)',
                          textAlign: 'left',
                          cursor: 'pointer',
                          display: 'grid',
                          gap: 2,
                        }}
                      >
                        <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink)' }}>
                          {cb.label}
                        </span>
                        <span style={{ fontSize: 11.5, color: 'var(--ink-2)', lineHeight: 1.35 }}>
                          {cb.description}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 6. OCCASION PANEL */}
          {openSection === 'occasion' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {OCCASION_DEFS.map((oc) => {
                const cnt = facetCounts.occasionCounts.get(oc.id) ?? 0;
                const act = filters.occasions.includes(oc.id);
                return (
                  <button
                    key={oc.id}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...filters,
                        occasions: toggleArrayValue(filters.occasions, oc.id),
                      })
                    }
                    style={pillBtnStyle(act)}
                  >
                    {act && <Check size={12} />}
                    <span>{oc.label}</span>
                    <span style={{ opacity: 0.68 }}>{cnt}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* 7. BRAND PANEL */}
          {openSection === 'brand' && (
            <div style={{ display: 'grid', gap: 8 }}>
              {facetCounts.sortedBrands.length > 10 && (
                <input
                  type="search"
                  value={brandQuery}
                  onChange={(e) => setBrandQuery(e.target.value)}
                  placeholder="Filter brands (e.g., Peter Millar, J.Crew, VIVAIA)…"
                  style={{
                    height: 34,
                    padding: '0 12px',
                    borderRadius: 999,
                    border: '1px solid var(--line-strong)',
                    background: 'var(--bg)',
                    color: 'var(--ink)',
                    fontSize: 12.5,
                    maxWidth: 320,
                  }}
                />
              )}
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 6,
                  maxHeight: 190,
                  overflowY: 'auto',
                }}
              >
                {filteredBrands.map((b) => {
                  const act = filters.brands.includes(b.name);
                  return (
                    <button
                      key={b.name}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...filters,
                          brands: toggleArrayValue(filters.brands, b.name),
                        })
                      }
                      style={pillBtnStyle(act)}
                    >
                      {act && <Check size={12} />}
                      <span>{b.name}</span>
                      <span style={{ opacity: 0.68 }}>{b.count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Active Filter Chips Strip */}
      {chips.length > 0 && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 6,
            minWidth: 0,
          }}
        >
          {chips.map((ch) => (
            <span
              key={ch.key}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '3px 8px 3px 10px',
                borderRadius: 999,
                fontSize: 11.5,
                fontWeight: 600,
                background: 'var(--accent-soft)',
                color: 'var(--accent)',
                border: '1px solid var(--accent)',
              }}
            >
              {ch.hex && (
                <span
                  style={{
                    width: 9,
                    height: 9,
                    borderRadius: '50%',
                    background: ch.hex,
                    border: '1px solid rgba(0,0,0,0.2)',
                  }}
                />
              )}
              <span>
                {ch.category}: {ch.label}
              </span>
              <button
                type="button"
                aria-label={`Remove ${ch.label} filter`}
                onClick={() => onChange(ch.remove(filters))}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: 'inherit',
                  padding: 0,
                  display: 'inline-flex',
                  cursor: 'pointer',
                }}
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
