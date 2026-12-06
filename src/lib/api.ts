import type {
  ApiHealthStatus,
  BootstrapResponse,
  ClosetItem,
  ClosetStoreData,
  EmailPurchaseCandidate,
} from '../types';
import { ALL_SPECTRUM_SQUARES, type OwnerColorPalette } from './best-colors';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const data = (await resp.json().catch(() => ({}))) as T & { error?: string };
  if (!resp.ok) {
    throw new Error(data.error || `Request failed (${resp.status})`);
  }
  return data;
}

export async function fetchBootstrap(): Promise<BootstrapResponse> {
  try {
    return await requestJson<BootstrapResponse>('/api/bootstrap');
  } catch {
    const base = import.meta.env.BASE_URL || './';
    const prefix = base.endsWith('/') ? base : `${base}/`;
    const snap = await requestJson<BootstrapResponse>(`${prefix}data/closet-snapshot.json?v=45`, {
      cache: 'no-cache',
    });
    const fixUrl = (u?: string) =>
      u && u.startsWith('/media/') ? `${prefix}${u.slice(1)}` : u ?? '';
    return {
      ...snap,
      store: {
        ...snap.store,
        items: snap.store.items.map((it) => ({
          ...it,
          flatLayUrl: fixUrl(it.flatLayUrl),
          originalPhotoUrl: it.originalPhotoUrl ? fixUrl(it.originalPhotoUrl) : undefined,
        })),
      },
    };
  }
}

export async function uploadGarmentPhoto(payload: {
  owner?: import('../types').OwnerId;
  photoDataUrl: string;
  labelPhotoDataUrl?: string;
  linkedEmailId?: string;
  overrides?: Partial<ClosetItem>;
}): Promise<{ item: ClosetItem; health: ApiHealthStatus }> {
  try {
    return await requestJson<{ item: ClosetItem; health: ApiHealthStatus }>('/api/upload', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch {
    const { uploadGarmentPhotoClientSide } = await import('./live-gemini');
    const item = await uploadGarmentPhotoClientSide({
      owner: payload.owner ?? 'robbie',
      photoDataUrl: payload.photoDataUrl,
      labelPhotoDataUrl: payload.labelPhotoDataUrl,
      overrides: payload.overrides,
    });
    return {
      item,
      health: {
        ok: true,
        version: '1.0.0-pwa',
        hasGeminiKey: true,
        geminiVisionModel: 'gemini-3.5-flash-lite',
        geminiImageAvailable: 'ready',
        studioCutoutReady: true,
        gmailConnected: false,
      },
    };
  }
}

export async function createManualItem(payload: Partial<ClosetItem>): Promise<{ item: ClosetItem }> {
  return requestJson<{ item: ClosetItem }>('/api/items', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateClosetItem(
  id: string,
  patch: Partial<ClosetItem> & { newPhotoDataUrl?: string; newLabelPhotoDataUrl?: string },
): Promise<{ item: ClosetItem }> {
  return requestJson<{ item: ClosetItem }>(`/api/items/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function deleteClosetItem(id: string): Promise<void> {
  await requestJson<{ ok: boolean }>(`/api/items/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function regenerateItemFlatLay(
  id: string,
): Promise<{ item: ClosetItem; health: ApiHealthStatus }> {
  return requestJson<{ item: ClosetItem; health: ApiHealthStatus }>(
    `/api/items/${encodeURIComponent(id)}/regenerate`,
    { method: 'POST' },
  );
}

export async function triggerGmailScan(maxMessages = 65): Promise<{
  summary: {
    scannedMessages: number;
    addedCandidates: number;
    flaggedReturns: number;
    totalPending: number;
  };
  store: ClosetStoreData;
}> {
  return requestJson('/api/gmail/scan', {
    method: 'POST',
    body: JSON.stringify({ maxMessages }),
  });
}

export async function parseForwardedEmailText(text: string): Promise<{
  created: EmailPurchaseCandidate[];
  store: ClosetStoreData;
}> {
  return requestJson('/api/gmail/parse-raw', {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
}

export async function approveEmailCandidates(
  ids: string[],
  mergeIntoItemId?: string,
): Promise<{ approvedItems: ClosetItem[]; store: ClosetStoreData }> {
  return requestJson('/api/gmail/approve', {
    method: 'POST',
    body: JSON.stringify({ ids, mergeIntoItemId }),
  });
}

export async function setEmailCandidatesStatus(
  ids: string[],
  status: 'dismissed' | 'pending' = 'dismissed',
): Promise<{ store: ClosetStoreData }> {
  return requestJson('/api/gmail/dismiss', {
    method: 'POST',
    body: JSON.stringify({ ids, status }),
  });
}

export async function saveStoreMeta(meta: {
  copyOverrides?: Record<string, string>;
  scratchpadNotes?: string;
}): Promise<{ store: ClosetStoreData }> {
  return requestJson('/api/store/meta', {
    method: 'PATCH',
    body: JSON.stringify(meta),
  });
}

export async function importStoreBackup(
  backup: Partial<ClosetStoreData>,
): Promise<{ store: ClosetStoreData }> {
  return requestJson('/api/store/import', {
    method: 'POST',
    body: JSON.stringify(backup),
  });
}

export async function saveGeminiApiKey(apiKey: string): Promise<{ health: ApiHealthStatus }> {
  return requestJson('/api/settings/api-key', {
    method: 'POST',
    body: JSON.stringify({ apiKey }),
  });
}

export async function queryGeminiStylist(params: {
  query: string;
  owner: import('../types').OwnerId;
  activeTab: import('../types').PrimaryView;
  includePreselected: boolean;
  anchorIds: string[];
  items: ClosetItem[];
  palette: OwnerColorPalette;
  tripContext?: import('../types').StylistTripContext;
}): Promise<import('./nl-stylist').StylistSearchResponse> {
  const {
    buildCatalogSummary,
    normalizeAndRepairOutfits,
    resolveEffectiveAnchorIds,
    runLocalStylistSearch,
  } = await import('./nl-stylist');

  const overrides = params.palette.spectrumOverrides ?? {};
  const bestColorNames = ALL_SPECTRUM_SQUARES.filter(
    (sq) => (overrides[sq.id] ?? sq[params.owner]) === 'best',
  ).map((sq) => sq.name);
  const avoidColorNames = ALL_SPECTRUM_SQUARES.filter(
    (sq) => (overrides[sq.id] ?? sq[params.owner]) === 'avoid',
  ).map((sq) => sq.name);
  const catalog = buildCatalogSummary(params.items, params.palette);

  const payload: import('../types').StylistQueryPayload = {
    query: params.query,
    owner: params.owner,
    activeTab: params.activeTab,
    includePreselected: params.includePreselected,
    anchorIds: params.anchorIds,
    bestColorNames,
    avoidColorNames,
    tripContext: params.tripContext,
    catalog,
  };

  try {
    const raw = await requestJson<{
      answer?: string;
      modelUsed?: string;
      outfits?: Array<{
        title?: string;
        occasion?: string;
        weather?: string;
        formality?: string;
        rationale?: string;
        slots?: Partial<Record<string, string | null>>;
        itemIds?: string[];
      }>;
      matchedItemIds?: string[];
      followUpSuggestions?: string[];
    }>('/api/ai/stylist', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    if (raw && raw.answer) {
      const effectiveAnchors = resolveEffectiveAnchorIds(
        params.query,
        params.includePreselected,
        params.anchorIds,
        params.items,
      );
      const validSet = new Set(params.items.filter((i) => !i.archived).map((i) => i.id));
      const matchedItemIds = Array.isArray(raw.matchedItemIds)
        ? raw.matchedItemIds.filter((id) => validSet.has(id)).slice(0, 24)
        : [];
      const repairedOutfits = Array.isArray(raw.outfits)
        ? normalizeAndRepairOutfits(raw.outfits, params.items, effectiveAnchors, params.palette)
        : [];

      return {
        answer: raw.answer,
        mode: 'gemini',
        modelUsed: raw.modelUsed,
        outfits: repairedOutfits,
        matchedItemIds,
        followUpSuggestions:
          Array.isArray(raw.followUpSuggestions) && raw.followUpSuggestions.length > 0
            ? raw.followUpSuggestions.slice(0, 3)
            : [],
      };
    }
  } catch {
    // Graceful Tier-3 fallback (offline PWA, missing key, or network unavailable)
  }

  return runLocalStylistSearch(payload, params.items, params.palette);
}

/**
 * Resize high-res iPhone / desktop images on-device before upload (~250-400KB at 1480px)
 * so 100+ photo batch uploads fly reliably over mobile Wi-Fi/cellular while keeping care tags sharp.
 */
export async function fileToOptimizedDataUrl(file: File, maxEdge = 1480): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const { naturalWidth: w, naturalHeight: h } = img;
      if (!w || !h) {
        resolve(rawDataUrl);
        return;
      }
      const scale = Math.min(1, maxEdge / Math.max(w, h));
      const tw = Math.round(w * scale);
      const th = Math.round(h * scale);
      const canvas = document.createElement('canvas');
      canvas.width = tw;
      canvas.height = th;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, tw, th);
      ctx.drawImage(img, 0, 0, tw, th);
      resolve(canvas.toDataURL('image/jpeg', 0.9));
    };
    img.onerror = () => {
      // e.g. raw HEIC on non-Safari browser — let Python Pillow handle server-side
      resolve(rawDataUrl);
    };
    img.src = rawDataUrl;
  });
}
