import React, { useEffect, useState } from 'react';
import { Check, Flag, Pencil, Trash2, X } from 'lucide-react';
import type { ClosetItem } from '../types';
import { GarmentFlatLaySvg } from './GarmentFlatLaySvg';

const FLAG_REASON_OPTIONS: ReadonlyArray<string> = [
  'Mostly / entirely wrong',
  'Wrong color',
  "Doesn't exist / not mine",
  'Wrong category or name',
  'Bad cutout / shape',
  'Warped / Try-On fit',
  'Original photo unclear — retake',
];

const QUICK_REAL_COLORS: ReadonlyArray<{ label: string; hex: string }> = [
  { label: 'Black', hex: '#1f1f1f' },
  { label: 'Navy', hex: '#1d2d4e' },
  { label: 'Blue', hex: '#3b71ca' },
  { label: 'White / Cream', hex: '#f5f2eb' },
  { label: 'Grey', hex: '#7c8087' },
  { label: 'Beige / Tan', hex: '#c8b396' },
  { label: 'Brown', hex: '#6b442a' },
  { label: 'Green / Olive', hex: '#4d6644' },
  { label: 'Burgundy / Red', hex: '#7c2332' },
  { label: 'Pink', hex: '#d97a96' },
];

interface FlagItemModalProps {
  item: ClosetItem;
  onSaveFlag: (payload: {
    flagged: boolean;
    flagReasons: string[];
    flagNote: string;
  }) => Promise<void> | void;
  onDeleteItem?: (item: ClosetItem) => Promise<void> | void;
  onEditItemDetails?: (item: ClosetItem) => void;
  onClose: () => void;
}

export const FlagItemModal: React.FC<FlagItemModalProps> = ({
  item,
  onSaveFlag,
  onDeleteItem,
  onEditItemDetails,
  onClose,
}) => {
  const [selectedReasons, setSelectedReasons] = useState<string[]>(() =>
    Array.isArray(item.flagReasons) ? item.flagReasons : [],
  );
  const [note, setNote] = useState<string>(() => item.flagNote ?? '');
  const [saving, setSaving] = useState(false);
  const [origBroken, setOrigBroken] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const toggleReason = (reason: string) => {
    setSelectedReasons((prev) =>
      prev.includes(reason) ? prev.filter((r) => r !== reason) : [...prev, reason],
    );
  };

  const handleQuickOneTap = async (reason: string) => {
    setSaving(true);
    try {
      const merged = Array.from(new Set([...selectedReasons, reason]));
      await onSaveFlag({
        flagged: true,
        flagReasons: merged,
        flagNote: note.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handlePickRealColor = async (colorLabel: string) => {
    setSaving(true);
    try {
      const merged = Array.from(new Set([...selectedReasons, 'Wrong color']));
      const cleanExisting = note
        .replace(/^Actually [^·\n]+(\s*·\s*)?/i, '')
        .trim();
      const nextNote = cleanExisting
        ? `Actually ${colorLabel} · ${cleanExisting}`
        : `Actually ${colorLabel}`;
      await onSaveFlag({
        flagged: true,
        flagReasons: merged,
        flagNote: nextNote,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveNow = async () => {
    if (!onDeleteItem) return;
    setSaving(true);
    try {
      await onDeleteItem(item);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const hasContent = selectedReasons.length > 0 || note.trim().length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasContent) return;
    setSaving(true);
    try {
      await onSaveFlag({
        flagged: true,
        flagReasons: selectedReasons,
        flagNote: note.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setSaving(true);
    try {
      await onSaveFlag({
        flagged: false,
        flagReasons: [],
        flagNote: '',
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const showOriginal = Boolean(item.originalPhotoUrl) && !origBroken;

  return (
    <div
      className="sheet-backdrop"
      style={{ zIndex: 1100, display: 'grid', placeItems: 'center', padding: 14 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        role="dialog"
        aria-modal="true"
        aria-label={`Mark issue with ${item.name}`}
        style={{
          width: 'min(520px, 100%)',
          maxHeight: '92dvh',
          overflowY: 'auto',
          background: 'var(--surface)',
          color: 'var(--ink)',
          borderRadius: 20,
          border: '1px solid var(--line)',
          boxShadow: '0 20px 50px rgba(0,0,0,0.22)',
          padding: 18,
          display: 'grid',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span
              style={{
                width: 30,
                height: 30,
                borderRadius: '50%',
                background: '#fce8e6',
                color: '#c5221f',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Flag size={15} fill="currentColor" />
            </span>
            <h2 style={{ margin: 0, fontSize: 16.5, fontWeight: 700 }}>
              {item.flagged ? 'Edit Flagged Item' : 'Mark Wrong Item'}
            </h2>
          </div>

          <button
            type="button"
            className="btn btn--sm"
            style={{ width: 32, height: 32, padding: 0 }}
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={15} />
          </button>
        </div>

        {/* Side-by-Side Comparison: App Cutout vs Original Closet Photo */}
        <div
          style={{
            padding: 10,
            borderRadius: 14,
            background: 'var(--bg)',
            border: '1px solid var(--line)',
            display: 'grid',
            gap: 8,
          }}
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: showOriginal ? '1fr 1fr' : '84px 1fr',
              gap: 10,
              alignItems: 'center',
            }}
          >
            <div style={{ display: 'grid', gap: 4 }}>
              {showOriginal && (
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--ink-2)', textAlign: 'center' }}>
                  Current App Cutout
                </div>
              )}
              <div
                style={{
                  height: showOriginal ? 132 : 76,
                  borderRadius: 10,
                  background: '#ffffff',
                  border: '1px solid var(--line)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 6,
                }}
              >
                {item.flatLayUrl ? (
                  <img
                    src={item.flatLayUrl}
                    alt={item.name}
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                  />
                ) : (
                  <GarmentFlatLaySvg
                    category={item.category}
                    subcategory={item.subcategory}
                    colorHex={item.colorHex}
                    pattern={item.pattern}
                  />
                )}
              </div>
            </div>

            {showOriginal ? (
              <div style={{ display: 'grid', gap: 4 }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--ink-2)', textAlign: 'center' }}>
                  Original Closet Photo
                </div>
                <div
                  style={{
                    height: 132,
                    borderRadius: 10,
                    background: '#f3f4f6',
                    border: '1px solid var(--line)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                  }}
                >
                  <img
                    src={item.originalPhotoUrl}
                    alt={`Original photo for ${item.name}`}
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    onError={() => setOrigBroken(true)}
                  />
                </div>
              </div>
            ) : null}

            {!showOriginal && (
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>{item.name}</div>
                <div style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 2 }}>
                  {item.category} · {item.subcategory} · {item.color}
                </div>
              </div>
            )}
          </div>

          {showOriginal && (
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>
                {item.name}{' '}
                <span style={{ fontWeight: 400, color: 'var(--ink-2)', fontSize: 12 }}>
                  ({item.category} · {item.color})
                </span>
              </div>
              <span
                style={{
                  fontSize: 10.5,
                  color: 'var(--ink-2)',
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                }}
              >
                {item.id}
              </span>
            </div>
          )}

          {showOriginal && (
            <div style={{ fontSize: 11.5, color: 'var(--ink-2)', lineHeight: 1.38 }}>
              If the original photo looks clear, no retake is needed — mark it and we can re-extract directly from the original.
            </div>
          )}
        </div>

        {/* 1-Tap Instant Actions */}
        <div
          style={{
            padding: 12,
            borderRadius: 14,
            background: '#fff8f7',
            border: '1px solid #f5c2c0',
            display: 'grid',
            gap: 8,
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 700, color: '#b3261e' }}>
            1-Tap Quick Mark (saves immediately):
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 7 }}>
            <button
              id="btn-quick-flag-mostly-wrong"
              type="button"
              disabled={saving}
              onClick={() => void handleQuickOneTap('Mostly / entirely wrong')}
              style={{
                padding: '8px 10px',
                borderRadius: 10,
                border: '1px solid #e49b97',
                background: '#ffffff',
                color: '#b3261e',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              Mostly / Entirely Wrong
            </button>

            <button
              id="btn-quick-flag-wrong-color"
              type="button"
              disabled={saving}
              onClick={() => void handleQuickOneTap('Wrong color')}
              style={{
                padding: '8px 10px',
                borderRadius: 10,
                border: '1px solid #e49b97',
                background: '#ffffff',
                color: '#b3261e',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              Wrong Color
            </button>

            <button
              id="btn-quick-flag-doesnt-exist"
              type="button"
              disabled={saving}
              onClick={() => void handleQuickOneTap("Doesn't exist / not mine")}
              style={{
                padding: '8px 10px',
                borderRadius: 10,
                border: '1px solid #e49b97',
                background: '#ffffff',
                color: '#b3261e',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              Doesn’t Exist / Not Mine
            </button>

            {onDeleteItem && (
              <button
                id="btn-quick-remove-item"
                type="button"
                disabled={saving}
                onClick={() => void handleRemoveNow()}
                style={{
                  padding: '8px 10px',
                  borderRadius: 10,
                  border: '1px solid #c5221f',
                  background: '#c5221f',
                  color: '#ffffff',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Trash2 size={13} />
                <span>Remove from Closet</span>
              </button>
            )}
          </div>

          {/* 1-Tap Real Color Swatches */}
          <div style={{ display: 'grid', gap: 5, paddingTop: 2 }}>
            <div style={{ fontSize: 11.5, color: 'var(--ink-2)' }}>
              Or 1-tap the real color (marks Wrong Color & saves):
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {QUICK_REAL_COLORS.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  disabled={saving}
                  onClick={() => void handlePickRealColor(c.label)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '4px 9px',
                    borderRadius: 999,
                    border: '1px solid var(--line-strong)',
                    background: '#ffffff',
                    color: '#202124',
                    fontSize: 11.5,
                    fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      background: c.hex,
                      border: '1px solid rgba(0,0,0,0.2)',
                      flexShrink: 0,
                    }}
                  />
                  <span>{c.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Multi-select Tags + Custom Note */}
        <div style={{ display: 'grid', gap: 7 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)' }}>
            Or select multiple details & add a note:
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {FLAG_REASON_OPTIONS.map((reason) => {
              const active = selectedReasons.includes(reason);
              return (
                <button
                  key={reason}
                  type="button"
                  onClick={() => toggleReason(reason)}
                  aria-pressed={active}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '5px 10px',
                    borderRadius: 999,
                    fontSize: 11.5,
                    fontWeight: active ? 600 : 500,
                    border: active ? '1px solid #c5221f' : '1px solid var(--line-strong)',
                    background: active ? '#fce8e6' : 'var(--bg)',
                    color: active ? '#b3261e' : 'var(--ink)',
                    cursor: 'pointer',
                  }}
                >
                  {active && <Check size={11} />}
                  <span>{reason}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'grid', gap: 5 }}>
          <label
            htmlFor="flag-issue-note"
            style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)' }}
          >
            Optional note
          </label>
          <textarea
            id="flag-issue-note"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g., Actually lace-up sneakers, or cream leather belt (not grey rope)..."
            style={{
              width: '100%',
              padding: '8px 11px',
              borderRadius: 12,
              border: '1px solid var(--line-strong)',
              background: 'var(--bg)',
              color: 'var(--ink)',
              fontSize: 13,
              lineHeight: 1.4,
              resize: 'vertical',
              fontFamily: 'inherit',
            }}
          />
        </div>

        {onEditItemDetails && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onEditItemDetails(item);
            }}
            style={{
              justifySelf: 'start',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: 0,
              border: 'none',
              background: 'none',
              color: 'var(--accent)',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <Pencil size={12} />
            <span>Edit name, color, or category directly →</span>
          </button>
        )}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            paddingTop: 2,
            flexWrap: 'wrap',
          }}
        >
          {item.flagged ? (
            <button
              id="btn-unflag-item"
              type="button"
              className="btn btn--sm"
              disabled={saving}
              onClick={() => void handleClear()}
              style={{ color: '#137333', borderColor: '#ceead6', background: '#e6f4ea' }}
            >
              <Check size={14} />
              <span>Mark Fixed</span>
            </button>
          ) : (
            <span />
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" className="btn btn--sm" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button
              id="btn-save-flag"
              type="submit"
              className="btn btn--sm btn--primary"
              disabled={!hasContent || saving}
              style={
                hasContent
                  ? { background: '#c5221f', borderColor: '#c5221f', color: '#ffffff' }
                  : undefined
              }
            >
              <Flag size={13} />
              <span>{saving ? 'Saving...' : item.flagged ? 'Update Flag' : 'Save Flag'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
