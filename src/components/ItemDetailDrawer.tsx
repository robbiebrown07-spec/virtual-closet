import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Flag,
  Heart,
  Maximize2,
  RefreshCw,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type { ClosetItem, ClothingCategory, ClothingPattern } from '../types';
import { fileToOptimizedDataUrl } from '../lib/api';
import {
  classifyItemFamilyAndSub,
  familyAndSubToClothingCategory,
  ITEM_FAMILY_DEFS,
} from '../lib/unified-filters';
import {
  inferItemMicroCategories,
  inferItemStyles,
  MICRO_CATEGORY_DEFINITIONS,
  STYLE_DEFINITIONS,
} from '../lib/style-taxonomy';
import type { LightboxImageTarget } from './ImageLightboxModal';
import { GarmentFlatLaySvg } from './GarmentFlatLaySvg';

const CUSTOM_SUBCATEGORY_VALUE = '__custom__';

const PATTERNS: ClothingPattern[] = [
  'Solid',
  'Stripe',
  'Tartan',
  'Plaid / Check',
  'Heathered / Donegal',
  'Herringbone',
  'Waffle / Textured',
  'Micro-Print',
  'Graphic',
  'Colorblock',
];

interface ItemDetailDrawerProps {
  item: ClosetItem;
  isArchived: boolean;
  onToggleArchive: (id: string) => void;
  onZoomImage: (target: LightboxImageTarget) => void;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onOpenFlagModal?: (item: ClosetItem) => void;
  onUpdate: (
    id: string,
    patch: Partial<ClosetItem> & { newPhotoDataUrl?: string; newLabelPhotoDataUrl?: string },
  ) => Promise<void>;
  onRegenerate: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export const ItemDetailDrawer: React.FC<ItemDetailDrawerProps> = ({
  item,
  isArchived,
  onToggleArchive,
  onZoomImage,
  onClose,
  onPrev,
  onNext,
  onOpenFlagModal,
  onUpdate,
  onRegenerate,
  onDelete,
}) => {
  const [stageMode, setStageMode] = useState<'flatlay' | 'original' | 'label'>('flatlay');
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [imgBroken, setImgBroken] = useState(false);

  const initialClass = classifyItemFamilyAndSub(item);
  const initialFamily =
    ITEM_FAMILY_DEFS.find((f) => f.id === initialClass.familyId) ?? ITEM_FAMILY_DEFS[0];
  const initialIsPreset = initialFamily.subcategories.includes(initialClass.subcategoryLabel);

  const [name, setName] = useState(item.name);
  const [familyId, setFamilyId] = useState<string>(initialFamily.id);
  const [category, setCategory] = useState<ClothingCategory>(item.category);
  const [subcategory, setSubcategory] = useState<string>(
    initialIsPreset ? initialClass.subcategoryLabel : item.subcategory,
  );
  const [customSubMode, setCustomSubMode] = useState<boolean>(!initialIsPreset);
  const [color, setColor] = useState(item.color);
  const [colorHex, setColorHex] = useState(item.colorHex);
  const [pattern, setPattern] = useState<ClothingPattern>(item.pattern);
  const [designer, setDesigner] = useState(item.designer);
  const [size, setSize] = useState(item.size);
  const [material, setMaterial] = useState(item.material);
  const [careNotes, setCareNotes] = useState(item.careNotes ?? '');
  const [notes, setNotes] = useState(item.notes ?? '');
  const [customStyles, setCustomStyles] = useState<string[]>(item.customStyles ?? []);
  const [styleEditorOpen, setStyleEditorOpen] = useState(false);

  const detectedStyles = inferItemStyles({ ...item, name, category, subcategory, color, colorHex, pattern, designer, material, notes, customStyles });
  const detectedMicros = inferItemMicroCategories({ ...item, name, category, subcategory, color, colorHex, pattern, designer, material, notes });

  const photoInputRef = useRef<HTMLInputElement>(null);
  const labelInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft' && onPrev) onPrev();
      if (e.key === 'ArrowRight' && onNext) onNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, onPrev, onNext]);

  const handleSaveFields = async () => {
    setBusyMsg('Saving...');
    try {
      await onUpdate(item.id, {
        name,
        category,
        subcategory,
        color,
        colorHex,
        pattern,
        designer,
        size,
        material,
        careNotes: careNotes || undefined,
        notes: notes || undefined,
        customStyles,
      });
    } finally {
      setBusyMsg(null);
    }
  };

  const handleReplacePhoto = async (file: File) => {
    setBusyMsg('Generating wrinkle-free #FFFFFF flat-lay...');
    try {
      const dataUrl = await fileToOptimizedDataUrl(file);
      await onUpdate(item.id, { newPhotoDataUrl: dataUrl });
      setStageMode('flatlay');
      setImgBroken(false);
    } finally {
      setBusyMsg(null);
    }
  };

  const handleAddLabelPhoto = async (file: File) => {
    setBusyMsg('Reading neck/care label for Designer, Size & Material...');
    try {
      const dataUrl = await fileToOptimizedDataUrl(file);
      await onUpdate(item.id, { newLabelPhotoDataUrl: dataUrl });
      setStageMode('label');
    } finally {
      setBusyMsg(null);
    }
  };

  const activeImgUrl =
    stageMode === 'original' && item.originalPhotoUrl
      ? item.originalPhotoUrl
      : stageMode === 'label' && item.labelPhotoUrl
        ? item.labelPhotoUrl
        : item.flatLayUrl;

  const openZoom = () => {
    if (!activeImgUrl || imgBroken) return;
    const modeLabel =
      stageMode === 'original' ? 'Original Photo' : stageMode === 'label' ? 'Label Tag' : 'Studio Flat-Lay';
    onZoomImage({
      src: activeImgUrl,
      title: name || item.name,
      subtitle: `${designer !== 'Unknown' ? `${designer} · ` : ''}${color} · ${modeLabel}`,
    });
  };

  return (
    <div
      className="sheet-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="detail-sheet" role="dialog" aria-modal="true" aria-label={item.name}>
        <div className="detail-sheet__header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="btn btn--sm"
              style={{ width: 34, padding: 0 }}
              onClick={onPrev}
              disabled={!onPrev}
              title="Previous item (←)"
              aria-label="Previous item"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              className="btn btn--sm"
              style={{ width: 34, padding: 0 }}
              onClick={onNext}
              disabled={!onNext}
              title="Next item (→)"
              aria-label="Next item"
            >
              <ChevronRight size={16} />
            </button>
            <span style={{ fontSize: 12.5, color: 'var(--ink-2)', marginLeft: 4 }}>
              {isArchived
                ? 'Archived / Donate'
                : item.isSample
                  ? 'Sample'
                  : item.source === 'gmail-approved'
                    ? 'Gmail Verified'
                    : 'Closet Item'}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {onOpenFlagModal && (
              <button
                id="btn-detail-flag"
                type="button"
                className="btn btn--sm"
                onClick={() => onOpenFlagModal(item)}
                title={item.flagged ? 'Edit flagged issue' : 'Flag incorrect item'}
                aria-label={item.flagged ? 'Edit flagged issue' : 'Flag incorrect item'}
                style={
                  item.flagged
                    ? { background: '#fce8e6', borderColor: '#f5c2c0', color: '#c5221f' }
                    : undefined
                }
              >
                <Flag
                  size={14}
                  fill={item.flagged ? '#c5221f' : 'none'}
                  color={item.flagged ? '#c5221f' : 'currentColor'}
                />
                <span>{item.flagged ? 'Flagged' : 'Flag'}</span>
              </button>
            )}
            <button
              type="button"
              className="btn btn--sm"
              onClick={() => void onUpdate(item.id, { favorite: !item.favorite })}
              title="Favorite item"
              aria-label="Favorite item"
            >
              <Heart
                size={15}
                fill={item.favorite ? '#ea4335' : 'none'}
                color={item.favorite ? '#ea4335' : 'currentColor'}
              />
            </button>
            <button
              id="btn-close-detail"
              type="button"
              className="btn btn--sm"
              style={{ width: 34, padding: 0 }}
              onClick={onClose}
              aria-label="Close detail sheet"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {item.flagged && (
          <div
            style={{
              margin: '12px 16px 0',
              padding: '10px 12px',
              borderRadius: 12,
              background: '#fce8e6',
              border: '1px solid #f5c2c0',
              color: '#b3261e',
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ minWidth: 0, flex: '1 1 180px', fontSize: 12.5, lineHeight: 1.45 }}>
              <div style={{ fontWeight: 700 }}>
                ⚑ Flagged Issue
                {Array.isArray(item.flagReasons) && item.flagReasons.length > 0
                  ? ` · ${item.flagReasons.join(', ')}`
                  : ''}
              </div>
              {item.flagNote && <div style={{ marginTop: 2 }}>“{item.flagNote}”</div>}
            </div>
            <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
              {onOpenFlagModal && (
                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={() => onOpenFlagModal(item)}
                >
                  Edit
                </button>
              )}
              <button
                type="button"
                className="btn btn--sm"
                style={{ color: '#137333', borderColor: '#ceead6', background: '#ffffff' }}
                onClick={() =>
                  void onUpdate(item.id, {
                    flagged: false,
                    flagReasons: [],
                    flagNote: '',
                    flaggedAt: '',
                  })
                }
              >
                <Check size={13} />
                <span>Fixed</span>
              </button>
            </div>
          </div>
        )}

        <div className="detail-sheet__stage" style={{ position: 'relative' }}>
          {activeImgUrl && !imgBroken ? (
            <>
              <img
                src={activeImgUrl}
                alt={`${item.name} — ${stageMode} view`}
                onClick={openZoom}
                style={{ cursor: 'zoom-in' }}
                title="Tap to expand & zoom"
                onError={() => setImgBroken(true)}
              />
              <button
                type="button"
                onClick={openZoom}
                className="btn btn--sm"
                style={{
                  position: 'absolute',
                  top: 12,
                  right: 12,
                  background: 'rgba(255,255,255,0.94)',
                  color: '#202124',
                  borderColor: '#dadce0',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.08)',
                }}
              >
                <Maximize2 size={13} />
                <span>Expand &amp; Zoom</span>
              </button>
            </>
          ) : (
            <div style={{ width: 220, height: 220 }}>
              <GarmentFlatLaySvg
                category={category}
                subcategory={subcategory}
                colorHex={colorHex}
                pattern={pattern}
              />
            </div>
          )}

          <div className="detail-sheet__stage-controls">
            <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`btn btn--sm ${stageMode === 'flatlay' ? 'btn--primary' : ''}`}
                onClick={() => {
                  setImgBroken(false);
                  setStageMode('flatlay');
                }}
              >
                Flat-Lay
              </button>
              {item.originalPhotoUrl && (
                <button
                  type="button"
                  className={`btn btn--sm ${stageMode === 'original' ? 'btn--primary' : ''}`}
                  onClick={() => {
                    setImgBroken(false);
                    setStageMode('original');
                  }}
                >
                  Original Photo
                </button>
              )}
              {item.labelPhotoUrl && (
                <button
                  type="button"
                  className={`btn btn--sm ${stageMode === 'label' ? 'btn--primary' : ''}`}
                  onClick={() => {
                    setImgBroken(false);
                    setStageMode('label');
                  }}
                >
                  Label Tag
                </button>
              )}
            </div>

            <div style={{ display: 'inline-flex', gap: 6 }}>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleReplacePhoto(f);
                  e.currentTarget.value = '';
                }}
              />
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => photoInputRef.current?.click()}
                title="Upload or shoot garment photo for #FFFFFF flat-lay"
              >
                <Camera size={14} />
                {item.flatLayUrl ? 'New Photo' : 'Add Photo'}
              </button>

              <input
                ref={labelInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleAddLabelPhoto(f);
                  e.currentTarget.value = '';
                }}
              />
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => labelInputRef.current?.click()}
                title="Snap neck/care tag to auto-fill Designer, Size & Material"
              >
                <Tag size={14} />
                Scan Tag
              </button>
            </div>
          </div>
        </div>

        <div className="detail-sheet__body">
          {busyMsg && (
            <div className="notice-banner" style={{ marginBottom: 0 }}>
              <span className="notice-banner__text">
                <RefreshCw size={15} />
                {busyMsg}
              </span>
            </div>
          )}

          <div className="form-field">
            <label htmlFor="edit-name">Item Title</label>
            <input
              id="edit-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => void handleSaveFields()}
            />
          </div>

          <div className="field-grid">
            {(() => {
              const activeFamily =
                ITEM_FAMILY_DEFS.find((f) => f.id === familyId) ?? ITEM_FAMILY_DEFS[0];
              const subSelectValue =
                !customSubMode && activeFamily.subcategories.includes(subcategory)
                  ? subcategory
                  : CUSTOM_SUBCATEGORY_VALUE;
              return (
                <>
                  <div className="form-field">
                    <label htmlFor="edit-category">Category</label>
                    <select
                      id="edit-category"
                      value={activeFamily.id}
                      onChange={(e) => {
                        const nextFam =
                          ITEM_FAMILY_DEFS.find((f) => f.id === e.target.value) ??
                          ITEM_FAMILY_DEFS[0];
                        const nextSub = nextFam.subcategories.includes(subcategory)
                          ? subcategory
                          : nextFam.subcategories[0];
                        const nextCat = familyAndSubToClothingCategory(nextFam.id, nextSub);
                        setFamilyId(nextFam.id);
                        setSubcategory(nextSub);
                        setCustomSubMode(false);
                        setCategory(nextCat);
                        void onUpdate(item.id, { category: nextCat, subcategory: nextSub });
                      }}
                    >
                      {ITEM_FAMILY_DEFS.map((fam) => (
                        <option key={fam.id} value={fam.id}>
                          {fam.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-field">
                    <label htmlFor="edit-subcat">Subcategory</label>
                    <select
                      id="edit-subcat"
                      value={subSelectValue}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === CUSTOM_SUBCATEGORY_VALUE) {
                          setCustomSubMode(true);
                          return;
                        }
                        const nextCat = familyAndSubToClothingCategory(activeFamily.id, val);
                        setCustomSubMode(false);
                        setSubcategory(val);
                        setCategory(nextCat);
                        void onUpdate(item.id, { category: nextCat, subcategory: val });
                      }}
                    >
                      {activeFamily.subcategories.map((subOpt) => (
                        <option key={subOpt} value={subOpt}>
                          {subOpt}
                        </option>
                      ))}
                      <option value={CUSTOM_SUBCATEGORY_VALUE}>Custom…</option>
                    </select>
                    {customSubMode && (
                      <input
                        id="edit-subcat-custom"
                        style={{ marginTop: 6 }}
                        value={subcategory}
                        placeholder="Type custom subcategory"
                        onChange={(e) => setSubcategory(e.target.value)}
                        onBlur={() => {
                          const trimmed = subcategory.trim();
                          if (!trimmed) return;
                          const nextCat = familyAndSubToClothingCategory(activeFamily.id, trimmed);
                          setCategory(nextCat);
                          void onUpdate(item.id, { category: nextCat, subcategory: trimmed });
                        }}
                      />
                    )}
                  </div>
                </>
              );
            })()}

            <div className="form-field">
              <label htmlFor="edit-color">Color &amp; Swatch</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="color"
                  aria-label="Swatch hex color"
                  value={/^#[0-9a-fA-F]{6}$/.test(colorHex) ? colorHex : '#2a4365'}
                  onChange={(e) => setColorHex(e.target.value)}
                  onBlur={() => void handleSaveFields()}
                  style={{ width: 44, padding: 3, cursor: 'pointer' }}
                />
                <input
                  id="edit-color"
                  style={{ flex: 1 }}
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  onBlur={() => void handleSaveFields()}
                />
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="edit-pattern">Pattern</label>
              <select
                id="edit-pattern"
                value={pattern}
                onChange={(e) => {
                  const next = e.target.value as ClothingPattern;
                  setPattern(next);
                  void onUpdate(item.id, { pattern: next });
                }}
              >
                {PATTERNS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="edit-designer">Designer / Brand</label>
              <input
                id="edit-designer"
                value={designer}
                placeholder="Unknown"
                onChange={(e) => setDesigner(e.target.value)}
                onBlur={() => void handleSaveFields()}
              />
            </div>

            <div className="form-field">
              <label htmlFor="edit-size">Size</label>
              <input
                id="edit-size"
                value={size}
                placeholder="e.g. M, L, 32x32, 10.5"
                onChange={(e) => setSize(e.target.value)}
                onBlur={() => void handleSaveFields()}
              />
            </div>
          </div>

          <div className="field-grid">
            <div className="form-field">
              <label htmlFor="edit-material">Material / Fabric</label>
              <input
                id="edit-material"
                value={material}
                placeholder="e.g. 100% Supima Cotton, Merino Wool"
                onChange={(e) => setMaterial(e.target.value)}
                onBlur={() => void handleSaveFields()}
              />
            </div>

            <div className="form-field">
              <label htmlFor="edit-care">Care / Wash Tag</label>
              <input
                id="edit-care"
                value={careNotes}
                placeholder="e.g. Machine wash cold, Dry clean"
                onChange={(e) => setCareNotes(e.target.value)}
                onBlur={() => void handleSaveFields()}
              />
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="edit-notes">Styling &amp; Fit Notes</label>
            <textarea
              id="edit-notes"
              rows={2}
              value={notes}
              placeholder="Fit notes, tailoring, or future outfit pairing ideas..."
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() => void handleSaveFields()}
            />
          </div>

          <div
            style={{
              padding: '12px 14px',
              borderRadius: 14,
              background: 'var(--bg-band)',
              border: '1px solid var(--line)',
              display: 'grid',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--ink-2)' }}>
                Styles &amp; Motifs
              </span>
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => setStyleEditorOpen((v) => !v)}
              >
                <Tag size={12} />
                <span>{styleEditorOpen ? 'Done' : 'Customize Styles'}</span>
              </button>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {detectedStyles.map((sid) => {
                const def = STYLE_DEFINITIONS.find((s) => s.id === sid);
                return def ? (
                  <span key={sid} className="color-chip is-active" style={{ cursor: 'default' }}>
                    <span>{def.label}</span>
                  </span>
                ) : null;
              })}
              {detectedMicros.map((mid) => {
                const def = MICRO_CATEGORY_DEFINITIONS.find((m) => m.id === mid);
                return def ? (
                  <span key={mid} className="color-chip" style={{ cursor: 'default' }}>
                    <span>{def.label}</span>
                  </span>
                ) : null;
              })}
            </div>

            {styleEditorOpen && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, paddingTop: 6, borderTop: '1px solid var(--line)' }}>
                {STYLE_DEFINITIONS.map((s) => {
                  const isCustom = customStyles.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      className={`color-chip ${isCustom ? 'is-active' : ''}`}
                      onClick={() => {
                        const next = isCustom
                          ? customStyles.filter((x) => x !== s.id)
                          : [...customStyles, s.id];
                        setCustomStyles(next);
                        void onUpdate(item.id, { customStyles: next });
                      }}
                    >
                      <span>{isCustom ? '✓ ' : '+ '}{s.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {(item.retailer || item.orderNumber || item.purchasePrice !== undefined) && (
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 14,
                background: 'var(--surface-subtle)',
                border: '1px solid var(--line)',
                fontSize: 13,
                display: 'flex',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <div>
                <strong>Purchase Receipt:</strong> {item.retailer ?? item.designer}
                {item.orderNumber ? ` · Order #${item.orderNumber}` : ''}
                {item.purchaseDate ? ` · ${item.purchaseDate}` : ''}
              </div>
              {item.purchasePrice !== undefined && (
                <strong className="priv-val">${item.purchasePrice.toFixed(2)}</strong>
              )}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', paddingTop: 6 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => onToggleArchive(item.id)}
              >
                <Archive size={14} />
                {isArchived ? 'Restore to Closet' : 'Archive / Donate'}
              </button>

              {item.originalPhotoUrl && (
                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={async () => {
                    setBusyMsg('Re-pressing studio flat-lay...');
                    try {
                      await onRegenerate(item.id);
                    } finally {
                      setBusyMsg(null);
                    }
                  }}
                >
                  <RefreshCw size={14} />
                  Re-Press Flat-Lay
                </button>
              )}
            </div>

            {!item.isSample && (
              <button
                type="button"
                className="btn btn--sm btn--danger-soft"
                onClick={async () => {
                  await onDelete(item.id);
                  onClose();
                }}
              >
                <Trash2 size={14} />
                Remove
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};
