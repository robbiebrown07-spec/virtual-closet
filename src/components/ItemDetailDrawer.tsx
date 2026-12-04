import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Heart,
  Layers,
  Maximize2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Tag,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  ClosetItem,
  ClothingCategory,
  ClothingPattern,
  ItemPromptEditEntry,
  ItemWearVariant,
} from '../types';
import { fileToOptimizedDataUrl } from '../lib/api';
import {
  fetchItemWornIndex,
  generateItemWearVariant,
  getItemWearPresets,
  promptEditClosetItem,
  publicTryOnAssetUrl,
  type StarterOutfitEntry,
} from '../lib/live-gemini';
import {
  classifyItemFamilyAndSub,
  COLOR_FAMILY_DEFS,
  COLOR_SHADE_DEFS,
  familyAndSubToClothingCategory,
  inferItemColorFamilies,
  inferItemColorShades,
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
import { InlineZoomStage } from './InlineZoomStage';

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

const QUICK_EDIT_PROMPTS = [
  'This is thinner / lightweight',
  'More slim-fitting',
  'Relaxed / slightly looser fit',
  'Cropped length',
  'Slightly darker shade',
];

function formatFullTimestamp(iso?: string): string {
  if (!iso) return 'Unknown date';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

interface ItemDetailDrawerProps {
  item: ClosetItem;
  isArchived: boolean;
  onToggleArchive: (id: string) => void;
  onZoomImage?: (target: LightboxImageTarget) => void;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onOpenFlagModal?: (item: ClosetItem) => void;
  onTryOnWithStyle?: (item: ClosetItem, styleId?: string) => void;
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
  onClose,
  onPrev,
  onNext,
  onOpenFlagModal,
  onTryOnWithStyle,
  onUpdate,
  onRegenerate,
  onDelete,
}) => {
  const [stageMode, setStageMode] = useState<string>(item.defaultWearVariantId || 'flatlay');
  const [stageZoom, setStageZoom] = useState<number>(1);
  const [wornEntry, setWornEntry] = useState<StarterOutfitEntry | null>(null);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [imgBroken, setImgBroken] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fetchItemWornIndex().then((idx) => {
      if (!cancelled) setWornEntry(idx.get(item.id) ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [item.id]);

  // Prompt-an-edit state
  const [editPromptText, setEditPromptText] = useState('');
  // Custom way-to-wear state
  const [customWearText, setCustomWearText] = useState('');
  const [generatingWearId, setGeneratingWearId] = useState<string | null>(null);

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
  const [fitNote, setFitNote] = useState(item.fitNote ?? '');
  const [weightNote, setWeightNote] = useState(item.weightNote ?? '');
  const [careNotes, setCareNotes] = useState(item.careNotes ?? '');
  const [notes, setNotes] = useState(item.notes ?? '');
  const [customStyles, setCustomStyles] = useState<string[]>(item.customStyles ?? []);
  const [styleEditorOpen, setStyleEditorOpen] = useState(false);

  // Sync local form fields if user navigates Prev / Next item!
  useEffect(() => {
    const cls = classifyItemFamilyAndSub(item);
    const fam = ITEM_FAMILY_DEFS.find((f) => f.id === cls.familyId) ?? ITEM_FAMILY_DEFS[0];
    const isPre = fam.subcategories.includes(cls.subcategoryLabel);
    setName(item.name);
    setFamilyId(fam.id);
    setCategory(item.category);
    setSubcategory(isPre ? cls.subcategoryLabel : item.subcategory);
    setCustomSubMode(!isPre);
    setColor(item.color);
    setColorHex(item.colorHex);
    setPattern(item.pattern);
    setDesigner(item.designer);
    setSize(item.size);
    setMaterial(item.material);
    setFitNote(item.fitNote ?? '');
    setWeightNote(item.weightNote ?? '');
    setCareNotes(item.careNotes ?? '');
    setNotes(item.notes ?? '');
    setCustomStyles(item.customStyles ?? []);
    setStageMode(item.defaultWearVariantId || 'flatlay');
    setStageZoom(1);
    setImgBroken(false);
    setToastMsg(null);
  }, [item.id]);

  const wearPresets = useMemo(() => getItemWearPresets(item, item.owner), [item]);
  const savedVariants = item.wearVariants ?? [];
  const editHistory = item.editHistory ?? [];

  const detectedStyles = inferItemStyles({
    ...item,
    name,
    category,
    subcategory,
    color,
    colorHex,
    pattern,
    designer,
    material,
    notes,
    customStyles,
  });
  const detectedMicros = inferItemMicroCategories({
    ...item,
    name,
    category,
    subcategory,
    color,
    colorHex,
    pattern,
    designer,
    material,
    notes,
  });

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
        fitNote: fitNote.trim() || undefined,
        weightNote: weightNote.trim() || undefined,
        careNotes: careNotes || undefined,
        notes: notes || undefined,
        customStyles,
      });
    } finally {
      setBusyMsg(null);
    }
  };

  const handlePromptEditSubmit = async (promptToRun: string) => {
    const clean = promptToRun.trim();
    if (!clean) return;
    setBusyMsg(`Applying edit: "${clean}"...`);
    setToastMsg(null);
    try {
      const prevSnap: ItemPromptEditEntry['previousSnapshot'] = {
        name: item.name,
        category: item.category,
        subcategory: item.subcategory,
        color: item.color,
        colorHex: item.colorHex,
        pattern: item.pattern,
        designer: item.designer,
        size: item.size,
        material: item.material,
        season: item.season,
        formality: item.formality,
        fitNote: item.fitNote,
        weightNote: item.weightNote,
        careNotes: item.careNotes,
        notes: item.notes,
        flatLayUrl: item.flatLayUrl,
      };

      const res = await promptEditClosetItem({ item, prompt: clean });
      const p = res.patch;

      if (p.name !== undefined) setName(p.name);
      if (p.category !== undefined) setCategory(p.category);
      if (p.subcategory !== undefined) setSubcategory(p.subcategory);
      if (p.color !== undefined) setColor(p.color);
      if (p.colorHex !== undefined) setColorHex(p.colorHex);
      if (p.pattern !== undefined) setPattern(p.pattern);
      if (p.designer !== undefined) setDesigner(p.designer);
      if (p.size !== undefined) setSize(p.size);
      if (p.material !== undefined) setMaterial(p.material);
      if (p.fitNote !== undefined) setFitNote(p.fitNote);
      if (p.weightNote !== undefined) setWeightNote(p.weightNote);
      if (p.careNotes !== undefined) setCareNotes(p.careNotes);
      if (p.notes !== undefined) setNotes(p.notes);

      const newEntry: ItemPromptEditEntry = {
        id: `edit-${Date.now()}`,
        prompt: clean,
        summary: res.summary,
        createdAt: new Date().toISOString(),
        previousSnapshot: prevSnap,
      };

      await onUpdate(item.id, {
        ...p,
        editHistory: [newEntry, ...editHistory].slice(0, 12),
      });
      setEditPromptText('');
      if (res.visualUpdated) {
        setStageMode('flatlay');
        setImgBroken(false);
      }
      setToastMsg(res.summary);
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : 'Could not apply edit');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleUndoPromptEdit = async (entry: ItemPromptEditEntry) => {
    if (!entry.previousSnapshot) return;
    const snap = entry.previousSnapshot;
    setBusyMsg('Undoing edit...');
    try {
      const nextHist = editHistory.filter((e) => e.id !== entry.id);
      await onUpdate(item.id, {
        ...snap,
        editHistory: nextHist,
      });
      if (snap.name !== undefined) setName(snap.name);
      if (snap.color !== undefined) setColor(snap.color);
      if (snap.colorHex !== undefined) setColorHex(snap.colorHex);
      if (snap.designer !== undefined) setDesigner(snap.designer);
      if (snap.size !== undefined) setSize(snap.size);
      if (snap.material !== undefined) setMaterial(snap.material);
      setFitNote(snap.fitNote ?? '');
      setWeightNote(snap.weightNote ?? '');
      setCareNotes(snap.careNotes ?? '');
      setNotes(snap.notes ?? '');
      setToastMsg(`Reverted "${entry.prompt}".`);
    } finally {
      setBusyMsg(null);
    }
  };

  const handleGenerateWearOption = async (label: string, prompt: string, presetId?: string) => {
    const cleanLabel = label.trim();
    if (!cleanLabel) return;
    const targetId =
      presetId ||
      cleanLabel
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') ||
      `style-${Date.now()}`;

    setGeneratingWearId(targetId);
    setBusyMsg(`Generating "${cleanLabel}" way to wear...`);
    setToastMsg(null);
    try {
      const { variant, imageGenerated, quotaNotice } = await generateItemWearVariant({
        item,
        label: cleanLabel,
        prompt: prompt.trim() || `worn with ${cleanLabel.toLowerCase()}`,
        variantId: targetId,
      });
      const existingOthers = savedVariants.filter((v) => v.id !== variant.id);
      const nextVariants: ItemWearVariant[] = [variant, ...existingOthers];
      await onUpdate(item.id, {
        wearVariants: nextVariants,
        defaultWearVariantId: variant.imageUrl ? variant.id : item.defaultWearVariantId,
      });
      if (variant.imageUrl) {
        setStageMode(variant.id);
        setImgBroken(false);
      }
      setCustomWearText('');
      setToastMsg(
        imageGenerated
          ? `Saved "${cleanLabel}" alternative photo & try-on style!`
          : `Saved "${cleanLabel}" styling option for Virtual Try-On${quotaNotice ? ` (${quotaNotice})` : ''}`,
      );
    } finally {
      setGeneratingWearId(null);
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

  const activeCustomVariant = savedVariants.find((v) => v.id === stageMode);
  const wornImgUrl = wornEntry ? publicTryOnAssetUrl(wornEntry.imageUrl) : '';
  const activeImgUrl =
    stageMode === 'worn' && wornImgUrl
      ? wornImgUrl
      : stageMode === 'original' && item.originalPhotoUrl
        ? item.originalPhotoUrl
        : stageMode === 'label' && item.labelPhotoUrl
          ? item.labelPhotoUrl
          : activeCustomVariant?.imageUrl
            ? activeCustomVariant.imageUrl
            : item.flatLayUrl;

  const stepStageZoom = () => {
    setStageZoom((prev) => (prev < 1.9 ? 2.3 : prev < 3.1 ? 3.3 : 1));
  };

  const sourceLabel =
    item.source === 'gmail-approved'
      ? 'Gmail Receipt'
      : item.source === 'manual'
        ? 'Manual Entry'
        : item.isSample
          ? 'Sample'
          : 'Photo Studio';

  const wasEditedAfterAdd =
    Boolean(item.updatedAt && item.createdAt) &&
    Math.abs(Date.parse(item.updatedAt) - Date.parse(item.createdAt)) > 60_000;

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
              {isArchived ? 'Archived / Donate' : sourceLabel}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {onTryOnWithStyle && (
              <button
                type="button"
                className="btn btn--sm btn--primary"
                onClick={() => {
                  const chosenStyle =
                    activeCustomVariant?.id ||
                    (stageMode !== 'flatlay' && stageMode !== 'original' && stageMode !== 'label'
                      ? stageMode
                      : undefined);
                  onTryOnWithStyle(item, chosenStyle);
                  onClose();
                }}
                title="Try this item on your studio avatar"
              >
                <Sparkles size={13} />
                <span>Try On</span>
              </button>
            )}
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

        {/* Provenance Bar: Added Date, Last Edited, Source & Quick Badges */}
        <div
          style={{
            padding: '8px 16px',
            background: 'var(--bg-band)',
            borderBottom: '1px solid var(--line)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            fontSize: 12,
            color: 'var(--ink-2)',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Clock size={13} />
            <span>
              Added <strong style={{ color: 'var(--ink)' }}>{formatFullTimestamp(item.createdAt)}</strong>
              {wasEditedAfterAdd ? ` · Updated ${formatFullTimestamp(item.updatedAt)}` : ''}
            </span>
          </span>
          <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
            {weightNote && (
              <span
                style={{
                  padding: '1px 8px',
                  borderRadius: 999,
                  background: 'var(--surface)',
                  border: '1px solid var(--line)',
                  color: 'var(--ink)',
                  fontWeight: 500,
                }}
              >
                {weightNote}
              </span>
            )}
            {fitNote && (
              <span
                style={{
                  padding: '1px 8px',
                  borderRadius: 999,
                  background: 'var(--surface)',
                  border: '1px solid var(--line)',
                  color: 'var(--ink)',
                  fontWeight: 500,
                }}
              >
                {fitNote}
              </span>
            )}
          </span>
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
            <InlineZoomStage
              key={`${item.id}-${stageMode}`}
              src={activeImgUrl}
              alt={`${item.name} — ${stageMode} view`}
              aspectRatio="1 / 1"
              minHeight={280}
              maxHeight="350px"
              zoom={stageZoom}
              onChangeZoom={setStageZoom}
              onError={() => setImgBroken(true)}
            >
              <button
                id="btn-detail-inline-zoom"
                type="button"
                data-no-stage-drag="true"
                onClick={(e) => {
                  e.stopPropagation();
                  stepStageZoom();
                }}
                className="btn btn--sm"
                style={{
                  position: 'absolute',
                  top: 12,
                  right: 12,
                  zIndex: 6,
                  background: stageZoom > 1.01 ? '#e8f0fe' : 'rgba(255,255,255,0.94)',
                  color: stageZoom > 1.01 ? '#1a73e8' : '#202124',
                  borderColor: stageZoom > 1.01 ? '#aecbfa' : '#dadce0',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.08)',
                }}
                title="Zoom sharp within this drawer (drag to pan)"
              >
                <Maximize2 size={13} />
                <span>{stageZoom > 1.01 ? `Zoom ${stageZoom.toFixed(1)}×` : 'Zoom'}</span>
              </button>
            </InlineZoomStage>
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
                  setStageZoom(1);
                  setStageMode('flatlay');
                  if (item.defaultWearVariantId) {
                    void onUpdate(item.id, { defaultWearVariantId: '' });
                  }
                }}
              >
                Standard Flat-Lay
              </button>
              {wornImgUrl && (
                <button
                  id="btn-detail-stage-worn"
                  type="button"
                  className={`btn btn--sm ${stageMode === 'worn' ? 'btn--primary' : ''}`}
                  onClick={() => {
                    setImgBroken(false);
                    setStageZoom(1);
                    setStageMode('worn');
                  }}
                >
                  Worn on Avatar
                </button>
              )}
              {savedVariants
                .filter((v) => Boolean(v.imageUrl))
                .map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    className={`btn btn--sm ${stageMode === v.id ? 'btn--primary' : ''}`}
                    onClick={() => {
                      setImgBroken(false);
                      setStageMode(v.id);
                      void onUpdate(item.id, { defaultWearVariantId: v.id });
                    }}
                  >
                    {v.label}
                  </button>
                ))}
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

          {toastMsg && !busyMsg && (
            <div
              style={{
                padding: '9px 12px',
                borderRadius: 12,
                background: 'var(--accent-soft)',
                border: '1px solid var(--accent)',
                color: 'var(--ink)',
                fontSize: 12.5,
                fontWeight: 500,
              }}
            >
              ✓ {toastMsg}
            </div>
          )}

          {/* 1. AI PROMPT-AN-EDIT BOX */}
          <div
            id="prompt-edit-item-box"
            style={{
              padding: '12px 14px',
              borderRadius: 16,
              background: 'var(--bg-band)',
              border: '1px solid var(--line)',
              display: 'flex',
              flexDirection: 'column',
              minWidth: 0,
              gap: 9,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 12,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: 'var(--accent)',
                }}
              >
                <Wand2 size={13} />
                <span>Prompt an Edit to This Item</span>
              </span>
              <span style={{ fontSize: 11.5, color: 'var(--ink-2)' }}>Saves automatically</span>
            </div>

            <form
              id="prompt-edit-item-form"
              onSubmit={(e) => {
                e.preventDefault();
                void handlePromptEditSubmit(editPromptText);
              }}
              style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
            >
              <input
                id="input-prompt-edit-item"
                type="text"
                value={editPromptText}
                onChange={(e) => setEditPromptText(e.target.value)}
                placeholder="e.g., This is thinner merino, slimmer fit, darker brown..."
                disabled={Boolean(busyMsg)}
                style={{
                  flex: '1 1 200px',
                  minWidth: 0,
                  height: 36,
                  padding: '0 12px',
                  borderRadius: 999,
                  border: '1px solid var(--line-strong)',
                  background: 'var(--surface)',
                  fontSize: 13,
                }}
              />
              <button
                id="btn-apply-prompt-edit"
                type="submit"
                className="btn btn--sm btn--primary"
                disabled={!editPromptText.trim() || Boolean(busyMsg)}
                style={{ height: 36, padding: '0 14px' }}
              >
                <Sparkles size={13} />
                <span>Apply Edit</span>
              </button>
            </form>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {QUICK_EDIT_PROMPTS.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  disabled={Boolean(busyMsg)}
                  onClick={() => void handlePromptEditSubmit(qp)}
                  style={{
                    padding: '3px 9px',
                    borderRadius: 999,
                    border: '1px solid var(--line)',
                    background: 'var(--surface)',
                    color: 'var(--ink-2)',
                    fontSize: 11.5,
                    cursor: 'pointer',
                  }}
                >
                  + {qp}
                </button>
              ))}
            </div>

            {editHistory.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  minWidth: 0,
                  gap: 5,
                  paddingTop: 6,
                  borderTop: '1px solid var(--line)',
                  fontSize: 12,
                }}
              >
                {editHistory.slice(0, 3).map((eh) => (
                  <div
                    key={eh.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      minWidth: 0,
                      color: 'var(--ink-2)',
                    }}
                  >
                    <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <strong style={{ color: 'var(--ink)' }}>“{eh.prompt}”</strong> — {eh.summary}
                    </span>
                    {eh.previousSnapshot && (
                      <button
                        type="button"
                        onClick={() => void handleUndoPromptEdit(eh)}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          color: 'var(--accent)',
                          fontSize: 11.5,
                          fontWeight: 600,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3,
                          flexShrink: 0,
                          cursor: 'pointer',
                        }}
                      >
                        <RotateCcw size={11} />
                        <span>Undo</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 2. ON-DEMAND CASE-BY-CASE "WAYS TO WEAR" STUDIO */}
          {wearPresets.length > 0 && (
            <div
              id="ways-to-wear-section"
              style={{
                padding: '12px 14px',
                borderRadius: 16,
                background: 'var(--surface-subtle)',
                border: '1px solid var(--line)',
                display: 'flex',
                flexDirection: 'column',
                minWidth: 0,
                gap: 9,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 12,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: 'var(--ink)',
                  }}
                >
                  <Layers size={13} style={{ color: 'var(--accent)' }} />
                  <span>Ways to Wear (Generated On Demand)</span>
                </span>
              </div>

              <p style={{ fontSize: 12, color: 'var(--ink-2)', margin: 0 }}>
                Generate an alternative view only when you want one, or jump straight to Virtual Try-On with any styling option:
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {wearPresets
                  .filter((p) => !p.isDefault)
                  .map((preset) => {
                    const existingVar = savedVariants.find((v) => v.id === preset.id);
                    const hasImg = Boolean(existingVar?.imageUrl);
                    const isGenerating = generatingWearId === preset.id;
                    return (
                      <div
                        key={preset.id}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          borderRadius: 999,
                          border: hasImg ? '1px solid var(--accent)' : '1px solid var(--line-strong)',
                          background: hasImg ? 'var(--accent-soft)' : 'var(--surface)',
                          overflow: 'hidden',
                        }}
                      >
                        <button
                          type="button"
                          disabled={Boolean(busyMsg)}
                          onClick={() => {
                            if (hasImg) {
                              setImgBroken(false);
                              setStageMode(preset.id);
                            } else {
                              void handleGenerateWearOption(preset.label, preset.prompt, preset.id);
                            }
                          }}
                          title={
                            hasImg
                              ? `View "${preset.label}" preview`
                              : `Generate "${preset.label}" on demand`
                          }
                          style={{
                            border: 'none',
                            background: 'transparent',
                            padding: '5px 10px',
                            fontSize: 12,
                            fontWeight: hasImg ? 600 : 500,
                            color: hasImg ? 'var(--accent)' : 'var(--ink)',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                          }}
                        >
                          <Sparkles size={11} />
                          <span>
                            {isGenerating ? 'Generating…' : hasImg ? `✓ ${preset.label}` : preset.label}
                          </span>
                        </button>
                        {onTryOnWithStyle && (
                          <button
                            type="button"
                            onClick={() => {
                              onTryOnWithStyle(item, preset.id);
                              onClose();
                            }}
                            title={`Try on avatar with ${preset.label}`}
                            style={{
                              border: 'none',
                              borderLeft: '1px solid var(--line)',
                              background: 'transparent',
                              padding: '5px 8px',
                              fontSize: 11,
                              fontWeight: 600,
                              color: 'var(--accent)',
                              cursor: 'pointer',
                            }}
                          >
                            Try On →
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!customWearText.trim()) return;
                  void handleGenerateWearOption(customWearText.trim(), customWearText.trim());
                }}
                style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
              >
                <input
                  type="text"
                  value={customWearText}
                  onChange={(e) => setCustomWearText(e.target.value)}
                  placeholder="Custom way to wear (e.g., collar popped, knotted in back)..."
                  disabled={Boolean(busyMsg)}
                  style={{
                    flex: '1 1 190px',
                    minWidth: 0,
                    height: 34,
                    padding: '0 12px',
                    borderRadius: 999,
                    border: '1px solid var(--line)',
                    background: 'var(--surface)',
                    fontSize: 12.5,
                  }}
                />
                <button
                  type="submit"
                  className="btn btn--sm"
                  disabled={!customWearText.trim() || Boolean(busyMsg)}
                  style={{ height: 34 }}
                >
                  <span>Generate Custom</span>
                </button>
              </form>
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

            {(() => {
              const virtualColorItem: ClosetItem = {
                ...item,
                color,
                colorHex,
              };
              const detectedFamIds = inferItemColorFamilies(virtualColorItem);
              const activeColorFam =
                COLOR_FAMILY_DEFS.find((f) => f.id === detectedFamIds[0]) ?? COLOR_FAMILY_DEFS[0];
              const famShades = activeColorFam.shadeIds
                .map((sid) => COLOR_SHADE_DEFS.find((s) => s.id === sid))
                .filter((s): s is NonNullable<typeof s> => Boolean(s));
              const detectedShadeIds = inferItemColorShades(virtualColorItem);
              const activeShadeId =
                color.trim().toLowerCase() === activeColorFam.label.toLowerCase()
                  ? '__broad__'
                  : (famShades.find((s) => detectedShadeIds.includes(s.id))?.id ?? '__broad__');

              return (
                <>
                  <div className="form-field">
                    <label htmlFor="edit-color-family">Color (Broad)</label>
                    <select
                      id="edit-color-family"
                      value={activeColorFam.id}
                      onChange={(e) => {
                        const nextFam =
                          COLOR_FAMILY_DEFS.find((f) => f.id === e.target.value) ??
                          COLOR_FAMILY_DEFS[0];
                        setColor(nextFam.label);
                        setColorHex(nextFam.defaultHex);
                        void onUpdate(item.id, {
                          color: nextFam.label,
                          colorFamily: nextFam.storeColorFamily,
                          colorHex: nextFam.defaultHex,
                        });
                      }}
                    >
                      {COLOR_FAMILY_DEFS.map((cf) => (
                        <option key={cf.id} value={cf.id}>
                          {cf.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {famShades.length > 1 && (
                    <div className="form-field">
                      <label htmlFor="edit-color-shade">Specific Shade (Optional)</label>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        <button
                          type="button"
                          className={`color-chip ${activeShadeId === '__broad__' && color.trim().toLowerCase() === activeColorFam.label.toLowerCase() ? 'is-active' : ''}`}
                          onClick={() => {
                            setColor(activeColorFam.label);
                            setColorHex(activeColorFam.defaultHex);
                            void onUpdate(item.id, {
                              color: activeColorFam.label,
                              colorFamily: activeColorFam.storeColorFamily,
                              colorHex: activeColorFam.defaultHex,
                            });
                          }}
                        >
                          <span
                            style={{
                              width: 10,
                              height: 10,
                              borderRadius: '50%',
                              background: activeColorFam.swatch,
                              border: '1px solid rgba(0,0,0,0.2)',
                              display: 'inline-block',
                              marginRight: 5,
                            }}
                          />
                          {activeColorFam.label} (Broad)
                        </button>
                        {famShades.map((sh) => {
                          const isShadeActive =
                            color.trim().toLowerCase() === sh.itemColorName.toLowerCase() ||
                            (activeShadeId === sh.id &&
                              color.trim().toLowerCase() !== activeColorFam.label.toLowerCase());
                          return (
                            <button
                              key={sh.id}
                              type="button"
                              className={`color-chip ${isShadeActive ? 'is-active' : ''}`}
                              onClick={() => {
                                setColor(sh.itemColorName);
                                setColorHex(sh.hex);
                                void onUpdate(item.id, {
                                  color: sh.itemColorName,
                                  colorFamily: activeColorFam.storeColorFamily,
                                  colorHex: sh.hex,
                                });
                              }}
                            >
                              <span
                                style={{
                                  width: 10,
                                  height: 10,
                                  borderRadius: '50%',
                                  background: sh.swatch ?? sh.hex,
                                  border: '1px solid rgba(0,0,0,0.2)',
                                  display: 'inline-block',
                                  marginRight: 5,
                                }}
                              />
                              {sh.itemColorName}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="form-field">
                    <label htmlFor="edit-color">Exact Color Name &amp; Swatch</label>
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
                </>
              );
            })()}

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

            <div className="form-field">
              <label htmlFor="edit-fit-note">Fit / Silhouette</label>
              <input
                id="edit-fit-note"
                value={fitNote}
                placeholder="e.g. Slim Fit, Tailored, Relaxed, Cropped"
                onChange={(e) => setFitNote(e.target.value)}
                onBlur={() => void handleSaveFields()}
              />
            </div>

            <div className="form-field">
              <label htmlFor="edit-weight-note">Fabric Weight / Thickness</label>
              <input
                id="edit-weight-note"
                value={weightNote}
                placeholder="e.g. Thin / Lightweight, Midweight, Heavy"
                onChange={(e) => setWeightNote(e.target.value)}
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
