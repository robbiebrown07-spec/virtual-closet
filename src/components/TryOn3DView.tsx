import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  CloudSun,
  Flag,
  Layers,
  MapPin,
  Maximize2,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  ThumbsDown,
  Trash2,
  X,
} from 'lucide-react';
import type { ClosetItem, OwnerId } from '../types';
import {
  classifyTryOnSlot,
  isDressOrOnePiece,
  type OwnerColorPalette,
  type TryOnSlotKey,
} from '../lib/best-colors';
import {
  BRIAR_FITTED_ITEMS,
  BRIAR_HAIR_BOX,
  BRIAR_SHAPE_META,
  BRIAR_SHOE_META,
  pickBriarShapeKey,
  pickBriarShoeKey,
  type BriarBox,
} from '../lib/briar-tryon-manifest';
import {
  generateBuilderSuggestions,
  type BuilderFormalityChoice,
  type BuilderGarmentCue,
  type BuilderWarmthChoice,
} from '../lib/builder-ai';
import { scoreItemCompatibility } from '../lib/compatibility';
import type { OutfitOccasion, SavedOutfit } from '../lib/persistence';
import { detectGarmentColorBucket } from '../lib/style-taxonomy';
import {
  classifyItemFamilyAndSub,
  computeOutfitSignature,
  EMPTY_UNIFIED_FILTERS,
  groupItemsByCategorySubcategoryColor,
  isUnifiedFilterEmpty,
  ITEM_FAMILY_DEFS,
  itemMatchesUnifiedFilters,
  outfitMatchesUnifiedFilters,
  type UnifiedFilterState,
} from '../lib/unified-filters';
import { GarmentCard } from './GarmentCard';
import { GarmentFlatLaySvg } from './GarmentFlatLaySvg';
import type { LightboxImageTarget } from './ImageLightboxModal';
import { UnifiedFilterBar } from './UnifiedFilterBar';

interface TryOn3DViewProps {
  owner: OwnerId;
  items: ClosetItem[];
  palette: OwnerColorPalette;
  selectedSlots: Record<string, string | null>;
  fit: 'slim' | 'tailored' | 'relaxed';
  savedOutfits: SavedOutfit[];
  rejectedSignatures: string[];
  onChangeSlots: (next: Record<string, string | null>) => void;
  onChangeFit: (next: 'slim' | 'tailored' | 'relaxed') => void;
  onSaveOutfit: (
    name: string,
    occasion: OutfitOccasion,
    slotsOverride?: Record<string, string | null>,
  ) => void;
  onRejectOutfitSignature: (signature: string) => void;
  onDeleteOutfit: (id: string) => void;
  onOpenItem: (item: ClosetItem) => void;
  onFlagItem?: (item: ClosetItem) => void;
  onZoomImage: (target: LightboxImageTarget) => void;
  onAddClothing?: () => void;
}

type TryOnMode = 'mixer' | 'outfits';
type BuilderStep = 'input' | 'suggestions';

const OCCASIONS: OutfitOccasion[] = ['Work', 'Weekend', 'Golf', 'Date Night', 'Bellport'];

const ORDERED_SLOTS: TryOnSlotKey[] = [
  'top',
  'outer',
  'bottom',
  'shoes',
  'eyewear',
  'belt',
  'watch',
  'neckwear',
  'hat',
];

const FORMALITY_OPTIONS: BuilderFormalityChoice[] = [
  'Any',
  'Casual',
  'Smart Casual',
  'Business / Formal',
  'Active / Golf',
];

const WARMTH_OPTIONS: BuilderWarmthChoice[] = ['Any', 'Warm', 'Mild', 'Cold'];

const GARMENT_CUE_OPTIONS: Array<{ id: BuilderGarmentCue; label: string }> = [
  { id: 'short-sleeve', label: 'Short-Sleeve Shirt' },
  { id: 'long-sleeve', label: 'Long-Sleeve Shirt' },
  { id: 'sweater', label: 'Sweater / Knit' },
  { id: 'jacket', label: 'Jacket / Blazer' },
  { id: 'long-pants', label: 'Long Pants' },
  { id: 'shorts', label: 'Shorts' },
];

function tryonUrl(file: string): string {
  const base = import.meta.env.BASE_URL || '/';
  return `${base.endsWith('/') ? base : `${base}/`}tryon/${file}?v=36`;
}

const HERO_UPPER_URLS: Record<string, string> = {
  'drive-9109': tryonUrl('fair_000_nat.jpg'),
  'drive-9112': tryonUrl('oct_000_nat.jpg'),
  'drive-9113': tryonUrl('qnc_000_nat.jpg'),
  'drive-8763': tryonUrl('pol_000_nat.jpg'),
  'drive-9110': tryonUrl('brk_000_nat.jpg'),
};

const FITTED_BOTTOM_X0 = 420;
const FITTED_BOTTOM_Y0 = 820;
const FITTED_UPPER_X0 = 300;
const FITTED_UPPER_Y0 = 250;

// Pre-fitted 2x studio cutouts (`public/tryon/items/<id>.webp`, lazy-loaded strictly on demand)
// for all 23 patterned shorts & swim trunks so complex prints, stripes & motifs drape naturally on Robbie's body.
const FITTED_BOTTOM_IDS: ReadonlySet<string> = new Set([
  'drive-8972',
  'drive-8975',
  'drive-8976',
  'drive-8978',
  'drive-8979',
  'drive-8980',
  'drive-8985',
  'drive-8986',
  'drive-8987',
  'drive-8988',
  'drive-8989',
  'drive-8990',
  'drive-8991',
  'drive-8992',
  'drive-8993',
  'drive-8994',
  'drive-8995',
  'drive-8996',
  'drive-8998',
  'drive-8999',
  'drive-9003',
  'drive-9004',
  'drive-9009',
]);

type FittedUpperKind = 'tee' | 'polo' | 'ssbtn' | 'oxf' | 'lstee' | 'hoodie' | 'crew';
interface FittedUpperMeta {
  kind: FittedUpperKind;
  longSleeve: boolean;
  hasCollar: boolean;
}

// Pre-fitted 2x studio cutouts (`public/tryon/items/<id>.webp`) for all 30 patterned/plaid/striped shirts,
// graphic tees, graphic hoodies, and patterned knitwear.
const FITTED_UPPER_META: Readonly<Record<string, FittedUpperMeta>> = {
  'drive-8925': { kind: 'ssbtn', longSleeve: false, hasCollar: true },
  'drive-8926': { kind: 'ssbtn', longSleeve: false, hasCollar: true },
  'drive-8922': { kind: 'polo', longSleeve: false, hasCollar: true },
  'drive-8902': { kind: 'oxf', longSleeve: true, hasCollar: true },
  'drive-8905': { kind: 'oxf', longSleeve: true, hasCollar: true },
  'drive-8908': { kind: 'oxf', longSleeve: true, hasCollar: true },
  'drive-8909': { kind: 'oxf', longSleeve: true, hasCollar: true },
  'drive-8910': { kind: 'oxf', longSleeve: true, hasCollar: true },
  'drive-8911': { kind: 'oxf', longSleeve: true, hasCollar: true },
  'drive-8912': { kind: 'oxf', longSleeve: true, hasCollar: true },
  'drive-8915': { kind: 'oxf', longSleeve: true, hasCollar: true },
  'drive-8933': { kind: 'oxf', longSleeve: true, hasCollar: true },
  'drive-8934': { kind: 'oxf', longSleeve: true, hasCollar: true },
  'drive-8935': { kind: 'oxf', longSleeve: true, hasCollar: true },
  'drive-8938': { kind: 'oxf', longSleeve: true, hasCollar: true },
  'drive-8765': { kind: 'tee', longSleeve: false, hasCollar: false },
  'drive-8808': { kind: 'tee', longSleeve: false, hasCollar: false },
  'drive-8812': { kind: 'tee', longSleeve: false, hasCollar: false },
  'drive-8813': { kind: 'tee', longSleeve: false, hasCollar: false },
  'drive-8814': { kind: 'tee', longSleeve: false, hasCollar: false },
  'drive-8815': { kind: 'tee', longSleeve: false, hasCollar: false },
  'drive-8821': { kind: 'tee', longSleeve: false, hasCollar: false },
  'drive-8823': { kind: 'tee', longSleeve: false, hasCollar: false },
  'drive-8824': { kind: 'tee', longSleeve: false, hasCollar: false },
  'drive-8826': { kind: 'tee', longSleeve: false, hasCollar: false },
  'drive-8810': { kind: 'lstee', longSleeve: true, hasCollar: false },
  'drive-8894': { kind: 'hoodie', longSleeve: true, hasCollar: false },
  'drive-8895': { kind: 'hoodie', longSleeve: true, hasCollar: false },
  'drive-8919': { kind: 'hoodie', longSleeve: true, hasCollar: false },
  'drive-9055': { kind: 'crew', longSleeve: true, hasCollar: false },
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

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

interface GarmentSwatchData {
  rgb: [number, number, number];
  tile: ImageData | null;
  tileSize: number;
  periodX: number;
  periodY: number;
  chest: ImageData | null;
  chestBgRgb: [number, number, number];
  isGraphic: boolean;
  hasPattern: boolean;
}

function samplePatternTile(
  sw: GarmentSwatchData,
  x2: number,
  y2: number,
  ox2: number,
  oy2: number,
): [number, number, number] {
  if (!sw.tile) return sw.rgb;
  const px = (((x2 - ox2) % sw.periodX) + sw.periodX) % sw.periodX;
  const py = (((y2 - oy2) % sw.periodY) + sw.periodY) % sw.periodY;
  const tIdx = (py * sw.tileSize + px) * 4;
  return [sw.tile.data[tIdx], sw.tile.data[tIdx + 1], sw.tile.data[tIdx + 2]];
}

function sampleChestBilinear(
  data: Uint8ClampedArray,
  cw: number,
  ch: number,
  fx: number,
  fy: number,
): [number, number, number] {
  const x0 = Math.max(0, Math.min(cw - 1, Math.floor(fx)));
  const y0 = Math.max(0, Math.min(ch - 1, Math.floor(fy)));
  const x1 = Math.min(cw - 1, x0 + 1);
  const y1 = Math.min(ch - 1, y0 + 1);
  const wx = fx - x0;
  const wy = fy - y0;
  const i00 = (y0 * cw + x0) * 4;
  const i10 = (y0 * cw + x1) * 4;
  const i01 = (y1 * cw + x0) * 4;
  const i11 = (y1 * cw + x1) * 4;
  const w00 = (1 - wx) * (1 - wy);
  const w10 = wx * (1 - wy);
  const w01 = (1 - wx) * wy;
  const w11 = wx * wy;
  return [
    data[i00] * w00 + data[i10] * w10 + data[i01] * w01 + data[i11] * w11,
    data[i00 + 1] * w00 + data[i10 + 1] * w10 + data[i01 + 1] * w01 + data[i11 + 1] * w11,
    data[i00 + 2] * w00 + data[i10 + 2] * w10 + data[i01 + 2] * w01 + data[i11 + 2] * w11,
  ];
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
  const cw = sw.chest.width;
  const ch = sw.chest.height;
  const u = (x - 245) / 148;
  const v = (y - 194) / 204;
  const [cr, cg, cb] = sampleChestBilinear(sw.chest.data, cw, ch, u * (cw - 1), v * (ch - 1));
  if (Math.max(255 - cr, 255 - cg, 255 - cb) <= 16) {
    return [baseR, baseG, baseB];
  }
  const [bgR, bgG, bgB] = sw.chestBgRgb;
  const cdist = Math.hypot(cr - bgR, cg - bgG, cb - bgB);
  const ldist = Math.abs(
    0.299 * cr + 0.587 * cg + 0.114 * cb - (0.299 * bgR + 0.587 * bgG + 0.114 * bgB),
  );
  const inkAlpha = smoothstep(22, 52, Math.max(cdist, ldist * 1.15));
  if (inkAlpha <= 0.005) {
    return [baseR, baseG, baseB];
  }
  const cx = x - 245;
  const cy = y - 194;
  const mEdge = Math.min(cx, 147 - cx, cy, 203 - cy);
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
  rejectedSignatures,
  onChangeSlots,
  onChangeFit,
  onSaveOutfit,
  onRejectOutfitSignature,
  onDeleteOutfit,
  onOpenItem,
  onFlagItem,
  onZoomImage,
  onAddClothing,
}) => {
  const [mode, setMode] = useState<TryOnMode>('mixer');
  const [builderStep, setBuilderStep] = useState<BuilderStep>('input');

  // Step A: Your Input (Outfit Goal + Wardrobe Browser)
  const [goalFormality, setGoalFormality] = useState<BuilderFormalityChoice>('Any');
  const [goalWarmth, setGoalWarmth] = useState<BuilderWarmthChoice>('Any');
  const [goalCues, setGoalCues] = useState<BuilderGarmentCue[]>([]);
  const [goalDescription, setGoalDescription] = useState<string>('');

  const [activeCategoryFamily, setActiveCategoryFamily] = useState<string>('all');
  const [activeSubcategory, setActiveSubcategory] = useState<string>('All');
  const [slotSearch, setSlotSearch] = useState<string>('');
  const [mixerFilters, setMixerFilters] = useState<UnifiedFilterState>(EMPTY_UNIFIED_FILTERS);
  const [compatibleOnly, setCompatibleOnly] = useState<boolean>(false);
  const [flaggedOnly, setFlaggedOnly] = useState<boolean>(false);

  // Step B: AI Suggestions
  const [suggestionSeed, setSuggestionSeed] = useState<number>(0);
  const [previewSuggestionSig, setPreviewSuggestionSig] = useState<string | null>(null);

  const [saveComposerOpen, setSaveComposerOpen] = useState<boolean>(false);
  const [newOutfitName, setNewOutfitName] = useState<string>('');
  const [newOutfitOccasion, setNewOutfitOccasion] = useState<OutfitOccasion>('Weekend');
  const [savedFilters, setSavedFilters] = useState<UnifiedFilterState>(EMPTY_UNIFIED_FILTERS);
  const [layerStyleOverride, setLayerStyleOverride] = useState<'auto' | 'open' | 'closed'>('auto');

  const [miniAvatarUrl, setMiniAvatarUrl] = useState<string>('');
  const [avatarOutOfView, setAvatarOutOfView] = useState<boolean>(false);
  const [topbarBottom, setTopbarBottom] = useState<number>(96);
  const [morningWeather, setMorningWeather] = useState<{
    tempC: number;
    label: string;
    city: string;
  }>({ tempC: 12, label: 'Crisp & Clear', city: 'Local' });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const avatarStageCardRef = useRef<HTMLDivElement | null>(null);
  const rightPanelRef = useRef<HTMLDivElement | null>(null);
  const imgCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());

  const loadMorningWeather = useCallback(
    async (
      lat: number,
      lon: number,
      city: string,
    ): Promise<{ tempC: number; label: string; city: string } | null> => {
      try {
        const resp = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&temperature_unit=celsius&timezone=auto`,
        );
        if (!resp.ok) return null;
        const data = (await resp.json()) as {
          current?: { temperature_2m?: number; weather_code?: number };
        };
        const tC = data.current?.temperature_2m;
        const code = data.current?.weather_code ?? 0;
        if (typeof tC !== 'number') return null;
        const cond =
          code >= 71
            ? 'Snowy'
            : code >= 51
              ? 'Rainy'
              : code >= 3
                ? 'Partly Cloudy'
                : 'Clear';
        return { tempC: tC, label: cond, city };
      } catch {
        return null;
      }
    },
    [],
  );

  useEffect(() => {
    let active = true;
    let lat = 40.7128;
    let lon = -74.006;
    let city = 'NYC';
    try {
      const saved = localStorage.getItem('vc_weather_coords_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as { lat: number; lon: number; city?: string };
        if (typeof parsed.lat === 'number' && typeof parsed.lon === 'number') {
          lat = parsed.lat;
          lon = parsed.lon;
          city = parsed.city || 'My Area';
        }
      }
    } catch {
      // ignore
    }
    void loadMorningWeather(lat, lon, city).then((res) => {
      if (active && res) setMorningWeather(res);
    });
    return () => {
      active = false;
    };
  }, [loadMorningWeather]);

  const handleLocateWeather = useCallback(() => {
    if (!('geolocation' in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          localStorage.setItem(
            'vc_weather_coords_v1',
            JSON.stringify({ lat: latitude, lon: longitude, city: 'My Area' }),
          );
        } catch {
          // ignore
        }
        void loadMorningWeather(latitude, longitude, 'My Area').then((res) => {
          if (res) setMorningWeather(res);
        });
      },
      () => undefined,
      { timeout: 6000 },
    );
  }, [loadMorningWeather]);

  useEffect(() => {
    const el = avatarStageCardRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const updateTopbar = () => {
      const tb = document.querySelector('.topbar');
      if (tb) setTopbarBottom(Math.round(tb.getBoundingClientRect().bottom));
    };
    updateTopbar();
    const obs = new IntersectionObserver(
      ([entry]) => {
        updateTopbar();
        setAvatarOutOfView(!entry.isIntersecting && window.innerWidth <= 900);
      },
      { threshold: 0.06 },
    );
    obs.observe(el);
    window.addEventListener('resize', updateTopbar, { passive: true });
    return () => {
      obs.disconnect();
      window.removeEventListener('resize', updateTopbar);
    };
  }, [mode]);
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
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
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
      const cacheKey = `v5_${item.id}_${item.colorHex}_${item.flatLayUrl}`;
      const cached = swatchCacheRef.current.get(cacheKey);
      if (cached) return cached;

      const fallbackRgb = hexToRgb(item.colorHex);
      const lowerText = `${item.name} ${item.subcategory} ${item.pattern}`.toLowerCase();
      const isBottomGarment = item.category === 'Bottoms';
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

      const TILE_SZ = 160;

      if (!item.flatLayUrl) {
        const res: GarmentSwatchData = {
          rgb: fallbackRgb,
          tile: null,
          tileSize: TILE_SZ,
          periodX: 128,
          periodY: 128,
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
        const S = 320;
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
            periodX: 128,
            periodY: 128,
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
            // Sample pocket-free, placket-free lower-left fabric so buttons & chest pockets never skew color!
            const inSampleZone = isGraphic
              ? v >= 0.70 && v <= 0.88 && u >= 0.35 && u <= 0.65
              : isBottomGarment
                ? v >= 0.32 && v <= 0.58 && u >= 0.27 && u <= 0.44
                : v >= 0.56 && v <= 0.80 && u >= 0.30 && u <= 0.46;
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
          const weightImg = item.source === 'photo-upload' ? 0.92 : 0.88;
          rgb = [
            Math.round(rs[mid] * weightImg + fallbackRgb[0] * (1 - weightImg)),
            Math.round(gs[mid] * weightImg + fallbackRgb[1] * (1 - weightImg)),
            Math.round(bs[mid] * weightImg + fallbackRgb[2] * (1 - weightImg)),
          ];
        }

        // Map bounding box back to full native image coordinates so pattern tiles & chest graphics stay razor-sharp!
        const natW = img.naturalWidth || S;
        const natH = img.naturalHeight || S;
        const nbx0 = (bx0 / S) * natW;
        const nby0 = (by0 / S) * natH;
        const nbw = Math.max(32, (bw / S) * natW);
        const nbh = Math.max(32, (bh / S) * natH);

        // Sample uninterrupted flat fabric (strictly away from placket buttons, chest pocket, and shorts crotch/pocket curves!)
        const isShortBottom = isBottomGarment && /short|swim|trunk/.test(lowerText);
        const srcU0 = isShortBottom ? 0.22 : isBottomGarment ? 0.27 : 0.30;
        const srcV0 = isShortBottom ? 0.48 : isBottomGarment ? 0.34 : 0.57;
        const srcUW = isShortBottom ? 0.19 : 0.16;
        const srcVH = isShortBottom ? 0.28 : 0.22;

        const tileCanvas = document.createElement('canvas');
        tileCanvas.width = TILE_SZ;
        tileCanvas.height = TILE_SZ;
        const tctx = tileCanvas.getContext('2d')!;
        tctx.imageSmoothingEnabled = true;
        tctx.imageSmoothingQuality = 'high';
        tctx.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
        tctx.fillRect(0, 0, TILE_SZ, TILE_SZ);
        tctx.drawImage(
          img,
          nbx0 + nbw * srcU0,
          nby0 + nbh * srcV0,
          Math.max(20, nbw * srcUW),
          Math.max(20, nbh * srcVH),
          0,
          0,
          TILE_SZ,
          TILE_SZ,
        );
        const rawTile = tctx.getImageData(0, 0, TILE_SZ, TILE_SZ);
        const td = rawTile.data;

        // 1) Flatten low-frequency lighting/fold gradients (coarse 4x4 grid bilinear normalization) so flatlay shadows NEVER repeat!
        const G = 4;
        const cellSz = TILE_SZ / G;
        const gridLuma = new Float32Array(G * G);
        let sumLuma = 0;
        for (let gy = 0; gy < G; gy++) {
          for (let gx = 0; gx < G; gx++) {
            let acc = 0;
            let cnt = 0;
            for (let py = gy * cellSz; py < (gy + 1) * cellSz; py += 2) {
              for (let px = gx * cellSz; px < (gx + 1) * cellSz; px += 2) {
                const i = (py * TILE_SZ + px) * 4;
                acc += 0.299 * td[i] + 0.587 * td[i + 1] + 0.114 * td[i + 2];
                cnt++;
              }
            }
            const m = cnt > 0 ? acc / cnt : 160;
            gridLuma[gy * G + gx] = Math.max(24, m);
            sumLuma += Math.max(24, m);
          }
        }
        const meanLuma = sumLuma / (G * G);
        for (let py = 0; py < TILE_SZ; py++) {
          const fy = Math.max(0, Math.min(G - 1.001, (py + 0.5) / cellSz - 0.5));
          const gy0 = Math.floor(fy);
          const gy1 = Math.min(G - 1, gy0 + 1);
          const wy = fy - gy0;
          for (let px = 0; px < TILE_SZ; px++) {
            const fx = Math.max(0, Math.min(G - 1.001, (px + 0.5) / cellSz - 0.5));
            const gx0 = Math.floor(fx);
            const gx1 = Math.min(G - 1, gx0 + 1);
            const wx = fx - gx0;
            const locL =
              gridLuma[gy0 * G + gx0] * (1 - wx) * (1 - wy) +
              gridLuma[gy0 * G + gx1] * wx * (1 - wy) +
              gridLuma[gy1 * G + gx0] * (1 - wx) * wy +
              gridLuma[gy1 * G + gx1] * wx * wy;
            const corr = Math.max(0.82, Math.min(1.18, meanLuma / Math.max(24, locL)));
            const i = (py * TILE_SZ + px) * 4;
            td[i] = Math.min(255, Math.round(td[i] * corr));
            td[i + 1] = Math.min(255, Math.round(td[i + 1] * corr));
            td[i + 2] = Math.min(255, Math.round(td[i + 2] * corr));
          }
        }

        // 2) Phase-lock horizontal & vertical repeat periods (92..144) to exact pattern autocorrelation + 10px cosine seam blend!
        const BLEND = 10;
        let bestPX = 128;
        let minErrX = Infinity;
        for (let p = 92; p <= TILE_SZ - BLEND - 4; p++) {
          let err = 0;
          for (let y = 8; y < 128; y += 4) {
            for (let k = 0; k < BLEND; k += 2) {
              const i0 = (y * TILE_SZ + k) * 4;
              const i1 = (y * TILE_SZ + (p + k)) * 4;
              err +=
                Math.abs(td[i0] - td[i1]) +
                Math.abs(td[i0 + 1] - td[i1 + 1]) +
                Math.abs(td[i0 + 2] - td[i1 + 2]);
            }
          }
          if (err < minErrX) {
            minErrX = err;
            bestPX = p;
          }
        }

        let bestPY = 128;
        let minErrY = Infinity;
        for (let p = 92; p <= TILE_SZ - BLEND - 4; p++) {
          let err = 0;
          for (let x = 8; x < bestPX; x += 4) {
            for (let k = 0; k < BLEND; k += 2) {
              const i0 = (k * TILE_SZ + x) * 4;
              const i1 = ((p + k) * TILE_SZ + x) * 4;
              err +=
                Math.abs(td[i0] - td[i1]) +
                Math.abs(td[i0 + 1] - td[i1 + 1]) +
                Math.abs(td[i0 + 2] - td[i1 + 2]);
            }
          }
          if (err < minErrY) {
            minErrY = err;
            bestPY = p;
          }
        }

        const tile = new ImageData(new Uint8ClampedArray(td), TILE_SZ, TILE_SZ);
        const outTd = tile.data;
        // Horizontal seam polish across x = 0..BLEND-1 with x = bestPX..bestPX+BLEND-1
        for (let y = 0; y < TILE_SZ; y++) {
          for (let k = 0; k < BLEND; k++) {
            const w = 0.5 - 0.5 * Math.cos(((k + 0.5) / BLEND) * Math.PI);
            const i0 = (y * TILE_SZ + k) * 4;
            const i1 = (y * TILE_SZ + (bestPX + k)) * 4;
            outTd[i0] = Math.round(td[i0] * w + td[i1] * (1 - w));
            outTd[i0 + 1] = Math.round(td[i0 + 1] * w + td[i1 + 1] * (1 - w));
            outTd[i0 + 2] = Math.round(td[i0 + 2] * w + td[i1 + 2] * (1 - w));
          }
        }
        // Vertical seam polish across y = 0..BLEND-1 with y = bestPY..bestPY+BLEND-1
        const midSnap = new Uint8ClampedArray(outTd);
        for (let k = 0; k < BLEND; k++) {
          const w = 0.5 - 0.5 * Math.cos(((k + 0.5) / BLEND) * Math.PI);
          for (let x = 0; x < bestPX; x++) {
            const i0 = (k * TILE_SZ + x) * 4;
            const i1 = ((bestPY + k) * TILE_SZ + x) * 4;
            outTd[i0] = Math.round(midSnap[i0] * w + midSnap[i1] * (1 - w));
            outTd[i0 + 1] = Math.round(midSnap[i0 + 1] * w + midSnap[i1 + 1] * (1 - w));
            outTd[i0 + 2] = Math.round(midSnap[i0 + 2] * w + midSnap[i1 + 2] * (1 - w));
          }
        }

        // 296x408 (2x supersampled) chest graphic panel cropped directly from full-res image
        const CW = 296;
        const CH = 408;
        const uPad = isLongFlatlay ? 0.28 : 0.24;
        const chestCanvas = document.createElement('canvas');
        chestCanvas.width = CW;
        chestCanvas.height = CH;
        const cctx = chestCanvas.getContext('2d')!;
        cctx.imageSmoothingEnabled = true;
        cctx.imageSmoothingQuality = 'high';
        cctx.fillStyle = '#ffffff';
        cctx.fillRect(0, 0, CW, CH);
        cctx.drawImage(
          img,
          nbx0 + nbw * uPad,
          nby0 + nbh * 0.15,
          Math.max(24, nbw * (1 - 2 * uPad)),
          Math.max(24, nbh * 0.56),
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
        for (let cy = 0; cy < CH; cy += 2) {
          for (let cx = 0; cx < CW; cx += 2) {
            if (cx < 18 || cx >= CW - 18 || cy < 18 || cy >= CH - 24) {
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
          periodX: bestPX,
          periodY: bestPY,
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
          periodX: 128,
          periodY: 128,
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
      void loadImage(tryonUrl('briar_shapes/hair_front.webp'));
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
      tryonUrl('masks_atlas_2x.png'),
      tryonUrl('shades_atlas.png'),
      tryonUrl('acc_belt_2x.png'),
      tryonUrl('acc_sunglasses_2x.png'),
      tryonUrl('acc_eyeglasses_2x.png'),
      tryonUrl('acc_watch_2x.png'),
      tryonUrl('acc_bracelet_2x.png'),
      tryonUrl('acc_slides.png'),
    ];
    for (const u of urls) void loadImage(u);
  }, [owner, loadImage]);

  const itemsById = useMemo(() => {
    const m = new Map<string, ClosetItem>();
    for (const it of items) m.set(it.id, it);
    return m;
  }, [items]);

  const activeNonArchivedItems = useMemo(
    () => items.filter((it) => !it.archived),
    [items],
  );

  const rejectedSet = useMemo(() => new Set(rejectedSignatures), [rejectedSignatures]);

  const aiSuggestions = useMemo(
    () =>
      generateBuilderSuggestions({
        goal: {
          lockedSlots: selectedSlots,
          formality: goalFormality,
          warmth: goalWarmth,
          cues: goalCues,
          description: goalDescription,
        },
        items: activeNonArchivedItems,
        palette,
        rejectedSignatures: rejectedSet,
        desiredCount: 4,
        seed: suggestionSeed,
      }),
    [
      selectedSlots,
      goalFormality,
      goalWarmth,
      goalCues,
      goalDescription,
      activeNonArchivedItems,
      palette,
      rejectedSet,
      suggestionSeed,
    ],
  );

  const activePreviewSuggestion = useMemo(() => {
    if (aiSuggestions.length === 0) return null;
    if (previewSuggestionSig) {
      const match = aiSuggestions.find((s) => s.signature === previewSuggestionSig);
      if (match) return match;
    }
    return aiSuggestions[0];
  }, [aiSuggestions, previewSuggestionSig]);

  const effectiveAvatarSlots: Record<string, string | null> = useMemo(() => {
    if (mode === 'mixer' && builderStep === 'suggestions' && activePreviewSuggestion) {
      return activePreviewSuggestion.slots;
    }
    return selectedSlots;
  }, [mode, builderStep, activePreviewSuggestion, selectedSlots]);

  // Calibrated Straight-On Photorealistic 2x Retina Studio Compositor (v32 — Robbie + Briar Full Studio Engine)
  useEffect(() => {
    let cancelled = false;

    const renderCanvas = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const W = 640;
      const H = 857;
      const SCALE = 2;
      const W2 = W * SCALE; // 1280
      const H2 = H * SCALE; // 1714
      if (canvas.width !== W2) canvas.width = W2;
      if (canvas.height !== H2) canvas.height = H2;

      if (owner === 'briar') {
        try {
          const bData = await getTemplateImageData(tryonUrl('briar_base_000.jpg'), W2, H2);
          if (cancelled) return;
          const work = new ImageData(new Uint8ClampedArray(bData.data), W2, H2);
          const px = work.data;

          const topIt = effectiveAvatarSlots.top
            ? itemsById.get(effectiveAvatarSlots.top)
            : undefined;
          const outIt = effectiveAvatarSlots.outer
            ? itemsById.get(effectiveAvatarSlots.outer)
            : undefined;
          const botIt = effectiveAvatarSlots.bottom
            ? itemsById.get(effectiveAvatarSlots.bottom)
            : undefined;
          const shoesIt = effectiveAvatarSlots.shoes
            ? itemsById.get(effectiveAvatarSlots.shoes)
            : undefined;
          const beltIt = effectiveAvatarSlots.belt
            ? itemsById.get(effectiveAvatarSlots.belt)
            : undefined;
          const neckIt = effectiveAvatarSlots.neckwear
            ? itemsById.get(effectiveAvatarSlots.neckwear)
            : undefined;
          const hatIt = effectiveAvatarSlots.hat
            ? itemsById.get(effectiveAvatarSlots.hat)
            : undefined;

          const compositeBriarFitted = async (
            file: string,
            box: BriarBox,
            clipArmsUnderOuter = false,
          ) => {
            const sp = await getNativeSpriteData(tryonUrl(`briar_items/${file}`));
            if (!sp || cancelled) return;
            const [x0, y0, bw, bh] = box;
            const d = sp.data;
            const sw = sp.width;
            const sh = sp.height;
            const rows = Math.min(bh, sh);
            const cols = Math.min(bw, sw);
            for (let dy = 0; dy < rows; dy++) {
              const wy = y0 + dy;
              if (wy < 0 || wy >= H2) continue;
              const rowDst = wy * W2;
              const rowSrc = dy * sw;
              for (let dx = 0; dx < cols; dx++) {
                const wx = x0 + dx;
                if (wx < 0 || wx >= W2) continue;
                if (clipArmsUnderOuter && wy < 710 && (wx < 548 || wx > 732)) continue;
                const si = (rowSrc + dx) * 4;
                const a = d[si + 3] / 255;
                if (a <= 0.004) continue;
                const di = (rowDst + wx) * 4;
                if (a >= 0.996) {
                  px[di] = d[si];
                  px[di + 1] = d[si + 1];
                  px[di + 2] = d[si + 2];
                } else {
                  const inv = 1 - a;
                  px[di] = Math.round(px[di] * inv + d[si] * a);
                  px[di + 1] = Math.round(px[di + 1] * inv + d[si + 1] * a);
                  px[di + 2] = Math.round(px[di + 2] * inv + d[si + 2] * a);
                }
              }
            }
          };

          const compositeBriarShape = async (
            shapeKey: string,
            rgb: [number, number, number],
            clipArmsUnderOuter = false,
          ) => {
            const meta = BRIAR_SHAPE_META[shapeKey];
            if (!meta) return;
            const sp = await getNativeSpriteData(tryonUrl(`briar_shapes/${meta.file}`));
            if (!sp || cancelled) return;
            const [x0, y0, bw, bh] = meta.box;
            const d = sp.data;
            const sw = sp.width;
            const targetLuma = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
            const isLightTarget = targetLuma > 210;
            const rows = Math.min(bh, Math.floor(sp.height / 2));
            const cols = Math.min(bw, sw);
            for (let dy = 0; dy < rows; dy++) {
              const wy = y0 + dy;
              if (wy < 0 || wy >= H2) continue;
              const rowDst = wy * W2;
              const rowTop = dy * sw;
              const rowBot = (dy + rows) * sw;
              for (let dx = 0; dx < cols; dx++) {
                const wx = x0 + dx;
                if (wx < 0 || wx >= W2) continue;
                if (clipArmsUnderOuter && wy < 710 && (wx < 548 || wx > 732)) continue;
                const ti = (rowTop + dx) * 4;
                const bi = (rowBot + dx) * 4;
                const a = d[ti + 3] / 255;
                const pres = d[ti + 2] / 255;
                const di = (rowDst + wx) * 4;
                if (meta.isOpen && pres < 0.05) {
                  const csh = d[bi + 3] / 255;
                  if (csh > 0.01) {
                    const k = 1 - csh * 0.28;
                    px[di] = Math.round(px[di] * k);
                    px[di + 1] = Math.round(px[di + 1] * k);
                    px[di + 2] = Math.round(px[di + 2] * k);
                  }
                }
                if (a <= 0.004) continue;
                const rawSh = Math.max(0.42, Math.min(1.18, d[ti] / 180));
                const sh = isLightTarget ? 0.22 + 0.78 * rawSh : rawSh;
                const tex = (d[ti + 1] - 128) * 0.8;
                const tr = Math.max(0, Math.min(255, rgb[0] * sh + tex));
                const tg = Math.max(0, Math.min(255, rgb[1] * sh + tex));
                const tb = Math.max(0, Math.min(255, rgb[2] * sh + tex));
                const fgR = pres > 0.004 ? tr * (1 - pres) + d[bi] * pres : tr;
                const fgG = pres > 0.004 ? tg * (1 - pres) + d[bi + 1] * pres : tg;
                const fgB = pres > 0.004 ? tb * (1 - pres) + d[bi + 2] * pres : tb;
                const inv = 1 - a;
                px[di] = Math.round(px[di] * inv + fgR * a);
                px[di + 1] = Math.round(px[di + 1] * inv + fgG * a);
                px[di + 2] = Math.round(px[di + 2] * inv + fgB * a);
              }
            }
          };

          const compositeBriarShoe = async (shoeKey: string, rgb: [number, number, number]) => {
            const meta = BRIAR_SHOE_META[shoeKey];
            if (!meta) return;
            const sp = await getNativeSpriteData(tryonUrl(`briar_shapes/${meta.file}`));
            if (!sp || cancelled) return;
            const [x0, y0, bw, bh] = meta.box;
            const d = sp.data;
            const sw = sp.width;
            const rows = Math.min(bh, Math.floor(sp.height / 2));
            const cols = Math.min(bw, sw);
            for (let dy = 0; dy < rows; dy++) {
              const wy = y0 + dy;
              if (wy < 0 || wy >= H2) continue;
              const rowDst = wy * W2;
              const rowTop = dy * sw;
              const rowBot = (dy + rows) * sw;
              for (let dx = 0; dx < cols; dx++) {
                const wx = x0 + dx;
                if (wx < 0 || wx >= W2) continue;
                const ti = (rowTop + dx) * 4;
                const a = d[ti + 3] / 255;
                if (a <= 0.004) continue;
                const bi = (rowBot + dx) * 4;
                const rec = d[bi] / 255;
                const sh = Math.max(0.35, Math.min(1.22, d[bi + 1] / 180));
                const tr = Math.max(0, Math.min(255, rgb[0] * sh));
                const tg = Math.max(0, Math.min(255, rgb[1] * sh));
                const tb = Math.max(0, Math.min(255, rgb[2] * sh));
                const fgR = d[ti] * (1 - rec) + tr * rec;
                const fgG = d[ti + 1] * (1 - rec) + tg * rec;
                const fgB = d[ti + 2] * (1 - rec) + tb * rec;
                const di = (rowDst + wx) * 4;
                const inv = 1 - a;
                px[di] = Math.round(px[di] * inv + fgR * a);
                px[di + 1] = Math.round(px[di + 1] * inv + fgG * a);
                px[di + 2] = Math.round(px[di + 2] * inv + fgB * a);
              }
            }
          };

          const compositeBriarHair = async () => {
            const sp = await getNativeSpriteData(tryonUrl('briar_shapes/hair_front.webp'));
            if (!sp || cancelled) return;
            const [x0, y0, bw, bh] = BRIAR_HAIR_BOX;
            const d = sp.data;
            const sw = sp.width;
            const rows = Math.min(bh, sp.height);
            const cols = Math.min(bw, sw);
            for (let dy = 0; dy < rows; dy++) {
              const wy = y0 + dy;
              if (wy < 0 || wy >= H2) continue;
              const rowDst = wy * W2;
              const rowSrc = dy * sw;
              for (let dx = 0; dx < cols; dx++) {
                const wx = x0 + dx;
                if (wx < 0 || wx >= W2) continue;
                const si = (rowSrc + dx) * 4;
                const a = d[si + 3] / 255;
                if (a <= 0.004) continue;
                const di = (rowDst + wx) * 4;
                const inv = 1 - a;
                px[di] = Math.round(px[di] * inv + d[si] * a);
                px[di + 1] = Math.round(px[di + 1] * inv + d[si + 1] * a);
                px[di + 2] = Math.round(px[di + 2] * inv + d[si + 2] * a);
              }
            }
          };

          const outShapeKey = outIt
            ? (BRIAR_FITTED_ITEMS[outIt.id]?.shape ?? pickBriarShapeKey(outIt, 'outer'))
            : null;
          const hasSleevedOuter = Boolean(outIt && outShapeKey !== 'vest');

          const renderGarmentSlot = async (
            item: ClosetItem,
            slot: 'top' | 'outer' | 'bottom' | 'belt' | 'neckwear' | 'hat',
          ) => {
            const clipArms = slot === 'top' && hasSleevedOuter;
            const fitted = BRIAR_FITTED_ITEMS[item.id];
            if (fitted) {
              await compositeBriarFitted(fitted.file, fitted.box, clipArms);
              return;
            }
            const sw = await getGarmentSwatch(item);
            const key = pickBriarShapeKey(item, slot);
            await compositeBriarShape(key, sw.rgb, clipArms);
          };

          const wearingDress = isDressOrOnePiece(topIt);
          const effectiveBot = wearingDress ? undefined : botIt;
          const topShapeKey = topIt
            ? (BRIAR_FITTED_ITEMS[topIt.id]?.shape ?? pickBriarShapeKey(topIt, 'top'))
            : null;
          const botShapeKey = effectiveBot
            ? (BRIAR_FITTED_ITEMS[effectiveBot.id]?.shape ?? pickBriarShapeKey(effectiveBot, 'bottom'))
            : null;
          const shoesUnderBottom =
            botShapeKey === 'wide_pants' ||
            topShapeKey === 'maxidress' ||
            topShapeKey === 'jumpsuit';
          const tuckTopIntoBottom = Boolean(
            topIt &&
              effectiveBot &&
              (hasSleevedOuter ||
                (topShapeKey === 'tank' &&
                  (botShapeKey === 'miniskirt' ||
                    botShapeKey === 'midiskirt' ||
                    botShapeKey === 'wide_pants'))),
          );

          if (shoesIt && shoesUnderBottom) {
            const sw = await getGarmentSwatch(shoesIt);
            await compositeBriarShoe(pickBriarShoeKey(shoesIt), sw.rgb);
          }

          if (tuckTopIntoBottom) {
            if (topIt) await renderGarmentSlot(topIt, 'top');
            if (effectiveBot) await renderGarmentSlot(effectiveBot, 'bottom');
          } else {
            if (effectiveBot) await renderGarmentSlot(effectiveBot, 'bottom');
            if (topIt) await renderGarmentSlot(topIt, 'top');
          }

          if (beltIt) await renderGarmentSlot(beltIt, 'belt');
          if (outIt) await renderGarmentSlot(outIt, 'outer');
          if (topIt || outIt) await compositeBriarHair();
          if (neckIt) await renderGarmentSlot(neckIt, 'neckwear');
          if (hatIt) await renderGarmentSlot(hatIt, 'hat');

          if (shoesIt && !shoesUnderBottom) {
            const sw = await getGarmentSwatch(shoesIt);
            await compositeBriarShoe(pickBriarShoeKey(shoesIt), sw.rgb);
          }

          if (!cancelled) {
            ctx.putImageData(work, 0, 0);
            try {
              setMiniAvatarUrl(canvas.toDataURL('image/jpeg', 0.72));
            } catch {
              // ignore
            }
          }
        } catch {
          // ignore
        }
        return;
      }

      const effectiveSlots = effectiveAvatarSlots;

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
      let masksAtlas: ImageData;
      let shadesAtlas: ImageData;
      let beltSprite: ImageData;
      let sunSprite: ImageData;
      let eyeSprite: ImageData;
      let watchSprite: ImageData;
      let bracSprite: ImageData;
      let slidesSprite: ImageData;
      let detailAtlas: ImageData;

      try {
        [
          baseData,
          oxfData,
          polData,
          qncData,
          brkData,
          blzData,
          masksAtlas,
          shadesAtlas,
          beltSprite,
          sunSprite,
          eyeSprite,
          watchSprite,
          bracSprite,
          slidesSprite,
          detailAtlas,
        ] = await Promise.all([
          getTemplateImageData(tryonUrl('base_000_nat.jpg'), W2, H2),
          getTemplateImageData(tryonUrl('oxf_000_nat.jpg'), W2, H2),
          getTemplateImageData(tryonUrl('pol_000_nat.jpg'), W2, H2),
          getTemplateImageData(tryonUrl('qnc_000_nat.jpg'), W2, H2),
          getTemplateImageData(tryonUrl('brk_000_nat.jpg'), W2, H2),
          getTemplateImageData(tryonUrl('blz_000_nat.jpg'), W2, H2),
          getNativeSpriteData(tryonUrl('masks_atlas_2x.png')),
          getTemplateImageData(tryonUrl('shades_atlas.png'), W2, H2 * 3),
          getNativeSpriteData(tryonUrl('acc_belt_2x.png')),
          getNativeSpriteData(tryonUrl('acc_sunglasses_2x.png')),
          getNativeSpriteData(tryonUrl('acc_eyeglasses_2x.png')),
          getNativeSpriteData(tryonUrl('acc_watch_2x.png')),
          getNativeSpriteData(tryonUrl('acc_bracelet_2x.png')),
          getNativeSpriteData(tryonUrl('acc_slides.png')),
          getTemplateImageData(tryonUrl('detail_atlas_2x.webp'), W2, H2 * 3),
        ]);
      } catch {
        return;
      }
      if (cancelled) return;

      const out = new ImageData(new Uint8ClampedArray(baseData.data), W2, H2);
      const px = out.data;
      const bPx = baseData.data;
      const mAt = masksAtlas.data;
      const sAt = shadesAtlas.data;
      const dAt = detailAtlas.data;
      const BAND = W2 * H2 * 4;

      // Native 2x fabric micro-texture (knit / weave / twill) lifted from the hi-res studio photos.
      // Strength follows the garment's fabric so smooth jersey stays smooth and knits read as knits.
      const fabricDetailStrength = (it: ClosetItem | null | undefined): number => {
        if (!it) return 0.7;
        const t = `${it.name} ${it.subcategory} ${it.material} ${it.pattern}`.toLowerCase();
        if (/puffer|down |rain|shell|nylon|parka|packable|anorak|windbreaker/.test(t)) return 0.25;
        if (/knit|waffle|textured|cable|sweater|cashmere|merino|wool|donegal|fair ?isle|ribbed|crochet|boucle|fleece|corduroy|cord /.test(t)) return 1.15;
        if (/oxford|linen|chambray|flannel|seersucker|tweed|twill|denim|jean|chino|cord/.test(t)) return 0.9;
        if (/pique|piqué|jersey|performance|tech|stretch|dri|poly/.test(t)) return 0.5;
        return 0.7;
      };
      const detailAt = (off: number, strength: number): number =>
        strength > 0 ? ((dAt[off] - 128) * strength) / 180 : 0;

      // Helper: classify any `topItem` accurately into short-sleeve vs long-sleeve and crewneck vs collared!
      // Canonical edited subcategories (Polos, T-Shirts, Oxfords, Dress Shirts, Short-Sleeve Shirts, Casual Shirts)
      // always take precedence over keywords in `item.name`.
      const classifyTopSilhouette = (it: ClosetItem) => {
        const subOnly = it.subcategory.trim().toLowerCase();
        if (subOnly === 'polos') {
          return { longSleeve: false, crewneckLongSleeve: false, hasCollar: true, isPolo: true, isTeeLike: false };
        }
        if (subOnly === 't-shirts') {
          return { longSleeve: false, crewneckLongSleeve: false, hasCollar: false, isPolo: false, isTeeLike: true };
        }
        if (subOnly === 'short-sleeve shirts') {
          return { longSleeve: false, crewneckLongSleeve: false, hasCollar: true, isPolo: false, isTeeLike: false };
        }
        if (subOnly === 'oxfords' || subOnly === 'dress shirts' || subOnly === 'casual shirts') {
          return { longSleeve: true, crewneckLongSleeve: false, hasCollar: true, isPolo: false, isTeeLike: false };
        }
        const sub = `${it.subcategory} ${it.name}`.toLowerCase();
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

      // Accurate open-toe slide/sandal classifier (NEVER matches "Sneaker Sliders"!)
      const isOpenSlideOrSandal = (it: ClosetItem): boolean => {
        const catSub = it.subcategory.trim().toLowerCase();
        if (catSub === 'sandals & slides') return true;
        if (catSub === 'sneakers' || catSub === 'loafers' || catSub === 'boots' || catSub === 'dress shoes') {
          return false;
        }
        const fullTxt = `${it.subcategory} ${it.name}`.toLowerCase();
        if (catSub.includes('sneaker') || fullTxt.includes('sneaker')) return false;
        return (
          catSub.includes('sandal') ||
          catSub.includes('slide') ||
          /\b(slides|sandal|sandals|flip-flop|flip flop)\b/.test(fullTxt)
        );
      };

      const botSubOnly = bottomItem?.subcategory.trim().toLowerCase() ?? '';
      const botSub = `${bottomItem?.subcategory ?? ''} ${bottomItem?.name ?? ''}`.toLowerCase();
      const wearingShorts =
        Boolean(bottomItem) &&
        (botSubOnly === 'shorts' || botSubOnly === 'swim trunks'
          ? true
          : botSubOnly === 'chinos' || botSubOnly === 'jeans' || botSubOnly === 'trousers'
            ? false
            : botSub.includes('short') || botSub.includes('swim') || botSub.includes('trunk'));

      const outerSubOnly = outerItem?.subcategory.trim().toLowerCase() ?? '';
      const outerSub = outerItem ? `${outerItem.subcategory} ${outerItem.name}`.toLowerCase() : '';
      const wearingOpenBlazer =
        Boolean(outerItem) &&
        (outerSubOnly === 'blazers' || outerSubOnly === 'suits'
          ? true
          : outerSubOnly === 'sweaters' ||
              outerSubOnly === 'quarter-zips' ||
              outerSubOnly === 'hoodies' ||
              outerSubOnly === 'jackets' ||
              outerSubOnly === 'coats'
            ? false
            : outerItem!.category === 'Tailoring & Formal' ||
              outerSub.includes('blazer') ||
              outerSub.includes('suit') ||
              outerSub.includes('sport coat'));

      type UpperShapeKey =
        | 'vneck'
        | 'qzip'
        | 'hoodie'
        | 'puffer'
        | 'jacket'
        | 'coat'
        | 'parka'
        | 'ssbtn'
        | 'lspolo'
        | 'henley';
      type ShoeShapeKey = 'vivaia' | 'reef' | 'brunomarc' | 'olukai';

      // Classify outerwear & sweaters into exact studio shape sprites (vneck checked before quarter-zip;
      // technical/fleece/rain jackets checked before wool topcoat; blazers & hero sweaters keep their dedicated templates).
      const classifyOuterShape = (it: ClosetItem): UpperShapeKey | null => {
        if (wearingOpenBlazer) return null;
        if (HERO_UPPER_URLS[it.id] || FITTED_UPPER_META[it.id]) return null;
        const subOnly = it.subcategory.trim().toLowerCase();
        const txt = `${it.subcategory} ${it.name}`.toLowerCase();
        if (/v[- ]?neck/.test(txt)) return 'vneck';
        if (subOnly === 'quarter-zips' || /quarter[- ]?zip|half[- ]?zip|1\/4[- ]?zip/.test(txt)) {
          return 'qzip';
        }
        if (subOnly === 'hoodies' || /\bhoodie\b|\bhooded\b/.test(txt)) return 'hoodie';
        if (/\bpolo\b/.test(txt)) return 'lspolo';
        if (/puffer|\bdown\b|quilted/.test(txt) && !/\bvest\b/.test(txt)) return 'puffer';
        if (/parka|zaneck|anorak/.test(txt)) return 'parka';
        if (
          /technical|fleece|rain|windbreaker|shell|chore|overshirt|bomber|denim jacket|track|harrington|field jacket/.test(
            txt,
          ) &&
          !/\bvest\b/.test(txt)
        ) {
          return 'jacket';
        }
        if (subOnly === 'coats' || /topcoat|overcoat|trench|peacoat|\bcoat\b/.test(txt)) {
          return 'coat';
        }
        if ((subOnly === 'jackets' || /\bjacket\b/.test(txt)) && !/\bvest\b/.test(txt)) {
          return 'jacket';
        }
        return null;
      };

      // Classify standalone tops into exact studio shape sprites (short-sleeve button-down, long-sleeve polo, henley, hoodie).
      const classifyTopShape = (it: ClosetItem): UpperShapeKey | null => {
        if (HERO_UPPER_URLS[it.id] || FITTED_UPPER_META[it.id]) return null;
        const subOnly = it.subcategory.trim().toLowerCase();
        const txt = `${it.subcategory} ${it.name}`.toLowerCase();
        if (/\bhenley\b/.test(txt)) return 'henley';
        if (/\bpolo\b/.test(txt) && /(long[- ]?sleeve|knit polo)/.test(txt)) return 'lspolo';
        if (
          subOnly === 'short-sleeve shirts' ||
          ((/short[- ]?sleeve/.test(txt) || subOnly === 'short-sleeve shirt') &&
            !/\bpolo\b|\bt-?shirt\b|\btee\b/.test(txt))
        ) {
          return 'ssbtn';
        }
        if (/\bhoodie\b|\bhooded\b/.test(txt)) return 'hoodie';
        return null;
      };

      // Classify sneakers into exact studio shoe silhouettes (keeping slides, loafers, and leather dress shoes on their dedicated studio assets).
      const classifyShoeShape = (
        it: ClosetItem,
      ): { key: ShoeShapeKey; exactPhoto: boolean } | null => {
        if (isOpenSlideOrSandal(it)) return null;
        if (it.id === 'vivaia-urban-mesh-white') return { key: 'vivaia', exactPhoto: true };
        if (it.id === 'drive-9039') return { key: 'brunomarc', exactPhoto: true };
        if (it.id === 'drive-9040') return { key: 'olukai', exactPhoto: true };
        if (it.id === 'drive-8778' || it.id === 'drive-8845' || it.id === 'drive-8846') {
          return { key: 'reef', exactPhoto: false };
        }
        const subOnly = it.subcategory.trim().toLowerCase();
        const txt = `${it.subcategory} ${it.name}`.toLowerCase();
        if (subOnly === 'loafers' || subOnly === 'dress shoes' || subOnly === 'boots') return null;
        if (
          !/sneaker/.test(txt) &&
          /\b(loafer|moccasin|boat|oxford|dress|derby|boot|monk|brogue)\b/.test(txt)
        ) {
          return null;
        }
        if (/vivaia|slider|runner|running|athletic|trainer/.test(txt)) {
          return { key: 'vivaia', exactPhoto: false };
        }
        if (/bruno ?marc|dress sneaker|knit oxford|hybrid/.test(txt)) {
          return { key: 'brunomarc', exactPhoto: false };
        }
        if (/olukai|perforated|slip[- ]?on/.test(txt)) {
          return { key: 'olukai', exactPhoto: false };
        }
        return { key: 'reef', exactPhoto: false };
      };

      const fittedBottomId: string | null =
        bottomItem && wearingShorts && FITTED_BOTTOM_IDS.has(bottomItem.id) ? bottomItem.id : null;
      const fittedTopMeta: FittedUpperMeta | null = topItem ? (FITTED_UPPER_META[topItem.id] ?? null) : null;
      const fittedOuterMeta: FittedUpperMeta | null =
        outerItem && !wearingOpenBlazer ? (FITTED_UPPER_META[outerItem.id] ?? null) : null;

      const outerShapeKey: UpperShapeKey | null = outerItem ? classifyOuterShape(outerItem) : null;
      const topShapeKey: UpperShapeKey | null = topItem && !outerItem ? classifyTopShape(topItem) : null;
      const outerIsOpenShape =
        outerShapeKey === 'puffer' ||
        outerShapeKey === 'jacket' ||
        outerShapeKey === 'coat' ||
        outerShapeKey === 'parka';
      const shoeShapeSpec = shoesItem ? classifyShoeShape(shoesItem) : null;

      const isQuarterZipOuter =
        Boolean(outerItem) &&
        !wearingOpenBlazer &&
        !outerShapeKey &&
        !fittedOuterMeta &&
        (outerSubOnly === 'quarter-zips'
          ? true
          : outerSubOnly === 'sweaters' ||
              outerSubOnly === 'hoodies' ||
              outerSubOnly === 'jackets' ||
              outerSubOnly === 'coats'
            ? false
            : outerSub.includes('quarter') || outerSub.includes('half-zip') || outerSub.includes('half zip'));

      const isNaturalOpenJacket =
        Boolean(outerItem) &&
        !wearingOpenBlazer &&
        !isQuarterZipOuter &&
        !fittedOuterMeta &&
        (outerSubOnly === 'jackets' || outerSubOnly === 'coats'
          ? true
          : outerSubOnly === 'sweaters' || outerSubOnly === 'hoodies'
            ? false
            : outerItem!.category === 'Outerwear' ||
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
        !outerShapeKey &&
        !fittedOuterMeta &&
        (layerStyleOverride === 'open' ||
          (layerStyleOverride === 'auto' && isNaturalOpenJacket && Boolean(topItem)));

      const topSil = topItem ? classifyTopSilhouette(topItem) : null;
      const willHaveLongSleeves = outerItem
        ? fittedOuterMeta
          ? fittedOuterMeta.longSleeve
          : outerShapeKey
            ? true
            : !outerSub.includes('vest') || Boolean(topSil?.longSleeve)
        : fittedTopMeta
          ? fittedTopMeta.longSleeve
          : topShapeKey
            ? topShapeKey !== 'ssbtn'
            : Boolean(topSil?.longSleeve);

      const [
        bottomSwatch,
        outerShapeSprite,
        topShapeSprite,
        shoeShapeSprite,
        fittedBottomSprite,
        fittedTopSprite,
        fittedOuterSprite,
      ] = await Promise.all([
        bottomItem ? getGarmentSwatch(bottomItem) : Promise.resolve(null),
        outerShapeKey
          ? getNativeSpriteData(tryonUrl(`shape_${outerShapeKey}.webp`)).catch(() => null)
          : Promise.resolve(null),
        topShapeKey
          ? getNativeSpriteData(tryonUrl(`shape_${topShapeKey}.webp`)).catch(() => null)
          : Promise.resolve(null),
        shoeShapeSpec
          ? getNativeSpriteData(tryonUrl(`shoe_${shoeShapeSpec.key}.png`)).catch(() => null)
          : Promise.resolve(null),
        fittedBottomId
          ? getNativeSpriteData(tryonUrl(`items/${fittedBottomId}.webp`)).catch(() => null)
          : Promise.resolve(null),
        fittedTopMeta && topItem
          ? getNativeSpriteData(tryonUrl(`items/${topItem.id}.webp`)).catch(() => null)
          : Promise.resolve(null),
        fittedOuterMeta && outerItem
          ? getNativeSpriteData(tryonUrl(`items/${outerItem.id}.webp`)).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (cancelled) return;

      // Exact foreground-unmixing helper: when the canvas pixel `px` comes from a studio template
      // photo `I = a * F_old + (1 - a) * B`, subtracting `a * F_old` (clamped to `[0, 255*(1-a)]`)
      // removes 100% of the old garment color along the 1-2px anti-aliased edge, yielding pure
      // `a * C_new + (1 - a) * B` with zero beige/grey spill and zero runtime color guessing!
      const blendUnmixed = (
        idx: number,
        a: number,
        nr: number,
        ng: number,
        nb: number,
        oldRgb: readonly [number, number, number] | null,
        baseShade: number,
      ) => {
        if (a >= 0.996 || !oldRgb) {
          px[idx] = Math.round(px[idx] * (1 - a) + nr * a);
          px[idx + 1] = Math.round(px[idx + 1] * (1 - a) + ng * a);
          px[idx + 2] = Math.round(px[idx + 2] * (1 - a) + nb * a);
          return;
        }
        const maxB = 255 * (1 - a);
        const br = Math.max(0, Math.min(maxB, px[idx] - a * oldRgb[0] * baseShade));
        const bg = Math.max(0, Math.min(maxB, px[idx + 1] - a * oldRgb[1] * baseShade));
        const bb = Math.max(0, Math.min(maxB, px[idx + 2] - a * oldRgb[2] * baseShade));
        px[idx] = Math.min(255, Math.round(br + nr * a));
        px[idx + 1] = Math.min(255, Math.round(bg + ng * a));
        px[idx + 2] = Math.min(255, Math.round(bb + nb * a));
      };

      // Calibrated unit-shade (shade=1.0) template foreground RGBs for exact edge unmixing.
      const TPL_OLD_RGB = {
        tee: [206.2, 207.2, 206.2] as const,
        pol: [216.9, 202.8, 186.6] as const,
        oxf: [224.0, 224.0, 221.0] as const,
        qnc: [98.6, 111.8, 112.8] as const,
        pants: [103.2, 92.0, 91.0] as const,
        shorts: [42.4, 44.5, 60.0] as const,
      };

      // 0. STUDIO SILHOUETTE PREP AT 2X RETINA
      // Single top, no outer layer: start from the hi-res studio photo whose garment silhouette
      // matches the selected top (polo / oxford / crew sweater / hero photo). When a dedicated
      // v30 shape sprite or v31 pre-fitted cutout handles the top or outer layer, keep `baseData`
      // crisp and clear only the regions replaced by the sprite.
      const topNoOuter = Boolean(topItem && topSil && !outerItem);
      const keepBaseTeeForOpenOuter = Boolean(outerIsOpenShape && outerShapeSprite && !topItem);
      const topNeedsTeeHemFill = Boolean(
        !keepBaseTeeForOpenOuter &&
          ((topNoOuter &&
            (Boolean(topShapeSprite) ||
              Boolean(fittedTopSprite && fittedTopMeta && fittedTopMeta.kind !== 'tee') ||
              Boolean(topSil && (topSil.hasCollar || topSil.longSleeve)))) ||
            outerItem),
      );
      const TEE_HEM_FILL_Y0 = 428;
      if (topNoOuter && (topShapeSprite || fittedTopSprite)) {
        if (willHaveLongSleeves) {
          for (let y2 = 154 * 2; y2 < 450 * 2; y2++) {
            const y = y2 * 0.5;
            for (let x2 = 148 * 2; x2 < 492 * 2; x2++) {
              const idx = (y2 * W2 + x2) * 4;
              const armA = mAt[BAND + idx + 1] / 255;
              const teeClr =
                fittedTopSprite && y < TEE_HEM_FILL_Y0
                  ? (mAt[idx] / 255) * (1 - mAt[BAND + idx + 2] / 255)
                  : 0;
              const clr = Math.max(armA, teeClr);
              if (clr > 0.004) {
                px[idx] = Math.round(px[idx] * (1 - clr) + 255 * clr);
                px[idx + 1] = Math.round(px[idx + 1] * (1 - clr) + 255 * clr);
                px[idx + 2] = Math.round(px[idx + 2] * (1 - clr) + 255 * clr);
              }
            }
          }
        }
      } else if (topNoOuter && topItem && topSil) {
        const heroUrl0 = HERO_UPPER_URLS[topItem.id];
        let uTpl: ImageData | null = null;
        let uMaxY = 431;
        let uArmMaxY = 431;
        let isOxfUnderlay = false;
        if (heroUrl0) {
          uTpl = await getTemplateImageData(heroUrl0, W2, H2);
          if (cancelled) return;
          if (topSil.longSleeve) uArmMaxY = 470;
        } else if (topSil.longSleeve) {
          if (topSil.crewneckLongSleeve) {
            uTpl = qncData;
            uArmMaxY = 470;
          } else {
            uTpl = oxfData;
            uMaxY = 490;
            uArmMaxY = 490;
            isOxfUnderlay = true;
          }
        } else if (topSil.hasCollar) {
          uTpl = polData;
        }
        if (uTpl) {
          const uPx = uTpl.data;
          const yEnd2 = Math.max(uMaxY, uArmMaxY) * 2;
          for (let y2 = 154 * 2; y2 < yEnd2; y2++) {
            const y = y2 * 0.5;
            for (let x2 = 148 * 2; x2 < 492 * 2; x2++) {
              const x = x2 * 0.5;
              if (y >= uMaxY && x >= 234 && x <= 404) continue;
              const idx = (y2 * W2 + x2) * 4;
              // Keep base photo's pure-white studio backdrop in oxford arm-torso slits (oxf has grey studio shadow there).
              if (isOxfUnderlay && mAt[idx + 2] === 0) {
                const bDiff = Math.max(255 - bPx[idx], 255 - bPx[idx + 1], 255 - bPx[idx + 2]);
                if (bDiff < 12) continue;
              }
              const d = Math.max(
                Math.abs(uPx[idx] - bPx[idx]),
                Math.abs(uPx[idx + 1] - bPx[idx + 1]),
                Math.abs(uPx[idx + 2] - bPx[idx + 2]),
              );
              if (d <= 3) continue;
              const w = d >= 12 ? 1 : (d - 3) / 9;
              px[idx] = Math.round(px[idx] * (1 - w) + uPx[idx] * w);
              px[idx + 1] = Math.round(px[idx + 1] * (1 - w) + uPx[idx + 1] * w);
              px[idx + 2] = Math.round(px[idx + 2] * (1 - w) + uPx[idx + 2] * w);
            }
          }
        }
      } else if (topItem || outerItem) {
        const pPx0 = polData.data;
        const oPx0 = oxfData.data;
        const clearBaseTee = !keepBaseTeeForOpenOuter;
        for (let y2 = 154 * 2; y2 < 445 * 2; y2++) {
          const y = y2 * 0.5;
          for (let x2 = 148 * 2; x2 < 492 * 2; x2++) {
            const x = x2 * 0.5;
            const idx = (y2 * W2 + x2) * 4;
            if (clearBaseTee && y < TEE_HEM_FILL_Y0 && ((x >= 238 && x <= 400) || y < 255)) {
              const teeA = mAt[idx] / 255;
              const pntA = mAt[BAND + idx + 2] / 255;
              const clr = teeA * (1 - pntA);
              if (clr > 0.004) {
                px[idx] = Math.round(px[idx] * (1 - clr) + 255 * clr);
                px[idx + 1] = Math.round(px[idx + 1] * (1 - clr) + 255 * clr);
                px[idx + 2] = Math.round(px[idx + 2] * (1 - clr) + 255 * clr);
              }
            }
            if (clearBaseTee && topSil?.hasCollar && !wearingOpenBlazer) {
              if (y >= 154 && y <= 212 && x >= 292 && x <= 346) {
                const nSrc =
                  outerShapeSprite && topSil.isPolo && !topSil.longSleeve
                    ? pPx0
                    : topSil.longSleeve || outerItem
                      ? oPx0
                      : pPx0;
                px[idx] = nSrc[idx];
                px[idx + 1] = nSrc[idx + 1];
                px[idx + 2] = nSrc[idx + 2];
              }
              if (!willHaveLongSleeves && y >= 280 && (x <= 253 || x >= 387) && mAt[BAND + idx + 2] === 0) {
                const pr = pPx0[idx];
                const pg = pPx0[idx + 1];
                const pb = pPx0[idx + 2];
                if (pr > 105 && pr - pg >= 22 && pr - pb >= 40) {
                  px[idx] = pr;
                  px[idx + 1] = pg;
                  px[idx + 2] = pb;
                }
              }
            } else if (clearBaseTee && !wearingOpenBlazer && y <= 194 && x >= 286 && x <= 350) {
              px[idx] = bPx[idx];
              px[idx + 1] = bPx[idx + 1];
              px[idx + 2] = bPx[idx + 2];
            }
            if (willHaveLongSleeves) {
              const armA = mAt[BAND + idx + 1] / 255;
              if (armA > 0.004) {
                px[idx] = Math.round(px[idx] * (1 - armA) + 255 * armA);
                px[idx + 1] = Math.round(px[idx + 1] * (1 - armA) + 255 * armA);
                px[idx + 2] = Math.round(px[idx + 2] * (1 - armA) + 255 * armA);
              }
            }
          }
        }
      }

      // Base photo's grey tee hem + its cast shadow peek below shorter tops and layered outer hems:
      // mirror clean trouser/shorts fabric upward across both the tee hem and its shadow band so
      // the waistband reads cleanly as trousers with zero grey or white horizontal line.
      if (topNeedsTeeHemFill) {
        const hemSrc = wearingShorts ? polData.data : bPx;
        for (let x2 = 234 * 2; x2 < 404 * 2; x2++) {
          let yTeeEnd2 = -1;
          for (let y2 = 452 * 2; y2 >= TEE_HEM_FILL_Y0 * 2; y2--) {
            if (mAt[(y2 * W2 + x2) * 4] > 6) {
              yTeeEnd2 = y2;
              break;
            }
          }
          if (yTeeEnd2 < 0) continue;
          const fillEnd2 = Math.min(456 * 2, yTeeEnd2 + 7);
          for (let y2 = TEE_HEM_FILL_Y0 * 2; y2 <= fillEnd2; y2++) {
            const idx = (y2 * W2 + x2) * 4;
            const fade = y2 <= yTeeEnd2 + 3 ? 1 : (fillEnd2 - y2) / 4;
            const sy2 = Math.min(H2 - 1, fillEnd2 + 4 + Math.max(0, fillEnd2 - y2));
            const sIdx = (sy2 * W2 + x2) * 4;
            px[idx] = Math.round(px[idx] * (1 - fade) + hemSrc[sIdx] * fade);
            px[idx + 1] = Math.round(px[idx + 1] * (1 - fade) + hemSrc[sIdx + 1] * fade);
            px[idx + 2] = Math.round(px[idx + 2] * (1 - fade) + hemSrc[sIdx + 2] * fade);
          }
        }
      }

      // 1. SHOES & LOWER BODY AT 2X RETINA (Curved Ankle Cuff Break + Photorealistic Studio Footwear)
      const wearingSlides = Boolean(shoesItem && isOpenSlideOrSandal(shoesItem));
      const useDedicatedShoeSprite = Boolean(shoesItem && shoeShapeSpec && shoeShapeSprite);

      if (!wearingShorts && !wearingSlides && !useDedicatedShoeSprite && (shoesItem || bottomItem)) {
        // Lay down neutral cream sneaker & crisp white midsole base below curved cuff top (y=775..838) so zero tan cuff bleed!
        const qPxShoe = qncData.data;
        for (let y2 = 775 * 2; y2 < 839 * 2; y2++) {
          for (let x2 = 215 * 2; x2 < 425 * 2; x2++) {
            const idx = (y2 * W2 + x2) * 4;
            const qDiff = Math.max(255 - qPxShoe[idx], 255 - qPxShoe[idx + 1], 255 - qPxShoe[idx + 2]);
            const bDiff = Math.max(255 - bPx[idx], 255 - bPx[idx + 1], 255 - bPx[idx + 2]);
            if (qDiff > 16 || bDiff > 16) {
              px[idx] = qPxShoe[idx];
              px[idx + 1] = qPxShoe[idx + 1];
              px[idx + 2] = qPxShoe[idx + 2];
            }
          }
        }
      }

      // Helper to composite photorealistic 2x Pool Slides (`acc_slides.png`) seamlessly onto studio floor!
      const compositeStudioSlides = (swShoe: GarmentSwatchData) => {
        const SX0 = 200 * 2;
        const SY0 = 760 * 2;
        const SW = slidesSprite.width;
        const SH = Math.floor(slidesSprite.height / 2);
        const slPx = slidesSprite.data;
        const isDarkBlackSlide =
          Math.max(swShoe.rgb[0], swShoe.rgb[1], swShoe.rgb[2]) < 58;

        for (let dy = 0; dy < SH; dy++) {
          const gy2 = SY0 + dy;
          if (gy2 >= H2) continue;
          for (let dx = 0; dx < SW; dx++) {
            const gx2 = SX0 + dx;
            if (gx2 >= W2) continue;
            const sIdx = (dy * SW + dx) * 4;
            const a = slPx[sIdx + 3] / 255;
            if (a < 0.005) continue;

            let sr = slPx[sIdx];
            let sg = slPx[sIdx + 1];
            let sb = slPx[sIdx + 2];

            if (!isDarkBlackSlide) {
              const strapW = slPx[((SH + dy) * SW + dx) * 4] / 255;
              if (strapW > 0.02) {
                const luma = 0.299 * sr + 0.587 * sg + 0.114 * sb;
                const sh = Math.max(0.38, Math.min(1.45, luma / 62));
                const tr = Math.min(255, swShoe.rgb[0] * sh);
                const tg = Math.min(255, swShoe.rgb[1] * sh);
                const tb = Math.min(255, swShoe.rgb[2] * sh);
                sr = sr * (1 - strapW) + tr * strapW;
                sg = sg * (1 - strapW) + tg * strapW;
                sb = sb * (1 - strapW) + tb * strapW;
              }
            }

            const dIdx = (gy2 * W2 + gx2) * 4;
            px[dIdx] = Math.round(px[dIdx] * (1 - a) + sr * a);
            px[dIdx + 1] = Math.round(px[dIdx + 1] * (1 - a) + sg * a);
            px[dIdx + 2] = Math.round(px[dIdx + 2] * (1 - a) + sb * a);
          }
        }
      };

      // Helper to composite exact v30 2x Studio Shoe Silhouettes (`shoe_vivaia/reef/brunomarc/olukai.png`)
      // cleanly below trousers OR onto bare ankles with shorts — zero old navy sneaker bleed or tongue bump!
      const compositeShoeShapeSprite = (
        sprite: ImageData,
        swShoe: GarmentSwatchData,
        exactPhoto: boolean,
        isShortsMode: boolean,
      ) => {
        const SX0 = 420;
        const SY0 = 1525;
        const SW = sprite.width;
        const SH = Math.floor(sprite.height / 2);
        const sPx = sprite.data;
        const effShoeR =
          swShoe.rgb[0] > 214 ? Math.round(214 + (swShoe.rgb[0] - 214) * 0.35) : swShoe.rgb[0];
        const effShoeG =
          swShoe.rgb[1] > 214 ? Math.round(214 + (swShoe.rgb[1] - 214) * 0.35) : swShoe.rgb[1];
        const effShoeB =
          swShoe.rgb[2] > 214 ? Math.round(214 + (swShoe.rgb[2] - 214) * 0.35) : swShoe.rgb[2];

        if (isShortsMode) {
          // Clear pol_000_nat's cream sneaker & tall tongue ONLY where the old shoe sat (never overwrite
          // the light studio floor with pure white!), and extend true rosy bare-ankle skin smoothly down
          // into the shoe collar without protruding past the ankle width.
          const pPx = polData.data;
          for (let dx = 0; dx < SW; dx++) {
            const gx2 = SX0 + dx;
            let ym = -1;
            for (let dy = 39; dy >= 0; dy--) {
              const pIdx = ((SY0 + dy) * W2 + gx2) * 4;
              if (pPx[pIdx] - pPx[pIdx + 2] >= 34 && pPx[pIdx] - pPx[pIdx + 1] >= 14) {
                ym = dy;
                break;
              }
            }
            const hasAnkleTop =
              ym >= 0 &&
              pPx[(SY0 * W2 + gx2) * 4] - pPx[(SY0 * W2 + gx2) * 4 + 2] >= 28;
            const ymClean = hasAnkleTop ? Math.max(0, ym - 6) : -1;
            const skinSrcIdx = ((SY0 + Math.max(0, ymClean - 2)) * W2 + gx2) * 4;
            for (let dy = hasAnkleTop ? ymClean + 1 : 12; dy < SH; dy++) {
              const gy2 = SY0 + dy;
              const dIdx = (gy2 * W2 + gx2) * 4;
              // Match exact per-row studio floor brightness so there is zero horizontal lighting step!
              const rowFlIdx = (gy2 * W2 + 422) * 4;
              const flR = pPx[rowFlIdx];
              const flG = pPx[rowFlIdx + 1];
              const flB = pPx[rowFlIdx + 2];
              const pDiff = Math.max(
                Math.abs(pPx[dIdx] - flR),
                Math.abs(pPx[dIdx + 1] - flG),
                Math.abs(pPx[dIdx + 2] - flB),
              );
              const isAnkleEdgeSkin =
                dy < 36 && pPx[dIdx] - pPx[dIdx + 2] >= 28 && pPx[dIdx] - pPx[dIdx + 1] >= 11;
              if (hasAnkleTop && dy <= Math.min(35, ymClean + 24)) {
                if (pDiff >= 6) {
                  px[dIdx] = pPx[skinSrcIdx];
                  px[dIdx + 1] = pPx[skinSrcIdx + 1];
                  px[dIdx + 2] = pPx[skinSrcIdx + 2];
                }
              } else if (!isAnkleEdgeSkin && pDiff >= 8) {
                px[dIdx] = flR;
                px[dIdx + 1] = flG;
                px[dIdx + 2] = flB;
              }
            }
          }
        } else {
          // Clear base_000_nat's old navy sneaker below the trouser cuff so sleeker silhouettes never show navy edges.
          for (let dx = 0; dx < SW; dx++) {
            const gx2 = SX0 + dx;
            let ym = -1;
            for (let dy = 34; dy >= 0; dy--) {
              const gy2 = SY0 + dy;
              const bIdx = (gy2 * W2 + gx2) * 4;
              const luma = 0.299 * bPx[bIdx] + 0.587 * bPx[bIdx + 1] + 0.114 * bPx[bIdx + 2];
              if (bPx[bIdx] - bPx[bIdx + 2] >= 3 && luma >= 65 && luma <= 155) {
                ym = dy;
                break;
              }
            }
            const cuffSrcIdx = ym >= 0 ? ((SY0 + Math.max(0, ym - 2)) * W2 + gx2) * 4 : -1;
            for (let dy = Math.max(20, ym + 1); dy < SH; dy++) {
              const dIdx = ((SY0 + dy) * W2 + gx2) * 4;
              if (ym >= 0 && dy <= ym + 6) {
                // Extend selected (or default) trouser color 6px downward over base's old navy shoe collar!
                px[dIdx] = px[cuffSrcIdx];
                px[dIdx + 1] = px[cuffSrcIdx + 1];
                px[dIdx + 2] = px[cuffSrcIdx + 2];
              } else {
                px[dIdx] = 255;
                px[dIdx + 1] = 255;
                px[dIdx + 2] = 255;
              }
            }
          }
        }

        for (let dy = 0; dy < SH; dy++) {
          const gy2 = SY0 + dy;
          if (gy2 >= H2) continue;
          for (let dx = 0; dx < SW; dx++) {
            const gx2 = SX0 + dx;
            if (gx2 >= W2) continue;
            const sIdx = (dy * SW + dx) * 4;
            const a = sPx[sIdx + 3] / 255;
            if (a < 0.005) continue;

            let sr = sPx[sIdx];
            let sg = sPx[sIdx + 1];
            let sb = sPx[sIdx + 2];

            if (!exactPhoto) {
              const bIdx = ((SH + dy) * SW + dx) * 4;
              const um = sPx[bIdx] / 255;
              if (um > 0.01) {
                const sh = sPx[bIdx + 1] / 180;
                const tr = Math.min(255, effShoeR * sh);
                const tg = Math.min(255, effShoeG * sh);
                const tb = Math.min(255, effShoeB * sh);
                sr = sr * (1 - um) + tr * um;
                sg = sg * (1 - um) + tg * um;
                sb = sb * (1 - um) + tb * um;
              }
            }

            const dIdx = (gy2 * W2 + gx2) * 4;
            px[dIdx] = Math.round(px[dIdx] * (1 - a) + sr * a);
            px[dIdx + 1] = Math.round(px[dIdx + 1] * (1 - a) + sg * a);
            px[dIdx + 2] = Math.round(px[dIdx + 2] * (1 - a) + sb * a);
          }
        }
      };

      const swShoeGlobal = shoesItem ? await getGarmentSwatch(shoesItem) : null;
      if (cancelled) return;

      if (shoesItem && swShoeGlobal && !wearingShorts && !useDedicatedShoeSprite) {
        const shoeSub = `${shoesItem.subcategory} ${shoesItem.name}`.toLowerCase();
        const swShoe = swShoeGlobal;
        // Cap bright white sneaker/shoe albedo at 228 so studio lace, tongue & stitch shadows stay crisp!
        const effShoeR = swShoe.rgb[0] > 214 ? Math.round(214 + (swShoe.rgb[0] - 214) * 0.35) : swShoe.rgb[0];
        const effShoeG = swShoe.rgb[1] > 214 ? Math.round(214 + (swShoe.rgb[1] - 214) * 0.35) : swShoe.rgb[1];
        const effShoeB = swShoe.rgb[2] > 214 ? Math.round(214 + (swShoe.rgb[2] - 214) * 0.35) : swShoe.rgb[2];

        if (wearingSlides) {
          compositeStudioSlides(swShoe);
        } else if (
          shoeSub.includes('loafer') ||
          shoeSub.includes('moccasin') ||
          shoeSub.includes('boat') ||
          shoeSub.includes('oxford') ||
          shoeSub.includes('dress') ||
          shoeSub.includes('derby') ||
          shoeSub.includes('boot')
        ) {
          const isLoaf =
            shoeSub.includes('loafer') || shoeSub.includes('moccasin') || shoeSub.includes('boat');
          const srcPx = (isLoaf ? brkData : blzData).data;
          const refDiv = isLoaf ? 92 : 88;
          for (let y2 = 776 * 2; y2 < 839 * 2; y2++) {
            for (let x2 = 215 * 2; x2 < 422 * 2; x2++) {
              const idx = (y2 * W2 + x2) * 4;
              const r = srcPx[idx];
              const g = srcPx[idx + 1];
              const b = srcPx[idx + 2];
              const diff = Math.max(255 - r, 255 - g, 255 - b);
              if (diff > 22) {
                const aS = smoothstep(22, 46, diff);
                const shade = Math.max(0.38, Math.min(1.36, (0.299 * r + 0.587 * g + 0.114 * b) / refDiv));
                const nr = Math.min(255, Math.round(effShoeR * shade));
                const ng = Math.min(255, Math.round(effShoeG * shade));
                const nb = Math.min(255, Math.round(effShoeB * shade));
                px[idx] = Math.round(px[idx] * (1 - aS) + nr * aS);
                px[idx + 1] = Math.round(px[idx + 1] * (1 - aS) + ng * aS);
                px[idx + 2] = Math.round(px[idx + 2] * (1 - aS) + nb * aS);
              }
            }
          }
        } else {
          // Clean 2x Studio Sneakers via `alpha_sneakers` + `sh_sneakers` (preserves crisp white rubber midsole & laces!)
          for (let y2 = 772 * 2; y2 < 836 * 2; y2++) {
            for (let x2 = 215 * 2; x2 < 425 * 2; x2++) {
              const idx = (y2 * W2 + x2) * 4;
              const snkA = mAt[2 * BAND + idx + 1] / 255;
              if (snkA < 0.004) continue;
              const shade = sAt[2 * BAND + idx] / 180 + detailAt(2 * BAND + idx, 0.8);
              const nr = Math.min(255, Math.round(effShoeR * shade));
              const ng = Math.min(255, Math.round(effShoeG * shade));
              const nb = Math.min(255, Math.round(effShoeB * shade));
              px[idx] = Math.round(px[idx] * (1 - snkA) + nr * snkA);
              px[idx + 1] = Math.round(px[idx + 1] * (1 - snkA) + ng * snkA);
              px[idx + 2] = Math.round(px[idx + 2] * (1 - snkA) + nb * snkA);
            }
          }
        }
      }

      if (wearingShorts && bottomItem && bottomSwatch) {
        const pPx = polData.data;
        for (let y2 = 438 * 2; y2 < H2; y2++) {
          const x0 = y2 < 505 * 2 ? 234 * 2 : 210 * 2;
          const x1 = y2 < 505 * 2 ? 404 * 2 : 430 * 2;
          for (let x2 = x0; x2 < x1; x2++) {
            const idx = (y2 * W2 + x2) * 4;
            px[idx] = pPx[idx];
            px[idx + 1] = pPx[idx + 1];
            px[idx + 2] = pPx[idx + 2];
          }
        }
        if (fittedBottomSprite) {
          const fbPx = fittedBottomSprite.data;
          const fbW = fittedBottomSprite.width;
          const fbH = fittedBottomSprite.height;
          const keepDefaultTee = !topItem && !outerItem && !beltItem;
          for (let dy = 0; dy < fbH; dy++) {
            const gy2 = FITTED_BOTTOM_Y0 + dy;
            if (gy2 >= H2) continue;
            for (let dx = 0; dx < fbW; dx++) {
              const gx2 = FITTED_BOTTOM_X0 + dx;
              if (gx2 >= W2) continue;
              const sIdx = (dy * fbW + dx) * 4;
              let a = fbPx[sIdx + 3] / 255;
              if (a < 0.004) continue;
              const dIdx = (gy2 * W2 + gx2) * 4;
              if (keepDefaultTee && gy2 < 450 * 2) {
                a *= 1 - mAt[dIdx] / 255;
                if (a < 0.004) continue;
              }
              px[dIdx] = Math.round(px[dIdx] * (1 - a) + fbPx[sIdx] * a);
              px[dIdx + 1] = Math.round(px[dIdx + 1] * (1 - a) + fbPx[sIdx + 1] * a);
              px[dIdx + 2] = Math.round(px[dIdx + 2] * (1 - a) + fbPx[sIdx + 2] * a);
            }
          }
        } else {
          for (let y2 = 426 * 2; y2 < 578 * 2; y2++) {
            const shRowY2 = beltItem && !wearingOpenBlazer && y2 < 441 * 2 ? 441 * 2 : y2;
            const inHemFillS = topNeedsTeeHemFill && y2 >= TEE_HEM_FILL_Y0 * 2 && y2 < 456 * 2;
            for (let x2 = 220 * 2; x2 < 420 * 2; x2++) {
              const idx = (y2 * W2 + x2) * 4;
              let shA = mAt[2 * BAND + idx] / 255;
              if (inHemFillS && x2 >= 234 * 2 && x2 < 404 * 2) shA = Math.max(shA, mAt[idx] / 255);
              if (shA < 0.004) continue;
              const baseShade = sAt[BAND + (shRowY2 * W2 + x2) * 4 + 2] / 180;
              let tr = bottomSwatch.rgb[0];
              let tg = bottomSwatch.rgb[1];
              let tb = bottomSwatch.rgb[2];
              if (bottomSwatch.hasPattern && bottomSwatch.tile) {
                [tr, tg, tb] = samplePatternTile(bottomSwatch, x2, y2, 222 * 2, 438 * 2);
              }
              const nr = Math.min(255, Math.round(tr * baseShade));
              const ng = Math.min(255, Math.round(tg * baseShade));
              const nb = Math.min(255, Math.round(tb * baseShade));
              blendUnmixed(idx, shA, nr, ng, nb, TPL_OLD_RGB.shorts, baseShade);
            }
          }
        }
        // Footwear with shorts: slides, dedicated v30 sneaker silhouettes, loafers/dress shoes, or tinted sneakers!
        if (shoesItem && swShoeGlobal) {
          const shoeSub = `${shoesItem.subcategory} ${shoesItem.name}`.toLowerCase();
          const swShoe = swShoeGlobal;
          const effShoeR = swShoe.rgb[0] > 214 ? Math.round(214 + (swShoe.rgb[0] - 214) * 0.35) : swShoe.rgb[0];
          const effShoeG = swShoe.rgb[1] > 214 ? Math.round(214 + (swShoe.rgb[1] - 214) * 0.35) : swShoe.rgb[1];
          const effShoeB = swShoe.rgb[2] > 214 ? Math.round(214 + (swShoe.rgb[2] - 214) * 0.35) : swShoe.rgb[2];

          if (wearingSlides) {
            compositeStudioSlides(swShoe);
          } else if (useDedicatedShoeSprite && shoeShapeSpec && shoeShapeSprite) {
            compositeShoeShapeSprite(shoeShapeSprite, swShoe, shoeShapeSpec.exactPhoto, true);
          } else if (
            shoeSub.includes('loafer') ||
            shoeSub.includes('moccasin') ||
            shoeSub.includes('boat') ||
            shoeSub.includes('oxford') ||
            shoeSub.includes('dress') ||
            shoeSub.includes('derby') ||
            shoeSub.includes('boot')
          ) {
            const isLoaf =
              shoeSub.includes('loafer') || shoeSub.includes('moccasin') || shoeSub.includes('boat');
            const srcPx = (isLoaf ? brkData : blzData).data;
            const refDiv = isLoaf ? 92 : 88;
            for (let y2 = 779 * 2; y2 < 839 * 2; y2++) {
              for (let x2 = 215 * 2; x2 < 422 * 2; x2++) {
                const idx = (y2 * W2 + x2) * 4;
                const r = srcPx[idx];
                const g = srcPx[idx + 1];
                const b = srcPx[idx + 2];
                const diff = Math.max(255 - r, 255 - g, 255 - b);
                if (diff > 22) {
                  const aS = smoothstep(22, 46, diff);
                  const shade = Math.max(0.38, Math.min(1.36, (0.299 * r + 0.587 * g + 0.114 * b) / refDiv));
                  px[idx] = Math.round(px[idx] * (1 - aS) + Math.min(255, Math.round(effShoeR * shade)) * aS);
                  px[idx + 1] = Math.round(px[idx + 1] * (1 - aS) + Math.min(255, Math.round(effShoeG * shade)) * aS);
                  px[idx + 2] = Math.round(px[idx + 2] * (1 - aS) + Math.min(255, Math.round(effShoeB * shade)) * aS);
                }
              }
            }
          } else {
            for (let x2 = 215 * 2; x2 < 422 * 2; x2++) {
              let botShoeY2 = 0;
              for (let y2 = 838 * 2; y2 >= 774 * 2; y2--) {
                const idx = (y2 * W2 + x2) * 4;
                if (Math.max(255 - pPx[idx], 255 - pPx[idx + 1], 255 - pPx[idx + 2]) > 34) {
                  botShoeY2 = y2;
                  break;
                }
              }
              if (!botShoeY2) continue;
              for (let y2 = 775 * 2; y2 <= botShoeY2 - 16; y2++) {
                const idx = (y2 * W2 + x2) * 4;
                const r = pPx[idx];
                const g = pPx[idx + 1];
                const b = pPx[idx + 2];
                const d = Math.max(255 - r, 255 - g, 255 - b);
                if (d < 26 || (r > 105 && r - g >= 22 && r - b >= 40)) continue;
                const aS = smoothstep(26, 46, d);
                const shade = Math.max(0.5, Math.min(1.14, (0.299 * r + 0.587 * g + 0.114 * b) / 218));
                px[idx] = Math.round(px[idx] * (1 - aS) + Math.min(255, Math.round(effShoeR * shade)) * aS);
                px[idx + 1] = Math.round(px[idx + 1] * (1 - aS) + Math.min(255, Math.round(effShoeG * shade)) * aS);
                px[idx + 2] = Math.round(px[idx + 2] * (1 - aS) + Math.min(255, Math.round(effShoeB * shade)) * aS);
              }
            }
          }
        }
      } else {
        // Soft natural 1.5px ambient shadow right underneath the curved trouser cuff onto the shoe!
        if (!useDedicatedShoeSprite) {
          for (let y2 = 776 * 2; y2 < 790 * 2; y2++) {
            for (let x2 = 235 * 2; x2 < 405 * 2; x2++) {
              const idx = (y2 * W2 + x2) * 4;
              const curA = mAt[BAND + idx + 2] / 255;
              const aboveA = mAt[BAND + ((y2 - 3) * W2 + x2) * 4 + 2] / 255;
              const shCuff = aboveA * (1 - curA) * 0.085;
              if (shCuff > 0.003) {
                px[idx] = Math.round(px[idx] * (1 - shCuff));
                px[idx + 1] = Math.round(px[idx + 1] * (1 - shCuff));
                px[idx + 2] = Math.round(px[idx + 2] * (1 - shCuff));
              }
            }
          }
        }

        if (bottomItem && bottomSwatch) {
          // Full-Length Trousers / Jeans via 2x Retina `alpha_pants` + `sh_pants` (including curved cuff down to y=787!)
          const pantsDetail = fabricDetailStrength(bottomItem);
          for (let y2 = 424 * 2; y2 < 788 * 2; y2++) {
            const shRowY2 = beltItem && !wearingOpenBlazer && y2 < 441 * 2 ? 441 * 2 : y2;
            const inHemFill = topNeedsTeeHemFill && y2 >= TEE_HEM_FILL_Y0 * 2 && y2 < 456 * 2;
            for (let x2 = 215 * 2; x2 < 426 * 2; x2++) {
              const idx = (y2 * W2 + x2) * 4;
              let pntA = mAt[BAND + idx + 2] / 255;
              if (inHemFill && x2 >= 234 * 2 && x2 < 404 * 2) pntA = Math.max(pntA, mAt[idx] / 255);
              if (pntA < 0.004) continue;
              const sIdxP = BAND + (shRowY2 * W2 + x2) * 4 + 1;
              const baseShade = sAt[sIdxP] / 180;
              const shade = baseShade + detailAt(BAND + idx + 1, pantsDetail);
              let tr = bottomSwatch.rgb[0];
              let tg = bottomSwatch.rgb[1];
              let tb = bottomSwatch.rgb[2];
              if (bottomSwatch.hasPattern && bottomSwatch.tile) {
                [tr, tg, tb] = samplePatternTile(bottomSwatch, x2, y2, 215 * 2, 432 * 2);
              }
              const nr = Math.min(255, Math.round(tr * shade));
              const ng = Math.min(255, Math.round(tg * shade));
              const nb = Math.min(255, Math.round(tb * shade));
              blendUnmixed(idx, pntA, nr, ng, nb, TPL_OLD_RGB.pants, baseShade);
            }
          }
        } else if (shoesItem && !useDedicatedShoeSprite) {
          // Default grey base trousers: extend curved trouser cuff smoothly over selected shoes!
          for (let y2 = 771 * 2; y2 < 788 * 2; y2++) {
            for (let x2 = 235 * 2; x2 < 405 * 2; x2++) {
              const idx = (y2 * W2 + x2) * 4;
              const pntA = mAt[BAND + idx + 2] / 255;
              if (pntA < 0.004) continue;
              const shade = sAt[BAND + idx + 1] / 180;
              const nr = Math.min(255, Math.round(115 * shade));
              const ng = Math.min(255, Math.round(108 * shade));
              const nb = Math.min(255, Math.round(107 * shade));
              px[idx] = Math.round(px[idx] * (1 - pntA) + nr * pntA);
              px[idx + 1] = Math.round(px[idx + 1] * (1 - pntA) + ng * pntA);
              px[idx + 2] = Math.round(px[idx + 2] * (1 - pntA) + nb * pntA);
            }
          }
        }

        // Composite dedicated v30 studio shoe silhouette AFTER pants so trouser color sits seamlessly above the shoe collar!
        if (useDedicatedShoeSprite && shoeShapeSpec && shoeShapeSprite && swShoeGlobal) {
          compositeShoeShapeSprite(shoeShapeSprite, swShoeGlobal, shoeShapeSpec.exactPhoto, false);
        }
      }

      // Helper: check curved anatomical belt tuck boundary & 3D shirt-gathering crease at 2x Retina
      const BX0 = 234 * 2;
      const BY0 = 384 * 2;
      const BW = beltSprite.width;
      const BH = Math.floor(beltSprite.height / 2);
      const bSpPx = beltSprite.data;

      const checkBeltTuck2x = (x2: number, y2: number): [boolean, number] => {
        if (!beltItem || wearingOpenBlazer) return [false, 1.0];
        if (x2 >= 236 * 2 && x2 <= 402 * 2) {
          if (y2 >= BY0 + BH) return [true, 1.0];
          if (y2 >= BY0 && x2 >= BX0 && x2 < BX0 + BW) {
            const tIdx = ((BH + (y2 - BY0)) * BW + (x2 - BX0)) * 4 + 3;
            const tCode = bSpPx[tIdx];
            if (tCode >= 250) return [true, 1.0];
            if (tCode > 0) {
              const t = (tCode - 10) / 180;
              return [false, 1.04 - 0.19 * Math.pow(Math.max(0, t), 1.8)];
            }
          }
        }
        return [false, 1.0];
      };

      // 3. MULTI-LAYER UPPER BODY AT 2X RETINA (Dedicated Studio Shape Sprites + Exact Alpha Mattes)
      let isLongSleeve = false;
      let longSleeveTpl: ImageData | null = null;
      let longSleeveRgb: [number, number, number] | null = null;
      let longSleeveAlphaOffset = -1;
      let longSleeveShadeOffset = -1;
      let isHeroLongSleeve = false;
      let longSleeveShapeSprite: ImageData | null = null;
      let longSleeveShapeSw: GarmentSwatchData | null = null;
      let longSleeveShapeDet = 0.7;
      let longSleeveFittedSprite: ImageData | null = null;

      const UPPER_SHAPE_X0 = 300;
      const UPPER_SHAPE_Y0 = 250;

      // Helper to composite any of the 10 native 2x v30 upper shape sprites (`shape_<name>.webp`)
      // with smooth studio lighting, native 2x fabric texture, preserved metallic hardware, soft cast shadow,
      // and optional solo bare-neck/shoulder restoration over base_000_nat's grey crewneck tee.
      const compositeUpperShapeSprite = (
        sprite: ImageData,
        sw: GarmentSwatchData,
        item: ClosetItem,
        opts: { soloRestoreFromBot: boolean; applyBeltTuck: boolean; isLongSleeveShape: boolean },
      ) => {
        const sPx = sprite.data;
        const SW = sprite.width;
        const SH = Math.floor(sprite.height / 2);
        const detStrength = fabricDetailStrength(item);

        // When worn solo (no inner shirt), restore exact bare neck/chest skin, bare arms, and pure white
        // shoulder backdrop from the sprite's aligned bottom band wherever base's old grey tee sat!
        if (opts.soloRestoreFromBot) {
          for (let dy = 0; dy < SH; dy++) {
            const gy2 = UPPER_SHAPE_Y0 + dy;
            if (gy2 >= 840 || gy2 >= H2) continue;
            for (let dx = 0; dx < SW; dx++) {
              const gx2 = UPPER_SHAPE_X0 + dx;
              if (gx2 >= W2) continue;
              const dIdx = (gy2 * W2 + gx2) * 4;
              const topIdx = (dy * SW + dx) * 4;
              const a = sPx[topIdx + 3] / 255;
              const inNeckBox = gy2 >= 318 && gy2 <= 490 && gx2 >= 554 && gx2 <= 726;
              const neckW = inNeckBox
                ? smoothstep(318, 336, gy2) *
                  Math.min(smoothstep(554, 572, gx2), smoothstep(726, 708, gx2))
                : 0;
              const baseW = Math.max(mAt[dIdx] / 255, neckW);
              const rw = baseW * (1 - a);
              if (rw < 0.004) continue;
              const botIdx = ((SH + dy) * SW + dx) * 4;
              px[dIdx] = Math.round(px[dIdx] * (1 - rw) + sPx[botIdx] * rw);
              px[dIdx + 1] = Math.round(px[dIdx + 1] * (1 - rw) + sPx[botIdx + 1] * rw);
              px[dIdx + 2] = Math.round(px[dIdx + 2] * (1 - rw) + sPx[botIdx + 2] * rw);
            }
          }
        }

        for (let dy = 0; dy < SH; dy++) {
          const gy2 = UPPER_SHAPE_Y0 + dy;
          if (gy2 >= H2) continue;
          const y = gy2 * 0.5;
          for (let dx = 0; dx < SW; dx++) {
            const gx2 = UPPER_SHAPE_X0 + dx;
            if (gx2 >= W2) continue;
            const x = gx2 * 0.5;

            const [skipTuck, bMul] = opts.applyBeltTuck ? checkBeltTuck2x(gx2, gy2) : [false, 1.0];
            if (skipTuck) continue;

            const dIdx = (gy2 * W2 + gx2) * 4;
            const topIdx = (dy * SW + dx) * 4;
            const botIdx = ((SH + dy) * SW + dx) * 4;

            let a = sPx[topIdx + 3] / 255;
            // Soft 3px ambient cast shadow falling onto inner shirt, skin, belt, or trousers (skip pure studio white!)
            if (a < 0.99 && dy >= 3 && dx >= 3 && dx + 3 < SW) {
              const aUp = sPx[((dy - 3) * SW + dx) * 4 + 3] / 255;
              const aLt = sPx[(dy * SW + dx - 3) * 4 + 3] / 255;
              const aRt = sPx[(dy * SW + dx + 3) * 4 + 3] / 255;
              const csh = Math.max(aUp, aLt * 0.72, aRt * 0.72) * (1 - a);
              if (csh > 0.02) {
                const curDiff = Math.max(255 - px[dIdx], 255 - px[dIdx + 1], 255 - px[dIdx + 2]);
                if (curDiff > 10) {
                  const drop = 1 - csh * 0.16 * Math.min(1, (curDiff - 10) / 18);
                  px[dIdx] = Math.round(px[dIdx] * drop);
                  px[dIdx + 1] = Math.round(px[dIdx + 1] * drop);
                  px[dIdx + 2] = Math.round(px[dIdx + 2] * drop);
                }
              }
            }
            if (a < 0.004) continue;
            if (watchItem && opts.isLongSleeveShape && x >= 401) {
              a *= Math.max(0, Math.min(1, (435.5 - y) / 2.5));
              if (a < 0.004) continue;
            }

            const sh = (sPx[topIdx] / 180 + ((sPx[topIdx + 1] - 128) * detStrength) / 180) * bMul;
            let tr = sw.rgb[0];
            let tg = sw.rgb[1];
            let tb = sw.rgb[2];
            if (sw.isGraphic && sw.chest) {
              [tr, tg, tb] = blendChestGraphic(tr, tg, tb, sw, x, y);
            } else if (sw.hasPattern && sw.tile) {
              [tr, tg, tb] = samplePatternTile(sw, gx2, gy2, 200 * 2, 165 * 2);
            }

            let fr = Math.max(0, Math.min(255, tr * sh));
            let fg = Math.max(0, Math.min(255, tg * sh));
            let fb = Math.max(0, Math.min(255, tb * sh));

            const hw = sPx[topIdx + 2] / 255;
            if (hw > 0.01) {
              fr = fr * (1 - hw) + sPx[botIdx] * hw;
              fg = fg * (1 - hw) + sPx[botIdx + 1] * hw;
              fb = fb * (1 - hw) + sPx[botIdx + 2] * hw;
            }

            px[dIdx] = Math.round(px[dIdx] * (1 - a) + fr * a);
            px[dIdx + 1] = Math.round(px[dIdx + 1] * (1 - a) + fg * a);
            px[dIdx + 2] = Math.round(px[dIdx + 2] * (1 - a) + fb * a);
          }
        }
      };

      const topRenderedCopy =
        topItem && outerItem && !wearingOpenBlazer && !outerShapeSprite
          ? new Uint8ClampedArray(W2 * H2 * 4)
          : null;
      const topMask =
        topItem && outerItem && !wearingOpenBlazer && !outerShapeSprite
          ? new Uint8Array(W2 * H2)
          : null;

      // Helper to composite any of the 30 pre-fitted 2x studio upper cutouts (`public/tryon/items/<id>.webp`)
      // solo or layered, preserving exact plaids, stripes, prints, graphics, belt tuck shading & watch wrist clearance.
      const compositeFittedUpperSprite = (
        sprite: ImageData,
        opts: {
          clipForOuter: 'none' | 'shape' | 'classic';
          maxY?: number;
          applyBeltTuck: boolean;
          isLongSleeveItem: boolean;
          captureLayerCopy: boolean;
        },
      ) => {
        const sPx = sprite.data;
        const SW = sprite.width;
        const SH = sprite.height;
        for (let dy = 0; dy < SH; dy++) {
          const gy2 = FITTED_UPPER_Y0 + dy;
          if (gy2 >= H2) continue;
          const y = gy2 * 0.5;
          if (opts.maxY !== undefined && y >= opts.maxY) continue;
          for (let dx = 0; dx < SW; dx++) {
            const gx2 = FITTED_UPPER_X0 + dx;
            if (gx2 >= W2) continue;
            const x = gx2 * 0.5;

            const [skipTuck, bMul] = opts.applyBeltTuck ? checkBeltTuck2x(gx2, gy2) : [false, 1.0];
            if (skipTuck) continue;

            const dIdx = (gy2 * W2 + gx2) * 4;
            if (opts.clipForOuter === 'shape') {
              if (x < 266 || x > 372) continue;
            } else if (opts.clipForOuter === 'classic') {
              if (y < 186 && (x < 280 || x > 356)) continue;
              if (y >= 186 && (x < 242 || x > 395 || mAt[BAND + dIdx] < 32)) continue;
            }

            const sIdx = (dy * SW + dx) * 4;
            let a = sPx[sIdx + 3] / 255;

            if (opts.clipForOuter === 'none' && a < 0.99 && dy >= 3 && dx >= 3 && dx + 3 < SW) {
              const aUp = sPx[((dy - 3) * SW + dx) * 4 + 3] / 255;
              const aLt = sPx[(dy * SW + dx - 3) * 4 + 3] / 255;
              const aRt = sPx[(dy * SW + dx + 3) * 4 + 3] / 255;
              const csh = Math.max(aUp, aLt * 0.72, aRt * 0.72) * (1 - a);
              if (csh > 0.02) {
                const curDiff = Math.max(255 - px[dIdx], 255 - px[dIdx + 1], 255 - px[dIdx + 2]);
                if (curDiff > 10) {
                  const drop = 1 - csh * 0.14 * Math.min(1, (curDiff - 10) / 18);
                  px[dIdx] = Math.round(px[dIdx] * drop);
                  px[dIdx + 1] = Math.round(px[dIdx + 1] * drop);
                  px[dIdx + 2] = Math.round(px[dIdx + 2] * drop);
                }
              }
            }

            if (a < 0.004) continue;
            if (watchItem && opts.isLongSleeveItem && x >= 401) {
              a *= Math.max(0, Math.min(1, (435.5 - y) / 2.5));
              if (a < 0.004) continue;
            }

            const fr = Math.min(255, Math.round(sPx[sIdx] * bMul));
            const fg = Math.min(255, Math.round(sPx[sIdx + 1] * bMul));
            const fb = Math.min(255, Math.round(sPx[sIdx + 2] * bMul));

            px[dIdx] = Math.round(px[dIdx] * (1 - a) + fr * a);
            px[dIdx + 1] = Math.round(px[dIdx + 1] * (1 - a) + fg * a);
            px[dIdx + 2] = Math.round(px[dIdx + 2] * (1 - a) + fb * a);

            if (opts.captureLayerCopy && topRenderedCopy && topMask && a > 0.25) {
              topRenderedCopy[dIdx] = fr;
              topRenderedCopy[dIdx + 1] = fg;
              topRenderedCopy[dIdx + 2] = fb;
              topMask[gy2 * W2 + gx2] = Math.round(a * 255);
            }
          }
        }
      };

      // 3A. Render `topItem`
      if (topItem && topSil && !wearingOpenBlazer) {
        const topHeroUrl = !outerItem ? HERO_UPPER_URLS[topItem.id] : undefined;
        if (!outerItem) {
          isLongSleeve =
            fittedTopSprite && fittedTopMeta
              ? fittedTopMeta.longSleeve
              : topShapeSprite
                ? topShapeKey !== 'ssbtn'
                : topSil.longSleeve;
        }

        if (topHeroUrl) {
          const heroData = await getTemplateImageData(topHeroUrl, W2, H2);
          if (cancelled) return;
          const hPx = heroData.data;
          isHeroLongSleeve = isLongSleeve;
          longSleeveTpl = heroData;
          const maxHeroY2 = (topItem.id === 'drive-8763' ? 435 : 439) * 2;
          for (let y2 = 154 * 2; y2 < maxHeroY2; y2++) {
            const y = y2 * 0.5;
            for (let x2 = 148 * 2; x2 < 492 * 2; x2++) {
              const x = x2 * 0.5;
              const [skipTuck, bMul] = checkBeltTuck2x(x2, y2);
              if (skipTuck) continue;
              if (watchItem && isLongSleeve && x >= 402 && y > 434) continue;
              const idx = (y2 * W2 + x2) * 4;
              const r = hPx[idx];
              const g = hPx[idx + 1];
              const b = hPx[idx + 2];
              const diff = Math.max(255 - r, 255 - g, 255 - b);
              if (diff < 14) continue;
              if (
                y > 428 &&
                x >= 236 &&
                x <= 406 &&
                0.299 * r + 0.587 * g + 0.114 * b < 85 &&
                topItem.id === 'drive-8763'
              ) {
                continue;
              }
              const hAlpha = smoothstep(14, 34, diff);
              const nr = Math.min(255, Math.round(r * bMul));
              const ng = Math.min(255, Math.round(g * bMul));
              const nb = Math.min(255, Math.round(b * bMul));
              px[idx] = Math.round(px[idx] * (1 - hAlpha) + nr * hAlpha);
              px[idx + 1] = Math.round(px[idx + 1] * (1 - hAlpha) + ng * hAlpha);
              px[idx + 2] = Math.round(px[idx + 2] * (1 - hAlpha) + nb * hAlpha);
            }
          }
        } else if (fittedTopSprite && fittedTopMeta) {
          compositeFittedUpperSprite(fittedTopSprite, {
            clipForOuter: !outerItem ? 'none' : outerShapeSprite ? 'shape' : 'classic',
            maxY: !outerItem
              ? undefined
              : wearingOpenCasualJacket || outerIsOpenShape
                ? 442
                : 432,
            applyBeltTuck: true,
            isLongSleeveItem: !outerItem && fittedTopMeta.longSleeve,
            captureLayerCopy: Boolean(outerItem && !outerShapeSprite),
          });
          if (!outerItem && fittedTopMeta.longSleeve) {
            longSleeveFittedSprite = fittedTopSprite;
          }
        } else if (!outerItem && topShapeSprite) {
          const swTop = await getGarmentSwatch(topItem);
          if (cancelled) return;
          compositeUpperShapeSprite(topShapeSprite, swTop, topItem, {
            soloRestoreFromBot: true,
            applyBeltTuck: true,
            isLongSleeveShape: isLongSleeve,
          });
          if (isLongSleeve) {
            longSleeveShapeSprite = topShapeSprite;
            longSleeveShapeSw = swTop;
            longSleeveShapeDet = fabricDetailStrength(topItem);
          }
        } else {
          const swTop = await getGarmentSwatch(topItem);
          if (cancelled) return;

          let mBandOff = 0;
          let mChan = 0;
          let sBandOff = 0;
          let sChan = 0;
          let maxUpperY = 442;
          let topOldRgb: readonly [number, number, number] | null = null;

          if (!outerItem && topSil.longSleeve) {
            if (topSil.crewneckLongSleeve) {
              mBandOff = BAND;
              mChan = 0;
              sBandOff = BAND;
              sChan = 0;
              maxUpperY = 466;
              topOldRgb = TPL_OLD_RGB.qnc;
            } else {
              mBandOff = 0;
              mChan = 2;
              sBandOff = 0;
              sChan = 2;
              maxUpperY = 474;
              topOldRgb = TPL_OLD_RGB.oxf;
            }
            longSleeveTpl = topSil.crewneckLongSleeve ? qncData : oxfData;
            longSleeveRgb = swTop.rgb;
            longSleeveAlphaOffset = mBandOff + mChan;
            longSleeveShadeOffset = sBandOff + sChan;
          } else if (outerItem) {
            if (topSil.hasCollar) {
              const usePoloInner = Boolean(outerShapeSprite && topSil.isPolo && !topSil.longSleeve);
              mBandOff = 0;
              mChan = usePoloInner ? 1 : 2;
              sBandOff = 0;
              sChan = usePoloInner ? 1 : 2;
            } else {
              mBandOff = 0;
              mChan = 0;
              sBandOff = 0;
              sChan = 0;
            }
            maxUpperY = wearingOpenCasualJacket || outerIsOpenShape ? 442 : 436;
          } else if (topSil.hasCollar) {
            mBandOff = 0;
            mChan = 1;
            sBandOff = 0;
            sChan = 1;
            maxUpperY = 440;
            topOldRgb = TPL_OLD_RGB.pol;
          } else {
            mBandOff = 0;
            mChan = 0;
            sBandOff = 0;
            sChan = 0;
            maxUpperY = 448;
            topOldRgb = TPL_OLD_RGB.tee;
          }

          const topDetail = fabricDetailStrength(topItem);
          const innerNeckOldRgb =
            outerItem && topSil.hasCollar
              ? outerShapeSprite && topSil.isPolo && !topSil.longSleeve
                ? TPL_OLD_RGB.pol
                : TPL_OLD_RGB.oxf
              : null;

          for (let y2 = 148 * 2; y2 < maxUpperY * 2; y2++) {
            const y = y2 * 0.5;
            for (let x2 = 148 * 2; x2 < 492 * 2; x2++) {
              const x = x2 * 0.5;
              const [skipTuck, bMul] = checkBeltTuck2x(x2, y2);
              if (skipTuck) continue;

              if (outerItem) {
                if (outerShapeSprite) {
                  // Under a dedicated v30 upper shape (V-neck, quarter-zip, hoodie, open puffer/jacket/coat/parka):
                  // keep full torso & collar inside x=266..372 so the inner shirt shows naturally inside every
                  // opening while never peeking above the outer garment's shoulders or sleeves.
                  if (x < 266 || x > 372) continue;
                } else {
                  if (y < 186 && (x < 280 || x > 356)) continue;
                  if (y >= 186) {
                    if (x < 242 || x > 395) continue;
                    const outerA = mAt[BAND + (y2 * W2 + x2) * 4];
                    if (outerA < 32) continue;
                  }
                }
              }

              const idx = (y2 * W2 + x2) * 4;
              let uAlpha = mAt[mBandOff + idx + mChan] / 255;
              if (uAlpha < 0.004) continue;

              if (watchItem && !outerItem && topSil.longSleeve && x >= 401) {
                const wTaper = Math.max(0, Math.min(1, (435.5 - y) / 2.5));
                uAlpha *= wTaper;
                if (uAlpha < 0.004) continue;
              }

              const atlasShade = sAt[sBandOff + idx + sChan] / 180;
              const shade = (atlasShade + detailAt(sBandOff + idx + sChan, topDetail)) * bMul;
              let tr = swTop.rgb[0];
              let tg = swTop.rgb[1];
              let tb = swTop.rgb[2];

              if (swTop.isGraphic && swTop.chest) {
                [tr, tg, tb] = blendChestGraphic(tr, tg, tb, swTop, x, y);
              } else if (swTop.hasPattern && swTop.tile) {
                [tr, tg, tb] = samplePatternTile(swTop, x2, y2, 200 * 2, 165 * 2);
              }

              const nr = Math.max(0, Math.min(255, Math.round(tr * shade)));
              const ng = Math.max(0, Math.min(255, Math.round(tg * shade)));
              const nb = Math.max(0, Math.min(255, Math.round(tb * shade)));

              const unmixRgb =
                outerItem && innerNeckOldRgb && y >= 154 && y <= 212 && x >= 292 && x <= 346
                  ? innerNeckOldRgb
                  : topOldRgb;
              blendUnmixed(idx, uAlpha, nr, ng, nb, unmixRgb, atlasShade);

              if (topRenderedCopy && topMask && uAlpha > 0.25) {
                topRenderedCopy[idx] = nr;
                topRenderedCopy[idx + 1] = ng;
                topRenderedCopy[idx + 2] = nb;
                topMask[y2 * W2 + x2] = Math.round(uAlpha * 255);
              }
            }
          }
        }
      }

      // Deferred open outerwear sprite (`puffer`, `jacket`, `coat`, `parka`) rendered AFTER belt so open panels
      // naturally drape over the sides of the belt & hips while revealing the tucked shirt + buckle in the center!
      let deferredOpenOuter: { sprite: ImageData; sw: GarmentSwatchData; item: ClosetItem } | null = null;

      // 3B. Render `outerItem` at 2x Retina
      if (outerItem) {
        isLongSleeve =
          fittedOuterSprite && fittedOuterMeta
            ? fittedOuterMeta.longSleeve
            : outerShapeSprite
              ? true
              : !outerSub.includes('vest');

        const sampleFittedTopAt = (xx2: number, yy2: number): [number, number, number] | null => {
          if (!fittedTopSprite) return null;
          const dx = xx2 - FITTED_UPPER_X0;
          const dy = yy2 - FITTED_UPPER_Y0;
          if (dx < 0 || dx >= fittedTopSprite.width || dy < 0 || dy >= fittedTopSprite.height) {
            return null;
          }
          const fIdx = (dy * fittedTopSprite.width + dx) * 4;
          if (fittedTopSprite.data[fIdx + 3] < 120) return null;
          return [
            fittedTopSprite.data[fIdx],
            fittedTopSprite.data[fIdx + 1],
            fittedTopSprite.data[fIdx + 2],
          ];
        };

        if (wearingOpenBlazer) {
          const swOuter = await getGarmentSwatch(outerItem);
          const swInner = topItem ? await getGarmentSwatch(topItem) : null;
          if (cancelled) return;
          isHeroLongSleeve = outerItem.id === 'drive-8877';
          longSleeveTpl = blzData;
          longSleeveRgb = swOuter.rgb;
          longSleeveShadeOffset = 2 * BAND + 1;
          const bzPx = blzData.data;

          for (let y2 = 158 * 2; y2 < 484 * 2; y2++) {
            const y = y2 * 0.5;
            for (let x2 = 148 * 2; x2 < 492 * 2; x2++) {
              const x = x2 * 0.5;
              if (watchItem && x >= 402 && y > 434) continue;
              const idx = (y2 * W2 + x2) * 4;
              const r = bzPx[idx];
              const g = bzPx[idx + 1];
              const b = bzPx[idx + 2];
              const diff = Math.max(255 - r, 255 - g, 255 - b);
              if (diff < 16) continue;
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
              const sampleInnerRgb = (xx2: number, yy2: number): [number, number, number] => {
                if (!swInner) return [190, 212, 238];
                if (swInner.isGraphic && swInner.chest) {
                  return blendChestGraphic(
                    swInner.rgb[0],
                    swInner.rgb[1],
                    swInner.rgb[2],
                    swInner,
                    xx2 * 0.5,
                    yy2 * 0.5,
                  );
                }
                if (swInner.hasPattern && swInner.tile) {
                  return samplePatternTile(swInner, xx2, yy2, 200 * 2, 165 * 2);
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
                  const ft = sampleFittedTopAt(x2, y2);
                  if (ft) {
                    px[idx] = Math.min(255, Math.round(ft[0] * 0.96));
                    px[idx + 1] = Math.min(255, Math.round(ft[1] * 0.96));
                    px[idx + 2] = Math.min(255, Math.round(ft[2] * 0.96));
                    continue;
                  }
                  const bs = sampleInnerRgb(x2, y2);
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
                  const ft = sampleFittedTopAt(x2, y2);
                  if (ft) {
                    const lapelMul = Math.max(0.76, Math.min(1.06, 0.92 + (sShade - 0.94) * 0.42));
                    px[idx] = Math.min(255, Math.round(ft[0] * lapelMul));
                    px[idx + 1] = Math.min(255, Math.round(ft[1] * lapelMul));
                    px[idx + 2] = Math.min(255, Math.round(ft[2] * lapelMul));
                    continue;
                  }
                  const bs = sampleInnerRgb(x2, y2);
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
              const edgeA = smoothstep(16, 40, diff);
              if (outerItem.id === 'drive-8877') {
                px[idx] = Math.round(px[idx] * (1 - edgeA) + r * edgeA);
                px[idx + 1] = Math.round(px[idx + 1] * (1 - edgeA) + g * edgeA);
                px[idx + 2] = Math.round(px[idx + 2] * (1 - edgeA) + b * edgeA);
              } else {
                const jShade =
                  sAt[2 * BAND + idx + 1] / 180 +
                  detailAt(2 * BAND + idx + 1, 0.55 * fabricDetailStrength(outerItem));
                const nr = Math.min(255, Math.round(swOuter.rgb[0] * jShade));
                const ng = Math.min(255, Math.round(swOuter.rgb[1] * jShade));
                const nb = Math.min(255, Math.round(swOuter.rgb[2] * jShade));
                px[idx] = Math.round(px[idx] * (1 - edgeA) + nr * edgeA);
                px[idx + 1] = Math.round(px[idx + 1] * (1 - edgeA) + ng * edgeA);
                px[idx + 2] = Math.round(px[idx + 2] * (1 - edgeA) + nb * edgeA);
              }
            }
          }
        } else if (outerShapeSprite) {
          const swOuter = await getGarmentSwatch(outerItem);
          if (cancelled) return;
          longSleeveShapeSprite = outerShapeSprite;
          longSleeveShapeSw = swOuter;
          longSleeveShapeDet = fabricDetailStrength(outerItem);

          if (outerIsOpenShape) {
            deferredOpenOuter = { sprite: outerShapeSprite, sw: swOuter, item: outerItem };
          } else {
            compositeUpperShapeSprite(outerShapeSprite, swOuter, outerItem, {
              soloRestoreFromBot: !topItem,
              applyBeltTuck: true,
              isLongSleeveShape: true,
            });
            // Subtle dress-shirt cuff peek cleanly tucked inside the knit sleeve width under a V-neck or quarter-zip
            if (topItem && topSil && topSil.longSleeve && topSil.hasCollar) {
              const swTop = await getGarmentSwatch(topItem);
              if (cancelled) return;
              const oPxW = outerShapeSprite.data;
              const oSW = outerShapeSprite.width;
              const oSH = Math.floor(outerShapeSprite.height / 2);
              const refDy = Math.min(oSH - 1, 434 * 2 - UPPER_SHAPE_Y0);
              for (let wy2 = 439 * 2; wy2 < 444 * 2; wy2++) {
                const curDy = wy2 - UPPER_SHAPE_Y0;
                for (let wx2 = 196 * 2; wx2 < 442 * 2; wx2++) {
                  const wx = wx2 * 0.5;
                  if (wx >= 232 && wx < 406) continue;
                  if (watchItem && wx >= 402) continue;
                  const dx = wx2 - UPPER_SHAPE_X0;
                  if (dx < 3 || dx + 3 >= oSW || curDy < 0 || curDy >= oSH) continue;
                  // Keep oxford cuff strictly inside the sweater's ribbed cuff width and underneath its knit hem!
                  const inWidth =
                    Math.min(
                      oPxW[(refDy * oSW + dx - 3) * 4 + 3],
                      oPxW[(refDy * oSW + dx + 3) * 4 + 3],
                    ) / 255;
                  if (inWidth < 0.2) continue;
                  const knitAbove = oPxW[(curDy * oSW + dx) * 4 + 3] / 255;
                  const oIdx = (wy2 * W2 + wx2) * 4;
                  const cuffA = (mAt[oIdx + 2] / 255) * inWidth * (1 - knitAbove * 0.85);
                  if (cuffA < 0.02) continue;
                  const ft = sampleFittedTopAt(wx2, wy2);
                  let nr: number;
                  let ng: number;
                  let nb: number;
                  if (ft) {
                    nr = Math.min(255, Math.round(ft[0] * 0.94));
                    ng = Math.min(255, Math.round(ft[1] * 0.94));
                    nb = Math.min(255, Math.round(ft[2] * 0.94));
                  } else {
                    const sh = (sAt[oIdx + 2] / 180) * 0.94;
                    nr = Math.min(255, Math.round(swTop.rgb[0] * sh));
                    ng = Math.min(255, Math.round(swTop.rgb[1] * sh));
                    nb = Math.min(255, Math.round(swTop.rgb[2] * sh));
                  }
                  px[oIdx] = Math.round(px[oIdx] * (1 - cuffA) + nr * cuffA);
                  px[oIdx + 1] = Math.round(px[oIdx + 1] * (1 - cuffA) + ng * cuffA);
                  px[oIdx + 2] = Math.round(px[oIdx + 2] * (1 - cuffA) + nb * cuffA);
                }
              }
            }
          }
        } else if (fittedOuterSprite && fittedOuterMeta) {
          compositeFittedUpperSprite(fittedOuterSprite, {
            clipForOuter: 'none',
            applyBeltTuck: true,
            isLongSleeveItem: fittedOuterMeta.longSleeve,
            captureLayerCopy: false,
          });
          longSleeveFittedSprite = fittedOuterSprite;

          // Collared shirt collar points & wrist cuff peek over pre-fitted patterned crewneck sweater (`drive-9055`)
          if (
            fittedOuterMeta.kind === 'crew' &&
            topItem &&
            topSil &&
            topRenderedCopy &&
            topMask
          ) {
            if (topSil.hasCollar) {
              for (let cy2 = 156 * 2; cy2 < 193 * 2; cy2++) {
                const cy = cy2 * 0.5;
                for (let cx2 = 283 * 2; cx2 < 354 * 2; cx2++) {
                  const cx = cx2 * 0.5;
                  const mVal = topMask[cy2 * W2 + cx2] / 255;
                  if (mVal < 0.05) continue;
                  if (((cx - 318) / 32) ** 2 + ((cy - 171) / 19.5) ** 2 > 1) continue;
                  if (cy > 178 && (cx < 291 || cx > 345)) continue;
                  const oIdx = (cy2 * W2 + cx2) * 4;
                  px[oIdx] = Math.round(px[oIdx] * (1 - mVal) + topRenderedCopy[oIdx] * mVal);
                  px[oIdx + 1] = Math.round(px[oIdx + 1] * (1 - mVal) + topRenderedCopy[oIdx + 1] * mVal);
                  px[oIdx + 2] = Math.round(px[oIdx + 2] * (1 - mVal) + topRenderedCopy[oIdx + 2] * mVal);
                  if (cy >= 184 && cy2 + 4 < H2) {
                    const sIdx = ((cy2 + 3) * W2 + cx2) * 4;
                    px[sIdx] = Math.round(px[sIdx] * 0.91);
                    px[sIdx + 1] = Math.round(px[sIdx + 1] * 0.91);
                    px[sIdx + 2] = Math.round(px[sIdx + 2] * 0.91);
                  }
                }
              }
            }
            if (topSil.longSleeve && topSil.hasCollar) {
              const swTop = await getGarmentSwatch(topItem);
              if (cancelled) return;
              for (let wy2 = 439 * 2; wy2 < 445 * 2; wy2++) {
                for (let wx2 = 196 * 2; wx2 < 442 * 2; wx2++) {
                  const wx = wx2 * 0.5;
                  if (wx >= 232 && wx < 406) continue;
                  if (watchItem && wx >= 402) continue;
                  const oIdx = (wy2 * W2 + wx2) * 4;
                  const cuffA = mAt[oIdx + 2] / 255;
                  if (cuffA < 0.02) continue;
                  const ft = sampleFittedTopAt(wx2, wy2);
                  let nr: number;
                  let ng: number;
                  let nb: number;
                  if (ft) {
                    nr = Math.min(255, Math.round(ft[0] * 0.95));
                    ng = Math.min(255, Math.round(ft[1] * 0.95));
                    nb = Math.min(255, Math.round(ft[2] * 0.95));
                  } else {
                    const sh = sAt[oIdx + 2] / 180;
                    nr = Math.min(255, Math.round(swTop.rgb[0] * sh));
                    ng = Math.min(255, Math.round(swTop.rgb[1] * sh));
                    nb = Math.min(255, Math.round(swTop.rgb[2] * sh));
                  }
                  px[oIdx] = Math.round(px[oIdx] * (1 - cuffA) + nr * cuffA);
                  px[oIdx + 1] = Math.round(px[oIdx + 1] * (1 - cuffA) + ng * cuffA);
                  px[oIdx + 2] = Math.round(px[oIdx + 2] * (1 - cuffA) + nb * cuffA);
                }
              }
            }
          }
        } else {
          const outerHeroUrl = !wearingOpenCasualJacket ? HERO_UPPER_URLS[outerItem.id] : undefined;
          const swOuter = await getGarmentSwatch(outerItem);
          const heroTpl = outerHeroUrl ? await getTemplateImageData(outerHeroUrl, W2, H2) : null;
          if (cancelled) return;

          const srcData = heroTpl ?? qncData;
          const sPx = srcData.data;
          isHeroLongSleeve = Boolean(heroTpl);
          longSleeveTpl = srcData;
          longSleeveRgb = swOuter.rgb;
          longSleeveAlphaOffset = BAND;
          longSleeveShadeOffset = BAND;

          const maxOuterY = heroTpl ? 439 : 466;
          const isVest = outerSub.includes('vest');
          const outerDetail = fabricDetailStrength(outerItem);

          for (let y2 = 156 * 2; y2 < maxOuterY * 2; y2++) {
            const y = y2 * 0.5;
            for (let x2 = 148 * 2; x2 < 492 * 2; x2++) {
              const x = x2 * 0.5;
              if (isVest && (x < 242 || x > 395)) continue;

              let bMul = 1.0;
              if (!wearingOpenCasualJacket) {
                const [skipTuck, m] = checkBeltTuck2x(x2, y2);
                if (skipTuck) continue;
                bMul = m;
              }

              const dxCenter = Math.abs(x - 318.5);
              const idx = (y2 * W2 + x2) * 4;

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

              if (!wearingOpenCasualJacket && !isQuarterZipOuter && topItem && y < 189) {
                if (((x - 318) / 26.5) ** 2 + ((y - 166) / 19) ** 2 <= 1) continue;
              }

              let outA = 1.0;
              let nr: number;
              let ng: number;
              let nb: number;

              if (heroTpl) {
                if (watchItem && isLongSleeve && x >= 402 && y > 434) continue;
                const r = sPx[idx];
                const g = sPx[idx + 1];
                const b = sPx[idx + 2];
                const diff = Math.max(255 - r, 255 - g, 255 - b);
                if (diff < 16) continue;
                const inSkinRegion = (y < 232 && x >= 280 && x <= 356) || x < 236 || x > 400;
                if (inSkinRegion && isSkinPixel(r, g, b)) {
                  px[idx] = r;
                  px[idx + 1] = g;
                  px[idx + 2] = b;
                  continue;
                }
                if (
                  y > 428 &&
                  x >= 236 &&
                  x <= 406 &&
                  0.299 * r + 0.587 * g + 0.114 * b < 85 &&
                  (outerItem.id === 'drive-9109' || outerItem.id === 'drive-9110')
                ) {
                  continue;
                }
                outA = smoothstep(16, 38, diff);
                nr = Math.min(255, Math.round(r * bMul));
                ng = Math.min(255, Math.round(g * bMul));
                nb = Math.min(255, Math.round(b * bMul));
              } else {
                outA = mAt[BAND + idx] / 255;
                if (outA < 0.004) continue;
                if (watchItem && isLongSleeve && x >= 401) {
                  outA *= Math.max(0, Math.min(1, (435.5 - y) / 2.5));
                  if (outA < 0.004) continue;
                }
                const shade = (sAt[BAND + idx] / 180 + detailAt(BAND + idx, outerDetail)) * bMul;
                let tr = swOuter.rgb[0];
                let tg = swOuter.rgb[1];
                let tb = swOuter.rgb[2];
                if (swOuter.hasPattern && swOuter.tile) {
                  [tr, tg, tb] = samplePatternTile(swOuter, x2, y2, 200 * 2, 165 * 2);
                }
                nr = Math.max(0, Math.min(255, Math.round(tr * shade)));
                ng = Math.max(0, Math.min(255, Math.round(tg * shade)));
                nb = Math.max(0, Math.min(255, Math.round(tb * shade)));
              }

              if (wearingOpenCasualJacket && topItem) {
                const openHalf = y < 192 ? 26.0 - (y - 158) * 0.14 : 21.2 + (y - 192) * 0.028;
                const placketDist = dxCenter - openHalf;
                if (placketDist >= 0 && placketDist <= 1.4 && y >= 182) {
                  const zMod = y2 % 6 < 2 ? 185 : 132;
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
                  const zMod = y2 % 6 < 2 ? 190 : 135;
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

              px[idx] = Math.round(px[idx] * (1 - outA) + nr * outA);
              px[idx + 1] = Math.round(px[idx + 1] * (1 - outA) + ng * outA);
              px[idx + 2] = Math.round(px[idx + 2] * (1 - outA) + nb * outA);
            }
          }

          // 4) Collared Shirt / Polo Collar Points & Wrist Cuff Peek over Pullover Sweaters / Quarter-Zips!
          if (topItem && topSil && topRenderedCopy && topMask && !wearingOpenCasualJacket) {
            if (topSil.hasCollar) {
              for (let cy2 = 156 * 2; cy2 < 193 * 2; cy2++) {
                const cy = cy2 * 0.5;
                for (let cx2 = 283 * 2; cx2 < 354 * 2; cx2++) {
                  const cx = cx2 * 0.5;
                  const mVal = topMask[cy2 * W2 + cx2] / 255;
                  if (mVal < 0.05) continue;
                  if (((cx - 318) / 32) ** 2 + ((cy - 171) / 19.5) ** 2 > 1) continue;
                  if (cy > 178 && (cx < 291 || cx > 345)) continue;
                  const oIdx = (cy2 * W2 + cx2) * 4;
                  px[oIdx] = Math.round(px[oIdx] * (1 - mVal) + topRenderedCopy[oIdx] * mVal);
                  px[oIdx + 1] = Math.round(px[oIdx + 1] * (1 - mVal) + topRenderedCopy[oIdx + 1] * mVal);
                  px[oIdx + 2] = Math.round(px[oIdx + 2] * (1 - mVal) + topRenderedCopy[oIdx + 2] * mVal);
                  if (cy >= 184 && cy2 + 4 < H2 && !isQuarterZipOuter) {
                    const sIdx = ((cy2 + 3) * W2 + cx2) * 4;
                    px[sIdx] = Math.round(px[sIdx] * 0.91);
                    px[sIdx + 1] = Math.round(px[sIdx + 1] * 0.91);
                    px[sIdx + 2] = Math.round(px[sIdx + 2] * 0.91);
                  }
                }
              }
            }

            if (topSil.longSleeve && topSil.hasCollar && !isVest) {
              const swTop = await getGarmentSwatch(topItem);
              if (cancelled) return;
              for (let wy2 = 439 * 2; wy2 < 445 * 2; wy2++) {
                for (let wx2 = 196 * 2; wx2 < 442 * 2; wx2++) {
                  const wx = wx2 * 0.5;
                  if (wx >= 232 && wx < 406) continue;
                  if (watchItem && wx >= 402) continue;
                  const oIdx = (wy2 * W2 + wx2) * 4;
                  const cuffA = mAt[oIdx + 2] / 255;
                  if (cuffA < 0.02) continue;
                  const ft = sampleFittedTopAt(wx2, wy2);
                  let nr: number;
                  let ng: number;
                  let nb: number;
                  if (ft) {
                    nr = Math.min(255, Math.round(ft[0] * 0.95));
                    ng = Math.min(255, Math.round(ft[1] * 0.95));
                    nb = Math.min(255, Math.round(ft[2] * 0.95));
                  } else {
                    const sh = sAt[oIdx + 2] / 180;
                    nr = Math.min(255, Math.round(swTop.rgb[0] * sh));
                    ng = Math.min(255, Math.round(swTop.rgb[1] * sh));
                    nb = Math.min(255, Math.round(swTop.rgb[2] * sh));
                  }
                  px[oIdx] = Math.round(px[oIdx] * (1 - cuffA) + nr * cuffA);
                  px[oIdx + 1] = Math.round(px[oIdx + 1] * (1 - cuffA) + ng * cuffA);
                  px[oIdx + 2] = Math.round(px[oIdx + 2] * (1 - cuffA) + nb * cuffA);
                }
              }
            }
          }
        }
      }

      // 5. PHOTOREALISTIC 2X RETINA STUDIO BELT, DEFERRED OPEN OUTERWEAR, WATCH/THIN BRACELET & EYEWEAR
      // 5a. Studio Belt (`acc_belt_2x.png`: supports true multi-color woven green & blue braid + leather trim!)
      if (beltItem) {
        if (!wearingOpenBlazer && !wearingOpenCasualJacket && !deferredOpenOuter) {
          for (let gy2 = 388 * 2; gy2 < 424 * 2; gy2++) {
            for (let gx2 = 235 * 2; gx2 < 404 * 2; gx2++) {
              const gx = gx2 * 0.5;
              if (gx >= 250 && gx < 389) continue;
              const idx = (gy2 * W2 + gx2) * 4;
              if (mAt[BAND + idx + 2] > 8 || mAt[2 * BAND + idx] > 8) continue;
              if (!isSkinPixel(bPx[idx], bPx[idx + 1], bPx[idx + 2])) {
                px[idx] = 255;
                px[idx + 1] = 255;
                px[idx + 2] = 255;
              }
            }
          }
        }

        const sampleFittedBottomAt = (xx2: number, yy2: number): [number, number, number] | null => {
          if (!fittedBottomSprite) return null;
          const dx = xx2 - FITTED_BOTTOM_X0;
          if (dx < 0 || dx >= fittedBottomSprite.width) return null;
          const rawDy = yy2 - FITTED_BOTTOM_Y0;
          const dy =
            rawDy >= 28
              ? Math.min(fittedBottomSprite.height - 1, rawDy)
              : Math.min(fittedBottomSprite.height - 1, 56 - rawDy);
          const fIdx = (dy * fittedBottomSprite.width + dx) * 4;
          if (fittedBottomSprite.data[fIdx + 3] < 160) return null;
          return [
            fittedBottomSprite.data[fIdx],
            fittedBottomSprite.data[fIdx + 1],
            fittedBottomSprite.data[fIdx + 2],
          ];
        };

        // Pre-tint outer hip waistband above y=428 with selected bottom fabric so zero base-pant step occurs at y=424!
        if (bottomSwatch && !wearingOpenBlazer) {
          for (let gy2 = 404 * 2; gy2 < 429 * 2; gy2++) {
            const refRowY2 = 441 * 2;
            for (let gx2 = 228 * 2; gx2 < 410 * 2; gx2++) {
              const idx = (gy2 * W2 + gx2) * 4;
              const pntA = wearingShorts ? mAt[2 * BAND + idx] / 255 : mAt[BAND + idx + 2] / 255;
              if (pntA >= 0.99) continue;
              const br = bPx[idx];
              const bg = bPx[idx + 1];
              const bb = bPx[idx + 2];
              const bDiff = Math.max(255 - br, 255 - bg, 255 - bb);
              if (bDiff < 24 || isSkinPixel(br, bg, bb)) continue;
              const hipA = smoothstep(24, 48, bDiff) * (1 - pntA);
              const fb = sampleFittedBottomAt(gx2, gy2);
              if (fb) {
                px[idx] = Math.round(px[idx] * (1 - hipA) + fb[0] * hipA);
                px[idx + 1] = Math.round(px[idx + 1] * (1 - hipA) + fb[1] * hipA);
                px[idx + 2] = Math.round(px[idx + 2] * (1 - hipA) + fb[2] * hipA);
                continue;
              }
              const refSIdx = (refRowY2 * W2 + gx2) * 4;
              const refSh = wearingShorts
                ? sAt[BAND + refSIdx + 2] / 180
                : sAt[BAND + refSIdx + 1] / 180;
              const hSh = refSh > 0.25 ? refSh : 1.02;
              let baseTrR = bottomSwatch.rgb[0];
              let baseTrG = bottomSwatch.rgb[1];
              let baseTrB = bottomSwatch.rgb[2];
              if (bottomSwatch.hasPattern && bottomSwatch.tile) {
                [baseTrR, baseTrG, baseTrB] = samplePatternTile(bottomSwatch, gx2, gy2, 215 * 2, 432 * 2);
              }
              px[idx] = Math.round(px[idx] * (1 - hipA) + Math.min(255, baseTrR * hSh) * hipA);
              px[idx + 1] = Math.round(px[idx + 1] * (1 - hipA) + Math.min(255, baseTrG * hSh) * hipA);
              px[idx + 2] = Math.round(px[idx + 2] * (1 - hipA) + Math.min(255, baseTrB * hSh) * hipA);
            }
          }
        }

        const strapRgb = hexToRgb(beltItem.colorHex);
        const beltTxt = `${beltItem.subcategory} ${beltItem.name} ${beltItem.color} ${beltItem.material}`.toLowerCase();
        const isWovenBelt = beltTxt.includes('woven') || beltTxt.includes('braid');
        const isGreenBlueWoven =
          beltItem.id === 'drive-8943' ||
          (isWovenBelt && beltTxt.includes('green') && (beltTxt.includes('navy') || beltTxt.includes('blue')));
        const hasBrownLeatherTrim =
          isGreenBlueWoven || beltItem.id === 'drive-8776' || beltItem.id === 'drive-9038' || beltTxt.includes('leather-trim');

        for (let dy = 0; dy < BH; dy++) {
          const gy2 = BY0 + dy;
          const gy = gy2 * 0.5;
          const refRowY2 = gy2 < 441 * 2 ? 441 * 2 : gy2;
          for (let dx = 0; dx < BW; dx++) {
            const gx2 = BX0 + dx;
            const gx = gx2 * 0.5;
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

            let strapSh = Math.max(0.35, Math.min(1.36, sluma / 106));
            let baseStR = strapRgb[0];
            let baseStG = strapRgb[1];
            let baseStB = strapRgb[2];

            if (isWovenBelt) {
              // Brown leather keeper & buckle tab trim (lx = 313..344 and tip lx = 362..374) on leather-trimmed woven belts!
              const inLeatherTab =
                hasBrownLeatherTrim && ((gx >= 313 && gx <= 344) || (gx >= 361 && gx <= 374));
              if (inLeatherTab) {
                baseStR = 92;
                baseStG = 54;
                baseStB = 35;
              } else if (isGreenBlueWoven) {
                // Crisp 2x diagonal braided herringbone weave of Forest Green (#386c45) and Club Navy (#1c3866)!
                const u1 = (gx2 + gy2 * 0.85) * 0.42;
                const u2 = (gx2 - gy2 * 0.85) * 0.42;
                const braidPhase = Math.sin(u1) + 0.65 * Math.cos(u2);
                const wGreen = 1 / (1 + Math.exp(-3.8 * braidPhase));
                const relief = 0.90 + 0.15 * Math.cos(u1) * Math.cos(u2);
                strapSh *= relief;
                baseStR = 26 * (1 - wGreen) + 58 * wGreen;
                baseStG = 54 * (1 - wGreen) + 112 * wGreen;
                baseStB = 104 * (1 - wGreen) + 68 * wGreen;
              } else {
                const u1 = (gx2 + gy2 * 0.85) * 0.45;
                const u2 = (gx2 - gy2 * 0.85) * 0.45;
                const weave = Math.sin(u1) * Math.sin(u2);
                strapSh *= 1 + 0.14 * weave;
              }
            }

            const spec = !isWovenBelt ? Math.max(0, (sluma - 135) * 0.45) : 0;
            const rSt = Math.min(255, baseStR * strapSh + spec);
            const gSt = Math.min(255, baseStG * strapSh + spec);
            const bSt = Math.min(255, baseStB * strapSh + spec);

            // Antique brass buckle finish on drive-8943 (matches IMG_8943.jpg!), brushed silver on others
            const rBuckle = isGreenBlueWoven ? Math.min(255, sr * 1.06 + 10) : sr;
            const gBuckle = isGreenBlueWoven ? Math.min(255, sg * 0.98 + 4) : sg;
            const bBuckle = isGreenBlueWoven ? Math.max(0, sb * 0.74) : sb;

            const dIdx = (gy2 * W2 + gx2) * 4;
            let rTr = sr;
            let gTr = sg;
            let bTr = sb;
            if (bottomSwatch) {
              const fb = sampleFittedBottomAt(gx2, gy2);
              const creaseDelta = (sluma - 113) / 260;
              if (fb) {
                const fSh = Math.max(0.62, Math.min(1.16, 1.0 + creaseDelta * 0.7));
                rTr = Math.min(255, fb[0] * fSh);
                gTr = Math.min(255, fb[1] * fSh);
                bTr = Math.min(255, fb[2] * fSh);
              } else {
                const refSIdx = (refRowY2 * W2 + gx2) * 4;
                const localBotSh = wearingShorts
                  ? sAt[BAND + refSIdx + 2] / 180
                  : sAt[BAND + refSIdx + 1] / 180;
                const baseRefSh = localBotSh > 0.25 ? localBotSh : 1.04;
                const trSh = Math.max(0.45, Math.min(1.22, baseRefSh + creaseDelta));
                let baseTrR = bottomSwatch.rgb[0];
                let baseTrG = bottomSwatch.rgb[1];
                let baseTrB = bottomSwatch.rgb[2];
                if (bottomSwatch.hasPattern && bottomSwatch.tile) {
                  [baseTrR, baseTrG, baseTrB] = samplePatternTile(bottomSwatch, gx2, gy2, 215 * 2, 432 * 2);
                }
                rTr = Math.min(255, baseTrR * trSh);
                gTr = Math.min(255, baseTrG * trSh);
                bTr = Math.min(255, baseTrB * trSh);
              }
            }

            const wSum = Math.max(1e-4, mr + mg + mb);
            if (mg > 0.02 && gy > 418) {
              const riseFade = 1 - smoothstep(418, 436, gy);
              a *= (mr + mb + mg * riseFade) / wSum;
              if (a < 0.004) continue;
            }

            const fr = (mr * rSt + mg * rTr + mb * rBuckle) / wSum;
            const fg = (mr * gSt + mg * gTr + mb * gBuckle) / wSum;
            const fb = (mr * bSt + mg * bTr + mb * bBuckle) / wSum;

            px[dIdx] = Math.round(px[dIdx] * (1 - a) + fr * a);
            px[dIdx + 1] = Math.round(px[dIdx + 1] * (1 - a) + fg * a);
            px[dIdx + 2] = Math.round(px[dIdx + 2] * (1 - a) + fb * a);
          }
        }
      }

      // Composite deferred open outerwear (`puffer`, `jacket`, `coat`, `parka`) cleanly OVER hips, thighs & belt sides!
      if (deferredOpenOuter) {
        compositeUpperShapeSprite(deferredOpenOuter.sprite, deferredOpenOuter.sw, deferredOpenOuter.item, {
          soloRestoreFromBot: false,
          applyBeltTuck: false,
          isLongSleeveShape: true,
        });
      }

      // Restore clean bare wrist below y=435 when wearing a watch/bracelet with ANY long-sleeve garment!
      if (watchItem && isLongSleeve) {
        for (let gy2 = 435 * 2; gy2 < 464 * 2; gy2++) {
          const wBlend = Math.min(1, (gy2 * 0.5 - 433.5) / 2.0);
          for (let gx2 = 402 * 2; gx2 < 448 * 2; gx2++) {
            const idx = (gy2 * W2 + gx2) * 4;
            px[idx] = Math.round(px[idx] * (1 - wBlend) + bPx[idx] * wBlend);
            px[idx + 1] = Math.round(px[idx + 1] * (1 - wBlend) + bPx[idx + 1] * wBlend);
            px[idx + 2] = Math.round(px[idx + 2] * (1 - wBlend) + bPx[idx + 2] * wBlend);
          }
        }
      }

      // 4. RESTORE EXACT ROBBIE FOREGROUND HEAD & BEARD (y=40..160) AT 2X RETINA
      for (let y2 = 40 * 2; y2 < 161 * 2; y2++) {
        const y = y2 * 0.5;
        for (let x2 = 274 * 2; x2 < 364 * 2; x2++) {
          const x = x2 * 0.5;
          const idx = (y2 * W2 + x2) * 4;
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

      // 5b. Studio Watch & Sleek Thin Bracelet (`acc_watch_2x.png` & `acc_bracelet_2x.png`)
      if (watchItem) {
        const wSub = `${watchItem.subcategory} ${watchItem.name}`.toLowerCase();
        const isBracelet =
          wSub.includes('bracelet') ||
          wSub.includes('cuff') ||
          wSub.includes('shackle') ||
          wSub.includes('rope');
        const sp = isBracelet ? bracSprite : watchSprite;
        const spPx = sp.data;
        const WX0 = 400 * 2;
        const WY0 = (isBracelet ? 420 : 414) * 2;
        const WWp = sp.width;
        const WHp = Math.floor(sp.height / 2);
        const shiftY2 = isLongSleeve ? 5 * 2 : 0;
        const bandRgb = hexToRgb(watchItem.colorHex);
        const isGreenDial = wSub.includes('green');
        const isBlackCase = wSub.includes('black case');
        const isNauticalRedWhip = watchItem.id === 'drive-9077';

        for (let dy = 0; dy < WHp; dy++) {
          const gy2 = WY0 + dy + shiftY2;
          if (gy2 >= H2) continue;
          for (let dx = 0; dx < WWp; dx++) {
            const gx2 = WX0 + dx;
            if (gx2 >= W2) continue;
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
              // Tiny signature red whipping band near shackle on drive-9077 (matching IMG_9077.jpg!)
              const inRedWhip = isNauticalRedWhip && dx >= 43 && dx <= 46;
              const cR = inRedWhip ? 176 : bandRgb[0];
              const cG = inRedWhip ? 44 : bandRgb[1];
              const cB = inRedWhip ? 38 : bandRgb[2];
              const rC = Math.min(255, cR * cordSh);
              const gC = Math.min(255, cG * cordSh);
              const bC = Math.min(255, cB * cordSh);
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

            const dIdx = (gy2 * W2 + gx2) * 4;
            px[dIdx] = Math.round(px[dIdx] * (1 - a) + fr * a);
            px[dIdx + 1] = Math.round(px[dIdx + 1] * (1 - a) + fg * a);
            px[dIdx + 2] = Math.round(px[dIdx + 2] * (1 - a) + fb * a);
          }
        }

        if (isLongSleeve && longSleeveFittedSprite) {
          const spPxW = longSleeveFittedSprite.data;
          const SW = longSleeveFittedSprite.width;
          const SH = longSleeveFittedSprite.height;
          for (let gy2 = 414 * 2; gy2 <= 434 * 2; gy2++) {
            const dy = gy2 - FITTED_UPPER_Y0;
            if (dy < 0 || dy >= SH) continue;
            const gy = gy2 * 0.5;
            for (let gx2 = 402 * 2; gx2 < 444 * 2; gx2++) {
              const dx = gx2 - FITTED_UPPER_X0;
              if (dx < 0 || dx >= SW) continue;
              const sIdx = (dy * SW + dx) * 4;
              const cuffA = spPxW[sIdx + 3] / 255;
              if (cuffA < 0.02) continue;
              const cIdx = (gy2 * W2 + gx2) * 4;
              if (gy <= 433) {
                px[cIdx] = Math.round(px[cIdx] * (1 - cuffA) + spPxW[sIdx] * cuffA);
                px[cIdx + 1] = Math.round(px[cIdx + 1] * (1 - cuffA) + spPxW[sIdx + 1] * cuffA);
                px[cIdx + 2] = Math.round(px[cIdx + 2] * (1 - cuffA) + spPxW[sIdx + 2] * cuffA);
              } else {
                const shDrop = 1 - 0.14 * cuffA;
                px[cIdx] = Math.round(px[cIdx] * shDrop);
                px[cIdx + 1] = Math.round(px[cIdx + 1] * shDrop);
                px[cIdx + 2] = Math.round(px[cIdx + 2] * shDrop);
              }
            }
          }
        } else if (isLongSleeve && longSleeveShapeSprite && longSleeveShapeSw) {
          const spPxW = longSleeveShapeSprite.data;
          const SW = longSleeveShapeSprite.width;
          const SH = Math.floor(longSleeveShapeSprite.height / 2);
          for (let gy2 = 414 * 2; gy2 <= 434 * 2; gy2++) {
            const dy = gy2 - UPPER_SHAPE_Y0;
            if (dy < 0 || dy >= SH) continue;
            const gy = gy2 * 0.5;
            for (let gx2 = 402 * 2; gx2 < 444 * 2; gx2++) {
              const dx = gx2 - UPPER_SHAPE_X0;
              if (dx < 0 || dx >= SW) continue;
              const sIdx = (dy * SW + dx) * 4;
              const cuffA = spPxW[sIdx + 3] / 255;
              if (cuffA < 0.02) continue;
              const cIdx = (gy2 * W2 + gx2) * 4;
              if (gy <= 433) {
                const sh =
                  spPxW[sIdx] / 180 + ((spPxW[sIdx + 1] - 128) * longSleeveShapeDet) / 180;
                const nr = Math.max(0, Math.min(255, Math.round(longSleeveShapeSw.rgb[0] * sh)));
                const ng = Math.max(0, Math.min(255, Math.round(longSleeveShapeSw.rgb[1] * sh)));
                const nb = Math.max(0, Math.min(255, Math.round(longSleeveShapeSw.rgb[2] * sh)));
                px[cIdx] = Math.round(px[cIdx] * (1 - cuffA) + nr * cuffA);
                px[cIdx + 1] = Math.round(px[cIdx + 1] * (1 - cuffA) + ng * cuffA);
                px[cIdx + 2] = Math.round(px[cIdx + 2] * (1 - cuffA) + nb * cuffA);
              } else {
                const shDrop = 1 - 0.14 * cuffA;
                px[cIdx] = Math.round(px[cIdx] * shDrop);
                px[cIdx + 1] = Math.round(px[cIdx + 1] * shDrop);
                px[cIdx + 2] = Math.round(px[cIdx + 2] * shDrop);
              }
            }
          }
        } else if (isLongSleeve && longSleeveTpl) {
          const cPx = longSleeveTpl.data;
          for (let gy2 = 414 * 2; gy2 <= 434 * 2; gy2++) {
            const gy = gy2 * 0.5;
            for (let gx2 = 402 * 2; gx2 < 444 * 2; gx2++) {
              const cIdx = (gy2 * W2 + gx2) * 4;
              let cuffA = 1.0;
              if (longSleeveAlphaOffset >= 0) {
                cuffA = mAt[longSleeveAlphaOffset + cIdx] / 255;
                if (cuffA < 0.02) continue;
              } else {
                const cr0 = cPx[cIdx];
                const cg0 = cPx[cIdx + 1];
                const cb0 = cPx[cIdx + 2];
                const d0 = Math.max(255 - cr0, 255 - cg0, 255 - cb0);
                if (d0 < 14 || isSkinPixel(cr0, cg0, cb0)) continue;
                cuffA = smoothstep(14, 32, d0);
              }
              if (gy <= 433) {
                if (isHeroLongSleeve) {
                  px[cIdx] = Math.round(px[cIdx] * (1 - cuffA) + cPx[cIdx] * cuffA);
                  px[cIdx + 1] = Math.round(px[cIdx + 1] * (1 - cuffA) + cPx[cIdx + 1] * cuffA);
                  px[cIdx + 2] = Math.round(px[cIdx + 2] * (1 - cuffA) + cPx[cIdx + 2] * cuffA);
                } else if (longSleeveRgb) {
                  const sh =
                    longSleeveShadeOffset >= 0 ? sAt[longSleeveShadeOffset + cIdx] / 180 : 1.0;
                  const nr = Math.max(0, Math.min(255, Math.round(longSleeveRgb[0] * sh)));
                  const ng = Math.max(0, Math.min(255, Math.round(longSleeveRgb[1] * sh)));
                  const nb = Math.max(0, Math.min(255, Math.round(longSleeveRgb[2] * sh)));
                  px[cIdx] = Math.round(px[cIdx] * (1 - cuffA) + nr * cuffA);
                  px[cIdx + 1] = Math.round(px[cIdx + 1] * (1 - cuffA) + ng * cuffA);
                  px[cIdx + 2] = Math.round(px[cIdx + 2] * (1 - cuffA) + nb * cuffA);
                }
              } else {
                const shDrop = 1 - 0.14 * cuffA;
                px[cIdx] = Math.round(px[cIdx] * shDrop);
                px[cIdx + 1] = Math.round(px[cIdx + 1] * shDrop);
                px[cIdx + 2] = Math.round(px[cIdx + 2] * shDrop);
              }
            }
          }
        }
      }

      // 5c. Studio Sunglasses & Optical Eyeglasses (`acc_sunglasses_2x.png` & `acc_eyeglasses_2x.png`)
      if (eyewearItem) {
        const eSub = `${eyewearItem.subcategory} ${eyewearItem.name} ${eyewearItem.color}`.toLowerCase();
        const isOptical = eSub.includes('eyeglass') || eSub.includes('optical');
        const isTortoise = eSub.includes('tortoise') || eSub.includes('amber');
        const isTranslucentGrey =
          !isOptical && (eSub.includes('translucent') || eSub.includes('grey') || eSub.includes('gray'));
        const sp = isOptical ? eyeSprite : sunSprite;
        const spPx = sp.data;
        const EX0 = 274 * 2;
        const EY0 = 78 * 2;
        const EWp = sp.width;
        const EHp = Math.floor(sp.height / 2);
        const fRgb = hexToRgb(eyewearItem.colorHex);

        for (let dy = 0; dy < EHp; dy++) {
          const gy2 = EY0 + dy;
          const gy = gy2 * 0.5;
          for (let dx = 0; dx < EWp; dx++) {
            const gx2 = EX0 + dx;
            const gx = gx2 * 0.5;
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

            const dIdx = (gy2 * W2 + gx2) * 4;
            px[dIdx] = Math.round(px[dIdx] * (1 - a) + fr * a);
            px[dIdx + 1] = Math.round(px[dIdx + 1] * (1 - a) + fg * a);
            px[dIdx + 2] = Math.round(px[dIdx + 2] * (1 - a) + fb * a);
          }
        }
      }

      // Put native 1280x1714 2x Retina pixels directly onto canvas!
      ctx.putImageData(out, 0, 0);

      // 6. VECTOR OVERLAYS FOR NECKWEAR & HATS (Drawn at crisp 2x Retina scale)
      ctx.save();
      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);

      if (neckwearItem) {
        const nSub = `${neckwearItem.subcategory} ${neckwearItem.name}`.toLowerCase();
        const sw = await getGarmentSwatch(neckwearItem);
        if (cancelled) {
          ctx.restore();
          return;
        }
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
      ctx.restore();
      if (!cancelled) {
        try {
          setMiniAvatarUrl(canvas.toDataURL('image/jpeg', 0.72));
        } catch {
          // ignore
        }
      }
    };

    void renderCanvas();
    return () => {
      cancelled = true;
    };
  }, [
    owner,
    fit,
    layerStyleOverride,
    effectiveAvatarSlots,
    itemsById,
    loadImage,
    getTemplateImageData,
    getNativeSpriteData,
    getGarmentSwatch,
  ]);

  const handleZoomCurrentTryOn = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const dataUrl = canvas.toDataURL('image/jpeg', 0.96);
      onZoomImage({
        src: dataUrl,
        title: owner === 'briar' ? 'Briar’s Try-On' : 'Virtual Try-On',
      });
    } catch {
      // ignore
    }
  }, [owner, onZoomImage]);

  const activeSelectedEntries = useMemo(() => {
    const list: Array<{ slot: TryOnSlotKey; item: ClosetItem }> = [];
    for (const s of ORDERED_SLOTS) {
      const id = selectedSlots[s];
      const it = id ? itemsById.get(id) : undefined;
      if (it) list.push({ slot: s, item: it });
    }
    return list;
  }, [selectedSlots, itemsById]);

  const avatarDisplayedCount = useMemo(() => {
    let n = 0;
    for (const s of ORDERED_SLOTS) {
      const id = effectiveAvatarSlots[s];
      if (id && itemsById.has(id)) n++;
    }
    return n;
  }, [effectiveAvatarSlots, itemsById]);

  const wornAnchorBuckets = useMemo(
    () =>
      Array.from(
        new Set(activeSelectedEntries.map(({ item }) => detectGarmentColorBucket(item))),
      ),
    [activeSelectedEntries],
  );

  // Category & Subcategory counts across filtered pool (ignoring Category/Subcategory pill itself so counts stay live)
  const baseFilteredPool = useMemo(() => {
    const q = slotSearch.trim().toLowerCase();
    return activeNonArchivedItems.filter((it) => {
      if (!itemMatchesUnifiedFilters(it, mixerFilters, palette, wornAnchorBuckets)) {
        return false;
      }
      if (compatibleOnly && activeSelectedEntries.length > 0) {
        const sl = classifyTryOnSlot(it);
        if (!sl) return false;
        const anchors = activeSelectedEntries.filter((e) => e.slot !== sl);
        if (anchors.length > 0 && !scoreItemCompatibility(it, sl, anchors, palette)) {
          return false;
        }
      }
      if (!q) return true;
      return `${it.name} ${it.designer} ${it.color} ${it.subcategory} ${it.category} ${it.material} ${it.pattern} ${it.notes ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [
    activeNonArchivedItems,
    mixerFilters,
    palette,
    wornAnchorBuckets,
    compatibleOnly,
    activeSelectedEntries,
    slotSearch,
  ]);

  const categoryFamilyCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const it of baseFilteredPool) {
      const { familyId } = classifyItemFamilyAndSub(it);
      counts.set(familyId, (counts.get(familyId) ?? 0) + 1);
    }
    return counts;
  }, [baseFilteredPool]);

  const activeFamilyDef = useMemo(
    () =>
      activeCategoryFamily === 'all'
        ? null
        : (ITEM_FAMILY_DEFS.find((f) => f.id === activeCategoryFamily) ?? null),
    [activeCategoryFamily],
  );

  const subcategoryPillsForFamily = useMemo(() => {
    if (!activeFamilyDef) return [];
    const counts = new Map<string, number>();
    for (const it of baseFilteredPool) {
      const { familyId, subcategoryLabel } = classifyItemFamilyAndSub(it);
      if (familyId === activeFamilyDef.id) {
        counts.set(subcategoryLabel, (counts.get(subcategoryLabel) ?? 0) + 1);
      }
    }
    const ordered = Array.from(counts.keys()).sort((a, b) => {
      const ia = activeFamilyDef.subcategories.indexOf(a);
      const ib = activeFamilyDef.subcategories.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
    return ordered.map((label) => ({ label, count: counts.get(label) ?? 0 }));
  }, [activeFamilyDef, baseFilteredPool]);

  const flaggedPoolCount = useMemo(
    () => activeNonArchivedItems.filter((it) => Boolean(it.flagged)).length,
    [activeNonArchivedItems],
  );

  const displayedStepAItems = useMemo(() => {
    return baseFilteredPool.filter((it) => {
      if (flaggedOnly && !it.flagged) return false;
      if (activeCategoryFamily === 'all') return true;
      const { familyId, subcategoryLabel } = classifyItemFamilyAndSub(it);
      if (familyId !== activeCategoryFamily) return false;
      if (activeSubcategory !== 'All' && subcategoryLabel !== activeSubcategory) return false;
      return true;
    });
  }, [baseFilteredPool, flaggedOnly, activeCategoryFamily, activeSubcategory]);

  // Default hierarchical grouping: Category -> Subcategory -> Color
  const groupedStepAHierarchy = useMemo(
    () => groupItemsByCategorySubcategoryColor(displayedStepAItems),
    [displayedStepAItems],
  );

  const savedOutfitSignatures = useMemo(
    () => new Set(savedOutfits.map((o) => computeOutfitSignature(o.slots))),
    [savedOutfits],
  );
  const savedOutfitNames = useMemo(
    () => new Set(savedOutfits.map((o) => o.name.trim().toLowerCase())),
    [savedOutfits],
  );

  const savedItemsPool = useMemo(() => {
    const seen = new Set<string>();
    const list: ClosetItem[] = [];
    for (const so of savedOutfits) {
      for (const id of Object.values(so.slots)) {
        if (!id || seen.has(id)) continue;
        const it = itemsById.get(id);
        if (it) {
          seen.add(id);
          list.push(it);
        }
      }
    }
    return list.length > 0 ? list : activeNonArchivedItems;
  }, [savedOutfits, itemsById, activeNonArchivedItems]);

  const filteredSavedOutfits = useMemo(
    () =>
      savedOutfits.filter((o) => {
        const pieceList = Object.values(o.slots)
          .filter((id): id is string => Boolean(id))
          .map((id) => itemsById.get(id))
          .filter((it): it is ClosetItem => Boolean(it));
        return outfitMatchesUnifiedFilters(pieceList, savedFilters, palette, {
          occasion: o.occasion ?? 'Weekend',
        });
      }),
    [savedOutfits, savedFilters, palette, itemsById],
  );

  const handleToggleItemSelection = (it: ClosetItem) => {
    const slot = classifyTryOnSlot(it);
    if (!slot) return;
    const nextVal = selectedSlots[slot] === it.id ? null : it.id;
    const nextSlots: Record<string, string | null> = {
      ...selectedSlots,
      [slot]: nextVal,
    };
    if (nextVal) {
      if (slot === 'top' && isDressOrOnePiece(it)) {
        nextSlots.bottom = null;
      } else if (slot === 'bottom' && selectedSlots.top) {
        const curTop = itemsById.get(selectedSlots.top);
        if (isDressOrOnePiece(curTop)) {
          nextSlots.top = null;
        }
      }
    }
    onChangeSlots(nextSlots);
  };

  const handleClearAllSelected = () => {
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
  };

  const handleCommitSaveOutfit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newOutfitName.trim();
    if (!trimmed) return;
    onSaveOutfit(trimmed, newOutfitOccasion, effectiveAvatarSlots);
    setNewOutfitName('');
    setSaveComposerOpen(false);
    setMode('outfits');
  };

  const chipToggleStyle = (active: boolean): React.CSSProperties => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    height: 30,
    padding: '0 11px',
    borderRadius: 999,
    fontSize: 12,
    fontWeight: active ? 600 : 500,
    border: active ? '1px solid var(--accent)' : '1px solid var(--line)',
    background: active ? 'var(--accent-soft)' : 'var(--surface)',
    color: active ? 'var(--accent)' : 'var(--ink)',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    flexShrink: 0,
  });

  const stepGoalSummaryParts = useMemo(() => {
    const parts: string[] = [];
    if (activeSelectedEntries.length > 0) {
      parts.push(
        `${activeSelectedEntries.length} ${activeSelectedEntries.length === 1 ? 'piece' : 'pieces'} picked`,
      );
    }
    if (goalFormality !== 'Any') parts.push(goalFormality);
    if (goalWarmth !== 'Any') parts.push(`${goalWarmth} weather`);
    for (const c of goalCues) {
      const def = GARMENT_CUE_OPTIONS.find((o) => o.id === c);
      if (def) parts.push(def.label);
    }
    if (goalDescription.trim()) parts.push(`“${goalDescription.trim()}”`);
    return parts;
  }, [activeSelectedEntries.length, goalFormality, goalWarmth, goalCues, goalDescription]);

  const formattedTemp =
    owner === 'briar'
      ? `${Math.round(morningWeather.tempC)}°C`
      : `${Math.round((morningWeather.tempC * 9) / 5 + 32)}°F`;
  const weatherWarmth: BuilderWarmthChoice =
    morningWeather.tempC <= 10 ? 'Cold' : morningWeather.tempC >= 22.5 ? 'Warm' : 'Mild';

  const handleQuickWeatherPick = (formality: BuilderFormalityChoice) => {
    setMode('mixer');
    setGoalWarmth(weatherWarmth);
    setGoalFormality(formality);
    setBuilderStep('suggestions');
    setPreviewSuggestionSig(null);
    setSuggestionSeed((s) => s + 1);
    setTimeout(() => {
      rightPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  return (
    <section aria-label="Outfit Builder" style={{ paddingBottom: 48, minWidth: 0 }}>
      {/* Sticky Mini-Avatar Strip While Scrolling on Mobile */}
      {mode === 'mixer' && avatarOutOfView && (
        <div
          role="region"
          aria-label="Live outfit preview bar"
          style={{
            position: 'fixed',
            top: topbarBottom + 6,
            left: 12,
            right: 12,
            zIndex: 31,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            padding: '6px 8px 6px 8px',
            borderRadius: 999,
            background: 'rgba(255, 255, 255, 0.96)',
            backdropFilter: 'blur(10px)',
            border: '1px solid var(--line-strong)',
            boxShadow: 'var(--shadow-2)',
          }}
        >
          <button
            type="button"
            onClick={() =>
              avatarStageCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
            }
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              border: 'none',
              background: 'transparent',
              padding: 0,
              cursor: 'pointer',
              minWidth: 0,
              textAlign: 'left',
            }}
            title="Scroll up to view full avatar"
          >
            <span
              style={{
                width: 34,
                height: 38,
                borderRadius: 10,
                background: '#ffffff',
                border: '1px solid #dadce0',
                overflow: 'hidden',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {miniAvatarUrl && (
                <img
                  src={miniAvatarUrl}
                  alt="Mini avatar preview"
                  style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top' }}
                />
              )}
            </span>
            <span style={{ minWidth: 0 }}>
              <strong
                style={{
                  display: 'block',
                  fontSize: 12.5,
                  color: '#202124',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {avatarDisplayedCount === 0
                  ? 'Empty avatar'
                  : `${avatarDisplayedCount} ${avatarDisplayedCount === 1 ? 'piece' : 'pieces'} on avatar`}
              </strong>
              <span style={{ display: 'block', fontSize: 11, color: '#5f6368' }}>
                Tap to expand
              </span>
            </span>
          </button>

          <button
            type="button"
            className="btn btn--primary btn--sm"
            style={{ flexShrink: 0, height: 34, padding: '0 12px' }}
            onClick={() => {
              if (builderStep === 'suggestions') {
                setBuilderStep('input');
              } else {
                setBuilderStep('suggestions');
                setPreviewSuggestionSig(null);
              }
              rightPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          >
            <Sparkles size={13} />
            <span>{builderStep === 'suggestions' ? 'Pick Clothes' : 'AI Suggestions →'}</span>
          </button>
        </div>
      )}

      {/* Clean Mode Tabs + 1-Tap Morning Weather Card */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          marginBottom: 12,
        }}
      >
        <div
          className="segmented-tabs"
          role="tablist"
          aria-label="Outfit Builder views"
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

        {/* 1-Tap Morning Weather Card */}
        {mode === 'mixer' && (
          <div
            style={{
              display: 'inline-flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 8,
              padding: '6px 10px 6px 12px',
              borderRadius: 999,
              background: 'var(--surface)',
              border: '1px solid var(--line)',
              fontSize: 12.5,
              maxWidth: '100%',
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                color: 'var(--ink)',
                fontWeight: 500,
              }}
            >
              <CloudSun size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
              <span>
                {formattedTemp} · {morningWeather.label}
              </span>
            </span>

            <button
              type="button"
              onClick={handleLocateWeather}
              title="Use my current location for weather"
              aria-label="Use my current location for weather"
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--ink-2)',
                padding: 2,
                display: 'inline-flex',
                cursor: 'pointer',
              }}
            >
              <MapPin size={13} />
            </button>

            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <button
                type="button"
                className="btn btn--sm"
                style={{ height: 28, padding: '0 10px', fontSize: 12 }}
                onClick={() => handleQuickWeatherPick('Smart Casual')}
              >
                Work
              </button>
              <button
                type="button"
                className="btn btn--sm"
                style={{ height: 28, padding: '0 10px', fontSize: 12 }}
                onClick={() => handleQuickWeatherPick('Casual')}
              >
                Casual
              </button>
            </span>
          </div>
        )}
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
        {/* Pure #FFFFFF Head-On Studio Avatar Stage */}
        <div
          ref={avatarStageCardRef}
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
                background:
                  mode === 'mixer' && builderStep === 'suggestions' ? '#e8f0fe' : '#f1f3f4',
                color: mode === 'mixer' && builderStep === 'suggestions' ? '#1a73e8' : '#202124',
              }}
            >
              {mode === 'mixer' && builderStep === 'suggestions'
                ? 'AI Suggestion Preview'
                : avatarDisplayedCount === 0
                  ? 'No Clothes Selected'
                  : `${avatarDisplayedCount} Selected`}
            </span>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {effectiveAvatarSlots.top && effectiveAvatarSlots.outer && (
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

              {avatarDisplayedCount > 0 && (
                <button
                  type="button"
                  className="btn btn--sm"
                  style={{ background: '#f8f9fa', color: '#202124', borderColor: '#dadce0' }}
                  onClick={() => setSaveComposerOpen((v) => !v)}
                >
                  <Bookmark size={13} />
                  <span>Save Look</span>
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

        {/* Right Panel: 2-Step Build an Outfit (A. Your Input -> B. AI Suggestions) OR Saved Outfits */}
        <div ref={rightPanelRef} className="builder-right-panel">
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
                {avatarDisplayedCount > 0 && (
                  <button
                    type="button"
                    className="btn btn--sm btn--primary"
                    onClick={() => setSaveComposerOpen(true)}
                  >
                    <Bookmark size={13} />
                    <span>Save Current</span>
                  </button>
                )}
              </div>

              <div style={{ marginBottom: 12 }}>
                <UnifiedFilterBar
                  items={savedItemsPool}
                  palette={palette}
                  filters={savedFilters}
                  onChange={setSavedFilters}
                />
              </div>

              {filteredSavedOutfits.length === 0 ? (
                <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--ink-2)', fontSize: 13.5 }}>
                  {!isUnifiedFilterEmpty(savedFilters) ? (
                    <>
                      No saved outfits match these filters.{' '}
                      <button
                        type="button"
                        className="btn btn--sm"
                        style={{ marginLeft: 8 }}
                        onClick={() => setSavedFilters(EMPTY_UNIFIED_FILTERS)}
                      >
                        Reset Filters
                      </button>
                    </>
                  ) : (
                    <>
                      No saved outfits yet. Use <strong>Build an Outfit</strong> to pick pieces or generate{' '}
                      <strong>AI Suggestions</strong>, then tap <strong>Save</strong>.
                    </>
                  )}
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
                                setBuilderStep('input');
                                setMode('mixer');
                              }}
                            >
                              Try On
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
                                {p.flatLayUrl ? (
                                  <img
                                    src={p.flatLayUrl}
                                    alt={p.name}
                                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                  />
                                ) : (
                                  <GarmentFlatLaySvg
                                    category={p.category}
                                    subcategory={p.subcategory}
                                    colorHex={p.colorHex}
                                    pattern={p.pattern}
                                  />
                                )}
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
          ) : (
            <div style={{ minWidth: 0, display: 'grid', gap: 14 }}>
              {/* 2-Step Progress Switcher: A. YOUR INPUT | B. AI SUGGESTIONS */}
              <div
                role="tablist"
                aria-label="Outfit Builder steps"
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 8,
                  padding: 4,
                  borderRadius: 14,
                  background: 'var(--bg-band)',
                  border: '1px solid var(--line)',
                }}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={builderStep === 'input'}
                  onClick={() => setBuilderStep('input')}
                  style={{
                    padding: '9px 10px',
                    borderRadius: 10,
                    border: builderStep === 'input' ? '1px solid var(--accent)' : '1px solid transparent',
                    background: builderStep === 'input' ? 'var(--surface)' : 'transparent',
                    color: builderStep === 'input' ? 'var(--accent)' : 'var(--ink-2)',
                    fontWeight: 700,
                    fontSize: 12.5,
                    cursor: 'pointer',
                    boxShadow: builderStep === 'input' ? 'var(--shadow-1)' : 'none',
                    textAlign: 'left',
                  }}
                >
                  <div>A. Your Input</div>
                  <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--ink-2)', marginTop: 1 }}>
                    {activeSelectedEntries.length > 0
                      ? `${activeSelectedEntries.length} selected`
                      : 'Pick clothes & goal'}
                  </div>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={builderStep === 'suggestions'}
                  onClick={() => {
                    setBuilderStep('suggestions');
                    if (aiSuggestions[0]) setPreviewSuggestionSig(aiSuggestions[0].signature);
                  }}
                  style={{
                    padding: '9px 10px',
                    borderRadius: 10,
                    border:
                      builderStep === 'suggestions'
                        ? '1px solid var(--accent)'
                        : '1px solid transparent',
                    background: builderStep === 'suggestions' ? 'var(--surface)' : 'transparent',
                    color: builderStep === 'suggestions' ? 'var(--accent)' : 'var(--ink-2)',
                    fontWeight: 700,
                    fontSize: 12.5,
                    cursor: 'pointer',
                    boxShadow: builderStep === 'suggestions' ? 'var(--shadow-1)' : 'none',
                    textAlign: 'left',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Sparkles size={13} />
                    <span>B. AI Suggestions</span>
                  </div>
                  <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--ink-2)', marginTop: 1 }}>
                    {aiSuggestions.length} {aiSuggestions.length === 1 ? 'option' : 'options'} ready
                  </div>
                </button>
              </div>

              {builderStep === 'input' ? (
                /* =============================================================
                   STEP A: YOUR INPUT (Outfit Goal + Hierarchical Closet Picker)
                   ============================================================= */
                <div style={{ display: 'grid', gap: 14, minWidth: 0 }}>
                  <div
                    style={{
                      padding: 14,
                      borderRadius: 16,
                      background: 'var(--bg-band)',
                      border: '1px solid var(--line)',
                      display: 'grid',
                      gap: 11,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>
                        Pick any clothes below and/or describe the outfit
                      </div>
                      {(goalFormality !== 'Any' ||
                        goalWarmth !== 'Any' ||
                        goalCues.length > 0 ||
                        Boolean(goalDescription.trim())) && (
                        <button
                          type="button"
                          onClick={() => {
                            setGoalFormality('Any');
                            setGoalWarmth('Any');
                            setGoalCues([]);
                            setGoalDescription('');
                          }}
                          style={{
                            border: 'none',
                            background: 'none',
                            color: 'var(--accent)',
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: 'pointer',
                            padding: 0,
                          }}
                        >
                          Reset goal
                        </button>
                      )}
                    </div>

                    {/* Selected Clothes Chips */}
                    {activeSelectedEntries.length > 0 && (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          overflowX: 'auto',
                          paddingBottom: 2,
                          maxWidth: '100%',
                        }}
                      >
                        {activeSelectedEntries.map(({ slot, item }) => (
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
                              border: '1px solid var(--accent)',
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
                            {onFlagItem && (
                              <button
                                type="button"
                                onClick={() => onFlagItem(item)}
                                aria-label={`Flag issue with ${item.name}`}
                                title={item.flagged ? 'Edit flagged issue' : 'Flag incorrect item'}
                                style={{
                                  border: 'none',
                                  background: 'transparent',
                                  color: item.flagged ? '#c5221f' : 'inherit',
                                  opacity: item.flagged ? 1 : 0.78,
                                  padding: 0,
                                  display: 'inline-flex',
                                  cursor: 'pointer',
                                }}
                              >
                                <Flag size={12} fill={item.flagged ? 'currentColor' : 'none'} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onChangeSlots({ ...selectedSlots, [slot]: null })}
                              aria-label={`Unselect ${item.name}`}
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
                          onClick={handleClearAllSelected}
                        >
                          <RotateCcw size={12} />
                          <span>Clear</span>
                        </button>
                      </div>
                    )}

                    {/* Formality Row */}
                    <div style={{ display: 'grid', gap: 5 }}>
                      <div
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          color: 'var(--ink-2)',
                        }}
                      >
                        Formality
                      </div>
                      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
                        {FORMALITY_OPTIONS.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setGoalFormality(opt)}
                            style={chipToggleStyle(goalFormality === opt)}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Warmth Row */}
                    <div style={{ display: 'grid', gap: 5 }}>
                      <div
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          color: 'var(--ink-2)',
                        }}
                      >
                        Warmth
                      </div>
                      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
                        {WARMTH_OPTIONS.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setGoalWarmth(opt)}
                            style={chipToggleStyle(goalWarmth === opt)}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Clothing Silhouette / Layer Cues */}
                    <div style={{ display: 'grid', gap: 5 }}>
                      <div
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          color: 'var(--ink-2)',
                        }}
                      >
                        Clothing Preferences (Optional)
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {GARMENT_CUE_OPTIONS.map((cue) => {
                          const act = goalCues.includes(cue.id);
                          return (
                            <button
                              key={cue.id}
                              type="button"
                              onClick={() =>
                                setGoalCues((prev) =>
                                  prev.includes(cue.id)
                                    ? prev.filter((c) => c !== cue.id)
                                    : [...prev, cue.id],
                                )
                              }
                              style={chipToggleStyle(act)}
                            >
                              {act && <Check size={12} />}
                              <span>{cue.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Free-Text Outfit Description + Step B CTA */}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        setBuilderStep('suggestions');
                        if (aiSuggestions[0]) setPreviewSuggestionSig(aiSuggestions[0].signature);
                      }}
                      style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}
                    >
                      <input
                        type="text"
                        value={goalDescription}
                        onChange={(e) => setGoalDescription(e.target.value)}
                        placeholder="Describe your outfit (e.g., relaxed dinner, sweater + chinos, something blue)..."
                        style={{
                          flex: '1 1 200px',
                          minWidth: 0,
                          height: 38,
                          padding: '0 13px',
                          borderRadius: 999,
                          border: '1px solid var(--line-strong)',
                          background: 'var(--surface)',
                          color: 'var(--ink)',
                          fontSize: 13,
                        }}
                      />
                      <button
                        type="submit"
                        className="btn btn--primary"
                        style={{ height: 38, padding: '0 16px', flexShrink: 0 }}
                      >
                        <Sparkles size={14} />
                        <span>
                          {activeSelectedEntries.length > 0
                            ? 'Fill In the Rest'
                            : 'See AI Suggestions'}
                        </span>
                        <ArrowRight size={14} />
                      </button>
                    </form>
                  </div>

                  {/* Step A Closet Browser Controls */}
                  <div style={{ display: 'grid', gap: 8, minWidth: 0 }}>
                    {/* Quick Category Filter Pills */}
                    <div
                      style={{
                        display: 'flex',
                        gap: 6,
                        overflowX: 'auto',
                        paddingBottom: 4,
                        maxWidth: '100%',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveCategoryFamily('all');
                          setActiveSubcategory('All');
                        }}
                        style={chipToggleStyle(activeCategoryFamily === 'all')}
                      >
                        <span>All Categories</span>
                        <span style={{ opacity: 0.7 }}>{baseFilteredPool.length}</span>
                      </button>
                      {ITEM_FAMILY_DEFS.map((fam) => {
                        const cnt = categoryFamilyCounts.get(fam.id) ?? 0;
                        if (cnt === 0 && activeCategoryFamily !== fam.id) return null;
                        const isAct = activeCategoryFamily === fam.id;
                        return (
                          <button
                            key={fam.id}
                            type="button"
                            onClick={() => {
                              setActiveCategoryFamily(isAct ? 'all' : fam.id);
                              setActiveSubcategory('All');
                            }}
                            style={chipToggleStyle(isAct)}
                          >
                            <span>{fam.label}</span>
                            <span style={{ opacity: 0.7 }}>{cnt}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Clickable Subcategory Pills when a Category is selected */}
                    {subcategoryPillsForFamily.length > 0 && (
                      <div
                        role="group"
                        aria-label="Subcategory filters"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          overflowX: 'auto',
                          paddingBottom: 4,
                          maxWidth: '100%',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveSubcategory('All')}
                          style={chipToggleStyle(activeSubcategory === 'All')}
                        >
                          All {activeFamilyDef?.label}
                        </button>
                        {subcategoryPillsForFamily.map((sub) => (
                          <button
                            key={sub.label}
                            type="button"
                            onClick={() =>
                              setActiveSubcategory((prev) =>
                                prev === sub.label ? 'All' : sub.label,
                              )
                            }
                            style={chipToggleStyle(activeSubcategory === sub.label)}
                          >
                            <span>{sub.label}</span>
                            <span style={{ opacity: 0.7 }}>{sub.count}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Search + Add Item + Optional Compatible Toggle */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, minWidth: 0 }}>
                      <input
                        type="search"
                        value={slotSearch}
                        onChange={(e) => setSlotSearch(e.target.value)}
                        placeholder="Filter closet by color, brand, fabric..."
                        style={{
                          flex: '1 1 160px',
                          minWidth: 0,
                          height: 34,
                          padding: '0 12px',
                          borderRadius: 999,
                          border: '1px solid var(--line-strong)',
                          background: 'var(--bg)',
                          color: 'var(--ink)',
                          fontSize: 12.5,
                        }}
                      />
                      {activeSelectedEntries.length > 0 && (
                        <button
                          type="button"
                          className={`btn btn--sm ${compatibleOnly ? 'btn--primary' : ''}`}
                          onClick={() => setCompatibleOnly((v) => !v)}
                        >
                          <Sparkles size={13} />
                          <span>{compatibleOnly ? 'Compatible Only' : 'Filter Compatible'}</span>
                        </button>
                      )}
                      {(flaggedPoolCount > 0 || flaggedOnly) && (
                        <button
                          type="button"
                          className="btn btn--sm"
                          onClick={() => setFlaggedOnly((v) => !v)}
                          style={
                            flaggedOnly
                              ? { background: '#fce8e6', borderColor: '#c5221f', color: '#b3261e' }
                              : undefined
                          }
                        >
                          <Flag size={13} fill={flaggedOnly ? 'currentColor' : 'none'} />
                          <span>Flagged ({flaggedPoolCount})</span>
                        </button>
                      )}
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

                    <UnifiedFilterBar
                      items={activeNonArchivedItems}
                      palette={palette}
                      filters={mixerFilters}
                      onChange={setMixerFilters}
                      hideItemSection
                      hasExtraActive={
                        activeCategoryFamily !== 'all' ||
                        activeSubcategory !== 'All' ||
                        compatibleOnly ||
                        flaggedOnly ||
                        Boolean(slotSearch.trim())
                      }
                      onResetExtra={() => {
                        setActiveCategoryFamily('all');
                        setActiveSubcategory('All');
                        setCompatibleOnly(false);
                        setFlaggedOnly(false);
                        setSlotSearch('');
                      }}
                    />
                  </div>

                  {/* Hierarchical Closet Items: Category -> Subcategory -> Color */}
                  {groupedStepAHierarchy.length === 0 ? (
                    <div
                      style={{
                        padding: 24,
                        textAlign: 'center',
                        fontSize: 13,
                        color: 'var(--ink-2)',
                      }}
                    >
                      {owner === 'briar'
                        ? 'Upload Briar’s clothing or accessory photos to select them here.'
                        : 'No matching clothes for these filters.'}
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gap: 36 }}>
                      {groupedStepAHierarchy.map((grp) => (
                        <section key={grp.familyId} style={{ display: 'grid', gap: 20 }}>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'baseline',
                              justifyContent: 'space-between',
                              gap: 12,
                              paddingBottom: 10,
                              borderBottom: '1px solid var(--line)',
                            }}
                          >
                            <h2
                              style={{
                                fontFamily: 'var(--font-display)',
                                fontSize: 'clamp(19px, 2.2vw, 24px)',
                                fontWeight: 500,
                                letterSpacing: '-0.02em',
                                margin: 0,
                                color: 'var(--ink)',
                              }}
                            >
                              {grp.categoryLabel}
                            </h2>
                            <span style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>
                              {grp.totalCount} {grp.totalCount === 1 ? 'piece' : 'pieces'}
                            </span>
                          </div>

                          <div style={{ display: 'grid', gap: 24 }}>
                            {grp.subcategories.map((sub) => (
                              <div key={sub.subcategory}>
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 8,
                                    marginBottom: 10,
                                  }}
                                >
                                  <h3
                                    style={{
                                      fontSize: 12.5,
                                      fontWeight: 700,
                                      textTransform: 'uppercase',
                                      letterSpacing: '0.06em',
                                      color: 'var(--ink-2)',
                                      margin: 0,
                                    }}
                                  >
                                    {sub.subcategory}
                                  </h3>
                                  <span style={{ fontSize: 12, color: 'var(--ink-2)', opacity: 0.75 }}>
                                    · {sub.items.length}
                                  </span>
                                </div>

                                <div className="closet-grid closet-grid--builder">
                                  {sub.items.map((it) => {
                                    const itemSlot = classifyTryOnSlot(it);
                                    const isSelected = Boolean(
                                      itemSlot && selectedSlots[itemSlot] === it.id,
                                    );
                                    return (
                                      <GarmentCard
                                        key={it.id}
                                        item={it}
                                        isSelected={isSelected}
                                        activeFilterStyles={mixerFilters.styles}
                                        primaryActionLabel={`Select ${it.name}`}
                                        onPrimaryClick={handleToggleItemSelection}
                                        onZoomImage={onZoomImage}
                                        onFlagItem={onFlagItem}
                                      />
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        </section>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                /* =============================================================
                   STEP B: AI SUGGESTIONS (Save to Saved Outfits or Downvote 👎)
                   ============================================================= */
                <div style={{ display: 'grid', gap: 12, minWidth: 0 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      flexWrap: 'wrap',
                      padding: '10px 12px',
                      borderRadius: 14,
                      background: 'var(--bg-band)',
                      border: '1px solid var(--line)',
                    }}
                  >
                    <div style={{ fontSize: 12.5, color: 'var(--ink-2)', minWidth: 0 }}>
                      {stepGoalSummaryParts.length > 0 ? (
                        <>
                          <strong style={{ color: 'var(--ink)' }}>Goal:</strong>{' '}
                          {stepGoalSummaryParts.join(' · ')}
                        </>
                      ) : (
                        'Showing versatile outfit combinations from your closet'
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      <button
                        type="button"
                        className="btn btn--sm"
                        onClick={() => setBuilderStep('input')}
                      >
                        <ArrowLeft size={13} />
                        <span>Edit Input</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn--sm"
                        onClick={() => setSuggestionSeed((s) => s + 1)}
                      >
                        <RefreshCw size={13} />
                        <span>More Options</span>
                      </button>
                    </div>
                  </div>

                  {aiSuggestions.length === 0 ? (
                    <div
                      style={{
                        padding: '28px 16px',
                        textAlign: 'center',
                        borderRadius: 16,
                        border: '1px dashed var(--line-strong)',
                        color: 'var(--ink-2)',
                        fontSize: 13.5,
                      }}
                    >
                      <p style={{ margin: '0 0 12px' }}>
                        No remaining outfit combinations match those exact constraints without
                        reusing rejected outfits.
                      </p>
                      <button
                        type="button"
                        className="btn btn--sm btn--primary"
                        onClick={() => setBuilderStep('input')}
                      >
                        <ArrowLeft size={13} />
                        <span>Adjust Your Input</span>
                      </button>
                    </div>
                  ) : (
                    <div
                      style={{
                        display: 'grid',
                        gap: 12,
                        maxHeight: 580,
                        overflowY: 'auto',
                        paddingRight: 2,
                      }}
                    >
                      {aiSuggestions.map((sug) => {
                        const isPreviewing = activePreviewSuggestion?.signature === sug.signature;
                        const isSaved =
                          savedOutfitSignatures.has(sug.signature) ||
                          savedOutfitNames.has(sug.title.trim().toLowerCase());
                        const lockedSet = new Set<TryOnSlotKey>(sug.lockedSlotKeys);
                        const pieces = ORDERED_SLOTS.map((sl) => {
                          const id = sug.slots[sl];
                          const item = id ? itemsById.get(id) : undefined;
                          return item ? { slot: sl, item, locked: lockedSet.has(sl) } : null;
                        }).filter(
                          (
                            x,
                          ): x is { slot: TryOnSlotKey; item: ClosetItem; locked: boolean } =>
                            x !== null,
                        );

                        return (
                          <div
                            key={sug.id}
                            style={{
                              padding: 12,
                              borderRadius: 16,
                              border: isPreviewing
                                ? '2px solid var(--accent)'
                                : '1px solid var(--line)',
                              background: isPreviewing ? 'var(--accent-soft)' : 'var(--bg)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 9,
                              minWidth: 0,
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                justifyContent: 'space-between',
                                gap: 8,
                              }}
                            >
                              <button
                                type="button"
                                onClick={() => setPreviewSuggestionSig(sug.signature)}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  padding: 0,
                                  textAlign: 'left',
                                  cursor: 'pointer',
                                  minWidth: 0,
                                }}
                              >
                                <div
                                  style={{
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                    color: 'var(--accent)',
                                    marginBottom: 2,
                                  }}
                                >
                                  {sug.weather} · {sug.formality} · {sug.occasion}
                                </div>
                                <div
                                  style={{
                                    fontSize: 14,
                                    fontWeight: 600,
                                    color: 'var(--ink)',
                                    lineHeight: 1.3,
                                  }}
                                >
                                  {sug.title}
                                </div>
                                {sug.rationale && (
                                  <div
                                    style={{
                                      fontSize: 12,
                                      color: 'var(--ink-2)',
                                      marginTop: 2,
                                    }}
                                  >
                                    {sug.rationale}
                                  </div>
                                )}
                              </button>
                            </div>

                            {/* Piece Thumbnails */}
                            <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 2 }}>
                              {pieces.map(({ slot, item, locked }) => (
                                <button
                                  key={`${sug.id}-${slot}`}
                                  type="button"
                                  onClick={() => onOpenItem(item)}
                                  title={`${item.name}${locked ? ' (Selected in Step A)' : ''}`}
                                  style={{
                                    width: 54,
                                    height: 54,
                                    flexShrink: 0,
                                    padding: 5,
                                    borderRadius: 10,
                                    background: '#ffffff',
                                    border: locked
                                      ? '2px solid var(--accent)'
                                      : '1px solid var(--line)',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                >
                                  {item.flatLayUrl ? (
                                    <img
                                      src={item.flatLayUrl}
                                      alt={item.name}
                                      style={{
                                        width: '100%',
                                        height: '100%',
                                        objectFit: 'contain',
                                      }}
                                    />
                                  ) : (
                                    <GarmentFlatLaySvg
                                      category={item.category}
                                      subcategory={item.subcategory}
                                      colorHex={item.colorHex}
                                      pattern={item.pattern}
                                    />
                                  )}
                                </button>
                              ))}
                            </div>

                            {/* Actions: Preview on Avatar | Save to Saved Outfits | Customize | Downvote (Never show again) */}
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                              <button
                                type="button"
                                className={`btn btn--sm ${isPreviewing ? 'btn--primary' : ''}`}
                                onClick={() => setPreviewSuggestionSig(sug.signature)}
                              >
                                {isPreviewing ? <Check size={12} /> : null}
                                <span>{isPreviewing ? 'On Avatar' : 'Preview'}</span>
                              </button>

                              <button
                                type="button"
                                className={`btn btn--sm ${isSaved ? 'btn--tonal' : 'btn--primary'}`}
                                disabled={isSaved}
                                onClick={() => {
                                  if (!isSaved) {
                                    onSaveOutfit(sug.title, sug.occasion, sug.slots);
                                  }
                                }}
                              >
                                {isSaved ? <Check size={12} /> : <Bookmark size={12} />}
                                <span>{isSaved ? 'Saved' : 'Save'}</span>
                              </button>

                              <button
                                type="button"
                                className="btn btn--sm"
                                onClick={() => {
                                  onChangeSlots(sug.slots);
                                  setBuilderStep('input');
                                }}
                                title="Load these pieces into Step A to swap individual items"
                              >
                                <span>Edit Pieces</span>
                              </button>

                              <button
                                type="button"
                                className="btn btn--sm"
                                onClick={() => onRejectOutfitSignature(sug.signature)}
                                title="Downvote — won't show this outfit again"
                                aria-label={`Downvote ${sug.title}`}
                                style={{ marginLeft: 'auto' }}
                              >
                                <ThumbsDown size={13} />
                                <span>Reject</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
