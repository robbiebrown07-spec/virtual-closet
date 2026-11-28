import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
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
import { getCompatibleRecommendationsBySlot } from '../lib/compatibility';
import type { OutfitOccasion, SavedOutfit } from '../lib/persistence';
import {
  COMBINATION_STYLE_DEFINITIONS,
  inferItemMicroCategories,
  inferItemStyles,
  itemMatchesCombinationStyleInCloset,
  MICRO_CATEGORY_DEFINITIONS,
  MICRO_CATEGORY_GROUPS,
  outfitMatchesCombinationStyle,
  outfitMatchesMicroCategory,
  outfitMatchesStyle,
  STYLE_DEFINITIONS,
  STYLE_GROUPS,
} from '../lib/style-taxonomy';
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
  onSaveOutfit: (
    name: string,
    occasion: OutfitOccasion,
    slotsOverride?: Record<string, string | null>,
  ) => void;
  onDeleteOutfit: (id: string) => void;
  onOpenItem: (item: ClosetItem) => void;
  onZoomImage: (target: LightboxImageTarget) => void;
  onAddClothing?: () => void;
}

type TryOnMode = 'mixer' | 'studio' | 'outfits';
type StudioWeather = 'Warm' | 'Mild' | 'Cold';
type StudioFormality = 'Casual' | 'Smart Casual' | 'Formal';

const OCCASIONS: OutfitOccasion[] = ['Work', 'Weekend', 'Golf', 'Date Night', 'Bellport'];

const SLOT_TABS: Array<{ key: TryOnSlotKey; label: string }> = [
  { key: 'top', label: 'Shirts, Polos & Tees' },
  { key: 'outer', label: 'Jackets, Sweaters & Blazers' },
  { key: 'bottom', label: 'Pants & Shorts' },
  { key: 'shoes', label: 'Shoes' },
  { key: 'eyewear', label: 'Glasses & Sunglasses' },
  { key: 'belt', label: 'Belts' },
  { key: 'watch', label: 'Watches & Wrist' },
  { key: 'neckwear', label: 'Ties & Scarves' },
  { key: 'hat', label: 'Hats & Caps' },
];

function tryonUrl(file: string): string {
  const base = import.meta.env.BASE_URL || '/';
  return `${base.endsWith('/') ? base : `${base}/`}tryon/${file}`;
}

interface StudioLook {
  id: string;
  title: string;
  subtitle: string;
  weather: StudioWeather;
  formality: StudioFormality;
  occasion: OutfitOccasion;
  slots: Record<string, string | null>;
  url?: string;
}

const STUDIO_LOOKS: StudioLook[] = [
  {
    id: 'polo',
    title: 'Textured Oatmeal Knit Polo & Shorts',
    subtitle: 'Oatmeal + Navy · Relaxed sunny weekend',
    weather: 'Warm',
    formality: 'Casual',
    occasion: 'Weekend',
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
    url: tryonUrl('pol_000_nat.jpg'),
  },
  {
    id: 'summer-wayfarer',
    title: 'White Tee, Navy Shorts & Wayfarers',
    subtitle: 'Crisp summer casual with rope shackle bracelet',
    weather: 'Warm',
    formality: 'Casual',
    occasion: 'Weekend',
    slots: {
      top: 'drive-8817',
      outer: null,
      bottom: 'drive-8771',
      shoes: 'drive-9040',
      eyewear: 'drive-9032',
      belt: null,
      watch: 'drive-9077',
      neckwear: null,
      hat: null,
    },
  },
  {
    id: 'warm-smart',
    title: 'Sky Shirt, Tan Chinos & Woven Belt',
    subtitle: 'Tucked warm-weather dinner look + tortoise sunglasses',
    weather: 'Warm',
    formality: 'Smart Casual',
    occasion: 'Date Night',
    slots: {
      top: 'drive-8898',
      outer: null,
      bottom: 'drive-8768',
      shoes: 'drive-9040',
      eyewear: 'drive-9036',
      belt: 'drive-8776',
      watch: 'drive-8772',
      neckwear: null,
      hat: null,
    },
  },
  {
    id: 'quince',
    title: 'Sage Cashmere Crewneck & Camel Chinos',
    subtitle: 'Sage + Camel · Effortless smart casual',
    weather: 'Mild',
    formality: 'Smart Casual',
    occasion: 'Date Night',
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
    url: tryonUrl('qnc_000_nat.jpg'),
  },
  {
    id: 'brooks',
    title: 'Camel Mallard Jacquard & Dark Denim',
    subtitle: 'Camel + Forest Green · Autumn smart casual',
    weather: 'Mild',
    formality: 'Smart Casual',
    occasion: 'Weekend',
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
    url: tryonUrl('brk_000_nat.jpg'),
  },
  {
    id: 'layered-jacket',
    title: 'Open Navy Jacket, Check Shirt & Jeans',
    subtitle: 'Multi-layered mild weather with leather belt & green-dial watch',
    weather: 'Mild',
    formality: 'Casual',
    occasion: 'Weekend',
    slots: {
      top: 'drive-8933',
      outer: 'drive-9061',
      bottom: 'drive-8840',
      shoes: 'drive-9040',
      eyewear: null,
      belt: 'drive-8942',
      watch: 'drive-9070',
      neckwear: null,
      hat: null,
    },
  },
  {
    id: 'navy-blazer',
    title: 'Navy Blazer, Sky Shirt & Tan Chinos',
    subtitle: 'Tailored smart-formal with optical glasses & leather watch',
    weather: 'Mild',
    formality: 'Formal',
    occasion: 'Work',
    slots: {
      top: 'drive-8898',
      outer: 'drive-8861',
      bottom: 'drive-8768',
      shoes: 'drive-9039',
      eyewear: 'eyewear-optical-tortoise',
      belt: 'drive-8942',
      watch: 'drive-8772',
      neckwear: null,
      hat: null,
    },
  },
  {
    id: 'fairisle',
    title: 'Dog & Pine Fair Isle + Dark Denim',
    subtitle: 'Oatmeal, Navy & Rust · Cold-weather weekend',
    weather: 'Cold',
    formality: 'Casual',
    occasion: 'Weekend',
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
    url: tryonUrl('fair_000_nat.jpg'),
  },
  {
    id: 'octobre',
    title: 'Forest Donegal Crewneck & Dark Denim',
    subtitle: 'Forest Green + Indigo · Crisp cold-weather knit',
    weather: 'Cold',
    formality: 'Smart Casual',
    occasion: 'Date Night',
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
    url: tryonUrl('oct_000_nat.jpg'),
  },
  {
    id: 'blazer',
    title: 'Charcoal Herringbone Suit & Striped Tie',
    subtitle: 'Charcoal + Slate Blue · Tailored formal suiting',
    weather: 'Cold',
    formality: 'Formal',
    occasion: 'Work',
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
    url: tryonUrl('blz_000_nat.jpg'),
  },
  {
    id: 'preppy-tartan-layered',
    title: 'Preppy Tartan Mallard Knit over Sky Oxford',
    subtitle: 'Preppy / Ivy · Tartan & Critter jacquard + tan chinos',
    weather: 'Mild',
    formality: 'Smart Casual',
    occasion: 'Weekend',
    slots: {
      top: 'drive-8898',
      outer: 'drive-9110',
      bottom: 'drive-8768',
      shoes: 'drive-9039',
      eyewear: null,
      belt: 'drive-8776',
      watch: 'drive-8772',
      neckwear: null,
      hat: null,
    },
  },
  {
    id: 'monochromatic-navy',
    title: 'Monochromatic Navy Blazer, Linen Shirt & Indigo',
    subtitle: 'Monochromatic · Layered navy, slate & indigo tones',
    weather: 'Mild',
    formality: 'Smart Casual',
    occasion: 'Date Night',
    slots: {
      top: 'drive-8900',
      outer: 'drive-8861',
      bottom: 'drive-8840',
      shoes: 'drive-9040',
      eyewear: null,
      belt: 'drive-8942',
      watch: 'drive-9070',
      neckwear: null,
      hat: null,
    },
  },
  {
    id: 'eclectic-corduroy-gingham',
    title: 'Eclectic Corduroy Sport Coat & Gingham Check',
    subtitle: 'Eclectic / Academic · Ribbed corduroy + gingham + repp tie',
    weather: 'Cold',
    formality: 'Smart Casual',
    occasion: 'Work',
    slots: {
      top: 'drive-8911',
      outer: 'drive-8876',
      bottom: 'drive-8840',
      shoes: 'drive-9039',
      eyewear: 'drive-9036',
      belt: 'drive-8942',
      watch: 'drive-8772',
      neckwear: 'drive-9104',
      hat: null,
    },
  },
  {
    id: 'high-low-tweed-tee',
    title: 'High-Low Grey Tweed Blazer, White Tee & Denim',
    subtitle: 'High-Low Mix · Tailored wool tweed relaxed with tee & sneakers',
    weather: 'Mild',
    formality: 'Casual',
    occasion: 'Date Night',
    slots: {
      top: 'drive-8817',
      outer: 'drive-8867',
      bottom: 'drive-8840',
      shoes: 'drive-9040',
      eyewear: null,
      belt: null,
      watch: 'drive-9070',
      neckwear: null,
      hat: null,
    },
  },
  {
    id: 'tonal-seawool-camel',
    title: 'Tonal Oatmeal Seawool Knit & Tan Chinos',
    subtitle: 'Tonal Neutrals · Quiet-luxury oatmeal, camel & woven leather',
    weather: 'Mild',
    formality: 'Smart Casual',
    occasion: 'Weekend',
    slots: {
      top: null,
      outer: 'drive-9108',
      bottom: 'drive-8768',
      shoes: 'drive-9040',
      eyewear: null,
      belt: 'drive-8776',
      watch: 'drive-8772',
      neckwear: null,
      hat: null,
    },
  },
];

const HERO_UPPER_URLS: Record<string, string> = {
  'drive-9109': tryonUrl('fair_000_nat.jpg'),
  'drive-9112': tryonUrl('oct_000_nat.jpg'),
  'drive-9113': tryonUrl('qnc_000_nat.jpg'),
  'drive-8763': tryonUrl('pol_000_nat.jpg'),
  'drive-9110': tryonUrl('brk_000_nat.jpg'),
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

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

interface GarmentSwatchData {
  rgb: [number, number, number];
  tile: ImageData | null;
  tileSize: number;
  chest: ImageData | null;
  chestBgRgb: [number, number, number];
  isGraphic: boolean;
  hasPattern: boolean;
}

function blendChestGraphic(
  baseR: number,
  baseG: number,
  baseB: number,
  sw: GarmentSwatchData,
  x: number,
  y: number,
): [number, number, number] {
  if (!sw.isGraphic || !sw.chest || x < 245 || x >= 393 || y < 194 || y >= 398) {
    return [baseR, baseG, baseB];
  }
  const CW = 148;
  const CH = 204;
  const cx = x - 245;
  const cy = y - 194;
  const cIdx = (cy * CW + cx) * 4;
  const cr = sw.chest.data[cIdx];
  const cg = sw.chest.data[cIdx + 1];
  const cb = sw.chest.data[cIdx + 2];
  if (Math.max(255 - cr, 255 - cg, 255 - cb) <= 16) {
    return [baseR, baseG, baseB];
  }
  const [bgR, bgG, bgB] = sw.chestBgRgb;
  const cdist = Math.hypot(cr - bgR, cg - bgG, cb - bgB);
  const ldist = Math.abs(
    0.299 * cr + 0.587 * cg + 0.114 * cb - (0.299 * bgR + 0.587 * bgG + 0.114 * bgB),
  );
  const inkAlpha = smoothstep(26, 56, Math.max(cdist, ldist * 1.15));
  if (inkAlpha <= 0.005) {
    return [baseR, baseG, baseB];
  }
  const mEdge = Math.min(cx, CW - 1 - cx, cy, CH - 1 - cy);
  const edgeWeight = Math.sin(Math.min(1, mEdge / 18) * (Math.PI * 0.5)) ** 2;
  const a = inkAlpha * edgeWeight;
  return [
    baseR * (1 - a) + cr * a,
    baseG * (1 - a) + cg * a,
    baseB * (1 - a) + cb * a,
  ];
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
  const [mixerStyleFilter, setMixerStyleFilter] = useState<string>('All');
  const [mixerMicroFilter, setMixerMicroFilter] = useState<string>('All');
  const [mixerComboFilter, setMixerComboFilter] = useState<string>('All');
  const [compatibleOnly, setCompatibleOnly] = useState<boolean>(false);
  const [compatSlotView, setCompatSlotView] = useState<'all' | TryOnSlotKey>('all');
  const [expandedCompatSlots, setExpandedCompatSlots] = useState<Record<string, boolean>>({});

  const [activeLookId, setActiveLookId] = useState<string>('quince');
  const [studioWeatherFilter, setStudioWeatherFilter] = useState<'All' | StudioWeather>('All');
  const [studioFormalityFilter, setStudioFormalityFilter] = useState<'All' | StudioFormality>('All');
  const [studioStyleFilter, setStudioStyleFilter] = useState<string>('All');
  const [studioMicroFilter, setStudioMicroFilter] = useState<string>('All');
  const [studioComboFilter, setStudioComboFilter] = useState<string>('All');

  const [saveComposerOpen, setSaveComposerOpen] = useState<boolean>(false);
  const [newOutfitName, setNewOutfitName] = useState<string>('');
  const [newOutfitOccasion, setNewOutfitOccasion] = useState<OutfitOccasion>('Weekend');
  const [occasionFilter, setOccasionFilter] = useState<'All' | OutfitOccasion>('All');
  const [savedStyleFilter, setSavedStyleFilter] = useState<string>('All');
  const [savedComboFilter, setSavedComboFilter] = useState<string>('All');
  const [layerStyleOverride, setLayerStyleOverride] = useState<'auto' | 'open' | 'closed'>('auto');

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

  const getNativeSpriteData = useCallback(
    async (url: string): Promise<ImageData> => {
      const key = `${url}_native`;
      const cached = imgDataCacheRef.current.get(key);
      if (cached) return cached;
      const img = await loadImage(url);
      const off = document.createElement('canvas');
      off.width = img.naturalWidth;
      off.height = img.naturalHeight;
      const ctx = off.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, off.width, off.height);
      imgDataCacheRef.current.set(key, data);
      return data;
    },
    [loadImage],
  );

  const getGarmentSwatch = useCallback(
    async (item: ClosetItem): Promise<GarmentSwatchData> => {
      const cacheKey = `v2_${item.id}_${item.colorHex}_${item.flatLayUrl}`;
      const cached = swatchCacheRef.current.get(cacheKey);
      if (cached) return cached;

      const fallbackRgb = hexToRgb(item.colorHex);
      const lowerText = `${item.name} ${item.subcategory} ${item.pattern}`.toLowerCase();
      // Only true graphic garments enable chest graphic compositing (never all photo-upload items!)
      const isGraphic =
        item.pattern === 'Graphic' ||
        lowerText.includes('graphic') ||
        lowerText.includes('liberty') ||
        lowerText.includes('cotopaxi') ||
        lowerText.includes('mohonk') ||
        lowerText.includes('books are magic') ||
        lowerText.includes('sag harbor') ||
        lowerText.includes('north fork') ||
        lowerText.includes('wave') ||
        lowerText.includes('nyrr') ||
        lowerText.includes('roaring gap') ||
        lowerText.includes('marathon');

      const hasPattern =
        item.pattern === 'Stripe' ||
        item.pattern === 'Plaid / Check' ||
        item.pattern === 'Tartan' ||
        item.pattern === 'Micro-Print' ||
        item.pattern === 'Herringbone' ||
        lowerText.includes('stripe') ||
        lowerText.includes('gingham') ||
        lowerText.includes('plaid') ||
        lowerText.includes('tartan') ||
        lowerText.includes('print') ||
        lowerText.includes('daisy') ||
        lowerText.includes('lemon') ||
        lowerText.includes('floral') ||
        lowerText.includes('windowpane') ||
        lowerText.includes('grid');

      const TILE_SZ = 88;

      if (!item.flatLayUrl) {
        const res: GarmentSwatchData = {
          rgb: fallbackRgb,
          tile: null,
          tileSize: TILE_SZ,
          chest: null,
          chestBgRgb: fallbackRgb,
          isGraphic: false,
          hasPattern: false,
        };
        swatchCacheRef.current.set(cacheKey, res);
        return res;
      }

      try {
        const img = await loadImage(item.flatLayUrl);
        const S = 240;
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
            tileSize: TILE_SZ,
            chest: null,
            chestBgRgb: fallbackRgb,
            isGraphic: false,
            hasPattern: false,
          };
          swatchCacheRef.current.set(cacheKey, res);
          return res;
        }

        const bw = Math.max(20, bx1 - bx0);
        const bh = Math.max(20, by1 - by0);
        const isLongFlatlay =
          !(lowerText.includes('short-sleeve') && !lowerText.includes('long-sleeve')) &&
          (lowerText.includes('long-sleeve') ||
            lowerText.includes('long sleeve') ||
            lowerText.includes('henley') ||
            lowerText.includes('hoodie') ||
            lowerText.includes('hooded') ||
            lowerText.includes('sweatshirt') ||
            lowerText.includes('flannel') ||
            lowerText.includes('oxford') ||
            lowerText.includes('dress shirt') ||
            lowerText.includes('button-down') ||
            lowerText.includes('linen') ||
            lowerText.includes('chambray'));

        const rs: number[] = [];
        const gs: number[] = [];
        const bs: number[] = [];

        for (let y = by0; y <= by1; y++) {
          for (let x = bx0; x <= bx1; x++) {
            const u = (x - bx0) / bw;
            const v = (y - by0) / bh;
            const inSampleZone = isGraphic
              ? v >= 0.68 && v <= 0.88 && u >= 0.34 && u <= 0.66
              : v >= 0.36 && v <= 0.68 && u >= 0.36 && u <= 0.64;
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
        if (rs.length >= 20) {
          rs.sort((a, b) => a - b);
          gs.sort((a, b) => a - b);
          bs.sort((a, b) => a - b);
          const mid = rs.length >> 1;
          const weightImg = item.source === 'photo-upload' ? 0.92 : 0.85;
          rgb = [
            Math.round(rs[mid] * weightImg + fallbackRgb[0] * (1 - weightImg)),
            Math.round(gs[mid] * weightImg + fallbackRgb[1] * (1 - weightImg)),
            Math.round(bs[mid] * weightImg + fallbackRgb[2] * (1 - weightImg)),
          ];
        }

        // 88x88 interior fabric weave swatch for realistic check/stripe scale
        const tileCanvas = document.createElement('canvas');
        tileCanvas.width = TILE_SZ;
        tileCanvas.height = TILE_SZ;
        const tctx = tileCanvas.getContext('2d')!;
        tctx.drawImage(
          scanCanvas,
          bx0 + bw * 0.32,
          by0 + bh * 0.33,
          Math.max(16, bw * 0.36),
          Math.max(16, bh * 0.32),
          0,
          0,
          TILE_SZ,
          TILE_SZ,
        );
        const tile = tctx.getImageData(0, 0, TILE_SZ, TILE_SZ);

        // 148x204 interior chest graphic panel + flat-lay perimeter background color for seamless ink matting
        const CW = 148;
        const CH = 204;
        const uPad = isLongFlatlay ? 0.28 : 0.24;
        const chestCanvas = document.createElement('canvas');
        chestCanvas.width = CW;
        chestCanvas.height = CH;
        const cctx = chestCanvas.getContext('2d')!;
        cctx.drawImage(
          scanCanvas,
          bx0 + bw * uPad,
          by0 + bh * 0.15,
          Math.max(24, bw * (1 - 2 * uPad)),
          Math.max(24, bh * 0.56),
          0,
          0,
          CW,
          CH,
        );
        const chest = cctx.getImageData(0, 0, CW, CH);
        const cData = chest.data;
        const brs: number[] = [];
        const bgs: number[] = [];
        const bbs: number[] = [];
        for (let cy = 0; cy < CH; cy++) {
          for (let cx = 0; cx < CW; cx++) {
            if (cx < 10 || cx >= CW - 10 || cy < 10 || cy >= CH - 14) {
              const pIdx = (cy * CW + cx) * 4;
              const pr = cData[pIdx];
              const pg = cData[pIdx + 1];
              const pb = cData[pIdx + 2];
              if (Math.max(255 - pr, 255 - pg, 255 - pb) > 18) {
                brs.push(pr);
                bgs.push(pg);
                bbs.push(pb);
              }
            }
          }
        }
        let chestBgRgb: [number, number, number] = rgb;
        if (brs.length >= 16) {
          brs.sort((a, b) => a - b);
          bgs.sort((a, b) => a - b);
          bbs.sort((a, b) => a - b);
          const m = brs.length >> 1;
          chestBgRgb = [brs[m], bgs[m], bbs[m]];
        }

        const res: GarmentSwatchData = {
          rgb,
          tile,
          tileSize: TILE_SZ,
          chest,
          chestBgRgb,
          isGraphic,
          hasPattern,
        };
        swatchCacheRef.current.set(cacheKey, res);
        return res;
      } catch {
        const res: GarmentSwatchData = {
          rgb: fallbackRgb,
          tile: null,
          tileSize: TILE_SZ,
          chest: null,
          chestBgRgb: fallbackRgb,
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
      void loadImage(tryonUrl('briar_base_000.jpg'));
      return;
    }
    const urls = [
      tryonUrl('base_000_nat.jpg'),
      tryonUrl('oxf_000_nat.jpg'),
      tryonUrl('pol_000_nat.jpg'),
      tryonUrl('qnc_000_nat.jpg'),
      tryonUrl('brk_000_nat.jpg'),
      tryonUrl('blz_000_nat.jpg'),
      tryonUrl('fair_000_nat.jpg'),
      tryonUrl('oct_000_nat.jpg'),
      tryonUrl('acc_belt.png'),
      tryonUrl('acc_sunglasses.png'),
      tryonUrl('acc_eyeglasses.png'),
      tryonUrl('acc_watch.png'),
      tryonUrl('acc_bracelet.png'),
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

  // Calibrated Straight-On Photorealistic Studio Compositor (v9 — True Multi-Layer + Studio Accessories)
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
          const bData = await getTemplateImageData(tryonUrl('briar_base_000.jpg'), W, H);
          if (cancelled) return;
          const work = new ImageData(new Uint8ClampedArray(bData.data), W, H);
          const px = work.data;
          const topIt = selectedSlots.top ? itemsById.get(selectedSlots.top) : undefined;
          const outIt = selectedSlots.outer ? itemsById.get(selectedSlots.outer) : undefined;
          const botItem = selectedSlots.bottom ? itemsById.get(selectedSlots.bottom) : undefined;
          if (topIt) {
            const sw = await getGarmentSwatch(topIt);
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
          if (outIt) {
            const sw = await getGarmentSwatch(outIt);
            for (let y = 145; y < 425; y++) {
              for (let x = 195; x < 445; x++) {
                if (topIt && Math.abs(x - 320) < 22) continue;
                const idx = (y * W + x) * 4;
                const r = bData.data[idx];
                const g = bData.data[idx + 1];
                const b = bData.data[idx + 2];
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

      const activeStudioLook =
        STUDIO_LOOKS.find((l) => l.id === activeLookId) ?? STUDIO_LOOKS[0];

      if (mode === 'studio' && activeStudioLook.url) {
        try {
          const img = await loadImage(activeStudioLook.url);
          if (!cancelled) ctx.drawImage(img, 0, 0, W, H);
        } catch {
          // ignore
        }
        return;
      }

      const effectiveSlots = mode === 'studio' ? activeStudioLook.slots : selectedSlots;

      const topItem = effectiveSlots.top ? itemsById.get(effectiveSlots.top) : undefined;
      const outerItem = effectiveSlots.outer ? itemsById.get(effectiveSlots.outer) : undefined;
      const bottomItem = effectiveSlots.bottom ? itemsById.get(effectiveSlots.bottom) : undefined;
      const shoesItem = effectiveSlots.shoes ? itemsById.get(effectiveSlots.shoes) : undefined;
      const eyewearItem = effectiveSlots.eyewear ? itemsById.get(effectiveSlots.eyewear) : undefined;
      const beltItem = effectiveSlots.belt ? itemsById.get(effectiveSlots.belt) : undefined;
      const watchItem = effectiveSlots.watch ? itemsById.get(effectiveSlots.watch) : undefined;
      const neckwearItem = effectiveSlots.neckwear ? itemsById.get(effectiveSlots.neckwear) : undefined;
      const hatItem = effectiveSlots.hat ? itemsById.get(effectiveSlots.hat) : undefined;

      let baseData: ImageData;
      let oxfData: ImageData;
      let polData: ImageData;
      let qncData: ImageData;
      let brkData: ImageData;
      let blzData: ImageData;
      let beltSprite: ImageData;
      let sunSprite: ImageData;
      let eyeSprite: ImageData;
      let watchSprite: ImageData;
      let bracSprite: ImageData;

      try {
        [
          baseData,
          oxfData,
          polData,
          qncData,
          brkData,
          blzData,
          beltSprite,
          sunSprite,
          eyeSprite,
          watchSprite,
          bracSprite,
        ] = await Promise.all([
          getTemplateImageData(tryonUrl('base_000_nat.jpg'), W, H),
          getTemplateImageData(tryonUrl('oxf_000_nat.jpg'), W, H),
          getTemplateImageData(tryonUrl('pol_000_nat.jpg'), W, H),
          getTemplateImageData(tryonUrl('qnc_000_nat.jpg'), W, H),
          getTemplateImageData(tryonUrl('brk_000_nat.jpg'), W, H),
          getTemplateImageData(tryonUrl('blz_000_nat.jpg'), W, H),
          getNativeSpriteData(tryonUrl('acc_belt.png')),
          getNativeSpriteData(tryonUrl('acc_sunglasses.png')),
          getNativeSpriteData(tryonUrl('acc_eyeglasses.png')),
          getNativeSpriteData(tryonUrl('acc_watch.png')),
          getNativeSpriteData(tryonUrl('acc_bracelet.png')),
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

      const outerSub = outerItem ? `${outerItem.subcategory} ${outerItem.name}`.toLowerCase() : '';
      const wearingOpenBlazer =
        Boolean(outerItem) &&
        (outerItem!.category === 'Tailoring & Formal' ||
          outerSub.includes('blazer') ||
          outerSub.includes('suit') ||
          outerSub.includes('sport coat') ||
          outerSub.includes('topcoat'));

      const isQuarterZipOuter =
        Boolean(outerItem) &&
        !wearingOpenBlazer &&
        (outerSub.includes('quarter') || outerSub.includes('half-zip') || outerSub.includes('half zip'));

      const isNaturalOpenJacket =
        Boolean(outerItem) &&
        !wearingOpenBlazer &&
        !isQuarterZipOuter &&
        (outerItem!.category === 'Outerwear' ||
          outerSub.includes('jacket') ||
          outerSub.includes('coat') ||
          outerSub.includes('parka') ||
          outerSub.includes('puffer') ||
          outerSub.includes('fleece') ||
          outerSub.includes('rain') ||
          outerSub.includes('chore') ||
          outerSub.includes('overshirt') ||
          outerSub.includes('cardigan') ||
          outerSub.includes('vest'));

      const wearingOpenCasualJacket =
        Boolean(outerItem) &&
        !wearingOpenBlazer &&
        (layerStyleOverride === 'open' ||
          (layerStyleOverride === 'auto' && isNaturalOpenJacket && Boolean(topItem)));

      const bottomSwatch = bottomItem ? await getGarmentSwatch(bottomItem) : null;
      if (cancelled) return;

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
              const tp = sw.tileSize;
              const tx = pingPong(x - 222, tp);
              const ty = pingPong(y - 438, tp);
              const tIdx = (ty * tp + tx) * 4;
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
        for (let y = 432; y < 775; y++) {
          const x0 = y < 515 ? 235 : 215;
          const x1 = y < 515 ? 403 : 425;
          for (let x = x0; x < x1; x++) {
            const idx = (y * W + x) * 4;
            const br = bPx0[idx];
            const bg = bPx0[idx + 1];
            const bb = bPx0[idx + 2];
            if (Math.max(255 - br, 255 - bg, 255 - bb) < 25) continue;
            if ((x < 242 || x >= 398) && isSkinPixel(br, bg, bb)) continue;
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
              const tp = sw.tileSize;
              const tx = pingPong(x - 215, tp);
              const ty = pingPong(y - 432, tp);
              const tIdx = (ty * tp + tx) * 4;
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
                px[idx + 2] = bPx[idx + 2];
              }
            }
          }
        }
      }

      // Helper: check curved anatomical belt tuck boundary & 3D shirt-gathering crease
      const BX0 = 234;
      const BY0 = 384;
      const BW = beltSprite.width;
      const BH = Math.floor(beltSprite.height / 2);
      const bSpPx = beltSprite.data;

      const checkBeltTuck = (x: number, y: number): [boolean, number] => {
        if (!beltItem || wearingOpenBlazer) return [false, 1.0];
        if (x >= 236 && x <= 402) {
          if (y >= BY0 + BH) return [true, 1.0];
          if (y >= BY0 && x >= BX0 && x < BX0 + BW) {
            const tIdx = ((BH + (y - BY0)) * BW + (x - BX0)) * 4 + 3;
            const tCode = bSpPx[tIdx];
            if (tCode === 255) return [true, 1.0];
            if (tCode > 0) {
              const t = (tCode - 10) / 180;
              return [false, 1.04 - 0.19 * Math.pow(Math.max(0, t), 1.8)];
            }
          }
        }
        return [false, 1.0];
      };

      // Helper: classify any `topItem` accurately into short-sleeve vs long-sleeve and crewneck vs collared!
      const classifyTopSilhouette = (it: ClosetItem) => {
        const sub = `${it.subcategory} ${it.name}`.toLowerCase();
        const subOnly = it.subcategory.toLowerCase();
        const explicitShort =
          (sub.includes('short-sleeve') || sub.includes('short sleeve')) &&
          !sub.includes('long-sleeve') &&
          !sub.includes('long sleeve');
        const explicitLong =
          !explicitShort &&
          (sub.includes('long-sleeve') ||
            sub.includes('long sleeve') ||
            sub.includes('henley') ||
            sub.includes('hoodie') ||
            sub.includes('hooded') ||
            sub.includes('sweatshirt') ||
            sub.includes('flannel') ||
            sub.includes('oxford') ||
            sub.includes('dress shirt') ||
            sub.includes('button-down') ||
            sub.includes('casual shirt') ||
            sub.includes('linen') ||
            sub.includes('chambray'));
        const isPolo = sub.includes('polo');
        const isTeeLike =
          sub.includes('t-shirt') ||
          sub.includes('tee') ||
          sub.includes('henley') ||
          sub.includes('hoodie');
        const longSleeve = explicitLong || (!explicitShort && !isTeeLike && !isPolo);
        const crewneckLongSleeve =
          longSleeve && isTeeLike && !(subOnly.includes('shirt') && !subOnly.includes('t-shirt'));
        const hasCollar =
          isPolo || !isTeeLike || (subOnly.includes('shirt') && !subOnly.includes('t-shirt'));
        return { longSleeve, crewneckLongSleeve, hasCollar, isPolo, isTeeLike };
      };

      // 3. MULTI-LAYER UPPER BODY (Underlayer Shirt/Polo/Tee + Outer Jacket/Blazer/Quarter-Zip/Sweater)
      let isLongSleeve = false;
      let longSleeveTpl: ImageData | null = null;
      let longSleeveRgb: [number, number, number] | null = null;
      let longSleeveRef = 200;
      let isHeroLongSleeve = false;

      const topRenderedCopy =
        topItem && outerItem && !wearingOpenBlazer ? new Uint8ClampedArray(W * H * 4) : null;
      const topMask =
        topItem && outerItem && !wearingOpenBlazer ? new Uint8Array(W * H) : null;

      // Clear bare arms from `base_000_nat` whenever the outermost worn garment is long-sleeved!
      const topSil = topItem ? classifyTopSilhouette(topItem) : null;
      const willHaveLongSleeves = outerItem
        ? !outerSub.includes('vest') || Boolean(topSil?.longSleeve)
        : Boolean(topSil?.longSleeve);
      if (willHaveLongSleeves) {
        const qPx0 = qncData.data;
        for (let y = 192; y < 447; y++) {
          for (let x = 148; x < 492; x++) {
            const idx = (y * W + x) * 4;
            if (x < 248 || x > 391) {
              px[idx] = 255;
              px[idx + 1] = 255;
              px[idx + 2] = 255;
            } else if (y >= 285 && (x < 252 || x > 387)) {
              const qd = Math.max(255 - qPx0[idx], 255 - qPx0[idx + 1], 255 - qPx0[idx + 2]);
              if (qd < 20) {
                px[idx] = 255;
                px[idx + 1] = 255;
                px[idx + 2] = 255;
              }
            }
          }
        }
      }

      // 3A. Render `topItem` (Underlayer: Shirt, Polo, Tee, Long-Sleeve Tee, Henley, or Graphic Tee) first!
      if (topItem && topSil && !wearingOpenBlazer) {
        const topHeroUrl = !outerItem ? HERO_UPPER_URLS[topItem.id] : undefined;
        if (!outerItem) {
          isLongSleeve = topSil.longSleeve;
        }

        if (topHeroUrl) {
          const heroData = await getTemplateImageData(topHeroUrl, W, H);
          if (cancelled) return;
          const hPx = heroData.data;
          isHeroLongSleeve = isLongSleeve;
          longSleeveTpl = heroData;
          const maxHeroY = topItem.id === 'drive-8763' ? 435 : 439;
          for (let y = 158; y < maxHeroY; y++) {
            for (let x = 148; x < 492; x++) {
              const [skipTuck, bMul] = checkBeltTuck(x, y);
              if (skipTuck) continue;
              if (watchItem && isLongSleeve && x >= 402 && y > 434) continue;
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
                topItem.id === 'drive-8763'
              ) {
                continue;
              }
              px[idx] = Math.min(255, Math.round(r * bMul));
              px[idx + 1] = Math.min(255, Math.round(g * bMul));
              px[idx + 2] = Math.min(255, Math.round(b * bMul));
            }
          }
        } else {
          const swTop = await getGarmentSwatch(topItem);
          if (cancelled) return;
          const qPx = qncData.data;
          const bBasePx = baseData.data;

          if (!outerItem && topSil.longSleeve) {
            // STANDALONE LONG-SLEEVE SHIRT / LONG-SLEEVE TEE / HENLEY / LONG-SLEEVE POLO
            const isCrewLs = topSil.crewneckLongSleeve;
            const tplData = isCrewLs ? qncData : oxfData;
            const refLuma = isCrewLs ? 108 : 224;
            const maxUpperY = isCrewLs ? 454 : 465;
            const tPx = tplData.data;

            longSleeveTpl = tplData;
            longSleeveRgb = swTop.rgb;
            longSleeveRef = refLuma;

            for (let y = 156; y < maxUpperY; y++) {
              for (let x = 148; x < 492; x++) {
                const [skipTuck, bMul] = checkBeltTuck(x, y);
                if (skipTuck) continue;
                if (watchItem && x >= 402 && y > 434) continue;

                const idx = (y * W + x) * 4;
                const r = tPx[idx];
                const g = tPx[idx + 1];
                const b = tPx[idx + 2];
                const diff = Math.max(255 - r, 255 - g, 255 - b);
                if (diff < 10) {
                  if (y < 195 && x >= 270 && x <= 368) {
                    px[idx] = 255;
                    px[idx + 1] = 255;
                    px[idx + 2] = 255;
                  }
                  continue;
                }

                const inNeck = y < 232 && x >= 274 && x <= 364;
                const inNeckV = y < 190 && x >= 303 && x <= 334;
                const inHands = y >= 444 && (x < 238 || x > 398);
                if (
                  (inNeck && (isSkinPixel(r, g, b) || (inNeckV && r - b >= 16))) ||
                  (inHands && isSkinPixel(r, g, b))
                ) {
                  px[idx] = r;
                  px[idx + 1] = g;
                  px[idx + 2] = b;
                  continue;
                }
                if (inHands && r - b >= 18) {
                  px[idx] = bBasePx[idx];
                  px[idx + 1] = bBasePx[idx + 1];
                  px[idx + 2] = bBasePx[idx + 2];
                  continue;
                }

                const luma = 0.299 * r + 0.587 * g + 0.114 * b;
                if (isCrewLs) {
                  if (y >= 434 && x >= 236 && x <= 401 && r - b >= 14) continue;
                  if (y >= 438 && x >= 236 && x <= 401) continue;
                } else {
                  const qd = Math.max(255 - qPx[idx], 255 - qPx[idx + 1], 255 - qPx[idx + 2]);
                  if (
                    y >= 285 &&
                    y <= 448 &&
                    ((x >= 230 && x <= 251) || (x >= 388 && x <= 409)) &&
                    qd < 20 &&
                    luma >= 218 &&
                    Math.abs(r - b) <= 6
                  ) {
                    px[idx] = 255;
                    px[idx + 1] = 255;
                    px[idx + 2] = 255;
                    continue;
                  }
                  if (y > 430 && x >= 234 && x <= 410 && luma < 158) continue;
                  if (y >= 448 && (x < 238 || x > 398)) continue;
                }

                const shade =
                  (isCrewLs
                    ? Math.max(0.42, Math.min(1.32, luma / refLuma))
                    : Math.max(0.42, Math.min(1.18, luma / refLuma))) * bMul;
                let tr = swTop.rgb[0];
                let tg = swTop.rgb[1];
                let tb = swTop.rgb[2];

                if (swTop.isGraphic && swTop.chest) {
                  [tr, tg, tb] = blendChestGraphic(tr, tg, tb, swTop, x, y);
                } else if (swTop.hasPattern && swTop.tile) {
                  const tp = swTop.tileSize;
                  const tx = pingPong(x - 200, tp);
                  const ty = pingPong(y - 165, tp);
                  const tIdx = (ty * tp + tx) * 4;
                  tr = swTop.tile.data[tIdx];
                  tg = swTop.tile.data[tIdx + 1];
                  tb = swTop.tile.data[tIdx + 2];
                }

                const lift = isCrewLs ? (shade - 0.96) * 10 : (shade - 0.94) * 14;
                let nr = Math.max(0, Math.min(255, Math.round(tr * shade + lift)));
                let ng = Math.max(0, Math.min(255, Math.round(tg * shade + lift)));
                let nb = Math.max(0, Math.min(255, Math.round(tb * shade + lift)));

                const edgeAlpha = Math.min(1, (diff - 8) / 18);
                if (edgeAlpha < 0.999 && (x < 235 || x > 403 || y < 195)) {
                  nr = Math.round(px[idx] * (1 - edgeAlpha) + nr * edgeAlpha);
                  ng = Math.round(px[idx + 1] * (1 - edgeAlpha) + ng * edgeAlpha);
                  nb = Math.round(px[idx + 2] * (1 - edgeAlpha) + nb * edgeAlpha);
                }

                px[idx] = nr;
                px[idx + 1] = ng;
                px[idx + 2] = nb;
              }
            }
          } else {
            // SHORT-SLEEVE TEE / SHORT-SLEEVE POLO / SHORT-SLEEVE BUTTON-DOWN OR LAYERED UNDER-SHIRT
            const useCollaredTpl = outerItem
              ? topSil.hasCollar
              : topSil.hasCollar;
            const tplData = outerItem
              ? useCollaredTpl
                ? oxfData
                : baseData
              : useCollaredTpl
                ? polData
                : baseData;
            const refLuma = tplData === oxfData ? 226 : 204;
            const maxUpperY =
              outerItem && !wearingOpenCasualJacket ? 435 : useCollaredTpl ? 436 : 439;
            const tPx = tplData.data;

            for (let y = 156; y < maxUpperY; y++) {
              let torsoL = 148;
              let torsoR = 491;
              if (!outerItem && y >= 278) {
                let tl = 319;
                while (tl > 232) {
                  const sIdx = (y * W + tl) * 4;
                  const rr = tPx[sIdx];
                  const gg = tPx[sIdx + 1];
                  const bb = tPx[sIdx + 2];
                  if (
                    Math.max(255 - rr, 255 - gg, 255 - bb) < 20 ||
                    isSkinPixel(rr, gg, bb) ||
                    (y <= 292 && !useCollaredTpl && rr - bb >= 16)
                  ) {
                    break;
                  }
                  tl--;
                }
                let trB = 319;
                while (trB < 406) {
                  const sIdx = (y * W + trB) * 4;
                  const rr = tPx[sIdx];
                  const gg = tPx[sIdx + 1];
                  const bb = tPx[sIdx + 2];
                  if (
                    Math.max(255 - rr, 255 - gg, 255 - bb) < 20 ||
                    isSkinPixel(rr, gg, bb) ||
                    (y <= 292 && !useCollaredTpl && rr - bb >= 16)
                  ) {
                    break;
                  }
                  trB++;
                }
                torsoL = tl + 1;
                torsoR = trB - 1;
              }

              for (let x = torsoL; x <= torsoR; x++) {
                const [skipTuck, bMul] = checkBeltTuck(x, y);
                if (skipTuck) continue;

                // When layered under an outer sweater/jacket, keep under-shirt strictly within outer torso silhouette!
                if (outerItem) {
                  if (y < 186 && (x < 280 || x > 356)) continue;
                  if (y >= 186) {
                    if (x < 242 || x > 395) continue;
                    const qIdx = (y * W + x) * 4;
                    if (Math.max(255 - qPx[qIdx], 255 - qPx[qIdx + 1], 255 - qPx[qIdx + 2]) < 25) {
                      continue;
                    }
                  }
                }

                if (
                  !useCollaredTpl &&
                  y < 186 &&
                  ((x - 318) / 25) ** 2 + ((y - 168) / 18) ** 2 <= 1
                ) {
                  continue;
                }

                const idx = (y * W + x) * 4;
                const r = tPx[idx];
                const g = tPx[idx + 1];
                const b = tPx[idx + 2];
                const diff = Math.max(255 - r, 255 - g, 255 - b);
                if (diff < (tplData === oxfData ? 12 : 20)) continue;

                if (y < 232 && x >= 280 && x <= 356 && isSkinPixel(r, g, b)) {
                  px[idx] = r;
                  px[idx + 1] = g;
                  px[idx + 2] = b;
                  continue;
                }

                let sleeveSkinBlend = 0;
                if (!outerItem && y >= 256 && y <= 292 && (x < 252 || x > 386)) {
                  if (isSkinPixel(r, g, b)) {
                    px[idx] = r;
                    px[idx + 1] = g;
                    px[idx + 2] = b;
                    continue;
                  }
                  if (!useCollaredTpl && r - b >= 12) {
                    sleeveSkinBlend = Math.min(1, (r - b - 12) / 10);
                    if (sleeveSkinBlend >= 0.99) {
                      px[idx] = r;
                      px[idx + 1] = g;
                      px[idx + 2] = b;
                      continue;
                    }
                  }
                } else if (!outerItem && useCollaredTpl && (x < 236 || x > 400) && isSkinPixel(r, g, b)) {
                  px[idx] = r;
                  px[idx + 1] = g;
                  px[idx + 2] = b;
                  continue;
                }

                const luma = 0.299 * r + 0.587 * g + 0.114 * b;
                if (y > 430 && x >= 234 && x <= 410 && luma < 155) continue;

                const shade = Math.max(0.38, Math.min(1.22, luma / refLuma)) * bMul;
                let tr = swTop.rgb[0];
                let tg = swTop.rgb[1];
                let tb = swTop.rgb[2];

                if (swTop.isGraphic && swTop.chest) {
                  [tr, tg, tb] = blendChestGraphic(tr, tg, tb, swTop, x, y);
                } else if (swTop.hasPattern && swTop.tile) {
                  const tp = swTop.tileSize;
                  const tx = pingPong(x - 200, tp);
                  const ty = pingPong(y - 165, tp);
                  const tIdx = (ty * tp + tx) * 4;
                  tr = swTop.tile.data[tIdx];
                  tg = swTop.tile.data[tIdx + 1];
                  tb = swTop.tile.data[tIdx + 2];
                }

                const lift = (shade - 0.92) * 16;
                let nr = Math.max(0, Math.min(255, Math.round(tr * shade + lift)));
                let ng = Math.max(0, Math.min(255, Math.round(tg * shade + lift)));
                let nb = Math.max(0, Math.min(255, Math.round(tb * shade + lift)));

                if (sleeveSkinBlend > 0) {
                  nr = Math.round(nr * (1 - sleeveSkinBlend) + r * sleeveSkinBlend);
                  ng = Math.round(ng * (1 - sleeveSkinBlend) + g * sleeveSkinBlend);
                  nb = Math.round(nb * (1 - sleeveSkinBlend) + b * sleeveSkinBlend);
                }

                px[idx] = nr;
                px[idx + 1] = ng;
                px[idx + 2] = nb;
                if (topRenderedCopy && topMask) {
                  topRenderedCopy[idx] = nr;
                  topRenderedCopy[idx + 1] = ng;
                  topRenderedCopy[idx + 2] = nb;
                  topMask[y * W + x] = 1;
                }
              }
            }
          }
        }
      }

      // 3B. Render `outerItem` (Jacket, Blazer, Coat, Quarter-Zip, Crewneck Sweater, or Hoodie) over `topItem`!
      if (outerItem) {
        isLongSleeve = !outerSub.includes('vest');

        if (wearingOpenBlazer) {
          const swOuter = await getGarmentSwatch(outerItem);
          const swInner = topItem ? await getGarmentSwatch(topItem) : null;
          if (cancelled) return;
          isHeroLongSleeve = outerItem.id === 'drive-8877';
          longSleeveTpl = blzData;
          longSleeveRgb = swOuter.rgb;
          longSleeveRef = 86;
          const bzPx = blzData.data;

          for (let y = 158; y < 484; y++) {
            for (let x = 148; x < 492; x++) {
              if (watchItem && x >= 402 && y > 434) continue;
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
              if (y >= 413) {
                const gapHalf = 18 + Math.max(0, y - 413) * 0.48;
                if (x >= 319 - gapHalf && x <= 319 + gapHalf && r < 86 && Math.abs(r - b) < 12) {
                  if (bottomSwatch) {
                    const gLuma = 0.299 * r + 0.587 * g + 0.114 * b;
                    const gShade = Math.max(0.36, Math.min(1.25, gLuma / 52));
                    px[idx] = Math.min(255, Math.round(bottomSwatch.rgb[0] * gShade));
                    px[idx + 1] = Math.min(255, Math.round(bottomSwatch.rgb[1] * gShade));
                    px[idx + 2] = Math.min(255, Math.round(bottomSwatch.rgb[2] * gShade));
                  } else {
                    px[idx] = r;
                    px[idx + 1] = g;
                    px[idx + 2] = b;
                  }
                  continue;
                }
                if (y > 472 && x >= 242 && x <= 396 && r < 82) continue;
              }

              const luma = 0.299 * r + 0.587 * g + 0.114 * b;
              const sampleInnerRgb = (xx: number, yy: number): [number, number, number] => {
                if (!swInner) return [190, 212, 238];
                if (swInner.isGraphic && swInner.chest) {
                  return blendChestGraphic(swInner.rgb[0], swInner.rgb[1], swInner.rgb[2], swInner, xx, yy);
                }
                if (swInner.hasPattern && swInner.tile) {
                  const tp = swInner.tileSize;
                  const tx = pingPong(xx - 200, tp);
                  const ty = pingPong(yy - 165, tp);
                  const tIdx = (ty * tp + tx) * 4;
                  return [
                    swInner.tile.data[tIdx],
                    swInner.tile.data[tIdx + 1],
                    swInner.tile.data[tIdx + 2],
                  ];
                }
                return swInner.rgb;
              };

              const inTieBox =
                x >= 299 &&
                x <= 338 &&
                y >= 172 &&
                y <= 403 &&
                (b - r >= 10 || luma > 210 || (y >= 365 && x >= 299 && x <= 338) || (luma < 68 && b >= r));
              if (inTieBox) {
                if (neckwearItem || outerItem.id !== 'drive-8877') {
                  const bs = sampleInnerRgb(x, y);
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
              if (b - r >= 12 && luma > 115 && x > 275 && x < 365 && y < 405) {
                if (swInner) {
                  const sShade = Math.max(0.45, Math.min(1.18, luma / 192));
                  const bs = sampleInnerRgb(x, y);
                  px[idx] = Math.min(255, Math.round(bs[0] * sShade));
                  px[idx + 1] = Math.min(255, Math.round(bs[1] * sShade));
                  px[idx + 2] = Math.min(255, Math.round(bs[2] * sShade));
                } else {
                  px[idx] = r;
                  px[idx + 1] = g;
                  px[idx + 2] = b;
                }
                continue;
              }
              if (outerItem.id === 'drive-8877') {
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
          const outerHeroUrl = !wearingOpenCasualJacket ? HERO_UPPER_URLS[outerItem.id] : undefined;
          const swOuter = await getGarmentSwatch(outerItem);
          const heroTpl = outerHeroUrl ? await getTemplateImageData(outerHeroUrl, W, H) : null;
          if (cancelled) return;

          const srcData = heroTpl ?? qncData;
          const sPx = srcData.data;
          isHeroLongSleeve = Boolean(heroTpl);
          longSleeveTpl = srcData;
          longSleeveRgb = swOuter.rgb;
          longSleeveRef = 106;

          const maxOuterY = heroTpl ? 439 : 452;
          const isVest = outerSub.includes('vest');

          for (let y = 158; y < maxOuterY; y++) {
            for (let x = 148; x < 492; x++) {
              if (isVest && (x < 242 || x > 395)) continue;
              if (watchItem && isLongSleeve && x >= 402 && y > 434) continue;

              let bMul = 1.0;
              if (!wearingOpenCasualJacket) {
                const [skipTuck, m] = checkBeltTuck(x, y);
                if (skipTuck) continue;
                bMul = m;
              }

              const dxCenter = Math.abs(x - 318.5);
              const idx = (y * W + x) * 4;

              // 1) Open Full-Zip Jacket / Coat / Parka / Fleece / Cardigan / Vest: show `topItem` down the open center front!
              if (wearingOpenCasualJacket && topItem) {
                const openHalf = y < 192 ? 26.0 - (y - 158) * 0.14 : 21.2 + (y - 192) * 0.028;
                if (dxCenter < openHalf) {
                  const edgeDist = openHalf - dxCenter;
                  if (edgeDist < 4.5 && x >= 236 && x <= 402) {
                    const shFactor = 0.8 + 0.2 * (edgeDist / 4.5);
                    px[idx] = Math.round(px[idx] * shFactor);
                    px[idx + 1] = Math.round(px[idx + 1] * shFactor);
                    px[idx + 2] = Math.round(px[idx + 2] * shFactor);
                  }
                  continue;
                }
              }

              // 2) Quarter-Zip Pullover: leave V-placket open showing `topItem` collar & chest V-wedge!
              if (isQuarterZipOuter && topItem && layerStyleOverride !== 'closed' && y <= 236) {
                const vHalf = Math.max(0.8, (236 - y) * 0.34);
                if (dxCenter < vHalf) {
                  const edgeDist = vHalf - dxCenter;
                  if (edgeDist < 3.0) {
                    const shFactor = 0.82 + 0.18 * (edgeDist / 3.0);
                    px[idx] = Math.round(px[idx] * shFactor);
                    px[idx + 1] = Math.round(px[idx + 1] * shFactor);
                    px[idx + 2] = Math.round(px[idx + 2] * shFactor);
                  }
                  continue;
                }
              }

              // 3) Pullover Crewneck / Fair Isle / Cashmere / Hoodie over `topItem`: keep neckline opening clear for under-shirt!
              if (!wearingOpenCasualJacket && !isQuarterZipOuter && topItem && y < 189) {
                if (((x - 318) / 26.5) ** 2 + ((y - 166) / 19) ** 2 <= 1) continue;
              }

              const r = sPx[idx];
              const g = sPx[idx + 1];
              const b = sPx[idx + 2];
              if (Math.max(255 - r, 255 - g, 255 - b) < 20) continue;

              const inSkinRegion = (y < 232 && x >= 280 && x <= 356) || x < 236 || x > 400;
              if (inSkinRegion && isSkinPixel(r, g, b)) {
                px[idx] = r;
                px[idx + 1] = g;
                px[idx + 2] = b;
                continue;
              }

              if (!heroTpl && y >= 434 && x >= 236 && x <= 401 && r - b >= 14 && !wearingOpenCasualJacket) {
                continue;
              }
              if (y > 438 && x >= 234 && x <= 410 && !wearingOpenCasualJacket) continue;

              let nr: number;
              let ng: number;
              let nb: number;

              if (heroTpl) {
                if (
                  y > 428 &&
                  x >= 236 &&
                  x <= 406 &&
                  0.299 * r + 0.587 * g + 0.114 * b < 85 &&
                  (outerItem.id === 'drive-9109' || outerItem.id === 'drive-9110')
                ) {
                  continue;
                }
                nr = Math.min(255, Math.round(r * bMul));
                ng = Math.min(255, Math.round(g * bMul));
                nb = Math.min(255, Math.round(b * bMul));
              } else {
                const luma = 0.299 * r + 0.587 * g + 0.114 * b;
                const shade = Math.max(0.38, Math.min(1.22, luma / 106)) * bMul;
                let tr = swOuter.rgb[0];
                let tg = swOuter.rgb[1];
                let tb = swOuter.rgb[2];
                if (swOuter.hasPattern && swOuter.tile) {
                  const tp = swOuter.tileSize;
                  const tx = pingPong(x - 200, tp);
                  const ty = pingPong(y - 165, tp);
                  const tIdx = (ty * tp + tx) * 4;
                  tr = swOuter.tile.data[tIdx];
                  tg = swOuter.tile.data[tIdx + 1];
                  tb = swOuter.tile.data[tIdx + 2];
                }
                const lift = (shade - 0.92) * 16;
                nr = Math.max(0, Math.min(255, Math.round(tr * shade + lift)));
                ng = Math.max(0, Math.min(255, Math.round(tg * shade + lift)));
                nb = Math.max(0, Math.min(255, Math.round(tb * shade + lift)));
              }

              // 3D folded placket highlight & brushed-metal zipper track on Open Jackets & Quarter-Zips!
              if (wearingOpenCasualJacket && topItem) {
                const openHalf = y < 192 ? 26.0 - (y - 158) * 0.14 : 21.2 + (y - 192) * 0.028;
                const placketDist = dxCenter - openHalf;
                if (placketDist >= 0 && placketDist <= 1.4 && y >= 182) {
                  const zMod = y % 3 === 0 ? 185 : 132;
                  nr = Math.round(nr * 0.45 + zMod * 0.55);
                  ng = Math.round(ng * 0.45 + zMod * 0.55);
                  nb = Math.round(nb * 0.45 + zMod * 0.55);
                } else if (placketDist > 1.4 && placketDist <= 4.8) {
                  const bevel = placketDist < 3.4 ? 1.12 : 0.84;
                  nr = Math.min(255, Math.round(nr * bevel));
                  ng = Math.min(255, Math.round(ng * bevel));
                  nb = Math.min(255, Math.round(nb * bevel));
                }
              } else if (isQuarterZipOuter && y <= 238) {
                const vHalf =
                  topItem && layerStyleOverride !== 'closed' ? Math.max(0, (236 - y) * 0.34) : 0;
                const placketDist = dxCenter - vHalf;
                if (placketDist >= 0 && placketDist <= 1.5 && y >= 174) {
                  const zMod = y % 3 === 0 ? 190 : 135;
                  nr = Math.round(nr * 0.4 + zMod * 0.6);
                  ng = Math.round(ng * 0.4 + zMod * 0.6);
                  nb = Math.round(nb * 0.4 + zMod * 0.6);
                } else if (placketDist > 1.5 && placketDist <= 4.5 && y >= 170) {
                  const bevel = placketDist < 3.2 ? 1.14 : 0.84;
                  nr = Math.min(255, Math.round(nr * bevel));
                  ng = Math.min(255, Math.round(ng * bevel));
                  nb = Math.min(255, Math.round(nb * bevel));
                }
              }

              px[idx] = nr;
              px[idx + 1] = ng;
              px[idx + 2] = nb;
            }
          }

          // 4) Collared Shirt / Polo Collar Points & Wrist Cuff Peek over Pullover Sweaters / Quarter-Zips!
          if (topItem && topSil && topRenderedCopy && topMask && !wearingOpenCasualJacket) {
            if (topSil.hasCollar) {
              const oxPx = oxfData.data;
              for (let cy = 156; cy < 193; cy++) {
                for (let cx = 283; cx < 354; cx++) {
                  if (!topMask[cy * W + cx]) continue;
                  if (((cx - 318) / 32) ** 2 + ((cy - 171) / 19.5) ** 2 > 1) continue;
                  const oIdx = (cy * W + cx) * 4;
                  if (isSkinPixel(oxPx[oIdx], oxPx[oIdx + 1], oxPx[oIdx + 2])) continue;
                  if (cy > 178 && (cx < 291 || cx > 345)) continue;
                  px[oIdx] = topRenderedCopy[oIdx];
                  px[oIdx + 1] = topRenderedCopy[oIdx + 1];
                  px[oIdx + 2] = topRenderedCopy[oIdx + 2];
                  if (cy >= 184 && cy + 2 < H && !isQuarterZipOuter) {
                    const sIdx = ((cy + 2) * W + cx) * 4;
                    px[sIdx] = Math.round(px[sIdx] * 0.86);
                    px[sIdx + 1] = Math.round(px[sIdx + 1] * 0.86);
                    px[sIdx + 2] = Math.round(px[sIdx + 2] * 0.86);
                  }
                }
              }
            }

            if (topSil.longSleeve && topSil.hasCollar && !isVest) {
              const swTop = await getGarmentSwatch(topItem);
              if (cancelled) return;
              const oxPx = oxfData.data;
              for (let wy = 439; wy < 445; wy++) {
                for (let wx = 196; wx < 442; wx++) {
                  if (wx >= 232 && wx < 406) continue;
                  if (watchItem && wx >= 402) continue;
                  const oIdx = (wy * W + wx) * 4;
                  const or0 = oxPx[oIdx];
                  const og0 = oxPx[oIdx + 1];
                  const ob0 = oxPx[oIdx + 2];
                  if (
                    Math.max(255 - or0, 255 - og0, 255 - ob0) > 12 &&
                    !isSkinPixel(or0, og0, ob0)
                  ) {
                    const sh = Math.max(
                      0.5,
                      Math.min(1.18, (0.299 * or0 + 0.587 * og0 + 0.114 * ob0) / 224),
                    );
                    px[oIdx] = Math.min(255, Math.round(swTop.rgb[0] * sh));
                    px[oIdx + 1] = Math.min(255, Math.round(swTop.rgb[1] * sh));
                    px[oIdx + 2] = Math.min(255, Math.round(swTop.rgb[2] * sh));
                  }
                }
              }
            }
          }
        }
      }

      // Restore clean bare wrist below y=434 when wearing a watch/bracelet with ANY long-sleeve garment!
      const bPx = baseData.data;
      if (watchItem && isLongSleeve) {
        for (let gy = 435; gy < 464; gy++) {
          for (let gx = 402; gx < 448; gx++) {
            const idx = (gy * W + gx) * 4;
            px[idx] = bPx[idx];
            px[idx + 1] = bPx[idx + 1];
            px[idx + 2] = bPx[idx + 2];
          }
        }
      }

      // 4. RESTORE EXACT ROBBIE FOREGROUND HEAD & BEARD (y=40..160)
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

      // 5. PHOTOREALISTIC 3D STUDIO BELT, WATCH/BRACELET & EYEWEAR SPRITES (Pixel-Level Compositing)
      // 5a. Studio Belt (`acc_belt.png`: curved anatomical waist + 3D trouser-matched belt loops + silver buckle)
      if (beltItem) {
        if (!wearingOpenBlazer && !wearingOpenCasualJacket) {
          for (let gy = 388; gy < 438; gy++) {
            for (let gx = 235; gx < 404; gx++) {
              if (gx >= 250 && gx < 389) continue;
              const idx = (gy * W + gx) * 4;
              if (!isSkinPixel(bPx[idx], bPx[idx + 1], bPx[idx + 2])) {
                px[idx] = 255;
                px[idx + 1] = 255;
                px[idx + 2] = 255;
              }
            }
          }
        }

        const strapRgb = hexToRgb(beltItem.colorHex);
        const beltTxt = `${beltItem.subcategory} ${beltItem.name} ${beltItem.material}`.toLowerCase();
        const isWovenBelt = beltTxt.includes('woven') || beltTxt.includes('braid');

        for (let dy = 0; dy < BH; dy++) {
          const gy = BY0 + dy;
          for (let dx = 0; dx < BW; dx++) {
            const gx = BX0 + dx;
            const sIdx = (dy * BW + dx) * 4;
            let a = bSpPx[sIdx + 3] / 255;
            if (a < 0.01) continue;

            if (wearingOpenBlazer) {
              if (gy > 420) continue;
              const distGap = Math.min(gx - 297, 340 - gx);
              if (distGap <= 0) continue;
              a *= Math.min(1, distGap / 3);
            } else if (wearingOpenCasualJacket && topItem) {
              if (gy <= 441) {
                const openHalf = 21.2 + (gy - 192) * 0.028;
                const distGap = openHalf - Math.abs(gx - 318.5);
                if (distGap <= -2) continue;
                a *= Math.max(0, Math.min(1, (distGap + 2) / 3));
              }
            }

            const sr = bSpPx[sIdx];
            const sg = bSpPx[sIdx + 1];
            const sb = bSpPx[sIdx + 2];
            const mIdx = ((BH + dy) * BW + dx) * 4;
            const mr = bSpPx[mIdx] / 255;
            const mg = bSpPx[mIdx + 1] / 255;
            const mb = bSpPx[mIdx + 2] / 255;
            const sluma = 0.299 * sr + 0.587 * sg + 0.114 * sb;

            let strapSh = Math.max(0.32, Math.min(1.38, sluma / 106));
            if (isWovenBelt) {
              const weave = Math.sin((gx + gy) * 1.35) * Math.sin((gx - gy) * 1.35);
              strapSh *= 1 + 0.12 * weave;
            }
            const spec = !isWovenBelt ? Math.max(0, (sluma - 135) * 0.45) : 0;
            const rSt = Math.min(255, strapRgb[0] * strapSh + spec);
            const gSt = Math.min(255, strapRgb[1] * strapSh + spec);
            const bSt = Math.min(255, strapRgb[2] * strapSh + spec);

            let rTr = sr;
            let gTr = sg;
            let bTr = sb;
            if (bottomSwatch) {
              const trRef = wearingShorts ? 104 : 108;
              const trSh = Math.max(0.34, Math.min(1.26, sluma / trRef));
              let baseTrR = bottomSwatch.rgb[0];
              let baseTrG = bottomSwatch.rgb[1];
              let baseTrB = bottomSwatch.rgb[2];
              if (bottomSwatch.hasPattern && bottomSwatch.tile) {
                const tp = bottomSwatch.tileSize;
                const tx = pingPong(gx - 215, tp);
                const ty = pingPong(gy - 384, tp);
                const tIdx = (ty * tp + tx) * 4;
                baseTrR = bottomSwatch.tile.data[tIdx];
                baseTrG = bottomSwatch.tile.data[tIdx + 1];
                baseTrB = bottomSwatch.tile.data[tIdx + 2];
              }
              rTr = Math.min(255, baseTrR * trSh);
              gTr = Math.min(255, baseTrG * trSh);
              bTr = Math.min(255, baseTrB * trSh);
            }

            const wSum = Math.max(1e-4, mr + mg + mb);
            const fr = (mr * rSt + mg * rTr + mb * sr) / wSum;
            const fg = (mr * gSt + mg * gTr + mb * sg) / wSum;
            const fb = (mr * bSt + mg * bTr + mb * sb) / wSum;

            const dIdx = (gy * W + gx) * 4;
            px[dIdx] = Math.round(px[dIdx] * (1 - a) + fr * a);
            px[dIdx + 1] = Math.round(px[dIdx + 1] * (1 - a) + fg * a);
            px[dIdx + 2] = Math.round(px[dIdx + 2] * (1 - a) + fb * a);
          }
        }
      }

      // 5b. Studio Watch / Bracelet (`acc_watch.png` & `acc_bracelet.png` + realistic long-sleeve cuff overlap)
      if (watchItem) {
        const wSub = `${watchItem.subcategory} ${watchItem.name}`.toLowerCase();
        const isBracelet =
          wSub.includes('bracelet') ||
          wSub.includes('cuff') ||
          wSub.includes('shackle') ||
          wSub.includes('rope');
        const sp = isBracelet ? bracSprite : watchSprite;
        const spPx = sp.data;
        const WX0 = 400;
        const WY0 = isBracelet ? 420 : 414;
        const WWp = sp.width;
        const WHp = Math.floor(sp.height / 2);
        const shiftY = isLongSleeve ? 6 : 0;
        const bandRgb = hexToRgb(watchItem.colorHex);
        const isGreenDial = wSub.includes('green');
        const isBlackCase = wSub.includes('black case');

        for (let dy = 0; dy < WHp; dy++) {
          const gy = WY0 + dy + shiftY;
          if (gy >= H) continue;
          for (let dx = 0; dx < WWp; dx++) {
            const gx = WX0 + dx;
            if (gx >= W) continue;
            const sIdx = (dy * WWp + dx) * 4;
            const a = spPx[sIdx + 3] / 255;
            if (a < 0.01) continue;

            const sr = spPx[sIdx];
            const sg = spPx[sIdx + 1];
            const sb = spPx[sIdx + 2];
            const mIdx = ((WHp + dy) * WWp + dx) * 4;
            const mr = spPx[mIdx] / 255;
            const mg = spPx[mIdx + 1] / 255;
            const mb = spPx[mIdx + 2] / 255;
            const sluma = 0.299 * sr + 0.587 * sg + 0.114 * sb;

            let fr: number;
            let fg: number;
            let fb: number;

            if (isBracelet) {
              const cordSh = Math.max(0.32, Math.min(1.45, sluma / 62));
              const rC = Math.min(255, bandRgb[0] * cordSh);
              const gC = Math.min(255, bandRgb[1] * cordSh);
              const bC = Math.min(255, bandRgb[2] * cordSh);
              const wSum = Math.max(1e-4, mr + mb);
              fr = (mr * rC + mb * sr) / wSum;
              fg = (mr * gC + mb * sg) / wSum;
              fb = (mr * bC + mb * sb) / wSum;
            } else {
              const stSh = Math.max(0.34, Math.min(1.38, sluma / 88));
              const rS = Math.min(255, bandRgb[0] * stSh);
              const gS = Math.min(255, bandRgb[1] * stSh);
              const bS = Math.min(255, bandRgb[2] * stSh);

              let rD = sr;
              let gD = sg;
              let bD = sb;
              if (isGreenDial) {
                const dSh = Math.max(0.55, Math.min(1.35, sluma / 228));
                const glint = Math.max(0, (sluma - 242) * 3.2);
                rD = Math.min(255, 26 * dSh + glint);
                gD = Math.min(255, 68 * dSh + glint);
                bD = Math.min(255, 49 * dSh + glint);
              } else if (isBlackCase) {
                const dSh = Math.max(0.5, Math.min(1.35, sluma / 228));
                const glint = Math.max(0, (sluma - 243) * 3.0);
                rD = Math.min(255, 32 * dSh + glint);
                gD = Math.min(255, 35 * dSh + glint);
                bD = Math.min(255, 40 * dSh + glint);
              }

              let rM = sr;
              let gM = sg;
              let bM = sb;
              if (isBlackCase && sluma > 85) {
                const cSh = Math.max(0.28, Math.min(1.25, sluma / 185));
                rM = 44 * cSh;
                gM = 46 * cSh;
                bM = 52 * cSh;
              }

              const wSum = Math.max(1e-4, mr + mg + mb);
              fr = (mr * rS + mg * rD + mb * rM) / wSum;
              fg = (mr * gS + mg * gD + mb * gM) / wSum;
              fb = (mr * bS + mg * bD + mb * bM) / wSum;
            }

            const dIdx = (gy * W + gx) * 4;
            px[dIdx] = Math.round(px[dIdx] * (1 - a) + fr * a);
            px[dIdx + 1] = Math.round(px[dIdx + 1] * (1 - a) + fg * a);
            px[dIdx + 2] = Math.round(px[dIdx + 2] * (1 - a) + fb * a);
          }
        }

        // Long-sleeve cuff rests cleanly at the upper watch lug (y=433) with a soft 2px cuff shadow onto the watch!
        if (isLongSleeve && longSleeveTpl) {
          const cPx = longSleeveTpl.data;
          const qPxW = qncData.data;
          for (let gy = 414; gy <= 434; gy++) {
            for (let gx = 402; gx < 444; gx++) {
              const cIdx = (gy * W + gx) * 4;
              const cr = cPx[cIdx];
              const cg = cPx[cIdx + 1];
              const cb = cPx[cIdx + 2];
              if (Math.max(255 - cr, 255 - cg, 255 - cb) < 12 || isSkinPixel(cr, cg, cb)) continue;
              if (
                longSleeveTpl === oxfData &&
                gx <= 409 &&
                Math.max(255 - qPxW[cIdx], 255 - qPxW[cIdx + 1], 255 - qPxW[cIdx + 2]) < 20 &&
                cr >= 218 &&
                Math.abs(cr - cb) <= 6
              ) {
                continue;
              }
              if (gy <= 433) {
                if (isHeroLongSleeve) {
                  px[cIdx] = cr;
                  px[cIdx + 1] = cg;
                  px[cIdx + 2] = cb;
                } else if (longSleeveRgb) {
                  const luma = 0.299 * cr + 0.587 * cg + 0.114 * cb;
                  const sh = Math.max(0.38, Math.min(1.22, luma / longSleeveRef));
                  const lift = (sh - 0.92) * 16;
                  px[cIdx] = Math.max(0, Math.min(255, Math.round(longSleeveRgb[0] * sh + lift)));
                  px[cIdx + 1] = Math.max(0, Math.min(255, Math.round(longSleeveRgb[1] * sh + lift)));
                  px[cIdx + 2] = Math.max(0, Math.min(255, Math.round(longSleeveRgb[2] * sh + lift)));
                }
              } else {
                px[cIdx] = Math.round(px[cIdx] * 0.8);
                px[cIdx + 1] = Math.round(px[cIdx + 1] * 0.8);
                px[cIdx + 2] = Math.round(px[cIdx + 2] * 0.8);
                const nIdx = ((gy + 1) * W + gx) * 4;
                px[nIdx] = Math.round(px[nIdx] * 0.9);
                px[nIdx + 1] = Math.round(px[nIdx + 1] * 0.9);
                px[nIdx + 2] = Math.round(px[nIdx + 2] * 0.9);
              }
            }
          }
        }
      }

      // 5c. Studio Sunglasses & Optical Eyeglasses (`acc_sunglasses.png` & `acc_eyeglasses.png`)
      if (eyewearItem) {
        const eSub = `${eyewearItem.subcategory} ${eyewearItem.name} ${eyewearItem.color}`.toLowerCase();
        const isOptical = eSub.includes('eyeglass') || eSub.includes('optical');
        const isTortoise = eSub.includes('tortoise') || eSub.includes('amber');
        const isTranslucentGrey =
          !isOptical && (eSub.includes('translucent') || eSub.includes('grey') || eSub.includes('gray'));
        const sp = isOptical ? eyeSprite : sunSprite;
        const spPx = sp.data;
        const EX0 = 274;
        const EY0 = 78;
        const EWp = sp.width;
        const EHp = Math.floor(sp.height / 2);
        const fRgb = hexToRgb(eyewearItem.colorHex);

        for (let dy = 0; dy < EHp; dy++) {
          const gy = EY0 + dy;
          for (let dx = 0; dx < EWp; dx++) {
            const gx = EX0 + dx;
            const sIdx = (dy * EWp + dx) * 4;
            let a = spPx[sIdx + 3] / 255;
            if (a < 0.01) continue;

            const sr = spPx[sIdx];
            const sg = spPx[sIdx + 1];
            const sb = spPx[sIdx + 2];
            const mIdx = ((EHp + dy) * EWp + dx) * 4;
            const mr = spPx[mIdx] / 255;
            const mg = spPx[mIdx + 1] / 255;
            const mb = spPx[mIdx + 2] / 255;
            const sluma = 0.299 * sr + 0.587 * sg + 0.114 * sb;

            let fr: number;
            let fg: number;
            let fb: number;

            if (isOptical) {
              const fSh = Math.max(0.35, Math.min(1.55, sluma / 58));
              let tr: number;
              let tg: number;
              let tb: number;
              if (isTortoise) {
                const mottle =
                  0.5 + 0.5 * Math.sin(gx * 0.65 + gy * 0.45) * Math.cos(gx * 0.35 - gy * 0.7);
                tr = (52 + 68 * mottle) * fSh;
                tg = (30 + 38 * mottle) * fSh;
                tb = (16 + 16 * mottle) * fSh;
              } else {
                tr = fRgb[0] * fSh;
                tg = fRgb[1] * fSh;
                tb = fRgb[2] * fSh;
              }
              const spec = Math.max(0, (sluma - 105) * 0.55);
              const wSum = Math.max(1e-4, mr + mb);
              fr = (mr * Math.min(255, tr + spec) + mb * sr) / wSum;
              fg = (mr * Math.min(255, tg + spec) + mb * sg) / wSum;
              fb = (mr * Math.min(255, tb + spec) + mb * sb) / wSum;
            } else {
              const fSh = Math.max(0.35, Math.min(1.65, sluma / 46));
              const spec = Math.max(0, (sluma - 95) * 0.7);
              let rF: number;
              let gF: number;
              let bF: number;
              let rL = sr;
              let gL = sg;
              let bL = sb;

              if (isTortoise) {
                const mottle =
                  0.5 + 0.5 * Math.sin(gx * 0.58 + gy * 0.42) * Math.cos(gx * 0.32 - gy * 0.62);
                rF = Math.min(255, (48 + 74 * mottle) * fSh + spec);
                gF = Math.min(255, (27 + 42 * mottle) * fSh + spec);
                bF = Math.min(255, (14 + 16 * mottle) * fSh + spec);
                rL = Math.min(255, sr * 1.14 + 9);
                gL = Math.min(255, sg * 1.02 + 4);
                bL = Math.min(255, sb * 0.88);
              } else if (isTranslucentGrey) {
                rF = Math.min(255, 88 * fSh + spec + 14);
                gF = Math.min(255, 92 * fSh + spec + 15);
                bF = Math.min(255, 100 * fSh + spec + 18);
                a *= 1 - 0.18 * mr;
              } else {
                rF = Math.min(255, Math.max(24, fRgb[0]) * fSh + spec);
                gF = Math.min(255, Math.max(25, fRgb[1]) * fSh + spec);
                bF = Math.min(255, Math.max(28, fRgb[2]) * fSh + spec);
              }

              const wSum = Math.max(1e-4, mr + mg + mb);
              fr = (mr * rF + mg * rL + mb * sr) / wSum;
              fg = (mr * gF + mg * gL + mb * sg) / wSum;
              fb = (mr * bF + mg * bL + mb * sb) / wSum;
            }

            const dIdx = (gy * W + gx) * 4;
            px[dIdx] = Math.round(px[dIdx] * (1 - a) + fr * a);
            px[dIdx + 1] = Math.round(px[dIdx + 1] * (1 - a) + fg * a);
            px[dIdx + 2] = Math.round(px[dIdx + 2] * (1 - a) + fb * a);
          }
        }
      }

      ctx.putImageData(out, 0, 0);

      // 6. CANVAS OVERLAYS FOR POOL SLIDES, NECKWEAR & HATS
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
          const botTieY = wearingOpenBlazer || wearingOpenCasualJacket ? 396 : 382;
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
    layerStyleOverride,
    selectedSlots,
    itemsById,
    loadImage,
    getTemplateImageData,
    getNativeSpriteData,
    getGarmentSwatch,
  ]);

  const handleZoomCurrentTryOn = useCallback(() => {
    if (owner === 'robbie' && mode === 'studio') {
      const look = STUDIO_LOOKS.find((l) => l.id === activeLookId) ?? STUDIO_LOOKS[0];
      if (look.url) {
        onZoomImage({
          src: look.url,
          title: look.title,
          subtitle: look.subtitle,
        });
        return;
      }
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

  const activeWornEntries = useMemo(() => {
    const list: Array<{ slot: TryOnSlotKey; item: ClosetItem }> = [];
    for (const s of SLOT_TABS) {
      const id = selectedSlots[s.key];
      const it = id ? itemsById.get(id) : undefined;
      if (it) list.push({ slot: s.key, item: it });
    }
    return list;
  }, [selectedSlots, itemsById]);

  const compatibleGroups = useMemo(() => {
    const rawGroups = getCompatibleRecommendationsBySlot(items, selectedSlots, SLOT_TABS, palette, {
      styleId: mixerStyleFilter,
      microCategoryId: mixerMicroFilter,
      combinationStyleId: mixerComboFilter,
    });
    const q = slotSearch.trim().toLowerCase();
    return rawGroups
      .map((g) => ({
        ...g,
        matches: g.matches.filter((m) => {
          if (bestColorsOnly && !paletteMatches.has(m.item.id)) return false;
          if (!q) return true;
          return (
            m.item.name.toLowerCase().includes(q) ||
            m.item.designer.toLowerCase().includes(q) ||
            m.item.color.toLowerCase().includes(q) ||
            m.item.subcategory.toLowerCase().includes(q)
          );
        }),
      }))
      .filter((g) => g.matches.length > 0);
  }, [
    items,
    selectedSlots,
    palette,
    slotSearch,
    bestColorsOnly,
    paletteMatches,
    mixerStyleFilter,
    mixerMicroFilter,
    mixerComboFilter,
  ]);

  const totalCompatibleCount = useMemo(
    () => compatibleGroups.reduce((acc, g) => acc + g.matches.length, 0),
    [compatibleGroups],
  );

  const slotCandidates = useMemo(() => {
    const q = slotSearch.trim().toLowerCase();
    return items.filter((it) => {
      if (it.archived) return false;
      if (classifyTryOnSlot(it) !== activeSlot) return false;
      if (bestColorsOnly && !paletteMatches.has(it.id)) return false;
      if (mixerStyleFilter !== 'All' && !inferItemStyles(it).includes(mixerStyleFilter)) {
        return false;
      }
      if (mixerMicroFilter !== 'All' && !inferItemMicroCategories(it).includes(mixerMicroFilter)) {
        return false;
      }
      if (mixerComboFilter !== 'All' && !itemMatchesCombinationStyleInCloset(it, mixerComboFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        it.designer.toLowerCase().includes(q) ||
        it.color.toLowerCase().includes(q) ||
        it.subcategory.toLowerCase().includes(q)
      );
    });
  }, [
    items,
    activeSlot,
    slotSearch,
    bestColorsOnly,
    paletteMatches,
    mixerStyleFilter,
    mixerMicroFilter,
    mixerComboFilter,
  ]);

  const filteredStudioLooks = useMemo(
    () =>
      STUDIO_LOOKS.filter((look) => {
        if (studioWeatherFilter !== 'All' && look.weather !== studioWeatherFilter) return false;
        if (studioFormalityFilter !== 'All' && look.formality !== studioFormalityFilter) {
          return false;
        }
        const lookItems = Object.values(look.slots)
          .filter((id): id is string => Boolean(id))
          .map((id) => itemsById.get(id))
          .filter((x): x is ClosetItem => Boolean(x));
        if (studioStyleFilter !== 'All' && !outfitMatchesStyle(lookItems, studioStyleFilter)) {
          return false;
        }
        if (studioMicroFilter !== 'All' && !outfitMatchesMicroCategory(lookItems, studioMicroFilter)) {
          return false;
        }
        if (
          studioComboFilter !== 'All' &&
          !outfitMatchesCombinationStyle(lookItems, studioComboFilter)
        ) {
          return false;
        }
        return true;
      }),
    [
      studioWeatherFilter,
      studioFormalityFilter,
      studioStyleFilter,
      studioMicroFilter,
      studioComboFilter,
      itemsById,
    ],
  );

  const savedOutfitNames = useMemo(
    () => new Set(savedOutfits.map((o) => o.name.trim().toLowerCase())),
    [savedOutfits],
  );

  const filteredSavedOutfits = useMemo(
    () =>
      savedOutfits.filter((o) => {
        if (occasionFilter !== 'All' && (o.occasion ?? 'Weekend') !== occasionFilter) return false;
        const pieceList = Object.values(o.slots)
          .filter((id): id is string => Boolean(id))
          .map((id) => itemsById.get(id))
          .filter((it): it is ClosetItem => Boolean(it));
        if (savedStyleFilter !== 'All' && !outfitMatchesStyle(pieceList, savedStyleFilter)) {
          return false;
        }
        if (
          savedComboFilter !== 'All' &&
          !outfitMatchesCombinationStyle(pieceList, savedComboFilter)
        ) {
          return false;
        }
        return true;
      }),
    [savedOutfits, occasionFilter, savedStyleFilter, savedComboFilter, itemsById],
  );

  const handleCommitSaveOutfit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newOutfitName.trim();
    if (!trimmed) return;
    if (mode === 'studio') {
      const look = STUDIO_LOOKS.find((l) => l.id === activeLookId) ?? STUDIO_LOOKS[0];
      onSaveOutfit(trimmed, newOutfitOccasion, look.slots);
    } else {
      onSaveOutfit(trimmed, newOutfitOccasion);
    }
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
              {mode === 'mixer' && selectedSlots.top && selectedSlots.outer && (
                <button
                  type="button"
                  className="btn btn--sm"
                  style={{
                    background: layerStyleOverride === 'open' ? '#e8f0fe' : '#f8f9fa',
                    color: layerStyleOverride === 'open' ? '#1a73e8' : '#202124',
                    borderColor: layerStyleOverride === 'open' ? '#aecbfa' : '#dadce0',
                  }}
                  onClick={() =>
                    setLayerStyleOverride((prev) =>
                      prev === 'auto' ? 'open' : prev === 'open' ? 'closed' : 'auto',
                    )
                  }
                  title="Toggle whether outer layer is worn open or closed over your shirt"
                >
                  <Layers size={13} />
                  <span>
                    {layerStyleOverride === 'auto'
                      ? 'Layer: Auto'
                      : layerStyleOverride === 'open'
                        ? 'Layer: Open'
                        : 'Layer: Closed'}
                  </span>
                </button>
              )}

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

              <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 6, marginBottom: 8 }}>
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

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                <select
                  className="filter-bar__select"
                  value={savedStyleFilter}
                  onChange={(e) => setSavedStyleFilter(e.target.value)}
                  aria-label="Filter saved outfits by style"
                >
                  <option value="All">All Styles</option>
                  {STYLE_GROUPS.map((grp) => (
                    <optgroup key={grp} label={grp}>
                      {STYLE_DEFINITIONS.filter((s) => s.group === grp).map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <select
                  className="filter-bar__select"
                  value={savedComboFilter}
                  onChange={(e) => setSavedComboFilter(e.target.value)}
                  aria-label="Filter saved outfits by combination style"
                >
                  <option value="All">All Combination Styles</option>
                  {COMBINATION_STYLE_DEFINITIONS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
                {(savedStyleFilter !== 'All' || savedComboFilter !== 'All' || occasionFilter !== 'All') && (
                  <button
                    type="button"
                    className="btn btn--sm"
                    onClick={() => {
                      setOccasionFilter('All');
                      setSavedStyleFilter('All');
                      setSavedComboFilter('All');
                    }}
                  >
                    Reset
                  </button>
                )}
              </div>

              {filteredSavedOutfits.length === 0 ? (
                <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--ink-2)', fontSize: 13.5 }}>
                  No saved outfits match these filters. Pick clothing &amp; accessories in <strong>Build an Outfit</strong> and tap{' '}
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
            <div style={{ display: 'grid', gap: 10, minWidth: 0 }}>
              {/* Weather, Formality, Style, Motif & Combination Style Filter Bars */}
              <div style={{ display: 'grid', gap: 8, paddingBottom: 8, borderBottom: '1px solid var(--line)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, overflowX: 'auto' }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-2)', flexShrink: 0 }}>
                    Weather:
                  </span>
                  {(['All', 'Warm', 'Mild', 'Cold'] as const).map((w) => (
                    <button
                      key={w}
                      type="button"
                      className={`btn btn--sm ${studioWeatherFilter === w ? 'btn--primary' : ''}`}
                      style={{ flexShrink: 0 }}
                      onClick={() => {
                        setStudioWeatherFilter(w);
                        const nextList = STUDIO_LOOKS.filter(
                          (l) =>
                            (w === 'All' || l.weather === w) &&
                            (studioFormalityFilter === 'All' ||
                              l.formality === studioFormalityFilter),
                        );
                        if (nextList.length > 0 && !nextList.some((l) => l.id === activeLookId)) {
                          setActiveLookId(nextList[0].id);
                        }
                      }}
                    >
                      {w}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6, overflowX: 'auto' }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-2)', flexShrink: 0 }}>
                    Formality:
                  </span>
                  {(['All', 'Casual', 'Smart Casual', 'Formal'] as const).map((fm) => (
                    <button
                      key={fm}
                      type="button"
                      className={`btn btn--sm ${studioFormalityFilter === fm ? 'btn--primary' : ''}`}
                      style={{ flexShrink: 0 }}
                      onClick={() => {
                        setStudioFormalityFilter(fm);
                        const nextList = STUDIO_LOOKS.filter(
                          (l) =>
                            (studioWeatherFilter === 'All' || l.weather === studioWeatherFilter) &&
                            (fm === 'All' || l.formality === fm),
                        );
                        if (nextList.length > 0 && !nextList.some((l) => l.id === activeLookId)) {
                          setActiveLookId(nextList[0].id);
                        }
                      }}
                    >
                      {fm}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  <select
                    className="filter-bar__select"
                    value={studioStyleFilter}
                    onChange={(e) => setStudioStyleFilter(e.target.value)}
                    aria-label="Filter pre-made outfits by style"
                  >
                    <option value="All">Style: All (Preppy, Quiet Luxury…)</option>
                    {STYLE_GROUPS.map((grp) => (
                      <optgroup key={grp} label={grp}>
                        {STYLE_DEFINITIONS.filter((s) => s.group === grp).map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>

                  <select
                    className="filter-bar__select"
                    value={studioMicroFilter}
                    onChange={(e) => setStudioMicroFilter(e.target.value)}
                    aria-label="Filter pre-made outfits by motif or category"
                  >
                    <option value="All">Category / Motif: All (Tartan…)</option>
                    {MICRO_CATEGORY_GROUPS.map((grp) => (
                      <optgroup key={grp} label={grp}>
                        {MICRO_CATEGORY_DEFINITIONS.filter((m) => m.group === grp).map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>

                  <select
                    className="filter-bar__select"
                    value={studioComboFilter}
                    onChange={(e) => setStudioComboFilter(e.target.value)}
                    aria-label="Filter pre-made outfits by combination style"
                  >
                    <option value="All">Combination: All (Monochromatic, Eclectic…)</option>
                    {COMBINATION_STYLE_DEFINITIONS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {filteredStudioLooks.length === 0 ? (
                <div style={{ padding: 24, textAlign: 'center', fontSize: 13, color: 'var(--ink-2)' }}>
                  No pre-made outfits match these filters.{' '}
                  <button
                    type="button"
                    className="btn btn--sm"
                    style={{ marginLeft: 8 }}
                    onClick={() => {
                      setStudioWeatherFilter('All');
                      setStudioFormalityFilter('All');
                      setStudioStyleFilter('All');
                      setStudioMicroFilter('All');
                      setStudioComboFilter('All');
                    }}
                  >
                    Reset
                  </button>
                </div>
              ) : (
                <div style={{ display: 'grid', gap: 10, maxHeight: 490, overflowY: 'auto', paddingRight: 2 }}>
                  {filteredStudioLooks.map((look) => {
                    const active = activeLookId === look.id;
                    const alreadySaved = savedOutfitNames.has(look.title.trim().toLowerCase());
                    const thumbItem =
                      (look.slots.outer ? itemsById.get(look.slots.outer) : undefined) ??
                      (look.slots.top ? itemsById.get(look.slots.top) : undefined);
                    const thumbSrc = look.url || thumbItem?.flatLayUrl || '';

                    return (
                      <div
                        key={look.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          padding: 10,
                          borderRadius: 16,
                          border: active ? '2px solid var(--accent)' : '1px solid var(--line)',
                          background: active ? 'var(--accent-soft)' : 'var(--bg)',
                          minWidth: 0,
                          flexWrap: 'wrap',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveLookId(look.id)}
                          style={{
                            padding: 0,
                            border: '1px solid var(--line)',
                            borderRadius: 10,
                            background: '#ffffff',
                            overflow: 'hidden',
                            cursor: 'pointer',
                            flexShrink: 0,
                            width: 50,
                            height: 64,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {thumbSrc && (
                            <img
                              src={thumbSrc}
                              alt={look.title}
                              style={{
                                width: '100%',
                                height: '100%',
                                objectFit: look.url ? 'cover' : 'contain',
                                display: 'block',
                              }}
                            />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setActiveLookId(look.id)}
                          style={{
                            flex: '1 1 150px',
                            minWidth: 0,
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            textAlign: 'left',
                            cursor: 'pointer',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                            <span
                              style={{
                                fontSize: 12,
                                fontWeight: 600,
                                color: 'var(--accent)',
                              }}
                            >
                              {look.weather} · {look.formality}
                            </span>
                          </div>
                          <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--ink)' }}>
                            {look.title}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 1 }}>
                            {look.subtitle}
                          </div>
                        </button>

                        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                          <button
                            type="button"
                            className={`btn btn--sm ${alreadySaved ? '' : 'btn--primary'}`}
                            disabled={alreadySaved}
                            onClick={() => onSaveOutfit(look.title, look.occasion, look.slots)}
                            title={alreadySaved ? 'Saved in Outfits' : 'Save this pre-made outfit'}
                          >
                            {alreadySaved ? <Check size={13} /> : <Bookmark size={13} />}
                            <span>{alreadySaved ? 'Saved' : 'Save'}</span>
                          </button>

                          <button
                            type="button"
                            className="btn btn--sm"
                            onClick={() => {
                              onChangeSlots(look.slots);
                              setMode('mixer');
                            }}
                          >
                            Swap Pieces
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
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
                    onClick={() => {
                      setCompatibleOnly(false);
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
                      });
                    }}
                  >
                    <RotateCcw size={12} />
                    <span>Clear</span>
                  </button>
                </div>
              )}

              {/* Recommended Compatible Items Toggle Bar (Active as soon as 1+ items are selected!) */}
              {activeWornEntries.length > 0 && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '8px 12px',
                    marginBottom: 10,
                    borderRadius: 14,
                    background: compatibleOnly ? 'var(--accent-soft)' : 'var(--bg-band)',
                    border: compatibleOnly ? '1px solid var(--accent)' : '1px solid var(--line)',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ fontSize: 12.5, color: 'var(--ink)', fontWeight: 500 }}>
                    {compatibleOnly
                      ? `Showing ${totalCompatibleCount} compatible pieces${
                          mixerComboFilter !== 'All'
                            ? ` (${COMBINATION_STYLE_DEFINITIONS.find((c) => c.id === mixerComboFilter)?.shortLabel ?? mixerComboFilter})`
                            : ''
                        } by clothing type`
                      : 'Filter remaining options to pieces that match what you selected'}
                  </div>
                  <button
                    type="button"
                    className={`btn btn--sm ${compatibleOnly ? 'btn--primary' : ''}`}
                    onClick={() => {
                      setCompatibleOnly((v) => !v);
                      setCompatSlotView('all');
                    }}
                  >
                    <Sparkles size={13} />
                    <span>
                      {compatibleOnly ? 'Showing Compatible' : 'Compatible Matches'}
                    </span>
                  </button>
                </div>
              )}

              {/* Slot Category Pills */}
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
                {compatibleOnly && activeWornEntries.length > 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setCompatSlotView('all')}
                      className={`btn btn--sm ${compatSlotView === 'all' ? 'btn--primary' : ''}`}
                      style={{ flexShrink: 0, whiteSpace: 'nowrap' }}
                    >
                      <span>All Clothing Types ({compatibleGroups.length})</span>
                    </button>
                    {compatibleGroups.map((g) => (
                      <button
                        key={g.slot}
                        type="button"
                        onClick={() => setCompatSlotView(g.slot)}
                        className={`btn btn--sm ${compatSlotView === g.slot ? 'btn--primary' : ''}`}
                        style={{ flexShrink: 0, whiteSpace: 'nowrap' }}
                      >
                        <span>
                          {g.label} ({g.matches.length})
                        </span>
                      </button>
                    ))}
                  </>
                ) : (
                  SLOT_TABS.map((s) => {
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
                  })
                )}
              </div>

              {/* Compact Mobile-Friendly Filter & Add Bar + Style, Category/Motif & Combination Style Selectors */}
              <div style={{ display: 'grid', gap: 8, marginBottom: 12, minWidth: 0 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, minWidth: 0 }}>
                  <input
                    type="search"
                    value={slotSearch}
                    onChange={(e) => setSlotSearch(e.target.value)}
                    placeholder="Filter color, brand, tartan, preppy..."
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
                    Best Colors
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
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, minWidth: 0 }}>
                  <select
                    className="filter-bar__select"
                    value={mixerStyleFilter}
                    onChange={(e) => setMixerStyleFilter(e.target.value)}
                    aria-label="Filter by aesthetic style"
                  >
                    <option value="All">Style: All (Preppy, Quiet Luxury…)</option>
                    {STYLE_GROUPS.map((grp) => (
                      <optgroup key={grp} label={grp}>
                        {STYLE_DEFINITIONS.filter((s) => s.group === grp).map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>

                  <select
                    className="filter-bar__select"
                    value={mixerMicroFilter}
                    onChange={(e) => setMixerMicroFilter(e.target.value)}
                    aria-label="Filter by motif, fabric, or cut"
                  >
                    <option value="All">Category / Motif: All (Tartan…)</option>
                    {MICRO_CATEGORY_GROUPS.map((grp) => (
                      <optgroup key={grp} label={grp}>
                        {MICRO_CATEGORY_DEFINITIONS.filter((m) => m.group === grp).map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>

                  <select
                    className="filter-bar__select"
                    value={mixerComboFilter}
                    onChange={(e) => {
                      const next = e.target.value;
                      setMixerComboFilter(next);
                      if (next !== 'All' && activeWornEntries.length > 0) {
                        setCompatibleOnly(true);
                        setCompatSlotView('all');
                      }
                    }}
                    aria-label="Filter by combination style formula"
                  >
                    <option value="All">Combination Style: All (Monochromatic, Eclectic…)</option>
                    {COMBINATION_STYLE_DEFINITIONS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>

                  {(mixerStyleFilter !== 'All' ||
                    mixerMicroFilter !== 'All' ||
                    mixerComboFilter !== 'All') && (
                    <button
                      type="button"
                      className="btn btn--sm"
                      onClick={() => {
                        setMixerStyleFilter('All');
                        setMixerMicroFilter('All');
                        setMixerComboFilter('All');
                      }}
                    >
                      Reset Filters
                    </button>
                  )}
                </div>
              </div>

              {/* COMPATIBLE RECOMMENDATIONS ORGANIZED BY TYPE OF CLOTHES */}
              {compatibleOnly && activeWornEntries.length > 0 ? (
                compatibleGroups.length === 0 ? (
                  <div style={{ padding: 24, textAlign: 'center', fontSize: 13, color: 'var(--ink-2)' }}>
                    No compatible items match these style/motif filters.
                  </div>
                ) : (
                  <div
                    style={{
                      display: 'grid',
                      gap: 18,
                      maxHeight: 490,
                      overflowY: 'auto',
                      paddingRight: 2,
                    }}
                  >
                    {compatibleGroups
                      .filter((g) => compatSlotView === 'all' || g.slot === compatSlotView)
                      .map((group) => {
                        const isExpanded =
                          compatSlotView !== 'all' || Boolean(expandedCompatSlots[group.slot]);
                        const visibleMatches = isExpanded
                          ? group.matches
                          : group.matches.slice(0, 6);

                        return (
                          <div key={group.slot}>
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 8,
                                marginBottom: 8,
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <span
                                  style={{
                                    fontSize: 12.5,
                                    fontWeight: 700,
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.05em',
                                    color: 'var(--ink)',
                                  }}
                                >
                                  {group.label}
                                </span>
                                <span style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                                  · {group.matches.length} compatible
                                  {group.isFilled ? ' (swap)' : ''}
                                </span>
                              </div>

                              {compatSlotView === 'all' && group.matches.length > 6 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedCompatSlots((prev) => ({
                                      ...prev,
                                      [group.slot]: !prev[group.slot],
                                    }))
                                  }
                                  style={{
                                    background: 'none',
                                    border: 'none',
                                    color: 'var(--accent)',
                                    fontSize: 12,
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    padding: 0,
                                  }}
                                >
                                  {isExpanded ? 'Show less' : `See all ${group.matches.length}`}
                                </button>
                              )}
                            </div>

                            <div
                              style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(auto-fill, minmax(108px, 1fr))',
                                gap: 10,
                              }}
                            >
                              {visibleMatches.map(({ item: it, reason }) => {
                                const isWorn = selectedSlots[group.slot] === it.id;
                                return (
                                  <div
                                    key={it.id}
                                    style={{
                                      padding: 8,
                                      borderRadius: 14,
                                      border: isWorn
                                        ? '2px solid var(--accent)'
                                        : '1px solid var(--line)',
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
                                          [group.slot]:
                                            selectedSlots[group.slot] === it.id ? null : it.id,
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
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                        }}
                                      >
                                        <img
                                          src={it.flatLayUrl}
                                          alt={it.name}
                                          loading="lazy"
                                          style={{
                                            width: '100%',
                                            height: '100%',
                                            objectFit: 'contain',
                                          }}
                                        />
                                      </div>
                                      <div
                                        style={{
                                          fontSize: 12,
                                          fontWeight: 600,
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
                                      <div
                                        style={{
                                          fontSize: 12,
                                          color: 'var(--accent)',
                                          marginTop: 2,
                                          overflow: 'hidden',
                                          textOverflow: 'ellipsis',
                                          whiteSpace: 'nowrap',
                                        }}
                                        title={reason}
                                      >
                                        {reason}
                                      </div>
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )
              ) : slotCandidates.length === 0 ? (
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
