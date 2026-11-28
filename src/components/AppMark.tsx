import React from 'react';

interface AppMarkProps {
  size?: number;
  className?: string;
}

export const AppMark: React.FC<AppMarkProps> = ({ size = 40, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 38 38"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect width="38" height="38" rx="9" fill="#18344e" stroke="rgba(255,255,255,0.16)" />
    <path
      d="M19 10.2C19 8.85 20.05 7.8 21.35 7.8C22.65 7.8 23.65 8.8 23.65 10.05C23.65 11.15 22.85 11.95 21.75 12.35L19 13.45V15.2"
      stroke="#ffffff"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M8.5 23.5L19 15.2L29.5 23.5C30.4 24.2 29.9 25.7 28.7 25.7H9.3C8.1 25.7 7.6 24.2 8.5 23.5Z"
      stroke="#ffffff"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Core Four geometric primitives */}
    <circle cx="12.6" cy="30" r="2.1" fill="#4285f4" />
    <rect x="16.9" y="27.9" width="4.2" height="4.2" rx="1" fill="#fbbc04" />
    <path d="M23.2 32.1A2.2 2.2 0 0 1 27.6 32.1Z" fill="#34a853" />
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
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
      <circle cx="14" cy="14" r="11" fill="#4285f4" />
    </svg>
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
      <path d="M3 20A11 11 0 0 1 25 20Z" fill="#ea4335" />
    </svg>
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
      <rect x="4" y="4" width="20" height="20" rx="5" fill="#fbbc04" />
    </svg>
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
      <path d="M5 23A18 18 0 0 1 23 5V23Z" fill="#34a853" />
    </svg>
  </div>
);
