import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, Loader2, MapPin, X } from 'lucide-react';
import {
  getLocalCitySuggestions,
  rememberCityCoords,
  searchWorldwideCities,
  type CityDestinationOption,
} from '../lib/trip-weather';

interface DestinationAutocompleteInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  onSelectCity?: (option: CityDestinationOption) => void;
  onPressEnter?: () => void;
  savedLocations?: string[];
  placeholder?: string;
  height?: number;
  borderRadius?: number;
  ariaLabel?: string;
}

export const DestinationAutocompleteInput: React.FC<DestinationAutocompleteInputProps> = ({
  value,
  onChange,
  onSelectCity,
  onPressEnter,
  savedLocations = [],
  placeholder = 'Select or type a city (e.g., Bellport, London, Scottsdale)…',
  height = 36,
  borderRadius = 10,
  ariaLabel = 'Trip destination city',
}) => {
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [open, setOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(-1);
  const [remoteOptions, setRemoteOptions] = useState<CityDestinationOption[]>([]);
  const [searchingRemote, setSearchingRemote] = useState(false);

  const localOptions = useMemo(
    () => getLocalCitySuggestions(value, savedLocations, value.trim() ? 8 : 14),
    [value, savedLocations],
  );

  // Debounced worldwide city lookup once user types >= 2 characters
  useEffect(() => {
    const trimmed = value.trim();
    if (!open || trimmed.length < 2) {
      return;
    }

    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchingRemote(true);
      const hits = await searchWorldwideCities(trimmed, ctrl.signal);
      if (!ctrl.signal.aborted) {
        setRemoteOptions(hits);
        setSearchingRemote(false);
      }
    }, 180);

    return () => {
      ctrl.abort();
      window.clearTimeout(timer);
    };
  }, [value, open]);

  const combinedOptions = useMemo(() => {
    const trimmed = value.trim();
    const seen = new Set<string>();
    const merged: CityDestinationOption[] = [];

    for (const opt of localOptions) {
      const k = opt.label.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      merged.push(opt);
    }

    if (trimmed.length >= 2) {
      for (const opt of remoteOptions) {
        const k = opt.label.toLowerCase();
        if (seen.has(k)) continue;
        seen.add(k);
        merged.push(opt);
        if (merged.length >= 12) break;
      }
    }

    return merged;
  }, [localOptions, remoteOptions, value]);

  // Close dropdown on outside click
  useEffect(() => {
    if (!open) return;
    const onDocMouseDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, [open]);

  const handlePick = (opt: CityDestinationOption) => {
    rememberCityCoords(opt.label, opt.lat, opt.lon);
    onChange(opt.label);
    setOpen(false);
    setHighlightedIdx(-1);
    onSelectCity?.(opt);
  };

  const activeIdx =
    highlightedIdx >= 0 && highlightedIdx < combinedOptions.length ? highlightedIdx : -1;

  return (
    <div
      ref={rootRef}
      style={{
        position: 'relative',
        marginTop: 4,
        width: '100%',
      }}
    >
      <div
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          width: '100%',
        }}
      >
        <MapPin
          size={13}
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: 10,
            color: 'var(--ink-2)',
            pointerEvents: 'none',
          }}
        />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            const nextVal = e.target.value;
            if (nextVal.trim().length < 2) {
              setRemoteOptions([]);
              setSearchingRemote(false);
            }
            onChange(nextVal);
            setOpen(true);
            setHighlightedIdx(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              if (!open) {
                setOpen(true);
                setHighlightedIdx(0);
              } else if (combinedOptions.length > 0) {
                setHighlightedIdx((prev) => (prev + 1) % combinedOptions.length);
              }
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              if (open && combinedOptions.length > 0) {
                setHighlightedIdx((prev) =>
                  prev <= 0 ? combinedOptions.length - 1 : prev - 1,
                );
              }
            } else if (e.key === 'Escape') {
              if (open) {
                e.preventDefault();
                setOpen(false);
                setHighlightedIdx(-1);
              }
            } else if (e.key === 'Enter') {
              if (open && activeIdx >= 0 && combinedOptions[activeIdx]) {
                e.preventDefault();
                handlePick(combinedOptions[activeIdx]);
              } else if (onPressEnter) {
                e.preventDefault();
                setOpen(false);
                onPressEnter();
              }
            }
          }}
          style={{
            width: '100%',
            height,
            padding: value ? '0 54px 0 30px' : '0 32px 0 30px',
            borderRadius,
            border: open ? '1px solid var(--accent)' : '1px solid var(--line-strong)',
            background: 'var(--bg)',
            color: 'var(--ink)',
            fontSize: 13,
            outline: 'none',
          }}
        />

        {value && (
          <button
            type="button"
            aria-label="Clear destination"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onChange('');
              setRemoteOptions([]);
              setSearchingRemote(false);
              setOpen(true);
              setHighlightedIdx(-1);
              inputRef.current?.focus();
            }}
            style={{
              position: 'absolute',
              right: 26,
              width: 22,
              height: 22,
              borderRadius: '50%',
              border: 'none',
              background: 'transparent',
              color: 'var(--ink-2)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            <X size={13} />
          </button>
        )}

        <button
          type="button"
          aria-label={open ? 'Hide destination options' : 'Show destination options'}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setOpen((prev) => {
              const next = !prev;
              if (next) inputRef.current?.focus();
              return next;
            });
          }}
          style={{
            position: 'absolute',
            right: 4,
            width: 24,
            height: 24,
            borderRadius: 8,
            border: 'none',
            background: 'transparent',
            color: 'var(--ink-2)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            padding: 0,
          }}
        >
          <ChevronDown
            size={14}
            style={{
              transform: open ? 'rotate(180deg)' : 'none',
              transition: 'transform 150ms ease',
            }}
          />
        </button>
      </div>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Destination city suggestions"
          style={{
            position: 'absolute',
            top: 'calc(100% + 5px)',
            left: 0,
            right: 0,
            minWidth: 250,
            maxHeight: 270,
            overflowY: 'auto',
            background: 'var(--surface)',
            border: '1px solid var(--line-strong)',
            borderRadius: 14,
            boxShadow: 'var(--shadow-2)',
            padding: 6,
            zIndex: 45,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
              padding: '4px 8px 6px',
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: '0.05em',
              textTransform: 'uppercase',
              color: 'var(--ink-2)',
            }}
          >
            <span>{value.trim() ? 'Matching Cities' : 'Select a Destination'}</span>
            {searchingRemote && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 500 }}>
                <Loader2 size={11} className="spin" /> Searching…
              </span>
            )}
          </div>

          {combinedOptions.length === 0 ? (
            <div style={{ padding: '10px 10px', fontSize: 12.5, color: 'var(--ink-2)' }}>
              {searchingRemote
                ? `Looking up “${value.trim()}”…`
                : `Press Enter to use “${value.trim()}”`}
            </div>
          ) : (
            combinedOptions.map((opt, idx) => {
              const isActive = idx === activeIdx;
              const isSelected = value.trim().toLowerCase() === opt.label.toLowerCase();
              return (
                <button
                  key={opt.label}
                  type="button"
                  role="option"
                  aria-selected={isSelected || isActive}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setHighlightedIdx(idx)}
                  onClick={() => handlePick(opt)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 9,
                    padding: '7px 9px',
                    borderRadius: 10,
                    border: 'none',
                    textAlign: 'left',
                    background: isActive || isSelected ? 'var(--accent-soft)' : 'transparent',
                    color: 'var(--ink)',
                    cursor: 'pointer',
                  }}
                >
                  <MapPin
                    size={13}
                    style={{
                      flexShrink: 0,
                      color: isActive || isSelected ? 'var(--accent)' : 'var(--ink-2)',
                    }}
                  />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontSize: 13,
                        fontWeight: isSelected ? 700 : 600,
                        color: isActive || isSelected ? 'var(--accent)' : 'var(--ink)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {opt.label}
                    </div>
                    <div
                      style={{
                        fontSize: 11.5,
                        color: 'var(--ink-2)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {opt.subtitle}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
