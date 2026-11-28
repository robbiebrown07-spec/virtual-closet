import React, { useState } from 'react';
import { Eye, EyeOff, Layers, Moon, Search, Sparkles, StickyNote, Sun, X } from 'lucide-react';

interface CornerDockProps {
  onOpenGemini: () => void;
  onFocusSearch: () => void;
  peekOriginals: boolean;
  onTogglePeekOriginals: () => void;
  privacyBlur: boolean;
  onTogglePrivacyBlur: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  scratchpadNotes: string;
  onSaveScratchpad: (notes: string) => void;
}

export const CornerDock: React.FC<CornerDockProps> = ({
  onOpenGemini,
  onFocusSearch,
  peekOriginals,
  onTogglePeekOriginals,
  privacyBlur,
  onTogglePrivacyBlur,
  darkMode,
  onToggleDarkMode,
  scratchpadNotes,
  onSaveScratchpad,
}) => {
  const [notesOpen, setNotesOpen] = useState(false);
  const [draft, setDraft] = useState(scratchpadNotes);

  return (
    <>
      {notesOpen && (
        <div className="scratchpad-popover" role="dialog" aria-label="Closet scratchpad notes">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <strong style={{ fontSize: 13.5 }}>Wardrobe Scratchpad</strong>
            <button
              type="button"
              className="btn btn--sm"
              style={{ width: 28, height: 28, padding: 0 }}
              onClick={() => setNotesOpen(false)}
              aria-label="Close scratchpad"
            >
              <X size={14} />
            </button>
          </div>
          <p style={{ fontSize: 12, color: 'var(--ink-2)' }}>
            Jot tailoring reminders, outfit combination ideas, or gaps to fill. Auto-saves on blur.
          </p>
          <textarea
            rows={5}
            value={draft}
            placeholder="e.g., Hem club-navy trousers 0.5 in · Pair Donegal crew with selvedge jeans..."
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => onSaveScratchpad(draft)}
            style={{
              width: '100%',
              borderRadius: 12,
              border: '1px solid var(--line-strong)',
              padding: '10px 12px',
              background: 'var(--bg)',
              fontSize: 13.5,
              resize: 'vertical',
            }}
          />
        </div>
      )}

      <aside className="corner-dock" aria-label="Quick wardrobe utilities">
        <button
          id="dock-gemini"
          type="button"
          className="corner-dock__btn is-active"
          onClick={onOpenGemini}
          title="Ask Gemini Search & Outfit Stylist (⌘K)"
          aria-label="Ask Gemini Search and Outfit Stylist"
        >
          <Sparkles size={17} />
        </button>

        <button
          id="dock-search"
          type="button"
          className="corner-dock__btn"
          onClick={onFocusSearch}
          title="Search wardrobe (/)"
          aria-label="Search wardrobe"
        >
          <Search size={17} />
        </button>

        <button
          id="dock-peek-originals"
          type="button"
          className={`corner-dock__btn ${peekOriginals ? 'is-active' : ''}`}
          onClick={onTogglePeekOriginals}
          title={peekOriginals ? 'Showing Original Photos — click for Studio Flat-Lays' : 'Peek Original Photos vs. Studio Flat-Lays'}
          aria-label="Toggle original photos vs studio flat-lays"
        >
          <Layers size={17} />
        </button>

        <button
          id="dock-privacy-blur"
          type="button"
          className={`corner-dock__btn ${privacyBlur ? 'is-active' : ''}`}
          onClick={onTogglePrivacyBlur}
          title={privacyBlur ? 'Privacy Blur ON (prices blurred)' : 'Blur purchase prices'}
          aria-label="Toggle privacy blur"
        >
          {privacyBlur ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>

        <button
          id="dock-theme"
          type="button"
          className={`corner-dock__btn ${darkMode ? 'is-active' : ''}`}
          onClick={onToggleDarkMode}
          title="Toggle light / dark theme"
          aria-label="Toggle dark mode"
        >
          {darkMode ? <Sun size={17} /> : <Moon size={17} />}
        </button>

        <button
          id="dock-notes"
          type="button"
          className={`corner-dock__btn ${notesOpen ? 'is-active' : ''}`}
          onClick={() => {
            setDraft(scratchpadNotes);
            setNotesOpen((v) => !v);
          }}
          title="Wardrobe Scratchpad Notes"
          aria-label="Open wardrobe scratchpad"
        >
          <StickyNote size={17} />
        </button>
      </aside>
    </>
  );
};
