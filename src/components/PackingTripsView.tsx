import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Check,
  Cloud,
  CloudRain,
  CloudSnow,
  CloudSun,
  Layers,
  MapPin,
  Maximize2,
  Minus,
  Plus,
  Search,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { ClosetItem, ClothingCategory, OwnerId } from '../types';
import type { PackingTrip, TripDailyForecast, TripPlannedOutfit } from '../lib/persistence';
import {
  inferItemMicroCategories,
  inferItemStyles,
  MICRO_CATEGORY_DEFINITIONS,
  MICRO_CATEGORY_GROUPS,
  STYLE_DEFINITIONS,
  STYLE_GROUPS,
} from '../lib/style-taxonomy';
import {
  convertTempForOwner,
  fetchOrEstimateTripWeather,
  formatShortForecastDay,
  ownerTempUnit,
} from '../lib/trip-weather';
import { DestinationAutocompleteInput } from './DestinationAutocompleteInput';
import type { LightboxImageTarget } from './ImageLightboxModal';

interface PackingTripsViewProps {
  owner: OwnerId;
  items: ClosetItem[];
  trips: PackingTrip[];
  onChangeTrips: (next: PackingTrip[]) => void;
  onOpenItem: (item: ClosetItem) => void;
  onZoomImage: (target: LightboxImageTarget) => void;
  onTryOnOutfit?: (itemIds: string[]) => void;
}

type SuitcaseTab = 'suitcase' | 'select' | 'outfits';

const CATEGORY_BUCKETS: Array<{ label: string; match: ClothingCategory[] }> = [
  { label: 'Tops', match: ['Tops'] },
  { label: 'Layers', match: ['Sweaters & Knits', 'Outerwear', 'Tailoring & Formal'] },
  { label: 'Bottoms', match: ['Bottoms'] },
  { label: 'Shoes', match: ['Shoes'] },
  { label: 'Accessories', match: ['Accessories'] },
];

const CLOSET_CATS: Array<'All' | ClothingCategory> = [
  'All',
  'Tops',
  'Sweaters & Knits',
  'Bottoms',
  'Outerwear',
  'Tailoring & Formal',
  'Shoes',
  'Accessories',
];

function renderWeatherIcon(cond: TripDailyForecast['condition']) {
  if (cond === 'rain') return <CloudRain size={16} style={{ color: '#2563eb' }} />;
  if (cond === 'snow') return <CloudSnow size={16} style={{ color: '#60a5fa' }} />;
  if (cond === 'cloudy') return <Cloud size={16} style={{ color: '#64748b' }} />;
  if (cond === 'partly-cloudy') return <CloudSun size={16} style={{ color: '#d97706' }} />;
  return <Sun size={16} style={{ color: '#eab308' }} />;
}

function defaultDates(): { start: string; end: string } {
  const s = new Date();
  s.setDate(s.getDate() + 2);
  const e = new Date(s.getTime());
  e.setDate(e.getDate() + 3);
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { start: fmt(s), end: fmt(e) };
}

function addDaysIso(iso: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return '';
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const PackingTripsView: React.FC<PackingTripsViewProps> = ({
  owner,
  items,
  trips,
  onChangeTrips,
  onOpenItem,
  onZoomImage,
  onTryOnOutfit,
}) => {
  const [activeTripId, setActiveTripId] = useState<string>(() => trips[0]?.id ?? '');
  const [suitcaseTab, setSuitcaseTab] = useState<SuitcaseTab>('suitcase');
  const [newTripOpen, setNewTripOpen] = useState<boolean>(false);
  const [newTripName, setNewTripName] = useState<string>('');
  const [newTripOutfits, setNewTripOutfits] = useState<number>(4);
  const [newTripLocation, setNewTripLocation] = useState<string>('');

  const [selectCat, setSelectCat] = useState<'All' | ClothingCategory>('All');
  const [selectQuery, setSelectQuery] = useState<string>('');
  const [selectStyleFilter, setSelectStyleFilter] = useState<string>('All');
  const [selectMicroFilter, setSelectMicroFilter] = useState<string>('All');

  const [pickingForOutfitIdx, setPickingForOutfitIdx] = useState<number | null>(null);
  const [outfitPickerSource, setOutfitPickerSource] = useState<'suitcase' | 'closet'>('suitcase');
  const [outfitPickerQuery, setOutfitPickerQuery] = useState<string>('');

  const [wxLoading, setWxLoading] = useState<boolean>(false);

  const activeItems = useMemo(() => items.filter((i) => !i.archived), [items]);
  const itemsById = useMemo(() => new Map(activeItems.map((i) => [i.id, i])), [activeItems]);

  const activeTrip = useMemo(
    () => trips.find((t) => t.id === activeTripId) ?? trips[0] ?? null,
    [trips, activeTripId],
  );

  const updateActiveTrip = (updater: (curr: PackingTrip) => PackingTrip) => {
    if (!activeTrip) return;
    onChangeTrips(trips.map((t) => (t.id === activeTrip.id ? updater(t) : t)));
  };

  const outfitsNeeded = Math.max(1, activeTrip?.outfitsNeeded ?? (activeTrip?.nights ?? 3) + 1);

  // Materialize N outfit slots matching outfitsNeeded while keeping any saved outfit items/labels
  const outfitSlots: TripPlannedOutfit[] = useMemo(() => {
    if (!activeTrip) return [];
    const existing = activeTrip.outfits ?? [];
    const out: TripPlannedOutfit[] = [];
    for (let i = 0; i < outfitsNeeded; i++) {
      const ex = existing[i];
      out.push(
        ex ?? {
          id: `slot-${i + 1}`,
          label: `Outfit ${i + 1}`,
          itemIds: [],
        },
      );
    }
    return out;
  }, [activeTrip, outfitsNeeded]);

  const filledOutfitsCount = useMemo(
    () => outfitSlots.filter((o) => o.itemIds.some((id) => itemsById.has(id))).length,
    [outfitSlots, itemsById],
  );

  const suitcaseItems = useMemo(
    () =>
      (activeTrip?.itemIds ?? [])
        .map((id) => itemsById.get(id))
        .filter((x): x is ClosetItem => Boolean(x)),
    [activeTrip, itemsById],
  );

  // Count how many outfits each suitcase item is used in (supporting seamless item reuse!)
  const itemOutfitUseCount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const o of outfitSlots) {
      for (const id of o.itemIds) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
    return counts;
  }, [outfitSlots]);

  // Simple, clean category counter of unique physical items in suitcase
  const categoryCounts = useMemo(() => {
    return CATEGORY_BUCKETS.map((b) => ({
      label: b.label,
      count: suitcaseItems.filter((it) => b.match.includes(it.category)).length,
    }));
  }, [suitcaseItems]);

  const packedSet = useMemo(() => new Set(activeTrip?.packedIds ?? []), [activeTrip]);
  const packedCount = useMemo(
    () => suitcaseItems.filter((i) => packedSet.has(i.id)).length,
    [suitcaseItems, packedSet],
  );

  const handleCreateTripSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTripName.trim();
    if (!trimmed) return;
    const defs = defaultDates();
    let forecast: TripDailyForecast[] | undefined;
    let forecastSource: 'live' | 'seasonal' | undefined;
    if (newTripLocation.trim()) {
      const res = await fetchOrEstimateTripWeather(newTripLocation.trim(), defs.start, defs.end);
      forecast = res.days;
      forecastSource = res.source;
    }
    const created: PackingTrip = {
      id: `trip-${Date.now()}`,
      name: trimmed,
      nights: Math.max(1, newTripOutfits - 1),
      outfitsNeeded: Math.max(1, newTripOutfits),
      location: newTripLocation.trim() || undefined,
      startDate: newTripLocation.trim() ? defs.start : undefined,
      endDate: newTripLocation.trim() ? defs.end : undefined,
      forecast,
      forecastSource,
      outfits: [],
      itemIds: [],
      packedIds: [],
      createdAt: new Date().toISOString(),
    };
    onChangeTrips([created, ...trips]);
    setActiveTripId(created.id);
    setNewTripName('');
    setNewTripLocation('');
    setNewTripOpen(false);
    setSuitcaseTab('select');
  };

  const handleAdjustOutfitsNeeded = (delta: number) => {
    const nextN = Math.max(1, Math.min(21, outfitsNeeded + delta));
    updateActiveTrip((curr) => ({ ...curr, outfitsNeeded: nextN }));
  };

  const toggleItemInSuitcase = (itemId: string) => {
    updateActiveTrip((curr) => {
      const exists = curr.itemIds.includes(itemId);
      const nextIds = exists
        ? curr.itemIds.filter((x) => x !== itemId)
        : [...curr.itemIds, itemId];
      const nextPacked = exists
        ? curr.packedIds.filter((x) => x !== itemId)
        : curr.packedIds;
      const nextOutfits = exists
        ? (curr.outfits ?? []).map((o) => ({
            ...o,
            itemIds: o.itemIds.filter((x) => x !== itemId),
          }))
        : curr.outfits;
      return {
        ...curr,
        itemIds: nextIds,
        packedIds: nextPacked,
        outfits: nextOutfits,
      };
    });
  };

  const togglePacked = (itemId: string) => {
    updateActiveTrip((curr) => {
      const isP = curr.packedIds.includes(itemId);
      return {
        ...curr,
        packedIds: isP ? curr.packedIds.filter((x) => x !== itemId) : [...curr.packedIds, itemId],
      };
    });
  };

  const toggleItemInOutfitSlot = (slotIdx: number, itemId: string) => {
    updateActiveTrip((curr) => {
      const nextSlots = outfitSlots.map((slot, idx) => {
        if (idx !== slotIdx) return slot;
        const has = slot.itemIds.includes(itemId);
        return {
          ...slot,
          itemIds: has ? slot.itemIds.filter((x) => x !== itemId) : [...slot.itemIds, itemId],
        };
      });
      // Automatically ensure any item assigned to an outfit is included once in the suitcase!
      const nextSuitcaseIds = curr.itemIds.includes(itemId)
        ? curr.itemIds
        : [...curr.itemIds, itemId];
      return {
        ...curr,
        itemIds: nextSuitcaseIds,
        outfits: nextSlots,
      };
    });
  };

  const handleRenameOutfitSlot = (slotIdx: number, nextLabel: string) => {
    updateActiveTrip((curr) => ({
      ...curr,
      outfits: outfitSlots.map((slot, idx) =>
        idx === slotIdx ? { ...slot, label: nextLabel } : slot,
      ),
    }));
  };

  const savedTripLocations = useMemo(
    () =>
      Array.from(
        new Set(trips.map((t) => (t.location ?? '').trim()).filter((v) => v.length > 0)),
      ),
    [trips],
  );

  const handleFetchForecast = async (
    overrideLocation?: string,
    overrideStart?: string,
    overrideEnd?: string,
  ) => {
    if (!activeTrip) return;
    const loc = (overrideLocation ?? activeTrip.location ?? '').trim();
    if (!loc) return;
    const defs = defaultDates();
    const start = overrideStart || activeTrip.startDate || defs.start;
    const rawEnd = overrideEnd || activeTrip.endDate || addDaysIso(start, 3);
    const end = rawEnd > start ? rawEnd : addDaysIso(start, 1);
    setWxLoading(true);
    try {
      const res = await fetchOrEstimateTripWeather(loc, start, end);
      updateActiveTrip((curr) => ({
        ...curr,
        location: loc,
        startDate: start,
        endDate: end,
        forecast: res.days,
        forecastSource: res.source,
      }));
    } finally {
      setWxLoading(false);
    }
  };

  const selectCandidates = useMemo(() => {
    const q = selectQuery.trim().toLowerCase();
    return activeItems.filter((it) => {
      if (selectCat !== 'All' && it.category !== selectCat) return false;
      if (selectStyleFilter !== 'All' && !inferItemStyles(it).includes(selectStyleFilter)) {
        return false;
      }
      if (selectMicroFilter !== 'All' && !inferItemMicroCategories(it).includes(selectMicroFilter)) {
        return false;
      }
      if (!q) return true;
      return `${it.name} ${it.designer} ${it.color} ${it.subcategory}`
        .toLowerCase()
        .includes(q);
    });
  }, [activeItems, selectCat, selectQuery, selectStyleFilter, selectMicroFilter]);

  const outfitPickerPool = useMemo(() => {
    const base = outfitPickerSource === 'suitcase' ? suitcaseItems : activeItems;
    const q = outfitPickerQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter((it) =>
      `${it.name} ${it.designer} ${it.color} ${it.category}`.toLowerCase().includes(q),
    );
  }, [outfitPickerSource, suitcaseItems, activeItems, outfitPickerQuery]);

  const unit = ownerTempUnit(owner);

  return (
    <section aria-labelledby="trips-heading" style={{ paddingBottom: 64, minWidth: 0 }}>
      {/* Clean Editorial Header */}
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
        <div>
          <h1
            id="trips-heading"
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 'clamp(24px, 2.8vw, 32px)',
              fontWeight: 500,
              letterSpacing: '-0.02em',
              margin: 0,
            }}
          >
            {owner === 'briar' ? 'Briar’s Trips' : 'Trips'}
          </h1>
        </div>

        <button
          type="button"
          className="btn btn--primary btn--sm"
          onClick={() => setNewTripOpen((v) => !v)}
        >
          <Plus size={14} />
          <span>New Trip</span>
        </button>
      </div>

      {/* Inline New Trip Composer */}
      {newTripOpen && (
        <form
          onSubmit={(e) => void handleCreateTripSubmit(e)}
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius)',
            padding: 16,
            marginBottom: 18,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            gap: 12,
            boxShadow: 'var(--shadow-1)',
          }}
        >
          <label style={{ flex: '1 1 180px', minWidth: 0, fontSize: 12, color: 'var(--ink-2)' }}>
            Trip Name
            <input
              type="text"
              required
              value={newTripName}
              onChange={(e) => setNewTripName(e.target.value)}
              placeholder="e.g., Weekend Away, London..."
              style={{
                marginTop: 4,
                width: '100%',
                height: 38,
                padding: '0 12px',
                borderRadius: 12,
                border: '1px solid var(--line-strong)',
                background: 'var(--bg)',
                color: 'var(--ink)',
                fontSize: 13,
              }}
            />
          </label>
          <label style={{ width: 120, fontSize: 12, color: 'var(--ink-2)' }}>
            Outfits Needed
            <input
              type="number"
              min={1}
              max={21}
              value={newTripOutfits}
              onChange={(e) => setNewTripOutfits(Math.max(1, parseInt(e.target.value, 10) || 1))}
              style={{
                marginTop: 4,
                width: '100%',
                height: 38,
                padding: '0 12px',
                borderRadius: 12,
                border: '1px solid var(--line-strong)',
                background: 'var(--bg)',
                color: 'var(--ink)',
                fontSize: 13,
              }}
            />
          </label>
          <div style={{ flex: '1 1 200px', minWidth: 0, fontSize: 12, color: 'var(--ink-2)' }}>
            <span>Trip Destination (Optional)</span>
            <DestinationAutocompleteInput
              value={newTripLocation}
              onChange={setNewTripLocation}
              savedLocations={savedTripLocations}
              placeholder="Select or type city…"
              height={38}
              borderRadius={12}
              ariaLabel="New trip destination city"
            />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="submit" className="btn btn--sm btn--primary" style={{ height: 38 }}>
              Create Trip
            </button>
            <button
              type="button"
              className="btn btn--sm"
              style={{ height: 38 }}
              onClick={() => setNewTripOpen(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Trip Selector Pills (only shown when user has created multiple trips) */}
      {trips.length > 1 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            overflowX: 'auto',
            paddingBottom: 8,
            marginBottom: 18,
            maxWidth: '100%',
          }}
        >
          {trips.map((t) => {
            const active = activeTrip?.id === t.id;
            const oNeeded = t.outfitsNeeded ?? (t.nights ?? 3) + 1;
            return (
              <button
                key={t.id}
                type="button"
                className={`btn btn--sm ${active ? 'btn--primary' : ''}`}
                style={{ flexShrink: 0, whiteSpace: 'nowrap' }}
                onClick={() => {
                  setActiveTripId(t.id);
                  setPickingForOutfitIdx(null);
                }}
              >
                <Briefcase size={13} />
                <span>{t.name}</span>
                <span style={{ opacity: 0.78, fontSize: 12 }}>
                  · {oNeeded} {oNeeded === 1 ? 'outfit' : 'outfits'}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {!activeTrip ? (
        <div
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius)',
            padding: 36,
            textAlign: 'center',
          }}
        >
          <p style={{ fontSize: 14, color: 'var(--ink-2)', marginBottom: 14 }}>
            Create a trip to fill your suitcase, group outfits, and check destination weather.
          </p>
          <button type="button" className="btn btn--primary" onClick={() => setNewTripOpen(true)}>
            <Plus size={15} />
            <span>Create First Trip</span>
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 20, minWidth: 0 }}>
          {/* =================================================================
              OPTIONAL DESTINATION & DATES DAILY WEATHER FORECAST (°F Robbie / °C Briar)
             ================================================================= */}
          <div
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--line)',
              borderRadius: 'var(--radius)',
              padding: '16px 20px',
              boxShadow: 'var(--shadow-1)',
              minWidth: 0,
            }}
          >
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'flex-end',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'flex-end',
                  gap: 10,
                  flex: '1 1 320px',
                  minWidth: 0,
                }}
              >
                <div style={{ flex: '1 1 210px', minWidth: 0, fontSize: 12, color: 'var(--ink-2)' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <MapPin size={12} /> Trip Destination
                  </span>
                  <DestinationAutocompleteInput
                    value={activeTrip.location ?? ''}
                    onChange={(nextLoc) =>
                      updateActiveTrip((curr) => ({ ...curr, location: nextLoc }))
                    }
                    onSelectCity={(opt) => {
                      void handleFetchForecast(opt.label);
                    }}
                    onPressEnter={() => {
                      void handleFetchForecast();
                    }}
                    savedLocations={savedTripLocations}
                    placeholder="Select or type city (e.g., Bellport, London)…"
                    height={36}
                    borderRadius={10}
                    ariaLabel="Trip destination city"
                  />
                </div>

                <label style={{ width: 138, fontSize: 12, color: 'var(--ink-2)' }}>
                  Start Date
                  <input
                    type="date"
                    value={activeTrip.startDate ?? ''}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      const nextMinEnd = nextStart ? addDaysIso(nextStart, 1) : '';
                      updateActiveTrip((curr) => ({
                        ...curr,
                        startDate: nextStart,
                        endDate: nextStart ? nextMinEnd : curr.endDate,
                      }));
                      if (nextStart && (activeTrip.location ?? '').trim()) {
                        void handleFetchForecast(undefined, nextStart, nextMinEnd);
                      }
                    }}
                    style={{
                      marginTop: 4,
                      width: '100%',
                      height: 36,
                      padding: '0 10px',
                      borderRadius: 10,
                      border: '1px solid var(--line-strong)',
                      background: 'var(--bg)',
                      color: 'var(--ink)',
                      fontSize: 12.5,
                    }}
                  />
                </label>

                <label style={{ width: 138, fontSize: 12, color: 'var(--ink-2)' }}>
                  End Date
                  <input
                    type="date"
                    min={activeTrip.startDate ? addDaysIso(activeTrip.startDate, 1) : undefined}
                    value={activeTrip.endDate ?? ''}
                    onFocus={() => {
                      if (!activeTrip.endDate && activeTrip.startDate) {
                        const nextMinEnd = addDaysIso(activeTrip.startDate, 1);
                        updateActiveTrip((curr) => ({ ...curr, endDate: nextMinEnd }));
                      }
                    }}
                    onChange={(e) => {
                      const rawEnd = e.target.value;
                      const startIso = activeTrip.startDate ?? '';
                      const nextEnd =
                        startIso && rawEnd && rawEnd <= startIso
                          ? addDaysIso(startIso, 1)
                          : rawEnd;
                      updateActiveTrip((curr) => ({ ...curr, endDate: nextEnd }));
                      if (startIso && nextEnd && (activeTrip.location ?? '').trim()) {
                        void handleFetchForecast(undefined, startIso, nextEnd);
                      }
                    }}
                    style={{
                      marginTop: 4,
                      width: '100%',
                      height: 36,
                      padding: '0 10px',
                      borderRadius: 10,
                      border: '1px solid var(--line-strong)',
                      background: 'var(--bg)',
                      color: 'var(--ink)',
                      fontSize: 12.5,
                    }}
                  />
                </label>

                <button
                  type="button"
                  className="btn btn--sm"
                  style={{ height: 36 }}
                  disabled={wxLoading || !(activeTrip.location ?? '').trim()}
                  onClick={() => void handleFetchForecast()}
                >
                  <CloudSun size={14} />
                  <span>{wxLoading ? 'Loading…' : 'Get Forecast'}</span>
                </button>
              </div>

              <button
                type="button"
                className="btn btn--sm"
                style={{ height: 36 }}
                onClick={() => {
                  const next = trips.filter((t) => t.id !== activeTrip.id);
                  onChangeTrips(next);
                  setActiveTripId(next[0]?.id ?? '');
                }}
                title="Delete trip"
              >
                <Trash2 size={13} />
              </button>
            </div>

            {activeTrip.forecast && activeTrip.forecast.length > 0 && (
              <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--line)' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    marginBottom: 10,
                  }}
                >
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-2)' }}>
                    Daily High / Low ({unit}) · {activeTrip.location}
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                    {activeTrip.forecastSource === 'live' ? 'Live Forecast' : 'Typical for Dates'}
                  </span>
                </div>

                <div
                  style={{
                    display: 'flex',
                    gap: 8,
                    overflowX: 'auto',
                    paddingBottom: 4,
                    maxWidth: '100%',
                  }}
                >
                  {activeTrip.forecast.map((day) => {
                    const hi = convertTempForOwner(day.highC, owner);
                    const lo = convertTempForOwner(day.lowC, owner);
                    return (
                      <div
                        key={day.date}
                        style={{
                          flex: '0 0 auto',
                          minWidth: 108,
                          padding: '10px 12px',
                          borderRadius: 14,
                          background: 'var(--bg)',
                          border: '1px solid var(--line)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                        }}
                      >
                        <span style={{ fontSize: 12, color: 'var(--ink-2)', fontWeight: 500 }}>
                          {formatShortForecastDay(day.date)}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                          {renderWeatherIcon(day.condition)}
                          <span
                            style={{
                              fontFamily: 'var(--font-mono)',
                              fontSize: 13.5,
                              fontWeight: 700,
                              color: 'var(--ink)',
                            }}
                          >
                            {hi}° / {lo}°{unit.replace('°', '')}
                          </span>
                        </div>
                        <span style={{ fontSize: 12, color: 'var(--ink-2)' }}>{day.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* =================================================================
              CORE MODULE: FILL YOUR SUITCASE
             ================================================================= */}
          <div
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--line)',
              borderRadius: 'var(--radius)',
              padding: 'clamp(18px, 2.8vw, 26px)',
              boxShadow: 'var(--shadow-1)',
              minWidth: 0,
            }}
          >
            {/* Module Title + Outfits Needed Stepper */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 14,
                paddingBottom: 16,
                borderBottom: '1px solid var(--line)',
              }}
            >
              <div>
                <h2
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: 21,
                    fontWeight: 500,
                    letterSpacing: '-0.01em',
                    margin: 0,
                    color: 'var(--ink)',
                  }}
                >
                  Fill Your Suitcase
                </h2>
                <p style={{ margin: '3px 0 0', fontSize: 13, color: 'var(--ink-2)' }}>
                  Select pieces to pack and optionally group them into outfits — reuse any piece across multiple looks.
                </p>
              </div>

              {/* Clean Outfits Needed Stepper */}
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '6px 10px',
                  borderRadius: 999,
                  background: 'var(--bg)',
                  border: '1px solid var(--line)',
                }}
              >
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-2)', paddingLeft: 4 }}>
                  Outfits Needed
                </span>
                <button
                  type="button"
                  onClick={() => handleAdjustOutfitsNeeded(-1)}
                  aria-label="Decrease outfits needed"
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    border: '1px solid var(--line-strong)',
                    background: 'var(--surface)',
                    color: 'var(--ink)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <Minus size={13} />
                </button>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 14,
                    fontWeight: 700,
                    minWidth: 22,
                    textAlign: 'center',
                    color: 'var(--ink)',
                  }}
                >
                  {outfitsNeeded}
                </span>
                <button
                  type="button"
                  onClick={() => handleAdjustOutfitsNeeded(1)}
                  aria-label="Increase outfits needed"
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    border: '1px solid var(--line-strong)',
                    background: 'var(--surface)',
                    color: 'var(--ink)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <Plus size={13} />
                </button>
              </div>
            </div>

            {/* Simple, Clean Category Counter Strip */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                padding: '14px 0',
                borderBottom: '1px solid var(--line)',
                marginBottom: 18,
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                <span
                  style={{
                    padding: '5px 12px',
                    borderRadius: 999,
                    background: 'var(--accent-soft)',
                    color: 'var(--accent)',
                    fontSize: 12.5,
                    fontWeight: 700,
                  }}
                >
                  {suitcaseItems.length} {suitcaseItems.length === 1 ? 'Item' : 'Items'} Total
                </span>

                {categoryCounts.map((c) => (
                  <span
                    key={c.label}
                    style={{
                      padding: '5px 11px',
                      borderRadius: 999,
                      background: 'var(--bg)',
                      border: '1px solid var(--line)',
                      fontSize: 12,
                      color: c.count > 0 ? 'var(--ink)' : 'var(--ink-2)',
                      fontWeight: c.count > 0 ? 600 : 400,
                    }}
                  >
                    {c.label}{' '}
                    <span style={{ fontFamily: 'var(--font-mono)', marginLeft: 3 }}>{c.count}</span>
                  </span>
                ))}
              </div>

              {suitcaseItems.length > 0 && (
                <span style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>
                  <strong style={{ color: 'var(--ink)' }}>{packedCount}</strong> /{' '}
                  {suitcaseItems.length} packed
                </span>
              )}
            </div>

            {/* 3-Tab Switcher: Suitcase Items | + Select Clothes | Group into Outfits */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                marginBottom: 18,
              }}
            >
              <div
                className="segmented-tabs"
                role="tablist"
                aria-label="Suitcase planner mode"
                style={{ maxWidth: '100%', overflowX: 'auto' }}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={suitcaseTab === 'suitcase'}
                  className={`segmented-tabs__tab ${suitcaseTab === 'suitcase' ? 'is-active' : ''}`}
                  onClick={() => setSuitcaseTab('suitcase')}
                >
                  <Briefcase size={13} style={{ marginRight: 5 }} />
                  <span>Suitcase ({suitcaseItems.length})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={suitcaseTab === 'select'}
                  className={`segmented-tabs__tab ${suitcaseTab === 'select' ? 'is-active' : ''}`}
                  onClick={() => setSuitcaseTab('select')}
                >
                  <Plus size={13} style={{ marginRight: 4 }} />
                  <span>Select Clothes</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={suitcaseTab === 'outfits'}
                  className={`segmented-tabs__tab ${suitcaseTab === 'outfits' ? 'is-active' : ''}`}
                  onClick={() => setSuitcaseTab('outfits')}
                >
                  <Layers size={13} style={{ marginRight: 5 }} />
                  <span>
                    Group Outfits ({filledOutfitsCount}/{outfitsNeeded})
                  </span>
                </button>
              </div>
            </div>

            {/* TAB 1: SUITCASE PACKING LIST */}
            {suitcaseTab === 'suitcase' && (
              <div>
                {suitcaseItems.length === 0 ? (
                  <div
                    style={{
                      padding: '32px 16px',
                      textAlign: 'center',
                      borderRadius: 18,
                      border: '1px dashed var(--line-strong)',
                      background: 'var(--bg)',
                    }}
                  >
                    <p style={{ margin: '0 0 12px', fontSize: 13.5, color: 'var(--ink-2)' }}>
                      Your suitcase is empty. Select clothes from your closet or start grouping{' '}
                      {outfitsNeeded} outfits.
                    </p>
                    <div style={{ display: 'inline-flex', gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn--sm btn--primary"
                        onClick={() => setSuitcaseTab('select')}
                      >
                        <Plus size={13} />
                        <span>Select Clothes</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn--sm"
                        onClick={() => setSuitcaseTab('outfits')}
                      >
                        <Layers size={13} />
                        <span>Group Outfits</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                      gap: 10,
                    }}
                  >
                    {suitcaseItems.map((it) => {
                      const isPacked = packedSet.has(it.id);
                      const uses = itemOutfitUseCount.get(it.id) ?? 0;
                      return (
                        <div
                          key={it.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            padding: 10,
                            borderRadius: 16,
                            border: '1px solid var(--line)',
                            background: 'var(--bg)',
                            opacity: isPacked ? 0.68 : 1,
                            minWidth: 0,
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => togglePacked(it.id)}
                            aria-label={isPacked ? `Unpack ${it.name}` : `Mark ${it.name} packed`}
                            style={{
                              width: 26,
                              height: 26,
                              borderRadius: 8,
                              border: isPacked ? 'none' : '1.5px solid var(--line-strong)',
                              background: isPacked ? 'var(--accent)' : 'var(--surface)',
                              color: '#ffffff',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                              flexShrink: 0,
                            }}
                          >
                            {isPacked && <Check size={14} />}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              it.flatLayUrl
                                ? onZoomImage({
                                    src: it.flatLayUrl,
                                    title: it.name,
                                    subtitle: `${it.designer} · ${it.color}`,
                                  })
                                : onOpenItem(it)
                            }
                            style={{
                              width: 48,
                              height: 48,
                              borderRadius: 10,
                              background: '#ffffff',
                              border: '1px solid var(--line)',
                              padding: 4,
                              cursor: 'pointer',
                              flexShrink: 0,
                            }}
                            title="Tap to zoom"
                          >
                            <img
                              src={it.flatLayUrl}
                              alt={it.name}
                              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                            />
                          </button>

                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: 13,
                                fontWeight: 600,
                                color: 'var(--ink)',
                                textDecoration: isPacked ? 'line-through' : 'none',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {it.name}
                            </div>
                            <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                              {it.subcategory || it.category}
                              {uses > 0
                                ? ` · ${uses} ${uses === 1 ? 'outfit' : 'outfits'}`
                                : ''}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => toggleItemInSuitcase(it.id)}
                            aria-label={`Remove ${it.name} from suitcase`}
                            style={{
                              border: 'none',
                              background: 'transparent',
                              color: 'var(--ink-2)',
                              padding: 4,
                              cursor: 'pointer',
                              flexShrink: 0,
                            }}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: SELECT CLOTHES FROM CLOSET */}
            {suitcaseTab === 'select' && (
              <div>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: 8,
                    marginBottom: 10,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      flex: '1 1 220px',
                      minWidth: 0,
                      padding: '0 12px',
                      height: 38,
                      borderRadius: 999,
                      border: '1px solid var(--line-strong)',
                      background: 'var(--bg)',
                    }}
                  >
                    <Search size={14} style={{ color: 'var(--ink-2)', flexShrink: 0 }} />
                    <input
                      type="search"
                      value={selectQuery}
                      onChange={(e) => setSelectQuery(e.target.value)}
                      placeholder="Search shirts, sweaters, pants, shoes..."
                      style={{
                        flex: 1,
                        minWidth: 0,
                        border: 'none',
                        outline: 'none',
                        background: 'transparent',
                        color: 'var(--ink)',
                        fontSize: 13,
                      }}
                    />
                  </div>

                  <select
                    className="filter-bar__select"
                    value={selectStyleFilter}
                    onChange={(e) => setSelectStyleFilter(e.target.value)}
                    aria-label="Filter closet items by style"
                  >
                    <option value="All">Style: All (Preppy, Coastal…)</option>
                    {STYLE_GROUPS.map((grp) => (
                      <optgroup key={grp} label={grp}>
                        {STYLE_DEFINITIONS.filter((s) => s.group === grp).map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>

                  <select
                    className="filter-bar__select"
                    value={selectMicroFilter}
                    onChange={(e) => setSelectMicroFilter(e.target.value)}
                    aria-label="Filter closet items by motif or fabric"
                  >
                    <option value="All">Category / Motif: All (Tartan, Linen…)</option>
                    {MICRO_CATEGORY_GROUPS.map((grp) => (
                      <optgroup key={grp} label={grp}>
                        {MICRO_CATEGORY_DEFINITIONS.filter((m) => m.group === grp).map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                <div
                  style={{
                    display: 'flex',
                    gap: 6,
                    overflowX: 'auto',
                    paddingBottom: 8,
                    marginBottom: 14,
                    maxWidth: '100%',
                  }}
                >
                  {CLOSET_CATS.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`btn btn--sm ${selectCat === cat ? 'btn--primary' : ''}`}
                      style={{ flexShrink: 0, whiteSpace: 'nowrap' }}
                      onClick={() => setSelectCat(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(118px, 1fr))',
                    gap: 10,
                    maxHeight: 460,
                    overflowY: 'auto',
                    paddingRight: 2,
                  }}
                >
                  {selectCandidates.map((it) => {
                    const inSuitcase = activeTrip.itemIds.includes(it.id);
                    return (
                      <div
                        key={it.id}
                        style={{
                          padding: 8,
                          borderRadius: 14,
                          border: inSuitcase ? '2px solid var(--accent)' : '1px solid var(--line)',
                          background: inSuitcase ? 'var(--accent-soft)' : 'var(--bg)',
                          display: 'flex',
                          flexDirection: 'column',
                          minWidth: 0,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => toggleItemInSuitcase(it.id)}
                          style={{
                            border: 'none',
                            background: 'none',
                            padding: 0,
                            textAlign: 'left',
                            cursor: 'pointer',
                            minWidth: 0,
                          }}
                        >
                          <div
                            style={{
                              aspectRatio: '1 / 1',
                              background: '#ffffff',
                              borderRadius: 10,
                              padding: 6,
                              marginBottom: 6,
                              position: 'relative',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <img
                              src={it.flatLayUrl}
                              alt={it.name}
                              loading="lazy"
                              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                            />
                            {inSuitcase && (
                              <span
                                style={{
                                  position: 'absolute',
                                  top: 5,
                                  right: 5,
                                  width: 20,
                                  height: 20,
                                  borderRadius: '50%',
                                  background: 'var(--accent)',
                                  color: '#ffffff',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                <Check size={12} />
                              </span>
                            )}
                          </div>
                          <div
                            style={{
                              fontSize: 12,
                              fontWeight: 600,
                              color: 'var(--ink)',
                              lineHeight: 1.25,
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden',
                            }}
                          >
                            {it.name}
                          </div>
                        </button>

                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            marginTop: 'auto',
                            paddingTop: 5,
                          }}
                        >
                          <span
                            style={{
                              fontSize: 11.5,
                              color: 'var(--ink-2)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {it.color}
                          </span>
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
                                border: 'none',
                                background: 'none',
                                color: 'var(--ink-2)',
                                padding: 2,
                                cursor: 'pointer',
                                display: 'inline-flex',
                              }}
                            >
                              <Maximize2 size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 3: OPTIONAL OUTFIT GROUPING (WITH MULTI-OUTFIT ITEM REUSE!) */}
            {suitcaseTab === 'outfits' && (
              <div style={{ display: 'grid', gap: 14 }}>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 290px), 1fr))',
                    gap: 14,
                  }}
                >
                  {outfitSlots.map((slot, idx) => {
                    const slotPieces = slot.itemIds
                      .map((id) => itemsById.get(id))
                      .filter((x): x is ClosetItem => Boolean(x));
                    const isPickingHere = pickingForOutfitIdx === idx;

                    return (
                      <div
                        key={slot.id}
                        style={{
                          padding: 14,
                          borderRadius: 18,
                          border: isPickingHere
                            ? '2px solid var(--accent)'
                            : '1px solid var(--line)',
                          background: 'var(--bg)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 10,
                          minWidth: 0,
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
                          <input
                            type="text"
                            value={slot.label}
                            onChange={(e) => handleRenameOutfitSlot(idx, e.target.value)}
                            aria-label={`Outfit ${idx + 1} name`}
                            style={{
                              flex: 1,
                              minWidth: 0,
                              border: 'none',
                              background: 'transparent',
                              fontSize: 14,
                              fontWeight: 600,
                              color: 'var(--ink)',
                              padding: '2px 4px',
                              borderRadius: 6,
                            }}
                          />
                          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                            {slotPieces.length > 0 && onTryOnOutfit && (
                              <button
                                type="button"
                                className="btn btn--sm"
                                onClick={() => onTryOnOutfit(slot.itemIds)}
                                title="Preview this travel outfit on you"
                              >
                                <span>Try On</span>
                                <ArrowRight size={12} />
                              </button>
                            )}
                            <button
                              type="button"
                              className={`btn btn--sm ${isPickingHere ? 'btn--primary' : ''}`}
                              onClick={() =>
                                setPickingForOutfitIdx(isPickingHere ? null : idx)
                              }
                            >
                              <Plus size={13} />
                              <span>{isPickingHere ? 'Done' : 'Add'}</span>
                            </button>
                          </div>
                        </div>

                        {slotPieces.length === 0 ? (
                          <div
                            style={{
                              padding: '18px 12px',
                              borderRadius: 12,
                              border: '1px dashed var(--line-strong)',
                              textAlign: 'center',
                              fontSize: 12.5,
                              color: 'var(--ink-2)',
                            }}
                          >
                            Tap <strong>+ Add</strong> to group shirts, layers, bottoms, or shoes for{' '}
                            {slot.label}.
                          </div>
                        ) : (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                            {slotPieces.map((p) => {
                              const uses = itemOutfitUseCount.get(p.id) ?? 1;
                              return (
                                <div
                                  key={p.id}
                                  style={{
                                    width: 68,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 3,
                                  }}
                                >
                                  <div
                                    style={{
                                      width: 68,
                                      height: 68,
                                      borderRadius: 12,
                                      background: '#ffffff',
                                      border: '1px solid var(--line)',
                                      padding: 5,
                                      position: 'relative',
                                    }}
                                  >
                                    <img
                                      src={p.flatLayUrl}
                                      alt={p.name}
                                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                    />
                                    <button
                                      type="button"
                                      onClick={() => toggleItemInOutfitSlot(idx, p.id)}
                                      aria-label={`Remove ${p.name} from ${slot.label}`}
                                      style={{
                                        position: 'absolute',
                                        top: 3,
                                        right: 3,
                                        width: 18,
                                        height: 18,
                                        borderRadius: '50%',
                                        border: '1px solid #dadce0',
                                        background: 'rgba(255,255,255,0.95)',
                                        color: '#3c4043',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        cursor: 'pointer',
                                        padding: 0,
                                      }}
                                    >
                                      <X size={11} />
                                    </button>
                                    {uses > 1 && (
                                      <span
                                        style={{
                                          position: 'absolute',
                                          bottom: 3,
                                          left: 3,
                                          padding: '0 4px',
                                          borderRadius: 999,
                                          fontSize: 10,
                                          fontFamily: 'var(--font-mono)',
                                          fontWeight: 700,
                                          background: 'var(--accent-soft)',
                                          color: 'var(--accent)',
                                        }}
                                        title={`Reused across ${uses} outfits`}
                                      >
                                        ×{uses}
                                      </span>
                                    )}
                                  </div>
                                  <span
                                    style={{
                                      fontSize: 11.5,
                                      color: 'var(--ink-2)',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    {p.name}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Inline Picker Drawer when adding pieces to a specific Outfit Slot */}
                {pickingForOutfitIdx !== null && outfitSlots[pickingForOutfitIdx] && (
                  <div
                    style={{
                      padding: 16,
                      borderRadius: 18,
                      border: '1.5px solid var(--accent)',
                      background: 'var(--bg)',
                      minWidth: 0,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        marginBottom: 12,
                      }}
                    >
                      <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>
                        Adding pieces to{' '}
                        <span style={{ color: 'var(--accent)' }}>
                          {outfitSlots[pickingForOutfitIdx].label}
                        </span>{' '}
                        <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--ink-2)' }}>
                          (reuse any item across multiple outfits)
                        </span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <button
                          type="button"
                          className={`btn btn--sm ${outfitPickerSource === 'suitcase' ? 'btn--primary' : ''}`}
                          onClick={() => setOutfitPickerSource('suitcase')}
                        >
                          From Suitcase ({suitcaseItems.length})
                        </button>
                        <button
                          type="button"
                          className={`btn btn--sm ${outfitPickerSource === 'closet' ? 'btn--primary' : ''}`}
                          onClick={() => setOutfitPickerSource('closet')}
                        >
                          Full Closet ({activeItems.length})
                        </button>
                        <button
                          type="button"
                          className="btn btn--sm"
                          onClick={() => setPickingForOutfitIdx(null)}
                        >
                          Done
                        </button>
                      </div>
                    </div>

                    <input
                      type="search"
                      value={outfitPickerQuery}
                      onChange={(e) => setOutfitPickerQuery(e.target.value)}
                      placeholder="Filter pieces..."
                      style={{
                        width: '100%',
                        height: 36,
                        padding: '0 12px',
                        borderRadius: 999,
                        border: '1px solid var(--line-strong)',
                        background: 'var(--surface)',
                        color: 'var(--ink)',
                        fontSize: 13,
                        marginBottom: 12,
                      }}
                    />

                    {outfitPickerPool.length === 0 ? (
                      <div style={{ padding: 16, textAlign: 'center', fontSize: 13, color: 'var(--ink-2)' }}>
                        {outfitPickerSource === 'suitcase'
                          ? 'No items in your suitcase yet — switch to Full Closet to pick any item and auto-pack it.'
                          : 'No matching items.'}
                      </div>
                    ) : (
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))',
                          gap: 8,
                          maxHeight: 280,
                          overflowY: 'auto',
                        }}
                      >
                        {outfitPickerPool.map((it) => {
                          const inThisOutfit =
                            outfitSlots[pickingForOutfitIdx].itemIds.includes(it.id);
                          const totalUses = itemOutfitUseCount.get(it.id) ?? 0;
                          return (
                            <button
                              key={it.id}
                              type="button"
                              onClick={() => toggleItemInOutfitSlot(pickingForOutfitIdx, it.id)}
                              style={{
                                padding: 6,
                                borderRadius: 12,
                                border: inThisOutfit
                                  ? '2px solid var(--accent)'
                                  : '1px solid var(--line)',
                                background: inThisOutfit ? 'var(--accent-soft)' : 'var(--surface)',
                                textAlign: 'left',
                                cursor: 'pointer',
                                minWidth: 0,
                              }}
                            >
                              <div
                                style={{
                                  aspectRatio: '1 / 1',
                                  background: '#ffffff',
                                  borderRadius: 8,
                                  padding: 4,
                                  marginBottom: 4,
                                  position: 'relative',
                                }}
                              >
                                <img
                                  src={it.flatLayUrl}
                                  alt={it.name}
                                  loading="lazy"
                                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                />
                                {totalUses > 0 && (
                                  <span
                                    style={{
                                      position: 'absolute',
                                      bottom: 3,
                                      right: 3,
                                      padding: '0 4px',
                                      borderRadius: 999,
                                      fontSize: 10,
                                      fontFamily: 'var(--font-mono)',
                                      fontWeight: 700,
                                      background: '#202124',
                                      color: '#ffffff',
                                    }}
                                  >
                                    ×{totalUses}
                                  </span>
                                )}
                              </div>
                              <div
                                style={{
                                  fontSize: 11.5,
                                  fontWeight: 600,
                                  color: 'var(--ink)',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {it.name}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
