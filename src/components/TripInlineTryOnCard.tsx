import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Glasses,
  KeyRound,
  Loader2,
  Maximize2,
  RefreshCw,
  Sparkles,
  User,
} from 'lucide-react';
import type { ClosetItem, OwnerId } from '../types';
import { classifyTryOnSlot, isDressOrOnePiece } from '../lib/best-colors';
import { applyPairingInput } from '../lib/cloud-sync';
import {
  computeAiTryOnCacheKey,
  GeminiQuotaOrKeyError,
  generateAiVirtualTryOn,
  getMasterAvatarUrl,
  loadCachedAiTryOn,
  lookupStarterTryOnUrl,
} from '../lib/live-gemini';
import type { TripPlannedOutfit } from '../lib/persistence';
import { getTripOutfitCategoryDef } from '../lib/trip-packer';
import { GarmentFlatLaySvg } from './GarmentFlatLaySvg';
import type { LightboxImageTarget } from './ImageLightboxModal';

interface TripInlineTryOnCardProps {
  owner: OwnerId;
  itemsById: Map<string, ClosetItem>;
  outfits: TripPlannedOutfit[];
  selectedOutfitId: string | null;
  onSelectOutfitId: (outfitId: string) => void;
  renderTriggerToken: number;
  glassesOn: boolean;
  ponytailOn: boolean;
  onToggleGlasses?: () => void;
  onTogglePonytail?: () => void;
  onOpenItem: (item: ClosetItem) => void;
  onZoomImage: (target: LightboxImageTarget) => void;
  onOpenInOutfitBuilder?: (itemIds: string[]) => void;
  cardRef?: React.RefObject<HTMLDivElement | null>;
}

interface ResolvedRender {
  url: string;
  source: 'starter' | 'cache' | 'live';
}

function buildSlotsFromItemIds(
  itemIds: string[],
  itemsById: Map<string, ClosetItem>,
): Record<string, string | null> {
  const slots: Record<string, string | null> = {
    top: null,
    outer: null,
    bottom: null,
    shoes: null,
    eyewear: null,
    belt: null,
    watch: null,
    neckwear: null,
    hat: null,
    gloves: null,
  };
  for (const id of itemIds) {
    const it = itemsById.get(id);
    if (!it) continue;
    const sl = classifyTryOnSlot(it);
    if (sl) slots[sl] = it.id;
  }
  if (slots.top) {
    const topItem = itemsById.get(slots.top);
    if (isDressOrOnePiece(topItem)) {
      slots.bottom = null;
    }
  }
  return slots;
}

export const TripInlineTryOnCard: React.FC<TripInlineTryOnCardProps> = ({
  owner,
  itemsById,
  outfits,
  selectedOutfitId,
  onSelectOutfitId,
  renderTriggerToken,
  glassesOn,
  ponytailOn,
  onToggleGlasses,
  onTogglePonytail,
  onOpenItem,
  onZoomImage,
  onOpenInOutfitBuilder,
  cardRef,
}) => {
  const [resolvedMap, setResolvedMap] = useState<Record<string, ResolvedRender>>({});
  const [renderingKey, setRenderingKey] = useState<string | null>(null);
  const [errorByKey, setErrorByKey] = useState<
    Record<string, { message: string; isMissingKey?: boolean }>
  >({});
  const [pairInput, setPairInput] = useState('');
  const [pairErr, setPairErr] = useState<string | null>(null);
  const lastHandledTriggerRef = useRef<number>(0);

  const activeOutfit = useMemo(() => {
    if (selectedOutfitId) {
      const exact = outfits.find((o) => o.id === selectedOutfitId);
      if (exact) return exact;
    }
    return outfits.find((o) => o.itemIds.length > 0) ?? outfits[0] ?? null;
  }, [outfits, selectedOutfitId]);

  const activeItems = useMemo(() => {
    if (!activeOutfit) return [];
    return activeOutfit.itemIds
      .map((id) => itemsById.get(id))
      .filter((x): x is ClosetItem => Boolean(x));
  }, [activeOutfit, itemsById]);

  const slots = useMemo(
    () => buildSlotsFromItemIds(activeOutfit?.itemIds ?? [], itemsById),
    [activeOutfit, itemsById],
  );

  const hasWornItems = useMemo(() => Object.values(slots).some(Boolean), [slots]);

  const cacheKey = useMemo(() => computeAiTryOnCacheKey(owner, slots), [owner, slots]);
  const fullKey = `${cacheKey}|g:${glassesOn ? 1 : 0}|p:${ponytailOn ? 1 : 0}`;

  // Look up starter / IndexedDB cache whenever active outfit or avatar toggles change
  useEffect(() => {
    if (!hasWornItems) return;
    let cancelled = false;
    void (async () => {
      try {
        const starter = await lookupStarterTryOnUrl(
          owner,
          slots,
          undefined,
          glassesOn,
          ponytailOn,
        );
        if (cancelled) return;
        if (starter) {
          setResolvedMap((prev) =>
            prev[fullKey]?.url === starter
              ? prev
              : { ...prev, [fullKey]: { url: starter, source: 'starter' } },
          );
          return;
        }
        const cached = await loadCachedAiTryOn(cacheKey, owner, glassesOn, ponytailOn);
        if (cancelled) return;
        if (cached) {
          setResolvedMap((prev) =>
            prev[fullKey]?.url === cached
              ? prev
              : { ...prev, [fullKey]: { url: cached, source: 'cache' } },
          );
        }
      } catch {
        // Ignore lookup failures
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hasWornItems, owner, slots, glassesOn, ponytailOn, cacheKey, fullKey]);

  const triggerLiveRender = async (forceRegenerate: boolean) => {
    if (!hasWornItems) return;
    const targetKey = fullKey;
    setRenderingKey(targetKey);
    setErrorByKey((prev) => {
      if (!prev[targetKey]) return prev;
      const next = { ...prev };
      delete next[targetKey];
      return next;
    });
    try {
      const res = await generateAiVirtualTryOn({
        owner,
        itemsById,
        slots,
        glassesOn,
        ponytailOn,
        forceRegenerate,
      });
      setResolvedMap((prev) => ({
        ...prev,
        [targetKey]: { url: res.imageUrl, source: res.source },
      }));
    } catch (err) {
      const msg =
        err instanceof GeminiQuotaOrKeyError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Could not render avatar try-on right now.';
      const isMissingKey = err instanceof GeminiQuotaOrKeyError && err.isMissingKey;
      setErrorByKey((prev) => ({ ...prev, [targetKey]: { message: msg, isMissingKey } }));
    } finally {
      setRenderingKey((curr) => (curr === targetKey ? null : curr));
    }
  };

  // When the user explicitly clicks "Try On" on a Day's outfit card, auto-render if not already cached
  useEffect(() => {
    if (renderTriggerToken === 0 || renderTriggerToken === lastHandledTriggerRef.current) {
      return;
    }
    lastHandledTriggerRef.current = renderTriggerToken;
    if (!hasWornItems) return;
    if (resolvedMap[fullKey]) return;

    let cancelled = false;
    void (async () => {
      const starter = await lookupStarterTryOnUrl(
        owner,
        slots,
        undefined,
        glassesOn,
        ponytailOn,
      );
      if (cancelled) return;
      if (starter) {
        setResolvedMap((prev) => ({
          ...prev,
          [fullKey]: { url: starter, source: 'starter' },
        }));
        return;
      }
      const cached = await loadCachedAiTryOn(cacheKey, owner, glassesOn, ponytailOn);
      if (cancelled) return;
      if (cached) {
        setResolvedMap((prev) => ({
          ...prev,
          [fullKey]: { url: cached, source: 'cache' },
        }));
        return;
      }
      const targetKey = fullKey;
      setRenderingKey(targetKey);
      try {
        const res = await generateAiVirtualTryOn({
          owner,
          itemsById,
          slots,
          glassesOn,
          ponytailOn,
          forceRegenerate: false,
        });
        if (!cancelled) {
          setResolvedMap((prev) => ({
            ...prev,
            [targetKey]: { url: res.imageUrl, source: res.source },
          }));
        }
      } catch (err) {
        if (!cancelled) {
          const msg =
            err instanceof GeminiQuotaOrKeyError
              ? err.message
              : err instanceof Error
                ? err.message
                : 'Could not render avatar try-on right now.';
          const isMissingKey = err instanceof GeminiQuotaOrKeyError && err.isMissingKey;
          setErrorByKey((prev) => ({ ...prev, [targetKey]: { message: msg, isMissingKey } }));
        }
      } finally {
        if (!cancelled) {
          setRenderingKey((curr) => (curr === targetKey ? null : curr));
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    renderTriggerToken,
    hasWornItems,
    resolvedMap,
    fullKey,
    owner,
    slots,
    glassesOn,
    ponytailOn,
    cacheKey,
    itemsById,
  ]);

  const masterUrl = getMasterAvatarUrl(owner, glassesOn, ponytailOn);
  const resolved = hasWornItems ? resolvedMap[fullKey] ?? null : null;
  const displayUrl = resolved?.url ?? masterUrl;
  const isRendering = renderingKey === fullKey;
  const errorInfo = errorByKey[fullKey] ?? null;

  const ownerName = owner === 'briar' ? 'Briar' : 'Robbie';
  const catDef = activeOutfit?.category ? getTripOutfitCategoryDef(activeOutfit.category) : null;

  return (
    <div
      ref={cardRef}
      data-testid="trip-inline-tryon-card"
      style={{
        borderRadius: 20,
        border: '1px solid var(--line-strong)',
        background: 'var(--surface)',
        boxShadow: 'var(--shadow-2)',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '12px 14px',
          borderBottom: '1px solid var(--line)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          background: 'var(--bg)',
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              color: 'var(--accent)',
            }}
          >
            <User size={12} />
            <span>Inline Try-On · {ownerName}</span>
          </div>
          <div
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 15,
              fontWeight: 600,
              color: 'var(--ink)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              marginTop: 1,
            }}
          >
            {activeOutfit ? activeOutfit.label : 'Select a day outfit'}
          </div>
        </div>

        {/* Avatar Quick Toggle (Glasses for Robbie / Hair for Briar) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
          {owner === 'robbie' && onToggleGlasses && (
            <button
              type="button"
              className={`btn btn--sm ${glassesOn ? 'btn--primary' : ''}`}
              onClick={onToggleGlasses}
              title="Toggle glasses on avatar"
              style={{ height: 28, padding: '0 9px', fontSize: 11.5 }}
            >
              <Glasses size={12} />
              <span>{glassesOn ? 'On' : 'Off'}</span>
            </button>
          )}
          {owner === 'briar' && onTogglePonytail && (
            <button
              type="button"
              className={`btn btn--sm ${ponytailOn ? 'btn--primary' : ''}`}
              onClick={onTogglePonytail}
              title="Toggle hair style on avatar"
              style={{ height: 28, padding: '0 9px', fontSize: 11.5 }}
            >
              <span>{ponytailOn ? 'Ponytail' : 'Hair Down'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Day / Outfit Switcher Pills */}
      {outfits.length > 0 && (
        <div
          style={{
            display: 'flex',
            gap: 5,
            overflowX: 'auto',
            padding: '8px 12px',
            borderBottom: '1px solid var(--line)',
            background: 'var(--surface)',
          }}
        >
          {outfits.map((o) => {
            const isSel = activeOutfit?.id === o.id;
            const dNum = o.dayIndex ?? 1;
            const cDef = o.category ? getTripOutfitCategoryDef(o.category) : null;
            return (
              <button
                key={o.id}
                type="button"
                onClick={() => onSelectOutfitId(o.id)}
                style={{
                  flex: '0 0 auto',
                  height: 27,
                  padding: '0 10px',
                  borderRadius: 999,
                  border: isSel
                    ? '1.5px solid var(--accent)'
                    : '1px solid var(--line-strong)',
                  background: isSel ? 'var(--accent-soft)' : 'var(--bg)',
                  color: isSel ? 'var(--accent)' : 'var(--ink-2)',
                  fontSize: 11.5,
                  fontWeight: isSel ? 700 : 500,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  whiteSpace: 'nowrap',
                }}
              >
                <span>Day {dNum}</span>
                {cDef && (
                  <span style={{ opacity: 0.8 }}>· {cDef.shortLabel}</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Pure White 3:4 Studio Avatar Stage */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '3 / 4',
          background: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        <img
          src={displayUrl}
          alt={
            activeOutfit
              ? `${ownerName} wearing ${activeOutfit.label}`
              : `${ownerName} studio avatar`
          }
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            opacity: isRendering ? 0.55 : 1,
            transition: 'opacity 0.25s ease',
          }}
        />

        {/* Top-left Status Badge */}
        <div
          style={{
            position: 'absolute',
            top: 10,
            left: 10,
            display: 'flex',
            flexWrap: 'wrap',
            gap: 5,
          }}
        >
          {catDef && (
            <span
              style={{
                padding: '3px 8px',
                borderRadius: 999,
                background: catDef.accentBg,
                border: `1px solid ${catDef.accentBorder}`,
                color: catDef.accentText,
                fontSize: 10.5,
                fontWeight: 700,
              }}
            >
              {catDef.shortLabel}
            </span>
          )}
          {resolved && (
            <span
              style={{
                padding: '3px 8px',
                borderRadius: 999,
                background: 'rgba(230, 244, 234, 0.94)',
                border: '1px solid #a8dab5',
                color: '#137333',
                fontSize: 10.5,
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <Check size={10} />
              <span>{resolved.source === 'live' ? 'Rendered' : 'Ready'}</span>
            </span>
          )}
        </div>

        {/* Top-right Zoom Button */}
        <button
          type="button"
          aria-label="Zoom avatar try-on"
          onClick={() =>
            onZoomImage({
              src: displayUrl,
              title: activeOutfit ? `${activeOutfit.label} · ${ownerName}` : `${ownerName} Avatar`,
              subtitle: activeItems.map((it) => it.name).join(' · ') || 'Studio avatar preview',
            })
          }
          style={{
            position: 'absolute',
            top: 10,
            right: 10,
            width: 32,
            height: 32,
            borderRadius: '50%',
            border: '1px solid rgba(32, 33, 36, 0.14)',
            background: 'rgba(255, 255, 255, 0.9)',
            color: 'var(--ink)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
          title="Zoom full size"
        >
          <Maximize2 size={14} />
        </button>

        {/* Loading Overlay */}
        {isRendering && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(255, 255, 255, 0.68)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              padding: 20,
              textAlign: 'center',
            }}
          >
            <Loader2 size={28} className="spin" style={{ color: 'var(--accent)' }} />
            <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--ink)' }}>
              Trying on {activeOutfit?.label ?? 'outfit'}…
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--ink-2)' }}>
              Dressing {ownerName}’s studio avatar right in this tab
            </div>
          </div>
        )}
      </div>

      {/* Error Message / Inline Pairing */}
      {errorInfo && (
        <div
          style={{
            padding: '10px 12px',
            background: errorInfo.isMissingKey ? '#fef7e0' : '#fce8e6',
            color: errorInfo.isMissingKey ? '#3c4043' : '#c5221f',
            fontSize: 12,
            borderTop: errorInfo.isMissingKey ? '1px solid #fde293' : '1px solid #f6aea9',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ lineHeight: 1.4 }}>{errorInfo.message}</span>
            {!errorInfo.isMissingKey && (
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => void triggerLiveRender(true)}
                style={{ height: 26, padding: '0 8px', fontSize: 11, flexShrink: 0 }}
              >
                Retry
              </button>
            )}
          </div>

          {errorInfo.isMissingKey && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const res = applyPairingInput(pairInput);
                if (!res.ok) {
                  setPairErr(res.error);
                  return;
                }
                setPairErr(null);
                setPairInput('');
                void triggerLiveRender(true);
              }}
              style={{ display: 'flex', gap: 6, alignItems: 'center' }}
            >
              <input
                type="password"
                value={pairInput}
                onChange={(e) => {
                  setPairInput(e.target.value);
                  if (pairErr) setPairErr(null);
                }}
                placeholder="Paste private household link or AI key…"
                style={{
                  flex: 1,
                  minWidth: 0,
                  height: 32,
                  padding: '0 10px',
                  borderRadius: 8,
                  border: '1px solid var(--line-strong)',
                  background: '#ffffff',
                  fontSize: 12,
                  color: 'var(--ink)',
                }}
              />
              <button
                type="submit"
                className="btn btn--sm btn--primary"
                disabled={!pairInput.trim()}
                style={{ height: 32, padding: '0 10px', fontSize: 11.5, flexShrink: 0 }}
              >
                <KeyRound size={12} />
                <span>Connect</span>
              </button>
            </form>
          )}
          {pairErr && (
            <span style={{ fontSize: 11.5, color: '#c5221f' }}>{pairErr}</span>
          )}
        </div>
      )}

      {/* Footer: Worn Pieces Strip + Actions */}
      <div
        style={{
          padding: 12,
          borderTop: '1px solid var(--line)',
          background: 'var(--bg)',
          display: 'grid',
          gap: 10,
        }}
      >
        {activeItems.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--ink-2)', textAlign: 'center', padding: '6px 0' }}>
            Assign pieces to this outfit to preview it on {ownerName}’s avatar.
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {activeItems.map((it) => {
                const src = it.flatLayUrl || it.originalPhotoUrl || '';
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => onOpenItem(it)}
                    title={`${it.name} (${it.color}) — click for details`}
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 9,
                      border: '1px solid var(--line)',
                      background: '#ffffff',
                      padding: 3,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {src ? (
                      <img
                        src={src}
                        alt={it.name}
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
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className={`btn btn--sm ${resolved ? '' : 'btn--primary'}`}
                disabled={isRendering}
                onClick={() => void triggerLiveRender(Boolean(resolved))}
                style={{ flex: 1, justifyContent: 'center', height: 34 }}
              >
                {resolved ? <RefreshCw size={13} /> : <Sparkles size={13} />}
                <span>
                  {isRendering
                    ? 'Rendering…'
                    : resolved
                      ? 'Re-Render Look'
                      : 'Try On Outfit'}
                </span>
              </button>

              {onOpenInOutfitBuilder && (
                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={() => onOpenInOutfitBuilder(activeItems.map((i) => i.id))}
                  title="Open in full Outfit Builder for tucking, rolling sleeves & more"
                  style={{ height: 34, padding: '0 10px' }}
                >
                  <span>Full Studio</span>
                  <ArrowRight size={12} />
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
