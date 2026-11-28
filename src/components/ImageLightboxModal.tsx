import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw, X, ZoomIn } from 'lucide-react';

export interface LightboxImageTarget {
  src: string;
  title: string;
  subtitle?: string;
}

interface ImageLightboxModalProps {
  target: LightboxImageTarget;
  onClose: () => void;
}

const MIN_SCALE = 1;
const MAX_SCALE = 5;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export const ImageLightboxModal: React.FC<ImageLightboxModalProps> = ({ target, onClose }) => {
  const [scale, setScale] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [studioWhiteBg, setStudioWhiteBg] = useState<boolean>(true);
  const [isGesturing, setIsGesturing] = useState<boolean>(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<{
    startScale: number;
    startOffset: { x: number; y: number };
    startDist: number;
    startCenter: { x: number; y: number };
    moved: boolean;
  }>({
    startScale: 1,
    startOffset: { x: 0, y: 0 },
    startDist: 0,
    startCenter: { x: 0, y: 0 },
    moved: false,
  });
  const lastTapRef = useRef<{ time: number; x: number; y: number }>({ time: 0, x: 0, y: 0 });

  const clampOffset = useCallback((nextOffset: { x: number; y: number }, forScale: number) => {
    if (forScale <= 1.01) return { x: 0, y: 0 };
    const el = stageRef.current;
    const maxW = el ? (el.clientWidth * (forScale - 1)) / 2 + 80 : 400 * (forScale - 1);
    const maxH = el ? (el.clientHeight * (forScale - 1)) / 2 + 80 : 400 * (forScale - 1);
    return {
      x: clamp(nextOffset.x, -maxW, maxW),
      y: clamp(nextOffset.y, -maxH, maxH),
    };
  }, []);

  const applyScale = useCallback(
    (nextScaleRaw: number, focalClient?: { x: number; y: number }) => {
      const nextScale = clamp(Number(nextScaleRaw.toFixed(2)), MIN_SCALE, MAX_SCALE);
      setScale((prevScale) => {
        if (nextScale <= 1.01) {
          setOffset({ x: 0, y: 0 });
          return 1;
        }
        if (focalClient && stageRef.current && prevScale > 0) {
          const rect = stageRef.current.getBoundingClientRect();
          const cx = focalClient.x - (rect.left + rect.width / 2);
          const cy = focalClient.y - (rect.top + rect.height / 2);
          const ratio = nextScale / prevScale;
          setOffset((prevOff) =>
            clampOffset(
              {
                x: cx - (cx - prevOff.x) * ratio,
                y: cy - (cy - prevOff.y) * ratio,
              },
              nextScale,
            ),
          );
        } else {
          setOffset((prevOff) => clampOffset(prevOff, nextScale));
        }
        return nextScale;
      });
    },
    [clampOffset],
  );

  const resetZoom = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === '+' || e.key === '=') applyScale(scale + 0.5);
      else if (e.key === '-') applyScale(scale - 0.5);
      else if (e.key === '0') resetZoom();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose, applyScale, resetZoom, scale]);

  const getPointerStats = () => {
    const pts = Array.from(pointersRef.current.values());
    if (pts.length === 0) return { dist: 0, center: { x: 0, y: 0 } };
    if (pts.length === 1) return { dist: 0, center: pts[0] };
    const dx = pts[1].x - pts[0].x;
    const dy = pts[1].y - pts[0].y;
    return {
      dist: Math.hypot(dx, dy),
      center: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 },
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setIsGesturing(true);
    const stats = getPointerStats();
    gestureRef.current = {
      startScale: scale,
      startOffset: offset,
      startDist: stats.dist,
      startCenter: stats.center,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const count = pointersRef.current.size;
    const stats = getPointerStats();

    if (count >= 2 && gestureRef.current.startDist > 8) {
      gestureRef.current.moved = true;
      const nextScale = clamp(
        gestureRef.current.startScale * (stats.dist / gestureRef.current.startDist),
        MIN_SCALE,
        MAX_SCALE,
      );
      const dx = stats.center.x - gestureRef.current.startCenter.x;
      const dy = stats.center.y - gestureRef.current.startCenter.y;
      setScale(Number(nextScale.toFixed(2)));
      setOffset(
        clampOffset(
          {
            x: gestureRef.current.startOffset.x + dx,
            y: gestureRef.current.startOffset.y + dy,
          },
          nextScale,
        ),
      );
    } else if (count === 1 && scale > 1.01) {
      const dx = stats.center.x - gestureRef.current.startCenter.x;
      const dy = stats.center.y - gestureRef.current.startCenter.y;
      if (Math.hypot(dx, dy) > 4) gestureRef.current.moved = true;
      setOffset(
        clampOffset(
          {
            x: gestureRef.current.startOffset.x + dx,
            y: gestureRef.current.startOffset.y + dy,
          },
          scale,
        ),
      );
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const wasSinglePointer = pointersRef.current.size === 1;
    pointersRef.current.delete(e.pointerId);

    if (pointersRef.current.size > 0) {
      const stats = getPointerStats();
      gestureRef.current = {
        startScale: scale,
        startOffset: offset,
        startDist: stats.dist,
        startCenter: stats.center,
        moved: true,
      };
      return;
    }
    setIsGesturing(false);

    if (wasSinglePointer && !gestureRef.current.moved) {
      const now = Date.now();
      const dt = now - lastTapRef.current.time;
      const dist = Math.hypot(e.clientX - lastTapRef.current.x, e.clientY - lastTapRef.current.y);
      if (dt < 320 && dist < 36) {
        // Double-tap / double-click zoom toggle
        lastTapRef.current = { time: 0, x: 0, y: 0 };
        if (scale > 1.2) {
          resetZoom();
        } else {
          applyScale(2.5, { x: e.clientX, y: e.clientY });
        }
        return;
      }
      lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };

      // Tap backdrop outside image while unzoomed closes modal
      if (scale <= 1.01 && e.target === stageRef.current) {
        onClose();
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = -e.deltaY * (e.ctrlKey ? 0.012 : 0.003);
    applyScale(scale + delta, { x: e.clientX, y: e.clientY });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Expanded view: ${target.title}`}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        height: '100dvh',
        width: '100vw',
        background: 'rgba(15, 17, 21, 0.92)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        flexDirection: 'column',
        color: '#f1f3f4',
        userSelect: 'none',
      }}
    >
      {/* Top Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '12px 16px',
          borderBottom: '1px solid rgba(255,255,255,0.12)',
          flexShrink: 0,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 15,
              fontWeight: 600,
              color: '#ffffff',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {target.title}
          </div>
          {target.subtitle && (
            <div
              style={{
                fontSize: 12,
                color: 'rgba(241, 243, 244, 0.72)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {target.subtitle}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => setStudioWhiteBg((v) => !v)}
            style={{
              height: 36,
              padding: '0 12px',
              borderRadius: 999,
              border: '1px solid rgba(255,255,255,0.22)',
              background: studioWhiteBg ? '#ffffff' : 'rgba(255,255,255,0.1)',
              color: studioWhiteBg ? '#202124' : '#ffffff',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {studioWhiteBg ? 'White Mat' : 'Dark Mat'}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close expanded image"
            style={{
              width: 40,
              height: 40,
              borderRadius: 999,
              border: '1px solid rgba(255,255,255,0.22)',
              background: 'rgba(255,255,255,0.12)',
              color: '#ffffff',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {/* Interactive Pinch / Pan / Double-Tap Stage */}
      <div
        ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        style={{
          flex: 1,
          position: 'relative',
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
          touchAction: 'none',
          cursor: scale > 1.01 ? 'grab' : 'zoom-in',
        }}
      >
        <div
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
            transformOrigin: 'center center',
            transition: isGesturing ? 'none' : 'transform 140ms cubic-bezier(0.2, 0, 0, 1)',
            background: studioWhiteBg ? '#ffffff' : 'transparent',
            borderRadius: 16,
            padding: studioWhiteBg ? 12 : 0,
            boxShadow: studioWhiteBg ? '0 18px 48px rgba(0,0,0,0.45)' : 'none',
            maxWidth: '92vw',
            maxHeight: '76dvh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <img
            src={target.src}
            alt={target.title}
            draggable={false}
            style={{
              maxWidth: studioWhiteBg ? 'calc(92vw - 24px)' : '92vw',
              maxHeight: studioWhiteBg ? 'calc(76dvh - 24px)' : '76dvh',
              width: 'auto',
              height: 'auto',
              objectFit: 'contain',
              display: 'block',
              pointerEvents: 'none',
            }}
          />
        </div>
      </div>

      {/* Bottom Thumb-Friendly Zoom Controls */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          padding: '10px 16px max(14px, env(safe-area-inset-bottom))',
          borderTop: '1px solid rgba(255,255,255,0.12)',
          background: 'rgba(15, 17, 21, 0.85)',
          flexShrink: 0,
        }}
      >
        <button
          type="button"
          onClick={() => applyScale(scale - 0.5)}
          disabled={scale <= MIN_SCALE}
          aria-label="Zoom out"
          style={{
            width: 38,
            height: 38,
            borderRadius: 999,
            border: '1px solid rgba(255,255,255,0.2)',
            background: 'rgba(255,255,255,0.1)',
            color: '#ffffff',
            opacity: scale <= MIN_SCALE ? 0.4 : 1,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: scale <= MIN_SCALE ? 'default' : 'pointer',
          }}
        >
          <Minus size={16} />
        </button>

        {[1, 2, 3, 4].map((preset) => {
          const active = Math.abs(scale - preset) < 0.22;
          return (
            <button
              key={preset}
              type="button"
              onClick={() => (preset === 1 ? resetZoom() : applyScale(preset))}
              style={{
                minWidth: 44,
                height: 36,
                padding: '0 10px',
                borderRadius: 999,
                border: active ? '1.5px solid #8ab4f8' : '1px solid rgba(255,255,255,0.18)',
                background: active ? 'rgba(138, 180, 248, 0.22)' : 'rgba(255,255,255,0.08)',
                color: active ? '#8ab4f8' : '#f1f3f4',
                fontFamily: 'var(--font-mono)',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {preset}×
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => applyScale(scale + 0.5)}
          disabled={scale >= MAX_SCALE}
          aria-label="Zoom in"
          style={{
            width: 38,
            height: 38,
            borderRadius: 999,
            border: '1px solid rgba(255,255,255,0.2)',
            background: 'rgba(255,255,255,0.1)',
            color: '#ffffff',
            opacity: scale >= MAX_SCALE ? 0.4 : 1,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: scale >= MAX_SCALE ? 'default' : 'pointer',
          }}
        >
          <Plus size={16} />
        </button>

        <span
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 12,
            color: 'rgba(241, 243, 244, 0.8)',
            minWidth: 52,
            textAlign: 'center',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
          }}
        >
          <ZoomIn size={13} />
          {Math.round(scale * 100)}%
        </span>

        {scale > 1.02 && (
          <button
            type="button"
            onClick={resetZoom}
            style={{
              height: 36,
              padding: '0 12px',
              borderRadius: 999,
              border: '1px solid rgba(255,255,255,0.22)',
              background: 'rgba(255,255,255,0.12)',
              color: '#ffffff',
              fontSize: 12,
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              cursor: 'pointer',
            }}
          >
            <RotateCcw size={13} />
            Reset
          </button>
        )}
      </div>
    </div>
  );
};
