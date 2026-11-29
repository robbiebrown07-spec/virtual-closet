import React, { useMemo, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Maximize2, Pencil, RotateCcw, X } from 'lucide-react';
import type { ClosetItem, OwnerId } from '../types';
import {
  ALL_SPECTRUM_SQUARES,
  getSquareRating,
  matchItemToHex,
  type ColorRating,
  type OwnerColorPalette,
  type SpectrumSquare,
} from '../lib/best-colors';
import { compareItemsByColor } from '../lib/unified-filters';
import type { LightboxImageTarget } from './ImageLightboxModal';

interface BestColorsViewProps {
  owner: OwnerId;
  items: ClosetItem[];
  palette: OwnerColorPalette;
  onUpdatePalette: (next: OwnerColorPalette | null) => void;
  onOpenItem: (item: ClosetItem) => void;
  onTryOnItem: (item: ClosetItem) => void;
  onZoomImage: (target: LightboxImageTarget) => void;
}

const BEST_FAMILY_ORDER: Array<{ key: string; label: string; families: string[] }> = [
  {
    key: 'neutrals',
    label: 'Warm Neutrals & Greys',
    families: ['Whites & Neutrals', 'Greys & Blacks'],
  },
  {
    key: 'greens',
    label: 'Greens & Olives',
    families: ['Greens'],
  },
  {
    key: 'blues',
    label: 'Blues & Teals',
    families: ['Blues & Teals'],
  },
  {
    key: 'earth',
    label: 'Earth, Rust & Burgundy',
    families: ['Reds & Oranges', 'Yellows & Oranges'],
  },
  {
    key: 'plums',
    label: 'Plums & Wine',
    families: ['Purples'],
  },
];

function classifyAvoidGroup(sq: SpectrumSquare): 'stark' | 'pastel' | 'bright' {
  const id = sq.id;
  if (id === 'stark-white' || id === 'jet-black' || id === 'icy-silver') {
    return 'stark';
  }
  if (
    id.includes('icy') ||
    id.includes('pastel') ||
    id.includes('baby') ||
    id === 'stark-ivory'
  ) {
    return 'pastel';
  }
  return 'bright';
}

export const BestColorsView: React.FC<BestColorsViewProps> = ({
  owner,
  items,
  palette,
  onUpdatePalette,
  onOpenItem,
  onTryOnItem,
  onZoomImage,
}) => {
  const [selectedSquareId, setSelectedSquareId] = useState<string | null>(null);
  const [customizing, setCustomizing] = useState<boolean>(false);
  const [showNeutrals, setShowNeutrals] = useState<boolean>(false);

  const activeItems = useMemo(() => items.filter((i) => !i.archived), [items]);

  // Assign each closet item to its single closest shade in the spectrum (MECE — 100% consistent count & click view!)
  const itemsBySquare = useMemo(() => {
    const map = new Map<string, ClosetItem[]>();
    for (const sq of ALL_SPECTRUM_SQUARES) map.set(sq.id, []);
    for (const it of activeItems) {
      let bestId = ALL_SPECTRUM_SQUARES[0].id;
      let bestDist = Infinity;
      for (const sq of ALL_SPECTRUM_SQUARES) {
        const d = matchItemToHex(it, sq.hex, sq.name, sq.id, sq.family);
        if (d < bestDist) {
          bestDist = d;
          bestId = sq.id;
        }
      }
      if (bestDist <= 28) {
        map.get(bestId)?.push(it);
      }
    }
    for (const list of map.values()) {
      list.sort(compareItemsByColor);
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

  const bestSquares = useMemo(
    () => ALL_SPECTRUM_SQUARES.filter((s) => ratingsMap.get(s.id) === 'best'),
    [ratingsMap],
  );
  const avoidSquares = useMemo(
    () => ALL_SPECTRUM_SQUARES.filter((s) => ratingsMap.get(s.id) === 'avoid'),
    [ratingsMap],
  );
  const neutralSquares = useMemo(
    () => ALL_SPECTRUM_SQUARES.filter((s) => ratingsMap.get(s.id) === 'neutral'),
    [ratingsMap],
  );

  const bestByFamily = useMemo(() => {
    return BEST_FAMILY_ORDER.map((group) => ({
      ...group,
      swatches: bestSquares.filter((sq) => group.families.includes(sq.family)),
    })).filter((g) => g.swatches.length > 0);
  }, [bestSquares]);

  const avoidGroups = useMemo(() => {
    const stark = avoidSquares.filter((s) => classifyAvoidGroup(s) === 'stark');
    const pastel = avoidSquares.filter((s) => classifyAvoidGroup(s) === 'pastel');
    const bright = avoidSquares.filter((s) => classifyAvoidGroup(s) === 'bright');
    return [
      { key: 'stark', label: 'Stark Contrasts', swatches: stark },
      { key: 'pastel', label: 'Icy Pastels', swatches: pastel },
      { key: 'bright', label: 'Neons & High-Chroma Brights', swatches: bright },
    ].filter((g) => g.swatches.length > 0);
  }, [avoidSquares]);

  const selectedSquare: SpectrumSquare | null = useMemo(
    () => ALL_SPECTRUM_SQUARES.find((s) => s.id === selectedSquareId) ?? null,
    [selectedSquareId],
  );

  // Uses the exact same `itemsBySquare` bucket displayed under each swatch so numbers match 100%
  const matchingSelectedItems = useMemo(() => {
    if (!selectedSquare) return [];
    return itemsBySquare.get(selectedSquare.id) ?? [];
  }, [itemsBySquare, selectedSquare]);

  const handleCycleRating = (sq: SpectrumSquare) => {
    const curr = ratingsMap.get(sq.id) ?? 'neutral';
    const nextRating: ColorRating =
      curr === 'best' ? 'neutral' : curr === 'neutral' ? 'avoid' : 'best';
    const nextOverrides = { ...(palette.spectrumOverrides ?? {}), [sq.id]: nextRating };
    onUpdatePalette({ ...palette, spectrumOverrides: nextOverrides });
  };

  const handleSwatchClick = (sq: SpectrumSquare) => {
    if (customizing) {
      handleCycleRating(sq);
      return;
    }
    setSelectedSquareId((prev) => (prev === sq.id ? null : sq.id));
  };

  const renderClosetMatchesDrawer = () => {
    if (!selectedSquare || customizing) return null;
    const rating = ratingsMap.get(selectedSquare.id) ?? 'neutral';
    const sectionLabel =
      rating === 'best'
        ? 'Your Color'
        : rating === 'avoid'
          ? 'Color to Skip'
          : 'Everyday Neutral';

    return (
      <div
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius)',
          padding: '20px 22px',
          boxShadow: 'var(--shadow-1)',
          marginBottom: 28,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: matchingSelectedItems.length > 0 ? 16 : 4,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                background: selectedSquare.hex,
                border: '1px solid rgba(15, 23, 42, 0.12)',
                flexShrink: 0,
              }}
            />
            <div>
              <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink)' }}>
                {selectedSquare.name}
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>
                {sectionLabel} · {matchingSelectedItems.length}{' '}
                {matchingSelectedItems.length === 1 ? 'piece' : 'pieces'} in closet
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn btn--sm"
            onClick={() => setSelectedSquareId(null)}
          >
            <X size={13} />
            <span>Close</span>
          </button>
        </div>

        {matchingSelectedItems.length === 0 ? (
          <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--ink-2)' }}>
            No pieces in this shade are currently in your closet.
          </p>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(148px, 1fr))',
              gap: 12,
            }}
          >
            {matchingSelectedItems.map((it) => (
              <div
                key={it.id}
                style={{
                  background: 'var(--bg)',
                  border: '1px solid var(--line)',
                  borderRadius: 16,
                  padding: 10,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div
                  style={{
                    aspectRatio: '1 / 1',
                    background: '#ffffff',
                    borderRadius: 12,
                    overflow: 'hidden',
                    position: 'relative',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onOpenItem(it)}
                    style={{
                      width: '100%',
                      height: '100%',
                      padding: 8,
                      border: 'none',
                      background: 'none',
                      cursor: 'pointer',
                    }}
                  >
                    <img
                      src={it.flatLayUrl}
                      alt={it.name}
                      loading="lazy"
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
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
                        bottom: 6,
                        right: 6,
                        width: 26,
                        height: 26,
                        borderRadius: '50%',
                        border: '1px solid #dadce0',
                        background: 'rgba(255,255,255,0.94)',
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

                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: 'var(--ink)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {it.name}
                </div>

                <button
                  type="button"
                  className="btn btn--sm"
                  style={{ justifyContent: 'center', width: '100%', marginTop: 'auto' }}
                  onClick={() => onTryOnItem(it)}
                >
                  <span>Try On</span>
                  <ArrowRight size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <section aria-labelledby="palette-heading" style={{ paddingBottom: 64 }}>
      {/* Calm Editorial Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: 16,
          marginBottom: 24,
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
            {owner === 'briar' ? 'Briar’s Colors' : 'Your Colors'}
          </h1>
          <p
            style={{
              margin: '6px 0 0',
              fontSize: 14,
              color: 'var(--ink-2)',
              maxWidth: 540,
            }}
          >
            {owner === 'briar'
              ? 'Soft botanicals, coastal blues, and warm neutrals — tap any shade to view matching closet pieces.'
              : 'Muted earth, forest, and coastal tones that flatter you — tap any shade to view matching closet pieces.'}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className={`btn btn--sm ${customizing ? 'btn--primary' : ''}`}
            onClick={() => {
              setCustomizing((v) => !v);
              if (!customizing) setShowNeutrals(true);
            }}
          >
            <Pencil size={13} />
            <span>{customizing ? 'Done' : 'Customize'}</span>
          </button>
          {palette.spectrumOverrides && Object.keys(palette.spectrumOverrides).length > 0 && (
            <button
              type="button"
              className="btn btn--sm"
              onClick={() => onUpdatePalette(null)}
              title="Reset palette to defaults"
            >
              <RotateCcw size={13} />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {customizing && (
        <div
          style={{
            fontSize: 13,
            color: 'var(--accent)',
            background: 'var(--accent-soft)',
            padding: '10px 14px',
            borderRadius: 14,
            marginBottom: 20,
          }}
        >
          Tap any shade to move it between <strong>Your Colors</strong> → <strong>Everyday Neutrals</strong> →{' '}
          <strong>Colors to Skip</strong>.
        </div>
      )}

      {/* Selected Shade Closet Matches Drawer */}
      {renderClosetMatchesDrawer()}

      {/* =====================================================================
          SECTION 1: COLORS THAT FLATTER YOU (Spacious Paint-Deck Families)
         ===================================================================== */}
      <div
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius)',
          padding: 'clamp(20px, 3vw, 30px)',
          boxShadow: 'var(--shadow-1)',
          marginBottom: 28,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 22,
            paddingBottom: 14,
            borderBottom: '1px solid var(--line)',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h2
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 19,
                fontWeight: 500,
                letterSpacing: '-0.01em',
                margin: 0,
                color: 'var(--ink)',
              }}
            >
              Colors That Flatter You
            </h2>
          </div>
          <span style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>
            {bestSquares.length} shades
          </span>
        </div>

        <div style={{ display: 'grid', gap: 26 }}>
          {bestByFamily.map((group) => (
            <div key={group.key}>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  color: 'var(--ink-2)',
                  marginBottom: 12,
                }}
              >
                {group.label}
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(108px, 1fr))',
                  gap: 14,
                }}
              >
                {group.swatches.map((sq) => {
                  const count = itemsBySquare.get(sq.id)?.length ?? 0;
                  const isSelected = selectedSquareId === sq.id && !customizing;
                  return (
                    <button
                      key={sq.id}
                      type="button"
                      onClick={() => handleSwatchClick(sq)}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'flex-start',
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      <div
                        style={{
                          width: '100%',
                          height: 64,
                          borderRadius: 14,
                          background: sq.hex,
                          border: '1px solid rgba(15, 23, 42, 0.09)',
                          boxShadow: isSelected
                            ? '0 0 0 2px var(--surface), 0 0 0 4px var(--accent)'
                            : '0 1px 2px rgba(15, 23, 42, 0.04)',
                          transition: 'transform 150ms ease, box-shadow 150ms ease',
                          transform: isSelected ? 'translateY(-1px)' : 'none',
                        }}
                      />
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: 500,
                          color: 'var(--ink)',
                          marginTop: 7,
                          lineHeight: 1.25,
                        }}
                      >
                        {sq.name}
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: 'var(--ink-2)',
                          marginTop: 1,
                        }}
                      >
                        {count > 0 ? `${count} in closet` : '\u00A0'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* =====================================================================
          SECTION 2: COLORS TO SKIP (Identical Paint-Deck Module Layout!)
         ===================================================================== */}
      <div
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius)',
          padding: 'clamp(20px, 3vw, 30px)',
          boxShadow: 'var(--shadow-1)',
          marginBottom: 28,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 22,
            paddingBottom: 14,
            borderBottom: '1px solid var(--line)',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h2
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 19,
                fontWeight: 500,
                letterSpacing: '-0.01em',
                margin: 0,
                color: 'var(--ink)',
              }}
            >
              Colors to Skip
            </h2>
          </div>
          <span style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>
            {avoidSquares.length} shades
          </span>
        </div>

        <div style={{ display: 'grid', gap: 26 }}>
          {avoidGroups.map((group) => (
            <div key={group.key}>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  color: 'var(--ink-2)',
                  marginBottom: 12,
                }}
              >
                {group.label}
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(108px, 1fr))',
                  gap: 14,
                }}
              >
                {group.swatches.map((sq) => {
                  const count = itemsBySquare.get(sq.id)?.length ?? 0;
                  const isSelected = selectedSquareId === sq.id && !customizing;
                  return (
                    <button
                      key={sq.id}
                      type="button"
                      onClick={() => handleSwatchClick(sq)}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'flex-start',
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      <div
                        style={{
                          width: '100%',
                          height: 64,
                          borderRadius: 14,
                          background: sq.hex,
                          border: '1px solid rgba(15, 23, 42, 0.09)',
                          boxShadow: isSelected
                            ? '0 0 0 2px var(--surface), 0 0 0 4px var(--accent)'
                            : '0 1px 2px rgba(15, 23, 42, 0.04)',
                          transition: 'transform 150ms ease, box-shadow 150ms ease',
                          transform: isSelected ? 'translateY(-1px)' : 'none',
                        }}
                      />
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: 500,
                          color: 'var(--ink)',
                          marginTop: 7,
                          lineHeight: 1.25,
                        }}
                      >
                        {sq.name}
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: 'var(--ink-2)',
                          marginTop: 1,
                        }}
                      >
                        {count > 0 ? `${count} in closet` : '\u00A0'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* =====================================================================
          OPTIONAL QUIET DISCLOSURE: WEARABLE EVERYDAY NEUTRALS
         ===================================================================== */}
      <div
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius)',
          overflow: 'hidden',
        }}
      >
        <button
          type="button"
          onClick={() => setShowNeutrals((v) => !v)}
          style={{
            width: '100%',
            padding: '16px 22px',
            background: 'none',
            border: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            cursor: 'pointer',
            textAlign: 'left',
          }}
        >
          <div>
            <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--ink)' }}>
              Everyday Wearable Neutrals
            </span>
            <span style={{ fontSize: 12.5, color: 'var(--ink-2)', marginLeft: 8 }}>
              ({neutralSquares.length} easy pairing shades like Chambray, Sky Blue &amp; Khaki)
            </span>
          </div>
          {showNeutrals ? (
            <ChevronUp size={16} style={{ color: 'var(--ink-2)', flexShrink: 0 }} />
          ) : (
            <ChevronDown size={16} style={{ color: 'var(--ink-2)', flexShrink: 0 }} />
          )}
        </button>

        {showNeutrals && (
          <div
            style={{
              padding: '4px 22px 22px',
              borderTop: '1px solid var(--line)',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
                paddingTop: 14,
              }}
            >
              {neutralSquares.map((sq) => {
                const count = itemsBySquare.get(sq.id)?.length ?? 0;
                const isSelected = selectedSquareId === sq.id && !customizing;
                return (
                  <button
                    key={sq.id}
                    type="button"
                    onClick={() => handleSwatchClick(sq)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '6px 12px 6px 8px',
                      borderRadius: 999,
                      background: 'var(--bg)',
                      border: isSelected ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                      color: 'var(--ink)',
                      fontSize: 12.5,
                      cursor: 'pointer',
                    }}
                  >
                    <span
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: '50%',
                        background: sq.hex,
                        border: '1px solid rgba(15, 23, 42, 0.14)',
                        flexShrink: 0,
                      }}
                    />
                    <span>{sq.name}</span>
                    {count > 0 && (
                      <span style={{ fontSize: 12, color: 'var(--ink-2)' }}>· {count}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
