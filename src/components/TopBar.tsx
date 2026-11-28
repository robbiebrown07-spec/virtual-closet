import React, { useEffect, useState } from 'react';
import { Pencil, Plus, Settings, Smartphone } from 'lucide-react';
import type { OwnerId, PrimaryView } from '../types';
import { AppMark } from './AppMark';

interface TopBarProps {
  activeOwner: OwnerId;
  onSelectOwner: (owner: OwnerId) => void;
  activeView: PrimaryView;
  onSelectView: (view: PrimaryView) => void;
  pendingEmailsCount: number;
  editMode: boolean;
  onToggleEditMode: () => void;
  onOpenSettings: () => void;
  onAddClothing?: () => void;
  showInstallButton?: boolean;
  onOpenInstallApp?: () => void;
  savedPulse?: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeOwner,
  onSelectOwner,
  activeView,
  onSelectView,
  pendingEmailsCount,
  editMode,
  onToggleEditMode,
  onOpenSettings,
  onAddClothing,
  showInstallButton = false,
  onOpenInstallApp,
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

  return (
    <>
      <div className="ios-top-edge-strip" aria-hidden="true" />
      <header className={`topbar ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="container topbar__inner">
          <div className="topbar__brand-row">
            <div style={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
              <button
                id="btn-brand-home"
                type="button"
                className="topbar__brand"
                onClick={() => onSelectView('tryon')}
              >
                <AppMark size={30} />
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
                <span
                  style={{
                    marginLeft: 8,
                    fontSize: 12,
                    fontWeight: 600,
                    color: 'var(--g-green-600)',
                  }}
                  aria-live="polite"
                >
                  Saved
                </span>
              )}
            </div>

            <div className="topbar__mobile-actions">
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
              {showInstallButton && onOpenInstallApp && (
                <button
                  id="btn-install-mobile"
                  type="button"
                  className="topbar-icon-btn"
                  onClick={onOpenInstallApp}
                  title="Add Virtual Closet to Home Screen"
                  aria-label="Add to Home Screen"
                >
                  <Smartphone size={15} />
                </button>
              )}
              <button
                id="btn-edit-mobile"
                type="button"
                className={`topbar-icon-btn ${editMode ? 'is-active' : ''}`}
                onClick={onToggleEditMode}
                title="Toggle inline copy editing"
                aria-label="Toggle inline copy editing"
              >
                <Pencil size={15} />
              </button>
              <button
                id="btn-settings-mobile"
                type="button"
                className="topbar-icon-btn"
                onClick={onOpenSettings}
                title="Settings & Backup"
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
              {showInstallButton && onOpenInstallApp && (
                <button
                  id="btn-install-desktop"
                  type="button"
                  className="topbar-icon-btn"
                  onClick={onOpenInstallApp}
                  title="Add Virtual Closet to Phone Home Screen"
                  aria-label="Add to Phone Home Screen"
                >
                  <Smartphone size={15} />
                </button>
              )}
              <button
                id="btn-edit-desktop"
                type="button"
                className={`topbar-icon-btn ${editMode ? 'is-active' : ''}`}
                onClick={onToggleEditMode}
                title="Toggle inline headline/copy editing"
                aria-label="Toggle inline copy editing"
              >
                <Pencil size={15} />
              </button>
              <button
                id="btn-settings-desktop"
                type="button"
                className="topbar-icon-btn"
                onClick={onOpenSettings}
                title="Settings & Backup"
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
