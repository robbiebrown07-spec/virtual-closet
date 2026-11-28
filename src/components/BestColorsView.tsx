import React, { useMemo, useState } from 'react';
import { Plus, RotateCcw, Sparkles, ArrowRight } from 'lucide-react';
import type { ClosetItem, OwnerId } from '../types';
import {
  matchItemToPalette,
  type OwnerColorPalette,
  type PaletteSwatch,
} from '../lib/best-colors';
import { useCountUp } from './useCountUp';
import { useScrollReveal } from './useScrollReveal';

interface BestColorsViewProps {
  owner: OwnerId;
  items: ClosetItem[];
  palette: OwnerColorPalette;
  onUpdatePalette: (next: OwnerColorPalette | null) => void;
  onOpenItem: (item: ClosetItem) => void;
  onTryOnItem: (item: ClosetItem) => void;
}

export const BestColorsView: React.FC<BestColorsViewProps> = ({
  owner,
  items,
  palette,
  onUpdatePalette,
  onOpenItem,
  onTryOnItem,
}) => {
  const [selectedSwatchId, setSelectedSwatchId] = useState<string | null>(null);
  const [editingSwatches, setEditingSwatches] = useState<boolean>(false);

  useScrollReveal(`${owner}-${selectedSwatchId ?? 'all'}-${items.length}`);

  const matchByItem = useMemo(() => {
    const map = new Map<string, ReturnType<typeof matchItemToPalette>>();
    for (const it of items) {
      map.set(it.id, matchItemToPalette(it, palette));
    }
    return map;
  }, [items, palette]);

  const itemsBySwatch = useMemo(() => {
    const buckets = new Map<string, ClosetItem[]>();
    for (const g of palette.groups) {
      for (const s of g.swatches) buckets.set(s.id, []);
    }
    for (const it of items) {
      const m = matchByItem.get(it.id);
      if (m && m.isStrongMatch) {
        const arr = buckets.get(m.swatch.id);
        if (arr) arr.push(it);
      }
    }
    return buckets;
  }, [items, palette, matchByItem]);

  const totalSwatches = useMemo(
    () => palette.groups.reduce((sum, g) => sum + g.swatches.length, 0),
    [palette],
  );

  const alignedCountRaw = useMemo(
    () => Array.from(itemsBySwatch.values()).reduce((sum, list) => sum + list.length, 0),
    [itemsBySwatch],
  );

  const openGapsRaw = useMemo(
    () =>
      Array.from(itemsBySwatch.values()).filter((list) => list.length === 0).length,
    [itemsBySwatch],
  );

  const countTotalSwatches = useCountUp(totalSwatches);
  const countAligned = useCountUp(alignedCountRaw);
  const countGaps = useCountUp(openGapsRaw);

  const activeSwatchObj = useMemo((): PaletteSwatch | null => {
    if (!selectedSwatchId) return null;
    for (const g of palette.groups) {
      const found = g.swatches.find((s) => s.id === selectedSwatchId);
      if (found) return found;
    }
    return null;
  }, [palette, selectedSwatchId]);

  const matchingActiveItems = useMemo(
    () => (selectedSwatchId ? itemsBySwatch.get(selectedSwatchId) ?? [] : []),
    [selectedSwatchId, itemsBySwatch],
  );

  // Build harmonious 3-piece outfit formulas directly from actual closet items
  const outfitFormulas = useMemo(() => {
    const pick = (swatchIds: string[], catFilter: (it: ClosetItem) => boolean): ClosetItem | undefined => {
      for (const sid of swatchIds) {
        const list = itemsBySwatch.get(sid) ?? [];
        const hit = list.find(catFilter);
        if (hit) return hit;
      }
      return items.find(catFilter);
    };

    const topOrKnit = (it: ClosetItem) =>
      it.category === 'Sweaters & Knits' || it.category === 'Tops' || it.category === 'Golf & Athletic';
    const bottom = (it: ClosetItem) => it.category === 'Bottoms';
    const layerOrAcc = (it: ClosetItem) =>
      it.category === 'Outerwear' || it.category === 'Tailoring & Formal' || it.category === 'Shoes';

    if (items.length < 3) return [];

    const formulas = [
      {
        id: 'earth-greens',
        title: 'Forest & Sage Earth Tones',
        note: 'Greens bring out blue-green eyes best when grounded by deep denim or warm oatmeal.',
        pieces: [
          pick(['forest-green', 'olive', 'sage'], topOrKnit),
          pick(['denim', 'navy', 'camel'], bottom),
          pick(['oatmeal', 'cream', 'camel'], layerOrAcc),
        ].filter((x): x is ClosetItem => Boolean(x)),
      },
      {
        id: 'slate-tailored',
        title: 'Charcoal, Slate & Burgundy Depth',
        note: 'Muted charcoal and slate blue pair effortlessly with oxblood or burgundy accents.',
        pieces: [
          pick(['slate-blue', 'oatmeal', 'cream'], topOrKnit),
          pick(['charcoal', 'warm-gray', 'navy'], bottom),
          pick(['charcoal', 'burgundy', 'oxblood'], layerOrAcc),
        ].filter((x): x is ClosetItem => Boolean(x)),
      },
      {
        id: 'warm-weekend',
        title: 'Oatmeal, Rust & Coastal Navy',
        note: 'Warm foundation neutrals keep terracotta and rust grounded without feeling loud.',
        pieces: [
          pick(['rust', 'terracotta', 'brick', 'camel'], topOrKnit),
          pick(['oatmeal', 'taupe', 'navy'], bottom),
          pick(['navy', 'petrol-blue', 'olive'], layerOrAcc),
        ].filter((x): x is ClosetItem => Boolean(x)),
      },
    ];
    return formulas.filter((f) => f.pieces.length >= 2);
  }, [items, itemsBySwatch]);

  const handleSwatchHexChange = (groupId: string, swatchId: string, hex: string) => {
    const next: OwnerColorPalette = {
      ...palette,
      groups: palette.groups.map((g) =>
        g.id !== groupId
          ? g
          : {
              ...g,
              swatches: g.swatches.map((s) => (s.id === swatchId ? { ...s, hex } : s)),
            },
      ),
    };
    onUpdatePalette(next);
  };

  const handleAddSwatch = (groupId: string) => {
    const label = window.prompt('New swatch name (e.g., Warm Olive, Espresso):');
    if (!label || !label.trim()) return;
    const next: OwnerColorPalette = {
      ...palette,
      groups: palette.groups.map((g) =>
        g.id !== groupId
          ? g
          : {
              ...g,
              swatches: [
                ...g.swatches,
                {
                  id: `custom-${Date.now()}`,
                  name: label.trim(),
                  hex: '#5c603d',
                },
              ],
            },
      ),
    };
    onUpdatePalette(next);
  };

  return (
    <section aria-labelledby="palette-heading" style={{ paddingBottom: 56 }}>
      {/* Editorial Palette Poster Card */}
      <div
        style={{
          background: '#f7f5ef',
          color: '#202124',
          border: '1px solid #e3dfd5',
          borderRadius: 'var(--radius)',
          padding: 'clamp(18px, 3vw, 32px)',
          boxShadow: 'var(--shadow-1)',
          marginBottom: 28,
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: palette.portraitUrl
              ? 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))'
              : '1fr',
            gap: 28,
            alignItems: 'start',
          }}
        >
          {/* Left Portrait + KPI Column */}
          {palette.portraitUrl && (
            <div style={{ maxWidth: 320 }}>
              <div
                style={{
                  borderRadius: 18,
                  overflow: 'hidden',
                  border: '1px solid rgba(0,0,0,0.08)',
                  background: '#e9e5dc',
                  position: 'relative',
                }}
              >
                <img
                  src={palette.portraitUrl}
                  alt={`${owner === 'briar' ? 'Briar' : 'Robbie'} reference portrait`}
                  style={{ width: '100%', height: 'auto', display: 'block' }}
                />
                <div
                  style={{
                    position: 'absolute',
                    left: 14,
                    bottom: 12,
                    padding: '4px 10px',
                    borderRadius: 999,
                    background: 'rgba(24, 30, 26, 0.76)',
                    color: '#ffffff',
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  Colors that work for you
                </div>
              </div>

              {/* Dynamic Count-Up Stats */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: 8,
                  marginTop: 14,
                }}
              >
                <div style={{ background: '#ffffff', padding: '10px 10px', borderRadius: 14, border: '1px solid #e6e2d8' }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, color: '#202124' }}>
                    {countTotalSwatches}
                  </div>
                  <div style={{ fontSize: 12, color: '#5f6368' }}>Best Shades</div>
                </div>
                <div style={{ background: '#ffffff', padding: '10px 10px', borderRadius: 14, border: '1px solid #e6e2d8' }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, color: '#244232' }}>
                    {countAligned}
                  </div>
                  <div style={{ fontSize: 12, color: '#5f6368' }}>In Closet</div>
                </div>
                <div style={{ background: '#ffffff', padding: '10px 10px', borderRadius: 14, border: '1px solid #e6e2d8' }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, color: '#a94b27' }}>
                    {countGaps}
                  </div>
                  <div style={{ fontSize: 12, color: '#5f6368' }}>Open Shades</div>
                </div>
              </div>
            </div>
          )}

          {/* Right Editorial Swatch Sheet */}
          <div style={{ gridColumn: palette.portraitUrl ? 'span 2' : 'span 1', minWidth: 0 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, marginBottom: 20 }}>
              <div style={{ maxWidth: 520 }}>
                <h1
                  id="palette-heading"
                  style={{
                    fontFamily: 'Georgia, "Times New Roman", serif',
                    fontSize: 'clamp(30px, 4vw, 44px)',
                    fontWeight: 400,
                    letterSpacing: '-0.02em',
                    margin: '0 0 6px',
                    color: '#18191b',
                  }}
                >
                  {palette.headline}
                </h1>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    letterSpacing: '0.16em',
                    textTransform: 'uppercase',
                    color: '#7a6855',
                    marginBottom: 12,
                  }}
                >
                  {palette.pillars.join('  ·  ')}
                </div>
                <p style={{ fontSize: 14.5, lineHeight: 1.55, color: '#3c4043', margin: 0 }}>
                  {palette.lede}
                </p>
              </div>

              {/* "The big picture" editorial note card */}
              <div
                style={{
                  background: '#efece3',
                  border: '1px solid #e0dcd0',
                  borderRadius: 16,
                  padding: '14px 16px',
                  maxWidth: 290,
                }}
              >
                <div style={{ fontFamily: 'Georgia, serif', fontStyle: 'italic', fontSize: 18, color: '#202124', marginBottom: 6 }}>
                  {palette.bigPictureTitle}
                </div>
                <p style={{ fontSize: 12.5, lineHeight: 1.5, color: '#3c4043', margin: '0 0 8px' }}>
                  {palette.bigPictureBody}
                </p>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#202124' }}>
                  <span className="nyt-highlight is-visible">{palette.bigPictureEmphasis}</span>
                </div>
              </div>
            </div>

            {/* Swatch Toolbar */}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 16 }}>
              <span style={{ fontSize: 12, color: '#5f6368' }}>
                Tap any swatch to inspect matching pieces in your closet{editingSwatches ? ' or pick a custom color' : ''}.
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn--sm"
                  style={{ background: '#ffffff', color: '#202124', borderColor: '#d5d0c5' }}
                  onClick={() => setEditingSwatches((v) => !v)}
                >
                  <Sparkles size={13} />
                  <span>{editingSwatches ? 'Done Customizing' : 'Customize Swatches'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn--sm"
                  style={{ background: '#ffffff', color: '#5f6368', borderColor: '#d5d0c5' }}
                  onClick={() => onUpdatePalette(null)}
                  title="Reset palette to default"
                >
                  <RotateCcw size={13} />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            {/* 5 Swatch Groups Grid */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 290px), 1fr))',
                gap: 22,
              }}
            >
              {palette.groups.map((group) => (
                <div key={group.id}>
                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 8 }}>
                    <div>
                      <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.09em', textTransform: 'uppercase', color: '#202124' }}>
                        {group.title}
                      </span>
                      {group.subtitle && (
                        <span style={{ fontSize: 12, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#6e6a61', marginLeft: 8 }}>
                          ({group.subtitle})
                        </span>
                      )}
                    </div>
                    {editingSwatches && (
                      <button
                        type="button"
                        onClick={() => handleAddSwatch(group.id)}
                        style={{ fontSize: 12, color: '#1a73e8', fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 3 }}
                      >
                        <Plus size={12} /> Add
                      </button>
                    )}
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: `repeat(${Math.min(group.swatches.length, 6)}, minmax(0, 1fr))`,
                      gap: 8,
                    }}
                  >
                    {group.swatches.map((sw) => {
                      const count = (itemsBySwatch.get(sw.id) ?? []).length;
                      const isSelected = selectedSwatchId === sw.id;
                      return (
                        <div key={sw.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                          <button
                            type="button"
                            onClick={() => setSelectedSwatchId((prev) => (prev === sw.id ? null : sw.id))}
                            style={{
                              width: '100%',
                              aspectRatio: '1 / 1',
                              borderRadius: 8,
                              background: sw.hex,
                              border: isSelected ? '3px solid #18191b' : '1px solid rgba(0,0,0,0.14)',
                              boxShadow: isSelected ? '0 4px 12px rgba(0,0,0,0.18)' : 'none',
                              position: 'relative',
                              cursor: 'pointer',
                              transition: 'transform 160ms ease',
                              transform: isSelected ? 'translateY(-2px)' : 'none',
                            }}
                            title={`${sw.name} (${count} matching pieces)`}
                          >
                            {count > 0 && (
                              <span
                                style={{
                                  position: 'absolute',
                                  top: 4,
                                  right: 4,
                                  padding: '1px 5px',
                                  borderRadius: 999,
                                  fontSize: 12,
                                  fontFamily: 'var(--font-mono)',
                                  fontWeight: 700,
                                  background: 'rgba(255,255,255,0.9)',
                                  color: '#202124',
                                }}
                              >
                                {count}
                              </span>
                            )}
                          </button>
                          {editingSwatches && (
                            <input
                              type="color"
                              value={sw.hex}
                              onChange={(e) => handleSwatchHexChange(group.id, sw.id, e.target.value)}
                              aria-label={`Change ${sw.name} color`}
                              style={{ width: 28, height: 22, marginTop: 4, border: 'none', background: 'transparent', cursor: 'pointer' }}
                            />
                          )}
                          <span style={{ fontSize: 12, color: '#202124', textAlign: 'center', marginTop: 5, lineHeight: 1.2 }}>
                            {sw.name}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* "How these colors connect" footer band */}
            <div
              style={{
                marginTop: 22,
                padding: '12px 16px',
                borderRadius: 14,
                background: '#efece3',
                border: '1px solid #e0dcd0',
                fontSize: 13,
                color: '#3c4043',
              }}
            >
              <strong style={{ color: '#202124' }}>How these colors connect:</strong> {palette.connectNote}
            </div>
          </div>
        </div>
      </div>

      {/* Selected Swatch Live Closet Matches */}
      {activeSwatchObj && (
        <div
          className="reveal-module is-visible"
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius)',
            padding: 20,
            marginBottom: 28,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 7,
                  background: activeSwatchObj.hex,
                  border: '1px solid rgba(0,0,0,0.18)',
                }}
              />
              <div>
                <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 600, margin: 0 }}>
                  {activeSwatchObj.name} in Your Closet ({matchingActiveItems.length})
                </h2>
              </div>
            </div>
            <button type="button" className="btn btn--sm" onClick={() => setSelectedSwatchId(null)}>
              Close
            </button>
          </div>

          {matchingActiveItems.length === 0 ? (
            <p style={{ fontSize: 13.5, color: 'var(--ink-2)', margin: 0 }}>
              No current garments closely match <strong>{activeSwatchObj.name}</strong> — a great candidate shade next time you shop.
            </p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 12 }}>
              {matchingActiveItems.map((it) => (
                <div
                  key={it.id}
                  style={{
                    border: '1px solid var(--line)',
                    borderRadius: 16,
                    background: 'var(--bg)',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onOpenItem(it)}
                    style={{ background: '#ffffff', padding: 10, aspectRatio: '1 / 1', border: 'none', cursor: 'pointer' }}
                  >
                    <img src={it.flatLayUrl} alt={it.name} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                  </button>
                  <div style={{ padding: '8px 10px 10px', display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {it.designer}
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)', lineHeight: 1.25 }}>
                      {it.name}
                    </div>
                    <button
                      type="button"
                      className="btn btn--sm"
                      style={{ marginTop: 'auto', width: '100%' }}
                      onClick={() => onTryOnItem(it)}
                    >
                      <span>Try On</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Scroll-Revealed NYT Module: Outfit Inspiration Pulled From Real Closet */}
      {outfitFormulas.length > 0 && (
        <div data-reveal className="reveal-module">
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--accent)' }}>
              Outfit Inspiration
            </div>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(22px, 2.5vw, 28px)', fontWeight: 500, margin: '4px 0' }}>
              Harmonious pairings pulled from your closet
            </h2>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 290px), 1fr))', gap: 16 }}>
            {outfitFormulas.map((f) => (
              <div
                key={f.id}
                style={{
                  background: 'var(--surface)',
                  border: '1px solid var(--line)',
                  borderRadius: 20,
                  padding: 16,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'grid', gridTemplateColumns: `repeat(${f.pieces.length}, 1fr)`, gap: 8 }}>
                  {f.pieces.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onTryOnItem(p)}
                      style={{
                        aspectRatio: '1 / 1',
                        background: '#ffffff',
                        borderRadius: 12,
                        border: '1px solid var(--line)',
                        padding: 6,
                        cursor: 'pointer',
                      }}
                      title={`Try on ${p.name}`}
                    >
                      <img src={p.flatLayUrl} alt={p.name} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                    </button>
                  ))}
                </div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 600, color: 'var(--ink)' }}>
                  {f.title}
                </div>
                <p style={{ fontSize: 12.5, color: 'var(--ink-2)', margin: 0, lineHeight: 1.45 }}>
                  {f.note}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
