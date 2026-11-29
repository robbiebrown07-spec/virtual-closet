import React, { useEffect, useState } from 'react';
import { Flag, Plus, Settings } from 'lucide-react';
import type { OwnerId, PrimaryView } from '../types';
import { AppMark } from './AppMark';

interface TopBarProps {
  activeOwner: OwnerId;
  onSelectOwner: (owner: OwnerId) => void;
  activeView: PrimaryView;
  onSelectView: (view: PrimaryView) => void;
  pendingEmailsCount: number;
  flaggedCount?: number;
  onOpenFlagged?: () => void;
  onOpenSettings: () => void;
  onAddClothing?: () => void;
  savedPulse?: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeOwner,
  onSelectOwner,
  activeView,
  onSelectView,
  pendingEmailsCount,
  flaggedCount = 0,
  onOpenFlagged,
  onOpenSettings,
  onAddClothing,
  savedPulse = false,
}) => {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navItems: Array<{ id: PrimaryView; label: string; badge?: number }> = [
    { id: 'tryon', label: 'Outfit Builder' },
    {
      id: 'closet',
      label: 'Full Closet',
      badge: activeOwner === 'robbie' && pendingEmailsCount > 0 ? pendingEmailsCount : undefined,
    },
    { id: 'colors', label: 'Your Colors' },
    { id: 'trips', label: 'Trip Planner' },
  ];

  const flaggedBtnStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    height: 32,
    padding: '0 10px',
    borderRadius: 999,
    border: '1px solid #f5c2c0',
    background: '#fce8e6',
    color: '#c5221f',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
    flexShrink: 0,
  };

  return (
    <>
      <div className="ios-top-edge-strip" aria-hidden="true" />
      <header className={`topbar ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="container topbar__inner">
          <div className="topbar__brand-row">
            <div style={{ display: 'flex', alignItems: 'center', minWidth: 0, flexShrink: 0 }}>
              <button
                id="btn-brand-home"
                type="button"
                className="topbar__brand"
                onClick={() => onSelectView('tryon')}
              >
                <AppMark size={26} />
                <div className="topbar__title">Virtual Closet</div>
              </button>

              <div className="owner-switch" role="group" aria-label="Switch closet owner">
                <button
                  type="button"
                  className={`owner-switch__btn ${activeOwner === 'robbie' ? 'is-active' : ''}`}
                  onClick={() => onSelectOwner('robbie')}
                  aria-pressed={activeOwner === 'robbie'}
                >
                  Robbie
                </button>
                <button
                  type="button"
                  className={`owner-switch__btn ${activeOwner === 'briar' ? 'is-active' : ''}`}
                  onClick={() => onSelectOwner('briar')}
                  aria-pressed={activeOwner === 'briar'}
                >
                  Briar
                </button>
              </div>

              {savedPulse && (
                <span className="topbar__saved-pill" aria-live="polite">
                  Saved
                </span>
              )}
            </div>

            <div className="topbar__mobile-actions">
              {onOpenFlagged && flaggedCount > 0 && (
                <button
                  id="btn-flagged-mobile"
                  type="button"
                  style={flaggedBtnStyle}
                  onClick={onOpenFlagged}
                  title="View flagged items to fix"
                  aria-label={`View ${flaggedCount} flagged items`}
                >
                  <Flag size={13} fill="currentColor" />
                  <span>{flaggedCount}</span>
                </button>
              )}
              {onAddClothing && (
                <button
                  id="btn-add-mobile"
                  type="button"
                  className={`topbar-icon-btn ${activeView === 'upload' ? 'is-active' : ''}`}
                  onClick={onAddClothing}
                  title="Add Clothing"
                  aria-label="Add Clothing"
                >
                  <Plus size={16} />
                </button>
              )}
              <button
                id="btn-settings-mobile"
                type="button"
                className="topbar-icon-btn"
                onClick={onOpenSettings}
                title="Settings & App Options"
                aria-label="Settings"
              >
                <Settings size={16} />
              </button>
            </div>
          </div>

          <div className="topbar__right">
            <nav className="segmented-tabs" role="tablist" aria-label="Primary navigation">
              {navItems.map((item) => {
                const active =
                  activeView === item.id ||
                  (item.id === 'closet' && (activeView === 'upload' || activeView === 'inbox'));
                return (
                  <button
                    key={item.id}
                    id={`tab-${item.id}`}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`segmented-tabs__tab ${active ? 'is-active' : ''}`}
                    onClick={() => onSelectView(item.id)}
                  >
                    <span>{item.label}</span>
                    {item.badge !== undefined && (
                      <span className="segmented-tabs__badge">{item.badge}</span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="topbar__desktop-actions">
              {onOpenFlagged && flaggedCount > 0 && (
                <button
                  id="btn-flagged-desktop"
                  type="button"
                  style={flaggedBtnStyle}
                  onClick={onOpenFlagged}
                  title="View flagged items to fix"
                  aria-label={`View ${flaggedCount} flagged items`}
                >
                  <Flag size={13} fill="currentColor" />
                  <span>Flagged ({flaggedCount})</span>
                </button>
              )}
              {onAddClothing && (
                <button
                  id="btn-add-desktop"
                  type="button"
                  className={`topbar-icon-btn ${activeView === 'upload' ? 'is-active' : ''}`}
                  onClick={onAddClothing}
                  title="Add Clothing"
                  aria-label="Add Clothing"
                >
                  <Plus size={16} />
                </button>
              )}
              <button
                id="btn-settings-desktop"
                type="button"
                className="topbar-icon-btn"
                onClick={onOpenSettings}
                title="Settings & App Options"
                aria-label="Settings"
              >
                <Settings size={16} />
              </button>
            </div>
          </div>
        </div>
      </header>
    </>
  );
};
