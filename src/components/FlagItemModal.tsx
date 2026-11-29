import React, { useEffect, useRef, useState } from 'react';
import { Check, Flag, Pencil, X } from 'lucide-react';
import type { ClosetItem } from '../types';
import { GarmentFlatLaySvg } from './GarmentFlatLaySvg';

const FLAG_REASON_OPTIONS: ReadonlyArray<string> = [
  'Wrinkled / bad cutout',
  'Wrong photo',
  'Wrong category or name',
  'Wrong color',
  'Warped / Try-On fit',
  'Duplicate / remove',
];

interface FlagItemModalProps {
  item: ClosetItem;
  onSaveFlag: (payload: {
    flagged: boolean;
    flagReasons: string[];
    flagNote: string;
  }) => Promise<void> | void;
  onEditItemDetails?: (item: ClosetItem) => void;
  onClose: () => void;
}

export const FlagItemModal: React.FC<FlagItemModalProps> = ({
  item,
  onSaveFlag,
  onEditItemDetails,
  onClose,
}) => {
  const [selectedReasons, setSelectedReasons] = useState<string[]>(() =>
    Array.isArray(item.flagReasons) ? item.flagReasons : [],
  );
  const [note, setNote] = useState<string>(() => item.flagNote ?? '');
  const [saving, setSaving] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const t = window.setTimeout(() => textareaRef.current?.focus(), 60);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(t);
    };
  }, [onClose]);

  const toggleReason = (reason: string) => {
    setSelectedReasons((prev) =>
      prev.includes(reason) ? prev.filter((r) => r !== reason) : [...prev, reason],
    );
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

  return (
    <div
      className="sheet-backdrop"
      style={{ zIndex: 1100, display: 'grid', placeItems: 'center', padding: 16 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        role="dialog"
        aria-modal="true"
        aria-label={`Flag issue with ${item.name}`}
        style={{
          width: 'min(480px, 100%)',
          maxHeight: '90dvh',
          overflowY: 'auto',
          background: 'var(--surface)',
          color: 'var(--ink)',
          borderRadius: 20,
          border: '1px solid var(--line)',
          boxShadow: '0 20px 50px rgba(0,0,0,0.22)',
          padding: 20,
          display: 'grid',
          gap: 16,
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
              {item.flagged ? 'Edit Flagged Issue' : 'Flag Incorrect Item'}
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

        {/* Item Preview Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            padding: 10,
            borderRadius: 14,
            background: 'var(--bg)',
            border: '1px solid var(--line)',
          }}
        >
          <div
            style={{
              width: 58,
              height: 58,
              borderRadius: 10,
              background: '#ffffff',
              border: '1px solid var(--line)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 4,
              flexShrink: 0,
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
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>{item.name}</div>
            <div style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 2 }}>
              {item.category} · {item.subcategory} · {item.color}
            </div>
            <div
              style={{
                fontSize: 11,
                color: 'var(--ink-2)',
                opacity: 0.78,
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                marginTop: 2,
              }}
            >
              ID: {item.id}
            </div>
          </div>
        </div>

        {/* Quick Issue Tags */}
        <div style={{ display: 'grid', gap: 8 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink)' }}>
            What looks wrong? <span style={{ fontWeight: 400, color: 'var(--ink-2)' }}>(tap any that apply)</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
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
                    padding: '6px 11px',
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: active ? 600 : 500,
                    border: active ? '1px solid #c5221f' : '1px solid var(--line-strong)',
                    background: active ? '#fce8e6' : 'var(--bg)',
                    color: active ? '#b3261e' : 'var(--ink)',
                    cursor: 'pointer',
                  }}
                >
                  {active && <Check size={12} />}
                  <span>{reason}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Plain-English Description */}
        <div style={{ display: 'grid', gap: 6 }}>
          <label
            htmlFor="flag-issue-note"
            style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink)' }}
          >
            Describe what is incorrect
          </label>
          <textarea
            id="flag-issue-note"
            ref={textareaRef}
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g., Actually a navy V-neck sweater (not black), or hat brim still looks crooked..."
            style={{
              width: '100%',
              padding: '10px 12px',
              borderRadius: 12,
              border: '1px solid var(--line-strong)',
              background: 'var(--bg)',
              color: 'var(--ink)',
              fontSize: 13.5,
              lineHeight: 1.45,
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
              fontSize: 12.5,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <Pencil size={12} />
            <span>Want to rename or change category yourself? Edit item details →</span>
          </button>
        )}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            paddingTop: 4,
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
