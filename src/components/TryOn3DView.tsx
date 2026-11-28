import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Sparkles, Layers, Bookmark } from 'lucide-react';
import type { ClosetItem, OwnerId } from '../types';
import { classifyTryOnSlot, matchItemToPalette, type OwnerColorPalette } from '../lib/best-colors';
import type { SavedOutfit } from '../lib/persistence';

interface TryOn3DViewProps {
  owner: OwnerId;
  items: ClosetItem[];
  palette: OwnerColorPalette;
  selectedSlots: Record<string, string | null>;
  fit: 'slim' | 'tailored' | 'relaxed';
  savedOutfits: SavedOutfit[];
  onChangeSlots: (next: Record<string, string | null>) => void;
  onChangeFit: (next: 'slim' | 'tailored' | 'relaxed') => void;
  onSaveOutfit: (name: string) => void;
  onOpenItem: (item: ClosetItem) => void;
}

type TryOnMode = 'mixer' | 'studio';
type FitPreset = 'slim' | 'tailored' | 'relaxed';
type SlotKey = 'top' | 'outer' | 'bottom' | 'neckwear' | 'shoes';

const ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;

const ANGLE_LABELS: Record<number, string> = {
  0: 'Front',
  45: '45° Left',
  90: 'Left Side',
  135: '135° Back',
  180: 'Back',
  225: '225° Back',
  270: 'Right Side',
  315: '315° Right',
};

interface StudioLook {
  id: string;
  title: string;
  subtitle: string;
  itemIds: string[];
  has360: boolean;
  url: string;
}

const STUDIO_LOOKS: StudioLook[] = [
  {
    id: 'fairisle',
    title: 'Dog & Pine Fair Isle + Selvedge Denim',
    subtitle: 'Full 360° turntable · Oatmeal, Navy & Rust',
    itemIds: ['drive-9109'],
    has360: true,
    url: '/tryon/fair_000_nat.jpg',
  },
  {
    id: 'octobre',
    title: 'Forest Donegal Crewneck & Navy Chinos',
    subtitle: 'Best Color match: Forest Green + Navy',
    itemIds: ['drive-9112'],
    has360: false,
    url: '/tryon/oct_000_nat.jpg',
  },
  {
    id: 'quince',
    title: 'Sage Cashmere Crewneck & Camel Chinos',
    subtitle: 'Best Color match: Sage + Camel',
    itemIds: ['drive-9113'],
    has360: false,
    url: '/tryon/qnc_000_nat.jpg',
  },
  {
    id: 'polo',
    title: 'Textured Oatmeal Knit Polo & Shorts',
    subtitle: 'Best Color match: Oatmeal + Navy',
    itemIds: ['drive-8763'],
    has360: false,
    url: '/tryon/pol_000_nat.jpg',
  },
  {
    id: 'brooks',
    title: 'Camel Mallard Jacquard & Loafers',
    subtitle: 'Best Color match: Camel + Forest Green',
    itemIds: ['drive-9110'],
    has360: false,
    url: '/tryon/brk_000_nat.jpg',
  },
  {
    id: 'blazer',
    title: 'Charcoal Herringbone Suit & Striped Tie',
    subtitle: 'Best Color match: Charcoal + Slate Blue',
    itemIds: ['drive-8877', 'drive-9107'],
    has360: false,
    url: '/tryon/blz_000_nat.jpg',
  },
];

function padAngle(deg: number): string {
  return String(deg).padStart(3, '0');
}

export const TryOn3DView: React.FC<TryOn3DViewProps> = ({
  owner,
  items,
  palette,
  selectedSlots,
  fit,
  savedOutfits,
  onChangeSlots,
  onChangeFit,
  onSaveOutfit,
  onOpenItem,
}) => {
  const [mode, setMode] = useState<TryOnMode>('mixer');
  const [angleIdx, setAngleIdx] = useState<number>(0);
  const [autoSpin, setAutoSpin] = useState<boolean>(false);
  const [activeSlot, setActiveSlot] = useState<SlotKey>('outer');
  const [slotSearch, setSlotSearch] = useState<string>('');
  const [bestColorsOnly, setBestColorsOnly] = useState<boolean>(false);
  const [activeLookId, setActiveLookId] = useState<string>('fairisle');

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
        const distWhite = Math.max(255 - d[i], 255 - d[i + 1], 255 - d[i + 2]);
        if (distWhite < 11) {
          d[i + 3] = 0;
        } else if (distWhite < 25) {
          d[i + 3] = Math.round(((distWhite - 11) / 14) * 255);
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

  useEffect(() => {
    if (!autoSpin) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => {
      setAngleIdx((prev) => (prev + 1) % ANGLES.length);
    }, 640);
    return () => window.clearInterval(id);
  }, [autoSpin]);

  useEffect(() => {
    if (owner === 'briar') {
      void loadImage('/tryon/briar_base_000.jpg');
      return;
    }
    for (const deg of ANGLES) {
      const code = padAngle(deg);
      void loadImage(deg === 0 ? '/tryon/base_000_nat.jpg' : `/tryon/base_${code}.jpg`);
      void loadImage(deg === 0 ? '/tryon/fair_000_nat.jpg' : `/tryon/fair_${code}.jpg`);
    }
  }, [owner, loadImage]);

  const itemsById = useMemo(() => {
    const m = new Map<string, ClosetItem>();
    for (const it of items) m.set(it.id, it);
    return m;
  }, [items]);

  const paletteMatches = useMemo(() => {
    const m = new Map<string, string>();
    for (const it of items) {
      const res = matchItemToPalette(it, palette);
      if (res && res.isStrongMatch) m.set(it.id, res.swatch.name);
    }
    return m;
  }, [items, palette]);

  // Render 3D canvas with anatomically aligned v4 neck & collar connection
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

      if (owner === 'briar') {
        try {
          const bImg = await loadImage('/tryon/briar_base_000.jpg');
          if (cancelled) return;
          ctx.drawImage(bImg, 0, 0, W, H);
          const order: SlotKey[] = ['bottom', 'top', 'outer'];
          for (const slot of order) {
            const id = selectedSlots[slot];
            const it = id ? itemsById.get(id) : undefined;
            if (!it?.flatLayUrl) continue;
            const cut = await getTransparentGarmentCanvas(it.flatLayUrl);
            if (cancelled) return;
            const topY = slot === 'bottom' ? 0.45 * H : 0.16 * H;
            const botY = slot === 'bottom' ? 0.84 * H : 0.50 * H;
            const gw = (slot === 'bottom' ? 0.28 : 0.36) * W;
            ctx.drawImage(cut, 0.5 * W - gw / 2, topY, gw, botY - topY);
          }
        } catch {
          // ignore
        }
        return;
      }

      const deg = ANGLES[angleIdx];
      const code = padAngle(deg);

      if (mode === 'studio') {
        const look = STUDIO_LOOKS.find((l) => l.id === activeLookId) ?? STUDIO_LOOKS[0];
        const frameUrl = look.has360 && deg !== 0 ? `/tryon/fair_${code}.jpg` : look.url;
        try {
          const img = await loadImage(frameUrl);
          if (!cancelled) ctx.drawImage(img, 0, 0, W, H);
        } catch {
          // ignore
        }
        return;
      }

      // Photorealistic 8-angle Fair Isle fast-path when Fair Isle is worn solo
      if (
        selectedSlots.outer === 'drive-9109' &&
        !selectedSlots.bottom &&
        !selectedSlots.neckwear &&
        !selectedSlots.shoes
      ) {
        const fairUrl = deg === 0 ? '/tryon/fair_000_nat.jpg' : `/tryon/fair_${code}.jpg`;
        try {
          const img = await loadImage(fairUrl);
          if (!cancelled) ctx.drawImage(img, 0, 0, W, H);
          return;
        } catch {
          // continue
        }
      }

      const baseUrl = deg === 0 ? '/tryon/base_000_nat.jpg' : `/tryon/base_${code}.jpg`;
      let baseImg: HTMLImageElement;
      try {
        baseImg = await loadImage(baseUrl);
      } catch {
        return;
      }
      if (cancelled) return;

      ctx.drawImage(baseImg, 0, 0, W, H);

      // If any custom top or outer garment is worn, cleanly suppress the underlying grey t-shirt
      // collar & outer sleeve edges so open collars show natural bare neck skin!
      const hasUpperGarment = Boolean(selectedSlots.top || selectedSlots.outer);
      if (hasUpperGarment) {
        const idata = ctx.getImageData(0, Math.round(0.155 * H), W, Math.round(0.41 * H));
        const px = idata.data;
        const yOff = Math.round(0.155 * H);
        for (let i = 0; i < px.length; i += 4) {
          const r = px[i];
          const g = px[i + 1];
          const b = px[i + 2];
          const maxC = Math.max(r, g, b);
          const minC = Math.min(r, g, b);
          const sat = maxC - minC;
          const mean = (r + g + b) / 3;
          // Grey heather t-shirt has very low saturation (< 16) and mid-lightness (150..236), unlike warm skin (r - b > 18)
          if (sat < 16 && mean > 148 && mean < 238 && r - b < 16) {
            const pIdx = i / 4;
            const x = pIdx % W;
            const y = Math.floor(pIdx / W) + yOff;
            // Inside central V-neck collarbone zone, fill with warm bare neck skin so open polos/shirts connect naturally!
            if (y < 0.235 * H && x > 0.43 * W && x < 0.57 * W && deg !== 180) {
              px[i] = 215;
              px[i + 1] = 176;
              px[i + 2] = 154;
            } else {
              px[i] = 255;
              px[i + 1] = 255;
              px[i + 2] = 255;
            }
          }
        }
        ctx.putImageData(idata, 0, yOff);
      }

      const fitScale = fit === 'slim' ? 0.95 : fit === 'relaxed' ? 1.06 : 1.0;
      const rad = (deg * Math.PI) / 180;
      const absCos = Math.abs(Math.cos(rad));
      const isBack = deg > 90 && deg < 270;
      const isSide = deg === 90 || deg === 270;

      // Exact v4 measured studio anchors per angle
      const teeWidthByDeg: Record<number, number> = {
        0: 0.382,
        45: 0.358,
        90: 0.205,
        135: 0.365,
        180: 0.388,
        225: 0.365,
        270: 0.205,
        315: 0.360,
      };
      const teeCxByDeg: Record<number, number> = {
        0: 0.496,
        45: 0.503,
        90: 0.510,
        135: 0.508,
        180: 0.498,
        225: 0.492,
        270: 0.490,
        315: 0.501,
      };

      const order: SlotKey[] = ['bottom', 'shoes', 'top', 'outer', 'neckwear'];
      for (const slot of order) {
        const id = selectedSlots[slot];
        if (!id) continue;
        if (slot === 'top' && selectedSlots.outer) {
          const outerIt = itemsById.get(selectedSlots.outer);
          const outerSub = `${outerIt?.subcategory ?? ''} ${outerIt?.name ?? ''}`.toLowerCase();
          if (!outerSub.includes('blazer') && !outerSub.includes('suit') && !outerSub.includes('vest')) {
            continue;
          }
        }
        const item = itemsById.get(id);
        if (!item?.flatLayUrl) continue;
        const cut = await getTransparentGarmentCanvas(item.flatLayUrl);
        if (cancelled) return;

        const sub = `${item.subcategory} ${item.name}`.toLowerCase();
        const isShorts = slot === 'bottom' && sub.includes('short');
        const isLongCoat =
          slot === 'outer' && (sub.includes('coat') || sub.includes('blazer') || sub.includes('suit'));

        let topY = 0.160 * H;
        let botY = 0.558 * H;
        let projW = (teeWidthByDeg[deg] ?? 0.37) * W * fitScale;
        let centerX = (teeCxByDeg[deg] ?? 0.5) * W;

        if (slot === 'outer') {
          topY = 0.157 * H;
          botY = (isLongCoat ? 0.595 : 0.565) * H;
          projW *= 1.045;
        } else if (slot === 'bottom') {
          topY = 0.535 * H;
          botY = (isShorts ? 0.715 : 0.915) * H;
          projW = (isSide ? 0.165 : isShorts ? 0.295 : 0.278) * W * fitScale;
        } else if (slot === 'neckwear') {
          if (isBack || isSide) continue;
          const isBow = sub.includes('bow');
          topY = 0.172 * H;
          botY = (isBow ? 0.218 : 0.425) * H;
          projW = (isBow ? 0.095 : 0.075) * W * Math.max(0.4, absCos);
          centerX = W * (0.498 - 0.025 * Math.sin(rad));
        } else if (slot === 'shoes') {
          topY = 0.895 * H;
          botY = 0.985 * H;
          projW = 0.265 * W;
        }

        let sx = 0;
        let sw = cut.width;
        if (isSide && (slot === 'top' || slot === 'outer')) {
          sx = Math.round(cut.width * 0.24);
          sw = Math.round(cut.width * 0.52);
        } else if (isSide && slot === 'bottom') {
          sx = Math.round(cut.width * 0.18);
          sw = Math.round(cut.width * 0.48);
        }

        const slices = 24;
        const dstH = botY - topY;
        const dstX0 = centerX - projW / 2;

        for (let s = 0; s < slices; s++) {
          const u0 = s / slices;
          const u1 = (s + 1) / slices;
          const srcU = isBack ? 1 - u1 : u0;
          const sliceSx = sx + srcU * sw;
          const sliceSw = Math.max(1, sw / slices);
          const nx = u0 + u1 - 1;
          const archY =
            slot === 'top' || slot === 'outer' ? (1 - nx * nx) * 2.5 * (isBack ? -0.5 : 1) : 0;
          const dx = dstX0 + u0 * projW;
          const dw = projW / slices + 0.6;
          ctx.drawImage(cut, sliceSx, 0, sliceSw, cut.height, dx, topY + archY, dw, dstH);
        }
      }

      // Layer ONLY Robbie's non-white foreground head/beard/jawline (NEVER a white background box!)
      // so shirt/blazer collars wrap naturally around the sides of his real human neck!
      const headH = Math.round(0.176 * H);
      const offHead = document.createElement('canvas');
      offHead.width = W;
      offHead.height = headH;
      const hctx = offHead.getContext('2d');
      if (hctx) {
        hctx.drawImage(
          baseImg,
          0,
          0,
          baseImg.naturalWidth,
          Math.round(0.176 * baseImg.naturalHeight),
          0,
          0,
          W,
          headH,
        );
        const hData = hctx.getImageData(0, 0, W, headH);
        const hd = hData.data;
        for (let i = 0; i < hd.length; i += 4) {
          const r = hd[i];
          const g = hd[i + 1];
          const b = hd[i + 2];
          const distWhite = Math.max(255 - r, 255 - g, 255 - b);
          const sat = Math.max(r, g, b) - Math.min(r, g, b);
          const py = Math.floor(i / 4 / W);
          // Exclude pure white background AND any grey t-shirt shoulder pixels near bottom of head box
          if (distWhite < 16 || (py > headH * 0.85 && sat < 15 && r > 150)) {
            hd[i + 3] = 0;
          } else if (distWhite < 30) {
            hd[i + 3] = Math.round(((distWhite - 16) / 14) * 255);
          }
        }
        hctx.putImageData(hData, 0, 0);
        ctx.drawImage(offHead, 0, 0);
      }
    };

    void renderCanvas();
    return () => {
      cancelled = true;
    };
  }, [
    owner,
    angleIdx,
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
      if (classifyTryOnSlot(it) !== activeSlot) return false;
      if (bestColorsOnly && !paletteMatches.has(it.id)) return false;
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        it.designer.toLowerCase().includes(q) ||
        it.color.toLowerCase().includes(q) ||
        it.subcategory.toLowerCase().includes(q)
      );
    });
  }, [items, activeSlot, slotSearch, bestColorsOnly, paletteMatches]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (owner === 'briar') return;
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

  return (
    <section aria-labelledby="tryon-heading" style={{ paddingBottom: 48 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: 18 }}>
        <h1
          id="tryon-heading"
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: 'clamp(24px, 2.8vw, 32px)',
            fontWeight: 500,
            letterSpacing: '-0.02em',
            margin: 0,
          }}
        >
          {owner === 'briar' ? 'Briar’s Try-On Studio' : 'Virtual Try-On'}
        </h1>

        {owner === 'robbie' && (
          <div className="segmented-tabs" role="tablist" aria-label="Try-on mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'mixer'}
              className={`segmented-tabs__tab ${mode === 'mixer' ? 'is-active' : ''}`}
              onClick={() => setMode('mixer')}
            >
              <Layers size={14} style={{ marginRight: 5 }} />
              <span>Wardrobe Mixer</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'studio'}
              className={`segmented-tabs__tab ${mode === 'studio' ? 'is-active' : ''}`}
              onClick={() => setMode('studio')}
            >
              <Sparkles size={14} style={{ marginRight: 5 }} />
              <span>Studio Looks</span>
            </button>
          </div>
        )}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))',
          gap: 24,
          alignItems: 'start',
        }}
      >
        {/* Pure #FFFFFF Studio Stage */}
        <div
          style={{
            background: '#ffffff',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius)',
            padding: 16,
            boxShadow: 'var(--shadow-1)',
          }}
        >
          {owner === 'robbie' && (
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
                  onClick={() => {
                    const label = window.prompt('Save current outfit as:');
                    if (label && label.trim()) onSaveOutfit(label.trim());
                  }}
                >
                  <Bookmark size={13} />
                  <span>Save Look</span>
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
          )}

          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{
              touchAction: 'pan-y',
              cursor: owner === 'robbie' ? 'grab' : 'default',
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
              aria-label="Virtual try-on preview on pure white studio background"
              style={{ width: '100%', maxWidth: 420, height: 'auto', display: 'block', background: '#ffffff' }}
            />
          </div>

          {owner === 'robbie' && (
            <>
              <div style={{ textAlign: 'center', fontSize: 12, color: '#5f6368', marginTop: 6, marginBottom: 10 }}>
                Drag left or right to rotate 360°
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
            </>
          )}
        </div>

        {/* Wardrobe Selector / Studio Looks */}
        <div
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius)',
            padding: 20,
            boxShadow: 'var(--shadow-1)',
          }}
        >
          {mode === 'mixer' || owner === 'briar' ? (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {(['slim', 'tailored', 'relaxed'] as FitPreset[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={`btn btn--sm ${fit === f ? 'btn--primary' : ''}`}
                      onClick={() => onChangeFit(f)}
                    >
                      {f === 'slim' ? 'Slim' : f === 'tailored' ? 'Tailored' : 'Relaxed'}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`btn btn--sm ${bestColorsOnly ? 'btn--green' : ''}`}
                    onClick={() => setBestColorsOnly((v) => !v)}
                  >
                    ★ Best Colors
                  </button>
                </div>

                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={() =>
                    onChangeSlots({ top: null, outer: null, bottom: null, neckwear: null, shoes: null })
                  }
                >
                  <RotateCcw size={13} />
                  <span>Clear</span>
                </button>
              </div>

              {savedOutfits.length > 0 && (
                <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 8, marginBottom: 10 }}>
                  {savedOutfits.map((so) => (
                    <button
                      key={so.id}
                      type="button"
                      className="btn btn--sm"
                      onClick={() => {
                        onChangeSlots(so.slots);
                        onChangeFit(so.fit);
                      }}
                    >
                      <Bookmark size={12} />
                      <span>{so.name}</span>
                    </button>
                  ))}
                </div>
              )}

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
                  placeholder={`Search ${activeSlot}...`}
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
              </div>

              {slotCandidates.length === 0 ? (
                <div style={{ padding: 24, textAlign: 'center', fontSize: 13, color: 'var(--ink-2)' }}>
                  {owner === 'briar'
                    ? 'Upload Briar’s clothing photos to start mixing and matching looks here.'
                    : 'No matching pieces for this filter.'}
                </div>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(114px, 1fr))',
                    gap: 10,
                    maxHeight: 460,
                    overflowY: 'auto',
                    paddingRight: 4,
                  }}
                >
                  {slotCandidates.map((it) => {
                    const isWorn = selectedSlots[activeSlot] === it.id;
                    const bestShade = paletteMatches.get(it.id);
                    return (
                      <div
                        key={it.id}
                        style={{
                          padding: 8,
                          borderRadius: 14,
                          border: isWorn ? '2px solid var(--accent)' : '1px solid var(--line)',
                          background: isWorn ? 'var(--accent-soft)' : 'var(--bg)',
                          display: 'flex',
                          flexDirection: 'column',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onChangeSlots({
                              ...selectedSlots,
                              [activeSlot]: selectedSlots[activeSlot] === it.id ? null : it.id,
                            })
                          }
                          style={{
                            textAlign: 'left',
                            background: 'none',
                            border: 'none',
                            padding: 0,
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
                              position: 'relative',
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
                            {bestShade && (
                              <span
                                style={{
                                  position: 'absolute',
                                  top: 4,
                                  right: 4,
                                  padding: '1px 5px',
                                  borderRadius: 999,
                                  fontSize: 12,
                                  fontWeight: 700,
                                  background: 'rgba(36, 66, 50, 0.9)',
                                  color: '#ffffff',
                                }}
                                title={`Matches your Best Color: ${bestShade}`}
                              >
                                ★
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {it.designer}
                          </div>
                          <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink)', lineHeight: 1.25, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                            {it.name}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenItem(it)}
                          style={{
                            marginTop: 6,
                            fontSize: 12,
                            color: 'var(--ink-2)',
                            background: 'none',
                            border: 'none',
                            textAlign: 'left',
                            padding: 0,
                            cursor: 'pointer',
                          }}
                        >
                          Details →
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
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
                      src={look.url}
                      alt={look.title}
                      style={{ width: 52, height: 68, objectFit: 'cover', borderRadius: 10, background: '#ffffff', border: '1px solid var(--line)' }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>{look.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 2 }}>{look.subtitle}</div>
                    </div>
                    {look.has360 && (
                      <span style={{ fontSize: 12, fontFamily: 'var(--font-mono)', fontWeight: 700, padding: '3px 8px', borderRadius: 999, background: 'var(--g-blue-600)', color: '#ffffff' }}>
                        360°
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
