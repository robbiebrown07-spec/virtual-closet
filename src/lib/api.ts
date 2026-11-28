import type {
  ApiHealthStatus,
  BootstrapResponse,
  ClosetItem,
  ClosetStoreData,
  EmailPurchaseCandidate,
} from '../types';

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
    const snap = await requestJson<BootstrapResponse>(`${prefix}data/closet-snapshot.json`);
    const fixUrl = (u?: string) =>
      u && u.startsWith('/media/') ? `${prefix}${u.slice(1)}` : u ?? '';
    return {
      ...snap,
      store: {
        ...snap.store,
        items: snap.store.items.map((it) => ({
          ...it,
          flatLayUrl: fixUrl(it.flatLayUrl),
        })),
      },
    };
  }
}

export async function uploadGarmentPhoto(payload: {
  photoDataUrl: string;
  labelPhotoDataUrl?: string;
  linkedEmailId?: string;
  overrides?: Partial<ClosetItem>;
}): Promise<{ item: ClosetItem; health: ApiHealthStatus }> {
  return requestJson<{ item: ClosetItem; health: ApiHealthStatus }>('/api/upload', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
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
