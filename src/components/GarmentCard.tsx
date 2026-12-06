import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Flag, Heart, Maximize2, RotateCcw } from 'lucide-react';
import type { ClosetItem } from '../types';
import { inferItemStyles, STYLE_DEFINITIONS } from '../lib/style-taxonomy';
import type { LightboxImageTarget } from './ImageLightboxModal';
import { GarmentFlatLaySvg } from './GarmentFlatLaySvg';

interface GarmentCardProps {
  item: ClosetItem;
  isSelected?: boolean;
  activeFilterStyles?: string[];
  peekOriginals?: boolean;
  wornPreviewUrl?: string;
  showExtendedMeta?: boolean;
  primaryActionLabel?: string;
  onPrimaryClick: (item: ClosetItem) => void;
  onZoomImage?: (target: LightboxImageTarget) => void;
  onFlagItem?: (item: ClosetItem) => void;
}

function formatAddedShort(iso?: string): string {
  if (!iso) return '';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '';
  const d = new Date(ms);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export const GarmentCard: React.FC<GarmentCardProps> = ({
  item,
  isSelected = false,
  activeFilterStyles = [],
  peekOriginals = false,
  wornPreviewUrl,
  showExtendedMeta = false,
  primaryActionLabel,
  onPrimaryClick,
  onFlagItem,
}) => {
  const [imgBroken, setImgBroken] = useState(false);
  const [cardZoom, setCardZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const clampPan = useCallback((px: number, py: number, targetZ: number) => {
    const el = stageRef.current;
    if (!el || targetZ <= 1.01) return { x: 0, y: 0 };
    const maxX = ((targetZ - 1) * el.clientWidth) / 2;
    const maxY = ((targetZ - 1) * el.clientHeight) / 2;
    return {
      x: Math.max(-maxX, Math.min(maxX, px)),
      y: Math.max(-maxY, Math.min(maxY, py)),
    };
  }, []);

  const activeVariantImg = useMemo(() => {
    if (!item.defaultWearVariantId || !item.wearVariants?.length) return '';
    return item.wearVariants.find((v) => v.id === item.defaultWearVariantId)?.imageUrl ?? '';
  }, [item.defaultWearVariantId, item.wearVariants]);

  const displayUrl =
    peekOriginals && item.originalPhotoUrl
      ? item.originalPhotoUrl
      : wornPreviewUrl || activeVariantImg || item.flatLayUrl;
  const showImg = Boolean(displayUrl) && !imgBroken;

  const primaryStyleLabel = useMemo(() => {
    if (!activeFilterStyles.length) return null;
    const itemStyles = inferItemStyles(item);
    if (!itemStyles.length) return null;
    const matched = itemStyles.find((id) => activeFilterStyles.includes(id));
    if (!matched) return null;
    return STYLE_DEFINITIONS.find((s) => s.id === matched)?.label.split('/')[0].trim() ?? null;
  }, [item, activeFilterStyles]);

  const designerLabel = item.designer && item.designer !== 'Unknown' ? item.designer : '';
  const isFlagged = Boolean(item.flagged);
  const flagSummary = useMemo(() => {
    if (!isFlagged) return '';
    const reasons = Array.isArray(item.flagReasons) ? item.flagReasons.join(', ') : '';
    const note = item.flagNote?.trim() ?? '';
    if (reasons && note) return `${reasons}: ${note}`;
    return note || reasons || 'Flagged for review';
  }, [isFlagged, item.flagReasons, item.flagNote]);

  const addedDateLabel = useMemo(() => formatAddedShort(item.createdAt), [item.createdAt]);
  const fabricOrWeightLabel = useMemo(() => {
    const parts: string[] = [];
    if (item.weightNote) parts.push(item.weightNote);
    if (item.fitNote) parts.push(item.fitNote);
    if (parts.length === 0 && item.material && item.material !== 'Unknown') {
      parts.push(item.material);
    }
    return parts.join(' · ');
  }, [item.weightNote, item.fitNote, item.material]);
  const wearVariantsCount = item.wearVariants?.length ?? 0;

  return (
    <article
      id={`card-${item.id}`}
      className={`garment-card ${isSelected ? 'is-selected' : ''}`}
      style={{
        position: 'relative',
        ...(isFlagged && !isSelected ? { borderColor: '#f28b82' } : {}),
      }}
    >
      <div
        ref={stageRef}
        className="garment-card__stage"
        style={{
          padding: 0,
          overflow: 'hidden',
          touchAction: cardZoom > 1.01 ? 'none' : 'pan-y',
          ...(wornPreviewUrl ? { aspectRatio: '3 / 4' } : {}),
        }}
        onPointerDown={(e) => {
          if (cardZoom <= 1.01) return;
          if ((e.target as HTMLElement).closest('button[data-card-action]')) return;
          dragRef.current = {
            active: true,
            moved: false,
            startX: e.clientX,
            startY: e.clientY,
            origX: pan.x,
            origY: pan.y,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dragRef.current.active || cardZoom <= 1.01) return;
          const dx = e.clientX - dragRef.current.startX;
          const dy = e.clientY - dragRef.current.startY;
          if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
            dragRef.current.moved = true;
          }
          if (dragRef.current.moved) {
            setPan(clampPan(dragRef.current.origX + dx, dragRef.current.origY + dy, cardZoom));
          }
        }}
        onPointerUp={(e) => {
          if (!dragRef.current.active) return;
          dragRef.current.active = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
      >
        <button
          type="button"
          onClick={() => {
            if (dragRef.current.moved) {
              dragRef.current.moved = false;
              return;
            }
            if (cardZoom > 1.01) {
              const nextZ = cardZoom < 2.8 ? 3.1 : 1;
              setCardZoom(nextZ);
              setPan((prev) => clampPan(prev.x, prev.y, nextZ));
              return;
            }
            onPrimaryClick(item);
          }}
          aria-label={primaryActionLabel ?? item.name}
          style={{
            position: 'relative',
            width: '100%',
            height: '100%',
            padding: cardZoom > 1.01 ? 0 : 16,
            border: 'none',
            background: 'transparent',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: cardZoom > 1.01 ? 'grab' : 'pointer',
            overflow: 'hidden',
          }}
        >
          {showImg ? (
            <img
              src={displayUrl}
              alt={`${item.name} (${item.color}${designerLabel ? `, ${designerLabel}` : ''})`}
              loading="lazy"
              draggable={false}
              style={
                cardZoom > 1.01
                  ? {
                      position: 'absolute',
                      width: `${cardZoom * 100}%`,
                      height: `${cardZoom * 100}%`,
                      maxWidth: 'none',
                      maxHeight: 'none',
                      left: `calc(50% - ${cardZoom * 50}% + ${pan.x}px)`,
                      top: `calc(50% - ${cardZoom * 50}% + ${pan.y}px)`,
                      objectFit: 'contain',
                      transform: 'none',
                      transition: 'none',
                      pointerEvents: 'none',
                    }
                  : { width: '88%', height: '88%', objectFit: 'contain' }
              }
              onError={() => setImgBroken(true)}
            />
          ) : (
            <GarmentFlatLaySvg
              category={item.category}
              subcategory={item.subcategory}
              colorHex={item.colorHex}
              pattern={item.pattern}
            />
          )}
        </button>

        {isSelected && (
          <span
            style={{
              position: 'absolute',
              top: 10,
              left: 10,
              zIndex: 2,
              padding: '3px 8px',
              borderRadius: 999,
              background: 'var(--accent)',
              color: '#ffffff',
              fontSize: 10.5,
              fontWeight: 700,
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
            }}
          >
            ✓ Selected
          </span>
        )}

        {isFlagged && !isSelected && (
          <span
            style={{
              position: 'absolute',
              top: 10,
              left: 10,
              zIndex: 2,
              padding: '3px 8px',
              borderRadius: 999,
              background: '#fce8e6',
              border: '1px solid #f5c2c0',
              color: '#b3261e',
              fontSize: 10.5,
              fontWeight: 700,
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
            }}
          >
            Flagged
          </span>
        )}

        {!isSelected && !isFlagged && wearVariantsCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: 10,
              left: 10,
              zIndex: 2,
              padding: '2px 7px',
              borderRadius: 999,
              background: 'rgba(232, 240, 254, 0.94)',
              border: '1px solid #aecbfa',
              color: '#185abc',
              fontSize: 10,
              fontWeight: 600,
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
            }}
          >
            +{wearVariantsCount} {wearVariantsCount === 1 ? 'way' : 'ways'}
          </span>
        )}

        {item.favorite && (
          <span
            style={{
              position: 'absolute',
              top: 10,
              right: 10,
              color: 'var(--g-red)',
              pointerEvents: 'none',
            }}
          >
            <Heart size={15} fill="currentColor" />
          </span>
        )}

        {onFlagItem && (
          <button
            type="button"
            data-card-action="true"
            onClick={(e) => {
              e.stopPropagation();
              onFlagItem(item);
            }}
            aria-label={isFlagged ? `Edit flag on ${item.name}` : `Mark ${item.name} as wrong`}
            title={isFlagged ? `Flagged: ${flagSummary}` : 'Mark if wrong item, wrong color, or does not exist'}
            style={{
              position: 'absolute',
              bottom: 10,
              left: 10,
              zIndex: 3,
              height: 28,
              padding: '0 9px',
              borderRadius: 999,
              border: isFlagged ? '1px solid #c5221f' : '1px solid var(--line-strong)',
              background: isFlagged ? '#fce8e6' : 'rgba(255, 255, 255, 0.94)',
              color: isFlagged ? '#c5221f' : '#3c4043',
              fontSize: 11,
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 4,
              boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
              cursor: 'pointer',
            }}
          >
            <Flag size={11.5} fill={isFlagged ? 'currentColor' : 'none'} />
            <span>{isFlagged ? 'Flagged' : 'Wrong?'}</span>
          </button>
        )}

        {showImg && (
          <button
            type="button"
            data-card-action="true"
            onClick={(e) => {
              e.stopPropagation();
              if (cardZoom > 1.01) {
                setCardZoom(1);
                setPan({ x: 0, y: 0 });
              } else {
                setCardZoom(2.3);
                setPan({ x: 0, y: 0 });
              }
            }}
            aria-label={cardZoom > 1.01 ? `Reset zoom on ${item.name}` : `Zoom in on ${item.name}`}
            title={
              cardZoom > 1.01
                ? 'Reset card zoom to 1x'
                : 'Zoom sharp within card (drag to inspect fabric)'
            }
            style={{
              position: 'absolute',
              bottom: 10,
              right: 10,
              zIndex: 3,
              width: cardZoom > 1.01 ? 'auto' : 32,
              padding: cardZoom > 1.01 ? '0 9px' : 0,
              height: 32,
              borderRadius: 999,
              border: cardZoom > 1.01 ? '1px solid #aecbfa' : '1px solid var(--line-strong)',
              background: cardZoom > 1.01 ? '#e8f0fe' : 'rgba(255, 255, 255, 0.94)',
              color: cardZoom > 1.01 ? '#1a73e8' : '#202124',
              fontSize: 11,
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 4,
              boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
              cursor: 'pointer',
            }}
          >
            {cardZoom > 1.01 ? (
              <>
                <RotateCcw size={12} />
                <span>{cardZoom.toFixed(1)}×</span>
              </>
            ) : (
              <Maximize2 size={14} />
            )}
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => onPrimaryClick(item)}
        className="garment-card__body"
        style={{
          width: '100%',
          border: 'none',
          background: 'transparent',
          textAlign: 'left',
          cursor: 'pointer',
        }}
      >
        <div className="garment-card__meta-top">
          <span className="garment-card__designer">{designerLabel || item.subcategory}</span>
          {item.size && item.size !== 'Unknown' && (
            <span className="garment-card__size">{item.size}</span>
          )}
        </div>

        <h3 className="garment-card__name">{item.name}</h3>

        <div className="garment-card__color-row">
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              minWidth: 0,
              maxWidth: '100%',
            }}
          >
            <span className="garment-card__swatch" style={{ background: item.colorHex }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {item.color}
            </span>
          </span>
          {primaryStyleLabel && (
            <span className="garment-card__style-pill">{primaryStyleLabel}</span>
          )}
        </div>

        {showExtendedMeta && (
          <div
            style={{
              marginTop: 5,
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
              fontSize: 11,
              color: 'var(--ink-2)',
              lineHeight: 1.35,
            }}
          >
            {fabricOrWeightLabel && (
              <div
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  fontWeight: item.weightNote || item.fitNote ? 500 : 400,
                }}
              >
                {fabricOrWeightLabel}
              </div>
            )}
            {addedDateLabel && (
              <div style={{ opacity: 0.82 }}>Added {addedDateLabel}</div>
            )}
          </div>
        )}

        {isFlagged && (
          <div
            title={flagSummary}
            style={{
              marginTop: 6,
              padding: '3px 7px',
              borderRadius: 6,
              background: '#fce8e6',
              color: '#b3261e',
              fontSize: 11,
              fontWeight: 600,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            ⚑ {flagSummary}
          </div>
        )}
      </button>
    </article>
  );
};
