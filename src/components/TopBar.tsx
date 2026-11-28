import React, { useEffect, useState } from 'react';
import { Pencil, Settings } from 'lucide-react';
import type { PrimaryView } from '../types';
import { AppMark } from './AppMark';

interface TopBarProps {
  activeView: PrimaryView;
  onSelectView: (view: PrimaryView) => void;
  pendingEmailsCount: number;
  editMode: boolean;
  onToggleEditMode: () => void;
  onOpenSettings: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  onSelectView,
  pendingEmailsCount,
  editMode,
  onToggleEditMode,
  onOpenSettings,
}) => {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navItems: Array<{ id: PrimaryView; label: string; badge?: number }> = [
    { id: 'closet', label: 'Closet' },
    { id: 'tryon', label: '3D Try-On' },
    { id: 'upload', label: 'Upload' },
    { id: 'inbox', label: 'Emails', badge: pendingEmailsCount > 0 ? pendingEmailsCount : undefined },
    { id: 'insights', label: 'Breakdown' },
  ];

  return (
    <>
      <div className="ios-top-edge-strip" aria-hidden="true" />
      <header className={`topbar ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="container topbar__inner">
          <div className="topbar__brand-row">
            <button
              id="btn-brand-home"
              type="button"
              className="topbar__brand"
              onClick={() => onSelectView('closet')}
            >
              <AppMark size={42} />
              <div>
                <div className="topbar__title">Virtual Closet</div>
                <div className="topbar__subtitle">Robbie’s wardrobe &amp; studio flat-lay catalog</div>
              </div>
            </button>

            <div className="topbar__mobile-actions">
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
                title="Settings, Sync & Export"
                aria-label="Settings"
              >
                <Settings size={16} />
              </button>
            </div>
          </div>

          <div className="topbar__right">
            <nav className="segmented-tabs" role="tablist" aria-label="Primary navigation">
              {navItems.map((item) => {
                const active = activeView === item.id;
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
                title="Settings, Sync & Export"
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
