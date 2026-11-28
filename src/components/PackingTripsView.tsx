import React, { useMemo, useState } from 'react';
import { Check, Plus, Trash2, Briefcase, Search } from 'lucide-react';
import type { ClosetItem } from '../types';
import type { PackingTrip } from '../lib/persistence';
import { useCountUp } from './useCountUp';

interface PackingTripsViewProps {
  items: ClosetItem[];
  trips: PackingTrip[];
  onChangeTrips: (next: PackingTrip[]) => void;
  onOpenItem: (item: ClosetItem) => void;
}

export const PackingTripsView: React.FC<PackingTripsViewProps> = ({
  items,
  trips,
  onChangeTrips,
  onOpenItem,
}) => {
  const [activeTripId, setActiveTripId] = useState<string>(() => trips[0]?.id ?? '');
  const [pickerOpen, setPickerOpen] = useState<boolean>(false);
  const [pickerSearch, setPickerSearch] = useState<string>('');

  const activeTrip = useMemo(
    () => trips.find((t) => t.id === activeTripId) ?? trips[0] ?? null,
    [trips, activeTripId],
  );

  const itemsById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const tripItems = useMemo(
    () =>
      (activeTrip?.itemIds ?? [])
        .map((id) => itemsById.get(id))
        .filter((x): x is ClosetItem => Boolean(x)),
    [activeTrip, itemsById],
  );

  const packedSet = useMemo(() => new Set(activeTrip?.packedIds ?? []), [activeTrip]);
  const packedCountRaw = useMemo(
    () => tripItems.filter((i) => packedSet.has(i.id)).length,
    [tripItems, packedSet],
  );

  const packedCountAnim = useCountUp(packedCountRaw);
  const totalCountAnim = useCountUp(tripItems.length);

  const handleCreateTrip = () => {
    const name = window.prompt('Trip name (e.g., Bellport Weekend, Pebble Beach Golf, London Work):');
    if (!name || !name.trim()) return;
    const nightsStr = window.prompt('How many nights?', '3');
    const nights = Math.max(1, parseInt(nightsStr ?? '3', 10) || 3);
    const newTrip: PackingTrip = {
      id: `trip-${Date.now()}`,
      name: name.trim(),
      nights,
      itemIds: [],
      packedIds: [],
      createdAt: new Date().toISOString(),
    };
    onChangeTrips([newTrip, ...trips]);
    setActiveTripId(newTrip.id);
    setPickerOpen(true);
  };

  const togglePacked = (itemId: string) => {
    if (!activeTrip) return;
    const nextPacked = packedSet.has(itemId)
      ? activeTrip.packedIds.filter((x) => x !== itemId)
      : [...activeTrip.packedIds, itemId];
    onChangeTrips(
      trips.map((t) => (t.id === activeTrip.id ? { ...t, packedIds: nextPacked } : t)),
    );
  };

  const toggleItemInTrip = (itemId: string) => {
    if (!activeTrip) return;
    const exists = activeTrip.itemIds.includes(itemId);
    const nextIds = exists
      ? activeTrip.itemIds.filter((x) => x !== itemId)
      : [...activeTrip.itemIds, itemId];
    const nextPacked = exists
      ? activeTrip.packedIds.filter((x) => x !== itemId)
      : activeTrip.packedIds;
    onChangeTrips(
      trips.map((t) =>
        t.id === activeTrip.id ? { ...t, itemIds: nextIds, packedIds: nextPacked } : t,
      ),
    );
  };

  const handleDeleteTrip = (tripId: string) => {
    const next = trips.filter((t) => t.id !== tripId);
    onChangeTrips(next);
    if (activeTripId === tripId) setActiveTripId(next[0]?.id ?? '');
  };

  const pickerCandidates = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return items.filter((it) => {
      if (!q) return true;
      return `${it.name} ${it.designer} ${it.category} ${it.color}`.toLowerCase().includes(q);
    });
  }, [items, pickerSearch]);

  const pct = tripItems.length > 0 ? Math.round((packedCountRaw * 100) / tripItems.length) : 0;

  return (
    <section aria-labelledby="trips-heading" style={{ paddingBottom: 56 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 18 }}>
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
          Packing &amp; Trips
        </h1>
        <button type="button" className="btn btn--primary btn--sm" onClick={handleCreateTrip}>
          <Plus size={14} />
          <span>New Trip</span>
        </button>
      </div>

      {/* Trip Selector Pills */}
      <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 10, marginBottom: 18 }}>
        {trips.map((t) => {
          const active = activeTrip?.id === t.id;
          return (
            <button
              key={t.id}
              type="button"
              className={`btn btn--sm ${active ? 'btn--primary' : ''}`}
              onClick={() => setActiveTripId(t.id)}
            >
              <Briefcase size={13} />
              <span>{t.name}</span>
              <span style={{ opacity: 0.75, fontSize: 12 }}>{t.nights}n</span>
            </button>
          );
        })}
      </div>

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
            Create a trip list to pull pieces directly from your closet and check them off as you pack.
          </p>
          <button type="button" className="btn btn--primary" onClick={handleCreateTrip}>
            <Plus size={15} />
            <span>Create First Trip</span>
          </button>
        </div>
      ) : (
        <div
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius)',
            padding: 20,
            boxShadow: 'var(--shadow-1)',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
            <div>
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 600, margin: 0 }}>
                {activeTrip.name} · {activeTrip.nights} {activeTrip.nights === 1 ? 'Night' : 'Nights'}
              </h2>
              <div style={{ fontSize: 13, color: 'var(--ink-2)', marginTop: 2 }}>
                <strong>{packedCountAnim}</strong> of <strong>{totalCountAnim}</strong> pieces packed
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn--sm btn--primary"
                onClick={() => setPickerOpen((v) => !v)}
              >
                <Plus size={13} />
                <span>{pickerOpen ? 'Done Adding' : 'Add from Closet'}</span>
              </button>
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => handleDeleteTrip(activeTrip.id)}
                title="Delete trip"
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>

          {/* Progress bar */}
          <div style={{ height: 8, borderRadius: 999, background: 'var(--surface-subtle)', overflow: 'hidden', marginBottom: 18 }}>
            <div
              style={{
                width: `${pct}%`,
                height: '100%',
                borderRadius: 999,
                background: 'var(--g-green-600)',
                transition: 'width 320ms ease',
              }}
            />
          </div>

          {pickerOpen && (
            <div
              style={{
                padding: 14,
                borderRadius: 16,
                background: 'var(--surface-subtle)',
                border: '1px solid var(--line)',
                marginBottom: 18,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <Search size={15} />
                <input
                  type="search"
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Search closet pieces to pack..."
                  style={{
                    flex: 1,
                    height: 36,
                    padding: '0 12px',
                    borderRadius: 999,
                    border: '1px solid var(--line-strong)',
                    background: 'var(--surface)',
                    color: 'var(--ink)',
                    fontSize: 13,
                  }}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(108px, 1fr))', gap: 8, maxHeight: 280, overflowY: 'auto' }}>
                {pickerCandidates.map((it) => {
                  const inTrip = activeTrip.itemIds.includes(it.id);
                  return (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => toggleItemInTrip(it.id)}
                      style={{
                        padding: 6,
                        borderRadius: 12,
                        border: inTrip ? '2px solid var(--g-green-600)' : '1px solid var(--line)',
                        background: inTrip ? 'var(--g-green-50)' : 'var(--surface)',
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ aspectRatio: '1 / 1', background: '#ffffff', borderRadius: 8, padding: 4, marginBottom: 4 }}>
                        <img src={it.flatLayUrl} alt={it.name} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                      </div>
                      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {it.name}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tripItems.length === 0 ? (
            <p style={{ fontSize: 13.5, color: 'var(--ink-2)', margin: 0 }}>
              Tap <strong>Add from Closet</strong> above to choose shirts, sweaters, pants, and shoes for this trip.
            </p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
              {tripItems.map((it) => {
                const isPacked = packedSet.has(it.id);
                return (
                  <div
                    key={it.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: 10,
                      borderRadius: 14,
                      border: '1px solid var(--line)',
                      background: isPacked ? 'var(--surface-subtle)' : 'var(--bg)',
                      opacity: isPacked ? 0.72 : 1,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => togglePacked(it.id)}
                      aria-label={isPacked ? `Unmark ${it.name}` : `Mark ${it.name} packed`}
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: 8,
                        border: isPacked ? 'none' : '1.5px solid var(--line-strong)',
                        background: isPacked ? 'var(--g-green-600)' : 'var(--surface)',
                        color: '#ffffff',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      {isPacked && <Check size={15} />}
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenItem(it)}
                      style={{
                        width: 46,
                        height: 46,
                        borderRadius: 10,
                        background: '#ffffff',
                        border: '1px solid var(--line)',
                        padding: 3,
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      <img src={it.flatLayUrl} alt={it.name} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                    </button>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, textDecoration: isPacked ? 'line-through' : 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {it.name}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                        {it.designer !== 'Unknown' ? `${it.designer} · ` : ''}{it.color}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
