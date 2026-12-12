import type { BriarInterviewSession, ClosetItem, OwnerId } from '../types';
import type {
  OwnerOverlayState,
  PackingTrip,
  PersistentAppOverlay,
  SavedOutfit,
} from './persistence';

export interface CloudSyncConfig {
  enabled: boolean;
  deviceId: string;
  topic: string;
  aesKeyB64: string;
  gistToken?: string;
  gistId?: string;
  lastSyncedAt?: string;
}

export interface SyncedHouseholdDoc {
  schemaVersion: 1;
  senderDeviceId: string;
  pushedAt: string;
  sharedGeminiKey?: string;
  emailFeedUrl?: string;
  owners: Record<OwnerId, OwnerOverlayState>;
  addedByOwner: Record<OwnerId, ClosetItem[]>;
}

const SYNC_CFG_KEY = 'vc_cloud_sync_config_v1';
const DEVICE_GEMINI_KEY = 'vc_device_gemini_key_v1';
const EMAIL_FEED_URL_KEY = 'vc_email_feed_url_v1';
const NTFY_ORIGIN = 'https://ntfy.sh';
const GIST_FILENAME = 'virtual-closet-sync.enc';
const INLINE_MAX_BYTES = 3700;

export function loadDeviceGeminiKey(): string {
  try {
    return (localStorage.getItem(DEVICE_GEMINI_KEY) ?? '').trim();
  } catch {
    return '';
  }
}

export function saveDeviceGeminiKey(key: string): void {
  try {
    const clean = key.trim();
    if (!clean) {
      localStorage.removeItem(DEVICE_GEMINI_KEY);
    } else {
      localStorage.setItem(DEVICE_GEMINI_KEY, clean);
    }
  } catch {
    // ignore quota errors
  }
}

export function loadEmailFeedUrl(): string {
  try {
    return (localStorage.getItem(EMAIL_FEED_URL_KEY) ?? '').trim();
  } catch {
    return '';
  }
}

export function saveEmailFeedUrl(url: string): void {
  try {
    const clean = url.trim();
    if (!clean) {
      localStorage.removeItem(EMAIL_FEED_URL_KEY);
    } else {
      localStorage.setItem(EMAIL_FEED_URL_KEY, clean);
    }
  } catch {
    // ignore quota errors
  }
}

function randomBytes(len: number): Uint8Array {
  const arr = new Uint8Array(len);
  crypto.getRandomValues(arr);
  return arr;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64u: string): Uint8Array {
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const bin = atob(b64 + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

async function maybeGzipCompress(plain: Uint8Array): Promise<{ data: Uint8Array; gz: boolean }> {
  if (typeof CompressionStream === 'undefined') {
    return { data: plain, gz: false };
  }
  try {
    const stream = new Blob([plain as unknown as BlobPart])
      .stream()
      .pipeThrough(new CompressionStream('gzip'));
    const buf = await new Response(stream).arrayBuffer();
    return { data: new Uint8Array(buf), gz: true };
  } catch {
    return { data: plain, gz: false };
  }
}

async function maybeGzipDecompress(data: Uint8Array, gz: boolean): Promise<Uint8Array> {
  if (!gz || typeof DecompressionStream === 'undefined') {
    return data;
  }
  const stream = new Blob([data as unknown as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream('gzip'));
  const buf = await new Response(stream).arrayBuffer();
  return new Uint8Array(buf);
}

async function importAesKey(aesKeyB64: string): Promise<CryptoKey> {
  const raw = base64UrlToBytes(aesKeyB64);
  return crypto.subtle.importKey('raw', raw as unknown as BufferSource, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
}

export async function encryptSyncPayload(
  doc: SyncedHouseholdDoc,
  aesKeyB64: string,
): Promise<string> {
  const key = await importAesKey(aesKeyB64);
  const rawUtf8 = new TextEncoder().encode(JSON.stringify(doc));
  const { data: compressed, gz } = await maybeGzipCompress(rawUtf8);
  const iv = randomBytes(12);
  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    compressed as unknown as BufferSource,
  );
  const prefix = gz ? 'v1gz' : 'v1raw';
  return `${prefix}.${bytesToBase64Url(iv)}.${bytesToBase64Url(new Uint8Array(cipherBuf))}`;
}

export async function decryptSyncPayload(
  envelope: string,
  aesKeyB64: string,
): Promise<SyncedHouseholdDoc | null> {
  try {
    const parts = envelope.trim().split('.');
    if (parts.length !== 3) return null;
    const [prefix, ivB64, ctB64] = parts;
    if (prefix !== 'v1gz' && prefix !== 'v1raw') return null;
    const key = await importAesKey(aesKeyB64);
    const iv = base64UrlToBytes(ivB64);
    const ct = base64UrlToBytes(ctB64);
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as unknown as BufferSource },
      key,
      ct as unknown as BufferSource,
    );
    const decompressed = await maybeGzipDecompress(new Uint8Array(plainBuf), prefix === 'v1gz');
    const parsed = JSON.parse(new TextDecoder().decode(decompressed)) as SyncedHouseholdDoc;
    if (!parsed || parsed.schemaVersion !== 1 || !parsed.owners) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function loadCloudSyncConfig(): CloudSyncConfig | null {
  try {
    const raw = localStorage.getItem(SYNC_CFG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CloudSyncConfig>;
    if (!parsed.topic || !parsed.aesKeyB64) return null;
    return {
      enabled: parsed.enabled !== false,
      deviceId: parsed.deviceId || `dev-${bytesToHex(randomBytes(6))}`,
      topic: parsed.topic,
      aesKeyB64: parsed.aesKeyB64,
      gistToken: parsed.gistToken,
      gistId: parsed.gistId,
      lastSyncedAt: parsed.lastSyncedAt,
    };
  } catch {
    return null;
  }
}

export function saveCloudSyncConfig(cfg: CloudSyncConfig | null): void {
  try {
    if (!cfg) {
      localStorage.removeItem(SYNC_CFG_KEY);
    } else {
      localStorage.setItem(SYNC_CFG_KEY, JSON.stringify(cfg));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function createFreshCloudSyncConfig(): CloudSyncConfig {
  const cfg: CloudSyncConfig = {
    enabled: true,
    deviceId: `dev-${bytesToHex(randomBytes(6))}`,
    topic: `vc-sync-${bytesToHex(randomBytes(12))}`,
    aesKeyB64: bytesToBase64Url(randomBytes(32)),
  };
  saveCloudSyncConfig(cfg);
  return cfg;
}

interface PairingPayloadV1 {
  v: 1;
  t: string;
  k: string;
  g?: string;
  gt?: string;
  gk?: string;
  ef?: string;
  o?: OwnerId;
}

export function buildSyncPairingUrl(
  cfg: CloudSyncConfig,
  targetOwner: OwnerId = 'briar',
): string {
  const payload: PairingPayloadV1 = {
    v: 1,
    t: cfg.topic,
    k: cfg.aesKeyB64,
    o: targetOwner,
  };
  if (cfg.gistId) payload.g = cfg.gistId;
  if (cfg.gistToken) payload.gt = cfg.gistToken;
  const devKey = loadDeviceGeminiKey();
  if (devKey) payload.gk = devKey;
  const ef = loadEmailFeedUrl();
  if (ef) payload.ef = ef;
  const encoded = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  return `${baseUrl}?owner=${targetOwner}#vc-sync=${encoded}`;
}

export function consumePairingHashFromUrl(): {
  config: CloudSyncConfig;
  targetOwner?: OwnerId;
} | null {
  try {
    const hash = window.location.hash || '';
    const efOnlyMatch = /(?:^#|&)vc-email-feed=([^&]+)/.exec(hash);
    if (efOnlyMatch) {
      const decodedEf = decodeURIComponent(efOnlyMatch[1]);
      if (decodedEf.startsWith('https://')) {
        saveEmailFeedUrl(decodedEf);
      }
      if (!hash.includes('vc-sync=')) {
        const cleanUrl = `${window.location.pathname}${window.location.search}`;
        window.history.replaceState(null, '', cleanUrl);
      }
    }

    const match = /(?:^#|&)vc-sync=([A-Za-z0-9_-]+)/.exec(hash);
    if (!match) return null;
    const rawJson = new TextDecoder().decode(base64UrlToBytes(match[1]));
    const parsed = JSON.parse(rawJson) as Partial<PairingPayloadV1>;
    if (parsed.v !== 1 || !parsed.t || !parsed.k) return null;

    if (parsed.gk) {
      saveDeviceGeminiKey(parsed.gk);
    }
    if (parsed.ef && parsed.ef.startsWith('https://')) {
      saveEmailFeedUrl(parsed.ef);
    }

    const existing = loadCloudSyncConfig();
    const cfg: CloudSyncConfig = {
      enabled: true,
      deviceId: existing?.deviceId || `dev-${bytesToHex(randomBytes(6))}`,
      topic: parsed.t,
      aesKeyB64: parsed.k,
      gistId: parsed.g || existing?.gistId,
      gistToken: parsed.gt || existing?.gistToken,
    };
    saveCloudSyncConfig(cfg);

    // Strip sensitive pairing hash immediately from URL bar & browser history!
    const cleanUrl = `${window.location.pathname}${window.location.search}`;
    window.history.replaceState(null, '', cleanUrl);

    return {
      config: cfg,
      targetOwner: parsed.o === 'briar' || parsed.o === 'robbie' ? parsed.o : undefined,
    };
  } catch {
    return null;
  }
}

export type ApplyPairingResult =
  | {
      ok: true;
      kind: 'household-link';
      config: CloudSyncConfig;
      targetOwner?: OwnerId;
      hasAiKey: boolean;
    }
  | {
      ok: true;
      kind: 'api-key';
      hasAiKey: true;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Lets a user pair a browser or iOS Home Screen PWA directly by pasting either
 * their full private `#vc-sync=...` household link or a raw Gemini API key.
 */
export function applyPairingInput(rawInput: string): ApplyPairingResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Paste your private household sync link or Gemini API key.' };
  }

  const syncMatch = /(?:vc-sync=)([A-Za-z0-9_-]+)/.exec(trimmed);
  if (syncMatch) {
    try {
      const rawJson = new TextDecoder().decode(base64UrlToBytes(syncMatch[1]));
      const parsed = JSON.parse(rawJson) as Partial<PairingPayloadV1>;
      if (parsed.v !== 1 || !parsed.t || !parsed.k) {
        return { ok: false, error: 'That household sync link looks incomplete. Try copying the full link.' };
      }

      if (parsed.gk) {
        saveDeviceGeminiKey(parsed.gk);
      }
      if (parsed.ef && parsed.ef.startsWith('https://')) {
        saveEmailFeedUrl(parsed.ef);
      }

      const existing = loadCloudSyncConfig();
      const cfg: CloudSyncConfig = {
        enabled: true,
        deviceId: existing?.deviceId || `dev-${bytesToHex(randomBytes(6))}`,
        topic: parsed.t,
        aesKeyB64: parsed.k,
        gistId: parsed.g || existing?.gistId,
        gistToken: parsed.gt || existing?.gistToken,
      };
      saveCloudSyncConfig(cfg);

      const targetOwner = parsed.o === 'briar' || parsed.o === 'robbie' ? parsed.o : undefined;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('vc:pairing-updated', { detail: { config: cfg, targetOwner } }),
        );
      }
      return {
        ok: true,
        kind: 'household-link',
        config: cfg,
        targetOwner,
        hasAiKey: Boolean(parsed.gk || loadDeviceGeminiKey()),
      };
    } catch {
      return { ok: false, error: 'Could not read that household sync link. Please copy the full link.' };
    }
  }

  // Raw Gemini / AI Studio key fallback (AQ.Ab8... or AIza...)
  if (trimmed.startsWith('AQ.') || trimmed.startsWith('AIza') || (trimmed.length >= 24 && !/\s/.test(trimmed))) {
    saveDeviceGeminiKey(trimmed);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('vc:pairing-updated', { detail: { apiKeyOnly: true } }));
    }
    return { ok: true, kind: 'api-key', hasAiKey: true };
  }

  return {
    ok: false,
    error: 'Please paste your full private household sync link (with #vc-sync=...) or your Gemini API key.',
  };
}

export async function fetchEmailToClosetFeed(): Promise<ClosetItem[]> {
  const feedUrl = loadEmailFeedUrl();
  if (!feedUrl) return [];
  try {
    const sep = feedUrl.includes('?') ? '&' : '?';
    const resp = await fetch(`${feedUrl}${sep}_t=${Date.now()}`, { cache: 'no-store' });
    if (!resp.ok) return [];
    const data = (await resp.json()) as { items?: ClosetItem[] };
    return Array.isArray(data.items) ? data.items : [];
  } catch {
    return [];
  }
}

function sanitizeAddedItemsForSync(items: ClosetItem[]): ClosetItem[] {
  // Avoid syncing multi-megabyte raw camera base64 blobs if they exceed 95KB; keep metadata + URL intact
  return items.map((it) => {
    const url = it.flatLayUrl || '';
    const cleanedVariants = it.wearVariants?.map((wv) =>
      wv.imageUrl && wv.imageUrl.startsWith('data:') && wv.imageUrl.length > 90_000
        ? { ...wv, imageUrl: undefined }
        : wv,
    );
    if (url.startsWith('data:') && url.length > 95_000) {
      return { ...it, flatLayUrl: '', flatLayMode: 'vector-silhouette', wearVariants: cleanedVariants };
    }
    return cleanedVariants ? { ...it, wearVariants: cleanedVariants } : it;
  });
}

function isoTime(s?: string): number {
  if (!s) return 0;
  const ms = Date.parse(s);
  return Number.isNaN(ms) ? 0 : ms;
}

function mergeById<T extends { id: string; createdAt?: string; updatedAt?: string }>(
  localList: T[],
  remoteList: T[],
  tombstones: Set<string>,
): T[] {
  const byId = new Map<string, T>();
  for (const item of localList) {
    if (!tombstones.has(item.id)) byId.set(item.id, item);
  }
  for (const rItem of remoteList) {
    if (tombstones.has(rItem.id)) continue;
    const existing = byId.get(rItem.id);
    if (!existing) {
      byId.set(rItem.id, rItem);
    } else {
      const lTime = isoTime(existing.updatedAt ?? existing.createdAt);
      const rTime = isoTime(rItem.updatedAt ?? rItem.createdAt);
      if (rTime > lTime) {
        byId.set(rItem.id, rItem);
      }
    }
  }
  return Array.from(byId.values());
}

function mergeSingleOwnerState(
  local: OwnerOverlayState,
  remote: OwnerOverlayState,
): OwnerOverlayState {
  const deletedIds = Array.from(new Set([...(local.deletedIds ?? []), ...(remote.deletedIds ?? [])]));
  const deletedOutfits = new Set([
    ...(local.deletedOutfitIds ?? []),
    ...(remote.deletedOutfitIds ?? []),
  ]);
  const deletedTrips = new Set([
    ...(local.deletedTripIds ?? []),
    ...(remote.deletedTripIds ?? []),
  ]);

  // Merge itemPatches per item ID using updatedAt
  const mergedPatches: Record<string, Partial<ClosetItem>> = { ...local.itemPatches };
  for (const [id, rPatch] of Object.entries(remote.itemPatches ?? {})) {
    const lPatch = mergedPatches[id];
    if (!lPatch) {
      mergedPatches[id] = rPatch;
    } else if (isoTime(rPatch.updatedAt) > isoTime(lPatch.updatedAt)) {
      mergedPatches[id] = { ...lPatch, ...rPatch };
    } else {
      mergedPatches[id] = { ...rPatch, ...lPatch };
    }
  }

  // Merge archive state per item ID using archivedStamps (with union fallback)
  const mergedStamps: Record<string, { archived: boolean; updatedAt: string }> = {
    ...(local.archivedStamps ?? {}),
  };
  for (const id of local.archivedIds ?? []) {
    if (!mergedStamps[id]) {
      mergedStamps[id] = { archived: true, updatedAt: '2026-01-01T00:00:00.000Z' };
    }
  }
  for (const [id, rSt] of Object.entries(remote.archivedStamps ?? {})) {
    const lSt = mergedStamps[id];
    if (!lSt || isoTime(rSt.updatedAt) > isoTime(lSt.updatedAt)) {
      mergedStamps[id] = rSt;
    }
  }
  for (const id of remote.archivedIds ?? []) {
    if (!mergedStamps[id]) {
      mergedStamps[id] = { archived: true, updatedAt: '2026-01-01T00:00:00.000Z' };
    }
  }
  const archivedIds = Object.entries(mergedStamps)
    .filter(([, st]) => st.archived)
    .map(([id]) => id);

  const savedOutfits = mergeById<SavedOutfit>(
    local.savedOutfits ?? [],
    remote.savedOutfits ?? [],
    deletedOutfits,
  ).sort((a, b) => isoTime(b.createdAt) - isoTime(a.createdAt));

  const trips = mergeById<PackingTrip>(
    local.trips ?? [],
    remote.trips ?? [],
    deletedTrips,
  );

  const interviewSessions = mergeById<BriarInterviewSession>(
    local.interviewSessions ?? [],
    remote.interviewSessions ?? [],
    new Set(),
  ).sort((a, b) => isoTime(b.updatedAt ?? b.startedAt) - isoTime(a.updatedAt ?? a.startedAt));

  const remoteIsNewer = isoTime(remote.updatedAt) > isoTime(local.updatedAt);

  return {
    ...local,
    itemPatches: mergedPatches,
    deletedIds,
    archivedIds,
    archivedStamps: mergedStamps,
    deletedOutfitIds: Array.from(deletedOutfits),
    deletedTripIds: Array.from(deletedTrips),
    emailStatuses: { ...(remote.emailStatuses ?? {}), ...(local.emailStatuses ?? {}), ...(remoteIsNewer ? remote.emailStatuses : {}) },
    savedOutfits,
    rejectedOutfitSignatures: Array.from(
      new Set([...(local.rejectedOutfitSignatures ?? []), ...(remote.rejectedOutfitSignatures ?? [])]),
    ),
    trips: trips.length > 0 ? trips : local.trips,
    paletteOverride: remoteIsNewer
      ? (remote.paletteOverride ?? local.paletteOverride)
      : (local.paletteOverride ?? remote.paletteOverride),
    activeSlots: remoteIsNewer ? { ...local.activeSlots, ...remote.activeSlots } : local.activeSlots,
    slotStyling: remoteIsNewer
      ? { ...(local.slotStyling ?? {}), ...(remote.slotStyling ?? {}) }
      : { ...(remote.slotStyling ?? {}), ...(local.slotStyling ?? {}) },
    glassesOn: remoteIsNewer ? (remote.glassesOn ?? local.glassesOn) : (local.glassesOn ?? remote.glassesOn),
    ponytailOn: remoteIsNewer ? (remote.ponytailOn ?? local.ponytailOn) : (local.ponytailOn ?? remote.ponytailOn),
    interviewSessions,
    fit: remoteIsNewer ? remote.fit : local.fit,
    notes: remoteIsNewer && remote.notes ? remote.notes : local.notes || remote.notes || '',
    updatedAt:
      isoTime(remote.updatedAt) > isoTime(local.updatedAt) ? remote.updatedAt : local.updatedAt,
  };
}

export function mergeRemoteIntoLocalState(params: {
  localOverlay: PersistentAppOverlay;
  localAdded: Record<OwnerId, ClosetItem[]>;
  remoteDoc: SyncedHouseholdDoc;
}): {
  nextOverlay: PersistentAppOverlay;
  nextAdded: Record<OwnerId, ClosetItem[]>;
} {
  const { localOverlay, localAdded, remoteDoc } = params;

  if (remoteDoc.sharedGeminiKey && !loadDeviceGeminiKey()) {
    saveDeviceGeminiKey(remoteDoc.sharedGeminiKey);
  }
  if (remoteDoc.emailFeedUrl && !loadEmailFeedUrl()) {
    saveEmailFeedUrl(remoteDoc.emailFeedUrl);
  }

  const robbieMerged = mergeSingleOwnerState(
    localOverlay.owners.robbie,
    remoteDoc.owners.robbie ?? localOverlay.owners.robbie,
  );
  const briarMerged = mergeSingleOwnerState(
    localOverlay.owners.briar,
    remoteDoc.owners.briar ?? localOverlay.owners.briar,
  );

  const robbieAdded = mergeById<ClosetItem>(
    localAdded.robbie ?? [],
    remoteDoc.addedByOwner?.robbie ?? [],
    new Set(robbieMerged.deletedIds),
  );
  const briarAdded = mergeById<ClosetItem>(
    localAdded.briar ?? [],
    remoteDoc.addedByOwner?.briar ?? [],
    new Set(briarMerged.deletedIds),
  );

  // Keep activeOwner & activeView device-local so Robbie's phone stays on Robbie & Briar's stays on Briar!
  const nextOverlay: PersistentAppOverlay = {
    ...localOverlay,
    updatedAt: new Date().toISOString(),
    owners: {
      robbie: robbieMerged,
      briar: briarMerged,
    },
  };

  return {
    nextOverlay,
    nextAdded: {
      robbie: robbieAdded,
      briar: briarAdded,
    },
  };
}

function sanitizeOwnerOverlayForSync(owner: OwnerOverlayState): OwnerOverlayState {
  const cleanedPatches: Record<string, Partial<ClosetItem>> = {};
  for (const [id, patch] of Object.entries(owner.itemPatches ?? {})) {
    const p = { ...patch };
    if (p.flatLayUrl && p.flatLayUrl.startsWith('data:') && p.flatLayUrl.length > 90_000) {
      delete p.flatLayUrl;
    }
    if (p.wearVariants) {
      p.wearVariants = p.wearVariants.map((wv) =>
        wv.imageUrl && wv.imageUrl.startsWith('data:') && wv.imageUrl.length > 90_000
          ? { ...wv, imageUrl: undefined }
          : wv,
      );
    }
    cleanedPatches[id] = p;
  }
  return {
    ...owner,
    itemPatches: cleanedPatches,
  };
}

export async function pushHouseholdSync(params: {
  config: CloudSyncConfig;
  overlay: PersistentAppOverlay;
  addedByOwner: Record<OwnerId, ClosetItem[]>;
}): Promise<{ updatedConfig: CloudSyncConfig }> {
  const { config, overlay, addedByOwner } = params;
  const nowIso = new Date().toISOString();
  const devKey = loadDeviceGeminiKey();
  const emailFeedUrl = loadEmailFeedUrl();
  const doc: SyncedHouseholdDoc = {
    schemaVersion: 1,
    senderDeviceId: config.deviceId,
    pushedAt: nowIso,
    sharedGeminiKey: devKey || undefined,
    emailFeedUrl: emailFeedUrl || undefined,
    owners: {
      robbie: sanitizeOwnerOverlayForSync(overlay.owners.robbie),
      briar: sanitizeOwnerOverlayForSync(overlay.owners.briar),
    },
    addedByOwner: {
      robbie: sanitizeAddedItemsForSync(addedByOwner.robbie ?? []),
      briar: sanitizeAddedItemsForSync(addedByOwner.briar ?? []),
    },
  };

  const cipherEnvelope = await encryptSyncPayload(doc, config.aesKeyB64);
  let nextCfg: CloudSyncConfig = { ...config, lastSyncedAt: nowIso };

  // 1. Optional permanent encrypted GitHub Secret Gist storage
  if (config.gistToken) {
    try {
      if (config.gistId) {
        const r = await fetch(`https://api.github.com/gists/${config.gistId}`, {
          method: 'PATCH',
          headers: {
            Accept: 'application/vnd.github+json',
            Authorization: `Bearer ${config.gistToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            files: { [GIST_FILENAME]: { content: cipherEnvelope } },
          }),
        });
        if (!r.ok && r.status === 404) {
          nextCfg.gistId = undefined;
        }
      }
      if (!nextCfg.gistId) {
        const r = await fetch('https://api.github.com/gists', {
          method: 'POST',
          headers: {
            Accept: 'application/vnd.github+json',
            Authorization: `Bearer ${config.gistToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            description: 'Virtual Closet Encrypted Household Sync (AES-256-GCM)',
            public: false,
            files: { [GIST_FILENAME]: { content: cipherEnvelope } },
          }),
        });
        if (r.ok) {
          const created = (await r.json()) as { id?: string };
          if (created.id) nextCfg = { ...nextCfg, gistId: created.id };
        }
      }
    } catch {
      // Fall through to ntfy relay
    }
  }

  // 2. Instant zero-signup encrypted relay (ntfy.sh) for live SSE + 12h cached snapshot
  const headers: Record<string, string> = {};
  if (cipherEnvelope.length > INLINE_MAX_BYTES) {
    headers['Filename'] = 'sync.enc';
  }
  const resp = await fetch(`${NTFY_ORIGIN}/${encodeURIComponent(config.topic)}`, {
    method: 'POST',
    headers,
    body: cipherEnvelope,
  });
  if (!resp.ok) {
    throw new Error(`Sync relay HTTP ${resp.status}`);
  }

  saveCloudSyncConfig(nextCfg);
  return { updatedConfig: nextCfg };
}

interface NtfyEventLine {
  id?: string;
  time?: number;
  event?: string;
  message?: string;
  attachment?: {
    url?: string;
  };
}

async function extractEnvelopeFromNtfyEvent(ev: NtfyEventLine): Promise<string | null> {
  if (ev.event !== 'message') return null;
  if (ev.attachment?.url) {
    const r = await fetch(ev.attachment.url);
    if (!r.ok) return null;
    return (await r.text()).trim();
  }
  if (ev.message && (ev.message.startsWith('v1gz.') || ev.message.startsWith('v1raw.'))) {
    return ev.message.trim();
  }
  return null;
}

export async function pullHouseholdSync(config: CloudSyncConfig): Promise<{
  docs: SyncedHouseholdDoc[];
  latestRelayAgeSec: number | null;
}> {
  const docs: SyncedHouseholdDoc[] = [];
  let latestRelayTime = 0;

  // 1. Pull from encrypted GitHub Gist if configured
  if (config.gistId && config.gistToken) {
    try {
      const r = await fetch(`https://api.github.com/gists/${config.gistId}`, {
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${config.gistToken}`,
        },
      });
      if (r.ok) {
        const g = (await r.json()) as {
          files?: Record<string, { content?: string }>;
        };
        const content = g.files?.[GIST_FILENAME]?.content;
        if (content) {
          const dec = await decryptSyncPayload(content, config.aesKeyB64);
          if (dec) docs.push(dec);
        }
      }
    } catch {
      // continue to ntfy poll
    }
  }

  // 2. Poll cached encrypted messages on ntfy.sh
  try {
    const r = await fetch(`${NTFY_ORIGIN}/${encodeURIComponent(config.topic)}/json?poll=1&since=all`);
    if (r.ok) {
      const text = await r.text();
      const lines = text
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      // Inspect last 4 messages so both phones' recent pushes are merged cleanly!
      const recent = lines.slice(-4);
      for (const line of recent) {
        try {
          const ev = JSON.parse(line) as NtfyEventLine;
          if (ev.time && ev.time > latestRelayTime) latestRelayTime = ev.time;
          const env = await extractEnvelopeFromNtfyEvent(ev);
          if (env) {
            const dec = await decryptSyncPayload(env, config.aesKeyB64);
            if (dec) docs.push(dec);
          }
        } catch {
          // skip malformed line
        }
      }
    }
  } catch {
    // offline safe
  }

  const latestRelayAgeSec =
    latestRelayTime > 0 ? Math.max(0, Math.floor(Date.now() / 1000) - latestRelayTime) : null;

  return { docs, latestRelayAgeSec };
}

export function subscribeHouseholdLiveSync(
  config: CloudSyncConfig,
  onRemoteDoc: (doc: SyncedHouseholdDoc) => void,
): () => void {
  if (typeof EventSource === 'undefined' || !config.enabled) {
    return () => {};
  }
  let closed = false;
  const es = new EventSource(`${NTFY_ORIGIN}/${encodeURIComponent(config.topic)}/sse`);
  es.onmessage = (msgEvent) => {
    if (closed) return;
    void (async () => {
      try {
        const ev = JSON.parse(msgEvent.data as string) as NtfyEventLine;
        const env = await extractEnvelopeFromNtfyEvent(ev);
        if (!env) return;
        const dec = await decryptSyncPayload(env, config.aesKeyB64);
        if (dec && dec.senderDeviceId !== config.deviceId) {
          onRemoteDoc(dec);
        }
      } catch {
        // ignore non-sync messages
      }
    })();
  };
  return () => {
    closed = true;
    es.close();
  };
}
