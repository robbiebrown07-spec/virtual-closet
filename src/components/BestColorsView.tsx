import React, { useMemo, useState } from 'react';
import { ArrowRight, Maximize2, Pencil, RotateCcw } from 'lucide-react';
import type { ClosetItem, OwnerId } from '../types';
import {
  ALL_SPECTRUM_SQUARES,
  getSquareRating,
  matchItemToHex,
  type ColorRating,
  type OwnerColorPalette,
  type SpectrumSquare,
} from '../lib/best-colors';
import type { LightboxImageTarget } from './ImageLightboxModal';
import { useCountUp } from './useCountUp';
import { useScrollReveal } from './useScrollReveal';

interface BestColorsViewProps {
  owner: OwnerId;
  items: ClosetItem[];
  palette: OwnerColorPalette;
  onUpdatePalette: (next: OwnerColorPalette | null) => void;
  onOpenItem: (item: ClosetItem) => void;
  onTryOnItem: (item: ClosetItem) => void;
  onZoomImage: (target: LightboxImageTarget) => void;
}

type GridFilter = 'all' | 'best' | 'avoid';

export const BestColorsView: React.FC<BestColorsViewProps> = ({
  owner,
  items,
  palette,
  onUpdatePalette,
  onOpenItem,
  onTryOnItem,
  onZoomImage,
}) => {
  const [filterMode, setFilterMode] = useState<GridFilter>('all');
  const [selectedSquareId, setSelectedSquareId] = useState<string | null>(null);
  const [editBorders, setEditBorders] = useState<boolean>(false);

  useScrollReveal(`${owner}-${filterMode}-${items.length}`);

  const activeItems = useMemo(() => items.filter((i) => !i.archived), [items]);

  // Assign each closet item to its single closest square in the 72-color spectrum
  const itemsBySquare = useMemo(() => {
    const map = new Map<string, ClosetItem[]>();
    for (const sq of ALL_SPECTRUM_SQUARES) map.set(sq.id, []);
    for (const it of activeItems) {
      let bestId = ALL_SPECTRUM_SQUARES[0].id;
      let bestDist = Infinity;
      for (const sq of ALL_SPECTRUM_SQUARES) {
        const d = matchItemToHex(it, sq.hex, sq.name);
        if (d < bestDist) {
          bestDist = d;
          bestId = sq.id;
        }
      }
      if (bestDist <= 22) {
        map.get(bestId)?.push(it);
      }
    }
    return map;
  }, [activeItems]);

  const ratingsMap = useMemo(() => {
    const m = new Map<string, ColorRating>();
    for (const sq of ALL_SPECTRUM_SQUARES) {
      m.set(sq.id, getSquareRating(sq, owner, palette));
    }
    return m;
  }, [owner, palette]);

  const bestCountRaw = useMemo(
    () => ALL_SPECTRUM_SQUARES.filter((s) => ratingsMap.get(s.id) === 'best').length,
    [ratingsMap],
  );
  const avoidCountRaw = useMemo(
    () => ALL_SPECTRUM_SQUARES.filter((s) => ratingsMap.get(s.id) === 'avoid').length,
    [ratingsMap],
  );
  const ownedBestCountRaw = useMemo(
    () =>
      ALL_SPECTRUM_SQUARES.reduce(
        (sum, s) =>
          ratingsMap.get(s.id) === 'best' ? sum + (itemsBySquare.get(s.id)?.length ?? 0) : sum,
        0,
      ),
    [ratingsMap, itemsBySquare],
  );

  const countBest = useCountUp(bestCountRaw);
  const countOwnedBest = useCountUp(ownedBestCountRaw);
  const countAvoid = useCountUp(avoidCountRaw);

  const visibleSquares = useMemo(() => {
    if (filterMode === 'best') {
      return ALL_SPECTRUM_SQUARES.filter((s) => ratingsMap.get(s.id) === 'best');
    }
    if (filterMode === 'avoid') {
      return ALL_SPECTRUM_SQUARES.filter((s) => ratingsMap.get(s.id) === 'avoid');
    }
    return ALL_SPECTRUM_SQUARES;
  }, [filterMode, ratingsMap]);

  const selectedSquare: SpectrumSquare | null = useMemo(
    () => ALL_SPECTRUM_SQUARES.find((s) => s.id === selectedSquareId) ?? null,
    [selectedSquareId],
  );

  const matchingSelectedItems = useMemo(() => {
    if (!selectedSquare) return [];
    // Include items within close perceptual Delta-E of the tapped square
    return activeItems.filter(
      (it) => matchItemToHex(it, selectedSquare.hex, selectedSquare.name) <= 18.5,
    );
  }, [activeItems, selectedSquare]);

  const handleSquareClick = (sq: SpectrumSquare) => {
    if (editBorders) {
      const curr = ratingsMap.get(sq.id) ?? 'neutral';
      const nextRating: ColorRating =
        curr === 'best' ? 'avoid' : curr === 'avoid' ? 'neutral' : 'best';
      const nextOverrides = { ...(palette.spectrumOverrides ?? {}), [sq.id]: nextRating };
      onUpdatePalette({ ...palette, spectrumOverrides: nextOverrides });
      return;
    }
    setSelectedSquareId((prev) => (prev === sq.id ? null : sq.id));
  };

  return (
    <section aria-labelledby="palette-heading" style={{ paddingBottom: 56 }}>
      {/* Clean Site-Consistent Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          marginBottom: 18,
        }}
      >
        <div>
          <h1
            id="palette-heading"
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 'clamp(24px, 2.8vw, 32px)',
              fontWeight: 500,
              letterSpacing: '-0.02em',
              margin: 0,
              color: 'var(--ink)',
            }}
          >
            {owner === 'briar' ? 'Briar’s Colors' : 'Best Colors'}
          </h1>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
            <span style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 600, color: '#1e8e3e' }}>
              {countBest}
            </span>
            <span style={{ fontSize: 12, color: 'var(--ink-2)' }}>Best</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
            <span style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 600, color: 'var(--accent)' }}>
              {countOwnedBest}
            </span>
            <span style={{ fontSize: 12, color: 'var(--ink-2)' }}>In Closet</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
            <span style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 600, color: '#d93025' }}>
              {countAvoid}
            </span>
            <span style={{ fontSize: 12, color: 'var(--ink-2)' }}>Worst</span>
          </div>
        </div>
      </div>

      {/* Main Color Squares Card — Consistent Surface & Fonts */}
      <div
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius)',
          padding: 'clamp(16px, 2.5vw, 24px)',
          boxShadow: 'var(--shadow-1)',
          marginBottom: 24,
        }}
      >
        {/* Filter + Legend Toolbar */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 18,
          }}
        >
          <div className="segmented-tabs" role="tablist" aria-label="Color filter">
            <button
              type="button"
              role="tab"
              aria-selected={filterMode === 'all'}
              className={`segmented-tabs__tab ${filterMode === 'all' ? 'is-active' : ''}`}
              onClick={() => setFilterMode('all')}
            >
              All Colors
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filterMode === 'best'}
              className={`segmented-tabs__tab ${filterMode === 'best' ? 'is-active' : ''}`}
              onClick={() => setFilterMode('best')}
            >
              Best Only
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filterMode === 'avoid'}
              className={`segmented-tabs__tab ${filterMode === 'avoid' ? 'is-active' : ''}`}
              onClick={() => setFilterMode('avoid')}
            >
              Worst Only
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--ink-2)' }}>
              <span
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 4,
                  background: '#244232',
                  border: '2.5px solid #1e8e3e',
                  display: 'inline-block',
                }}
              />
              Best
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--ink-2)' }}>
              <span
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 4,
                  background: '#a8ff1a',
                  border: '2.5px solid #d93025',
                  display: 'inline-block',
                }}
              />
              Worst
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--ink-2)' }}>
              <span
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 4,
                  background: '#9ea5ae',
                  border: '1px solid var(--line-strong)',
                  display: 'inline-block',
                }}
              />
              Neutral
            </span>

            <button
              type="button"
              className={`btn btn--sm ${editBorders ? 'btn--primary' : ''}`}
              onClick={() => setEditBorders((v) => !v)}
            >
              <Pencil size={13} />
              <span>{editBorders ? 'Done' : 'Edit'}</span>
            </button>
            {palette.spectrumOverrides && Object.keys(palette.spectrumOverrides).length > 0 && (
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => onUpdatePalette(null)}
                title="Reset custom borders"
              >
                <RotateCcw size={13} />
              </button>
            )}
          </div>
        </div>

        {editBorders && (
          <div
            style={{
              fontSize: 12.5,
              color: 'var(--accent)',
              background: 'var(--accent-soft)',
              padding: '8px 12px',
              borderRadius: 10,
              marginBottom: 14,
            }}
          >
            Tap any square to cycle its border: <strong>Green (Best)</strong> → <strong>Red (Worst)</strong> → <strong>Neutral</strong>.
          </div>
        )}

        {/* Compact Little-Squares Spectrum Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(64px, 1fr))',
            gap: 10,
          }}
        >
          {visibleSquares.map((sq) => {
            const rating = ratingsMap.get(sq.id) ?? 'neutral';
            const closetCount = itemsBySquare.get(sq.id)?.length ?? 0;
            const isSelected = selectedSquareId === sq.id;

            const borderStyle =
              rating === 'best'
                ? '3px solid #1e8e3e'
                : rating === 'avoid'
                  ? '3px solid #d93025'
                  : '1px solid var(--line-strong)';

            const ringShadow = isSelected
              ? '0 0 0 3px var(--accent)'
              : rating === 'best'
                ? '0 2px 6px rgba(30, 142, 62, 0.18)'
                : rating === 'avoid'
                  ? '0 2px 6px rgba(217, 48, 37, 0.15)'
                  : 'none';

            return (
              <button
                key={sq.id}
                type="button"
                onClick={() => handleSquareClick(sq)}
                title={`${sq.name} (${rating === 'best' ? 'Best color' : rating === 'avoid' ? 'Worst / avoid' : 'Neutral'})`}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                }}
              >
                <div
                  style={{
                    width: '100%',
                    aspectRatio: '1 / 1',
                    borderRadius: 10,
                    background: sq.hex,
                    border: borderStyle,
                    boxShadow: ringShadow,
                    position: 'relative',
                    transition: 'transform 140ms ease',
                    transform: isSelected ? 'scale(1.05)' : 'none',
                  }}
                >
                  {closetCount > 0 && (
                    <span
                      style={{
                        position: 'absolute',
                        bottom: 4,
                        right: 4,
                        padding: '0 5px',
                        minWidth: 18,
                        height: 18,
                        borderRadius: 999,
                        fontSize: 11,
                        fontFamily: 'var(--font-mono)',
                        fontWeight: 700,
                        background: 'rgba(255, 255, 255, 0.92)',
                        color: '#202124',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {closetCount}
                    </span>
                  )}
                </div>
                <span
                  style={{
                    fontSize: 11.5,
                    color: rating === 'best' ? 'var(--ink)' : 'var(--ink-2)',
                    fontWeight: rating === 'best' ? 600 : 400,
                    marginTop: 4,
                    lineHeight: 1.15,
                    textAlign: 'center',
                    maxWidth: '100%',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {sq.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Color Closet Drawer */}
      {selectedSquare && (
        <div
          className="reveal-module is-visible"
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius)',
            padding: 20,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              marginBottom: 14,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 8,
                  background: selectedSquare.hex,
                  border:
                    ratingsMap.get(selectedSquare.id) === 'best'
                      ? '3px solid #1e8e3e'
                      : ratingsMap.get(selectedSquare.id) === 'avoid'
                        ? '3px solid #d93025'
                        : '1px solid var(--line-strong)',
                }}
              />
              <div>
                <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 600, margin: 0 }}>
                  {selectedSquare.name}
                </h2>
                <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                  {ratingsMap.get(selectedSquare.id) === 'best'
                    ? 'Best color for you'
                    : ratingsMap.get(selectedSquare.id) === 'avoid'
                      ? 'Avoid / overpowering shade'
                      : 'Everyday neutral shade'}{' '}
                  · {matchingSelectedItems.length} in closet
                </div>
              </div>
            </div>

            <button type="button" className="btn btn--sm" onClick={() => setSelectedSquareId(null)}>
              Close
            </button>
          </div>

          {matchingSelectedItems.length === 0 ? (
            <p style={{ fontSize: 13.5, color: 'var(--ink-2)', margin: 0 }}>
              No pieces in this shade currently in your closet.
            </p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(148px, 1fr))', gap: 12 }}>
              {matchingSelectedItems.map((it) => (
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
                  <div style={{ position: 'relative', background: '#ffffff', aspectRatio: '1 / 1' }}>
                    <button
                      type="button"
                      onClick={() => onOpenItem(it)}
                      style={{
                        width: '100%',
                        height: '100%',
                        padding: 10,
                        background: 'transparent',
                        border: 'none',
                        cursor: 'pointer',
                      }}
                    >
                      <img src={it.flatLayUrl} alt={it.name} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                    </button>
                    {it.flatLayUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          onZoomImage({
                            src: it.flatLayUrl,
                            title: it.name,
                            subtitle: `${it.designer} · ${it.color}`,
                          })
                        }
                        aria-label={`Zoom ${it.name}`}
                        style={{
                          position: 'absolute',
                          right: 6,
                          bottom: 6,
                          width: 26,
                          height: 26,
                          borderRadius: 999,
                          border: '1px solid rgba(0,0,0,0.12)',
                          background: 'rgba(255,255,255,0.92)',
                          color: '#3c4043',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                        }}
                      >
                        <Maximize2 size={12} />
                      </button>
                    )}
                  </div>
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
    </section>
  );
};
