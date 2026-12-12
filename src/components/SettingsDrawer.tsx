import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Flag,
  KeyRound,
  Link2,
  Pencil,
  RefreshCw,
  Share2,
  Smartphone,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { ApiHealthStatus, ClosetStoreData, OwnerId } from '../types';
import {
  applyPairingInput,
  buildSyncPairingUrl,
  loadDeviceGeminiKey,
  saveDeviceGeminiKey,
  type CloudSyncConfig,
} from '../lib/cloud-sync';

interface SettingsDrawerProps {
  health: ApiHealthStatus | null;
  store: ClosetStoreData;
  syncConfig: CloudSyncConfig | null;
  syncBusy?: boolean;
  syncError?: string | null;
  onEnableSync: () => Promise<CloudSyncConfig>;
  onDisableSync: () => void;
  onSyncNow: () => Promise<void>;
  onSaveSyncGistToken: (token: string) => Promise<void>;
  flaggedCount?: number;
  onOpenFlagged?: () => void;
  briarInterviewCount?: number;
  onOpenBriarInterview?: () => void;
  showSamplesWhenNonEmpty: boolean;
  onToggleShowSamples: () => void;
  editMode: boolean;
  onToggleEditMode: () => void;
  showInstallButton?: boolean;
  onOpenInstallApp?: () => void;
  onSaveApiKey: (key: string) => Promise<void>;
  onImportBackup: (data: Partial<ClosetStoreData>) => Promise<void>;
  onClose: () => void;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  health,
  store,
  syncConfig,
  syncBusy = false,
  syncError = null,
  onEnableSync,
  onDisableSync,
  onSyncNow,
  onSaveSyncGistToken,
  flaggedCount = 0,
  onOpenFlagged,
  briarInterviewCount = 0,
  onOpenBriarInterview,
  showSamplesWhenNonEmpty,
  onToggleShowSamples,
  editMode,
  onToggleEditMode,
  showInstallButton = false,
  onOpenInstallApp,
  onSaveApiKey,
  onImportBackup,
  onClose,
}) => {
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [pairLinkInput, setPairLinkInput] = useState('');
  const [gistTokenInput, setGistTokenInput] = useState('');
  const [savingKey, setSavingKey] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const shareOrCopySyncLink = async (cfg: CloudSyncConfig, targetOwner: OwnerId) => {
    const url = buildSyncPairingUrl(cfg, targetOwner);
    const who = targetOwner === 'briar' ? 'Briar' : 'Robbie';
    let copied = false;
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
    } catch {
      // clipboard may require share fallback
    }
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Virtual Closet — Sync Link for ${who}`,
          text: `Tap this private link to pair ${who}'s phone with our Virtual Closet:`,
          url,
        });
        setStatusMsg(`Shared ${who}'s encrypted sync link.`);
        return;
      } catch {
        // user dismissed native share sheet; clipboard copy still works
      }
    }
    if (copied) {
      setStatusMsg(`Copied ${who}'s encrypted sync link! Text it to ${who}'s phone and open it once.`);
    } else {
      window.prompt(`Copy this sync link for ${who}'s phone:`, url);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `virtual-closet-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const headers = [
      'id',
      'name',
      'category',
      'subcategory',
      'color',
      'pattern',
      'designer',
      'size',
      'material',
      'retailer',
      'purchaseDate',
      'purchasePrice',
    ];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = store.items.map((it) =>
      headers.map((h) => esc((it as unknown as Record<string, unknown>)[h])).join(','),
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `virtual-closet-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="sheet-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="detail-sheet" role="dialog" aria-modal="true" aria-label="Settings and Data">
        <div className="detail-sheet__header">
          <h2 style={{ fontSize: 19 }}>Settings, Phone Sync &amp; Data</h2>
          <button
            type="button"
            className="btn btn--sm"
            style={{ width: 34, padding: 0 }}
            onClick={onClose}
            aria-label="Close settings"
          >
            <X size={16} />
          </button>
        </div>

        <div className="detail-sheet__body">
          {/* Quick App Options */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {showInstallButton && onOpenInstallApp && (
              <button
                type="button"
                className="btn btn--sm btn--primary"
                onClick={() => {
                  onClose();
                  onOpenInstallApp();
                }}
              >
                <Smartphone size={14} />
                <span>Add App to Phone Home Screen</span>
              </button>
            )}
            <button
              type="button"
              className={`btn btn--sm ${editMode ? 'btn--primary' : ''}`}
              onClick={onToggleEditMode}
            >
              <Pencil size={14} />
              <span>{editMode ? 'Inline Copy Editing: ON' : 'Edit Headlines & Copy'}</span>
            </button>
            {onOpenFlagged && (
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => {
                  onClose();
                  onOpenFlagged();
                }}
                style={
                  flaggedCount > 0
                    ? { background: '#fce8e6', borderColor: '#f5c2c0', color: '#c5221f' }
                    : undefined
                }
              >
                <Flag size={14} fill={flaggedCount > 0 ? 'currentColor' : 'none'} />
                <span>Flagged Items ({flaggedCount})</span>
              </button>
            )}
          </div>

          {/* Cross-Phone Household Sync (Robbie & Briar) */}
          <div
            data-testid="cross-phone-sync-card"
            style={{
              padding: 16,
              borderRadius: 16,
              border: '1px solid var(--line)',
              background: 'var(--surface-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              fontSize: 13.5,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Link2 size={15} style={{ color: 'var(--accent)' }} />
                <span>Sync Across Phones (Robbie &amp; Briar)</span>
              </strong>
              {syncConfig?.enabled && (
                <span
                  style={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: 'var(--g-green-600)',
                    background: 'var(--g-green-50)',
                    padding: '2px 8px',
                    borderRadius: 999,
                  }}
                >
                  Encrypted · Active
                </span>
              )}
            </div>

            <p style={{ fontSize: 13, color: 'var(--ink-2)', margin: 0 }}>
              Keep saved outfits, packing trips, favorites, and item edits synced automatically between your phones with private end-to-end encryption.
            </p>

            {!syncConfig?.enabled ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <button
                    type="button"
                    className="btn btn--sm btn--primary"
                    disabled={syncBusy}
                    data-testid="enable-sync-btn"
                    onClick={async () => {
                      const cfg = await onEnableSync();
                      setStatusMsg("Cross-phone sync is ON! Tap 'Send Sync Link to Briar' below to pair her phone.");
                      void cfg;
                    }}
                  >
                    <Link2 size={14} />
                    <span>{syncBusy ? 'Starting Sync...' : 'Turn On Cross-Phone Sync'}</span>
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                    Already have a private household sync link (or setting up a Home Screen app)? Paste it once below:
                  </span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      type="password"
                      style={{ flex: 1, fontSize: 12.5 }}
                      value={pairLinkInput}
                      onChange={(e) => setPairLinkInput(e.target.value)}
                      placeholder="Paste private household link (#vc-sync=...)..."
                    />
                    <button
                      type="button"
                      className="btn btn--sm btn--primary"
                      disabled={!pairLinkInput.trim() || syncBusy}
                      onClick={() => {
                        const res = applyPairingInput(pairLinkInput);
                        if (!res.ok) {
                          setStatusMsg(res.error);
                          return;
                        }
                        setPairLinkInput('');
                        setStatusMsg(
                          res.kind === 'household-link'
                            ? 'Paired this device! Household sync and live AI try-on are now ready.'
                            : 'Saved your Gemini AI key on this device!',
                        );
                      }}
                    >
                      Connect
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn--sm btn--primary"
                    data-testid="share-briar-sync-btn"
                    onClick={() => void shareOrCopySyncLink(syncConfig, 'briar')}
                  >
                    <Share2 size={14} />
                    <span>Send Sync Link to Briar</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn--sm"
                    data-testid="copy-robbie-sync-btn"
                    onClick={() => void shareOrCopySyncLink(syncConfig, 'robbie')}
                  >
                    <Copy size={14} />
                    <span>Copy Link for Robbie</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn--sm"
                    disabled={syncBusy}
                    data-testid="sync-now-btn"
                    onClick={async () => {
                      await onSyncNow();
                      setStatusMsg('Synced latest outfits, trips, and edits.');
                    }}
                  >
                    <RefreshCw size={14} />
                    <span>{syncBusy ? 'Syncing...' : 'Sync Now'}</span>
                  </button>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    fontSize: 12,
                    color: 'var(--ink-2)',
                  }}
                >
                  <span>
                    {syncConfig.lastSyncedAt
                      ? `Last synced ${new Date(syncConfig.lastSyncedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
                      : 'Ready to sync'}
                    {syncConfig.gistId ? ' · Permanent Gist backup connected' : ''}
                  </span>
                  <button
                    type="button"
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      fontSize: 12,
                      color: 'var(--ink-2)',
                      textDecoration: 'underline',
                      cursor: 'pointer',
                    }}
                    onClick={() => {
                      onDisableSync();
                      setStatusMsg('Cross-phone sync paused on this device.');
                    }}
                  >
                    Turn off
                  </button>
                </div>

                {syncError && (
                  <p style={{ fontSize: 12, color: 'var(--g-red-600)', margin: 0 }}>{syncError}</p>
                )}

                <details style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>
                  <summary style={{ cursor: 'pointer', fontWeight: 500 }}>
                    Optional: Permanent GitHub Gist Cloud Backup
                  </summary>
                  <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <span>
                      Live sync works immediately with zero setup. For permanent long-term cloud backup, you can optionally paste a GitHub token with <code>gist</code> scope (stored only on your phones, never in Git):
                    </span>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        type="password"
                        style={{ flex: 1, fontSize: 12.5 }}
                        value={gistTokenInput}
                        onChange={(e) => setGistTokenInput(e.target.value)}
                        placeholder={
                          syncConfig.gistToken
                            ? '•••••••••••••••• (Saved on device)'
                            : 'ghp_... or github_pat_... (optional)'
                        }
                      />
                      <button
                        type="button"
                        className="btn btn--sm"
                        disabled={!gistTokenInput.trim() || syncBusy}
                        onClick={async () => {
                          await onSaveSyncGistToken(gistTokenInput.trim());
                          setGistTokenInput('');
                          setStatusMsg('Permanent encrypted Gist backup connected! Re-share link if already paired.');
                        }}
                      >
                        Save
                      </button>
                    </div>
                  </div>
                </details>
              </>
            )}
          </div>

          {/* AI & Studio Diagnostics */}
          {(() => {
            const hasKey = Boolean(loadDeviceGeminiKey()) || Boolean(health?.hasGeminiKey);
            return (
              <>
                <div
                  style={{
                    padding: 16,
                    borderRadius: 16,
                    border: '1px solid var(--line)',
                    background: 'var(--surface-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    fontSize: 13.5,
                  }}
                >
                  <strong>Live AI Virtual Try-On &amp; Studio Status</strong>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <CheckCircle2
                      size={15}
                      style={{
                        color: hasKey ? 'var(--g-green-600)' : 'var(--g-yellow-600)',
                      }}
                    />
                    <span>
                      Gemini AI Key (Virtual Try-On, Prompt Edits, Ways to Wear &amp; Interview):{' '}
                      <strong>{hasKey ? 'Connected on Device' : 'Not configured yet'}</strong>
                    </span>
                  </div>
                  <p style={{ fontSize: 12.5, color: 'var(--ink-2)', margin: 0 }}>
                    Saved privately on your device (never in GitHub) and included automatically in Briar’s encrypted sync link. Enable Tier-1 Pay-As-You-Go in Google AI Studio (~$0.04/render) for live Try-On &amp; Ways-to-Wear generation.
                  </p>
                </div>

                {/* Save Private Gemini Key */}
                <div className="form-field">
                  <label htmlFor="settings-api-key">Gemini API Key (Private Device + Synced to Briar)</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      id="settings-api-key"
                      type="password"
                      style={{ flex: 1 }}
                      value={apiKeyInput}
                      onChange={(e) => setApiKeyInput(e.target.value)}
                      placeholder={hasKey ? '•••••••••••••••••••• (Saved privately on device)' : 'Paste AI Studio API key...'}
                    />
                    <button
                      type="button"
                      className="btn btn--primary"
                      disabled={!apiKeyInput.trim() || savingKey}
                      onClick={async () => {
                        setSavingKey(true);
                        try {
                          const trimmed = apiKeyInput.trim();
                          saveDeviceGeminiKey(trimmed);
                          await onSaveApiKey(trimmed).catch(() => undefined);
                          if (syncConfig?.enabled) {
                            await onSyncNow().catch(() => undefined);
                          }
                          setApiKeyInput('');
                          setStatusMsg(
                            syncConfig?.enabled
                              ? 'Gemini API key saved privately & synced encrypted to Briar’s device!'
                              : 'Gemini API key saved privately on this device!',
                          );
                        } finally {
                          setSavingKey(false);
                        }
                      }}
                    >
                      <KeyRound size={15} />
                      Save
                    </button>
                  </div>
                </div>
              </>
            );
          })()}

          {/* Briar's Sunday Live Interview & Synced Notes */}
          {onOpenBriarInterview && (
            <div
              style={{
                padding: 16,
                borderRadius: 16,
                border: '1px solid rgba(26, 115, 232, 0.25)',
                background: 'var(--accent-soft)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <strong style={{ fontSize: 14 }}>Briar’s Live Feedback Interview &amp; Notes</strong>
                {briarInterviewCount > 0 && (
                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: 999,
                      background: 'var(--surface)',
                      color: 'var(--accent)',
                    }}
                  >
                    {briarInterviewCount} {briarInterviewCount === 1 ? 'session' : 'sessions'} saved
                  </span>
                )}
              </div>
              <p style={{ fontSize: 12.5, color: 'var(--ink-2)', margin: 0 }}>
                Launch the live AI video/voice interview dock for Briar’s Sunday test, or view &amp; export synced interview transcripts and notes.
              </p>
              <div>
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={() => {
                    onClose();
                    onOpenBriarInterview();
                  }}
                >
                  <Sparkles size={14} />
                  <span>
                    {briarInterviewCount > 0
                      ? `Open Interview Studio & Notes (${briarInterviewCount})`
                      : 'Start Briar’s Live Interview'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Sample Data Toggle */}
          {store.items.length > 0 && (
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '12px 14px',
                borderRadius: 14,
                border: '1px solid var(--line)',
                cursor: 'pointer',
              }}
            >
              <span style={{ fontSize: 14 }}>
                Include 8 showcase sample items alongside my real closet ({store.items.length} items)
              </span>
              <input
                type="checkbox"
                checked={showSamplesWhenNonEmpty}
                onChange={onToggleShowSamples}
              />
            </label>
          )}

          {/* Data Portability (JSON / CSV Export & Import) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <strong style={{ fontSize: 14 }}>Own Your Data (Export &amp; Backup)</strong>
            <p style={{ fontSize: 13, color: 'var(--ink-2)' }}>
              Export your complete wardrobe catalog, metadata, and Gmail approval queue as portable JSON or spreadsheet-ready CSV.
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn--sm" onClick={handleExportJson}>
                <Download size={14} />
                Export JSON
              </button>
              <button type="button" className="btn btn--sm" onClick={handleExportCsv}>
                <Download size={14} />
                Export CSV
              </button>
              <input
                ref={importRef}
                type="file"
                accept="application/json"
                hidden
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const txt = await f.text();
                  const parsed = JSON.parse(txt) as Partial<ClosetStoreData>;
                  await onImportBackup(parsed);
                  setStatusMsg('Backup imported successfully.');
                  e.currentTarget.value = '';
                }}
              />
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => importRef.current?.click()}
              >
                <Upload size={14} />
                Import JSON
              </button>
            </div>
          </div>

          {statusMsg && (
            <div className="notice-banner" style={{ marginBottom: 0 }}>
              <span className="notice-banner__text">{statusMsg}</span>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
