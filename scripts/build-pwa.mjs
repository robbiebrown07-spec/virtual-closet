#!/usr/bin/env node
/**
 * Builds a complete, self-contained Option A Progressive Web App (`dist/`)
 * ready for 1-command static hosting (`npx vercel --prod`, Cloudflare Pages, or Netlify Drop)
 * with Service Worker, Web App Manifest, Apple Touch Icon, Try-On studio assets,
 * and a sanitized wardrobe snapshot (zero API keys or raw email bodies).
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
console.log('1/3 Building production Vite + TypeScript PWA bundle...');
execSync('npm run build', { stdio: 'inherit', cwd: root });

const distDir = path.join(root, 'dist');
const storePath = path.join(root, '.data/store.json');

if (fs.existsSync(storePath)) {
  console.log('2/3 Bundling sanitized wardrobe snapshot & flat-lays for serverless PWA mode...');
  const rawStore = JSON.parse(fs.readFileSync(storePath, 'utf8'));
  const dataOutDir = path.join(distDir, 'data');
  const mediaOutDir = path.join(distDir, 'media/flatlays');
  const uploadsOutDir = path.join(distDir, 'media/uploads');
  fs.mkdirSync(dataOutDir, { recursive: true });
  fs.mkdirSync(mediaOutDir, { recursive: true });
  fs.mkdirSync(uploadsOutDir, { recursive: true });

  const flatlaysSrcDir = path.join(root, '.data/flatlays');
  if (fs.existsSync(flatlaysSrcDir)) {
    for (const fn of fs.readdirSync(flatlaysSrcDir)) {
      if (fn.endsWith('.jpg') || fn.endsWith('.png') || fn.endsWith('.webp')) {
        fs.copyFileSync(path.join(flatlaysSrcDir, fn), path.join(mediaOutDir, fn));
      }
    }
  }

  const uploadsSrcDir = path.join(root, '.data/uploads');
  if (fs.existsSync(uploadsSrcDir)) {
    for (const fn of fs.readdirSync(uploadsSrcDir)) {
      if (fn.endsWith('-orig.webp')) {
        fs.copyFileSync(path.join(uploadsSrcDir, fn), path.join(uploadsOutDir, fn));
      }
    }
  }

  const snapshot = {
    store: {
      schemaVersion: 1,
      items: (rawStore.items || []).map((it) => ({
        id: it.id,
        owner: it.owner || 'robbie',
        name: it.name,
        category: it.category,
        subcategory: it.subcategory || '',
        color: it.color || '',
        colorFamily: it.colorFamily || '',
        colorHex: it.colorHex || '#3b4a62',
        pattern: it.pattern || 'Solid',
        designer: it.designer || 'Unknown',
        size: it.size || 'Unknown',
        material: it.material || 'Unknown',
        season: it.season || undefined,
        formality: it.formality || undefined,
        fitNote: it.fitNote || undefined,
        weightNote: it.weightNote || undefined,
        careNotes: it.careNotes || undefined,
        purchaseDate: it.purchaseDate || undefined,
        retailer: it.retailer || undefined,
        notes: it.notes || undefined,
        customStyles: it.customStyles || undefined,
        wearVariants: Array.isArray(it.wearVariants) ? it.wearVariants : undefined,
        defaultWearVariantId: it.defaultWearVariantId || undefined,
        editHistory: Array.isArray(it.editHistory) ? it.editHistory : undefined,
        flatLayUrl: it.flatLayUrl ? `${it.flatLayUrl.split('?')[0]}?v=48` : '',
        originalPhotoUrl: it.originalPhotoUrl
          ? `${it.originalPhotoUrl.split('?')[0]}?v=48`
          : undefined,
        flatLayMode: it.flatLayMode || 'studio-cutout',
        source: it.source || 'photo-upload',
        favorite: Boolean(it.favorite),
        flagged: Boolean(it.flagged),
        flagReasons: Array.isArray(it.flagReasons) ? it.flagReasons : undefined,
        flagNote: it.flagNote || undefined,
        flaggedAt: it.flaggedAt || undefined,
        createdAt: it.createdAt || new Date().toISOString(),
        updatedAt: it.updatedAt || new Date().toISOString(),
      })),
      emailCandidates: [],
      copyOverrides: rawStore.copyOverrides || {},
      scratchpadNotes: '',
    },
    seedItems: [],
    health: {
      ok: true,
      appVersion: '1.0.0-pwa',
      aiEnabled: false,
      aiCircuitOpen: false,
      studioCutoutReady: false,
      gmailCliReady: false,
    },
  };

  fs.writeFileSync(path.join(dataOutDir, 'closet-snapshot.json'), JSON.stringify(snapshot));
}

const distTryonDir = path.join(distDir, 'tryon');
if (fs.existsSync(distTryonDir)) {
  const keepNames = new Set(['masters', 'starter_outfits', 'items']);
  for (const entry of fs.readdirSync(distTryonDir)) {
    if (!keepNames.has(entry)) {
      fs.rmSync(path.join(distTryonDir, entry), { recursive: true, force: true });
    }
  }
}
fs.copyFileSync(path.join(distDir, 'index.html'), path.join(distDir, '404.html'));
fs.writeFileSync(path.join(distDir, '.nojekyll'), '');
console.log('3/3 Option A PWA bundle ready in dist/!');
