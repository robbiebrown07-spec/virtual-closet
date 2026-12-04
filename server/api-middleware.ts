import type { IncomingMessage, ServerResponse } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  ApiHealthStatus,
  BootstrapResponse,
  ClosetItem,
  ClosetStoreData,
  StylistQueryPayload,
} from '../src/types.ts';
import { getGeminiApiKey, loadServerEnv, setRuntimeGeminiApiKey } from './env.ts';
import { SEED_SAMPLE_ITEMS } from './seed-data.ts';
import {
  FLATLAYS_DIR,
  UPLOADS_DIR,
  ensureDataDirs,
  readStore,
  saveDataUrlImage,
  writeStore,
} from './store.ts';
import {
  VISION_MODELS,
  analyzeGarmentPhotos,
  askGeminiWardrobeStylist,
  downloadRemoteProductPhoto,
  generateStudioFlatLay,
  getImageStudioAvailability,
  inferColorFamilyAndHex,
  isStudioCutoutReady,
  normalizeCategory,
  normalizePattern,
} from './gemini-service.ts';
import {
  isGmailConnected,
  parseRawForwardedEmail,
  scanGmailForClothingOrders,
} from './gmail-scanner.ts';

loadServerEnv();

const APP_VERSION = '0.1.0';

const MEDIA_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

async function readJsonBody<T>(req: IncomingMessage, maxBytes = 38 * 1024 * 1024): Promise<T> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large (max 38MB per upload request).'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve((raw ? JSON.parse(raw) : {}) as T);
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

async function buildHealthStatus(): Promise<ApiHealthStatus> {
  const hasGeminiKey = Boolean(getGeminiApiKey());
  const gmailOk = await isGmailConnected();
  return {
    ok: true,
    version: APP_VERSION,
    hasGeminiKey,
    geminiVisionModel: VISION_MODELS[0],
    geminiImageAvailable: getImageStudioAvailability(),
    studioCutoutReady: isStudioCutoutReady(),
    gmailConnected: gmailOk,
  };
}

export async function handleApiRequest(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<boolean> {
  const rawUrl = req.url ?? '/';
  const [pathname] = rawUrl.split('?');
  const method = (req.method ?? 'GET').toUpperCase();

  // Serve generated studio flat-lays & uploaded original photos from .data/
  if (pathname.startsWith('/media/')) {
    ensureDataDirs();
    const parts = pathname.split('/').filter(Boolean); // ['media', 'uploads'|'flatlays', 'filename']
    if (parts.length === 3 && (parts[1] === 'uploads' || parts[1] === 'flatlays')) {
      const baseDir = parts[1] === 'uploads' ? UPLOADS_DIR : FLATLAYS_DIR;
      const safeName = path.basename(parts[2]);
      const target = path.join(baseDir, safeName);
      if (fs.existsSync(target) && fs.statSync(target).isFile()) {
        const ext = path.extname(target).toLowerCase();
        res.statusCode = 200;
        res.setHeader('Content-Type', MEDIA_MIME[ext] ?? 'application/octet-stream');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        fs.createReadStream(target).pipe(res);
        return true;
      }
    }
    res.statusCode = 404;
    res.end('Media not found');
    return true;
  }

  if (!pathname.startsWith('/api/')) {
    return false;
  }

  try {
    // GET /api/health
    if (method === 'GET' && pathname === '/api/health') {
      const health = await buildHealthStatus();
      sendJson(res, 200, health);
      return true;
    }

    // GET /api/bootstrap
    if (method === 'GET' && pathname === '/api/bootstrap') {
      const store = readStore();
      const health = await buildHealthStatus();
      const payload: BootstrapResponse = {
        store,
        seedItems: SEED_SAMPLE_ITEMS,
        health,
      };
      sendJson(res, 200, payload);
      return true;
    }

    // POST /api/upload — Process a single garment photo (+ optional label close-up + optional linked email receipt)
    if (method === 'POST' && pathname === '/api/upload') {
      const body = await readJsonBody<{
        photoDataUrl: string;
        labelPhotoDataUrl?: string;
        linkedEmailId?: string;
        overrides?: Partial<ClosetItem>;
      }>(req);

      if (!body.photoDataUrl) {
        sendJson(res, 400, { error: 'photoDataUrl is required' });
        return true;
      }

      const id = `item-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const origPath = saveDataUrlImage(body.photoDataUrl, UPLOADS_DIR, `${id}-orig`);
      const originalPhotoUrl = `/media/uploads/${path.basename(origPath)}`;

      let labelPath: string | undefined;
      let labelPhotoUrl: string | undefined;
      if (body.labelPhotoDataUrl) {
        labelPath = saveDataUrlImage(body.labelPhotoDataUrl, UPLOADS_DIR, `${id}-label`);
        labelPhotoUrl = `/media/uploads/${path.basename(labelPath)}`;
      }

      // Run Gemini Vision categorization AND Studio #FFFFFF Flat-Lay generation concurrently!
      const [meta, studio] = await Promise.all([
        analyzeGarmentPhotos(origPath, labelPath),
        generateStudioFlatLay(origPath, id),
      ]);

      const store = readStore();
      const now = new Date().toISOString();

      // If linked to an email candidate, enrich designer/size/material/order metadata!
      const emailCand = body.linkedEmailId
        ? store.emailCandidates.find((c) => c.id === body.linkedEmailId)
        : undefined;

      const finalColor = body.overrides?.color || (emailCand?.color && emailCand.color !== 'Unknown' ? emailCand.color : meta.color);
      const { colorFamily, colorHex } = inferColorFamilyAndHex(finalColor, meta.colorHex);

      const newItem: ClosetItem = {
        id,
        name: body.overrides?.name || emailCand?.name || meta.name,
        category: body.overrides?.category || emailCand?.category || meta.category,
        subcategory: body.overrides?.subcategory || emailCand?.subcategory || meta.subcategory,
        color: finalColor,
        colorFamily,
        colorHex,
        secondaryColor: meta.secondaryColor,
        pattern: body.overrides?.pattern || meta.pattern,
        designer:
          body.overrides?.designer ||
          (meta.designer !== 'Unknown' ? meta.designer : emailCand?.designer ?? 'Unknown'),
        size:
          body.overrides?.size ||
          (meta.size !== 'Unknown' ? meta.size : emailCand?.size ?? 'Unknown'),
        material:
          body.overrides?.material ||
          (emailCand?.material && emailCand.material !== 'Unknown'
            ? emailCand.material
            : meta.material),
        season: meta.season,
        formality: meta.formality,
        careNotes: meta.careNotes,
        flatLayUrl: studio.flatLayUrl,
        originalPhotoUrl,
        labelPhotoUrl,
        flatLayMode: studio.mode,
        source: 'photo-upload',
        gmailCandidateId: emailCand?.id,
        orderNumber: emailCand?.orderNumber,
        purchaseDate: emailCand?.orderDate,
        retailer: emailCand?.retailer,
        purchasePrice: emailCand?.price,
        createdAt: now,
        updatedAt: now,
      };

      if (emailCand) {
        emailCand.status = 'approved';
        emailCand.linkedClosetItemId = newItem.id;
      }

      store.items.unshift(newItem);
      writeStore(store);

      sendJson(res, 200, { item: newItem, health: await buildHealthStatus() });
      return true;
    }

    // POST /api/items — Manual item creation
    if (method === 'POST' && pathname === '/api/items') {
      const body = await readJsonBody<Partial<ClosetItem>>(req);
      const id = `item-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const now = new Date().toISOString();
      const color = body.color?.trim() || 'Navy';
      const { colorFamily, colorHex } = inferColorFamilyAndHex(color, body.colorHex);

      const item: ClosetItem = {
        id,
        name: body.name?.trim() || 'New Wardrobe Item',
        category: normalizeCategory(body.category),
        subcategory: body.subcategory?.trim() || 'Apparel',
        color,
        colorFamily,
        colorHex,
        pattern: normalizePattern(body.pattern),
        designer: body.designer?.trim() || 'Unknown',
        size: body.size?.trim() || 'Unknown',
        material: body.material?.trim() || 'Unknown',
        season: body.season ?? 'Year-Round',
        formality: body.formality ?? 'Smart Casual',
        careNotes: body.careNotes,
        notes: body.notes,
        flatLayUrl: '',
        flatLayMode: 'vector-silhouette',
        source: 'manual',
        createdAt: now,
        updatedAt: now,
      };

      const store = readStore();
      store.items.unshift(item);
      writeStore(store);
      sendJson(res, 200, { item });
      return true;
    }

    // PATCH /api/items/:id — Inline update item fields or attach new photo / label photo
    const itemMatch = pathname.match(/^\/api\/items\/([^/]+)$/);
    if (itemMatch && method === 'PATCH') {
      const itemId = decodeURIComponent(itemMatch[1]);
      const patch = await readJsonBody<
        Partial<ClosetItem> & {
          newPhotoDataUrl?: string;
          newLabelPhotoDataUrl?: string;
        }
      >(req);

      const store = readStore();
      const idx = store.items.findIndex((it) => it.id === itemId);

      // If user edits a sample item, clone it into their real store first so edits persist
      let target: ClosetItem;
      if (idx === -1) {
        const seed = SEED_SAMPLE_ITEMS.find((s) => s.id === itemId);
        if (!seed) {
          sendJson(res, 404, { error: 'Item not found' });
          return true;
        }
        target = { ...structuredClone(seed), isSample: false, source: 'manual' };
        store.items.unshift(target);
      } else {
        target = store.items[idx];
      }

      if (patch.newPhotoDataUrl) {
        const origPath = saveDataUrlImage(patch.newPhotoDataUrl, UPLOADS_DIR, `${target.id}-orig-${Date.now()}`);
        target.originalPhotoUrl = `/media/uploads/${path.basename(origPath)}`;
        const studio = await generateStudioFlatLay(origPath, target.id, target);
        target.flatLayUrl = studio.flatLayUrl;
        target.flatLayMode = studio.mode;
      }

      if (patch.newLabelPhotoDataUrl) {
        const lblPath = saveDataUrlImage(patch.newLabelPhotoDataUrl, UPLOADS_DIR, `${target.id}-label-${Date.now()}`);
        target.labelPhotoUrl = `/media/uploads/${path.basename(lblPath)}`;
        // Re-extract designer/size/material from the newly uploaded neck/care label!
        const origFile = target.originalPhotoUrl
          ? path.join(UPLOADS_DIR, path.basename(target.originalPhotoUrl.split('?')[0]))
          : lblPath;
        const meta = await analyzeGarmentPhotos(fs.existsSync(origFile) ? origFile : lblPath, lblPath);
        if (meta.designer !== 'Unknown') target.designer = meta.designer;
        if (meta.size !== 'Unknown') target.size = meta.size;
        if (meta.material !== 'Unknown') target.material = meta.material;
        if (meta.careNotes) target.careNotes = meta.careNotes;
      }

      const editableKeys: Array<keyof ClosetItem> = [
        'name',
        'category',
        'subcategory',
        'color',
        'secondaryColor',
        'pattern',
        'designer',
        'size',
        'material',
        'season',
        'formality',
        'careNotes',
        'notes',
        'favorite',
        'archived',
        'flagged',
        'flagReasons',
        'flagNote',
        'flaggedAt',
        'purchasePrice',
        'retailer',
        'purchaseDate',
      ];
      for (const k of editableKeys) {
        if (patch[k] !== undefined) {
          (target as unknown as Record<string, unknown>)[k] = patch[k];
        }
      }
      if (patch.color !== undefined || patch.colorHex !== undefined) {
        const { colorFamily, colorHex } = inferColorFamilyAndHex(
          target.color,
          patch.colorHex ?? target.colorHex,
        );
        target.colorFamily = colorFamily;
        target.colorHex = colorHex;
      }
      target.updatedAt = new Date().toISOString();

      writeStore(store);
      sendJson(res, 200, { item: target });
      return true;
    }

    // DELETE /api/items/:id
    if (itemMatch && method === 'DELETE') {
      const itemId = decodeURIComponent(itemMatch[1]);
      const store = readStore();
      store.items = store.items.filter((it) => it.id !== itemId);
      writeStore(store);
      sendJson(res, 200, { ok: true });
      return true;
    }

    // POST /api/items/:id/regenerate — Re-run Studio Flat-Lay & Vision analysis
    const regenMatch = pathname.match(/^\/api\/items\/([^/]+)\/regenerate$/);
    if (regenMatch && method === 'POST') {
      const itemId = decodeURIComponent(regenMatch[1]);
      const store = readStore();
      const item = store.items.find((it) => it.id === itemId);
      if (!item || !item.originalPhotoUrl) {
        sendJson(res, 400, { error: 'Item has no original photo to re-process.' });
        return true;
      }
      const origFile = path.join(UPLOADS_DIR, path.basename(item.originalPhotoUrl.split('?')[0]));
      if (!fs.existsSync(origFile)) {
        sendJson(res, 404, { error: 'Original photo file not found on disk.' });
        return true;
      }
      const studio = await generateStudioFlatLay(origFile, item.id, item);
      item.flatLayUrl = studio.flatLayUrl;
      item.flatLayMode = studio.mode;
      item.updatedAt = new Date().toISOString();
      writeStore(store);
      sendJson(res, 200, { item, health: await buildHealthStatus() });
      return true;
    }

    // POST /api/gmail/scan — Full or incremental Gmail clothing scan
    if (method === 'POST' && pathname === '/api/gmail/scan') {
      const body = await readJsonBody<{ maxMessages?: number }>(req);
      const summary = await scanGmailForClothingOrders({ maxMessages: body.maxMessages ?? 60 });
      const store = readStore();
      sendJson(res, 200, { summary, store });
      return true;
    }

    // POST /api/gmail/parse-raw — Parse pasted or forwarded order confirmation email
    if (method === 'POST' && pathname === '/api/gmail/parse-raw') {
      const body = await readJsonBody<{ text: string }>(req);
      if (!body.text?.trim()) {
        sendJson(res, 400, { error: 'Paste email text first.' });
        return true;
      }
      const created = await parseRawForwardedEmail(body.text);
      const store = readStore();
      sendJson(res, 200, { created, store });
      return true;
    }

    // POST /api/gmail/approve — Approve 1 or multiple Gmail purchase items into Closet (or merge into an uploaded item)
    if (method === 'POST' && pathname === '/api/gmail/approve') {
      const body = await readJsonBody<{
        ids: string[];
        mergeIntoItemId?: string;
      }>(req);

      const store = readStore();
      const approvedItems: ClosetItem[] = [];

      for (const candId of body.ids ?? []) {
        const cand = store.emailCandidates.find((c) => c.id === candId);
        if (!cand) continue;

        // Option A: Merge receipt metadata into an existing photo-uploaded ClosetItem
        if (body.mergeIntoItemId) {
          const existing = store.items.find((it) => it.id === body.mergeIntoItemId);
          if (existing) {
            if (cand.designer && cand.designer !== 'Unknown') existing.designer = cand.designer;
            if (cand.size && cand.size !== 'Unknown') existing.size = cand.size;
            if (cand.material && cand.material !== 'Unknown') existing.material = cand.material;
            existing.orderNumber = cand.orderNumber;
            existing.purchaseDate = cand.orderDate;
            existing.retailer = cand.retailer;
            existing.purchasePrice = cand.price;
            existing.gmailCandidateId = cand.id;
            existing.updatedAt = new Date().toISOString();
            cand.status = 'approved';
            cand.linkedClosetItemId = existing.id;
            approvedItems.push(existing);
            continue;
          }
        }

        // Option B: Create a brand-new ClosetItem from the approved Gmail purchase!
        const itemId = `item-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
        let originalPhotoUrl: string | undefined;
        let flatLayUrl = '';
        let flatLayMode: ClosetItem['flatLayMode'] = 'vector-silhouette';

        if (cand.productImageUrl) {
          const downloaded = await downloadRemoteProductPhoto(cand.productImageUrl, itemId);
          if (downloaded) {
            originalPhotoUrl = `/media/uploads/${path.basename(downloaded)}`;
            const studio = await generateStudioFlatLay(downloaded, itemId, {
              name: cand.name,
              color: cand.color,
              material: cand.material,
              pattern: cand.pattern,
            });
            flatLayUrl = studio.flatLayUrl;
            flatLayMode = studio.mode;
          }
        }

        const now = new Date().toISOString();
        const newItem: ClosetItem = {
          id: itemId,
          name: cand.name,
          category: cand.category,
          subcategory: cand.subcategory,
          color: cand.color,
          colorFamily: cand.colorFamily,
          colorHex: cand.colorHex,
          pattern: cand.pattern,
          designer: cand.designer,
          size: cand.size,
          material: cand.material,
          season: 'Year-Round',
          formality: 'Smart Casual',
          flatLayUrl,
          originalPhotoUrl,
          flatLayMode,
          source: 'gmail-approved',
          gmailCandidateId: cand.id,
          orderNumber: cand.orderNumber,
          purchaseDate: cand.orderDate,
          retailer: cand.retailer,
          purchasePrice: cand.price,
          createdAt: now,
          updatedAt: now,
        };

        cand.status = 'approved';
        cand.linkedClosetItemId = newItem.id;
        store.items.unshift(newItem);
        approvedItems.push(newItem);
      }

      writeStore(store);
      sendJson(res, 200, { approvedItems, store });
      return true;
    }

    // POST /api/gmail/dismiss — Mark 1 or multiple Gmail candidates as returned / skipped
    if (method === 'POST' && pathname === '/api/gmail/dismiss') {
      const body = await readJsonBody<{ ids: string[]; status?: 'dismissed' | 'pending' }>(req);
      const nextStatus = body.status ?? 'dismissed';
      const store = readStore();
      const targetSet = new Set(body.ids ?? []);
      for (const cand of store.emailCandidates) {
        if (targetSet.has(cand.id)) {
          cand.status = nextStatus;
        }
      }
      writeStore(store);
      sendJson(res, 200, { store });
      return true;
    }

    // PATCH /api/store/meta — Save inline copy overrides & scratchpad notes
    if (method === 'PATCH' && pathname === '/api/store/meta') {
      const body = await readJsonBody<{
        copyOverrides?: Record<string, string>;
        scratchpadNotes?: string;
      }>(req);
      const store = readStore();
      if (body.copyOverrides !== undefined) {
        store.copyOverrides = body.copyOverrides;
      }
      if (body.scratchpadNotes !== undefined) {
        store.scratchpadNotes = body.scratchpadNotes;
      }
      writeStore(store);
      sendJson(res, 200, { store });
      return true;
    }

    // POST /api/store/import — Restore / import full JSON backup
    if (method === 'POST' && pathname === '/api/store/import') {
      const body = await readJsonBody<Partial<ClosetStoreData>>(req);
      const current = readStore();
      const next: ClosetStoreData = {
        schemaVersion: 1,
        items: Array.isArray(body.items) ? body.items : current.items,
        emailCandidates: Array.isArray(body.emailCandidates)
          ? body.emailCandidates
          : current.emailCandidates,
        copyOverrides:
          body.copyOverrides && typeof body.copyOverrides === 'object'
            ? body.copyOverrides
            : current.copyOverrides,
        scratchpadNotes:
          typeof body.scratchpadNotes === 'string'
            ? body.scratchpadNotes
            : current.scratchpadNotes,
        lastGmailScanAt: body.lastGmailScanAt ?? current.lastGmailScanAt,
        gmailScanSummary: body.gmailScanSummary ?? current.gmailScanSummary,
      };
      writeStore(next);
      sendJson(res, 200, { store: next });
      return true;
    }

    // POST /api/settings/api-key — Update server-side GEMINI_API_KEY
    if (method === 'POST' && pathname === '/api/settings/api-key') {
      const body = await readJsonBody<{ apiKey: string }>(req);
      setRuntimeGeminiApiKey(body.apiKey ?? '');
      const health = await buildHealthStatus();
      sendJson(res, 200, { health });
      return true;
    }

    // POST /api/ai/stylist — Live Gemini natural-language wardrobe search & multi-outfit packager
    if (method === 'POST' && pathname === '/api/ai/stylist') {
      const body = await readJsonBody<StylistQueryPayload>(req, 4 * 1024 * 1024);
      if (!body.query || !body.query.trim()) {
        sendJson(res, 400, { error: 'query is required' });
        return true;
      }
      const aiResult = await askGeminiWardrobeStylist({
        ...body,
        query: body.query.trim().slice(0, 600),
        catalog: Array.isArray(body.catalog) ? body.catalog.slice(0, 500) : [],
        anchorIds: Array.isArray(body.anchorIds) ? body.anchorIds.slice(0, 12) : [],
      });
      if (!aiResult) {
        sendJson(res, 503, { error: 'Gemini temporarily unavailable; using local stylist fallback' });
        return true;
      }
      sendJson(res, 200, aiResult);
      return true;
    }

    // POST /api/ai/proxy-generate — Server-side Gemini proxy for Virtual Try-On, Prompt Edits, Ways-to-Wear & Interview
    if (method === 'POST' && pathname === '/api/ai/proxy-generate') {
      const key = getGeminiApiKey();
      if (!key) {
        sendJson(res, 503, { error: 'Missing server GEMINI_API_KEY' });
        return true;
      }
      const body = await readJsonBody<{
        models: string[];
        contents: unknown[];
        generationConfig?: Record<string, unknown>;
      }>(req, 32 * 1024 * 1024);

      const models = Array.isArray(body.models) && body.models.length > 0
        ? body.models
        : ['gemini-3.5-flash-lite'];

      let lastErrStatus = 503;
      let lastErrText = 'All models failed';
      const isVertexKey = key.startsWith('AQ.');
      for (const model of models) {
        const candidateUrls = isVertexKey
          ? [
              `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
              `https://aiplatform.googleapis.com/v1beta1/publishers/google/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
            ]
          : [
              `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
            ];
        for (const url of candidateUrls) {
          try {
            const upstream = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: AbortSignal.timeout(55_000),
              body: JSON.stringify({
                contents: body.contents,
                generationConfig: body.generationConfig,
              }),
            });
            const data = await upstream.json().catch(() => ({}));
            if (upstream.ok) {
              sendJson(res, 200, { modelUsed: model, response: data });
              return true;
            }
            lastErrStatus = upstream.status;
            lastErrText =
              (data as { error?: { message?: string } })?.error?.message ||
              `HTTP ${upstream.status}`;
          } catch (e) {
            lastErrText = e instanceof Error ? e.message : 'Timeout / network error';
          }
        }
      }
      sendJson(res, lastErrStatus, { error: lastErrText, quotaExceeded: lastErrStatus === 429 });
      return true;
    }

    sendJson(res, 404, { error: `Unknown API route: ${method} ${pathname}` });
    return true;
  } catch (err) {
    console.error('API Error:', err);
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    sendJson(res, 500, { error: message });
    return true;
  }
}
