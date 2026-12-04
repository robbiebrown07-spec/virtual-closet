import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';

interface InlineZoomStageProps {
  src: string;
  alt: string;
  aspectRatio?: string;
  minHeight?: number;
  maxHeight?: string;
  dimmed?: boolean;
  zoom: number;
  onChangeZoom: (next: number) => void;
  onError?: () => void;
  children?: React.ReactNode;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 3.8;

function clamp(val: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, val));
}

/**
 * High-resolution in-place pan & zoom stage (never pops out a new window or modal).
 * Sizes the image using real layout dimensions (`width: zoom * 100%`) rather than GPU `transform: scale()`
 * so Chrome, Safari, and iOS WebKit always rasterize the underlying 2K image at 100% native crispness.
 */
export const InlineZoomStage: React.FC<InlineZoomStageProps> = ({
  src,
  alt,
  aspectRatio = '3 / 4',
  minHeight = 360,
  maxHeight = 'min(60dvh, 540px)',
  dimmed = false,
  zoom,
  onChangeZoom,
  onError,
  children,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    origPanX: 0,
    origPanY: 0,
  });
  const pinchDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1);

  const clampPan = useCallback((px: number, py: number, targetZoom: number) => {
    const el = containerRef.current;
    if (!el || targetZoom <= 1.01) return { x: 0, y: 0 };
    const maxX = ((targetZoom - 1) * el.clientWidth) / 2;
    const maxY = ((targetZoom - 1) * el.clientHeight) / 2;
    return {
      x: clamp(px, -maxX, maxX),
      y: clamp(py, -maxY, maxY),
    };
  }, []);

  // Re-clamp pan whenever zoom changes or resets to 1x (derived safely during handlers / src swap)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey && zoom <= 1.01) return;
      e.preventDefault();
      const delta = -e.deltaY * 0.004;
      const nextZ = clamp(Number((zoom + delta).toFixed(2)), MIN_ZOOM, MAX_ZOOM);
      onChangeZoom(nextZ);
      setPan((prev) => clampPan(prev.x, prev.y, nextZ));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoom, onChangeZoom, clampPan]);

  const effectivePan = zoom <= 1.01 ? { x: 0, y: 0 } : pan;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    // Ignore clicks on overlay buttons/controls inside children
    if ((e.target as HTMLElement).closest('button, select, input, a, [data-no-stage-drag]')) {
      return;
    }
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: effectivePan.x,
      origPanY: effectivePan.y,
    };
    if (zoom > 1.01) {
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragRef.current.moved = true;
    }
    if (zoom > 1.01 && dragRef.current.moved) {
      setPan(clampPan(dragRef.current.origPanX + dx, dragRef.current.origPanY + dy, zoom));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (zoom > 1.01 && e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if ((e.target as HTMLElement).closest('button, select, input, a, [data-no-stage-drag]')) {
      return;
    }

    // Quick click/tap without drag -> zoom right into clicked spot (or step zoom) inside the window!
    if (!wasMoved) {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / rect.width - 0.5; // -0.5 .. +0.5
      const relY = (e.clientY - rect.top) / rect.height - 0.5;

      if (zoom < 1.9) {
        const nextZ = 2.3;
        const targetPanX = -relX * rect.width * (nextZ - 1);
        const targetPanY = -relY * rect.height * (nextZ - 1);
        onChangeZoom(nextZ);
        setPan(clampPan(targetPanX, targetPanY, nextZ));
      } else if (zoom < 3.1) {
        const nextZ = 3.3;
        const scaleRatio = (nextZ - 1) / Math.max(0.1, zoom - 1);
        onChangeZoom(nextZ);
        setPan(clampPan(effectivePan.x * scaleRatio, effectivePan.y * scaleRatio, nextZ));
      } else {
        onChangeZoom(1);
        setPan({ x: 0, y: 0 });
      }
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchDistRef.current = Math.hypot(dx, dy);
      pinchStartZoomRef.current = zoom;
      dragRef.current.active = false;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchDistRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const nextZ = clamp(
        Number((pinchStartZoomRef.current * (dist / pinchDistRef.current)).toFixed(2)),
        MIN_ZOOM,
        MAX_ZOOM,
      );
      onChangeZoom(nextZ);
      setPan((prev) => clampPan(prev.x, prev.y, nextZ));
    }
  };

  const handleTouchEnd = () => {
    pinchDistRef.current = null;
  };

  const stepZoom = (delta: number) => {
    const nextZ = clamp(Number((zoom + delta).toFixed(2)), MIN_ZOOM, MAX_ZOOM);
    onChangeZoom(nextZ);
    setPan((prev) => clampPan(prev.x, prev.y, nextZ));
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      style={{
        position: 'relative',
        width: '100%',
        aspectRatio,
        minHeight,
        maxHeight,
        margin: '0 auto',
        background: '#ffffff',
        borderRadius: 16,
        overflow: 'hidden',
        userSelect: 'none',
        touchAction: zoom > 1.01 ? 'none' : 'pan-y',
        cursor: zoom > 1.01 ? 'grab' : 'zoom-in',
      }}
      title={
        zoom > 1.01
          ? 'Drag to pan · Click again to zoom closer or reset'
          : 'Click anywhere on the image to zoom in sharp within this window'
      }
    >
      <img
        src={src}
        alt={alt}
        draggable={false}
        onError={onError}
        style={{
          position: 'absolute',
          width: `${zoom * 100}%`,
          height: `${zoom * 100}%`,
          maxWidth: 'none',
          maxHeight: 'none',
          left: `calc(50% - ${zoom * 50}% + ${effectivePan.x}px)`,
          top: `calc(50% - ${zoom * 50}% + ${effectivePan.y}px)`,
          objectFit: 'contain',
          background: '#ffffff',
          opacity: dimmed ? 0.65 : 1,
          transition: 'opacity 180ms ease',
          pointerEvents: 'none',
        }}
      />

      {/* In-window zoom controls pill when zoomed in */}
      {zoom > 1.01 && (
        <div
          data-no-stage-drag="true"
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            top: 10,
            left: 10,
            zIndex: 6,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            padding: '4px 6px',
            borderRadius: 999,
            background: 'rgba(255, 255, 255, 0.94)',
            border: '1px solid #dadce0',
            boxShadow: '0 2px 10px rgba(32, 33, 36, 0.12)',
            fontSize: 12,
            fontWeight: 600,
            color: '#202124',
          }}
        >
          <button
            type="button"
            onClick={() => stepZoom(-0.6)}
            aria-label="Zoom out"
            style={{
              width: 26,
              height: 26,
              borderRadius: '50%',
              border: 'none',
              background: '#f1f3f4',
              color: '#202124',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Minus size={13} />
          </button>
          <span style={{ minWidth: 36, textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: 11.5 }}>
            {zoom.toFixed(1)}×
          </span>
          <button
            type="button"
            disabled={zoom >= MAX_ZOOM - 0.05}
            onClick={() => stepZoom(0.6)}
            aria-label="Zoom in"
            style={{
              width: 26,
              height: 26,
              borderRadius: '50%',
              border: 'none',
              background: '#f1f3f4',
              color: '#202124',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Plus size={13} />
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            title="Reset zoom to 1x"
            style={{
              height: 26,
              padding: '0 8px',
              borderRadius: 999,
              border: 'none',
              background: '#e8f0fe',
              color: '#1a73e8',
              fontSize: 11.5,
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 3,
            }}
          >
            <RotateCcw size={11} />
            <span>Reset</span>
          </button>
        </div>
      )}

      {children}
    </div>
  );
};
