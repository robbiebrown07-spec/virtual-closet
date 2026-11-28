import fs from 'node:fs';
import path from 'node:path';
import type { ClosetStoreData } from '../src/types.ts';

export const DATA_DIR = path.resolve(process.cwd(), '.data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
export const FLATLAYS_DIR = path.join(DATA_DIR, 'flatlays');
export const STORE_FILE = path.join(DATA_DIR, 'store.json');

export function ensureDataDirs(): void {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  fs.mkdirSync(FLATLAYS_DIR, { recursive: true });
}

const DEFAULT_STORE: ClosetStoreData = {
  schemaVersion: 1,
  items: [],
  emailCandidates: [],
  copyOverrides: {},
  scratchpadNotes: '',
};

let cachedStore: ClosetStoreData | null = null;
let cachedMtimeMs = -1;

export function readStore(): ClosetStoreData {
  ensureDataDirs();
  if (!fs.existsSync(STORE_FILE)) {
    if (!cachedStore) cachedStore = structuredClone(DEFAULT_STORE);
    return cachedStore;
  }
  const mtimeMs = fs.statSync(STORE_FILE).mtimeMs;
  if (cachedStore && mtimeMs === cachedMtimeMs) return cachedStore;

  try {
    const raw = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8')) as Partial<ClosetStoreData>;
    cachedStore = {
      schemaVersion: 1,
      items: Array.isArray(raw.items) ? raw.items : [],
      emailCandidates: Array.isArray(raw.emailCandidates) ? raw.emailCandidates : [],
      copyOverrides: raw.copyOverrides && typeof raw.copyOverrides === 'object' ? raw.copyOverrides : {},
      scratchpadNotes: typeof raw.scratchpadNotes === 'string' ? raw.scratchpadNotes : '',
      lastGmailScanAt: raw.lastGmailScanAt,
      gmailScanSummary: raw.gmailScanSummary,
    };
    cachedMtimeMs = mtimeMs;
    return cachedStore;
  } catch {
    cachedStore = structuredClone(DEFAULT_STORE);
    return cachedStore;
  }
}

export function writeStore(next: ClosetStoreData): ClosetStoreData {
  ensureDataDirs();
  cachedStore = next;
  const tmpFile = `${STORE_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(next, null, 2), 'utf8');
  fs.renameSync(tmpFile, STORE_FILE);
  cachedMtimeMs = fs.statSync(STORE_FILE).mtimeMs;
  return next;
}

export function saveDataUrlImage(dataUrl: string, targetDir: string, baseName: string): string {
  ensureDataDirs();
  const match = dataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
  let ext = 'jpg';
  let buffer: Buffer;
  if (match) {
    const mimeSub = match[1].toLowerCase();
    if (mimeSub.includes('png')) ext = 'png';
    else if (mimeSub.includes('webp')) ext = 'webp';
    else if (mimeSub.includes('heic')) ext = 'heic';
    buffer = Buffer.from(match[2], 'base64');
  } else {
    buffer = Buffer.from(dataUrl, 'base64');
  }
  const filename = `${baseName}.${ext}`;
  const fullPath = path.join(targetDir, filename);
  fs.writeFileSync(fullPath, buffer);
  return fullPath;
}
