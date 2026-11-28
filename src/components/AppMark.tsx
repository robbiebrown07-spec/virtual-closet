import React from 'react';

interface AppMarkProps {
  size?: number;
  className?: string;
}

/**
 * Refined architectural Savile Row hanger mark:
 * Warm brass swivel hook, sculpted sloped shoulders, and three crisp woven
 * fabric swatch tabs draped cleanly over the crossbar.
 */
export const AppMark: React.FC<AppMarkProps> = ({ size = 32, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Brass swivel hook */}
    <path
      d="M18 11.4V9.9C18 8.9 18.65 8.2 19.6 7.75C20.9 7.15 21.65 6.1 21.65 4.85C21.65 3.15 20.15 2 18.2 2C16.45 2 15.1 3 14.85 4.45"
      stroke="#d98a1b"
      strokeWidth="2.1"
      strokeLinecap="round"
    />
    {/* Brass neck collar ferrule */}
    <rect x="16.2" y="10.8" width="3.6" height="2.2" rx="1" fill="#d98a1b" />

    {/* Sculpted tailored wooden/ink wishbone shoulders & crossbar */}
    <path
      d="M18 12.8C14.1 13.4 8.2 16.9 4.2 20.2C2.9 21.25 3.65 23.3 5.35 23.3H30.65C32.35 23.3 33.1 21.25 31.8 20.2C27.8 16.9 21.9 13.4 18 12.8Z"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeLinejoin="round"
    />

    {/* Three crisp folded garment swatches draped over the trouser bar */}
    <rect x="10.2" y="22.1" width="4.4" height="7.4" rx="1.3" fill="#244232" />
    <rect x="15.8" y="22.1" width="4.4" height="8.8" rx="1.3" fill="#3d556e" />
    <rect x="21.4" y="22.1" width="4.4" height="6.4" rx="1.3" fill="#a94b27" />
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
    }}
  >
    <svg width="24" height="24" viewBox="0 0 28 28" aria-hidden="true">
      <circle cx="14" cy="14" r="10" fill="#244232" />
    </svg>
    <svg width="24" height="24" viewBox="0 0 28 28" aria-hidden="true">
      <path d="M4 20A10 10 0 0 1 24 20Z" fill="#a94b27" />
    </svg>
    <svg width="24" height="24" viewBox="0 0 28 28" aria-hidden="true">
      <rect x="5" y="5" width="18" height="18" rx="4.5" fill="#a5825d" />
    </svg>
    <svg width="24" height="24" viewBox="0 0 28 28" aria-hidden="true">
      <path d="M6 22A16 16 0 0 1 22 6V22Z" fill="#3d556e" />
    </svg>
  </div>
);
