import React, { useMemo, useState } from 'react';
import { Flag, Heart, Maximize2 } from 'lucide-react';
import type { ClosetItem } from '../types';
import { inferItemStyles, STYLE_DEFINITIONS } from '../lib/style-taxonomy';
import type { LightboxImageTarget } from './ImageLightboxModal';
import { GarmentFlatLaySvg } from './GarmentFlatLaySvg';

interface GarmentCardProps {
  item: ClosetItem;
  isSelected?: boolean;
  activeFilterStyles?: string[];
  peekOriginals?: boolean;
  showExtendedMeta?: boolean;
  primaryActionLabel?: string;
  onPrimaryClick: (item: ClosetItem) => void;
  onZoomImage: (target: LightboxImageTarget) => void;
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
  showExtendedMeta = false,
  primaryActionLabel,
  onPrimaryClick,
  onZoomImage,
  onFlagItem,
}) => {
  const [imgBroken, setImgBroken] = useState(false);

  const activeVariantImg = useMemo(() => {
    if (!item.defaultWearVariantId || !item.wearVariants?.length) return '';
    return item.wearVariants.find((v) => v.id === item.defaultWearVariantId)?.imageUrl ?? '';
  }, [item.defaultWearVariantId, item.wearVariants]);

  const displayUrl =
    peekOriginals && item.originalPhotoUrl
      ? item.originalPhotoUrl
      : activeVariantImg || item.flatLayUrl;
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
      <div className="garment-card__stage" style={{ padding: 0 }}>
        <button
          type="button"
          onClick={() => onPrimaryClick(item)}
          aria-label={primaryActionLabel ?? item.name}
          style={{
            width: '100%',
            height: '100%',
            padding: 16,
            border: 'none',
            background: 'transparent',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          {showImg ? (
            <img
              src={displayUrl}
              alt={`${item.name} (${item.color}${designerLabel ? `, ${designerLabel}` : ''})`}
              loading="lazy"
              style={{ width: '88%', height: '88%', objectFit: 'contain' }}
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
            onClick={(e) => {
              e.stopPropagation();
              onFlagItem(item);
            }}
            aria-label={isFlagged ? `Edit flag on ${item.name}` : `Flag issue with ${item.name}`}
            title={isFlagged ? `Flagged: ${flagSummary}` : 'Flag incorrect item'}
            style={{
              position: 'absolute',
              bottom: 10,
              left: 10,
              width: 32,
              height: 32,
              borderRadius: '50%',
              border: isFlagged ? '1px solid #c5221f' : '1px solid var(--line-strong)',
              background: isFlagged ? '#fce8e6' : 'rgba(255, 255, 255, 0.94)',
              color: isFlagged ? '#c5221f' : '#5f6368',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
              cursor: 'pointer',
            }}
          >
            <Flag size={13} fill={isFlagged ? 'currentColor' : 'none'} />
          </button>
        )}

        {showImg && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onZoomImage({
                src: displayUrl,
                title: item.name,
                subtitle: `${designerLabel ? `${designerLabel} · ` : ''}${item.color}`,
              });
            }}
            aria-label={`Expand ${item.name}`}
            title="Expand & zoom"
            style={{
              position: 'absolute',
              bottom: 10,
              right: 10,
              width: 32,
              height: 32,
              borderRadius: '50%',
              border: '1px solid var(--line-strong)',
              background: 'rgba(255, 255, 255, 0.94)',
              color: '#202124',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
              cursor: 'pointer',
            }}
          >
            <Maximize2 size={14} />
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
