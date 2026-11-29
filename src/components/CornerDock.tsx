import React from 'react';
import { Search } from 'lucide-react';

interface CornerDockProps {
  isOpen: boolean;
  onToggleGemini: () => void;
}

export const CornerDock: React.FC<CornerDockProps> = ({ isOpen, onToggleGemini }) => {
  return (
    <aside className="corner-dock" aria-label="Search and Ask Gemini">
      <button
        id="dock-gemini"
        type="button"
        className={`corner-dock__btn ${isOpen ? 'is-active' : ''}`}
        onClick={onToggleGemini}
        title="Search closet or ask Gemini (⌘K or /)"
        aria-label="Search closet or ask Gemini"
        aria-expanded={isOpen}
      >
        <Search size={18} />
      </button>
    </aside>
  );
};
