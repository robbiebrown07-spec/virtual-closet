import React, { useEffect } from 'react';
import { Check, Download, Share, Smartphone, PlusSquare, X } from 'lucide-react';
import { AppMark } from './AppMark';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface InstallAppModalProps {
  deferredPrompt: BeforeInstallPromptEvent | null;
  onTriggerNativeInstall: () => void;
  onClose: () => void;
}

export const InstallAppModal: React.FC<InstallAppModalProps> = ({
  deferredPrompt,
  onTriggerNativeInstall,
  onClose,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-app-title"
      onClick={onClose}
      style={{ alignItems: 'center', justifyContent: 'center', padding: 16 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 460,
          maxHeight: '90dvh',
          overflowY: 'auto',
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 24,
          padding: '22px 22px 20px',
          boxShadow: 'var(--shadow-2)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 12,
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 2px 8px rgba(37, 99, 235, 0.12)',
                flexShrink: 0,
              }}
            >
              <AppMark size={30} />
            </div>
            <div>
              <h2
                id="install-app-title"
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 19,
                  fontWeight: 600,
                  margin: 0,
                  color: 'var(--ink)',
                }}
              >
                Add Virtual Closet to Phone
              </h2>
              <div style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 2 }}>
                Full-screen iPhone &amp; Android Home Screen App
              </div>
            </div>
          </div>

          <button
            type="button"
            className="topbar-icon-btn"
            onClick={onClose}
            aria-label="Close install instructions"
          >
            <X size={16} />
          </button>
        </div>

        {deferredPrompt && (
          <button
            type="button"
            className="btn btn--primary"
            style={{ width: '100%', justifyContent: 'center', marginBottom: 16, height: 44 }}
            onClick={onTriggerNativeInstall}
          >
            <Download size={16} />
            <span>Install App Now (1 Tap)</span>
          </button>
        )}

        <div
          style={{
            background: 'var(--bg-band)',
            border: '1px solid var(--line)',
            borderRadius: 16,
            padding: '14px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <div
            style={{
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              color: 'var(--accent)',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Smartphone size={14} />
            <span>iPhone (Safari) — 2 Quick Steps</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <span
              style={{
                width: 22,
                height: 22,
                borderRadius: 999,
                background: 'var(--accent-soft)',
                color: 'var(--accent)',
                fontSize: 12,
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                marginTop: 1,
              }}
            >
              1
            </span>
            <div style={{ fontSize: 13, color: 'var(--ink)', lineHeight: 1.45 }}>
              Open your hosted app link in <strong>Safari</strong> and tap the{' '}
              <strong>Share</strong> button{' '}
              <Share size={13} style={{ display: 'inline', verticalAlign: '-2px' }} /> in the bottom
              bar.
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <span
              style={{
                width: 22,
                height: 22,
                borderRadius: 999,
                background: 'var(--accent-soft)',
                color: 'var(--accent)',
                fontSize: 12,
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                marginTop: 1,
              }}
            >
              2
            </span>
            <div style={{ fontSize: 13, color: 'var(--ink)', lineHeight: 1.45 }}>
              Scroll down and tap <strong>Add to Home Screen</strong>{' '}
              <PlusSquare size={13} style={{ display: 'inline', verticalAlign: '-2px' }} />, then tap{' '}
              <strong>Add</strong>.
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              paddingTop: 8,
              borderTop: '1px solid var(--line)',
              fontSize: 12,
              color: 'var(--ink-2)',
            }}
          >
            <Check size={14} style={{ color: 'var(--g-green-600)', flexShrink: 0 }} />
            <span>
              Launches full-screen with your blue hanger icon, works offline, and saves your outfits
              &amp; suitcase on-device.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
