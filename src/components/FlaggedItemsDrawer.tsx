import React, { useMemo, useState } from 'react';
import { Check, Copy, Flag, Pencil, Share2, Trash2, X } from 'lucide-react';
import type { ClosetItem, OwnerId } from '../types';
import { GarmentFlatLaySvg } from './GarmentFlatLaySvg';

export interface FlaggedEntry {
  owner: OwnerId;
  item: ClosetItem;
}

interface FlaggedItemsDrawerProps {
  entries: FlaggedEntry[];
  defaultOwnerFilter?: 'all' | OwnerId;
  onEditFlag: (owner: OwnerId, item: ClosetItem) => void;
  onEditItemDetails: (owner: OwnerId, item: ClosetItem) => void;
  onResolveFlag: (owner: OwnerId, itemId: string) => Promise<void> | void;
  onDeleteItem?: (owner: OwnerId, itemId: string) => Promise<void> | void;
  onClose: () => void;
}

function formatFlaggedItemsReport(entries: FlaggedEntry[]): string {
  if (entries.length === 0) return 'No flagged clothing items.';
  const lines: string[] = [
    `Flagged Virtual Closet Items (${entries.length}):`,
    '',
  ];
  for (const { owner, item } of entries) {
    const who = owner === 'briar' ? 'Briar' : 'Robbie';
    const reasons =
      Array.isArray(item.flagReasons) && item.flagReasons.length > 0
        ? `[${item.flagReasons.join(', ')}] `
        : '';
    const note = item.flagNote?.trim() ? item.flagNote.trim() : 'Flagged for review';
    lines.push(
      `- [${item.id}] (${who} · ${item.category} / ${item.subcategory}) ${item.name} (${item.color}) — ${reasons}${note}`,
    );
  }
  return lines.join('\n');
}

export const FlaggedItemsDrawer: React.FC<FlaggedItemsDrawerProps> = ({
  entries,
  defaultOwnerFilter = 'all',
  onEditFlag,
  onEditItemDetails,
  onResolveFlag,
  onDeleteItem,
  onClose,
}) => {
  const [ownerFilter, setOwnerFilter] = useState<'all' | OwnerId>(defaultOwnerFilter);
  const [copied, setCopied] = useState(false);

  const robbieCount = useMemo(
    () => entries.filter((e) => e.owner === 'robbie').length,
    [entries],
  );
  const briarCount = useMemo(
    () => entries.filter((e) => e.owner === 'briar').length,
    [entries],
  );

  const visibleEntries = useMemo(() => {
    const list =
      ownerFilter === 'all' ? entries : entries.filter((e) => e.owner === ownerFilter);
    return [...list].sort((a, b) => {
      const ta = a.item.flaggedAt ? Date.parse(a.item.flaggedAt) : 0;
      const tb = b.item.flaggedAt ? Date.parse(b.item.flaggedAt) : 0;
      return tb - ta;
    });
  }, [entries, ownerFilter]);

  const reportText = useMemo(
    () => formatFlaggedItemsReport(visibleEntries),
    [visibleEntries],
  );

  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(reportText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      // Fallback textarea copy
      const ta = document.createElement('textarea');
      ta.value = reportText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    }
  };

  const handleShareReport = async () => {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Virtual Closet Flagged Items (${visibleEntries.length})`,
          text: reportText,
        });
        return;
      } catch {
        // User cancelled or share unsupported
      }
    }
    const subject = encodeURIComponent(
      `Virtual Closet — ${visibleEntries.length} Flagged Item${visibleEntries.length === 1 ? '' : 's'} to Fix`,
    );
    const body = encodeURIComponent(reportText);
    window.location.href = `mailto:robbiebrown07@gmail.com?subject=${subject}&body=${body}`;
  };

  const tabStyle = (active: boolean): React.CSSProperties => ({
    height: 32,
    padding: '0 12px',
    borderRadius: 999,
    fontSize: 12,
    fontWeight: active ? 600 : 500,
    border: active ? '1px solid var(--accent)' : '1px solid var(--line)',
    background: active ? 'var(--accent-soft)' : 'var(--bg)',
    color: active ? 'var(--accent)' : 'var(--ink-2)',
    cursor: 'pointer',
  });

  return (
    <div
      className="sheet-backdrop"
      style={{ zIndex: 1050 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        className="detail-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Flagged Items to Fix"
      >
        <div className="detail-sheet__header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Flag size={16} color="#c5221f" fill="#c5221f" />
            <strong style={{ fontSize: 15.5 }}>Flagged Items ({entries.length})</strong>
          </div>
          <button
            type="button"
            className="btn btn--sm"
            style={{ width: 34, padding: 0 }}
            onClick={onClose}
            aria-label="Close flagged items drawer"
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: 16, display: 'grid', gap: 14 }}>
          <div
            style={{
              padding: 12,
              borderRadius: 14,
              background: 'var(--bg)',
              border: '1px solid var(--line)',
              display: 'grid',
              gap: 10,
            }}
          >
            <div style={{ fontSize: 12.5, color: 'var(--ink-2)', lineHeight: 1.45 }}>
              Flag any item in Robbie’s or Briar’s closet with what looks wrong, then copy or share
              this list in one tap so every flagged piece can be fixed at once.
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button
                id="btn-copy-flagged-report"
                type="button"
                className="btn btn--sm btn--primary"
                disabled={visibleEntries.length === 0}
                onClick={() => void handleCopyReport()}
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
                <span>{copied ? 'Copied Fix List!' : 'Copy Fix List'}</span>
              </button>

              <button
                id="btn-share-flagged-report"
                type="button"
                className="btn btn--sm"
                disabled={visibleEntries.length === 0}
                onClick={() => void handleShareReport()}
              >
                <Share2 size={13} />
                <span>Share / Email List</span>
              </button>
            </div>
          </div>

          {/* Owner Filter Pills */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              style={tabStyle(ownerFilter === 'all')}
              onClick={() => setOwnerFilter('all')}
            >
              All ({entries.length})
            </button>
            <button
              type="button"
              style={tabStyle(ownerFilter === 'robbie')}
              onClick={() => setOwnerFilter('robbie')}
            >
              Robbie ({robbieCount})
            </button>
            <button
              type="button"
              style={tabStyle(ownerFilter === 'briar')}
              onClick={() => setOwnerFilter('briar')}
            >
              Briar ({briarCount})
            </button>
          </div>

          {visibleEntries.length === 0 ? (
            <div
              style={{
                padding: '36px 16px',
                textAlign: 'center',
                color: 'var(--ink-2)',
                fontSize: 13.5,
                borderRadius: 14,
                border: '1px dashed var(--line-strong)',
              }}
            >
              No flagged items right now. Tap the flag icon on any clothing card if a photo, color,
              category, or Try-On fit looks off.
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {visibleEntries.map(({ owner, item }) => (
                <div
                  key={`${owner}-${item.id}`}
                  style={{
                    padding: 12,
                    borderRadius: 14,
                    border: '1px solid #f5c2c0',
                    background: 'var(--surface)',
                    display: 'grid',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      <div
                        title="Current App Cutout"
                        style={{
                          width: 58,
                          height: 58,
                          borderRadius: 10,
                          background: '#ffffff',
                          border: '1px solid var(--line)',
                          padding: 4,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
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
                      {item.originalPhotoUrl && (
                        <div
                          title="Original Closet Photo"
                          style={{
                            width: 58,
                            height: 58,
                            borderRadius: 10,
                            background: '#f3f4f6',
                            border: '1px solid var(--line)',
                            overflow: 'hidden',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <img
                            src={item.originalPhotoUrl}
                            alt={`Original photo for ${item.name}`}
                            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                          />
                        </div>
                      )}
                    </div>

                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            letterSpacing: '0.04em',
                            padding: '2px 7px',
                            borderRadius: 999,
                            background: 'var(--bg)',
                            border: '1px solid var(--line)',
                            color: 'var(--ink-2)',
                          }}
                        >
                          {owner === 'briar' ? 'Briar' : 'Robbie'}
                        </span>
                        <span
                          style={{
                            fontSize: 11,
                            color: 'var(--ink-2)',
                            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                          }}
                        >
                          {item.id}
                        </span>
                      </div>

                      <div style={{ fontSize: 14, fontWeight: 600, marginTop: 3 }}>{item.name}</div>
                      <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                        {item.category} · {item.subcategory} · {item.color}
                      </div>

                      {Array.isArray(item.flagReasons) && item.flagReasons.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 6 }}>
                          {item.flagReasons.map((r) => (
                            <span
                              key={r}
                              style={{
                                fontSize: 11,
                                fontWeight: 600,
                                padding: '2px 8px',
                                borderRadius: 999,
                                background: '#fce8e6',
                                color: '#b3261e',
                              }}
                            >
                              {r}
                            </span>
                          ))}
                        </div>
                      )}

                      {item.flagNote && (
                        <div
                          style={{
                            marginTop: 6,
                            fontSize: 12.5,
                            color: 'var(--ink)',
                            background: 'var(--bg)',
                            padding: '6px 9px',
                            borderRadius: 8,
                            lineHeight: 1.4,
                          }}
                        >
                          “{item.flagNote}”
                        </div>
                      )}
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      gap: 6,
                      flexWrap: 'wrap',
                    }}
                  >
                    <button
                      type="button"
                      className="btn btn--sm"
                      onClick={() => onEditFlag(owner, item)}
                    >
                      <Flag size={12} />
                      <span>Edit Note</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn--sm"
                      onClick={() => onEditItemDetails(owner, item)}
                    >
                      <Pencil size={12} />
                      <span>Edit Item</span>
                    </button>
                    {onDeleteItem && (
                      <button
                        type="button"
                        className="btn btn--sm"
                        onClick={() => void onDeleteItem(owner, item.id)}
                        style={{ color: '#c5221f', borderColor: '#f5c2c0', background: '#fff8f7' }}
                      >
                        <Trash2 size={12} />
                        <span>Remove</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn--sm"
                      onClick={() => void onResolveFlag(owner, item.id)}
                      style={{ color: '#137333', borderColor: '#ceead6', background: '#e6f4ea' }}
                    >
                      <Check size={13} />
                      <span>Fixed</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
