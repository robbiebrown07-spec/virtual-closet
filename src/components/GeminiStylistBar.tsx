import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Briefcase,
  Check,
  Loader2,
  Pin,
  Plus,
  Search,
  Sparkles,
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
import { GarmentFlatLaySvg } from './GarmentFlatLaySvg';

interface GeminiStylistBarProps {
  owner: OwnerId;
  activeTab: PrimaryView;
  items: ClosetItem[];
  palette: OwnerColorPalette;
  activeSlots: Record<string, string | null>;
  savedOutfits: SavedOutfit[];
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
  trips,
  searchQuery = '',
  onChangeSearchQuery,
  externalInputRef,
  openSignal = 0,
  queuedPrompt = null,
  onWearOutfitSlots,
  onSaveOutfitPackage,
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
  const [includePreselected, setIncludePreselected] = useState(true);
  const [customAnchorIds, setCustomAnchorIds] = useState<string[] | null>(null);
  const [pinPickerOpen, setPinPickerOpen] = useState(false);
  const [pinSearch, setPinSearch] = useState('');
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

  // Reset owner-specific response & custom pins cleanly when switching Robbie <-> Briar
  const prevOwnerRef = useRef<OwnerId>(owner);
  useEffect(() => {
    if (prevOwnerRef.current !== owner) {
      prevOwnerRef.current = owner;
      setCustomAnchorIds(null);
      setResponse(null);
      setPinPickerOpen(false);
    }
  }, [owner]);

  // Respond to external open triggers (CornerDock Sparkles button or Cmd/Ctrl+K)
  const lastSignalRef = useRef<number>(openSignal);
  useEffect(() => {
    if (openSignal !== lastSignalRef.current) {
      lastSignalRef.current = openSignal;
      setExpanded(true);
      setTimeout(() => activeInputRef.current?.focus(), 20);
    }
  }, [openSignal, activeInputRef]);

  const wornItemIds = useMemo(() => {
    const out: string[] = [];
    for (const k of ORDERED_SLOTS) {
      const id = activeSlots[k];
      if (id && byId.has(id)) out.push(id);
    }
    return out;
  }, [activeSlots, byId]);

  const activeTrip = trips[0] ?? null;
  const suitcaseItemIds = useMemo(() => {
    if (!activeTrip) return [];
    return activeTrip.itemIds.filter((id) => byId.has(id));
  }, [activeTrip, byId]);

  // Effective anchor IDs: either custom-curated pins or automatic live worn items
  const anchorIds = useMemo(() => {
    const raw = customAnchorIds !== null ? customAnchorIds : wornItemIds;
    return raw.filter((id) => byId.has(id));
  }, [customAnchorIds, wornItemIds, byId]);

  const anchorItems = useMemo(
    () => anchorIds.map((id) => byId.get(id)!).filter(Boolean),
    [anchorIds, byId],
  );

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

  const tabPrompts = useMemo(() => {
    if (activeTab === 'trips') {
      return [
        `Pack ${activeTrip?.outfitsNeeded ?? 4} versatile outfits for a mild weekend reusing 2 pairs of pants`,
        'Build 3 warm-weather dinner and daytime outfits without black',
        'Which wrinkle-friendly shirts and layers travel best together?',
      ];
    }
    if (activeTab === 'colors') {
      return [
        'Give me 3 smart-casual outfits using only my Best Colors',
        'Which sweaters and jackets in my flattering greens or blues layer well?',
        'Build a date-night outfit in warm earth and navy tones without stark white',
      ];
    }
    if (activeTab === 'tryon') {
      return anchorItems.length > 0
        ? [
            'Build 2 complete layered outfits keeping my pre-selected items',
            'Dress up my selected items for dinner with matching leather accessories',
            'Start fresh: give me 2 smart-casual looks with an open jacket over a shirt',
          ]
        : [
            'Build 2 layered outfits with an open jacket over an oxford shirt',
            'Give me a sharp formal suit look and a relaxed weekend look',
            'What summer outfits pair shorts with sunglasses and a casual watch?',
          ];
    }
    return [
      'Give me 3 smart-casual outfits in my Best Colors without wearing black',
      'Which of my sweaters layer best over a blue button-down shirt?',
      anchorItems.length > 0
        ? `Package 2 complete outfits around my ${anchorItems[0].name}`
        : 'Show me breathable warm-weather shirts and package 2 dinner outfits',
    ];
  }, [activeTab, activeTrip, anchorItems]);

  const runSearch = async (promptText?: string, overridePreselected?: boolean) => {
    const finalQuery = (promptText ?? query).trim();
    if (!finalQuery) {
      setExpanded((v) => !v);
      activeInputRef.current?.focus();
      return;
    }
    if (promptText !== undefined) {
      updateQuery(promptText);
    }
    const usePre = overridePreselected ?? includePreselected;
    if (overridePreselected !== undefined) setIncludePreselected(overridePreselected);

    setExpanded(true);
    setBusy(true);
    try {
      const res = await queryGeminiStylist({
        query: finalQuery,
        owner,
        activeTab,
        includePreselected: usePre,
        anchorIds: usePre ? anchorIds : [],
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

  const togglePinItem = (item: ClosetItem) => {
    const sl = classifyTryOnSlot(item);
    setIncludePreselected(true);
    setCustomAnchorIds((prev) => {
      const base = prev !== null ? [...prev] : [...wornItemIds];
      if (base.includes(item.id)) {
        return base.filter((id) => id !== item.id);
      }
      // Replace any existing pinned item occupying the exact same slot so an outfit stays coherent
      const filtered = sl
        ? base.filter((id) => {
            const existing = byId.get(id);
            return existing ? classifyTryOnSlot(existing) !== sl : false;
          })
        : base;
      return [...filtered, item.id];
    });
  };

  const pinCandidates = useMemo(() => {
    const q = pinSearch.trim().toLowerCase();
    return activeItems
      .filter((it) => {
        if (!classifyTryOnSlot(it)) return false;
        if (!q) return true;
        return `${it.name} ${it.subcategory} ${it.color} ${it.designer}`.toLowerCase().includes(q);
      })
      .slice(0, 18);
  }, [activeItems, pinSearch]);

  const isOutfitSaved = (pkg: StylistOutfitPackage) =>
    savedOutfits.some(
      (so) =>
        so.name === pkg.title ||
        ORDERED_SLOTS.every((k) => (so.slots?.[k] ?? null) === (pkg.slots[k] ?? null)),
    );

  const matchedItems = useMemo(() => {
    if (!response) return [];
    return response.matchedItemIds
      .map((id) => byId.get(id))
      .filter((x): x is ClosetItem => Boolean(x));
  }, [response, byId]);

  const handleInputChange = (val: string) => {
    updateQuery(val);
  };

  const handleClear = () => {
    updateQuery('');
    setResponse(null);
    activeInputRef.current?.focus();
  };

  return (
    <section
      aria-label="Unified search and Gemini wardrobe stylist"
      style={{ marginBottom: 12, minWidth: 0 }}
    >
      {/* Unified Instant Search + Gemini Stylist Bar across EVERY Tab */}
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
          borderRadius: expanded ? '20px 20px 0 0' : 999,
          background: 'var(--surface)',
          border: '1px solid var(--line-strong)',
          boxShadow: 'var(--shadow-1)',
          minWidth: 0,
        }}
      >
        {expanded || response ? (
          <Sparkles size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
        ) : (
          <Search size={15} style={{ color: 'var(--ink-muted)', flexShrink: 0 }} />
        )}

        <input
          id="gemini-global-input"
          ref={activeInputRef}
          type="text"
          value={query}
          onChange={(e) => handleInputChange(e.target.value)}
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

        {/* Compact Pre-Selected Anchor Pill */}
        {anchorItems.length > 0 && (
          <button
            type="button"
            className={`cat-pill ${includePreselected ? 'is-active' : ''}`}
            style={{
              padding: '4px 9px',
              fontSize: 11.5,
              flexShrink: 0,
              display: 'inline-flex',
              gap: 4,
            }}
            onClick={() => {
              if (!expanded) {
                setExpanded(true);
              } else {
                setIncludePreselected((v) => !v);
              }
            }}
            title={
              includePreselected
                ? `Using ${anchorItems.length} selected items — tap to configure`
                : 'Ignoring selected items — tap to include'
            }
          >
            <Pin size={11} />
            <span>{includePreselected ? anchorItems.length : 'Off'}</span>
          </button>
        )}

        <button
          type="submit"
          className="btn btn--primary btn--sm"
          disabled={busy}
          style={{ flexShrink: 0, padding: '5px 11px' }}
          title="Ask Gemini to answer style questions or package outfits"
        >
          {busy ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />}
          <span>{busy ? 'Styling…' : 'Ask'}</span>
        </button>

        {expanded && (
          <button
            type="button"
            className="btn btn--sm"
            style={{ padding: '5px 7px', flexShrink: 0 }}
            onClick={() => {
              setExpanded(false);
              setPinPickerOpen(false);
            }}
            title="Collapse Gemini panel"
            aria-label="Collapse Gemini panel"
          >
            <X size={14} />
          </button>
        )}
      </form>

      {/* Expandable Workspace Panel (Stays in context on whichever tab you are viewing!) */}
      {expanded && (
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
          {/* Pre-Selected Items Controls ("including pre-selected items or not") */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              padding: '10px 12px',
              borderRadius: 14,
              background: 'var(--bg-band)',
              border: '1px solid var(--line)',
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
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: 'var(--ink-2)',
                    marginRight: 2,
                  }}
                >
                  Outfit Packaging Mode:
                </span>
                <button
                  type="button"
                  className={`cat-pill ${includePreselected ? 'is-active' : ''}`}
                  style={{ padding: '4px 10px', fontSize: 12 }}
                  onClick={() => setIncludePreselected(true)}
                >
                  Include Pre-Selected ({anchorItems.length})
                </button>
                <button
                  type="button"
                  className={`cat-pill ${!includePreselected ? 'is-active' : ''}`}
                  style={{ padding: '4px 10px', fontSize: 12 }}
                  onClick={() => setIncludePreselected(false)}
                >
                  Start Fresh (Any Items)
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn--sm"
                  style={{ padding: '4px 10px', fontSize: 12 }}
                  onClick={() => {
                    setIncludePreselected(true);
                    setPinPickerOpen((v) => !v);
                  }}
                >
                  <Plus size={12} />
                  <span>{pinPickerOpen ? 'Done Pinning' : 'Pin Specific Items'}</span>
                </button>
                {customAnchorIds !== null && wornItemIds.length > 0 && (
                  <button
                    type="button"
                    className="btn btn--sm"
                    style={{ padding: '4px 10px', fontSize: 12 }}
                    onClick={() => {
                      setCustomAnchorIds(null);
                      setIncludePreselected(true);
                    }}
                  >
                    Use Worn ({wornItemIds.length})
                  </button>
                )}
                {activeTab === 'trips' && suitcaseItemIds.length > 0 && (
                  <button
                    type="button"
                    className="btn btn--sm"
                    style={{ padding: '4px 10px', fontSize: 12 }}
                    onClick={() => {
                      setCustomAnchorIds(suitcaseItemIds.slice(0, 4));
                      setIncludePreselected(true);
                    }}
                  >
                    Use Suitcase Items
                  </button>
                )}
              </div>
            </div>

            {includePreselected && anchorItems.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  overflowX: 'auto',
                  paddingBottom: 2,
                }}
              >
                {anchorItems.map((it) => (
                  <span
                    key={it.id}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '3px 9px 3px 5px',
                      borderRadius: 999,
                      background: 'var(--surface)',
                      border: '1px solid var(--line-strong)',
                      fontSize: 12,
                      fontWeight: 500,
                      flexShrink: 0,
                    }}
                  >
                    {it.flatLayUrl ? (
                      <img
                        src={it.flatLayUrl}
                        alt=""
                        style={{
                          width: 20,
                          height: 20,
                          objectFit: 'contain',
                          borderRadius: 999,
                          background: '#fff',
                        }}
                      />
                    ) : (
                      <span
                        style={{
                          width: 12,
                          height: 12,
                          borderRadius: 999,
                          background: it.colorHex,
                        }}
                      />
                    )}
                    <span>{it.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setCustomAnchorIds(anchorIds.filter((x) => x !== it.id))
                      }
                      aria-label={`Remove ${it.name} from pre-selected items`}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        padding: 0,
                        cursor: 'pointer',
                        color: 'var(--ink-muted)',
                        display: 'inline-flex',
                      }}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {pinPickerOpen && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  paddingTop: 8,
                  borderTop: '1px solid var(--line)',
                }}
              >
                <input
                  type="search"
                  value={pinSearch}
                  onChange={(e) => setPinSearch(e.target.value)}
                  placeholder="Search any shirt, sweater, jacket, pants, shoes, or accessory to lock into outfits..."
                  style={{
                    width: '100%',
                    height: 34,
                    padding: '0 12px',
                    borderRadius: 999,
                    border: '1px solid var(--line-strong)',
                    background: 'var(--surface)',
                    fontSize: 12.5,
                    color: 'var(--ink)',
                  }}
                />
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(128px, 1fr))',
                    gap: 6,
                    maxHeight: 190,
                    overflowY: 'auto',
                  }}
                >
                  {pinCandidates.map((it) => {
                    const pinned = anchorIds.includes(it.id);
                    return (
                      <button
                        key={it.id}
                        type="button"
                        onClick={() => togglePinItem(it)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '6px 8px',
                          borderRadius: 10,
                          border: pinned ? '2px solid var(--accent)' : '1px solid var(--line)',
                          background: pinned ? 'var(--accent-soft)' : 'var(--surface)',
                          textAlign: 'left',
                          cursor: 'pointer',
                          minWidth: 0,
                        }}
                      >
                        <div
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: 6,
                            background: '#fff',
                            padding: 2,
                            flexShrink: 0,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {it.flatLayUrl ? (
                            <img
                              src={it.flatLayUrl}
                              alt=""
                              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                            />
                          ) : (
                            <GarmentFlatLaySvg
  category={it.category}
  subcategory={it.subcategory}
  colorHex={it.colorHex}
  pattern={it.pattern}
/>
                          )}
                        </div>
                        <span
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
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Context-Aware Example Prompts when idle or switching questions */}
          {!response && !busy && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {tabPrompts.map((p) => (
                <button
                  key={p}
                  type="button"
                  className="cat-pill"
                  style={{ fontSize: 12, padding: '6px 11px', textAlign: 'left' }}
                  onClick={() => {
                    const autoScratch = p.toLowerCase().startsWith('start fresh');
                    void runSearch(p, autoScratch ? false : undefined);
                  }}
                >
                  <Sparkles size={12} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                  <span>{p}</span>
                </button>
              ))}
            </div>
          )}

          {/* Grounded Gemini Answer + Packaged Outfits + Matching Closet Items */}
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
                    {response.mode === 'gemini' ? 'Gemini Wardrobe Stylist' : 'Wardrobe Stylist'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setResponse(null)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      fontSize: 12,
                      color: 'var(--ink-2)',
                      cursor: 'pointer',
                    }}
                  >
                    Clear results
                  </button>
                </div>
                <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.48, color: 'var(--ink)' }}>
                  {response.answer}
                </p>
              </div>

              {/* Packaged Complete Outfits */}
              {response.outfits.length > 0 && (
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
                    Packaged Outfits ({response.outfits.length})
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(275px, 1fr))',
                      gap: 10,
                    }}
                  >
                    {response.outfits.map((pkg) => {
                      const pieces = ORDERED_SLOTS.map((k) =>
                        pkg.slots[k] ? { slot: k, item: byId.get(pkg.slots[k]!) } : null,
                      ).filter((x): x is { slot: TryOnSlotKey; item: ClosetItem } =>
                        Boolean(x?.item),
                      );
                      const saved = isOutfitSaved(pkg);
                      const inSuitcase = Boolean(suitcaseAddedIds[pkg.id]);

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

                          {/* Visual Flat-Lay Strip */}
                          <div
                            style={{
                              display: 'flex',
                              gap: 6,
                              overflowX: 'auto',
                              paddingBottom: 2,
                            }}
                          >
                            {pieces.map(({ item: p }) => {
                              const isAnchored = pkg.anchorIds.includes(p.id);
                              return (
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
                                    border: isAnchored
                                      ? '1.5px solid var(--accent)'
                                      : '1px solid var(--line)',
                                    background: '#ffffff',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    gap: 3,
                                    position: 'relative',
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
                                  {isAnchored && (
                                    <span
                                      style={{
                                        position: 'absolute',
                                        top: 2,
                                        right: 2,
                                        fontSize: 10,
                                        fontWeight: 700,
                                        padding: '0 4px',
                                        borderRadius: 999,
                                        background: 'var(--accent)',
                                        color: '#fff',
                                      }}
                                    >
                                      Pin
                                    </span>
                                  )}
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
                              );
                            })}
                          </div>

                          {/* One-Tap Actions across EVERY Tab */}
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
                              <span>{saved ? 'Saved' : 'Save Outfit'}</span>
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
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Matching Individual Closet Items */}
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
                      const pinned = anchorIds.includes(it.id);
                      return (
                        <div
                          key={it.id}
                          style={{
                            width: 132,
                            flexShrink: 0,
                            padding: 8,
                            borderRadius: 14,
                            background: 'var(--bg-band)',
                            border: '1px solid var(--line)',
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
                          <div style={{ display: 'flex', gap: 4 }}>
                            <button
                              type="button"
                              className="btn btn--sm"
                              style={{ flex: 1, padding: '3px 6px', fontSize: 11.5 }}
                              onClick={() => onTryOnSingleItem(it)}
                            >
                              Wear
                            </button>
                            <button
                              type="button"
                              className={`btn btn--sm ${pinned ? 'btn--tonal' : ''}`}
                              style={{ padding: '3px 7px', fontSize: 11.5 }}
                              onClick={() => togglePinItem(it)}
                              title="Pin this item to package outfits around it"
                            >
                              <Pin size={11} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Follow-Up Chips */}
              {response.followUpSuggestions.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {response.followUpSuggestions.map((sug) => (
                    <button
                      key={sug}
                      type="button"
                      className="cat-pill"
                      style={{ fontSize: 12, padding: '5px 10px' }}
                      onClick={() => {
                        const autoScratch = sug.toLowerCase().includes('without pre-selected') || sug.toLowerCase().startsWith('start fresh');
                        void runSearch(sug, autoScratch ? false : undefined);
                      }}
                    >
                      <Sparkles size={11} style={{ color: 'var(--accent)' }} />
                      <span>{sug}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
