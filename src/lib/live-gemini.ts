import type {
  BriarInterviewSession,
  BriarInterviewSummary,
  BriarInterviewTurn,
  ClosetItem,
  ClothingCategory,
  ClothingPattern,
  ItemWearVariant,
  OwnerId,
} from '../types';
import { classifyTryOnSlot, isDressOrOnePiece, type TryOnSlotKey } from './best-colors';
import {
  loadCloudSyncConfig,
  loadDeviceGeminiKey,
  pullHouseholdSync,
  saveDeviceGeminiKey,
} from './cloud-sync';
import { loadIdbValue, saveIdbValue } from './persistence';

export const TEXT_MODELS_ORDERED = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash',
];

export const IMAGE_MODELS_ORDERED = [
  'gemini-3.1-flash-image',
  'gemini-2.5-flash-image',
  'gemini-3-pro-image',
];

export interface WearPresetOption {
  id: string;
  label: string;
  prompt: string;
  isDefault?: boolean;
  isCustom?: boolean;
}

function basePrefix(): string {
  const base = import.meta.env.BASE_URL || '/';
  return base.endsWith('/') ? base : `${base}/`;
}

export function publicTryOnAssetUrl(relPath: string): string {
  const clean = relPath.startsWith('/') ? relPath.slice(1) : relPath;
  return `${basePrefix()}${clean}?v=58`;
}

export function getMasterAvatarUrl(
  owner: OwnerId,
  glassesOn = false,
  ponytailOn = false,
): string {
  if (owner === 'briar') {
    return publicTryOnAssetUrl(
      ponytailOn ? 'tryon/masters/briar_master_ponytail.jpg' : 'tryon/masters/briar_master.jpg',
    );
  }
  return publicTryOnAssetUrl(
    glassesOn ? 'tryon/masters/robbie_master_on.jpg' : 'tryon/masters/robbie_master_off.jpg',
  );
}

/**
 * Context-aware optional "How to Wear" presets per garment category/subcategory,
 * merged with any custom on-demand `item.wearVariants` created by the user.
 */
export function getItemWearPresets(item: ClosetItem, owner?: OwnerId): WearPresetOption[] {
  const effOwner = owner ?? item.owner ?? 'robbie';
  const sub = `${item.subcategory} ${item.name}`.toLowerCase();
  const slot = classifyTryOnSlot(item);
  const presets: WearPresetOption[] = [];

  if (slot === 'neckwear' && sub.includes('scarf')) {
    presets.push(
      {
        id: 'classic-knot',
        label: 'Classic Neck Knot',
        prompt: 'tied neatly in a classic soft French knot around the neck',
        isDefault: true,
      },
      {
        id: 'loose-drape',
        label: 'Loose Open Drape',
        prompt: 'draped loosely and untied around the neck with both ends hanging down naturally over the chest',
      },
      {
        id: 'parisian-loop',
        label: 'Parisian Loop',
        prompt: 'folded in half and looped snugly through itself in a Parisian winter loop at the collar',
      },
      {
        id: 'over-shoulders',
        label: 'Over Shoulders / Shawl',
        prompt: 'draped softly open across the shoulders like a light wrap',
      },
    );
  } else if (slot === 'top' && isDressOrOnePiece(item)) {
    presets.push({
      id: 'standard',
      label: 'Standard Drape',
      prompt: 'worn naturally with clean studio drape',
      isDefault: true,
    });
    if (sub.includes('shirt') || sub.includes('button') || sub.includes('long-sleeve')) {
      presets.push({
        id: 'sleeves-rolled',
        label: 'Sleeves Rolled Up',
        prompt: 'worn with the sleeves neatly rolled up to mid-forearm',
      });
    }
    if (sub.includes('button') || sub.includes('shirt') || sub.includes('wrap')) {
      presets.push({
        id: 'relaxed-neckline',
        label: 'Top Button Unbuttoned',
        prompt: 'worn with the top collar button casually undone for a relaxed neckline',
      });
    }
  } else if (slot === 'top') {
    const isLongSleeve =
      sub.includes('oxford') ||
      sub.includes('button-down') ||
      sub.includes('dress shirt') ||
      sub.includes('long-sleeve') ||
      sub.includes('flannel') ||
      sub.includes('blouse') ||
      sub.includes('chambray') ||
      sub.includes('linen shirt');
    const hasButtons =
      sub.includes('button') ||
      sub.includes('oxford') ||
      sub.includes('dress shirt') ||
      sub.includes('polo') ||
      sub.includes('henley') ||
      sub.includes('short-sleeve shirt') ||
      sub.includes('casual shirt');

    presets.push({
      id: 'standard',
      label: 'Standard Wear',
      prompt:
        effOwner === 'robbie'
          ? 'worn with a clean slim-tailored fit'
          : 'worn naturally with a clean flattering drape',
      isDefault: true,
    });
    if (isLongSleeve) {
      presets.push({
        id: 'sleeves-rolled',
        label: 'Sleeves Rolled Up',
        prompt: 'worn with sleeves neatly rolled twice up to mid-forearm',
      });
    }
    if (hasButtons) {
      presets.push({
        id: 'buttons-loosened',
        label: 'Buttons Loosened',
        prompt: 'worn with the top one or two collar buttons casually unbuttoned',
      });
    }
    presets.push(
      {
        id: 'full-tuck',
        label: 'Tucked In',
        prompt: 'neatly tucked all the way into the waistband',
      },
      {
        id: 'french-tuck',
        label: 'French Half-Tuck',
        prompt: 'styled with a relaxed front French tuck at the waist and softly untucked in back',
      },
      {
        id: 'untucked',
        label: 'Untucked',
        prompt: 'worn untucked falling cleanly over the waistband',
      },
    );
    if (effOwner === 'briar' && (hasButtons || sub.includes('tee') || sub.includes('t-shirt'))) {
      presets.push({
        id: 'front-knot',
        label: 'Tied at Waist',
        prompt: 'styled with the front hem tied in a subtle casual knot at the natural waist',
      });
    }
  } else if (slot === 'outer') {
    const isCardiganOrJacket =
      sub.includes('blazer') ||
      sub.includes('sport coat') ||
      sub.includes('jacket') ||
      sub.includes('coat') ||
      sub.includes('cardigan') ||
      sub.includes('parka') ||
      sub.includes('vest') ||
      sub.includes('overshirt') ||
      sub.includes('zip');
    if (isCardiganOrJacket) {
      presets.push(
        {
          id: 'open',
          label: 'Worn Open',
          prompt: 'worn open / unbuttoned in front to show the layer underneath',
          isDefault: true,
        },
        {
          id: 'closed',
          label: 'Buttoned / Zipped',
          prompt: 'worn neatly buttoned or zipped closed in front',
        },
      );
      if (sub.includes('cardigan') || sub.includes('sweater') || sub.includes('blazer') || sub.includes('jacket')) {
        presets.push({
          id: 'draped-shoulders',
          label: 'Draped Over Shoulders',
          prompt: 'draped effortlessly over the shoulders with sleeves resting loosely in front',
        });
      }
      if (!sub.includes('vest')) {
        presets.push({
          id: 'sleeves-pushed',
          label: 'Sleeves Pushed Up',
          prompt: 'worn with the sleeves casually pushed/scrunched slightly up the forearms',
        });
      }
    } else {
      // Pullover sweater / crewneck / hoodie
      presets.push(
        {
          id: 'standard',
          label: 'Worn Normally',
          prompt: 'worn normally with a clean tailored drape',
          isDefault: true,
        },
        {
          id: 'sleeves-pushed',
          label: 'Sleeves Pushed Up',
          prompt: 'worn with knit cuffs casually pushed up to mid-forearm',
        },
        {
          id: 'draped-shoulders',
          label: 'Tied Over Shoulders',
          prompt: 'draped preppy-style over the shoulders with sleeves loosely resting over the collarbone',
        },
      );
    }
  } else if (slot === 'bottom') {
    const isLongPant =
      sub.includes('jean') ||
      sub.includes('chino') ||
      sub.includes('trouser') ||
      sub.includes('pant');
    if (isLongPant) {
      presets.push(
        {
          id: 'straight-uncuffed',
          label: 'Straight Uncuffed Hem',
          prompt: 'straight uncuffed leg hems resting cleanly at the shoe top (never rolled cuffs)',
          isDefault: true,
        },
        {
          id: 'single-cuff',
          label: 'Rolled Cuff',
          prompt: 'styled with a neat single turn-up cuff at the ankle',
        },
      );
    }
  } else if (slot === 'hat' && (sub.includes('cap') || sub.includes('baseball'))) {
    presets.push(
      { id: 'forward', label: 'Brim Forward', prompt: 'worn facing straight forward', isDefault: true },
      { id: 'backward', label: 'Brim Backward', prompt: 'worn casually backward' },
    );
  }

  // Append any user-created custom wearVariants not already in preset IDs
  const seen = new Set(presets.map((p) => p.id));
  for (const wv of item.wearVariants ?? []) {
    if (!seen.has(wv.id)) {
      presets.push({
        id: wv.id,
        label: wv.label,
        prompt: wv.prompt,
        isCustom: true,
      });
      seen.add(wv.id);
    }
  }

  return presets;
}

interface RawGeminiPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

interface RawGeminiResponse {
  candidates?: Array<{
    finishReason?: string;
    finishMessage?: string;
    content?: {
      parts?: RawGeminiPart[];
    };
  }>;
}

export class GeminiQuotaOrKeyError extends Error {
  readonly isMissingKey: boolean;
  readonly isQuota: boolean;
  readonly isSafetyBlocked: boolean;
  constructor(
    message: string,
    opts: { isMissingKey?: boolean; isQuota?: boolean; isSafetyBlocked?: boolean } = {},
  ) {
    super(message);
    this.name = 'GeminiQuotaOrKeyError';
    this.isMissingKey = Boolean(opts.isMissingKey);
    this.isQuota = Boolean(opts.isQuota);
    this.isSafetyBlocked = Boolean(opts.isSafetyBlocked);
  }
}

/**
 * Calls Gemini via local server proxy (`/api/ai/proxy-generate`) when running locally,
 * or directly via `generativelanguage.googleapis.com` using the user's private device/synced key on PWA.
 */
async function invokeGemini(params: {
  models: string[];
  parts: RawGeminiPart[];
  generationConfig?: Record<string, unknown>;
}): Promise<{ modelUsed: string; parts: RawGeminiPart[] }> {
  let devKey = loadDeviceGeminiKey();

  // 0. If household sync is configured on this device but the AI key isn't cached yet, try pulling it silently
  if (!devKey) {
    const syncCfg = loadCloudSyncConfig();
    if (syncCfg?.enabled) {
      try {
        const { docs } = await pullHouseholdSync(syncCfg);
        for (let i = docs.length - 1; i >= 0; i -= 1) {
          const k = docs[i]?.sharedGeminiKey?.trim();
          if (k) {
            saveDeviceGeminiKey(k);
            devKey = k;
            break;
          }
        }
      } catch {
        // Ignore offline/relay failures and fall through
      }
    }
  }

  // 1. If no browser key is pasted yet, try local server proxy first (works in `npm run dev` / `npm start`)
  if (!devKey) {
    try {
      const resp = await fetch('/api/ai/proxy-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          models: params.models,
          contents: [{ role: 'user', parts: params.parts }],
          generationConfig: params.generationConfig,
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { modelUsed: string; response: RawGeminiResponse };
        const outParts = data.response?.candidates?.[0]?.content?.parts ?? [];
        if (outParts.length > 0) {
          return { modelUsed: data.modelUsed, parts: outParts };
        }
      } else if (resp.status === 402) {
        throw new GeminiQuotaOrKeyError(
          'Your AI Studio prepaid credits ran out. Top up credits at https://ai.studio/projects to keep generating live outfits.',
          { isQuota: true },
        );
      } else if (resp.status === 429) {
        throw new GeminiQuotaOrKeyError(
          'Your AI Studio key hit rate/quota limits. Wait a moment or check billing at https://ai.studio/projects.',
          { isQuota: true },
        );
      }
    } catch (err) {
      if (err instanceof GeminiQuotaOrKeyError) throw err;
      // Static PWA host (e.g., GitHub Pages) returns 404/405 -> fall through to missing key check
    }
  }

  if (!devKey) {
    throw new GeminiQuotaOrKeyError(
      'This browser is not connected to your private household link yet. Paste your synced link below once to enable live AI try-on.',
      { isMissingKey: true },
    );
  }

  let lastQuota = false;
  let lastSafety = false;
  let lastMsg = 'Gemini request failed';
  const isAqKey = devKey.startsWith('AQ.');

  for (const model of params.models) {
    const glUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(devKey)}`;
    const vertexUrl = `https://aiplatform.googleapis.com/v1beta1/publishers/google/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(devKey)}`;

    let tryVertexFallback = false;
    try {
      const resp = await fetch(glUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(55_000),
        body: JSON.stringify({
          contents: [{ role: 'user', parts: params.parts }],
          generationConfig: params.generationConfig,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as RawGeminiResponse & {
        error?: { message?: string };
      };
      if (resp.ok) {
        const cand = data.candidates?.[0];
        const outParts = cand?.content?.parts ?? [];
        if (outParts.length > 0) {
          return { modelUsed: model, parts: outParts };
        }
        const finish = (cand?.finishReason || '').toUpperCase();
        if (finish.includes('SAFETY') || finish.includes('PROHIBITED') || finish.includes('BLOCK')) {
          lastSafety = true;
          lastMsg = 'Image safety filter blocked this render.';
          continue;
        }
      } else {
        const apiMsg = data.error?.message || `HTTP ${resp.status}`;
        if (resp.status === 402 || /prepayment credits are depleted/i.test(apiMsg)) {
          throw new GeminiQuotaOrKeyError(
            'Your AI Studio prepaid credits ran out. Top up credits at https://ai.studio/projects to keep generating live outfits.',
            { isQuota: true },
          );
        }
        if (resp.status === 429) {
          lastQuota = true;
          lastMsg = apiMsg;
        } else if ((resp.status === 401 || resp.status === 403) && isAqKey) {
          // Only fall back to Vertex AI if the key itself is rejected by generativelanguage
          tryVertexFallback = true;
          lastMsg = apiMsg;
        } else {
          lastMsg = apiMsg;
        }
      }
    } catch (e) {
      if (e instanceof GeminiQuotaOrKeyError) throw e;
      lastMsg = e instanceof Error ? e.message : 'Network timeout';
    }

    if (tryVertexFallback) {
      try {
        const vResp = await fetch(vertexUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(55_000),
          body: JSON.stringify({
            contents: [{ role: 'user', parts: params.parts }],
            generationConfig: params.generationConfig,
          }),
        });
        const vData = (await vResp.json().catch(() => ({}))) as RawGeminiResponse & {
          error?: { message?: string };
        };
        if (vResp.ok) {
          const outParts = vData.candidates?.[0]?.content?.parts ?? [];
          if (outParts.length > 0) {
            return { modelUsed: model, parts: outParts };
          }
        }
      } catch {
        // Keep primary generativelanguage error message
      }
    }
  }

  throw new GeminiQuotaOrKeyError(
    lastQuota
      ? 'AI Studio rate or billing limit reached. Check credits at https://ai.studio/projects and try again.'
      : lastMsg,
    { isQuota: lastQuota, isSafetyBlocked: lastSafety },
  );
}

export async function urlToInlineImagePart(
  url: string,
  maxEdge = 960,
  quality = 0.88,
): Promise<RawGeminiPart | null> {
  if (!url) return null;
  let resolvedUrl = url;
  if (url.startsWith('idb://')) {
    const stored = await loadIdbValue<string>(url.slice('idb://'.length));
    if (!stored) return null;
    resolvedUrl = stored;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const w = img.naturalWidth || 640;
      const h = img.naturalHeight || 640;
      const sc = Math.min(1, maxEdge / Math.max(w, h));
      const tw = Math.max(1, Math.round(w * sc));
      const th = Math.max(1, Math.round(h * sc));
      const c = document.createElement('canvas');
      c.width = tw;
      c.height = th;
      const ctx = c.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, tw, th);
      ctx.drawImage(img, 0, 0, tw, th);
      const jpegUrl = c.toDataURL('image/jpeg', quality);
      const b64 = jpegUrl.split(',')[1] ?? '';
      resolve(b64 ? { inlineData: { mimeType: 'image/jpeg', data: b64 } } : null);
    };
    img.onerror = () => resolve(null);
    img.src = resolvedUrl;
  });
}

async function compressBase64ToWebpDataUrl(
  mimeType: string,
  b64Data: string,
  targetW: number,
  targetH: number,
  quality = 0.86,
): Promise<string> {
  const rawUrl = `data:${mimeType};base64,${b64Data}`;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = targetW;
      c.height = targetH;
      const ctx = c.getContext('2d');
      if (!ctx) {
        resolve(rawUrl);
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
      const sc = Math.min(targetW / img.naturalWidth, targetH / img.naturalHeight);
      const dw = Math.round(img.naturalWidth * sc);
      const dh = Math.round(img.naturalHeight * sc);
      ctx.drawImage(img, Math.round((targetW - dw) / 2), Math.round((targetH - dh) / 2), dw, dh);
      const webp = c.toDataURL('image/webp', quality);
      resolve(webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });
}

// ============================================================================
// 1. STARTER MANIFEST + PERMANENT INDEXEDDB VIRTUAL TRY-ON + CLIENT FACE-LOCK
// ============================================================================

export interface StarterOutfitEntry {
  id: string;
  itemId?: string;
  owner: OwnerId;
  title: string;
  occasion?: string;
  slots: Record<string, string | null>;
  styling?: Record<string, string>;
  imageUrl: string;
  glassesImageUrl?: string;
  ponytailImageUrl?: string;
}

let starterManifestPromise: Promise<StarterOutfitEntry[]> | null = null;
let starterByKeyPromise: Promise<Map<string, StarterOutfitEntry>> | null = null;

export function fetchStarterManifest(): Promise<StarterOutfitEntry[]> {
  if (!starterManifestPromise) {
    starterManifestPromise = fetch(publicTryOnAssetUrl('tryon/starter_outfits/manifest.json'))
      .then((r) => (r.ok ? r.json() : { outfits: [] }))
      .then((d: { outfits?: StarterOutfitEntry[] }) => (Array.isArray(d.outfits) ? d.outfits : []))
      .catch(() => []);
  }
  return starterManifestPromise;
}

function fetchStarterByKeyMap(): Promise<Map<string, StarterOutfitEntry>> {
  if (!starterByKeyPromise) {
    starterByKeyPromise = fetchStarterManifest().then((entries) => {
      const m = new Map<string, StarterOutfitEntry>();
      for (const entry of entries) {
        const k = computeAiTryOnCacheKey(entry.owner, entry.slots, entry.styling);
        m.set(k, entry);
      }
      return m;
    });
  }
  return starterByKeyPromise;
}

export async function fetchItemWornIndex(): Promise<Map<string, StarterOutfitEntry>> {
  const entries = await fetchStarterManifest();
  const byItem = new Map<string, StarterOutfitEntry>();
  for (const entry of entries) {
    if (entry.itemId) {
      byItem.set(entry.itemId, entry);
    }
  }
  return byItem;
}

const SLOT_ORDER_FOR_SIG: TryOnSlotKey[] = [
  'top',
  'outer',
  'bottom',
  'shoes',
  'eyewear',
  'belt',
  'watch',
  'neckwear',
  'hat',
  'gloves',
];

export function computeAiTryOnCacheKey(
  owner: OwnerId,
  slots: Record<string, string | null>,
  slotStyling?: Record<string, string>,
): string {
  const parts: string[] = [owner];
  for (const sl of SLOT_ORDER_FOR_SIG) {
    const id = slots[sl];
    if (!id) continue;
    const st = slotStyling?.[sl];
    const stPart =
      st &&
      st !== 'standard' &&
      st !== 'open' &&
      st !== 'straight-uncuffed' &&
      st !== 'classic-knot' &&
      st !== 'forward'
        ? `@${st}`
        : st === 'loose-drape' ||
            st === 'closed' ||
            st === 'single-cuff' ||
            st === 'sleeves-rolled' ||
            st === 'buttons-loosened' ||
            st === 'draped-shoulders' ||
            st === 'french-tuck' ||
            st === 'full-tuck' ||
            st === 'untucked' ||
            st === 'front-knot' ||
            st === 'parisian-loop' ||
            st === 'over-shoulders' ||
            st === 'sleeves-pushed' ||
            st === 'backward'
          ? `@${st}`
          : '';
    parts.push(`${sl}:${id}${stPart}`);
  }
  return parts.join('|');
}

export async function lookupStarterTryOnUrl(
  owner: OwnerId,
  slots: Record<string, string | null>,
  slotStyling?: Record<string, string>,
  glassesOn = false,
  ponytailOn = false,
): Promise<string | null> {
  const byKey = await fetchStarterByKeyMap();
  const targetKey = computeAiTryOnCacheKey(owner, slots, slotStyling);
  const entry = byKey.get(targetKey);
  if (!entry || entry.owner !== owner) return null;
  if (owner === 'briar' && ponytailOn && !entry.ponytailImageUrl) {
    return null;
  }
  const rel =
    owner === 'robbie' && glassesOn && entry.glassesImageUrl
      ? entry.glassesImageUrl
      : owner === 'briar' && ponytailOn && entry.ponytailImageUrl
        ? entry.ponytailImageUrl
        : entry.imageUrl;
  return publicTryOnAssetUrl(rel);
}

export interface CachedTryOnRecord {
  offUrl: string;
  onUrl?: string;
  createdAt: string;
}

export async function loadCachedAiTryOn(
  cacheKey: string,
  owner: OwnerId,
  glassesOn: boolean,
  ponytailOn = false,
): Promise<string | null> {
  const hairSuffix = owner === 'briar' && ponytailOn ? '|pony:1' : '';
  const rec = await loadIdbValue<CachedTryOnRecord>(`tryon_v4_${cacheKey}${hairSuffix}`);
  if (!rec) return null;
  if (owner === 'robbie' && glassesOn && rec.onUrl) return rec.onUrl;
  return rec.offUrl;
}

/**
 * High-resolution (1440x1920) client-side Face-Lock & 0ms Robbie Glasses Twin generator!
 * Aligns our locked 768x768 head portraits onto the 1440x1920 full-body image using pure inner-skin NCC
 * so facial identity never drifts, eyes stay crisp white, and zooming in 3x stays tack-sharp.
 */
async function buildFaceLockedPair(
  rawDataUrl: string,
  owner: OwnerId,
  skipUpperFaceLock: boolean,
  ponytailOn = false,
): Promise<{ offUrl: string; onUrl?: string }> {
  if (skipUpperFaceLock) {
    return { offUrl: rawDataUrl, onUrl: rawDataUrl };
  }
  const loadImg = (src: string): Promise<HTMLImageElement | null> =>
    new Promise((resolve) => {
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = src;
    });

  const bodyImg = await loadImg(rawDataUrl);
  if (!bodyImg) return { offUrl: rawDataUrl };

  const W = 1440;
  const H = 1920;
  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = W;
  baseCanvas.height = H;
  const bCtx = baseCanvas.getContext('2d');
  if (!bCtx) return { offUrl: rawDataUrl };
  bCtx.fillStyle = '#ffffff';
  bCtx.fillRect(0, 0, W, H);
  const bSc = Math.min(W / bodyImg.naturalWidth, H / bodyImg.naturalHeight);
  const bw = Math.round(bodyImg.naturalWidth * bSc);
  const bh = Math.round(bodyImg.naturalHeight * bSc);
  bCtx.drawImage(bodyImg, Math.round((W - bw) / 2), Math.round((H - bh) / 2), bw, bh);

  if (owner === 'robbie') {
    const [hOff, hOn] = await Promise.all([
      loadImg(publicTryOnAssetUrl('tryon/masters/robbie_head_off_512.webp')),
      loadImg(publicTryOnAssetUrl('tryon/masters/robbie_head_on_512.webp')),
    ]);
    if (!hOff || !hOn) return { offUrl: baseCanvas.toDataURL('image/webp', 0.92) };

    const roiX = 490,
      roiY = 45,
      roiW = 460,
      roiH = 390;
    const roiData = bCtx.getImageData(roiX, roiY, roiW, roiH).data;
    const roiGray = new Float32Array(roiW * roiH);
    for (let i = 0; i < roiW * roiH; i++) {
      roiGray[i] =
        0.299 * roiData[i * 4] + 0.587 * roiData[i * 4 + 1] + 0.114 * roiData[i * 4 + 2];
    }

    // Pure inner-skin template on 768x768 head: [232..532, 218..558] -> 300x340
    const tC = document.createElement('canvas');
    let bestScore = -1;
    let bestScale = 0.46;
    let bestLx = 120;
    let bestLy = 60;

    for (let s = 0.36; s <= 0.54; s += 0.015) {
      const tw = Math.round(300 * s);
      const th = Math.round(340 * s);
      tC.width = tw;
      tC.height = th;
      const tCtx = tC.getContext('2d');
      if (!tCtx) continue;
      tCtx.drawImage(hOff, 232, 218, 300, 340, 0, 0, tw, th);
      const td = tCtx.getImageData(0, 0, tw, th).data;
      const tg = new Float32Array(tw * th);
      let tMean = 0;
      for (let i = 0; i < tw * th; i++) {
        const v = 0.299 * td[i * 4] + 0.587 * td[i * 4 + 1] + 0.114 * td[i * 4 + 2];
        tg[i] = v;
        tMean += v;
      }
      tMean /= tw * th;
      let tVar = 0;
      for (let i = 0; i < tw * th; i++) {
        tg[i] -= tMean;
        tVar += tg[i] * tg[i];
      }
      const tStd = Math.sqrt(tVar) || 1;

      for (let ly = 10; ly <= roiH - th - 10; ly += 4) {
        for (let lx = 20; lx <= roiW - tw - 20; lx += 4) {
          let rMean = 0;
          for (let r = 0; r < th; r += 2) {
            const rowOff = (ly + r) * roiW + lx;
            for (let c = 0; c < tw; c += 2) rMean += roiGray[rowOff + c];
          }
          const cnt = Math.ceil(th / 2) * Math.ceil(tw / 2);
          rMean /= cnt;
          let num = 0,
            rVar = 0;
          for (let r = 0; r < th; r += 2) {
            const rowOff = (ly + r) * roiW + lx;
            const tOff = r * tw;
            for (let c = 0; c < tw; c += 2) {
              const rv = roiGray[rowOff + c] - rMean;
              const tv = tg[tOff + c];
              num += rv * tv;
              rVar += rv * rv;
            }
          }
          const cc = num / ((Math.sqrt(rVar) || 1) * (tStd * 0.5));
          if (cc > bestScore) {
            bestScore = cc;
            bestScale = s;
            bestLx = lx;
            bestLy = ly;
          }
        }
      }
    }

    const renderHeadVariant = (headImg: HTMLImageElement): string => {
      const out = document.createElement('canvas');
      out.width = W;
      out.height = H;
      const oCtx = out.getContext('2d')!;
      oCtx.drawImage(baseCanvas, 0, 0);

      const sw = Math.round(768 * bestScale);
      const sh = Math.round(768 * bestScale);
      const ox = Math.round(roiX + bestLx - 232 * bestScale);
      const oy = Math.round(roiY + bestLy - 218 * bestScale);

      const pC = document.createElement('canvas');
      pC.width = sw;
      pC.height = sh;
      const pCtx = pC.getContext('2d')!;
      pCtx.drawImage(headImg, 0, 0, sw, sh);
      pCtx.globalCompositeOperation = 'destination-in';
      const grad = pCtx.createRadialGradient(
        sw * 0.5,
        sh * 0.49,
        sw * 0.14,
        sw * 0.5,
        sh * 0.49,
        sw * 0.3,
      );
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(0.75, 'rgba(0,0,0,0.95)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      pCtx.fillStyle = grad;
      pCtx.fillRect(0, 0, sw, sh);

      oCtx.drawImage(pC, ox, oy);
      return out.toDataURL('image/webp', 0.92);
    };

    return {
      offUrl: renderHeadVariant(hOff),
      onUrl: renderHeadVariant(hOn),
    };
  }

  // Briar high-res inner-face lock (strictly inside cheeks/forehead so zero stray hair strand ever appears!)
  const bHead = await loadImg(
    publicTryOnAssetUrl(
      ponytailOn ? 'tryon/masters/briar_head_ponytail_512.webp' : 'tryon/masters/briar_head_512.webp',
    ),
  );
  if (!bHead) return { offUrl: baseCanvas.toDataURL('image/webp', 0.92) };

  const roiX = 500,
    roiY = 35,
    roiW = 440,
    roiH = 390;
  const roiData = bCtx.getImageData(roiX, roiY, roiW, roiH).data;
  const roiGray = new Float32Array(roiW * roiH);
  for (let i = 0; i < roiW * roiH; i++) {
    roiGray[i] = 0.299 * roiData[i * 4] + 0.587 * roiData[i * 4 + 1] + 0.114 * roiData[i * 4 + 2];
  }

  // Pure inner-skin template on 768x768 head: [280..488, 214..470] -> 208x256
  const tC = document.createElement('canvas');
  let bestScore = -1,
    bestScale = 0.58,
    bestLx = 130,
    bestLy = 60;
  for (let s = 0.42; s <= 0.66; s += 0.015) {
    const tw = Math.round(208 * s);
    const th = Math.round(256 * s);
    tC.width = tw;
    tC.height = th;
    const tCtx = tC.getContext('2d');
    if (!tCtx) continue;
    tCtx.drawImage(bHead, 280, 214, 208, 256, 0, 0, tw, th);
    const td = tCtx.getImageData(0, 0, tw, th).data;
    const tg = new Float32Array(tw * th);
    let tMean = 0;
    for (let i = 0; i < tw * th; i++) {
      const v = 0.299 * td[i * 4] + 0.587 * td[i * 4 + 1] + 0.114 * td[i * 4 + 2];
      tg[i] = v;
      tMean += v;
    }
    tMean /= tw * th;
    let tVar = 0;
    for (let i = 0; i < tw * th; i++) {
      tg[i] -= tMean;
      tVar += tg[i] * tg[i];
    }
    const tStd = Math.sqrt(tVar) || 1;
    for (let ly = 10; ly <= roiH - th - 10; ly += 4) {
      for (let lx = 20; lx <= roiW - tw - 20; lx += 4) {
        let rMean = 0;
        for (let r = 0; r < th; r += 2) {
          const rowOff = (ly + r) * roiW + lx;
          for (let c = 0; c < tw; c += 2) rMean += roiGray[rowOff + c];
        }
        const cnt = Math.ceil(th / 2) * Math.ceil(tw / 2);
        rMean /= cnt;
        let num = 0,
          rVar = 0;
        for (let r = 0; r < th; r += 2) {
          const rowOff = (ly + r) * roiW + lx;
          const tOff = r * tw;
          for (let c = 0; c < tw; c += 2) {
            const rv = roiGray[rowOff + c] - rMean;
            num += rv * tg[tOff + c];
            rVar += rv * rv;
          }
        }
        const cc = num / ((Math.sqrt(rVar) || 1) * (tStd * 0.5));
        if (cc > bestScore) {
          bestScore = cc;
          bestScale = s;
          bestLx = lx;
          bestLy = ly;
        }
      }
    }
  }

  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const oCtx = out.getContext('2d')!;
  oCtx.drawImage(baseCanvas, 0, 0);
  const sw = Math.round(768 * bestScale);
  const sh = Math.round(768 * bestScale);
  const ox = Math.round(roiX + bestLx - 280 * bestScale);
  const oy = Math.round(roiY + bestLy - 214 * bestScale);

  const pC = document.createElement('canvas');
  pC.width = sw;
  pC.height = sh;
  const pCtx = pC.getContext('2d')!;
  pCtx.drawImage(bHead, 0, 0, sw, sh);
  pCtx.globalCompositeOperation = 'destination-in';
  const grad = pCtx.createRadialGradient(
    sw * 0.5,
    sh * 0.45,
    sw * 0.1,
    sw * 0.5,
    sh * 0.45,
    sw * 0.215,
  );
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(0.72, 'rgba(0,0,0,0.93)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  pCtx.fillStyle = grad;
  pCtx.fillRect(0, 0, sw, sh);
  oCtx.drawImage(pC, ox, oy);

  return { offUrl: out.toDataURL('image/webp', 0.92) };
}

export async function generateAiVirtualTryOn(params: {
  owner: OwnerId;
  itemsById: Map<string, ClosetItem>;
  slots: Record<string, string | null>;
  slotStyling?: Record<string, string>;
  glassesOn?: boolean;
  ponytailOn?: boolean;
  forceRegenerate?: boolean;
}): Promise<{ imageUrl: string; source: 'starter' | 'cache' | 'live' }> {
  const {
    owner,
    itemsById,
    slots,
    slotStyling,
    glassesOn = false,
    ponytailOn = false,
    forceRegenerate = false,
  } = params;
  const cacheKey = computeAiTryOnCacheKey(owner, slots, slotStyling);

  if (!forceRegenerate) {
    const starter = await lookupStarterTryOnUrl(owner, slots, slotStyling, glassesOn, ponytailOn);
    if (starter) return { imageUrl: starter, source: 'starter' };

    const cached = await loadCachedAiTryOn(cacheKey, owner, glassesOn, ponytailOn);
    if (cached) return { imageUrl: cached, source: 'cache' };
  }

  // Assemble master avatar (matching Briar's Hair Down vs Ponytail choice!) + selected item flat-lays
  const masterUrl = getMasterAvatarUrl(owner, false, ponytailOn);
  const masterPart = await urlToInlineImagePart(masterUrl, 1280, 0.92);
  if (!masterPart) {
    throw new Error('Could not load studio master avatar image');
  }

  const parts: RawGeminiPart[] = [masterPart];
  const itemDescriptions: string[] = [];
  let imgIdx = 2;

  for (const sl of SLOT_ORDER_FOR_SIG) {
    const id = slots[sl];
    if (!id) continue;
    const item = itemsById.get(id);
    if (!item) continue;

    const presets = getItemWearPresets(item, owner);
    const chosenId = slotStyling?.[sl];
    const chosenPreset =
      presets.find((p) => p.id === chosenId) ?? presets.find((p) => p.isDefault) ?? presets[0];
    const customVariant = item.wearVariants?.find((w) => w.id === chosenId);
    const imgUrlToUse = customVariant?.imageUrl || item.flatLayUrl;

    let imgRefLabel = '';
    if (imgUrlToUse) {
      const part = await urlToInlineImagePart(imgUrlToUse, 896, 0.9);
      if (part) {
        parts.push(part);
        imgRefLabel = ` (shown in Image ${imgIdx++})`;
      }
    }

    const fitExtras = [
      item.fitNote ? `fit: ${item.fitNote}` : '',
      item.weightNote ? `fabric weight: ${item.weightNote}` : '',
      item.material && item.material !== 'Unknown' ? `material: ${item.material}` : '',
      item.notes ? `detail: ${item.notes}` : '',
    ]
      .filter(Boolean)
      .join(', ');

    const stylePhrase = chosenPreset ? ` — styled ${chosenPreset.prompt}` : '';
    itemDescriptions.push(
      `- ${sl.toUpperCase()}: ${item.name} (${item.color}, ${item.pattern} ${item.subcategory}${fitExtras ? `, ${fitExtras}` : ''})${imgRefLabel}${stylePhrase}`,
    );
  }

  const hasTop = Boolean(slots.top || slots.outer);
  const hasDress = Boolean(slots.top && isDressOrOnePiece(itemsById.get(slots.top)));
  const hasBottom = Boolean(slots.bottom) || hasDress;
  const hasShoes = Boolean(slots.shoes);

  const selectedItemsForRules = SLOT_ORDER_FOR_SIG.map((sl) =>
    slots[sl] ? itemsById.get(slots[sl]!) : undefined,
  ).filter((x): x is ClosetItem => Boolean(x));

  const hasSwimOrShorts = selectedItemsForRules.some((it) => {
    const txt = `${it.category} ${it.subcategory} ${it.name}`.toLowerCase();
    return /\b(swim|swimsuit|swimwear|bikini|trunks|bathing\s*suit|board\s*short|shorts)\b/.test(
      txt,
    );
  });
  const shouldBeBarefoot = !hasShoes && hasSwimOrShorts;

  const buildTryOnPrompt = (footwearMode: 'default' | 'barefoot' | 'sandals'): string => {
    const missingDefaults: string[] = [];
    if (!hasTop && !hasDress) {
      missingDefaults.push('keep the clean neutral grey studio top from Image 1');
    }
    if (!hasBottom) {
      missingDefaults.push(
        owner === 'robbie'
          ? 'keep the neutral slim-tailored 32x32 charcoal-taupe chinos from Image 1 (natural hip waist, straight uncuffed hems)'
          : 'keep the neutral tailored dark charcoal shorts from Image 1',
      );
    }
    if (!hasShoes) {
      if (footwearMode === 'barefoot') {
        missingDefaults.push(
          'BAREFOOT — completely remove all shoes, sneakers, sandals, and socks from Image 1 and render natural bare feet standing cleanly on the pure white studio floor (strictly NO shoes and NO socks)',
        );
      } else if (footwearMode === 'sandals') {
        missingDefaults.push(
          'wear clean casual neutral tan leather beach sandals (no black dress shoes or dark sneakers, no socks)',
        );
      } else {
        missingDefaults.push('keep the neutral footwear from Image 1');
      }
    }

    const ownerRules =
      owner === 'robbie'
        ? `STRICT SIZE, FIT & SHOE RULES FOR ROBBIE (5'11", 175 lbs, 32x32 pants, Medium slim-fit tops):
1. Keep the EXACT balanced athletic-lean build from Image 1 (5'11", 175 lbs, natural athletic shoulders, chest, and legs—never overly thin/skinny and never bulky), wearing Medium slim-fit tops and 32x32 slim-tailored pants. Keep the whites of his eyes clean bright white.
2. Pants and jeans sit at a natural slightly lower hip-level waistline and ALWAYS have straight UNCUFFED hems unless 'Rolled Cuff' is explicitly requested above.
3. ${
            footwearMode === 'barefoot'
              ? 'BAREFOOT REQUIREMENT: Because he is wearing a bathing suit or shorts with no shoes selected, he MUST be completely BAREFOOT (natural bare feet, zero shoes, zero sandals, zero socks — do NOT copy the black shoes from Image 1).'
              : footwearMode === 'sandals'
                ? 'SANDALS REQUIREMENT: Wear clean casual neutral tan leather slides/sandals — do NOT wear the black shoes from Image 1.'
                : 'Match the exact shoe sole color and thickness from the shoe reference photo/details—NEVER invent thick white rubber bottoms on shoes that do not have them.'
          }`
        : `STRICT STYLING & LIKENESS RULES FOR BRIAR:
1. Keep the EXACT woman from Image 1—identical face, warm joyful smile, ${
            ponytailOn
              ? 'hair brushed smoothly back into a natural ponytail resting softly over her left collarbone (right side of image)'
              : 'sleek near-center part and chest-length medium chestnut-brown wavy hair with smooth outer hair silhouette (zero stray strands)'
          }, and warm sun-kissed slender toned legs matching her arms and face.
2. ${
            footwearMode === 'barefoot'
              ? 'BAREFOOT REQUIREMENT: Because she is wearing a bathing suit or shorts with no shoes selected, she MUST be completely BAREFOOT (natural bare feet, zero shoes, zero sandals, zero socks — do NOT copy the sandals from Image 1).'
              : footwearMode === 'sandals'
                ? 'SANDALS REQUIREMENT: Wear clean neutral tan leather flat sandals matching Image 1.'
                : 'Follow every styling directive above faithfully (tuck, open/closed layering, sleeve roll, or scarf knot/drape).'
          }`;

    return `High-resolution full-body head-to-toe e-commerce virtual try-on studio photograph on a pure solid #FFFFFF white background (3:4 portrait aspect ratio).
Keep the EXACT person, face, hair, skin tone, straight-on standing pose, camera distance, and full head-to-toe framing from Image 1.
Dress them in these exact wardrobe items:
${itemDescriptions.join('\n')}
${missingDefaults.length > 0 ? `For unselected slots: ${missingDefaults.join('; ')}.` : ''}

${ownerRules}
Render crisp high-resolution fabric texture, natural collar/lapel/waistband layering, and soft floor contact shadow on pure #FFFFFF white.`;
  };

  const runRenderWithFootwear = async (footwearMode: 'default' | 'barefoot' | 'sandals') => {
    const { parts: outParts } = await invokeGemini({
      models: IMAGE_MODELS_ORDERED,
      parts: [...parts, { text: buildTryOnPrompt(footwearMode) }],
      generationConfig: {
        responseModalities: ['TEXT', 'IMAGE'],
      },
    });
    return outParts.find((p) => p.inlineData?.data) ?? null;
  };

  let imgPart: RawGeminiPart | null = null;
  if (shouldBeBarefoot) {
    try {
      imgPart = await runRenderWithFootwear('barefoot');
    } catch (err) {
      // Only fall back to sandals when barefoot was blocked/rejected, not when billing/quota failed
      if (err instanceof GeminiQuotaOrKeyError && (err.isQuota || err.isMissingKey)) {
        throw err;
      }
      imgPart = null;
    }
    if (!imgPart?.inlineData) {
      imgPart = await runRenderWithFootwear('sandals');
    }
  } else {
    imgPart = await runRenderWithFootwear('default');
  }

  if (!imgPart?.inlineData) {
    throw new Error('Gemini did not return a rendered try-on image. Please try again.');
  }

  const normalizedUrl = await compressBase64ToWebpDataUrl(
    imgPart.inlineData.mimeType,
    imgPart.inlineData.data,
    1440,
    1920,
    0.92,
  );

  const skipUpperFaceLock = Boolean(slots.eyewear || slots.hat);
  const locked = await buildFaceLockedPair(normalizedUrl, owner, skipUpperFaceLock, ponytailOn);

  const hairSuffix = owner === 'briar' && ponytailOn ? '|pony:1' : '';
  await saveIdbValue<CachedTryOnRecord>(`tryon_v4_${cacheKey}${hairSuffix}`, {
    offUrl: locked.offUrl,
    onUrl: locked.onUrl,
    createdAt: new Date().toISOString(),
  });

  return {
    imageUrl: owner === 'robbie' && glassesOn && locked.onUrl ? locked.onUrl : locked.offUrl,
    source: 'live',
  };
}

// ============================================================================
// 2. PROMPT-BASED ITEM EDITS IN FULL CLOSET (WITH 3-TIER FALLBACK!)
// ============================================================================

export interface PromptEditResult {
  patch: Partial<ClosetItem>;
  summary: string;
  visualUpdated: boolean;
}

function runDeterministicPromptEditFallback(
  item: ClosetItem,
  prompt: string,
): PromptEditResult {
  const p = prompt.trim();
  const low = p.toLowerCase();
  const patch: Partial<ClosetItem> = {};
  const changes: string[] = [];

  if (low.includes('thinner') || low.includes('lightweight') || low.includes('lighter weight') || low.includes('sheer') || low.includes('fine knit')) {
    patch.weightNote = 'Thin / Lightweight';
    changes.push('marked fabric weight as Thin / Lightweight');
  } else if (low.includes('thicker') || low.includes('heavy') || low.includes('chunky')) {
    patch.weightNote = 'Thick / Heavyweight';
    changes.push('marked fabric weight as Thick / Heavyweight');
  } else if (low.includes('midweight') || low.includes('medium weight')) {
    patch.weightNote = 'Midweight';
    changes.push('marked fabric weight as Midweight');
  }

  if (low.includes('slim') || low.includes('fitted') || low.includes('narrower') || low.includes('tailored')) {
    patch.fitNote = 'Slim / Fitted';
    changes.push('updated fit to Slim / Fitted');
  } else if (low.includes('relaxed') || low.includes('oversized') || low.includes('boxy') || low.includes('looser')) {
    patch.fitNote = 'Relaxed / Oversized';
    changes.push('updated fit to Relaxed / Oversized');
  } else if (low.includes('cropped') || low.includes('shorter')) {
    patch.fitNote = 'Cropped';
    changes.push('updated fit to Cropped');
  }

  const sizeMatch = /\bsize\s+([a-z0-9./-]+)\b/i.exec(p);
  if (sizeMatch) {
    patch.size = sizeMatch[1].toUpperCase();
    changes.push(`set size to ${patch.size}`);
  }

  const brandMatch = /\b(?:brand|designer|by|from)\s+([A-Z][A-Za-z0-9 &'.,-]+?)(?:[,.]|$)/.exec(p);
  if (brandMatch) {
    patch.designer = brandMatch[1].trim();
    changes.push(`set designer to ${patch.designer}`);
  }

  const existingNotes = item.notes?.trim() ? `${item.notes.trim()} · ` : '';
  patch.notes = `${existingNotes}${p}`;
  if (changes.length === 0) {
    changes.push(`saved "${p}" to item styling & fit notes`);
  }

  return {
    patch,
    summary: `Updated item: ${changes.join(', ')}.`,
    visualUpdated: false,
  };
}

export async function promptEditClosetItem(params: {
  item: ClosetItem;
  prompt: string;
}): Promise<PromptEditResult> {
  const { item, prompt } = params;
  const cleanPrompt = prompt.trim();
  if (!cleanPrompt) throw new Error('Enter an edit prompt first.');

  try {
    const parts: RawGeminiPart[] = [];
    if (item.flatLayUrl) {
      const imgPart = await urlToInlineImagePart(item.flatLayUrl, 640, 0.85);
      if (imgPart) parts.push(imgPart);
    }

    parts.push({
      text: `You are editing a wardrobe catalog item based on the owner's natural-language correction or refinement.
Current item JSON:
${JSON.stringify({
  name: item.name,
  category: item.category,
  subcategory: item.subcategory,
  color: item.color,
  colorHex: item.colorHex,
  pattern: item.pattern,
  designer: item.designer,
  size: item.size,
  material: item.material,
  season: item.season,
  formality: item.formality,
  fitNote: item.fitNote,
  weightNote: item.weightNote,
  careNotes: item.careNotes,
  notes: item.notes,
})}

Owner's edit instruction: "${cleanPrompt}"

Return ONLY valid JSON with this exact shape:
{
  "patch": {
    // Include ONLY fields that should change among: name, category, subcategory, color, colorHex, pattern, designer, size, material, season, formality, fitNote, weightNote, careNotes, notes
  },
  "needsVisualFlatLayEdit": true or false, // true if the owner describes how the garment visually looks different from its current flat-lay photo (e.g., thinner knit/silhouette, shorter/cropped, darker color, different sole color, narrower leg, etc.)
  "visualEditInstruction": "concise studio flat-lay edit prompt if needsVisualFlatLayEdit is true, else empty string",
  "summary": "1 concise plain-English sentence summarizing what was updated"
}`,
    });

    const { parts: textParts } = await invokeGemini({
      models: TEXT_MODELS_ORDERED,
      parts,
      generationConfig: {
        temperature: 0.15,
        responseMimeType: 'application/json',
      },
    });

    const rawTxt = textParts.map((p) => p.text ?? '').join('').trim();
    const parsed = JSON.parse(rawTxt) as {
      patch?: Partial<ClosetItem>;
      needsVisualFlatLayEdit?: boolean;
      visualEditInstruction?: string;
      summary?: string;
    };

    const patch: Partial<ClosetItem> = { ...(parsed.patch ?? {}) };
    let visualUpdated = false;

    if (parsed.needsVisualFlatLayEdit && item.flatLayUrl) {
      try {
        const origPart = await urlToInlineImagePart(item.flatLayUrl, 896, 0.9);
        if (origPart) {
          const { parts: imgOut } = await invokeGemini({
            models: IMAGE_MODELS_ORDERED,
            parts: [
              origPart,
              {
                text: `Edit this overhead #FFFFFF white-background studio garment flat-lay photo according to this owner correction: "${parsed.visualEditInstruction || cleanPrompt}". Keep the exact same garment identity, clean wrinkle-free e-commerce flat-lay presentation, and pure solid #FFFFFF white background.`,
              },
            ],
            generationConfig: {
              responseModalities: ['TEXT', 'IMAGE'],
            },
          });
          const genImg = imgOut.find((p) => p.inlineData?.data);
          if (genImg?.inlineData) {
            // Compact 640x640 WebP (~35-55KB) fits cleanly in overlay & Cloud Sync!
            const editedUrl = await compressBase64ToWebpDataUrl(
              genImg.inlineData.mimeType,
              genImg.inlineData.data,
              680,
              680,
              0.82,
            );
            patch.flatLayUrl = editedUrl;
            patch.flatLayMode = 'gemini-studio';
            visualUpdated = true;
          }
        }
      } catch {
        // Keep metadata & fit/weight edits even if image quota is currently on Free Tier!
      }
    }

    return {
      patch,
      summary:
        parsed.summary ||
        `Updated ${item.name}${visualUpdated ? ' (details + flat-lay photo)' : ''}.`,
      visualUpdated,
    };
  } catch {
    return runDeterministicPromptEditFallback(item, cleanPrompt);
  }
}

// ============================================================================
// 3. ON-DEMAND CASE-BY-CASE "WAYS TO WEAR" GENERATOR
// ============================================================================

export async function generateItemWearVariant(params: {
  item: ClosetItem;
  label: string;
  prompt: string;
  variantId?: string;
}): Promise<{ variant: ItemWearVariant; imageGenerated: boolean; quotaNotice?: string }> {
  const { item, label, prompt, variantId } = params;
  const id =
    variantId ||
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') ||
    `style-${Date.now()}`;

  let imageUrl: string | undefined;
  let quotaNotice: string | undefined;

  if (item.flatLayUrl) {
    try {
      const basePart = await urlToInlineImagePart(item.flatLayUrl, 896, 0.9);
      if (basePart) {
        const { parts: outParts } = await invokeGemini({
          models: IMAGE_MODELS_ORDERED,
          parts: [
            basePart,
            {
              text: `Create an overhead pure #FFFFFF white-background studio e-commerce flat-lay photograph of this EXACT garment from Image 1 (${item.name}, ${item.color}, ${item.pattern}), styled ${prompt}. Preserve exact fabric color, weave, pattern, and brand details, arranged cleanly on a pure solid #FFFFFF white studio background.`,
            },
          ],
          generationConfig: {
            responseModalities: ['TEXT', 'IMAGE'],
          },
        });
        const imgPart = outParts.find((p) => p.inlineData?.data);
        if (imgPart?.inlineData) {
          imageUrl = await compressBase64ToWebpDataUrl(
            imgPart.inlineData.mimeType,
            imgPart.inlineData.data,
            680,
            680,
            0.82,
          );
        }
      }
    } catch (err) {
      quotaNotice =
        err instanceof Error
          ? err.message
          : 'Saved styling option (enable AI Studio Tier-1 billing to generate custom flat-lay photo).';
    }
  }

  return {
    variant: {
      id,
      label,
      prompt,
      imageUrl,
      createdAt: new Date().toISOString(),
    },
    imageGenerated: Boolean(imageUrl),
    quotaNotice,
  };
}

// ============================================================================
// 4. BRIAR'S LIVE CONVERSATIONAL AI INTERVIEWER & NOTE SYNTHESIZER
// ============================================================================

const FALLBACK_INTERVIEW_FLOW: string[] = [
  "Hi Briar! I'm Robbie's AI assistant helping him build Virtual Closet for you. Feel free to click around your closet and try-on tabs while we chat! First off—as you look around your digital closet right now, what's your gut first impression, and does anything immediately jump out as super useful or slightly off?",
  "That's super helpful. Tell me a bit about a normal morning for you—whether it's a BCG work day, weekend plans, or dinner out—how do you usually decide what to put on first? Do you start with one hero piece, weather, mood, or comfort?",
  "Love that. How would you describe your personal taste and fit rules? For instance, silhouettes, necklines, tucks, layering, or colors you always reach for versus ones you avoid?",
  "When you're putting together outfits for a multi-day trip or building out a seasonal wardrobe, how do you approach packing and mixing pieces together?",
  "Looking at Virtual Closet itself—between Full Closet, Build an Outfit / Virtual Try-On, Best Colors, and Trips—what features would actually make you excited to open this every week, and what feels clunky, inaccurate, or missing right now?",
  "One last question! If you could wave a magic wand and change or add two things before we polish the next version for you, what would be at the very top of your list?",
];

export function getOpeningInterviewGreeting(): string {
  return FALLBACK_INTERVIEW_FLOW[0];
}

export async function generateNextInterviewQuestion(params: {
  turns: BriarInterviewTurn[];
  currentAppContext: string;
}): Promise<{ reply: string; readyToWrap?: boolean }> {
  const { turns, currentAppContext } = params;
  const userTurnCount = turns.filter((t) => t.role === 'user').length;

  try {
    const transcriptText = turns
      .map((t) => `${t.role === 'assistant' ? 'AI Agent' : 'Briar'}${t.appContext ? ` [${t.appContext}]` : ''}: ${t.text}`)
      .join('\n');

    const { parts } = await invokeGemini({
      models: TEXT_MODELS_ORDERED,
      parts: [
        {
          text: `You are Robbie's warm, thoughtful, concise AI design partner interviewing Briar Thompson live while she tests her personalized "Virtual Closet" web app.
Current screen context Briar has open: "${currentAppContext}"
Number of answers Briar has given so far: ${userTurnCount}

Your goal across ~6–8 natural conversational turns is to learn deeply about:
1. First impressions & live reactions as she clicks through her closet, Virtual Try-On avatar, ways-to-wear, colors, and trip packing.
2. How she selects clothes day-to-day (work / BCG days, weekends, date nights, weather).
3. Her personal taste, silhouettes, fit nuances (how she likes things tucked, layered, draped), and color preferences.
4. How she assembles outfits, capsule wardrobes, and packs for trips.
5. Specific bugs, item inaccuracies, missing features, and wishlist ideas she wants in the app.

Rules:
- Keep your response conversational, warm, plain English, and SHORT (2–3 sentences max—like a great human user researcher on a video call).
- Acknowledge what she just said naturally, then ask ONE clear, curious follow-up or move to the next uncovered topic.
- If she has already answered ~7+ turns and all 5 topics are well covered, thank her warmly and invite her to share any final thoughts or tap "Finish & Save Notes" whenever she's ready (and set readyToWrap: true).

Conversation so far:
${transcriptText}

Return ONLY valid JSON:
{
  "reply": "your warm 2-3 sentence spoken/written response",
  "readyToWrap": false
}`,
        },
      ],
      generationConfig: {
        temperature: 0.45,
        responseMimeType: 'application/json',
      },
    });

    const raw = parts.map((p) => p.text ?? '').join('').trim();
    const parsed = JSON.parse(raw) as { reply?: string; readyToWrap?: boolean };
    if (parsed.reply) {
      return { reply: parsed.reply, readyToWrap: Boolean(parsed.readyToWrap) };
    }
  } catch {
    // Graceful local conversational fallback so the live interview never stalls!
  }

  if (userTurnCount < FALLBACK_INTERVIEW_FLOW.length) {
    return { reply: FALLBACK_INTERVIEW_FLOW[userTurnCount], readyToWrap: false };
  }
  return {
    reply:
      "Thank you so much, Briar—these notes are gold! Feel free to share any last thoughts as you click around, or tap 'Finish Session' whenever you're ready so I can start building your updates.",
    readyToWrap: true,
  };
}

export async function synthesizeBriarInterviewSession(
  session: BriarInterviewSession,
): Promise<BriarInterviewSummary> {
  const userTurns = session.turns.filter((t) => t.role === 'user');
  const transcriptText = session.turns
    .map((t) => `${t.role === 'assistant' ? 'AI' : 'Briar'}${t.appContext ? ` (${t.appContext})` : ''}: ${t.text}`)
    .join('\n');

  try {
    const { parts } = await invokeGemini({
      models: TEXT_MODELS_ORDERED,
      parts: [
        {
          text: `Synthesize this live user-research & wardrobe interview with Briar Thompson into structured, actionable notes so Robbie's AI agent can immediately update the Virtual Closet app and send Briar a warm summary email.

Transcript:
${transcriptText}

Return ONLY valid JSON with this exact schema:
{
  "executiveSummary": "2-3 sentence warm executive summary of Briar's overall reaction and top priorities",
  "selectionProcess": ["bullet 1 on how she chooses outfits", "..."],
  "tasteAndFitRules": ["bullet 1 on her style, silhouettes, fit, colors, ways she wears clothes", "..."],
  "wardrobeAndPackingHabits": ["bullet 1 on how she builds capsules / packs for trips", "..."],
  "siteFeedbackAndBugs": ["specific UI/UX critique or item fix 1", "..."],
  "prioritizedFeatureRequests": ["concrete feature/update 1 to build next", "..."],
  "suggestedChangesForEmail": ["plain-English bullet 1 ready to include in follow-up email to Briar", "..."]
}`,
        },
      ],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    });

    const raw = parts.map((p) => p.text ?? '').join('').trim();
    const parsed = JSON.parse(raw) as BriarInterviewSummary;
    if (parsed.executiveSummary) return parsed;
  } catch {
    // Fallback deterministic summary from verbatim answers
  }

  return {
    executiveSummary:
      userTurns.length > 0
        ? `Captured ${userTurns.length} detailed responses from Briar covering her outfit selection habits, personal fit & styling preferences, and Virtual Closet feature requests.`
        : 'Interview session saved.',
    selectionProcess: userTurns.slice(0, 2).map((t) => t.text),
    tasteAndFitRules: userTurns.slice(2, 4).map((t) => t.text),
    wardrobeAndPackingHabits: userTurns.slice(3, 5).map((t) => t.text),
    siteFeedbackAndBugs: userTurns.map((t) => `${t.appContext ? `[${t.appContext}] ` : ''}${t.text}`),
    prioritizedFeatureRequests: userTurns.slice(-2).map((t) => t.text),
    suggestedChangesForEmail: userTurns.slice(-3).map((t) => `Addressing feedback: "${t.text}"`),
  };
}

// ============================================================================
// 4. SERVERLESS PWA CLIENT-SIDE PHOTO, SCREENSHOT & PRODUCT LINK UPLOAD
// ============================================================================

const VALID_CATEGORIES: ClothingCategory[] = [
  'Tops',
  'Sweaters & Knits',
  'Outerwear',
  'Tailoring & Formal',
  'Bottoms',
  'Dresses & One-Pieces',
  'Shoes',
  'Accessories',
];

const VALID_PATTERNS: ClothingPattern[] = [
  'Solid',
  'Stripe',
  'Tartan',
  'Plaid / Check',
  'Heathered / Donegal',
  'Herringbone',
  'Waffle / Textured',
  'Micro-Print',
  'Graphic',
  'Colorblock',
];

interface ExtractedGarmentMeta {
  name?: string;
  category?: string;
  subcategory?: string;
  color?: string;
  colorFamily?: string;
  colorHex?: string;
  pattern?: string;
  designer?: string;
  size?: string;
  material?: string;
  fitNote?: string;
  weightNote?: string;
  retailer?: string;
}

export async function uploadGarmentPhotoClientSide(params: {
  owner: OwnerId;
  photoDataUrl: string;
  labelPhotoDataUrl?: string;
  overrides?: Partial<ClosetItem>;
}): Promise<ClosetItem> {
  const { owner, photoDataUrl, labelPhotoDataUrl, overrides } = params;
  const mainPart = await urlToInlineImagePart(photoDataUrl, 1024, 0.9);
  if (!mainPart) {
    throw new Error('Could not decode uploaded photo');
  }

  const metaParts: RawGeminiPart[] = [mainPart];
  if (labelPhotoDataUrl) {
    const lblPart = await urlToInlineImagePart(labelPhotoDataUrl, 896, 0.9);
    if (lblPart) metaParts.push(lblPart);
  }
  metaParts.push({
    text: `Analyze this clothing photo or order screenshot (and optional neck/care tag) for ${owner === 'briar' ? 'Briar (womenswear)' : 'Robbie (menswear, typically Medium / 32x32 slim fit)'}.
If the image is an online order screenshot or product page screenshot, read the exact product title, brand/retailer, color name, and size directly from the screenshot text!
Return ONLY valid JSON with:
{
  "name": "concise specific item title (e.g., Slim-Fit Travel Corduroy Pant)",
  "category": "one of: Tops | Sweaters & Knits | Outerwear | Tailoring & Formal | Bottoms | Dresses & One-Pieces | Shoes | Accessories",
  "subcategory": "specific subcategory (e.g., Chino, Jeans, Polo Shirt, Oxford Shirt, Midi Dresses, Blazers, Sneakers)",
  "color": "specific color name (e.g., Terra Brown, Navy, Heather Grey)",
  "colorFamily": "broad color family (e.g., Brown, Navy, Grey, Blue, Green, White, Black, Tan, Pink, Red)",
  "colorHex": "#RRGGBB hex matching the garment",
  "pattern": "one of: Solid | Stripe | Tartan | Plaid / Check | Heathered / Donegal | Herringbone | Waffle / Textured | Micro-Print | Graphic | Colorblock",
  "designer": "brand/designer name or Unknown",
  "size": "size string (e.g., 32x32, M, S) or Unknown",
  "material": "fabric composition or Unknown",
  "fitNote": "optional concise fit note (e.g., Slim fit)",
  "weightNote": "optional fabric weight note"
}`,
  });

  let meta: ExtractedGarmentMeta = {};
  try {
    const { parts } = await invokeGemini({
      models: TEXT_MODELS_ORDERED,
      parts: metaParts,
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    });
    const rawJson = parts.map((p) => p.text ?? '').join('').trim();
    meta = JSON.parse(rawJson) as ExtractedGarmentMeta;
  } catch {
    meta = { name: 'Uploaded Wardrobe Piece', category: 'Tops', subcategory: 'Shirt' };
  }

  // Generate crisp #FFFFFF studio flat-lay (~35KB 640x640 WebP so it syncs seamlessly across devices!)
  let studioFlatLayUrl = await compressBase64ToWebpDataUrl(
    mainPart.inlineData!.mimeType,
    mainPart.inlineData!.data,
    640,
    0.82,
  );
  try {
    const { parts: imgParts } = await invokeGemini({
      models: IMAGE_MODELS_ORDERED,
      parts: [
        mainPart,
        {
          text: `Overhead studio e-commerce flat-lay product photograph on a pure solid #FFFFFF white background (1:1 square).
Isolate ONLY the ${meta.name || 'garment'} (${meta.color || ''} ${meta.subcategory || ''}) from Image 1, laid flat, full-length, wrinkle-free, and neatly pressed on pure #FFFFFF white.
Remove any human model, hanger, other clothing pieces, price text, or background props.`,
        },
      ],
      generationConfig: {
        responseModalities: ['TEXT', 'IMAGE'],
      },
    });
    const genImg = imgParts.find((p) => p.inlineData?.data);
    if (genImg?.inlineData) {
      studioFlatLayUrl = await compressBase64ToWebpDataUrl(
        genImg.inlineData.mimeType,
        genImg.inlineData.data,
        640,
        0.82,
      );
    }
  } catch {
    // Keep clean compressed photo fallback if image model is busy
  }

  const cat: ClothingCategory = VALID_CATEGORIES.includes(meta.category as ClothingCategory)
    ? (meta.category as ClothingCategory)
    : 'Tops';
  const pat: ClothingPattern = VALID_PATTERNS.includes(meta.pattern as ClothingPattern)
    ? (meta.pattern as ClothingPattern)
    : 'Solid';
  const nowIso = new Date().toISOString();

  return {
    id: `${owner}-upload-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    owner,
    name: meta.name?.trim() || 'Uploaded Wardrobe Piece',
    category: cat,
    subcategory: meta.subcategory?.trim() || 'Shirt',
    color: meta.color?.trim() || 'Navy',
    colorFamily: meta.colorFamily?.trim() || meta.color?.trim() || 'Navy',
    colorHex: /^#[0-9a-fA-F]{6}$/.test(meta.colorHex || '') ? meta.colorHex! : '#3b4a62',
    pattern: pat,
    designer: meta.designer?.trim() || 'Unknown',
    size: meta.size?.trim() || (owner === 'briar' ? 'S' : 'M'),
    material: meta.material?.trim() || 'Unknown',
    fitNote: meta.fitNote?.trim() || undefined,
    weightNote: meta.weightNote?.trim() || undefined,
    flatLayUrl: studioFlatLayUrl,
    flatLayMode: 'studio-cutout',
    source: 'photo-upload',
    favorite: false,
    createdAt: nowIso,
    updatedAt: nowIso,
    ...overrides,
  };
}

export async function uploadGarmentFromUrlClientSide(params: {
  owner: OwnerId;
  productUrlOrText: string;
}): Promise<ClosetItem> {
  const { owner, productUrlOrText } = params;
  const clean = productUrlOrText.trim();
  if (!clean) throw new Error('Please enter a product link or description');

  const { parts } = await invokeGemini({
    models: TEXT_MODELS_ORDERED,
    parts: [
      {
        text: `Extract structured wardrobe item details from this product URL or pasted order text for ${
          owner === 'briar' ? 'Briar (womenswear)' : 'Robbie (menswear, typically Medium / 32x32 slim fit)'
        }:
"${clean}"

Infer brand, garment name, category, subcategory, color, and fabric accurately from the URL domain/slug/query parameters or text.
Return ONLY valid JSON:
{
  "name": "specific garment title",
  "category": "one of: Tops | Sweaters & Knits | Outerwear | Tailoring & Formal | Bottoms | Dresses & One-Pieces | Shoes | Accessories",
  "subcategory": "specific subcategory",
  "color": "specific color name",
  "colorFamily": "broad color family",
  "colorHex": "#RRGGBB hex",
  "pattern": "one of: Solid | Stripe | Tartan | Plaid / Check | Heathered / Donegal | Herringbone | Waffle / Textured | Micro-Print | Graphic | Colorblock",
  "designer": "brand/designer name",
  "size": "size if mentioned else ${owner === 'briar' ? 'S' : 'M'}",
  "material": "fabric or Unknown",
  "fitNote": "optional fit note"
}`,
      },
    ],
    generationConfig: {
      temperature: 0.15,
      responseMimeType: 'application/json',
    },
  });

  const rawJson = parts.map((p) => p.text ?? '').join('').trim();
  const meta = JSON.parse(rawJson) as ExtractedGarmentMeta;

  let studioFlatLayUrl = '';
  try {
    const { parts: imgParts } = await invokeGemini({
      models: IMAGE_MODELS_ORDERED,
      parts: [
        {
          text: `Overhead studio e-commerce flat-lay product photograph on a pure solid #FFFFFF white background (1:1 square).
Show ONLY a ${meta.designer && meta.designer !== 'Unknown' ? meta.designer + ' ' : ''}${meta.name || 'garment'} in ${meta.color || 'classic neutral'} (${meta.pattern || 'Solid'} ${meta.subcategory || ''}${meta.material && meta.material !== 'Unknown' ? ', ' + meta.material : ''}), laid flat, full-length, wrinkle-free, and neatly pressed on pure #FFFFFF white. No person, no mannequin, no text.`,
        },
      ],
      generationConfig: {
        responseModalities: ['TEXT', 'IMAGE'],
      },
    });
    const genImg = imgParts.find((p) => p.inlineData?.data);
    if (genImg?.inlineData) {
      studioFlatLayUrl = await compressBase64ToWebpDataUrl(
        genImg.inlineData.mimeType,
        genImg.inlineData.data,
        640,
        0.82,
      );
    }
  } catch {
    // Vector silhouette fallback if image generation fails
  }

  const cat: ClothingCategory = VALID_CATEGORIES.includes(meta.category as ClothingCategory)
    ? (meta.category as ClothingCategory)
    : 'Tops';
  const pat: ClothingPattern = VALID_PATTERNS.includes(meta.pattern as ClothingPattern)
    ? (meta.pattern as ClothingPattern)
    : 'Solid';
  const nowIso = new Date().toISOString();

  return {
    id: `${owner}-link-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    owner,
    name: meta.name?.trim() || 'Added Wardrobe Piece',
    category: cat,
    subcategory: meta.subcategory?.trim() || 'Shirt',
    color: meta.color?.trim() || 'Navy',
    colorFamily: meta.colorFamily?.trim() || meta.color?.trim() || 'Navy',
    colorHex: /^#[0-9a-fA-F]{6}$/.test(meta.colorHex || '') ? meta.colorHex! : '#3b4a62',
    pattern: pat,
    designer: meta.designer?.trim() || 'Unknown',
    size: meta.size?.trim() || (owner === 'briar' ? 'S' : 'M'),
    material: meta.material?.trim() || 'Unknown',
    fitNote: meta.fitNote?.trim() || undefined,
    notes: clean.startsWith('http') ? `Source link: ${clean}` : undefined,
    flatLayUrl: studioFlatLayUrl,
    flatLayMode: studioFlatLayUrl ? 'studio-cutout' : 'vector-silhouette',
    source: 'gmail-approved',
    favorite: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function extractPackingListFromImage(file: File): Promise<string> {
  const objUrl = URL.createObjectURL(file);
  try {
    const imgPart = await urlToInlineImagePart(objUrl, 1400, 0.9);
    if (!imgPart) {
      throw new Error('Could not read the uploaded packing list image.');
    }
    const { parts } = await invokeGemini({
      models: TEXT_MODELS_ORDERED,
      parts: [
        imgPart,
        {
          text: `Read every item from this packing list screenshot or photo.
Return ONLY a clean plain-text list with one item per line, preserving any quantities (for example: "Polos x3", "Shorts x5", "Vivaia sneakers", "Light sweater").
Do NOT include markdown bullets, checkboxes, numbering, or extra commentary.`,
        },
      ],
      generationConfig: {
        temperature: 0.1,
      },
    });
    const text = parts
      .map((p) => p.text ?? '')
      .join('\n')
      .replace(/```[a-z]*\n?/gi, '')
      .replace(/```/g, '')
      .trim();
    if (!text) {
      throw new Error('No packing list items were found in that image.');
    }
    return text;
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

export type { ClothingCategory, ClothingPattern };


