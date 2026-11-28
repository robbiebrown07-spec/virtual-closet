import React, { useMemo } from 'react';
import { scaleLinear } from 'd3-scale';
import { rollups } from 'd3-array';
import { Layers, Sparkles } from 'lucide-react';
import type { ClosetItem } from '../types';

const CORE_FOUR_PALETTE = ['#4285f4', '#34a853', '#fbbc04', '#ea4335', '#5f6368'];

interface WardrobeBreakdownViewProps {
  items: ClosetItem[];
  onFilterCategory: (category: ClosetItem['category']) => void;
}

export const WardrobeBreakdownView: React.FC<WardrobeBreakdownViewProps> = ({
  items,
  onFilterCategory,
}) => {
  const activeItems = useMemo(() => items.filter((i) => !i.archived), [items]);
  const total = Math.max(activeItems.length, 1);

  const byCategory = useMemo(() => {
    return rollups(
      activeItems,
      (v) => v.length,
      (d) => d.category,
    ).sort((a, b) => b[1] - a[1]);
  }, [activeItems]);

  const byColor = useMemo(() => {
    return rollups(
      activeItems,
      (v) => ({ count: v.length, sampleHex: v[0]?.colorHex ?? '#5b8ec9' }),
      (d) => d.colorFamily || 'Other',
    ).sort((a, b) => b[1].count - a[1].count);
  }, [activeItems]);

  const byPattern = useMemo(() => {
    return rollups(
      activeItems,
      (v) => v.length,
      (d) => d.pattern,
    ).sort((a, b) => b[1] - a[1]);
  }, [activeItems]);

  const byDesigner = useMemo(() => {
    return rollups(
      activeItems,
      (v) => v.length,
      (d) => d.designer || 'Unknown',
    )
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
  }, [activeItems]);

  const maxCatCount = Math.max(...byCategory.map((d) => d[1]), 1);
  const catScale = useMemo(
    () => scaleLinear().domain([0, maxCatCount]).range([0, 100]),
    [maxCatCount],
  );

  return (
    <section aria-labelledby="breakdown-heading">
      <div className="hero-band">
        <div className="hero-band__copy">
          <span className="eyebrow">
            <Sparkles size={13} />
            Wardrobe Anatomy
          </span>
          <h1 id="breakdown-heading" className="hero-band__title">
            How your closet balances by color and cut.
          </h1>
          <p className="hero-band__lede">
            A visual inventory of every piece currently cataloged—laying the foundation for automated outfit combinations next.
          </p>
        </div>
      </div>

      <div className="insights-grid">
        {/* Chart 1: Category Proportions */}
        <article className="chart-card">
          <div>
            <h2 className="chart-card__title">Pieces by Clothing Type</h2>
            <p className="chart-card__lede">
              Click any category bar to jump directly to those garments in your studio grid.
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
            {byCategory.map(([cat, count], idx) => {
              const widthPct = catScale(count);
              const fill = CORE_FOUR_PALETTE[idx % CORE_FOUR_PALETTE.length];
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onFilterCategory(cat)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    padding: 0,
                    textAlign: 'left',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5 }}>
                    <span style={{ fontWeight: 600 }}>{cat}</span>
                    <span style={{ color: 'var(--ink-2)', fontFamily: 'var(--font-mono)', fontSize: 12.5 }}>
                      {count} ({Math.round((count / total) * 100)}%)
                    </span>
                  </div>
                  <svg width="100%" height="10" role="presentation" style={{ borderRadius: 99, overflow: 'hidden', background: 'var(--surface-subtle)' }}>
                    <rect x="0" y="0" width={`${widthPct}%`} height="10" rx="5" fill={fill} />
                  </svg>
                </button>
              );
            })}
          </div>

          <table className="sr-only">
            <caption>Wardrobe pieces by clothing category</caption>
            <thead>
              <tr>
                <th>Category</th>
                <th>Count</th>
              </tr>
            </thead>
            <tbody>
              {byCategory.map(([cat, count]) => (
                <tr key={cat}>
                  <td>{cat}</td>
                  <td>{count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </article>

        {/* Chart 2: Color Spectrum Strip */}
        <article className="chart-card">
          <div>
            <h2 className="chart-card__title">Wardrobe Color Palette</h2>
            <p className="chart-card__lede">
              Proportional color balance across all {activeItems.length} cataloged pieces.
            </p>
          </div>

          <svg
            width="100%"
            height="34"
            role="img"
            aria-label="Proportional stacked bar of wardrobe colors"
            style={{ borderRadius: 12, overflow: 'hidden', border: '1px solid var(--line)' }}
          >
            {byColor
              .reduce<Array<{ family: string; count: number; sampleHex: string; x: number; w: number }>>(
                (acc, [family, { count, sampleHex }]) => {
                  const prevEnd = acc.length > 0 ? acc[acc.length - 1].x + acc[acc.length - 1].w : 0;
                  const w = (count / total) * 100;
                  acc.push({ family, count, sampleHex, x: prevEnd, w });
                  return acc;
                },
                [],
              )
              .map(({ family, count, sampleHex, x, w }) => (
                <rect
                  key={family}
                  x={`${x}%`}
                  y="0"
                  width={`${w}%`}
                  height="34"
                  fill={sampleHex}
                >
                  <title>{`${family}: ${count} items`}</title>
                </rect>
              ))}
          </svg>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {byColor.map(([family, { count, sampleHex }]) => (
              <div
                key={family}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 7,
                  padding: '5px 11px',
                  borderRadius: 999,
                  border: '1px solid var(--line)',
                  fontSize: 13,
                }}
              >
                <span
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: '50%',
                    background: sampleHex,
                    border: '1px solid rgba(0,0,0,0.18)',
                  }}
                />
                <span>{family}</span>
                <strong style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{count}</strong>
              </div>
            ))}
          </div>

          <table className="sr-only">
            <caption>Wardrobe pieces by color family</caption>
            <thead>
              <tr>
                <th>Color Family</th>
                <th>Count</th>
              </tr>
            </thead>
            <tbody>
              {byColor.map(([family, { count }]) => (
                <tr key={family}>
                  <td>{family}</td>
                  <td>{count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </article>

        {/* Chart 3: Top Designers */}
        <article className="chart-card">
          <div>
            <h2 className="chart-card__title">Most-Worn Labels &amp; Makers</h2>
            <p className="chart-card__lede">
              Extracted from neck labels and verified Gmail order confirmations.
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {byDesigner.map(([designer, count]) => (
              <div
                key={designer}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  borderRadius: 12,
                  background: 'var(--surface-subtle)',
                  fontSize: 14,
                }}
              >
                <span style={{ fontWeight: 500 }}>{designer}</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5, color: 'var(--ink-2)' }}>
                  {count} {count === 1 ? 'piece' : 'pieces'}
                </span>
              </div>
            ))}
          </div>
        </article>

        {/* Chart 4: Patterns & Phase 2 Combinations Roadmap */}
        <article className="chart-card">
          <div>
            <h2 className="chart-card__title">Pattern Mix &amp; Next Phase</h2>
            <p className="chart-card__lede">
              Solids anchor versatile combinations while stripes, Donegal knits, and textures add depth.
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {byPattern.map(([pat, count]) => (
              <span key={pat} className="email-card__pill" style={{ fontSize: 13, padding: '5px 12px' }}>
                <strong>{pat}</strong> · {count}
              </span>
            ))}
          </div>

          <div
            style={{
              marginTop: 'auto',
              padding: 16,
              borderRadius: 16,
              background: 'var(--accent-soft)',
              border: '1px solid rgba(26, 115, 232, 0.2)',
              display: 'flex',
              gap: 12,
              alignItems: 'flex-start',
            }}
          >
            <Layers size={18} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
            <div style={{ fontSize: 13.5, lineHeight: 1.45 }}>
              <strong>Ready for Phase 2 — Outfit Combinations:</strong> Every white-background flat-lay and color/pattern/season tag stored here is structured to stack Tops + Layers + Bottoms + Shoes on a clean outfit canvas once your 100+ items are loaded.
            </div>
          </div>
        </article>
      </div>
    </section>
  );
};
