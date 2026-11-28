import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Sparkles, Layers, Smile } from 'lucide-react';
import type { ClosetItem } from '../types';

interface TryOn3DViewProps {
  items: ClosetItem[];
  onOpenItem: (item: ClosetItem) => void;
}

type TryOnMode = 'mixer' | 'studio';
type FitPreset = 'slim' | 'tailored' | 'relaxed';
type FaceExpression = 'natural' | 'smiling';
type SlotKey = 'top' | 'outer' | 'bottom' | 'neckwear' | 'shoes';

const ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;

const ANGLE_LABELS: Record<number, string> = {
  0: '0° Front',
  45: '45° Front-Left',
  90: '90° Left Profile',
  135: '135° Back-Left',
  180: '180° Back',
  225: '225° Back-Right',
  270: '270° Right Profile',
  315: '315° Front-Right',
};

interface StudioLook {
  id: string;
  title: string;
  subtitle: string;
  itemIds: string[];
  has360: boolean;
  natUrl: string;
  smlUrl: string;
}

const STUDIO_LOOKS: StudioLook[] = [
  {
    id: 'fairisle',
    title: 'Dog & Pine Fair Isle + Selvedge Denim',
    subtitle: 'Full 8-angle 360° studio turntable · Size M',
    itemIds: ['drive-9109'],
    has360: true,
    natUrl: '/tryon/fair_000_nat.jpg',
    smlUrl: '/tryon/fair_000_sml.jpg',
  },
  {
    id: 'polo',
    title: 'Quince Beige Textured Knit Polo & Shorts',
    subtitle: 'Matched to IMG_8763 · Spring / Summer look',
    itemIds: ['drive-8763'],
    has360: false,
    natUrl: '/tryon/pol_000_nat.jpg',
    smlUrl: '/tryon/pol_000_sml.jpg',
  },
  {
    id: 'octobre',
    title: 'Octobre Éditions Forest Donegal Knit',
    subtitle: 'Matched to IMG_9112 · Tailored navy chinos',
    itemIds: ['drive-9112'],
    has360: false,
    natUrl: '/tryon/oct_000_nat.jpg',
    smlUrl: '/tryon/oct_000_sml.jpg',
  },
  {
    id: 'brooks',
    title: 'Brooks Brothers Mallard Duck Jacquard',
    subtitle: 'Matched to IMG_9110 · Navy chinos & loafers',
    itemIds: ['drive-9110'],
    has360: false,
    natUrl: '/tryon/brk_000_nat.jpg',
    smlUrl: '/tryon/brk_000_sml.jpg',
  },
  {
    id: 'blazer',
    title: 'Charcoal Herringbone Suit & Striped Tie',
    subtitle: 'Matched to IMG_8877 & IMG_9107 · Tailored 40R',
    itemIds: ['drive-8877', 'drive-9107'],
    has360: false,
    natUrl: '/tryon/blz_000_nat.jpg',
    smlUrl: '/tryon/blz_000_sml.jpg',
  },
  {
    id: 'quince',
    title: 'Quince Sage Cashmere Crewneck & Khakis',
    subtitle: 'Matched to IMG_9113 · 100% Grade-A Cashmere',
    itemIds: ['drive-9113'],
    has360: false,
    natUrl: '/tryon/qnc_000_nat.jpg',
    smlUrl: '/tryon/qnc_000_sml.jpg',
  },
];

function padAngle(deg: number): string {
  return String(deg).padStart(3, '0');
}

function classifySlot(item: ClosetItem): SlotKey | null {
  const sub = `${item.subcategory} ${item.name}`.toLowerCase();
  if (item.category === 'Shoes') return 'shoes';
  if (item.category === 'Bottoms') return 'bottom';
  if (sub.includes('tie') || sub.includes('bow')) return 'neckwear';
  if (item.category === 'Accessories') return null;
  if (
    item.category === 'Sweaters & Knits' ||
    item.category === 'Outerwear' ||
    item.category === 'Tailoring & Formal' ||
    sub.includes('sweater') ||
    sub.includes('blazer') ||
    sub.includes('jacket') ||
    sub.includes('coat') ||
    sub.includes('vest') ||
    sub.includes('cardigan')
  ) {
    return 'outer';
  }
  return 'top';
}

export const TryOn3DView: React.FC<TryOn3DViewProps> = ({ items, onOpenItem }) => {
  const [mode, setMode] = useState<TryOnMode>('mixer');
  const [angleIdx, setAngleIdx] = useState<number>(0);
  const [autoSpin, setAutoSpin] = useState<boolean>(false);
  const [expression, setExpression] = useState<FaceExpression>('natural');
  const [fit, setFit] = useState<FitPreset>('tailored');
  const [activeSlot, setActiveSlot] = useState<SlotKey>('outer');
  const [slotSearch, setSlotSearch] = useState<string>('');
  const [activeLookId, setActiveLookId] = useState<string>('fairisle');

  const [selectedSlots, setSelectedSlots] = useState<Record<SlotKey, string | null>>({
    top: 'drive-8763',
    outer: 'drive-9109',
    bottom: null,
    neckwear: null,
    shoes: null,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const cutoutCacheRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const dragStartXRef = useRef<number | null>(null);
  const dragStartIdxRef = useRef<number>(0);

  const currentAngle = ANGLES[angleIdx];

  const loadImage = useCallback((url: string): Promise<HTMLImageElement> => {
    const cached = imgCacheRef.current.get(url);
    if (cached && cached.complete && cached.naturalWidth > 0) {
      return Promise.resolve(cached);
    }
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        imgCacheRef.current.set(url, img);
        resolve(img);
      };
      img.onerror = reject;
      img.src = url;
    });
  }, []);

  const getTransparentGarmentCanvas = useCallback(
    async (url: string): Promise<HTMLCanvasElement> => {
      const cached = cutoutCacheRef.current.get(url);
      if (cached) return cached;
      const img = await loadImage(url);
      const off = document.createElement('canvas');
      off.width = img.naturalWidth;
      off.height = img.naturalHeight;
      const ctx = off.getContext('2d');
      if (!ctx) return off;
      ctx.drawImage(img, 0, 0);
      const imgData = ctx.getImageData(0, 0, off.width, off.height);
      const d = imgData.data;

      let minX = off.width;
      let minY = off.height;
      let maxX = 0;
      let maxY = 0;

      for (let i = 0; i < d.length; i += 4) {
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        const distWhite = Math.max(255 - r, 255 - g, 255 - b);
        if (distWhite < 10) {
          d[i + 3] = 0;
        } else if (distWhite < 24) {
          d[i + 3] = Math.round(((distWhite - 10) / 14) * 255);
        }
        if (d[i + 3] > 25) {
          const px = (i / 4) % off.width;
          const py = Math.floor(i / 4 / off.width);
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
      }
      ctx.putImageData(imgData, 0, 0);

      if (maxX > minX + 10 && maxY > minY + 10) {
        const trimmed = document.createElement('canvas');
        trimmed.width = maxX - minX + 1;
        trimmed.height = maxY - minY + 1;
        trimmed.getContext('2d')?.drawImage(
          off,
          minX,
          minY,
          trimmed.width,
          trimmed.height,
          0,
          0,
          trimmed.width,
          trimmed.height,
        );
        cutoutCacheRef.current.set(url, trimmed);
        return trimmed;
      }

      cutoutCacheRef.current.set(url, off);
      return off;
    },
    [loadImage],
  );

  // Auto-spin timer (respects prefers-reduced-motion)
  useEffect(() => {
    if (!autoSpin) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => {
      setAngleIdx((prev) => (prev + 1) % ANGLES.length);
    }, 650);
    return () => window.clearInterval(id);
  }, [autoSpin]);

  // Preload 8-angle turntable images for instant scrubbing
  useEffect(() => {
    for (const deg of ANGLES) {
      const code = padAngle(deg);
      if (deg === 0) {
        void loadImage('/tryon/base_000_nat.jpg');
        void loadImage('/tryon/base_000_sml.jpg');
        void loadImage('/tryon/fair_000_nat.jpg');
        void loadImage('/tryon/fair_000_sml.jpg');
      } else {
        void loadImage(`/tryon/base_${code}.jpg`);
        void loadImage(`/tryon/fair_${code}.jpg`);
      }
    }
  }, [loadImage]);

  const itemsById = useMemo(() => {
    const m = new Map<string, ClosetItem>();
    for (const it of items) m.set(it.id, it);
    return m;
  }, [items]);

  // Render 3D canvas whenever angle, expression, fit, mode, or selected garments change
  useEffect(() => {
    let cancelled = false;
    const renderCanvas = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const W = 640;
      const H = 857;
      if (canvas.width !== W) canvas.width = W;
      if (canvas.height !== H) canvas.height = H;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);

      const deg = ANGLES[angleIdx];
      const code = padAngle(deg);

      // Studio Lookbook mode: draw photorealistic studio frame directly
      if (mode === 'studio') {
        const look = STUDIO_LOOKS.find((l) => l.id === activeLookId) ?? STUDIO_LOOKS[0];
        let frameUrl = expression === 'smiling' ? look.smlUrl : look.natUrl;
        if (look.has360 && deg !== 0) {
          frameUrl = `/tryon/fair_${code}.jpg`;
        }
        try {
          const img = await loadImage(frameUrl);
          if (cancelled) return;
          ctx.drawImage(img, 0, 0, W, H);
        } catch {
          // ignore load error
        }
        return;
      }

      // Special fast-path: if ONLY J.Crew Dog & Pine Fair Isle (drive-9109) is worn with no custom bottom/tie/shoes,
      // use the full 8-angle photorealistic Fair Isle turntable!
      if (
        selectedSlots.outer === 'drive-9109' &&
        !selectedSlots.bottom &&
        !selectedSlots.neckwear &&
        !selectedSlots.shoes
      ) {
        const fairUrl =
          deg === 0
            ? expression === 'smiling'
              ? '/tryon/fair_000_sml.jpg'
              : '/tryon/fair_000_nat.jpg'
            : `/tryon/fair_${code}.jpg`;
        try {
          const img = await loadImage(fairUrl);
          if (cancelled) return;
          ctx.drawImage(img, 0, 0, W, H);
          return;
        } catch {
          // fallback to 3D projection below
        }
      }

      const baseUrl =
        deg === 0
          ? expression === 'smiling'
            ? '/tryon/base_000_sml.jpg'
            : '/tryon/base_000_nat.jpg'
          : `/tryon/base_${code}.jpg`;

      let baseImg: HTMLImageElement;
      try {
        baseImg = await loadImage(baseUrl);
      } catch {
        return;
      }
      if (cancelled) return;

      ctx.drawImage(baseImg, 0, 0, W, H);

      const fitScale = fit === 'slim' ? 0.94 : fit === 'relaxed' ? 1.07 : 1.0;
      const rad = (deg * Math.PI) / 180;
      const absCos = Math.abs(Math.cos(rad));
      const isBack = deg > 90 && deg < 270;
      const isSide = deg === 90 || deg === 270;

      // Helper to project a flat-lay garment onto Robbie's 3D curved body silhouette
      const drawProjectedGarment = async (
        item: ClosetItem,
        slot: SlotKey,
      ) => {
        if (!item.flatLayUrl) return;
        const cut = await getTransparentGarmentCanvas(item.flatLayUrl);
        if (cancelled) return;

        const sub = `${item.subcategory} ${item.name}`.toLowerCase();
        const isShorts = slot === 'bottom' && sub.includes('short');
        const isLongCoat = slot === 'outer' && (sub.includes('coat') || sub.includes('blazer') || sub.includes('suit'));

        let topY = 0.178 * H;
        let botY = 0.525 * H;
        let baseW = 0.45 * W * fitScale;
        let centerX = 0.5 * W;

        if (slot === 'bottom') {
          topY = 0.502 * H;
          botY = (isShorts ? 0.695 : 0.905) * H;
          baseW = (isShorts ? 0.31 : 0.295) * W * fitScale;
        } else if (slot === 'outer') {
          topY = 0.174 * H;
          botY = (isLongCoat ? 0.575 : 0.535) * H;
          baseW = 0.468 * W * fitScale;
        } else if (slot === 'neckwear') {
          if (isBack || isSide) return; // Tie sits on front chest
          const isBow = sub.includes('bow');
          topY = 0.186 * H;
          botY = (isBow ? 0.235 : 0.435) * H;
          baseW = (isBow ? 0.11 : 0.085) * W;
        } else if (slot === 'shoes') {
          topY = 0.885 * H;
          botY = 0.972 * H;
          baseW = 0.28 * W;
        }

        // 3D horizontal foreshortening across 360°
        let projW = baseW * (0.44 + 0.56 * absCos);
        if (slot === 'neckwear') {
          projW = baseW * Math.max(0.35, absCos);
          centerX = W * (0.5 - 0.032 * Math.sin(rad));
        } else if (deg === 45 || deg === 135) {
          centerX = W * 0.494;
        } else if (deg === 315 || deg === 225) {
          centerX = W * 0.506;
        } else if (deg === 90) {
          centerX = W * 0.488;
        } else if (deg === 270) {
          centerX = W * 0.512;
        }

        // Crop central torso/leg column at 90°/270° profile so wide flat-lay sleeves don't squash
        let sx = 0;
        let sw = cut.width;
        if (isSide && (slot === 'top' || slot === 'outer')) {
          sx = Math.round(cut.width * 0.24);
          sw = Math.round(cut.width * 0.52);
          projW = baseW * 0.47;
        } else if (isSide && slot === 'bottom') {
          sx = Math.round(cut.width * 0.18);
          sw = Math.round(cut.width * 0.48);
          projW = baseW * 0.54;
        }

        // Slice-by-slice cylindrical wrap (subtle 3D barrel curve + directional studio cylinder shading!)
        const slices = 24;
        const dstH = botY - topY;
        const dstX0 = centerX - projW / 2;

        ctx.save();
        for (let s = 0; s < slices; s++) {
          const u0 = s / slices;
          const u1 = (s + 1) / slices;
          const srcU = isBack ? 1 - u1 : u0;
          const sliceSx = sx + srcU * sw;
          const sliceSw = Math.max(1, sw / slices);

          // Cylindrical vertical arch (subtle 3D shoulder/collar wrap)
          const nx = (u0 + u1) - 1; // -1 .. +1
          const archY = (slot === 'top' || slot === 'outer') ? (1 - nx * nx) * 4 * (isBack ? -0.6 : 1) : 0;

          const dx = dstX0 + u0 * projW;
          const dw = projW / slices + 0.6;

          ctx.drawImage(cut, sliceSx, 0, sliceSw, cut.height, dx, topY + archY, dw, dstH);

          // Subtle 3D cylindrical studio edge shading
          const edgeDark = Math.pow(Math.abs(nx), 2.2) * (isSide ? 0.16 : 0.10);
          if (edgeDark > 0.015) {
            ctx.globalCompositeOperation = 'source-atop';
            ctx.fillStyle = `rgba(18, 22, 30, ${edgeDark.toFixed(3)})`;
            ctx.fillRect(dx, topY + archY, dw, dstH);
            ctx.globalCompositeOperation = 'source-over';
          }
        }
        ctx.restore();
      };

      // Render layers in anatomical back-to-front order: Bottom -> Shoes -> Top -> Outer -> Neckwear
      const order: SlotKey[] = ['bottom', 'shoes', 'top', 'outer', 'neckwear'];
      for (const slot of order) {
        const id = selectedSlots[slot];
        if (!id) continue;
        // Hide inner top if an opaque sweater (non-open blazer/jacket) is worn over it
        if (slot === 'top' && selectedSlots.outer) {
          const outerIt = itemsById.get(selectedSlots.outer);
          const outerSub = `${outerIt?.subcategory ?? ''} ${outerIt?.name ?? ''}`.toLowerCase();
          const isOpenLayer = outerSub.includes('blazer') || outerSub.includes('suit') || outerSub.includes('vest');
          if (!isOpenLayer) continue;
        }
        const item = itemsById.get(id);
        if (item) {
          await drawProjectedGarment(item, slot);
          if (cancelled) return;
        }
      }

      // Re-stamp Robbie's real head & chin beard cleanly above the collar line (y = 0 .. 0.178*H)
      const headCutY = Math.round(0.179 * H);
      ctx.drawImage(baseImg, 0, 0, baseImg.naturalWidth, Math.round(0.179 * baseImg.naturalHeight), 0, 0, W, headCutY);
    };

    void renderCanvas();
    return () => {
      cancelled = true;
    };
  }, [
    angleIdx,
    expression,
    fit,
    mode,
    activeLookId,
    selectedSlots,
    itemsById,
    loadImage,
    getTransparentGarmentCanvas,
  ]);

  const slotCandidates = useMemo(() => {
    const q = slotSearch.trim().toLowerCase();
    return items.filter((it) => {
      if (classifySlot(it) !== activeSlot) return false;
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        it.designer.toLowerCase().includes(q) ||
        it.color.toLowerCase().includes(q) ||
        it.subcategory.toLowerCase().includes(q)
      );
    });
  }, [items, activeSlot, slotSearch]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setAutoSpin(false);
    dragStartXRef.current = e.clientX;
    dragStartIdxRef.current = angleIdx;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartXRef.current === null) return;
    const dx = e.clientX - dragStartXRef.current;
    const step = Math.round(dx / 34);
    const next = ((dragStartIdxRef.current + step) % ANGLES.length + ANGLES.length) % ANGLES.length;
    if (next !== angleIdx) setAngleIdx(next);
  };

  const handlePointerUp = () => {
    dragStartXRef.current = null;
  };

  const activeWornItems = useMemo(() => {
    if (mode === 'studio') {
      const look = STUDIO_LOOKS.find((l) => l.id === activeLookId) ?? STUDIO_LOOKS[0];
      return look.itemIds.map((id) => itemsById.get(id)).filter((x): x is ClosetItem => Boolean(x));
    }
    return (['outer', 'top', 'bottom', 'neckwear', 'shoes'] as SlotKey[])
      .map((s) => (selectedSlots[s] ? itemsById.get(selectedSlots[s]!) : undefined))
      .filter((x): x is ClosetItem => Boolean(x));
  }, [mode, activeLookId, selectedSlots, itemsById]);

  return (
    <section aria-labelledby="tryon-heading" style={{ paddingBottom: 48 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, marginBottom: 20 }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--accent)', marginBottom: 4 }}>
            360° Studio Fit · 5&apos;11&quot; · 175 lbs
          </div>
          <h1 id="tryon-heading" style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(26px, 3vw, 36px)', fontWeight: 500, letterSpacing: '-0.02em', margin: 0 }}>
            3D Virtual Try-On
          </h1>
        </div>

        <div className="segmented-tabs" role="tablist" aria-label="Try-on mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'mixer'}
            className={`segmented-tabs__tab ${mode === 'mixer' ? 'is-active' : ''}`}
            onClick={() => setMode('mixer')}
          >
            <Layers size={14} style={{ marginRight: 5 }} />
            <span>Wardrobe Mixer ({items.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'studio'}
            className={`segmented-tabs__tab ${mode === 'studio' ? 'is-active' : ''}`}
            onClick={() => setMode('studio')}
          >
            <Sparkles size={14} style={{ marginRight: 5 }} />
            <span>Studio Draped Looks</span>
          </button>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))',
          gap: 24,
          alignItems: 'start',
        }}
      >
        {/* Left: Pure #FFFFFF 360° Turntable Stage */}
        <div
          style={{
            background: '#ffffff',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius)',
            padding: 16,
            boxShadow: 'var(--shadow-1)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 12,
                fontWeight: 600,
                padding: '4px 10px',
                borderRadius: 999,
                background: '#f1f3f4',
                color: '#202124',
              }}
            >
              {ANGLE_LABELS[currentAngle]}
            </span>

            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="btn btn--sm"
                style={{ background: '#f8f9fa', color: '#202124', borderColor: '#dadce0' }}
                onClick={() => setExpression((e) => (e === 'natural' ? 'smiling' : 'natural'))}
                title="Switch facial expression on 0° front view"
              >
                <Smile size={14} />
                <span>{expression === 'natural' ? 'Natural' : 'Smiling'}</span>
              </button>
              <button
                type="button"
                className={`btn btn--sm ${autoSpin ? 'btn--primary' : ''}`}
                style={!autoSpin ? { background: '#f8f9fa', color: '#202124', borderColor: '#dadce0' } : undefined}
                onClick={() => setAutoSpin((v) => !v)}
              >
                {autoSpin ? <Pause size={14} /> : <Play size={14} />}
                <span>{autoSpin ? 'Pause' : '360° Spin'}</span>
              </button>
            </div>
          </div>

          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{
              touchAction: 'pan-y',
              cursor: 'grab',
              userSelect: 'none',
              background: '#ffffff',
              display: 'flex',
              justifyContent: 'center',
              borderRadius: 16,
              overflow: 'hidden',
            }}
          >
            <canvas
              ref={canvasRef}
              aria-label="Rotatable 3D virtual try-on preview of Robbie on a white studio background"
              style={{ width: '100%', maxWidth: 430, height: 'auto', display: 'block', background: '#ffffff' }}
            />
          </div>

          <div style={{ textAlign: 'center', fontSize: 12, color: '#5f6368', marginTop: 6, marginBottom: 10 }}>
            ← Drag horizontally to rotate 360° or tap an angle below →
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 6 }}>
            {ANGLES.map((deg, idx) => (
              <button
                key={deg}
                type="button"
                onClick={() => {
                  setAutoSpin(false);
                  setAngleIdx(idx);
                }}
                style={{
                  minWidth: 44,
                  height: 32,
                  padding: '0 8px',
                  borderRadius: 999,
                  fontSize: 12,
                  fontFamily: 'var(--font-mono)',
                  fontWeight: angleIdx === idx ? 700 : 500,
                  border: angleIdx === idx ? '1.5px solid #1a73e8' : '1px solid #dadce0',
                  background: angleIdx === idx ? '#e8f0fe' : '#ffffff',
                  color: angleIdx === idx ? '#185abc' : '#3c4043',
                  cursor: 'pointer',
                }}
              >
                {deg}°
              </button>
            ))}
          </div>

          {/* Active worn pieces summary bar */}
          {activeWornItems.length > 0 && (
            <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #e8eaed', display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {activeWornItems.map((it) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => onOpenItem(it)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 10px',
                    borderRadius: 999,
                    border: '1px solid #dadce0',
                    background: '#f8f9fa',
                    color: '#202124',
                    fontSize: 12,
                    cursor: 'pointer',
                  }}
                >
                  <span style={{ width: 9, height: 9, borderRadius: '50%', background: it.colorHex, border: '1px solid rgba(0,0,0,0.2)' }} />
                  <span style={{ fontWeight: 500 }}>{it.designer !== 'Unknown' ? `${it.designer} · ` : ''}{it.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Wardrobe Selector or Studio Lookbook */}
        <div
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius)',
            padding: 20,
            boxShadow: 'var(--shadow-1)',
          }}
        >
          {mode === 'mixer' ? (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-2)' }}>Fit:</span>
                  {(['slim', 'tailored', 'relaxed'] as FitPreset[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={`btn btn--sm ${fit === f ? 'btn--primary' : ''}`}
                      onClick={() => setFit(f)}
                    >
                      {f === 'slim' ? 'Slim' : f === 'tailored' ? 'Tailored (M)' : 'Relaxed'}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={() =>
                    setSelectedSlots({ top: null, outer: null, bottom: null, neckwear: null, shoes: null })
                  }
                >
                  <RotateCcw size={13} />
                  <span>Reset to Base Tee</span>
                </button>
              </div>

              {/* Slot selector tabs */}
              <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 8, marginBottom: 12 }}>
                {(
                  [
                    { key: 'outer', label: 'Sweaters & Blazers' },
                    { key: 'top', label: 'Shirts & Polos' },
                    { key: 'bottom', label: 'Pants & Shorts' },
                    { key: 'neckwear', label: 'Ties' },
                    { key: 'shoes', label: 'Shoes' },
                  ] as Array<{ key: SlotKey; label: string }>
                ).map((s) => {
                  const hasSel = Boolean(selectedSlots[s.key]);
                  const active = activeSlot === s.key;
                  return (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => setActiveSlot(s.key)}
                      className={`btn btn--sm ${active ? 'btn--primary' : ''}`}
                    >
                      <span>{s.label}</span>
                      {hasSel && (
                        <span
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: '50%',
                            background: active ? '#ffffff' : 'var(--g-green)',
                          }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                <input
                  type="search"
                  value={slotSearch}
                  onChange={(e) => setSlotSearch(e.target.value)}
                  placeholder={`Search ${activeSlot} by brand, color, or style...`}
                  style={{
                    flex: 1,
                    height: 38,
                    padding: '0 12px',
                    borderRadius: 999,
                    border: '1px solid var(--line-strong)',
                    background: 'var(--bg)',
                    color: 'var(--ink)',
                    fontSize: 13,
                  }}
                />
                {selectedSlots[activeSlot] && (
                  <button
                    type="button"
                    className="btn btn--sm"
                    onClick={() => setSelectedSlots((prev) => ({ ...prev, [activeSlot]: null }))}
                  >
                    Remove Layer
                  </button>
                )}
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))',
                  gap: 10,
                  maxHeight: 460,
                  overflowY: 'auto',
                  paddingRight: 4,
                }}
              >
                {slotCandidates.map((it) => {
                  const isWorn = selectedSlots[activeSlot] === it.id;
                  return (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() =>
                        setSelectedSlots((prev) => ({
                          ...prev,
                          [activeSlot]: prev[activeSlot] === it.id ? null : it.id,
                        }))
                      }
                      style={{
                        textAlign: 'left',
                        padding: 8,
                        borderRadius: 14,
                        border: isWorn ? '2px solid var(--accent)' : '1px solid var(--line)',
                        background: isWorn ? 'var(--accent-soft)' : 'var(--bg)',
                        cursor: 'pointer',
                      }}
                    >
                      <div
                        style={{
                          aspectRatio: '1 / 1',
                          background: '#ffffff',
                          borderRadius: 10,
                          overflow: 'hidden',
                          marginBottom: 6,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <img
                          src={it.flatLayUrl}
                          alt={it.name}
                          loading="lazy"
                          style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                        />
                      </div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {it.designer}
                      </div>
                      <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink)', lineHeight: 1.25, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                        {it.name}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <div>
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 500, margin: '0 0 6px' }}>
                Photorealistic Studio Drapes
              </h2>
              <p style={{ fontSize: 13.5, color: 'var(--ink-2)', margin: '0 0 16px' }}>
                Full-body studio renders calibrated to 5&apos;11&quot;, 175 lbs on pure white using your multi-angle reference portraits.
              </p>

              <div style={{ display: 'grid', gap: 10 }}>
                {STUDIO_LOOKS.map((look) => {
                  const active = activeLookId === look.id;
                  return (
                    <button
                      key={look.id}
                      type="button"
                      onClick={() => {
                        setActiveLookId(look.id);
                        if (!look.has360) setAngleIdx(0);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        padding: 10,
                        borderRadius: 16,
                        border: active ? '2px solid var(--accent)' : '1px solid var(--line)',
                        background: active ? 'var(--accent-soft)' : 'var(--bg)',
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      <img
                        src={expression === 'smiling' ? look.smlUrl : look.natUrl}
                        alt={look.title}
                        style={{ width: 52, height: 68, objectFit: 'cover', borderRadius: 10, background: '#ffffff', border: '1px solid var(--line)' }}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>{look.title}</div>
                        <div style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 2 }}>{look.subtitle}</div>
                      </div>
                      {look.has360 && (
                        <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', fontWeight: 700, padding: '3px 8px', borderRadius: 999, background: 'var(--g-blue-600)', color: '#ffffff' }}>
                          360°
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
