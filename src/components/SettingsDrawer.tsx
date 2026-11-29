import React, { useRef, useState } from 'react';
import { CheckCircle2, Download, KeyRound, Pencil, Smartphone, Upload, X } from 'lucide-react';
import type { ApiHealthStatus, ClosetStoreData } from '../types';

interface SettingsDrawerProps {
  health: ApiHealthStatus | null;
  store: ClosetStoreData;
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
  const [savingKey, setSavingKey] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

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
          <h2 style={{ fontSize: 19 }}>Settings, AI Studio &amp; Data</h2>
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
          {/* Quick App Options (Moved out of TopBar to keep header calm & clean) */}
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
          </div>

          {/* AI & Studio Diagnostics */}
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
            <strong>Live Studio Pipeline Status</strong>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <CheckCircle2
                size={15}
                style={{
                  color: health?.hasGeminiKey ? 'var(--g-green-600)' : 'var(--g-yellow-600)',
                }}
              />
              <span>
                Gemini Vision Categorization ({health?.geminiVisionModel ?? 'gemini-3.5-flash'}):{' '}
                <strong>{health?.hasGeminiKey ? 'Connected' : 'Missing API key'}</strong>
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <CheckCircle2
                size={15}
                style={{
                  color: health?.studioCutoutReady ? 'var(--g-green-600)' : 'var(--g-yellow-600)',
                }}
              />
              <span>
                U2-Net White-Studio Cutout &amp; Wrinkle Press:{' '}
                <strong>{health?.studioCutoutReady ? 'Active (#FFFFFF)' : 'Fallback'}</strong>
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <CheckCircle2
                size={15}
                style={{
                  color: health?.gmailConnected ? 'var(--g-green-600)' : 'var(--ink-muted)',
                }}
              />
              <span>
                Gmail Purchase &amp; Return Scanner:{' '}
                <strong>{health?.gmailConnected ? 'Connected' : 'Manual paste mode'}</strong>
              </span>
            </div>
            {health?.geminiImageAvailable === 'free-tier-quota' && (
              <p style={{ fontSize: 12.5, color: 'var(--ink-2)', marginTop: 4 }}>
                Note: Your AI Studio key is currently on Free Tier (which has full Vision &amp; Receipt quota; local U2-Net Studio Cutout handles instant <code>#FFFFFF</code> isolation, and enabling Tier-1 Pay-As-You-Go in AI Studio unlocks full generative Gemini Image re-draping).
              </p>
            )}
          </div>

          {/* Update Server Gemini Key */}
          <div className="form-field">
            <label htmlFor="settings-api-key">Update Server Gemini API Key</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                id="settings-api-key"
                type="password"
                style={{ flex: 1 }}
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={health?.hasGeminiKey ? '•••••••••••••••••••• (Saved on server)' : 'Paste AI Studio API key...'}
              />
              <button
                type="button"
                className="btn btn--primary"
                disabled={!apiKeyInput.trim() || savingKey}
                onClick={async () => {
                  setSavingKey(true);
                  try {
                    await onSaveApiKey(apiKeyInput.trim());
                    setApiKeyInput('');
                    setStatusMsg('Gemini API key saved to server .env.local.');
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
