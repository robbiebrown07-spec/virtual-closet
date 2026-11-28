import React from 'react';
import { RotateCcw } from 'lucide-react';

interface EditableTextProps {
  id: string;
  fallback: string;
  tag?: 'h1' | 'h2' | 'p' | 'span';
  className?: string;
  editMode: boolean;
  overrides: Record<string, string>;
  onSaveOverride: (id: string, nextValue: string | null) => void;
}

export const EditableText: React.FC<EditableTextProps> = ({
  id,
  fallback,
  tag = 'span',
  className = '',
  editMode,
  overrides,
  onSaveOverride,
}) => {
  const value = overrides[id] ?? fallback;
  const hasOverride = overrides[id] !== undefined && overrides[id] !== fallback;
  const Tag = tag;

  if (!editMode) {
    return <Tag className={className}>{value}</Tag>;
  }

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <Tag
        className={`${className} editable-block is-editing`}
        contentEditable
        suppressContentEditableWarning
        onBlur={(e) => {
          const text = (e.currentTarget.textContent ?? '').trim();
          onSaveOverride(id, text && text !== fallback ? text : null);
        }}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault();
            (e.currentTarget as HTMLElement).blur();
          }
        }}
      >
        {value}
      </Tag>
      {hasOverride && (
        <button
          type="button"
          className="btn btn--sm"
          style={{ height: 26, padding: '0 8px', fontSize: 11 }}
          onClick={() => onSaveOverride(id, null)}
          title="Reset to default copy"
        >
          <RotateCcw size={11} />
          Reset
        </button>
      )}
    </span>
  );
};
