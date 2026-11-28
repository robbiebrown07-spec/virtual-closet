import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCheck,
  FileText,
  MailSearch,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';
import type { ClosetItem, EmailPurchaseCandidate } from '../types';
import { GarmentFlatLaySvg } from './GarmentFlatLaySvg';

type InboxFilter = 'pending' | 'flagged' | 'approved' | 'dismissed';

interface EmailApprovalsViewProps {
  candidates: EmailPurchaseCandidate[];
  closetItems: ClosetItem[];
  gmailConnected: boolean;
  lastScanSummary?: string;
  onScanGmail: () => Promise<void>;
  onApprove: (ids: string[], mergeIntoItemId?: string) => Promise<void>;
  onSetStatus: (ids: string[], status: 'dismissed' | 'pending') => Promise<void>;
  onParseForwarded: (rawText: string) => Promise<void>;
}

export const EmailApprovalsView: React.FC<EmailApprovalsViewProps> = ({
  candidates,
  closetItems,
  gmailConnected,
  lastScanSummary,
  onScanGmail,
  onApprove,
  onSetStatus,
  onParseForwarded,
}) => {
  const [subTab, setSubTab] = useState<InboxFilter>('pending');
  const [scanning, setScanning] = useState(false);
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({});
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteBusy, setPasteBusy] = useState(false);
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});
  const [linkTargets, setLinkTargets] = useState<Record<string, string>>({});

  const counts = useMemo(() => {
    const pending = candidates.filter((c) => c.status === 'pending');
    return {
      pending: pending.length,
      flagged: pending.filter((c) => c.returnDetected).length,
      approved: candidates.filter((c) => c.status === 'approved').length,
      dismissed: candidates.filter((c) => c.status === 'dismissed').length,
    };
  }, [candidates]);

  const visible = useMemo(() => {
    if (subTab === 'pending') return candidates.filter((c) => c.status === 'pending');
    if (subTab === 'flagged') return candidates.filter((c) => c.status === 'pending' && c.returnDetected);
    if (subTab === 'approved') return candidates.filter((c) => c.status === 'approved');
    return candidates.filter((c) => c.status === 'dismissed');
  }, [candidates, subTab]);

  const handleApproveOne = async (cand: EmailPurchaseCandidate) => {
    setBusyIds((p) => ({ ...p, [cand.id]: true }));
    try {
      const mergeTarget = linkTargets[cand.id] || undefined;
      await onApprove([cand.id], mergeTarget);
    } finally {
      setBusyIds((p) => ({ ...p, [cand.id]: false }));
    }
  };

  const handleDismissOne = async (id: string, nextStatus: 'dismissed' | 'pending' = 'dismissed') => {
    setBusyIds((p) => ({ ...p, [id]: true }));
    try {
      await onSetStatus([id], nextStatus);
    } finally {
      setBusyIds((p) => ({ ...p, [id]: false }));
    }
  };

  const unflaggedPendingIds = useMemo(
    () => candidates.filter((c) => c.status === 'pending' && !c.returnDetected).map((c) => c.id),
    [candidates],
  );
  const flaggedPendingIds = useMemo(
    () => candidates.filter((c) => c.status === 'pending' && c.returnDetected).map((c) => c.id),
    [candidates],
  );

  return (
    <section aria-labelledby="inbox-heading">
      <div className="hero-band">
        <div className="hero-band__copy">
          <span className="eyebrow">
            <MailSearch size={13} />
            Gmail Receipt Scanner &amp; Return Guard
          </span>
          <h1 id="inbox-heading" className="hero-band__title">
            Approve clothing orders, skip returns.
          </h1>
          <p className="hero-band__lede">
            Every clothing confirmation in Gmail is staged below with designer, color, size, and fabric—cross-referenced against return &amp; refund notices so nothing you sent back sneaks into your closet.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            id="btn-scan-gmail"
            type="button"
            className="btn btn--primary"
            disabled={scanning || !gmailConnected}
            onClick={async () => {
              setScanning(true);
              try {
                await onScanGmail();
              } finally {
                setScanning(false);
              }
            }}
          >
            <RefreshCw size={15} />
            {scanning ? 'Scanning Gmail...' : 'Scan Gmail Receipts'}
          </button>

          <button
            id="btn-paste-receipt"
            type="button"
            className="btn"
            onClick={() => setPasteOpen((v) => !v)}
          >
            <FileText size={15} />
            Paste Forwarded Email
          </button>
        </div>
      </div>

      {lastScanSummary && (
        <p style={{ fontSize: 13, color: 'var(--ink-2)', marginBottom: 16 }}>{lastScanSummary}</p>
      )}

      {pasteOpen && (
        <div
          style={{
            marginBottom: 22,
            padding: 18,
            borderRadius: 18,
            border: '1px solid var(--line-strong)',
            background: 'var(--surface-subtle)',
          }}
        >
          <strong style={{ display: 'block', marginBottom: 6 }}>
            Paste Forwarded Clothing Order Email
          </strong>
          <textarea
            rows={5}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder="Paste any order confirmation email text here to extract items for approval..."
            style={{
              width: '100%',
              borderRadius: 12,
              border: '1px solid var(--line-strong)',
              padding: 12,
              background: 'var(--bg)',
              marginBottom: 10,
            }}
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn btn--sm btn--primary"
              disabled={!pasteText.trim() || pasteBusy}
              onClick={async () => {
                setPasteBusy(true);
                try {
                  await onParseForwarded(pasteText);
                  setPasteText('');
                  setPasteOpen(false);
                } finally {
                  setPasteBusy(false);
                }
              }}
            >
              {pasteBusy ? 'Extracting...' : 'Extract Items'}
            </button>
            <button type="button" className="btn btn--sm" onClick={() => setPasteOpen(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="inbox-toolbar">
        <div className="filter-bar__pills" role="tablist" aria-label="Email approval status">
          <button
            type="button"
            className={`cat-pill ${subTab === 'pending' ? 'is-active' : ''}`}
            onClick={() => setSubTab('pending')}
          >
            Pending Review <span className="cat-pill__count">{counts.pending}</span>
          </button>
          <button
            type="button"
            className={`cat-pill ${subTab === 'flagged' ? 'is-active' : ''}`}
            onClick={() => setSubTab('flagged')}
          >
            Return Flagged <span className="cat-pill__count">{counts.flagged}</span>
          </button>
          <button
            type="button"
            className={`cat-pill ${subTab === 'approved' ? 'is-active' : ''}`}
            onClick={() => setSubTab('approved')}
          >
            Approved <span className="cat-pill__count">{counts.approved}</span>
          </button>
          <button
            type="button"
            className={`cat-pill ${subTab === 'dismissed' ? 'is-active' : ''}`}
            onClick={() => setSubTab('dismissed')}
          >
            Returned / Skipped <span className="cat-pill__count">{counts.dismissed}</span>
          </button>
        </div>

        {(subTab === 'pending' || subTab === 'flagged') && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {flaggedPendingIds.length > 0 && (
              <button
                type="button"
                className="btn btn--sm btn--danger-soft"
                onClick={() => void onSetStatus(flaggedPendingIds, 'dismissed')}
              >
                <X size={14} />
                Dismiss {flaggedPendingIds.length} Return-Flagged
              </button>
            )}
            {subTab === 'pending' && unflaggedPendingIds.length > 1 && (
              <button
                type="button"
                className="btn btn--sm btn--green"
                onClick={() => void onApprove(unflaggedPendingIds)}
              >
                <CheckCheck size={14} />
                Approve All {unflaggedPendingIds.length} Unflagged
              </button>
            )}
          </div>
        )}
      </div>

      {visible.length === 0 ? (
        <div
          style={{
            padding: '48px 24px',
            textAlign: 'center',
            borderRadius: 'var(--radius)',
            border: '1px dashed var(--line-strong)',
            background: 'var(--surface-subtle)',
          }}
        >
          <h2 style={{ fontSize: 20, marginBottom: 6 }}>
            {scanning ? 'Scanning your Gmail clothing receipts...' : 'Nothing in this queue'}
          </h2>
          <p style={{ color: 'var(--ink-2)' }}>
            {subTab === 'pending'
              ? 'All discovered Gmail clothing orders have been reviewed! Click "Scan Gmail Receipts" anytime to check for newer orders.'
              : 'Switch tabs above to view pending, approved, or returned items.'}
          </p>
        </div>
      ) : (
        <div className="email-list">
          {visible.map((cand) => {
            const busy = Boolean(busyIds[cand.id]);
            const hasThumb = Boolean(cand.productImageUrl) && !brokenThumbs[cand.id];

            return (
              <article
                key={cand.id}
                className={`email-card ${cand.returnDetected && cand.status === 'pending' ? 'is-return-flagged' : ''}`}
              >
                <div className="email-card__top">
                  <div className="email-card__media">
                    {hasThumb ? (
                      <img
                        src={cand.productImageUrl}
                        alt={cand.name}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenThumbs((prev) => ({ ...prev, [cand.id]: true }))
                        }
                      />
                    ) : (
                      <div style={{ width: 60, height: 60 }}>
                        <GarmentFlatLaySvg
                          category={cand.category}
                          subcategory={cand.subcategory}
                          colorHex={cand.colorHex}
                          pattern={cand.pattern}
                        />
                      </div>
                    )}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                      <span className="garment-card__designer">{cand.designer}</span>
                      <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{cand.orderDate}</span>
                    </div>
                    <h3 style={{ fontSize: 16, fontWeight: 600, margin: '3px 0 4px' }}>
                      {cand.name}
                    </h3>
                    <div style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>
                      {cand.retailer}
                      {cand.orderNumber ? ` · Order #${cand.orderNumber}` : ''}
                      {cand.price !== undefined && (
                        <>
                          {' · '}
                          <strong className="priv-val">${cand.price.toFixed(2)}</strong>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {cand.returnDetected && (
                  <div className="email-card__return-alert">
                    <AlertTriangle size={15} style={{ color: 'var(--g-yellow-700)', flexShrink: 0, marginTop: 1 }} />
                    <span>{cand.returnReason ?? 'Return or refund email detected for this order.'}</span>
                  </div>
                )}

                <div className="email-card__meta-pills">
                  <span className="email-card__pill">
                    <span
                      className="garment-card__swatch"
                      style={{ background: cand.colorHex }}
                    />
                    {cand.color}
                  </span>
                  <span className="email-card__pill">{cand.subcategory || cand.category}</span>
                  <span className="email-card__pill">{cand.pattern}</span>
                  {cand.size !== 'Unknown' && (
                    <span className="email-card__pill">Size {cand.size}</span>
                  )}
                  {cand.material !== 'Unknown' && (
                    <span className="email-card__pill">{cand.material}</span>
                  )}
                </div>

                {cand.status === 'pending' && closetItems.length > 0 && (
                  <select
                    className="filter-bar__select"
                    style={{ height: 34, fontSize: 12.5, width: '100%' }}
                    value={linkTargets[cand.id] ?? ''}
                    onChange={(e) =>
                      setLinkTargets((prev) => ({ ...prev, [cand.id]: e.target.value }))
                    }
                    aria-label="Create new closet item or merge into existing photo"
                  >
                    <option value="">Approve as new Closet item (auto #FFFFFF flat-lay)</option>
                    {closetItems.map((ci) => (
                      <option key={ci.id} value={ci.id}>
                        Merge details into: {ci.name} ({ci.color})
                      </option>
                    ))}
                  </select>
                )}

                <div className="email-card__actions">
                  {cand.status === 'pending' ? (
                    <>
                      <button
                        type="button"
                        className="btn btn--sm btn--green"
                        style={{ flex: 1 }}
                        disabled={busy}
                        onClick={() => void handleApproveOne(cand)}
                      >
                        <Check size={14} />
                        {busy ? 'Adding...' : 'Approve to Closet'}
                      </button>
                      <button
                        type="button"
                        className="btn btn--sm"
                        disabled={busy}
                        onClick={() => void handleDismissOne(cand.id, 'dismissed')}
                      >
                        <X size={14} />
                        Returned / Skip
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="btn btn--sm"
                      disabled={busy}
                      onClick={() => void handleDismissOne(cand.id, 'pending')}
                    >
                      <RotateCcw size={13} />
                      Move Back to Pending
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
