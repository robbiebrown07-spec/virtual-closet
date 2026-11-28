import React, { useId } from 'react';
import type { ClothingCategory, ClothingPattern } from '../types';

interface GarmentFlatLaySvgProps {
  category: ClothingCategory;
  subcategory?: string;
  colorHex: string;
  pattern: ClothingPattern;
  className?: string;
}

export const GarmentFlatLaySvg: React.FC<GarmentFlatLaySvgProps> = ({
  category,
  subcategory = '',
  colorHex,
  pattern,
  className,
}) => {
  const uid = useId().replace(/:/g, '');
  const patId = `pat-${uid}`;
  const base = /^#[0-9a-fA-F]{6}$/.test(colorHex) ? colorHex : '#324a6d';
  const sub = subcategory.toLowerCase();

  // Compute readable stroke/detail contrast on very light fabrics (e.g. White / Cream)
  const r = parseInt(base.slice(1, 3), 16);
  const g = parseInt(base.slice(3, 5), 16);
  const b = parseInt(base.slice(5, 7), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const stroke = lum > 0.82 ? '#b8bec7' : 'rgba(18, 22, 28, 0.34)';
  const seam = lum > 0.82 ? 'rgba(80, 90, 105, 0.28)' : 'rgba(255, 255, 255, 0.22)';

  const renderPatternDef = () => {
    if (pattern === 'Stripe') {
      return (
        <pattern id={patId} width="10" height="10" patternUnits="userSpaceOnUse">
          <rect width="10" height="10" fill={base} />
          <line x1="0" y1="3" x2="10" y2="3" stroke={lum > 0.6 ? '#263a5c' : '#ffffff'} strokeOpacity="0.45" strokeWidth="2" />
        </pattern>
      );
    }
    if (pattern === 'Plaid / Check') {
      return (
        <pattern id={patId} width="16" height="16" patternUnits="userSpaceOnUse">
          <rect width="16" height="16" fill={base} />
          <line x1="0" y1="8" x2="16" y2="8" stroke="#ffffff" strokeOpacity="0.28" strokeWidth="2" />
          <line x1="8" y1="0" x2="8" y2="16" stroke="#1f2937" strokeOpacity="0.24" strokeWidth="2" />
        </pattern>
      );
    }
    if (pattern === 'Heathered / Donegal') {
      return (
        <pattern id={patId} width="18" height="18" patternUnits="userSpaceOnUse">
          <rect width="18" height="18" fill={base} />
          <circle cx="4" cy="5" r="0.9" fill="#ffffff" fillOpacity="0.45" />
          <circle cx="12" cy="3" r="0.8" fill="#1e1e1e" fillOpacity="0.35" />
          <circle cx="9" cy="12" r="1" fill="#f6d8ae" fillOpacity="0.45" />
          <circle cx="15" cy="15" r="0.8" fill="#ffffff" fillOpacity="0.35" />
        </pattern>
      );
    }
    if (pattern === 'Herringbone' || pattern === 'Waffle / Textured') {
      return (
        <pattern id={patId} width="10" height="10" patternUnits="userSpaceOnUse">
          <rect width="10" height="10" fill={base} />
          <path d="M0 5 L5 0 L10 5 M0 10 L5 5 L10 10" fill="none" stroke={seam} strokeWidth="1" />
        </pattern>
      );
    }
    return null;
  };

  const patDef = renderPatternDef();
  const fillVal = patDef ? `url(#${patId})` : base;

  const isShorts = sub.includes('short') || sub.includes('swim');
  const isPoloOrTee = sub.includes('polo') || sub.includes('tee') || sub.includes('t-shirt') || category === 'Golf & Athletic';

  return (
    <svg
      viewBox="0 0 220 220"
      width="100%"
      height="100%"
      className={className}
      role="img"
      aria-label={`${subcategory || category} studio silhouette`}
      style={{ background: '#ffffff' }}
    >
      {patDef && <defs>{patDef}</defs>}

      {category === 'Bottoms' && !isShorts ? (
        // Tailored flat-lay trousers / jeans
        <g>
          <path
            d="M66 24 H154 L164 196 H125 L112 78 H108 L95 196 H56 Z"
            fill={fillVal}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <line x1="66" y1="38" x2="154" y2="38" stroke={seam} strokeWidth="1.6" />
          <line x1="110" y1="38" x2="110" y2="74" stroke={seam} strokeWidth="1.6" />
          <circle cx="110" cy="31" r="2.3" fill={seam} />
        </g>
      ) : category === 'Bottoms' && isShorts ? (
        // Tailored flat-lay shorts
        <g>
          <path
            d="M60 44 H160 L168 148 H118 L110 104 L102 148 H52 Z"
            fill={fillVal}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <line x1="60" y1="58" x2="160" y2="58" stroke={seam} strokeWidth="1.6" />
        </g>
      ) : category === 'Shoes' ? (
        // Minimalist studio pair of shoes
        <g>
          <path
            d="M34 134 C34 114 54 102 82 102 L134 114 C162 118 186 126 186 142 L186 152 H34 Z"
            fill={fillVal}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect x="32" y="150" width="156" height="12" rx="4" fill="#e6dfd3" stroke={stroke} strokeWidth="1.5" />
        </g>
      ) : category === 'Accessories' ? (
        // Tailored cap / accessory flat-lay
        <g>
          <path
            d="M52 126 C52 80 82 58 112 58 C142 58 168 80 168 126 Z"
            fill={fillVal}
            stroke={stroke}
            strokeWidth="2"
          />
          <path
            d="M52 126 Q112 148 184 132 Q166 118 144 122 Z"
            fill={fillVal}
            stroke={stroke}
            strokeWidth="2"
          />
        </g>
      ) : isPoloOrTee ? (
        // Short-sleeve golf polo / tee flat-lay
        <g>
          <path
            d="M78 36 L110 44 L142 36 L188 68 L170 102 L150 90 V186 H70 V90 L50 102 L32 68 Z"
            fill={fillVal}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M84 36 L110 56 L136 36" fill="none" stroke={seam} strokeWidth="2" />
          <line x1="110" y1="56" x2="110" y2="92" stroke={seam} strokeWidth="2" />
          <circle cx="110" cy="66" r="1.8" fill="#ffffff" fillOpacity="0.8" />
          <circle cx="110" cy="78" r="1.8" fill="#ffffff" fillOpacity="0.8" />
        </g>
      ) : (
        // Long-sleeve shirt / crewneck sweater / chore jacket / blazer flat-lay
        <g>
          <path
            d="M78 32 L110 40 L142 32 L192 68 L176 172 L154 168 L148 86 V186 H72 V86 L66 168 L44 172 L28 68 Z"
            fill={fillVal}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {category === 'Sweaters & Knits' ? (
            <ellipse cx="110" cy="40" rx="22" ry="10" fill="none" stroke={seam} strokeWidth="2.4" />
          ) : (
            <>
              <path d="M84 32 L110 54 L136 32" fill="none" stroke={seam} strokeWidth="2" />
              <line x1="110" y1="54" x2="110" y2="186" stroke={seam} strokeWidth="1.6" />
            </>
          )}
        </g>
      )}
    </svg>
  );
};
