import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Layers,
  Maximize2,
  Pause,
  Play,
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

const HERO_UPPER_URLS: Record<string, string> = {
  'drive-9109': '/tryon/fair_000_nat.jpg',
  'drive-9112': '/tryon/oct_000_nat.jpg',
  'drive-9113': '/tryon/qnc_000_nat.jpg',
  'drive-8763': '/tryon/pol_000_nat.jpg',
  'drive-9110': '/tryon/brk_000_nat.jpg',
  'drive-8877': '/tryon/blz_000_nat.jpg',
};

function padAngle(deg: number): string {
  return String(deg).padStart(3, '0');
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#3b4a62';
  return [
    parseInt(clean.slice(1, 3), 16),
    parseInt(clean.slice(3, 5), 16),
    parseInt(clean.slice(5, 7), 16),
  ];
}

function isSkinPixel(r: number, g: number, b: number): boolean {
  return r > 124 && r - b >= 19 && r - g >= 6 && r > g;
}

interface GarmentSwatchData {
  rgb: [number, number, number];
  tile: ImageData | null;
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
}) => {
  const [mode, setMode] = useState<TryOnMode>('mixer');
  const [angleIdx, setAngleIdx] = useState<number>(0);
  const [autoSpin, setAutoSpin] = useState<boolean>(false);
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
      const cached = swatchCacheRef.current.get(item.id);
      if (cached) return cached;
      const fallbackRgb = hexToRgb(item.colorHex);
      const hasPattern =
        item.pattern === 'Stripe' ||
        item.pattern === 'Plaid / Check' ||
        item.pattern === 'Micro-Print' ||
        item.pattern === 'Herringbone' ||
        item.pattern === 'Graphic';

      if (!item.flatLayUrl) {
        const res: GarmentSwatchData = { rgb: fallbackRgb, tile: null, hasPattern: false };
        swatchCacheRef.current.set(item.id, res);
        return res;
      }

      try {
        const img = await loadImage(item.flatLayUrl);
        const TW = 96;
        const TH = 96;
        const off = document.createElement('canvas');
        off.width = TW;
        off.height = TH;
        const octx = off.getContext('2d')!;
        // Sample clean interior center of garment (34%..66% X, 32%..64% Y) away from white background
        octx.drawImage(
          img,
          img.naturalWidth * 0.34,
          img.naturalHeight * 0.32,
          img.naturalWidth * 0.32,
          img.naturalHeight * 0.32,
          0,
          0,
          TW,
          TH,
        );
        const tile = octx.getImageData(0, 0, TW, TH);
        const d = tile.data;
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let cnt = 0;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i];
          const g = d[i + 1];
          const b = d[i + 2];
          if (Math.max(255 - r, 255 - g, 255 - b) > 14) {
            sr += r;
            sg += g;
            sb += b;
            cnt++;
          }
        }
        const rgb: [number, number, number] =
          cnt > 200
            ? [
                Math.round(sr / cnt * 0.65 + fallbackRgb[0] * 0.35),
                Math.round(sg / cnt * 0.65 + fallbackRgb[1] * 0.35),
                Math.round(sb / cnt * 0.65 + fallbackRgb[2] * 0.35),
              ]
            : fallbackRgb;
        const res: GarmentSwatchData = { rgb, tile: cnt > 300 ? tile : null, hasPattern };
        swatchCacheRef.current.set(item.id, res);
        return res;
      } catch {
        const res: GarmentSwatchData = { rgb: fallbackRgb, tile: null, hasPattern: false };
        swatchCacheRef.current.set(item.id, res);
        return res;
      }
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
    const urls = [
      '/tryon/base_000_nat.jpg',
      '/tryon/oxf_000_nat.jpg',
      '/tryon/pol_000_nat.jpg',
      '/tryon/qnc_000_nat.jpg',
      '/tryon/brk_000_nat.jpg',
      '/tryon/blz_000_nat.jpg',
      '/tryon/fair_000_nat.jpg',
    ];
    for (const u of urls) void loadImage(u);
    for (const deg of ANGLES) {
      if (deg !== 0) {
        void loadImage(`/tryon/base_${padAngle(deg)}.jpg`);
      }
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

  // Photorealistic Multi-Layer Studio Compositor (v6)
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

      const topItem = selectedSlots.top ? itemsById.get(selectedSlots.top) : undefined;
      const outerItem = selectedSlots.outer ? itemsById.get(selectedSlots.outer) : undefined;
      const bottomItem = selectedSlots.bottom ? itemsById.get(selectedSlots.bottom) : undefined;
      const shoesItem = selectedSlots.shoes ? itemsById.get(selectedSlots.shoes) : undefined;
      const eyewearItem = selectedSlots.eyewear ? itemsById.get(selectedSlots.eyewear) : undefined;
      const beltItem = selectedSlots.belt ? itemsById.get(selectedSlots.belt) : undefined;
      const watchItem = selectedSlots.watch ? itemsById.get(selectedSlots.watch) : undefined;
      const neckwearItem = selectedSlots.neckwear ? itemsById.get(selectedSlots.neckwear) : undefined;
      const hatItem = selectedSlots.hat ? itemsById.get(selectedSlots.hat) : undefined;

      // Fast-path 360° Fair Isle turntable when Fair Isle is worn solo with no custom overrides
      if (
        deg !== 0 &&
        outerItem?.id === 'drive-9109' &&
        !bottomItem &&
        !shoesItem &&
        !eyewearItem &&
        !beltItem &&
        !watchItem &&
        !neckwearItem &&
        !hatItem
      ) {
        try {
          const fImg = await loadImage(`/tryon/fair_${code}.jpg`);
          if (!cancelled) ctx.drawImage(fImg, 0, 0, W, H);
          return;
        } catch {
          // continue
        }
      }

      // Rotated angles (45°..315°): intrinsic pixel relighting on Robbie's 3D base turntable
      if (deg !== 0) {
        let rotData: ImageData;
        try {
          rotData = await getTemplateImageData(`/tryon/base_${code}.jpg`, W, H);
        } catch {
          return;
        }
        if (cancelled) return;
        const out = new ImageData(new Uint8ClampedArray(rotData.data), W, H);
        const px = out.data;

        const primaryUpper = outerItem ?? topItem;
        if (primaryUpper) {
          const sw = await getGarmentSwatch(primaryUpper);
          if (cancelled) return;
          for (let y = 142; y < 445; y++) {
            for (let x = 140; x < 500; x++) {
              const idx = (y * W + x) * 4;
              const r = px[idx];
              const g = px[idx + 1];
              const b = px[idx + 2];
              if (Math.max(255 - r, 255 - g, 255 - b) < 20 || isSkinPixel(r, g, b)) continue;
              // Grey heather tee has low chroma (max-min < 18) and luma 140..238
              if (Math.max(r, g, b) - Math.min(r, g, b) < 20 && r > 135) {
                const luma = 0.299 * r + 0.587 * g + 0.114 * b;
                const shade = Math.max(0.38, Math.min(1.24, luma / 206));
                px[idx] = Math.min(255, Math.round(sw.rgb[0] * shade));
                px[idx + 1] = Math.min(255, Math.round(sw.rgb[1] * shade));
                px[idx + 2] = Math.min(255, Math.round(sw.rgb[2] * shade));
              }
            }
          }
        }

        if (bottomItem) {
          const sw = await getGarmentSwatch(bottomItem);
          if (cancelled) return;
          for (let y = 438; y < 778; y++) {
            for (let x = 180; x < 460; x++) {
              const idx = (y * W + x) * 4;
              const r = px[idx];
              const g = px[idx + 1];
              const b = px[idx + 2];
              if (Math.max(255 - r, 255 - g, 255 - b) < 26 || isSkinPixel(r, g, b)) continue;
              const luma = 0.299 * r + 0.587 * g + 0.114 * b;
              if (luma < 165) {
                const shade = Math.max(0.38, Math.min(1.32, luma / 102));
                px[idx] = Math.min(255, Math.round(sw.rgb[0] * shade));
                px[idx + 1] = Math.min(255, Math.round(sw.rgb[1] * shade));
                px[idx + 2] = Math.min(255, Math.round(sw.rgb[2] * shade));
              }
            }
          }
        }

        if (shoesItem) {
          const sw = await getGarmentSwatch(shoesItem);
          if (cancelled) return;
          for (let y = 774; y < 842; y++) {
            for (let x = 185; x < 455; x++) {
              const idx = (y * W + x) * 4;
              const r = px[idx];
              const g = px[idx + 1];
              const b = px[idx + 2];
              const luma = 0.299 * r + 0.587 * g + 0.114 * b;
              // Recolor 3D navy sneaker uppers while leaving white rubber soles crisp
              if (luma < 128 && b >= r) {
                const shade = Math.max(0.52, Math.min(1.18, 0.58 + (luma / 110) * 0.55));
                px[idx] = Math.min(255, Math.round(sw.rgb[0] * shade));
                px[idx + 1] = Math.min(255, Math.round(sw.rgb[1] * shade));
                px[idx + 2] = Math.min(255, Math.round(sw.rgb[2] * shade));
              }
            }
          }
        }

        ctx.putImageData(out, 0, 0);
        return;
      }

      // =========================================================================
      // FRONT 0° FULL MULTI-SILHOUETTE STUDIO RIG
      // =========================================================================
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

      // 1. LOWER BODY (Pants / Jeans vs Shorts + Bare Athletic Legs)
      if (wearingShorts && bottomItem) {
        const sw = await getGarmentSwatch(bottomItem);
        if (cancelled) return;
        const pPx = polData.data;
        // Copy shorts + bare legs + cream sneakers from pol_000_nat (y=438..856)
        for (let y = 438; y < H; y++) {
          for (let x = 180; x < 460; x++) {
            const idx = (y * W + x) * 4;
            px[idx] = pPx[idx];
            px[idx + 1] = pPx[idx + 1];
            px[idx + 2] = pPx[idx + 2];
          }
        }
        // Recolor/texture the 3D shorts fabric (y=438..582, non-white, non-skin)
        for (let y = 438; y < 582; y++) {
          for (let x = 225; x < 418; x++) {
            const idx = (y * W + x) * 4;
            const r = px[idx];
            const g = px[idx + 1];
            const b = px[idx + 2];
            if (Math.max(255 - r, 255 - g, 255 - b) < 25 || isSkinPixel(r, g, b)) continue;
            const luma = 0.299 * r + 0.587 * g + 0.114 * b;
            // Navy shorts in pol_000_nat have mean luma ~42
            const shade = Math.max(0.5, Math.min(1.32, 0.55 + (luma / 58) * 0.55));
            let tr = sw.rgb[0];
            let tg = sw.rgb[1];
            let tb = sw.rgb[2];
            if (sw.hasPattern && sw.tile) {
              const tx = ((x - 225) * 2) % 96;
              const ty = ((y - 438) * 2) % 96;
              const tIdx = (ty * 96 + tx) * 4;
              tr = sw.tile.data[tIdx];
              tg = sw.tile.data[tIdx + 1];
              tb = sw.tile.data[tIdx + 2];
            }
            px[idx] = Math.min(255, Math.round(tr * shade));
            px[idx + 1] = Math.min(255, Math.round(tg * shade));
            px[idx + 2] = Math.min(255, Math.round(tb * shade));
          }
        }
        // If NO custom shoes selected while wearing shorts, keep default navy sneakers from base on ankles
      } else if (bottomItem) {
        const sw = await getGarmentSwatch(bottomItem);
        if (cancelled) return;
        const qPx = qncData.data;
        for (let y = 438; y < 781; y++) {
          for (let x = 205; x < 435; x++) {
            const idx = (y * W + x) * 4;
            const qr = qPx[idx];
            const qg = qPx[idx + 1];
            const qb = qPx[idx + 2];
            if (Math.max(255 - qr, 255 - qg, 255 - qb) < 22 || isSkinPixel(qr, qg, qb)) continue;
            const luma = 0.299 * qr + 0.587 * qg + 0.114 * qb;
            const shade = Math.max(0.36, Math.min(1.26, luma / 178));
            let tr = sw.rgb[0];
            let tg = sw.rgb[1];
            let tb = sw.rgb[2];
            if (sw.hasPattern && sw.tile) {
              const tx = ((x - 205) * 2) % 96;
              const ty = ((y - 438) * 2) % 96;
              const tIdx = (ty * 96 + tx) * 4;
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

      // 2. SHOES (Realistic 3D Footwear on Left & Right Feet — Zero Bird's-Eye Flat-Lay Stickers!)
      if (shoesItem) {
        const shoeSub = `${shoesItem.subcategory} ${shoesItem.name}`.toLowerCase();
        const sw = await getGarmentSwatch(shoesItem);
        if (cancelled) return;

        if (shoeSub.includes('slide') || shoeSub.includes('sandal') || shoeSub.includes('flip')) {
          // Clean studio pool slides on bare feet
          // First clear ankle/shoe area to bare foot + slide footbed
          for (let y = 782; y < 844; y++) {
            for (let x = 215; x < 422; x++) {
              const idx = (y * W + x) * 4;
              px[idx] = 255;
              px[idx + 1] = 255;
              px[idx + 2] = 255;
            }
          }
        } else if (shoeSub.includes('loafer') || shoeSub.includes('moccasin')) {
          const srcPx = brkData.data;
          for (let y = 781; y < 844; y++) {
            for (let x = 215; x < 422; x++) {
              const idx = (y * W + x) * 4;
              const r = srcPx[idx];
              const g = srcPx[idx + 1];
              const b = srcPx[idx + 2];
              if (Math.max(255 - r, 255 - g, 255 - b) > 46) {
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
          for (let y = 781; y < 844; y++) {
            for (let x = 215; x < 422; x++) {
              const idx = (y * W + x) * 4;
              const r = srcPx[idx];
              const g = srcPx[idx + 1];
              const b = srcPx[idx + 2];
              if (Math.max(255 - r, 255 - g, 255 - b) > 46) {
                const shade = Math.max(0.36, Math.min(1.42, (0.299 * r + 0.587 * g + 0.114 * b) / 88));
                px[idx] = Math.min(255, Math.round(sw.rgb[0] * shade));
                px[idx + 1] = Math.min(255, Math.round(sw.rgb[1] * shade));
                px[idx + 2] = Math.min(255, Math.round(sw.rgb[2] * shade));
              }
            }
          }
        } else if (wearingShorts) {
          // Relight pol_000_nat's cream sneakers directly below bare ankles, keeping bottom 8px rubber sole crisp!
          const pPx = polData.data;
          for (let x = 215; x < 422; x++) {
            let botShoeY = 0;
            for (let y = 842; y >= 784; y--) {
              const idx = (y * W + x) * 4;
              if (Math.max(255 - pPx[idx], 255 - pPx[idx + 1], 255 - pPx[idx + 2]) > 34) {
                botShoeY = y;
                break;
              }
            }
            if (!botShoeY) continue;
            for (let y = 784; y <= botShoeY - 8; y++) {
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
          // Relight 3D sneakers using base_000_nat's razor-sharp shoe upper mask + qnc_000_nat's smooth highlights
          const bPx = baseData.data;
          const qPx = qncData.data;
          for (let y = 778; y < 842; y++) {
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
              } else if (bLuma >= 128 && Math.max(255 - br, 255 - bg, 255 - bb) > 38 && y > 808) {
                px[idx] = br;
                px[idx + 1] = bg;
                px[idx + 2] = bb;
              }
            }
          }
        }
      }

      // 3. UPPER BODY (Shirts, Polos, Sweaters, Jackets & Blazers)
      const primaryUpper = outerItem ?? topItem;
      const tuckHemY = beltItem ? 436 : 458;

      if (primaryUpper) {
        const heroUrl = HERO_UPPER_URLS[primaryUpper.id];
        const upSub = `${primaryUpper.subcategory} ${primaryUpper.name}`.toLowerCase();
        const isBlazerOrCoat =
          primaryUpper.category === 'Tailoring & Formal' ||
          upSub.includes('blazer') ||
          upSub.includes('suit') ||
          upSub.includes('sport coat') ||
          upSub.includes('topcoat');

        if (heroUrl && !isBlazerOrCoat) {
          const heroData = await getTemplateImageData(heroUrl, W, H);
          if (cancelled) return;
          const hPx = heroData.data;
          for (let y = 136; y < 448; y++) {
            for (let x = 148; x < 492; x++) {
              if (beltItem && y >= 436 && x >= 236 && x <= 408) continue;
              const idx = (y * W + x) * 4;
              const r = hPx[idx];
              const g = hPx[idx + 1];
              const b = hPx[idx + 2];
              if (Math.max(255 - r, 255 - g, 255 - b) < 18) continue;
              px[idx] = r;
              px[idx + 1] = g;
              px[idx + 2] = b;
            }
          }
        } else if (isBlazerOrCoat) {
          const swOuter = await getGarmentSwatch(primaryUpper);
          const swInner = topItem ? await getGarmentSwatch(topItem) : null;
          if (cancelled) return;
          const bzPx = blzData.data;
          for (let y = 136; y < 482; y++) {
            for (let x = 148; x < 492; x++) {
              const idx = (y * W + x) * 4;
              const r = bzPx[idx];
              const g = bzPx[idx + 1];
              const b = bzPx[idx + 2];
              if (Math.max(255 - r, 255 - g, 255 - b) < 20) continue;
              if (isSkinPixel(r, g, b)) {
                px[idx] = r;
                px[idx + 1] = g;
                px[idx + 2] = b;
                continue;
              }
              // Below jacket open bottom center (x=285..352, y>438), keep active trousers!
              if (y > 438 && x > 286 && x < 350 && r < 95 && Math.abs(r - b) < 12) {
                continue;
              }
              // Inner shirt inside V-zone has cool light-blue tint (b - r >= 14 && luma > 135)
              const luma = 0.299 * r + 0.587 * g + 0.114 * b;
              if (b - r >= 14 && luma > 130 && x > 275 && x < 365 && y < 438) {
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
              // Built-in tie in blz_000_nat: dark navy w/ diagonal white stripes inside x=300..336, y=156..430
              if (x >= 300 && x <= 336 && y >= 156 && y <= 432 && (b - r > 12 || luma > 215)) {
                if (!neckwearItem && primaryUpper.id !== 'drive-8877') {
                  // Neutralize tie into crisp shirt placket if user didn't pick a tie!
                  const baseShirt = swInner ? swInner.rgb : [236, 240, 245];
                  px[idx] = baseShirt[0];
                  px[idx + 1] = baseShirt[1];
                  px[idx + 2] = baseShirt[2];
                  continue;
                }
                if (primaryUpper.id === 'drive-8877' && !neckwearItem) {
                  px[idx] = r;
                  px[idx + 1] = g;
                  px[idx + 2] = b;
                  continue;
                }
              }
              // Jacket wool fabric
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
          // Choose exact 3D Studio Silhouette: Tee vs Polo vs Long-Sleeve Button-Down vs Sweater/Jacket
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
          const refLuma = isTee ? 206 : isPolo ? 212 : isSweaterOrJacket ? 122 : 224;
          const tPx = tplData.data;

          for (let y = 136; y < 462; y++) {
            for (let x = 148; x < 492; x++) {
              // Keep waist tucked above belt if belt is worn (while still drawing long sleeves at x < 236 or x > 408!)
              if (y >= tuckHemY && x >= 236 && x <= 408) continue;
              const idx = (y * W + x) * 4;
              const r = tPx[idx];
              const g = tPx[idx + 1];
              const b = tPx[idx + 2];
              if (Math.max(255 - r, 255 - g, 255 - b) < 20) continue;
              if (isSkinPixel(r, g, b)) {
                px[idx] = r;
                px[idx + 1] = g;
                px[idx + 2] = b;
                continue;
              }
              // Skip trouser pixels at bottom torso hem
              if (y > 432 && x >= 234 && x <= 410) {
                const tLuma = 0.299 * r + 0.587 * g + 0.114 * b;
                if (!isSweaterOrJacket && tLuma < 145) continue;
                if (isSweaterOrJacket && y > 446) continue;
              }
              const luma = 0.299 * r + 0.587 * g + 0.114 * b;
              const shade = Math.max(0.38, Math.min(1.26, luma / refLuma));
              let tr = sw.rgb[0];
              let tg = sw.rgb[1];
              let tb = sw.rgb[2];
              if (sw.hasPattern && sw.tile) {
                const tx = ((x - 148) * 2) % 96;
                const ty = ((y - 136) * 2) % 96;
                const tIdx = (ty * 96 + tx) * 4;
                tr = sw.tile.data[tIdx];
                tg = sw.tile.data[tIdx + 1];
                tb = sw.tile.data[tIdx + 2];
              }
              const lift = (shade - 0.92) * 22;
              px[idx] = Math.max(0, Math.min(255, Math.round(tr * shade + lift)));
              px[idx + 1] = Math.max(0, Math.min(255, Math.round(tg * shade + lift)));
              px[idx + 2] = Math.max(0, Math.min(255, Math.round(tb * shade + lift)));
            }
          }
        }
      }

      // 4. RESTORE CLEAN FOREGROUND HEAD & BEARD (y=0..145) SO COLLARS NEVER TINT BEARD
      const bPx = baseData.data;
      for (let y = 35; y < 145; y++) {
        for (let x = 270; x < 368; x++) {
          const idx = (y * W + x) * 4;
          const r = bPx[idx];
          const g = bPx[idx + 1];
          const b = bPx[idx + 2];
          if (Math.max(255 - r, 255 - g, 255 - b) > 26) {
            // Only overwrite below y=134 inside central chin/beard zone (x=292..344)
            if (y < 135 || (x >= 292 && x <= 344 && (r + g + b) / 3 < 175)) {
              px[idx] = r;
              px[idx + 1] = g;
              px[idx + 2] = b;
            }
          }
        }
      }

      ctx.putImageData(out, 0, 0);

      // 5. VECTOR + GRADIENT STUDIO ACCESSORIES ON TOP OF COMPOSITED BODY
      // 5a. Pool Slides vector straps & bare feet if slides selected
      if (shoesItem) {
        const shoeSub = `${shoesItem.subcategory} ${shoesItem.name}`.toLowerCase();
        if (shoeSub.includes('slide') || shoeSub.includes('sandal')) {
          const sRgb = hexToRgb(shoesItem.colorHex);
          const strapCss = `rgb(${sRgb[0]},${sRgb[1]},${sRgb[2]})`;
          for (const footCx of [255, 378]) {
            // Contoured sole
            ctx.fillStyle = '#222428';
            ctx.beginPath();
            ctx.ellipse(footCx, 822, 29, 14, 0, 0, Math.PI * 2);
            ctx.fill();
            // Bare toes / instep
            ctx.fillStyle = '#d7a98c';
            ctx.beginPath();
            ctx.ellipse(footCx, 816, 22, 11, 0, 0, Math.PI * 2);
            ctx.fill();
            // Wide arched slide strap
            ctx.fillStyle = strapCss;
            ctx.beginPath();
            ctx.roundRect(footCx - 27, 796, 54, 20, 8);
            ctx.fill();
          }
        }
      }

      // 5b. Necktie / Bow Tie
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
          ctx.moveTo(318, 160);
          ctx.lineTo(298, 151);
          ctx.quadraticCurveTo(294, 160, 298, 169);
          ctx.closePath();
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(318, 160);
          ctx.lineTo(338, 151);
          ctx.quadraticCurveTo(342, 160, 338, 169);
          ctx.closePath();
          ctx.fill();
          ctx.beginPath();
          ctx.roundRect(313, 155, 10, 10, 3);
          ctx.fill();
        } else if (!nSub.includes('pocket')) {
          // Classic Four-in-Hand silk necktie from collar knot
          ctx.fillStyle = fillCol;
          ctx.beginPath();
          ctx.moveTo(311, 153);
          ctx.lineTo(325, 153);
          ctx.lineTo(322, 169);
          ctx.lineTo(329, 345);
          ctx.lineTo(318, 366);
          ctx.lineTo(307, 345);
          ctx.lineTo(314, 169);
          ctx.closePath();
          ctx.fill();
          if (neckwearItem.pattern === 'Stripe') {
            ctx.save();
            ctx.clip();
            ctx.strokeStyle = 'rgba(255,255,255,0.72)';
            ctx.lineWidth = 3;
            for (let sy = 160; sy < 370; sy += 16) {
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

      // 5c. Belt along trouser waistband (x=242..401, y=435..447)
      if (beltItem) {
        const bRgb = hexToRgb(beltItem.colorHex);
        const grad = ctx.createLinearGradient(0, 435, 0, 447);
        grad.addColorStop(0, `rgb(${Math.min(255, bRgb[0] + 22)}, ${Math.min(255, bRgb[1] + 22)}, ${Math.min(255, bRgb[2] + 22)})`);
        grad.addColorStop(0.5, `rgb(${bRgb[0]}, ${bRgb[1]}, ${bRgb[2]})`);
        grad.addColorStop(1, `rgb(${Math.max(0, bRgb[0] - 24)}, ${Math.max(0, bRgb[1] - 24)}, ${Math.max(0, bRgb[2] - 24)})`);
        ctx.save();
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(243, 435, 157, 11.5, 3);
        ctx.fill();
        // Brushed silver buckle at center x=319
        ctx.strokeStyle = '#d4d8de';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.roundRect(311, 434, 17, 13.5, 2.5);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(319, 440.8);
        ctx.lineTo(327, 440.8);
        ctx.stroke();
        ctx.restore();
      }

      // 5d. Watch or Bracelet on Left Wrist (x=421, y=434..446)
      if (watchItem) {
        const wSub = `${watchItem.subcategory} ${watchItem.name}`.toLowerCase();
        const strapRgb = hexToRgb(watchItem.colorHex);
        const wy = primaryUpper && !(`${primaryUpper.subcategory} ${primaryUpper.name}`.toLowerCase().includes('polo') || `${primaryUpper.subcategory} ${primaryUpper.name}`.toLowerCase().includes('t-shirt') || `${primaryUpper.subcategory} ${primaryUpper.name}`.toLowerCase().includes('tee'))
          ? 448
          : 432;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.22)';
        ctx.shadowBlur = 2;
        ctx.fillStyle = `rgb(${strapRgb[0]}, ${strapRgb[1]}, ${strapRgb[2]})`;
        ctx.beginPath();
        ctx.roundRect(410, wy - 3.5, 23, 7, 2.5);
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
          ctx.arc(421.5, wy, 7.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Tiny watch hands
          ctx.strokeStyle = dialColor === '#f6f6f3' ? '#202124' : '#e8eaed';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(421.5, wy);
          ctx.lineTo(421.5, wy - 4.2);
          ctx.moveTo(421.5, wy);
          ctx.lineTo(424.8, wy + 1.2);
          ctx.stroke();
        } else {
          // Metallic shackle clasp
          ctx.fillStyle = '#c8ccd2';
          ctx.beginPath();
          ctx.roundRect(419, wy - 4, 5, 8, 1.5);
          ctx.fill();
        }
        ctx.restore();
      }

      // 5e. Glasses & Sunglasses across Robbie's measured eye bridge (L=303, R=331, y=99)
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
          ? 'rgba(210, 232, 248, 0.14)'
          : eSub.includes('tortoise')
            ? 'rgba(38, 28, 20, 0.80)'
            : 'rgba(20, 23, 27, 0.82)';

        ctx.fillStyle = lensFill;
        ctx.strokeStyle = frameCol;
        ctx.lineWidth = isOptical ? 2.1 : 2.6;

        // Left & Right sculpted Wayfarer lenses
        ctx.beginPath();
        ctx.roundRect(291, 93.5, 22, 13.5, [3, 3, 6, 5]);
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.roundRect(321, 93.5, 22, 13.5, [3, 3, 5, 6]);
        ctx.fill();
        ctx.stroke();

        // Keyhole nose bridge & temple endpieces
        ctx.shadowColor = 'transparent';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(313, 96.2);
        ctx.quadraticCurveTo(317, 94.5, 321, 96.2);
        ctx.moveTo(284.5, 95.8);
        ctx.lineTo(291, 95.8);
        ctx.moveTo(343, 95.8);
        ctx.lineTo(349.5, 95.8);
        ctx.stroke();

        // Subtle studio reflection glint
        ctx.strokeStyle = isOptical ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.26)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(295, 104);
        ctx.lineTo(303, 95.5);
        ctx.moveTo(325, 104);
        ctx.lineTo(333, 95.5);
        ctx.stroke();
        ctx.restore();
      }

      // 5f. Baseball Cap / Beanie on Crown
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
          ctx.moveTo(282, 78);
          ctx.quadraticCurveTo(317, 32, 353, 78);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = `rgb(${Math.max(0, hRgb[0] - 14)}, ${Math.max(0, hRgb[1] - 14)}, ${Math.max(0, hRgb[2] - 14)})`;
          ctx.beginPath();
          ctx.roundRect(281, 68, 73, 13, 4);
          ctx.fill();
        } else {
          // Structured crown + curved visor
          ctx.beginPath();
          ctx.moveTo(283, 75);
          ctx.quadraticCurveTo(317, 34, 352, 75);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = `rgb(${Math.max(0, hRgb[0] - 20)}, ${Math.max(0, hRgb[1] - 20)}, ${Math.max(0, hRgb[2] - 20)})`;
          ctx.beginPath();
          ctx.moveTo(283, 75);
          ctx.quadraticCurveTo(317, 65, 352, 75);
          ctx.quadraticCurveTo(317, 81, 283, 75);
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
    angleIdx,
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
      const deg = ANGLES[angleIdx];
      const code = padAngle(deg);
      const frameUrl = look.has360 && deg !== 0 ? `/tryon/fair_${code}.jpg` : look.url;
      onZoomImage({
        src: frameUrl,
        title: look.title,
        subtitle: `${ANGLE_LABELS[deg]} · ${look.subtitle}`,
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
        subtitle: owner === 'robbie' ? `${ANGLE_LABELS[currentAngle]}` : undefined,
      });
    } catch {
      // ignore
    }
  }, [owner, mode, activeLookId, angleIdx, currentAngle, onZoomImage]);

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
    <section aria-labelledby="tryon-heading" style={{ paddingBottom: 48 }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          marginBottom: 18,
        }}
      >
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
          {owner === 'briar' ? 'Briar’s Try-On & Outfits' : 'Try-On & Outfits'}
        </h1>

        <div className="segmented-tabs" role="tablist" aria-label="Try-on and outfits mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'mixer'}
            className={`segmented-tabs__tab ${mode === 'mixer' ? 'is-active' : ''}`}
            onClick={() => setMode('mixer')}
          >
            <Layers size={14} style={{ marginRight: 5 }} />
            <span>Mix Items</span>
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
              <span>Studio Looks</span>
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
                fontFamily: 'var(--font-mono)',
                fontSize: 12,
                fontWeight: 600,
                padding: '4px 10px',
                borderRadius: 999,
                background: '#f1f3f4',
                color: '#202124',
              }}
            >
              {owner === 'robbie' ? ANGLE_LABELS[currentAngle] : 'Studio'}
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

              {owner === 'robbie' && (
                <button
                  type="button"
                  className={`btn btn--sm ${autoSpin ? 'btn--primary' : ''}`}
                  style={!autoSpin ? { background: '#f8f9fa', color: '#202124', borderColor: '#dadce0' } : undefined}
                  onClick={() => setAutoSpin((v) => !v)}
                >
                  {autoSpin ? <Pause size={14} /> : <Play size={14} />}
                  <span>{autoSpin ? 'Pause' : '360° Spin'}</span>
                </button>
              )}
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
                  flex: '1 1 160px',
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
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onDoubleClick={handleZoomCurrentTryOn}
            style={{
              touchAction: 'pan-y',
              cursor: owner === 'robbie' ? 'grab' : 'zoom-in',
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
                Drag left or right to rotate · Double-tap or hit <strong>Zoom</strong> to inspect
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

        {/* Right Panel: Mix Items / Studio Looks / Saved Outfits */}
        <div
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius)',
            padding: 20,
            boxShadow: 'var(--shadow-1)',
          }}
        >
          {mode === 'outfits' ? (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12 }}>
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

              <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 10, marginBottom: 14 }}>
                {(['All', ...OCCASIONS] as const).map((occ) => (
                  <button
                    key={occ}
                    type="button"
                    className={`btn btn--sm ${occasionFilter === occ ? 'btn--primary' : ''}`}
                    onClick={() => setOccasionFilter(occ)}
                  >
                    {occ}
                  </button>
                ))}
              </div>

              {filteredSavedOutfits.length === 0 ? (
                <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--ink-2)', fontSize: 13.5 }}>
                  No saved outfits yet. Select clothing &amp; accessories in <strong>Mix Items</strong> and tap <strong>Save Look</strong>.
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
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <div>
                            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>{so.name}</div>
                            <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                              {so.occasion ?? 'Weekend'} · {pieceList.length} {pieceList.length === 1 ? 'item' : 'items'}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 6 }}>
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
                                <img src={p.flatLayUrl} alt={p.name} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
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
                      title="Expand & zoom studio look"
                    >
                      <img
                        src={look.url}
                        alt={look.title}
                        style={{ width: 52, height: 68, objectFit: 'cover', display: 'block' }}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setActiveLookId(look.id);
                        if (!look.has360) setAngleIdx(0);
                      }}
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

                    {look.has360 && (
                      <span
                        style={{
                          fontSize: 12,
                          fontFamily: 'var(--font-mono)',
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderRadius: 999,
                          background: 'var(--accent)',
                          color: '#ffffff',
                          flexShrink: 0,
                        }}
                      >
                        360°
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <>
              {/* Active Worn Pieces Strip */}
              {activeWornEntries.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 12 }}>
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
                      }}
                    >
                      <span>{item.name}</span>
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
                    <span>Clear All</span>
                  </button>
                </div>
              )}

              {/* Slot Category Pills (All 9 Clothing & Accessory Categories!) */}
              <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 8, marginBottom: 12 }}>
                {SLOT_TABS.map((s) => {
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

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                <input
                  type="search"
                  value={slotSearch}
                  onChange={(e) => setSlotSearch(e.target.value)}
                  placeholder="Filter color, brand, or style..."
                  style={{
                    flex: '1 1 180px',
                    height: 38,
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
                          onClick={() => {
                            if (angleIdx !== 0 && (activeSlot === 'eyewear' || activeSlot === 'belt' || activeSlot === 'watch' || activeSlot === 'hat' || activeSlot === 'neckwear')) {
                              setAngleIdx(0);
                            }
                            onChangeSlots({
                              ...selectedSlots,
                              [activeSlot]: selectedSlots[activeSlot] === it.id ? null : it.id,
                            });
                          }}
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
                          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {it.designer !== 'Unknown' ? it.designer : it.subcategory}
                          </div>
                          <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink)', lineHeight: 1.25, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                            {it.name}
                          </div>
                        </button>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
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
            </>
          )}
        </div>
      </div>
    </section>
  );
};
