import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Layers,
  Maximize2,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { ClosetItem, OwnerId } from '../types';
import {
  classifyTryOnSlot,
  matchItemToPalette,
  type OwnerColorPalette,
  type TryOnSlotKey,
} from '../lib/best-colors';
import type { OutfitOccasion, SavedOutfit } from '../lib/persistence';
import type { LightboxImageTarget } from './ImageLightboxModal';

interface TryOn3DViewProps {
  owner: OwnerId;
  items: ClosetItem[];
  palette: OwnerColorPalette;
  selectedSlots: Record<string, string | null>;
  fit: 'slim' | 'tailored' | 'relaxed';
  savedOutfits: SavedOutfit[];
  onChangeSlots: (next: Record<string, string | null>) => void;
  onChangeFit: (next: 'slim' | 'tailored' | 'relaxed') => void;
  onSaveOutfit: (name: string, occasion: OutfitOccasion) => void;
  onDeleteOutfit: (id: string) => void;
  onOpenItem: (item: ClosetItem) => void;
  onZoomImage: (target: LightboxImageTarget) => void;
  onAddClothing?: () => void;
}

type TryOnMode = 'mixer' | 'studio' | 'outfits';
type FitPreset = 'slim' | 'tailored' | 'relaxed';

const OCCASIONS: OutfitOccasion[] = ['Work', 'Weekend', 'Golf', 'Date Night', 'Bellport'];

const SLOT_TABS: Array<{ key: TryOnSlotKey; label: string }> = [
  { key: 'top', label: 'Shirts & Polos' },
  { key: 'outer', label: 'Sweaters & Blazers' },
  { key: 'bottom', label: 'Pants & Shorts' },
  { key: 'shoes', label: 'Shoes' },
  { key: 'eyewear', label: 'Glasses & Sunglasses' },
  { key: 'belt', label: 'Belts' },
  { key: 'watch', label: 'Watches & Wrist' },
  { key: 'neckwear', label: 'Ties & Scarves' },
  { key: 'hat', label: 'Hats & Caps' },
];

interface StudioLook {
  id: string;
  title: string;
  subtitle: string;
  slots: Record<string, string | null>;
  url: string;
}

const STUDIO_LOOKS: StudioLook[] = [
  {
    id: 'fairisle',
    title: 'Dog & Pine Fair Isle + Selvedge Denim',
    subtitle: 'Best Color match: Oatmeal, Navy & Rust',
    slots: {
      top: null,
      outer: 'drive-9109',
      bottom: 'drive-8840',
      shoes: 'drive-9040',
      eyewear: null,
      belt: null,
      watch: null,
      neckwear: null,
      hat: null,
    },
    url: '/tryon/fair_000_nat.jpg',
  },
  {
    id: 'octobre',
    title: 'Forest Donegal Crewneck & Navy Chinos',
    subtitle: 'Best Color match: Forest Green + Navy',
    slots: {
      top: null,
      outer: 'drive-9112',
      bottom: 'drive-8840',
      shoes: 'drive-9040',
      eyewear: null,
      belt: null,
      watch: null,
      neckwear: null,
      hat: null,
    },
    url: '/tryon/oct_000_nat.jpg',
  },
  {
    id: 'quince',
    title: 'Sage Cashmere Crewneck & Camel Chinos',
    subtitle: 'Best Color match: Sage + Camel',
    slots: {
      top: null,
      outer: 'drive-9113',
      bottom: 'drive-8768',
      shoes: 'drive-9040',
      eyewear: null,
      belt: null,
      watch: null,
      neckwear: null,
      hat: null,
    },
    url: '/tryon/qnc_000_nat.jpg',
  },
  {
    id: 'polo',
    title: 'Textured Oatmeal Knit Polo & Shorts',
    subtitle: 'Best Color match: Oatmeal + Navy',
    slots: {
      top: 'drive-8763',
      outer: null,
      bottom: 'drive-8771',
      shoes: 'drive-9040',
      eyewear: null,
      belt: null,
      watch: null,
      neckwear: null,
      hat: null,
    },
    url: '/tryon/pol_000_nat.jpg',
  },
  {
    id: 'brooks',
    title: 'Camel Mallard Jacquard & Loafers',
    subtitle: 'Best Color match: Camel + Forest Green',
    slots: {
      top: null,
      outer: 'drive-9110',
      bottom: 'drive-8840',
      shoes: 'drive-9039',
      eyewear: null,
      belt: null,
      watch: null,
      neckwear: null,
      hat: null,
    },
    url: '/tryon/brk_000_nat.jpg',
  },
  {
    id: 'blazer',
    title: 'Charcoal Herringbone Suit & Striped Tie',
    subtitle: 'Best Color match: Charcoal + Slate Blue',
    slots: {
      top: 'drive-8898',
      outer: 'drive-8877',
      bottom: 'drive-8769',
      shoes: 'drive-9039',
      eyewear: null,
      belt: 'drive-8942',
      watch: null,
      neckwear: 'drive-9107',
      hat: null,
    },
    url: '/tryon/blz_000_nat.jpg',
  },
];

const HERO_UPPER_URLS: Record<string, string> = {
  'drive-9109': '/tryon/fair_000_nat.jpg',
  'drive-9112': '/tryon/oct_000_nat.jpg',
  'drive-9113': '/tryon/qnc_000_nat.jpg',
  'drive-8763': '/tryon/pol_000_nat.jpg',
  'drive-9110': '/tryon/brk_000_nat.jpg',
};

function hexToRgb(hex: string): [number, number, number] {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#3b4a62';
  return [
    parseInt(clean.slice(1, 3), 16),
    parseInt(clean.slice(3, 5), 16),
    parseInt(clean.slice(5, 7), 16),
  ];
}

function isSkinPixel(r: number, g: number, b: number): boolean {
  return r > 96 && g < 195 && b < 168 && r - b >= 22 && r - g >= 9 && r > g;
}

function pingPong(val: number, period: number): number {
  const m = ((val % (period * 2)) + period * 2) % (period * 2);
  return m < period ? m : period * 2 - 1 - m;
}

interface GarmentSwatchData {
  rgb: [number, number, number];
  tile: ImageData | null;
  chest: ImageData | null;
  isGraphic: boolean;
  hasPattern: boolean;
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
  onDeleteOutfit,
  onOpenItem,
  onZoomImage,
  onAddClothing,
}) => {
  const [mode, setMode] = useState<TryOnMode>('mixer');
  const [activeSlot, setActiveSlot] = useState<TryOnSlotKey>('top');
  const [slotSearch, setSlotSearch] = useState<string>('');
  const [bestColorsOnly, setBestColorsOnly] = useState<boolean>(false);
  const [activeLookId, setActiveLookId] = useState<string>('fairisle');

  const [saveComposerOpen, setSaveComposerOpen] = useState<boolean>(false);
  const [newOutfitName, setNewOutfitName] = useState<string>('');
  const [newOutfitOccasion, setNewOutfitOccasion] = useState<OutfitOccasion>('Weekend');
  const [occasionFilter, setOccasionFilter] = useState<'All' | OutfitOccasion>('All');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const imgDataCacheRef = useRef<Map<string, ImageData>>(new Map());
  const swatchCacheRef = useRef<Map<string, GarmentSwatchData>>(new Map());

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

  const getTemplateImageData = useCallback(
    async (url: string, W: number, H: number): Promise<ImageData> => {
      const key = `${url}_${W}x${H}`;
      const cached = imgDataCacheRef.current.get(key);
      if (cached) return cached;
      const img = await loadImage(url);
      const off = document.createElement('canvas');
      off.width = W;
      off.height = H;
      const ctx = off.getContext('2d')!;
      ctx.drawImage(img, 0, 0, W, H);
      const data = ctx.getImageData(0, 0, W, H);
      imgDataCacheRef.current.set(key, data);
      return data;
    },
    [loadImage],
  );

  const getGarmentSwatch = useCallback(
    async (item: ClosetItem): Promise<GarmentSwatchData> => {
      const cacheKey = `${item.id}_${item.colorHex}_${item.flatLayUrl}`;
      const cached = swatchCacheRef.current.get(cacheKey);
      if (cached) return cached;

      const fallbackRgb = hexToRgb(item.colorHex);
      const lowerText = `${item.name} ${item.subcategory} ${item.pattern} ${item.designer}`.toLowerCase();
      const isGraphic =
        item.pattern === 'Graphic' ||
        lowerText.includes('graphic') ||
        lowerText.includes('liberty') ||
        lowerText.includes('cotopaxi') ||
        lowerText.includes('mohonk') ||
        lowerText.includes('magic') ||
        lowerText.includes('sag harbor') ||
        lowerText.includes('north fork') ||
        lowerText.includes('wave') ||
        item.source === 'photo-upload';

      const hasPattern =
        item.pattern === 'Stripe' ||
        item.pattern === 'Plaid / Check' ||
        item.pattern === 'Micro-Print' ||
        item.pattern === 'Herringbone' ||
        lowerText.includes('stripe') ||
        lowerText.includes('gingham') ||
        lowerText.includes('plaid') ||
        lowerText.includes('print') ||
        lowerText.includes('daisy') ||
        lowerText.includes('lemon') ||
        lowerText.includes('floral');

      if (!item.flatLayUrl) {
        const res: GarmentSwatchData = {
          rgb: fallbackRgb,
          tile: null,
          chest: null,
          isGraphic: false,
          hasPattern: false,
        };
        swatchCacheRef.current.set(cacheKey, res);
        return res;
      }

      try {
        const img = await loadImage(item.flatLayUrl);
        const S = 200;
        const scanCanvas = document.createElement('canvas');
        scanCanvas.width = S;
        scanCanvas.height = S;
        const sctx = scanCanvas.getContext('2d')!;
        sctx.fillStyle = '#ffffff';
        sctx.fillRect(0, 0, S, S);
        sctx.drawImage(img, 0, 0, S, S);
        const scan = sctx.getImageData(0, 0, S, S);
        const sd = scan.data;

        let bx0 = S;
        let by0 = S;
        let bx1 = 0;
        let by1 = 0;
        let nwCount = 0;
        for (let y = 0; y < S; y++) {
          for (let x = 0; x < S; x++) {
            const idx = (y * S + x) * 4;
            if (Math.max(255 - sd[idx], 255 - sd[idx + 1], 255 - sd[idx + 2]) > 18) {
              if (x < bx0) bx0 = x;
              if (x > bx1) bx1 = x;
              if (y < by0) by0 = y;
              if (y > by1) by1 = y;
              nwCount++;
            }
          }
        }

        if (nwCount < 100 || bx1 <= bx0 || by1 <= by0) {
          const res: GarmentSwatchData = {
            rgb: fallbackRgb,
            tile: null,
            chest: null,
            isGraphic: false,
            hasPattern: false,
          };
          swatchCacheRef.current.set(cacheKey, res);
          return res;
        }

        const bw = Math.max(20, bx1 - bx0);
        const bh = Math.max(20, by1 - by0);

        const rs: number[] = [];
        const gs: number[] = [];
        const bs: number[] = [];

        for (let y = by0; y <= by1; y++) {
          for (let x = bx0; x <= bx1; x++) {
            const u = (x - bx0) / bw;
            const v = (y - by0) / bh;
            const inSampleZone = isGraphic
              ? (v >= 0.12 && v <= 0.42 && ((u >= 0.06 && u <= 0.26) || (u >= 0.74 && u <= 0.94))) ||
                (v >= 0.72 && v <= 0.92 && u >= 0.3 && u <= 0.7)
              : v >= 0.34 && v <= 0.68 && u >= 0.34 && u <= 0.66;
            if (!inSampleZone) continue;
            const idx = (y * S + x) * 4;
            const r = sd[idx];
            const g = sd[idx + 1];
            const b = sd[idx + 2];
            if (Math.max(255 - r, 255 - g, 255 - b) > 18) {
              rs.push(r);
              gs.push(g);
              bs.push(b);
            }
          }
        }

        let rgb: [number, number, number] = fallbackRgb;
        if (rs.length >= 30) {
          rs.sort((a, b) => a - b);
          gs.sort((a, b) => a - b);
          bs.sort((a, b) => a - b);
          const mid = rs.length >> 1;
          const weightImg = item.source === 'photo-upload' ? 0.95 : 0.85;
          rgb = [
            Math.round(rs[mid] * weightImg + fallbackRgb[0] * (1 - weightImg)),
            Math.round(gs[mid] * weightImg + fallbackRgb[1] * (1 - weightImg)),
            Math.round(bs[mid] * weightImg + fallbackRgb[2] * (1 - weightImg)),
          ];
        }

        // 128x128 pure interior fabric weave swatch (avoids sleeve cutouts & bottom split vents)
        const tileCanvas = document.createElement('canvas');
        tileCanvas.width = 128;
        tileCanvas.height = 128;
        const tctx = tileCanvas.getContext('2d')!;
        tctx.drawImage(
          scanCanvas,
          bx0 + bw * 0.36,
          by0 + bh * 0.34,
          Math.max(12, bw * 0.28),
          Math.max(12, bh * 0.24),
          0,
          0,
          128,
          128,
        );
        const tile = tctx.getImageData(0, 0, 128, 128);

        // 144x236 full-front chest graphic UV panel
        const chestCanvas = document.createElement('canvas');
        chestCanvas.width = 144;
        chestCanvas.height = 236;
        const cctx = chestCanvas.getContext('2d')!;
        cctx.drawImage(
          scanCanvas,
          bx0 + bw * 0.24,
          by0 + bh * 0.14,
          Math.max(20, bw * 0.52),
          Math.max(20, bh * 0.72),
          0,
          0,
          144,
          236,
        );
        const chest = cctx.getImageData(0, 0, 144, 236);

        const res: GarmentSwatchData = { rgb, tile, chest, isGraphic, hasPattern };
        swatchCacheRef.current.set(cacheKey, res);
        return res;
      } catch {
        const res: GarmentSwatchData = {
          rgb: fallbackRgb,
          tile: null,
          chest: null,
          isGraphic: false,
          hasPattern: false,
        };
        swatchCacheRef.current.set(cacheKey, res);
        return res;
      }
    },
    [loadImage],
  );

  useEffect(() => {
    if (owner === 'briar') {
      void loadImage('/tryon/briar_base_000.jpg');
      return;
    }
    const urls = [
      '/tryon/base_000_nat.jpg',
      '/tryon/oxf_000_nat.jpg',
      '/tryon/pol_000_nat.jpg',
      '/tryon/qnc_000_nat.jpg',
      '/tryon/brk_000_nat.jpg',
      '/tryon/blz_000_nat.jpg',
      '/tryon/fair_000_nat.jpg',
      '/tryon/oct_000_nat.jpg',
    ];
    for (const u of urls) void loadImage(u);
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

  // Calibrated Straight-On Photorealistic Studio Compositor (v8 — Exact Robbie Likeness)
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
          const bData = await getTemplateImageData('/tryon/briar_base_000.jpg', W, H);
          if (cancelled) return;
          const work = new ImageData(new Uint8ClampedArray(bData.data), W, H);
          const px = work.data;
          const topItem = selectedSlots.outer
            ? itemsById.get(selectedSlots.outer)
            : selectedSlots.top
              ? itemsById.get(selectedSlots.top)
              : undefined;
          const botItem = selectedSlots.bottom ? itemsById.get(selectedSlots.bottom) : undefined;
          if (topItem) {
            const sw = await getGarmentSwatch(topItem);
            for (let y = 145; y < 425; y++) {
              for (let x = 195; x < 445; x++) {
                const idx = (y * W + x) * 4;
                const r = px[idx];
                const g = px[idx + 1];
                const b = px[idx + 2];
                if (Math.max(255 - r, 255 - g, 255 - b) < 22 || isSkinPixel(r, g, b)) continue;
                const shade = Math.max(0.4, Math.min(1.2, (0.299 * r + 0.587 * g + 0.114 * b) / 215));
                px[idx] = Math.min(255, Math.round(sw.rgb[0] * shade));
                px[idx + 1] = Math.min(255, Math.round(sw.rgb[1] * shade));
                px[idx + 2] = Math.min(255, Math.round(sw.rgb[2] * shade));
              }
            }
          }
          if (botItem) {
            const sw = await getGarmentSwatch(botItem);
            for (let y = 425; y < 745; y++) {
              for (let x = 205; x < 435; x++) {
                const idx = (y * W + x) * 4;
                const r = px[idx];
                const g = px[idx + 1];
                const b = px[idx + 2];
                if (Math.max(255 - r, 255 - g, 255 - b) < 22 || isSkinPixel(r, g, b)) continue;
                const shade = Math.max(0.4, Math.min(1.2, (0.299 * r + 0.587 * g + 0.114 * b) / 195));
                px[idx] = Math.min(255, Math.round(sw.rgb[0] * shade));
                px[idx + 1] = Math.min(255, Math.round(sw.rgb[1] * shade));
                px[idx + 2] = Math.min(255, Math.round(sw.rgb[2] * shade));
              }
            }
          }
          if (!cancelled) ctx.putImageData(work, 0, 0);
        } catch {
          // ignore
        }
        return;
      }

      if (mode === 'studio') {
        const look = STUDIO_LOOKS.find((l) => l.id === activeLookId) ?? STUDIO_LOOKS[0];
        try {
          const img = await loadImage(look.url);
          if (!cancelled) ctx.drawImage(img, 0, 0, W, H);
        } catch {
          // ignore
        }
        return;
      }

      const topItem = selectedSlots.top ? itemsById.get(selectedSlots.top) : undefined;
      const outerItem = selectedSlots.outer ? itemsById.get(selectedSlots.outer) : undefined;
      const bottomItem = selectedSlots.bottom ? itemsById.get(selectedSlots.bottom) : undefined;
      const shoesItem = selectedSlots.shoes ? itemsById.get(selectedSlots.shoes) : undefined;
      const eyewearItem = selectedSlots.eyewear ? itemsById.get(selectedSlots.eyewear) : undefined;
      const beltItem = selectedSlots.belt ? itemsById.get(selectedSlots.belt) : undefined;
      const watchItem = selectedSlots.watch ? itemsById.get(selectedSlots.watch) : undefined;
      const neckwearItem = selectedSlots.neckwear ? itemsById.get(selectedSlots.neckwear) : undefined;
      const hatItem = selectedSlots.hat ? itemsById.get(selectedSlots.hat) : undefined;

      let baseData: ImageData;
      let oxfData: ImageData;
      let polData: ImageData;
      let qncData: ImageData;
      let brkData: ImageData;
      let blzData: ImageData;

      try {
        [baseData, oxfData, polData, qncData, brkData, blzData] = await Promise.all([
          getTemplateImageData('/tryon/base_000_nat.jpg', W, H),
          getTemplateImageData('/tryon/oxf_000_nat.jpg', W, H),
          getTemplateImageData('/tryon/pol_000_nat.jpg', W, H),
          getTemplateImageData('/tryon/qnc_000_nat.jpg', W, H),
          getTemplateImageData('/tryon/brk_000_nat.jpg', W, H),
          getTemplateImageData('/tryon/blz_000_nat.jpg', W, H),
        ]);
      } catch {
        return;
      }
      if (cancelled) return;

      const out = new ImageData(new Uint8ClampedArray(baseData.data), W, H);
      const px = out.data;

      const botSub = `${bottomItem?.subcategory ?? ''} ${bottomItem?.name ?? ''}`.toLowerCase();
      const wearingShorts =
        Boolean(bottomItem) &&
        (botSub.includes('short') || botSub.includes('swim') || botSub.includes('trunk'));

      const primaryUpper = outerItem ?? topItem;
      const upSubAll = primaryUpper
        ? `${primaryUpper.subcategory} ${primaryUpper.name}`.toLowerCase()
        : '';
      const wearingOpenBlazer =
        Boolean(primaryUpper) &&
        (primaryUpper!.category === 'Tailoring & Formal' ||
          upSubAll.includes('blazer') ||
          upSubAll.includes('suit') ||
          upSubAll.includes('sport coat') ||
          upSubAll.includes('topcoat'));

      // 1. LOWER BODY (Pants / Jeans vs Shorts + Bare Athletic Legs, excluding hanging wrists!)
      if (wearingShorts && bottomItem) {
        const sw = await getGarmentSwatch(bottomItem);
        if (cancelled) return;
        const pPx = polData.data;
        for (let y = 438; y < H; y++) {
          const x0 = y < 505 ? 234 : 210;
          const x1 = y < 505 ? 404 : 430;
          for (let x = x0; x < x1; x++) {
            const idx = (y * W + x) * 4;
            px[idx] = pPx[idx];
            px[idx + 1] = pPx[idx + 1];
            px[idx + 2] = pPx[idx + 2];
          }
        }
        for (let y = 438; y < 576; y++) {
          const x0 = y < 505 ? 234 : 222;
          const x1 = y < 505 ? 404 : 418;
          for (let x = x0; x < x1; x++) {
            const idx = (y * W + x) * 4;
            const r = px[idx];
            const g = px[idx + 1];
            const b = px[idx + 2];
            if (Math.max(255 - r, 255 - g, 255 - b) < 25 || isSkinPixel(r, g, b)) continue;
            const luma = 0.299 * r + 0.587 * g + 0.114 * b;
            const shade = Math.max(0.5, Math.min(1.3, 0.55 + (luma / 58) * 0.55));
            let tr = sw.rgb[0];
            let tg = sw.rgb[1];
            let tb = sw.rgb[2];
            if (sw.hasPattern && sw.tile) {
              const tx = pingPong(x - 222, 128);
              const ty = pingPong(y - 438, 128);
              const tIdx = (ty * 128 + tx) * 4;
              tr = sw.tile.data[tIdx];
              tg = sw.tile.data[tIdx + 1];
              tb = sw.tile.data[tIdx + 2];
            }
            px[idx] = Math.min(255, Math.round(tr * shade));
            px[idx + 1] = Math.min(255, Math.round(tg * shade));
            px[idx + 2] = Math.min(255, Math.round(tb * shade));
          }
        }
      } else if (bottomItem) {
        const sw = await getGarmentSwatch(bottomItem);
        if (cancelled) return;
        const bPx0 = baseData.data;
        const qPx = qncData.data;
        for (let y = 437; y < 775; y++) {
          const x0 = y < 515 ? 235 : 215;
          const x1 = y < 515 ? 403 : 425;
          for (let x = x0; x < x1; x++) {
            const idx = (y * W + x) * 4;
            const br = bPx0[idx];
            const bg = bPx0[idx + 1];
            const bb = bPx0[idx + 2];
            if (Math.max(255 - br, 255 - bg, 255 - bb) < 25 || isSkinPixel(br, bg, bb)) continue;
            const qr = qPx[idx];
            const qg = qPx[idx + 1];
            const qb = qPx[idx + 2];
            if (Math.max(255 - qr, 255 - qg, 255 - qb) < 22) continue;
            const luma = 0.299 * qr + 0.587 * qg + 0.114 * qb;
            const shade = Math.max(0.36, Math.min(1.25, luma / 176));
            let tr = sw.rgb[0];
            let tg = sw.rgb[1];
            let tb = sw.rgb[2];
            if (sw.hasPattern && sw.tile) {
              const tx = pingPong(x - 215, 128);
              const ty = pingPong(y - 437, 128);
              const tIdx = (ty * 128 + tx) * 4;
              tr = sw.tile.data[tIdx];
              tg = sw.tile.data[tIdx + 1];
              tb = sw.tile.data[tIdx + 2];
            }
            px[idx] = Math.min(255, Math.round(tr * shade));
            px[idx + 1] = Math.min(255, Math.round(tg * shade));
            px[idx + 2] = Math.min(255, Math.round(tb * shade));
          }
        }
      }

      // 2. SHOES (Realistic 3D Footwear on Left & Right Feet)
      if (shoesItem) {
        const shoeSub = `${shoesItem.subcategory} ${shoesItem.name}`.toLowerCase();
        const sw = await getGarmentSwatch(shoesItem);
        if (cancelled) return;

        if (shoeSub.includes('slide') || shoeSub.includes('sandal') || shoeSub.includes('flip')) {
          const pPx = polData.data;
          for (let y = 770; y < 839; y++) {
            for (let x = 215; x < 422; x++) {
              const idx = (y * W + x) * 4;
              const r = pPx[idx];
              const g = pPx[idx + 1];
              const b = pPx[idx + 2];
              if (y < 798 && ((x >= 244 && x <= 269) || (x >= 368 && x <= 393))) {
                // Keep / restore clean bare ankle above slide strap
                if (isSkinPixel(r, g, b)) {
                  px[idx] = r;
                  px[idx + 1] = g;
                  px[idx + 2] = b;
                } else {
                  px[idx] = 212;
                  px[idx + 1] = 165;
                  px[idx + 2] = 136;
                }
              } else if (Math.max(255 - px[idx], 255 - px[idx + 1], 255 - px[idx + 2]) > 18) {
                px[idx] = 255;
                px[idx + 1] = 255;
                px[idx + 2] = 255;
              }
            }
          }
        } else if (
          shoeSub.includes('loafer') ||
          shoeSub.includes('moccasin') ||
          shoeSub.includes('boat')
        ) {
          const srcPx = brkData.data;
          for (let y = 772; y < 839; y++) {
            for (let x = 215; x < 422; x++) {
              const idx = (y * W + x) * 4;
              const r = srcPx[idx];
              const g = srcPx[idx + 1];
              const b = srcPx[idx + 2];
              if (Math.max(255 - r, 255 - g, 255 - b) > 42) {
                const shade = Math.max(0.36, Math.min(1.42, (0.299 * r + 0.587 * g + 0.114 * b) / 92));
                px[idx] = Math.min(255, Math.round(sw.rgb[0] * shade));
                px[idx + 1] = Math.min(255, Math.round(sw.rgb[1] * shade));
                px[idx + 2] = Math.min(255, Math.round(sw.rgb[2] * shade));
              }
            }
          }
        } else if (
          shoeSub.includes('oxford') ||
          shoeSub.includes('dress') ||
          shoeSub.includes('derby') ||
          shoeSub.includes('boot')
        ) {
          const srcPx = blzData.data;
          for (let y = 772; y < 839; y++) {
            for (let x = 215; x < 422; x++) {
              const idx = (y * W + x) * 4;
              const r = srcPx[idx];
              const g = srcPx[idx + 1];
              const b = srcPx[idx + 2];
              if (Math.max(255 - r, 255 - g, 255 - b) > 42) {
                const shade = Math.max(0.36, Math.min(1.42, (0.299 * r + 0.587 * g + 0.114 * b) / 88));
                px[idx] = Math.min(255, Math.round(sw.rgb[0] * shade));
                px[idx + 1] = Math.min(255, Math.round(sw.rgb[1] * shade));
                px[idx + 2] = Math.min(255, Math.round(sw.rgb[2] * shade));
              }
            }
          }
        } else if (wearingShorts) {
          const pPx = polData.data;
          for (let x = 215; x < 422; x++) {
            let botShoeY = 0;
            for (let y = 838; y >= 774; y--) {
              const idx = (y * W + x) * 4;
              if (Math.max(255 - pPx[idx], 255 - pPx[idx + 1], 255 - pPx[idx + 2]) > 34) {
                botShoeY = y;
                break;
              }
            }
            if (!botShoeY) continue;
            for (let y = 775; y <= botShoeY - 8; y++) {
              const idx = (y * W + x) * 4;
              const r = pPx[idx];
              const g = pPx[idx + 1];
              const b = pPx[idx + 2];
              if (Math.max(255 - r, 255 - g, 255 - b) < 30 || isSkinPixel(r, g, b)) continue;
              const luma = 0.299 * r + 0.587 * g + 0.114 * b;
              const shade = Math.max(0.45, Math.min(1.15, luma / 218));
              px[idx] = Math.min(255, Math.round(sw.rgb[0] * shade));
              px[idx + 1] = Math.min(255, Math.round(sw.rgb[1] * shade));
              px[idx + 2] = Math.min(255, Math.round(sw.rgb[2] * shade));
            }
          }
        } else {
          const bPx = baseData.data;
          const qPx = qncData.data;
          for (let y = 771; y < 838; y++) {
            for (let x = 215; x < 422; x++) {
              const idx = (y * W + x) * 4;
              const br = bPx[idx];
              const bg = bPx[idx + 1];
              const bb = bPx[idx + 2];
              const bLuma = 0.299 * br + 0.587 * bg + 0.114 * bb;
              if (bLuma < 128 && bb >= br + 2) {
                const qLuma = 0.299 * qPx[idx] + 0.587 * qPx[idx + 1] + 0.114 * qPx[idx + 2];
                const shade = Math.max(0.46, Math.min(1.15, (bLuma / 52) * 0.28 + (qLuma / 224) * 0.72));
                px[idx] = Math.min(255, Math.round(sw.rgb[0] * shade));
                px[idx + 1] = Math.min(255, Math.round(sw.rgb[1] * shade));
                px[idx + 2] = Math.min(255, Math.round(sw.rgb[2] * shade));
              } else if (bLuma >= 128 && Math.max(255 - br, 255 - bg, 255 - bb) > 38 && y > 802) {
                px[idx] = br;
                px[idx + 1] = bg;
                px[idx + 2] = bb;
              }
            }
          }
        }
      }

      // 3. UPPER BODY (Shirts, Polos, Graphic Tees, Sweaters, Jackets & Blazers)
      const tuckHemY = beltItem ? 436 : 467;

      if (primaryUpper) {
        const heroUrl = HERO_UPPER_URLS[primaryUpper.id];
        const upSub = upSubAll;

        if (heroUrl && !wearingOpenBlazer) {
          const heroData = await getTemplateImageData(heroUrl, W, H);
          if (cancelled) return;
          const hPx = heroData.data;
          const maxHeroY = primaryUpper.id === 'drive-8763' ? 435 : 439;
          for (let y = 158; y < maxHeroY; y++) {
            for (let x = 148; x < 492; x++) {
              if (beltItem && y >= 435 && x >= 236 && x <= 408) continue;
              const idx = (y * W + x) * 4;
              const r = hPx[idx];
              const g = hPx[idx + 1];
              const b = hPx[idx + 2];
              if (Math.max(255 - r, 255 - g, 255 - b) < 18) continue;
              if (
                y > 428 &&
                x >= 236 &&
                x <= 406 &&
                0.299 * r + 0.587 * g + 0.114 * b < 85 &&
                (primaryUpper.id === 'drive-8763' ||
                  primaryUpper.id === 'drive-9109' ||
                  primaryUpper.id === 'drive-9110')
              ) {
                continue;
              }
              px[idx] = r;
              px[idx + 1] = g;
              px[idx + 2] = b;
            }
          }
        } else if (wearingOpenBlazer) {
          const swOuter = await getGarmentSwatch(primaryUpper);
          const swInner = topItem ? await getGarmentSwatch(topItem) : null;
          if (cancelled) return;
          const bzPx = blzData.data;
          for (let y = 158; y < 484; y++) {
            for (let x = 148; x < 492; x++) {
              const idx = (y * W + x) * 4;
              const r = bzPx[idx];
              const g = bzPx[idx + 1];
              const b = bzPx[idx + 2];
              if (Math.max(255 - r, 255 - g, 255 - b) < 20) continue;
              if ((y < 230 || x < 236 || x > 400) && isSkinPixel(r, g, b)) {
                px[idx] = r;
                px[idx + 1] = g;
                px[idx + 2] = b;
                continue;
              }
              if (y >= 428) {
                const gapHalf = 14 + (y - 428) * 0.52;
                if (x >= 319 - gapHalf && x <= 319 + gapHalf && r < 82 && Math.abs(r - b) < 12) {
                  continue;
                }
                if (y > 472 && x >= 242 && x <= 396 && r < 82) continue;
              }
              const luma = 0.299 * r + 0.587 * g + 0.114 * b;
              const inTieBox =
                x >= 300 &&
                x <= 336 &&
                y >= 172 &&
                y <= 435 &&
                (b - r >= 10 || luma > 210 || (y >= 380 && x >= 303 && x <= 333) || (luma < 68 && b >= r));
              if (inTieBox) {
                if (neckwearItem || primaryUpper.id !== 'drive-8877') {
                  const bs = swInner ? swInner.rgb : [190, 212, 238];
                  px[idx] = Math.min(255, Math.round(bs[0] * 0.94));
                  px[idx + 1] = Math.min(255, Math.round(bs[1] * 0.94));
                  px[idx + 2] = Math.min(255, Math.round(bs[2] * 0.94));
                  continue;
                }
                px[idx] = r;
                px[idx + 1] = g;
                px[idx + 2] = b;
                continue;
              }
              if (b - r >= 14 && luma > 125 && x > 275 && x < 365 && y < 436) {
                if (swInner) {
                  const sShade = Math.max(0.45, Math.min(1.18, luma / 192));
                  px[idx] = Math.min(255, Math.round(swInner.rgb[0] * sShade));
                  px[idx + 1] = Math.min(255, Math.round(swInner.rgb[1] * sShade));
                  px[idx + 2] = Math.min(255, Math.round(swInner.rgb[2] * sShade));
                } else {
                  px[idx] = r;
                  px[idx + 1] = g;
                  px[idx + 2] = b;
                }
                continue;
              }
              if (primaryUpper.id === 'drive-8877') {
                px[idx] = r;
                px[idx + 1] = g;
                px[idx + 2] = b;
              } else {
                const jShade = Math.max(0.38, Math.min(1.38, luma / 86));
                px[idx] = Math.min(255, Math.round(swOuter.rgb[0] * jShade));
                px[idx + 1] = Math.min(255, Math.round(swOuter.rgb[1] * jShade));
                px[idx + 2] = Math.min(255, Math.round(swOuter.rgb[2] * jShade));
              }
            }
          }
        } else {
          const sw = await getGarmentSwatch(primaryUpper);
          if (cancelled) return;
          const isTee = upSub.includes('t-shirt') || upSub.includes('tee');
          const isPolo = upSub.includes('polo');
          const isSweaterOrJacket =
            primaryUpper.category === 'Sweaters & Knits' ||
            primaryUpper.category === 'Outerwear' ||
            upSub.includes('sweater') ||
            upSub.includes('crewneck') ||
            upSub.includes('hoodie') ||
            upSub.includes('quarter') ||
            upSub.includes('jacket') ||
            upSub.includes('henley');

          const tplData = isTee
            ? baseData
            : isPolo
              ? polData
              : isSweaterOrJacket
                ? qncData
                : oxfData;
          const refLuma = isTee ? 204 : isPolo ? 204 : isSweaterOrJacket ? 106 : 232;
          const maxUpperY = isTee ? 439 : isPolo ? 436 : isSweaterOrJacket ? 441 : 467;
          const tPx = tplData.data;

          for (let y = 158; y < maxUpperY; y++) {
            for (let x = 148; x < 492; x++) {
              if (y >= tuckHemY && x >= 236 && x <= 408) continue;
              // Short-sleeve tees & polos have bare forearms below y=286 outside torso — skip completely!
              if ((isTee || isPolo) && y > 286 && (x < 236 || x > 401)) continue;
              // Keep crew-neck bare skin ellipse clean
              if (isTee && y < 186 && ((x - 318) / 25) ** 2 + ((y - 168) / 18) ** 2 <= 1) continue;

              const idx = (y * W + x) * 4;
              const r = tPx[idx];
              const g = tPx[idx + 1];
              const b = tPx[idx + 2];
              if (Math.max(255 - r, 255 - g, 255 - b) < 20) continue;

              const inSkinRegion = (y < 232 && x >= 280 && x <= 356) || x < 236 || x > 400;
              if (inSkinRegion && isSkinPixel(r, g, b)) {
                px[idx] = r;
                px[idx + 1] = g;
                px[idx + 2] = b;
                continue;
              }

              const luma = 0.299 * r + 0.587 * g + 0.114 * b;
              if (y > 430 && x >= 234 && x <= 410) {
                if (!isSweaterOrJacket && luma < 155) continue;
                if (isSweaterOrJacket && y > 438) continue;
              }

              const shade = Math.max(0.38, Math.min(1.22, luma / refLuma));
              let tr = sw.rgb[0];
              let tg = sw.rgb[1];
              let tb = sw.rgb[2];

              if (sw.isGraphic && sw.chest && x >= 246 && x < 390 && y >= 196 && y < 432) {
                const cIdx = ((y - 196) * 144 + (x - 246)) * 4;
                const cr = sw.chest.data[cIdx];
                const cg = sw.chest.data[cIdx + 1];
                const cb = sw.chest.data[cIdx + 2];
                if (Math.max(255 - cr, 255 - cg, 255 - cb) > 16) {
                  tr = cr;
                  tg = cg;
                  tb = cb;
                }
              } else if (sw.hasPattern && sw.tile) {
                const tx = pingPong(x - 200, 128);
                const ty = pingPong(y - 165, 128);
                const tIdx = (ty * 128 + tx) * 4;
                tr = sw.tile.data[tIdx];
                tg = sw.tile.data[tIdx + 1];
                tb = sw.tile.data[tIdx + 2];
              }

              const lift = (shade - 0.92) * 16;
              px[idx] = Math.max(0, Math.min(255, Math.round(tr * shade + lift)));
              px[idx + 1] = Math.max(0, Math.min(255, Math.round(tg * shade + lift)));
              px[idx + 2] = Math.max(0, Math.min(255, Math.round(tb * shade + lift)));
            }
          }
        }
      }

      // 4. RESTORE EXACT ROBBIE FOREGROUND HEAD & BEARD (y=40..160)
      const bPx = baseData.data;
      for (let y = 40; y < 161; y++) {
        for (let x = 274; x < 364; x++) {
          const idx = (y * W + x) * 4;
          const r = bPx[idx];
          const g = bPx[idx + 1];
          const b = bPx[idx + 2];
          if (Math.max(255 - r, 255 - g, 255 - b) > 26) {
            if (y < 152 || (x >= 293 && x <= 343 && (r + g + b) / 3 < 158)) {
              px[idx] = r;
              px[idx + 1] = g;
              px[idx + 2] = b;
            }
          }
        }
      }

      ctx.putImageData(out, 0, 0);

      // 5. STUDIO ACCESSORIES ON CALIBRATED ROBBIE LANDMARKS
      // 5a. Pool Slides / Sandals
      if (shoesItem) {
        const shoeSub = `${shoesItem.subcategory} ${shoesItem.name}`.toLowerCase();
        if (shoeSub.includes('slide') || shoeSub.includes('sandal') || shoeSub.includes('flip')) {
          const sRgb = hexToRgb(shoesItem.colorHex);
          const strapCss = `rgb(${sRgb[0]},${sRgb[1]},${sRgb[2]})`;
          for (const footCx of [255, 381]) {
            ctx.fillStyle = 'rgba(0,0,0,0.10)';
            ctx.beginPath();
            ctx.ellipse(footCx, 825, 29, 9, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#24262a';
            ctx.beginPath();
            ctx.ellipse(footCx, 816, 27, 12, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#d6a88b';
            ctx.beginPath();
            ctx.ellipse(footCx, 809, 20, 11, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = strapCss;
            ctx.beginPath();
            ctx.roundRect(footCx - 25, 793, 50, 18, 8);
            ctx.fill();
          }
        }
      }

      // 5b. Necktie / Bow Tie at collar knot (318, 177)
      if (neckwearItem) {
        const nSub = `${neckwearItem.subcategory} ${neckwearItem.name}`.toLowerCase();
        const sw = await getGarmentSwatch(neckwearItem);
        if (cancelled) return;
        const fillCol = `rgb(${sw.rgb[0]}, ${sw.rgb[1]}, ${sw.rgb[2]})`;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.18)';
        ctx.shadowBlur = 3;
        ctx.shadowOffsetY = 1;
        if (nSub.includes('bow')) {
          ctx.fillStyle = fillCol;
          ctx.beginPath();
          ctx.moveTo(318, 180);
          ctx.lineTo(299, 171);
          ctx.quadraticCurveTo(295, 180, 299, 189);
          ctx.closePath();
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(318, 180);
          ctx.lineTo(337, 171);
          ctx.quadraticCurveTo(341, 180, 337, 189);
          ctx.closePath();
          ctx.fill();
          ctx.beginPath();
          ctx.roundRect(313, 175, 10, 10, 3);
          ctx.fill();
        } else if (!nSub.includes('pocket')) {
          const botTieY = wearingOpenBlazer ? 418 : 382;
          ctx.fillStyle = fillCol;
          ctx.beginPath();
          ctx.moveTo(311, 174);
          ctx.lineTo(325, 174);
          ctx.lineTo(322, 190);
          ctx.lineTo(328, botTieY - 22);
          ctx.lineTo(318, botTieY);
          ctx.lineTo(308, botTieY - 22);
          ctx.lineTo(314, 190);
          ctx.closePath();
          ctx.fill();
          if (neckwearItem.pattern === 'Stripe') {
            ctx.save();
            ctx.clip();
            ctx.strokeStyle = 'rgba(255,255,255,0.72)';
            ctx.lineWidth = 3;
            for (let sy = 180; sy < botTieY; sy += 16) {
              ctx.beginPath();
              ctx.moveTo(300, sy - 10);
              ctx.lineTo(336, sy + 12);
              ctx.stroke();
            }
            ctx.restore();
          }
        }
        ctx.restore();
      }

      // 5c. Belt along trouser waistband (clipped inside open blazer gap when wearing blazer!)
      if (beltItem) {
        const bRgb = hexToRgb(beltItem.colorHex);
        const grad = ctx.createLinearGradient(0, 435, 0, 447);
        grad.addColorStop(
          0,
          `rgb(${Math.min(255, bRgb[0] + 22)}, ${Math.min(255, bRgb[1] + 22)}, ${Math.min(255, bRgb[2] + 22)})`,
        );
        grad.addColorStop(0.5, `rgb(${bRgb[0]}, ${bRgb[1]}, ${bRgb[2]})`);
        grad.addColorStop(
          1,
          `rgb(${Math.max(0, bRgb[0] - 24)}, ${Math.max(0, bRgb[1] - 24)}, ${Math.max(0, bRgb[2] - 24)})`,
        );
        const bx0 = wearingOpenBlazer ? 299 : 243;
        const bw = wearingOpenBlazer ? 39 : 156;
        ctx.save();
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(bx0, 435, bw, 11.5, 2.5);
        ctx.fill();
        ctx.strokeStyle = '#d4d8de';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(311, 434, 16, 13.5, 2.5);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(319, 440.8);
        ctx.lineTo(326, 440.8);
        ctx.stroke();
        ctx.restore();
      }

      // 5d. Watch / Bracelet on Left Wrist (x=419.5, wy=434 short sleeves / 446 long sleeves)
      if (watchItem) {
        const wSub = `${watchItem.subcategory} ${watchItem.name}`.toLowerCase();
        const strapRgb = hexToRgb(watchItem.colorHex);
        const isShortSleeve =
          !primaryUpper ||
          upSubAll.includes('polo') ||
          upSubAll.includes('t-shirt') ||
          upSubAll.includes('tee');
        const wy = isShortSleeve ? 434 : 446;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.22)';
        ctx.shadowBlur = 2;
        ctx.fillStyle = `rgb(${strapRgb[0]}, ${strapRgb[1]}, ${strapRgb[2]})`;
        ctx.beginPath();
        ctx.roundRect(408, wy - 3.5, 23, 7, 2.5);
        ctx.fill();

        if (!wSub.includes('bracelet') && !wSub.includes('cuff')) {
          const dialColor = wSub.includes('green')
            ? '#1e4231'
            : wSub.includes('black case')
              ? '#1e2024'
              : '#f6f6f3';
          const bezelColor = wSub.includes('black case') ? '#26282c' : '#d8dce2';
          ctx.fillStyle = dialColor;
          ctx.strokeStyle = bezelColor;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(419.5, wy, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = dialColor === '#f6f6f3' ? '#202124' : '#e8eaed';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(419.5, wy);
          ctx.lineTo(419.5, wy - 4);
          ctx.moveTo(419.5, wy);
          ctx.lineTo(422.8, wy + 1.2);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#c8ccd2';
          ctx.beginPath();
          ctx.roundRect(417, wy - 4, 5, 8, 1.5);
          ctx.fill();
        }
        ctx.restore();
      }

      // 5e. Glasses & Sunglasses centered on Robbie's exact pupils (L=304,y=99; R=329,y=98)
      if (eyewearItem) {
        const eSub = `${eyewearItem.subcategory} ${eyewearItem.name}`.toLowerCase();
        const isOptical = eSub.includes('eyeglass') || eSub.includes('optical');
        const fRgb = hexToRgb(eyewearItem.colorHex);
        const frameCol = `rgb(${fRgb[0]}, ${fRgb[1]}, ${fRgb[2]})`;

        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.18)';
        ctx.shadowBlur = 2;
        ctx.shadowOffsetY = 1;

        const lensFill = isOptical
          ? 'rgba(210, 232, 248, 0.16)'
          : eSub.includes('tortoise')
            ? 'rgba(38, 28, 20, 0.82)'
            : 'rgba(20, 23, 27, 0.84)';

        ctx.fillStyle = lensFill;
        ctx.strokeStyle = frameCol;
        ctx.lineWidth = isOptical ? 2.1 : 2.6;

        ctx.beginPath();
        ctx.roundRect(291.5, 92, 22.5, 14, [3, 3, 6, 5]);
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.roundRect(319, 92, 22.5, 14, [3, 3, 5, 6]);
        ctx.fill();
        ctx.stroke();

        ctx.shadowColor = 'transparent';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(314, 95.8);
        ctx.quadraticCurveTo(316.5, 94.2, 319, 95.8);
        ctx.moveTo(285, 95.5);
        ctx.lineTo(291.5, 95.5);
        ctx.moveTo(341.5, 95.5);
        ctx.lineTo(348, 95.5);
        ctx.stroke();

        ctx.strokeStyle = isOptical ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.26)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(296, 103.5);
        ctx.lineTo(304, 94.5);
        ctx.moveTo(323.5, 103.5);
        ctx.lineTo(331.5, 94.5);
        ctx.stroke();
        ctx.restore();
      }

      // 5f. Baseball Cap / Beanie seated snugly on Robbie's calibrated crown
      if (hatItem) {
        const hSub = `${hatItem.subcategory} ${hatItem.name}`.toLowerCase();
        const hRgb = hexToRgb(hatItem.colorHex);
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.22)';
        ctx.shadowBlur = 3;
        ctx.shadowOffsetY = 2;
        ctx.fillStyle = `rgb(${hRgb[0]}, ${hRgb[1]}, ${hRgb[2]})`;
        if (hSub.includes('beanie')) {
          ctx.beginPath();
          ctx.moveTo(281, 82);
          ctx.quadraticCurveTo(317, 38, 353, 82);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = `rgb(${Math.max(0, hRgb[0] - 14)}, ${Math.max(0, hRgb[1] - 14)}, ${Math.max(0, hRgb[2] - 14)})`;
          ctx.beginPath();
          ctx.roundRect(280, 72, 74, 13, 4);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(281, 80);
          ctx.quadraticCurveTo(317, 38, 353, 80);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = `rgb(${Math.max(0, hRgb[0] - 22)}, ${Math.max(0, hRgb[1] - 22)}, ${Math.max(0, hRgb[2] - 22)})`;
          ctx.beginPath();
          ctx.moveTo(281, 80);
          ctx.quadraticCurveTo(317, 70, 353, 80);
          ctx.quadraticCurveTo(317, 86, 281, 80);
          ctx.fill();
        }
        ctx.restore();
      }
    };

    void renderCanvas();
    return () => {
      cancelled = true;
    };
  }, [
    owner,
    fit,
    mode,
    activeLookId,
    selectedSlots,
    itemsById,
    loadImage,
    getTemplateImageData,
    getGarmentSwatch,
  ]);

  const handleZoomCurrentTryOn = useCallback(() => {
    if (owner === 'robbie' && mode === 'studio') {
      const look = STUDIO_LOOKS.find((l) => l.id === activeLookId) ?? STUDIO_LOOKS[0];
      onZoomImage({
        src: look.url,
        title: look.title,
        subtitle: look.subtitle,
      });
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
      onZoomImage({
        src: dataUrl,
        title: owner === 'briar' ? 'Briar’s Try-On' : 'Virtual Try-On',
        subtitle: 'Pinch, drag, or tap 1×–4× to zoom in closely',
      });
    } catch {
      // ignore
    }
  }, [owner, mode, activeLookId, onZoomImage]);

  const slotCandidates = useMemo(() => {
    const q = slotSearch.trim().toLowerCase();
    return items.filter((it) => {
      if (it.archived) return false;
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

  const activeWornEntries = useMemo(() => {
    const list: Array<{ slot: TryOnSlotKey; item: ClosetItem }> = [];
    for (const s of SLOT_TABS) {
      const id = selectedSlots[s.key];
      const it = id ? itemsById.get(id) : undefined;
      if (it) list.push({ slot: s.key, item: it });
    }
    return list;
  }, [selectedSlots, itemsById]);

  const filteredSavedOutfits = useMemo(
    () =>
      savedOutfits.filter((o) =>
        occasionFilter === 'All' ? true : (o.occasion ?? 'Weekend') === occasionFilter,
      ),
    [savedOutfits, occasionFilter],
  );

  const handleCommitSaveOutfit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newOutfitName.trim();
    if (!trimmed) return;
    onSaveOutfit(trimmed, newOutfitOccasion);
    setNewOutfitName('');
    setSaveComposerOpen(false);
    setMode('outfits');
  };

  return (
    <section aria-labelledby="tryon-heading" style={{ paddingBottom: 48, minWidth: 0 }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <h1
          id="tryon-heading"
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: 'clamp(22px, 2.8vw, 32px)',
            fontWeight: 500,
            letterSpacing: '-0.02em',
            margin: 0,
          }}
        >
          {owner === 'briar' ? 'Briar’s Try-On & Outfits' : 'Try-On & Outfits'}
        </h1>

        <div
          className="segmented-tabs"
          role="tablist"
          aria-label="Try-on and outfits mode"
          style={{ maxWidth: '100%', overflowX: 'auto' }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'mixer'}
            className={`segmented-tabs__tab ${mode === 'mixer' ? 'is-active' : ''}`}
            onClick={() => setMode('mixer')}
          >
            <Layers size={14} style={{ marginRight: 5 }} />
            <span>Build an Outfit</span>
          </button>
          {owner === 'robbie' && (
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'studio'}
              className={`segmented-tabs__tab ${mode === 'studio' ? 'is-active' : ''}`}
              onClick={() => setMode('studio')}
            >
              <Sparkles size={14} style={{ marginRight: 5 }} />
              <span>Pre-Made Outfits</span>
            </button>
          )}
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'outfits'}
            className={`segmented-tabs__tab ${mode === 'outfits' ? 'is-active' : ''}`}
            onClick={() => setMode('outfits')}
          >
            <Bookmark size={14} style={{ marginRight: 5 }} />
            <span>Saved Outfits</span>
            {savedOutfits.length > 0 && (
              <span className="segmented-tabs__badge">{savedOutfits.length}</span>
            )}
          </button>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 310px), 1fr))',
          gap: 18,
          alignItems: 'start',
          minWidth: 0,
        }}
      >
        {/* Pure #FFFFFF Head-On Studio Stage (minWidth: 0 prevents mobile grid blowout) */}
        <div
          style={{
            minWidth: 0,
            background: '#ffffff',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius)',
            padding: '12px 14px 14px',
            boxShadow: 'var(--shadow-1)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              marginBottom: 8,
              flexWrap: 'wrap',
            }}
          >
            <span
              style={{
                fontSize: 12,
                fontWeight: 600,
                padding: '4px 10px',
                borderRadius: 999,
                background: '#f1f3f4',
                color: '#202124',
              }}
            >
              {mode === 'studio' ? 'Pre-Made Outfit' : `${activeWornEntries.length} Worn`}
            </span>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn--sm"
                style={{ background: '#f8f9fa', color: '#202124', borderColor: '#dadce0' }}
                onClick={handleZoomCurrentTryOn}
                title="Expand & zoom try-on preview"
              >
                <Maximize2 size={13} />
                <span>Zoom</span>
              </button>

              <button
                type="button"
                className="btn btn--sm"
                style={{ background: '#f8f9fa', color: '#202124', borderColor: '#dadce0' }}
                onClick={() => setSaveComposerOpen((v) => !v)}
              >
                <Bookmark size={13} />
                <span>Save Look</span>
              </button>
            </div>
          </div>

          {saveComposerOpen && (
            <form
              onSubmit={handleCommitSaveOutfit}
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
                padding: 10,
                marginBottom: 10,
                borderRadius: 14,
                background: '#f8f9fa',
                border: '1px solid #dadce0',
              }}
            >
              <input
                type="text"
                value={newOutfitName}
                onChange={(e) => setNewOutfitName(e.target.value)}
                placeholder="Outfit name..."
                required
                style={{
                  flex: '1 1 150px',
                  minWidth: 0,
                  height: 36,
                  padding: '0 12px',
                  borderRadius: 999,
                  border: '1px solid #dadce0',
                  background: '#ffffff',
                  color: '#202124',
                  fontSize: 13,
                }}
              />
              <select
                value={newOutfitOccasion}
                onChange={(e) => setNewOutfitOccasion(e.target.value as OutfitOccasion)}
                aria-label="Outfit occasion"
                style={{
                  height: 36,
                  padding: '0 10px',
                  borderRadius: 999,
                  border: '1px solid #dadce0',
                  background: '#ffffff',
                  color: '#202124',
                  fontSize: 13,
                }}
              >
                {OCCASIONS.map((occ) => (
                  <option key={occ} value={occ}>
                    {occ}
                  </option>
                ))}
              </select>
              <button type="submit" className="btn btn--sm btn--primary">
                Save
              </button>
            </form>
          )}

          <div
            onClick={handleZoomCurrentTryOn}
            style={{
              cursor: 'zoom-in',
              userSelect: 'none',
              background: '#ffffff',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              borderRadius: 16,
              overflow: 'hidden',
            }}
            title="Tap to expand & zoom"
          >
            <canvas
              ref={canvasRef}
              width={640}
              height={857}
              aria-label="Straight-on virtual try-on preview on pure white studio background"
              style={{
                width: 'auto',
                maxWidth: '100%',
                maxHeight: 'min(52dvh, 480px)',
                aspectRatio: '640 / 857',
                height: 'auto',
                display: 'block',
                background: '#ffffff',
              }}
            />
          </div>
        </div>

        {/* Right Panel: Mix Items / Studio Looks / Saved Outfits */}
        <div
          style={{
            minWidth: 0,
            maxWidth: '100%',
            overflow: 'hidden',
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius)',
            padding: '16px',
            boxShadow: 'var(--shadow-1)',
          }}
        >
          {mode === 'outfits' ? (
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  marginBottom: 12,
                }}
              >
                <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 600, margin: 0 }}>
                  Saved Outfits
                </h2>
                <button
                  type="button"
                  className="btn btn--sm btn--primary"
                  onClick={() => setSaveComposerOpen(true)}
                >
                  <Bookmark size={13} />
                  <span>Save Current</span>
                </button>
              </div>

              <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 8, marginBottom: 12 }}>
                {(['All', ...OCCASIONS] as const).map((occ) => (
                  <button
                    key={occ}
                    type="button"
                    className={`btn btn--sm ${occasionFilter === occ ? 'btn--primary' : ''}`}
                    style={{ flexShrink: 0 }}
                    onClick={() => setOccasionFilter(occ)}
                  >
                    {occ}
                  </button>
                ))}
              </div>

              {filteredSavedOutfits.length === 0 ? (
                <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--ink-2)', fontSize: 13.5 }}>
                  No saved outfits yet. Pick clothing &amp; accessories in <strong>Build an Outfit</strong> and tap{' '}
                  <strong>Save Look</strong>.
                </div>
              ) : (
                <div style={{ display: 'grid', gap: 10 }}>
                  {filteredSavedOutfits.map((so) => {
                    const pieceList = Object.values(so.slots)
                      .filter((id): id is string => Boolean(id))
                      .map((id) => itemsById.get(id))
                      .filter((it): it is ClosetItem => Boolean(it));

                    return (
                      <div
                        key={so.id}
                        style={{
                          padding: 12,
                          borderRadius: 16,
                          border: '1px solid var(--line)',
                          background: 'var(--bg)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                          minWidth: 0,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>{so.name}</div>
                            <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                              {so.occasion ?? 'Weekend'} · {pieceList.length}{' '}
                              {pieceList.length === 1 ? 'item' : 'items'}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                            <button
                              type="button"
                              className="btn btn--sm btn--primary"
                              onClick={() => {
                                onChangeSlots(so.slots);
                                onChangeFit(so.fit);
                                setMode('mixer');
                              }}
                            >
                              Wear
                            </button>
                            <button
                              type="button"
                              className="btn btn--sm"
                              onClick={() => onDeleteOutfit(so.id)}
                              aria-label={`Delete outfit ${so.name}`}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>

                        {pieceList.length > 0 && (
                          <div style={{ display: 'flex', gap: 8, overflowX: 'auto' }}>
                            {pieceList.map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => onOpenItem(p)}
                                style={{
                                  width: 48,
                                  height: 48,
                                  borderRadius: 10,
                                  background: '#ffffff',
                                  border: '1px solid var(--line)',
                                  padding: 4,
                                  cursor: 'pointer',
                                  flexShrink: 0,
                                }}
                                title={p.name}
                              >
                                <img
                                  src={p.flatLayUrl}
                                  alt={p.name}
                                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : mode === 'studio' && owner === 'robbie' ? (
            <div style={{ display: 'grid', gap: 10 }}>
              <div style={{ fontSize: 12.5, color: 'var(--ink-2)', marginBottom: 2 }}>
                Complete ready-made outfits on you — tap <strong>Swap Pieces</strong> on any look to customize it in{' '}
                <strong>Build an Outfit</strong>.
              </div>
              {STUDIO_LOOKS.map((look) => {
                const active = activeLookId === look.id;
                return (
                  <div
                    key={look.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: 10,
                      borderRadius: 16,
                      border: active ? '2px solid var(--accent)' : '1px solid var(--line)',
                      background: active ? 'var(--accent-soft)' : 'var(--bg)',
                      minWidth: 0,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onZoomImage({
                          src: look.url,
                          title: look.title,
                          subtitle: look.subtitle,
                        })
                      }
                      style={{
                        padding: 0,
                        border: '1px solid var(--line)',
                        borderRadius: 10,
                        background: '#ffffff',
                        overflow: 'hidden',
                        cursor: 'zoom-in',
                        flexShrink: 0,
                      }}
                      title="Expand & zoom pre-made outfit"
                    >
                      <img
                        src={look.url}
                        alt={look.title}
                        style={{ width: 52, height: 68, objectFit: 'cover', display: 'block' }}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveLookId(look.id)}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>{look.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 2 }}>{look.subtitle}</div>
                    </button>

                    <button
                      type="button"
                      className="btn btn--sm"
                      style={{ flexShrink: 0 }}
                      onClick={() => {
                        onChangeSlots(look.slots);
                        setMode('mixer');
                      }}
                    >
                      Swap Pieces
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ minWidth: 0 }}>
              {/* Active Worn Pieces Strip */}
              {activeWornEntries.length > 0 && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    overflowX: 'auto',
                    paddingBottom: 6,
                    marginBottom: 10,
                    maxWidth: '100%',
                  }}
                >
                  {activeWornEntries.map(({ slot, item }) => (
                    <span
                      key={slot}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '4px 8px 4px 10px',
                        borderRadius: 999,
                        fontSize: 12,
                        background: 'var(--accent-soft)',
                        color: 'var(--accent)',
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                      }}
                    >
                      <span
                        style={{
                          maxWidth: 135,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => onChangeSlots({ ...selectedSlots, [slot]: null })}
                        aria-label={`Remove ${item.name}`}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          color: 'inherit',
                          padding: 0,
                          display: 'inline-flex',
                          cursor: 'pointer',
                        }}
                      >
                        <X size={13} />
                      </button>
                    </span>
                  ))}
                  <button
                    type="button"
                    className="btn btn--sm"
                    style={{ flexShrink: 0 }}
                    onClick={() =>
                      onChangeSlots({
                        top: null,
                        outer: null,
                        bottom: null,
                        shoes: null,
                        eyewear: null,
                        belt: null,
                        watch: null,
                        neckwear: null,
                        hat: null,
                      })
                    }
                  >
                    <RotateCcw size={12} />
                    <span>Clear</span>
                  </button>
                </div>
              )}

              {/* Slot Category Pills (All 9 Clothing & Accessory Categories!) */}
              <div
                style={{
                  display: 'flex',
                  gap: 6,
                  overflowX: 'auto',
                  paddingBottom: 8,
                  marginBottom: 10,
                  maxWidth: '100%',
                }}
              >
                {SLOT_TABS.map((s) => {
                  const hasSel = Boolean(selectedSlots[s.key]);
                  const active = activeSlot === s.key;
                  return (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => setActiveSlot(s.key)}
                      className={`btn btn--sm ${active ? 'btn--primary' : ''}`}
                      style={{ flexShrink: 0, whiteSpace: 'nowrap' }}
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

              {/* Compact Mobile-Friendly Filter & Add Bar */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12, minWidth: 0 }}>
                <input
                  type="search"
                  value={slotSearch}
                  onChange={(e) => setSlotSearch(e.target.value)}
                  placeholder="Filter color, brand, or style..."
                  style={{
                    flex: '1 1 150px',
                    minWidth: 0,
                    height: 36,
                    padding: '0 12px',
                    borderRadius: 999,
                    border: '1px solid var(--line-strong)',
                    background: 'var(--bg)',
                    color: 'var(--ink)',
                    fontSize: 13,
                  }}
                />
                <button
                  type="button"
                  className={`btn btn--sm ${bestColorsOnly ? 'btn--primary' : ''}`}
                  onClick={() => setBestColorsOnly((v) => !v)}
                >
                  ★ Best Colors
                </button>
                {onAddClothing && (
                  <button
                    type="button"
                    className="btn btn--sm"
                    onClick={onAddClothing}
                    title="Upload any clothing photo to try on"
                  >
                    <Plus size={13} />
                    <span>Add Item</span>
                  </button>
                )}
                <div style={{ display: 'inline-flex', gap: 4 }}>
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
                </div>
              </div>

              {slotCandidates.length === 0 ? (
                <div style={{ padding: 24, textAlign: 'center', fontSize: 13, color: 'var(--ink-2)' }}>
                  {owner === 'briar'
                    ? 'Upload Briar’s clothing or accessory photos to try them on here.'
                    : 'No matching items in this category.'}
                </div>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))',
                    gap: 10,
                    maxHeight: 460,
                    overflowY: 'auto',
                    paddingRight: 2,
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
                          minWidth: 0,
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
                            minWidth: 0,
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
                                  fontSize: 11,
                                  fontWeight: 700,
                                  background: '#1e8e3e',
                                  color: '#ffffff',
                                }}
                                title={`Best Color: ${bestShade}`}
                              >
                                ★
                              </span>
                            )}
                          </div>
                          <div
                            style={{
                              fontSize: 12,
                              fontWeight: 700,
                              color: 'var(--accent)',
                              textTransform: 'uppercase',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {it.designer !== 'Unknown' ? it.designer : it.subcategory}
                          </div>
                          <div
                            style={{
                              fontSize: 12,
                              fontWeight: 500,
                              color: 'var(--ink)',
                              lineHeight: 1.25,
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden',
                            }}
                          >
                            {it.name}
                          </div>
                        </button>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            marginTop: 6,
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => onOpenItem(it)}
                            style={{
                              fontSize: 12,
                              color: 'var(--ink-2)',
                              background: 'none',
                              border: 'none',
                              textAlign: 'left',
                              padding: 0,
                              cursor: 'pointer',
                            }}
                          >
                            Details
                          </button>
                          {it.flatLayUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                onZoomImage({
                                  src: it.flatLayUrl,
                                  title: it.name,
                                  subtitle: `${it.designer} · ${it.color}`,
                                })
                              }
                              aria-label={`Zoom ${it.name}`}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: 'var(--ink-2)',
                                padding: 2,
                                cursor: 'pointer',
                                display: 'inline-flex',
                              }}
                            >
                              <Maximize2 size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
