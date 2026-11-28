import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Briefcase,
  Check,
  Loader2,
  Search,
  Sparkles,
  ThumbsDown,
  X,
} from 'lucide-react';
import type { ClosetItem, OwnerId, PrimaryView } from '../types';
import { classifyTryOnSlot, type OwnerColorPalette, type TryOnSlotKey } from '../lib/best-colors';
import { queryGeminiStylist } from '../lib/api';
import type {
  StylistOutfitPackage,
  StylistSearchResponse,
  StylistTripContext,
} from '../lib/nl-stylist';
import type { OutfitOccasion, PackingTrip, SavedOutfit } from '../lib/persistence';
import { computeOutfitSignature } from '../lib/unified-filters';
import { GarmentFlatLaySvg } from './GarmentFlatLaySvg';

interface GeminiStylistBarProps {
  owner: OwnerId;
  activeTab: PrimaryView;
  items: ClosetItem[];
  palette: OwnerColorPalette;
  activeSlots: Record<string, string | null>;
  savedOutfits: SavedOutfit[];
  rejectedSignatures: string[];
  trips: PackingTrip[];
  searchQuery?: string;
  onChangeSearchQuery?: (q: string) => void;
  externalInputRef?: React.RefObject<HTMLInputElement | null>;
  openSignal?: number;
  queuedPrompt?: { id: number; text: string } | null;
  onWearOutfitSlots: (slots: Record<string, string | null>) => void;
  onSaveOutfitPackage: (
    name: string,
    occasion: OutfitOccasion,
    slots: Record<string, string | null>,
  ) => void;
  onRejectOutfitSignature: (signature: string) => void;
  onAddOutfitToSuitcase: (title: string, itemIds: string[]) => void;
  onTryOnSingleItem: (item: ClosetItem) => void;
  onOpenItem: (item: ClosetItem) => void;
}

const ORDERED_SLOTS: TryOnSlotKey[] = [
  'top',
  'outer',
  'bottom',
  'shoes',
  'belt',
  'watch',
  'eyewear',
  'neckwear',
  'hat',
];

export const GeminiStylistBar: React.FC<GeminiStylistBarProps> = ({
  owner,
  activeTab,
  items,
  palette,
  activeSlots,
  savedOutfits,
  rejectedSignatures,
  trips,
  searchQuery = '',
  onChangeSearchQuery,
  externalInputRef,
  openSignal = 0,
  queuedPrompt = null,
  onWearOutfitSlots,
  onSaveOutfitPackage,
  onRejectOutfitSignature,
  onAddOutfitToSuitcase,
  onTryOnSingleItem,
  onOpenItem,
}) => {
  const [internalQuery, setInternalQuery] = useState('');
  const query = onChangeSearchQuery ? searchQuery : internalQuery;
  const updateQuery = (val: string) => {
    if (onChangeSearchQuery) onChangeSearchQuery(val);
    else setInternalQuery(val);
  };

  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [response, setResponse] = useState<StylistSearchResponse | null>(null);
  const [suitcaseAddedIds, setSuitcaseAddedIds] = useState<Record<string, boolean>>({});

  const localInputRef = useRef<HTMLInputElement | null>(null);
  const activeInputRef = externalInputRef ?? localInputRef;

  const activeItems = useMemo(() => items.filter((i) => !i.archived), [items]);
  const byId = useMemo(() => {
    const m = new Map<string, ClosetItem>();
    for (const it of activeItems) m.set(it.id, it);
    return m;
  }, [activeItems]);

  const rejectedSet = useMemo(() => new Set(rejectedSignatures), [rejectedSignatures]);

  const prevOwnerRef = useRef<OwnerId>(owner);
  useEffect(() => {
    if (prevOwnerRef.current !== owner) {
      prevOwnerRef.current = owner;
      setResponse(null);
      setExpanded(false);
    }
  }, [owner]);

  const lastSignalRef = useRef<number>(openSignal);
  useEffect(() => {
    if (openSignal !== lastSignalRef.current) {
      lastSignalRef.current = openSignal;
      setTimeout(() => activeInputRef.current?.focus(), 20);
    }
  }, [openSignal, activeInputRef]);

  // Single unified selection state: whatever clothes are selected on the avatar!
  const wornItemIds = useMemo(() => {
    const out: string[] = [];
    for (const k of ORDERED_SLOTS) {
      const id = activeSlots[k];
      if (id && byId.has(id)) out.push(id);
    }
    return out;
  }, [activeSlots, byId]);

  const activeTrip = trips[0] ?? null;

  const tripContext = useMemo<StylistTripContext | undefined>(() => {
    if (!activeTrip) return undefined;
    let forecastSummary: string | undefined;
    if (activeTrip.forecast && activeTrip.forecast.length > 0) {
      const unit = owner === 'briar' ? 'C' : 'F';
      const avgHighC =
        activeTrip.forecast.reduce((acc, d) => acc + d.highC, 0) / activeTrip.forecast.length;
      const avgLowC =
        activeTrip.forecast.reduce((acc, d) => acc + d.lowC, 0) / activeTrip.forecast.length;
      const fmt = (c: number) =>
        owner === 'briar' ? `${Math.round(c)}°C` : `${Math.round((c * 9) / 5 + 32)}°${unit}`;
      forecastSummary = `Avg ${fmt(avgHighC)} / ${fmt(avgLowC)} (${activeTrip.forecast[0].label})`;
    }
    return {
      name: activeTrip.name,
      location: activeTrip.location,
      outfitsNeeded: activeTrip.outfitsNeeded ?? 4,
      forecastSummary,
    };
  }, [activeTrip, owner]);

  const runSearch = async (promptText?: string) => {
    const finalQuery = (promptText ?? query).trim();
    if (!finalQuery) {
      activeInputRef.current?.focus();
      return;
    }
    if (promptText !== undefined) {
      updateQuery(promptText);
    }

    setExpanded(true);
    setBusy(true);
    try {
      const res = await queryGeminiStylist({
        query: finalQuery,
        owner,
        activeTab,
        includePreselected: wornItemIds.length > 0,
        anchorIds: wornItemIds,
        items: activeItems,
        palette,
        tripContext,
      });
      setResponse(res);
    } finally {
      setBusy(false);
    }
  };

  const lastQueuedIdRef = useRef<number>(0);
  useEffect(() => {
    if (queuedPrompt && queuedPrompt.id !== lastQueuedIdRef.current) {
      lastQueuedIdRef.current = queuedPrompt.id;
      void runSearch(queuedPrompt.text);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queuedPrompt]);

  const isOutfitSaved = (pkg: StylistOutfitPackage) =>
    savedOutfits.some(
      (so) =>
        so.name === pkg.title ||
        ORDERED_SLOTS.every((k) => (so.slots?.[k] ?? null) === (pkg.slots[k] ?? null)),
    );

  const visibleOutfits = useMemo(() => {
    if (!response) return [];
    return response.outfits.filter((pkg) => !rejectedSet.has(computeOutfitSignature(pkg.slots)));
  }, [response, rejectedSet]);

  const matchedItems = useMemo(() => {
    if (!response) return [];
    return response.matchedItemIds
      .map((id) => byId.get(id))
      .filter((x): x is ClosetItem => Boolean(x));
  }, [response, byId]);

  const handleClear = () => {
    updateQuery('');
    setResponse(null);
    setExpanded(false);
    activeInputRef.current?.focus();
  };

  const showPanel = expanded && (busy || Boolean(response));

  return (
    <section
      aria-label="Unified search and Gemini wardrobe stylist"
      style={{ marginBottom: 12, minWidth: 0 }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runSearch();
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '5px 6px 5px 13px',
          borderRadius: showPanel ? '20px 20px 0 0' : 999,
          background: 'var(--surface)',
          border: '1px solid var(--line-strong)',
          boxShadow: 'var(--shadow-1)',
          minWidth: 0,
        }}
      >
        {showPanel ? (
          <Sparkles size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
        ) : (
          <Search size={15} style={{ color: 'var(--ink-muted)', flexShrink: 0 }} />
        )}

        <input
          id="gemini-global-input"
          ref={activeInputRef}
          type="text"
          value={query}
          onChange={(e) => updateQuery(e.target.value)}
          placeholder={`Search ${owner === 'briar' ? "Briar's" : 'your'} closet or ask Gemini…`}
          aria-label="Search wardrobe or ask Gemini"
          style={{
            flex: 1,
            minWidth: 0,
            border: 'none',
            outline: 'none',
            background: 'transparent',
            fontSize: 13.5,
            color: 'var(--ink)',
            padding: '5px 2px',
          }}
        />

        {query && (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear search"
            style={{
              border: 'none',
              background: 'transparent',
              color: 'var(--ink-muted)',
              padding: 4,
              cursor: 'pointer',
              display: 'inline-flex',
              flexShrink: 0,
            }}
          >
            <X size={14} />
          </button>
        )}

        <button
          type="submit"
          className="btn btn--primary btn--sm"
          disabled={busy}
          style={{ flexShrink: 0, padding: '5px 11px' }}
          title="Ask Gemini"
        >
          {busy ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />}
          <span>{busy ? 'Styling…' : 'Ask'}</span>
        </button>

        {showPanel && (
          <button
            type="button"
            className="btn btn--sm"
            style={{ padding: '5px 7px', flexShrink: 0 }}
            onClick={() => setExpanded(false)}
            title="Close results"
            aria-label="Close results"
          >
            <X size={14} />
          </button>
        )}
      </form>

      {showPanel && (
        <div
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--line-strong)',
            borderTop: 'none',
            borderRadius: '0 0 22px 22px',
            padding: '14px 16px 16px',
            boxShadow: 'var(--shadow-2)',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
            minWidth: 0,
          }}
        >
          {busy && !response && (
            <div style={{ fontSize: 13, color: 'var(--ink-2)', padding: '6px 2px' }}>
              Finding matching pieces and outfit options…
            </div>
          )}

          {response && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 14,
                  background: 'var(--accent-soft)',
                  border: '1px solid var(--line)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      color: 'var(--accent)',
                    }}
                  >
                    {response.mode === 'gemini' ? 'Gemini Stylist' : 'Wardrobe Stylist'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setResponse(null);
                      setExpanded(false);
                    }}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      fontSize: 12,
                      color: 'var(--ink-2)',
                      cursor: 'pointer',
                    }}
                  >
                    Clear
                  </button>
                </div>
                <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.48, color: 'var(--ink)' }}>
                  {response.answer}
                </p>
              </div>

              {/* Packaged Complete Outfits (with Save & Downvote!) */}
              {visibleOutfits.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      color: 'var(--ink-2)',
                    }}
                  >
                    Suggested Outfits ({visibleOutfits.length})
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))',
                      gap: 10,
                    }}
                  >
                    {visibleOutfits.map((pkg) => {
                      const pieces = ORDERED_SLOTS.map((k) =>
                        pkg.slots[k] ? { slot: k, item: byId.get(pkg.slots[k]!) } : null,
                      ).filter((x): x is { slot: TryOnSlotKey; item: ClosetItem } =>
                        Boolean(x?.item),
                      );
                      const saved = isOutfitSaved(pkg);
                      const inSuitcase = Boolean(suitcaseAddedIds[pkg.id]);
                      const sig = computeOutfitSignature(pkg.slots);

                      return (
                        <div
                          key={pkg.id}
                          style={{
                            padding: 12,
                            borderRadius: 16,
                            background: 'var(--bg-band)',
                            border: '1px solid var(--line-strong)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 10,
                            minWidth: 0,
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                flexWrap: 'wrap',
                                marginBottom: 4,
                              }}
                            >
                              <span
                                style={{
                                  fontSize: 12,
                                  fontWeight: 600,
                                  padding: '2px 8px',
                                  borderRadius: 999,
                                  background: 'var(--surface)',
                                  border: '1px solid var(--line)',
                                  color: 'var(--ink-2)',
                                }}
                              >
                                {pkg.weather} · {pkg.formality} · {pkg.occasion}
                              </span>
                            </div>
                            <div
                              style={{
                                fontSize: 14,
                                fontWeight: 600,
                                color: 'var(--ink)',
                                lineHeight: 1.3,
                              }}
                            >
                              {pkg.title}
                            </div>
                            <div
                              style={{
                                fontSize: 12,
                                color: 'var(--ink-2)',
                                marginTop: 2,
                                lineHeight: 1.4,
                              }}
                            >
                              {pkg.rationale}
                            </div>
                          </div>

                          <div
                            style={{
                              display: 'flex',
                              gap: 6,
                              overflowX: 'auto',
                              paddingBottom: 2,
                            }}
                          >
                            {pieces.map(({ item: p }) => (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => onOpenItem(p)}
                                title={`${p.name} (${p.color})`}
                                style={{
                                  width: 62,
                                  flexShrink: 0,
                                  padding: 4,
                                  borderRadius: 10,
                                  border: '1px solid var(--line)',
                                  background: '#ffffff',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: 'center',
                                  gap: 3,
                                }}
                              >
                                <div
                                  style={{
                                    width: 48,
                                    height: 48,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                >
                                  {p.flatLayUrl ? (
                                    <img
                                      src={p.flatLayUrl}
                                      alt={p.name}
                                      style={{
                                        width: '100%',
                                        height: '100%',
                                        objectFit: 'contain',
                                      }}
                                    />
                                  ) : (
                                    <GarmentFlatLaySvg
                                      category={p.category}
                                      subcategory={p.subcategory}
                                      colorHex={p.colorHex}
                                      pattern={p.pattern}
                                    />
                                  )}
                                </div>
                                <span
                                  style={{
                                    fontSize: 11,
                                    color: '#3c4043',
                                    maxWidth: '100%',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {p.subcategory || p.category}
                                </span>
                              </button>
                            ))}
                          </div>

                          <div
                            style={{
                              display: 'flex',
                              flexWrap: 'wrap',
                              gap: 6,
                              marginTop: 'auto',
                              paddingTop: 2,
                            }}
                          >
                            <button
                              type="button"
                              className="btn btn--primary btn--sm"
                              onClick={() => onWearOutfitSlots(pkg.slots)}
                            >
                              Try On
                            </button>
                            <button
                              type="button"
                              className={`btn btn--sm ${saved ? 'btn--tonal' : ''}`}
                              onClick={() => {
                                if (!saved) {
                                  onSaveOutfitPackage(pkg.title, pkg.occasion, pkg.slots);
                                }
                              }}
                            >
                              {saved ? <Check size={12} /> : <Bookmark size={12} />}
                              <span>{saved ? 'Saved' : 'Save'}</span>
                            </button>
                            <button
                              type="button"
                              className={`btn btn--sm ${inSuitcase ? 'btn--tonal' : ''}`}
                              onClick={() => {
                                onAddOutfitToSuitcase(
                                  pkg.title,
                                  pieces.map((x) => x.item.id),
                                );
                                setSuitcaseAddedIds((prev) => ({ ...prev, [pkg.id]: true }));
                              }}
                            >
                              {inSuitcase ? <Check size={12} /> : <Briefcase size={12} />}
                              <span>{inSuitcase ? 'In Suitcase' : '+ Suitcase'}</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn--sm"
                              onClick={() => onRejectOutfitSignature(sig)}
                              title="Downvote — won't suggest this outfit again"
                              aria-label="Downvote outfit"
                            >
                              <ThumbsDown size={12} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Matching Individual Closet Items — Single Simple Action (No Pin vs Wear split!) */}
              {matchedItems.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      color: 'var(--ink-2)',
                    }}
                  >
                    Matching Closet Pieces ({matchedItems.length})
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      gap: 8,
                      overflowX: 'auto',
                      paddingBottom: 4,
                    }}
                  >
                    {matchedItems.slice(0, 14).map((it) => {
                      const sl = classifyTryOnSlot(it);
                      const isSelected = Boolean(sl && activeSlots[sl] === it.id);
                      return (
                        <div
                          key={it.id}
                          style={{
                            width: 132,
                            flexShrink: 0,
                            padding: 8,
                            borderRadius: 14,
                            background: isSelected ? 'var(--accent-soft)' : 'var(--bg-band)',
                            border: isSelected
                              ? '1.5px solid var(--accent)'
                              : '1px solid var(--line)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 5,
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => onOpenItem(it)}
                            style={{
                              width: '100%',
                              aspectRatio: '1 / 1',
                              borderRadius: 10,
                              background: '#fff',
                              border: '1px solid rgba(0,0,0,0.06)',
                              padding: 6,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            {it.flatLayUrl ? (
                              <img
                                src={it.flatLayUrl}
                                alt={it.name}
                                style={{
                                  width: '100%',
                                  height: '100%',
                                  objectFit: 'contain',
                                }}
                              />
                            ) : (
                              <GarmentFlatLaySvg
                                category={it.category}
                                subcategory={it.subcategory}
                                colorHex={it.colorHex}
                                pattern={it.pattern}
                              />
                            )}
                          </button>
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
                            className={`btn btn--sm ${isSelected ? 'btn--primary' : ''}`}
                            style={{ width: '100%', justifyContent: 'center', padding: '4px 6px', fontSize: 11.5 }}
                            onClick={() => onTryOnSingleItem(it)}
                          >
                            {isSelected ? '✓ Selected' : 'Select'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
