import React from 'react';

interface AppMarkProps {
  size?: number;
  className?: string;
}

/**
 * Clean, single-color sculpted wishbone hanger mark (nothing hanging off the bar).
 * Uses `var(--accent)` so the exact same signature blue ties together the hanger
 * mark, top hairline, active profile/tab pills, and selection accents across the site.
 */
export const AppMark: React.FC<AppMarkProps> = ({ size = 30, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    style={{ color: 'var(--accent)', flexShrink: 0 }}
    aria-hidden="true"
  >
    {/* Single-color swivel hook */}
    <path
      d="M18 13.2V11.1C18 9.9 18.75 9.15 19.8 8.6C21.15 7.9 22 6.75 22 5.35C22 3.55 20.4 2.3 18.3 2.3C16.45 2.3 15.05 3.4 14.8 4.95"
      stroke="currentColor"
      strokeWidth="2.35"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Subtle collar join */}
    <path
      d="M16.1 13.2H19.9"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
    />
    {/* Clean sculpted hanger shoulders & horizontal bar — nothing hanging off */}
    <path
      d="M18 13.6C13.85 14.35 7.9 18.25 3.9 21.75C2.55 22.95 3.4 25.15 5.2 25.15H30.8C32.6 25.15 33.45 22.95 32.1 21.75C28.1 18.25 22.15 14.35 18 13.6Z"
      stroke="currentColor"
      strokeWidth="2.35"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const LoadingMark: React.FC<{ label?: string }> = ({ label = 'Loading Virtual Closet' }) => (
  <div
    role="status"
    aria-label={label}
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 10,
      padding: '24px 0',
      color: 'var(--accent)',
    }}
  >
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8" fill="currentColor" />
    </svg>
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" style={{ opacity: 0.65 }}>
      <circle cx="12" cy="12" r="8" fill="currentColor" />
    </svg>
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" style={{ opacity: 0.35 }}>
      <circle cx="12" cy="12" r="8" fill="currentColor" />
    </svg>
  </div>
);
