# Virtual Closet

Robbie’s personal wardrobe catalog, wrinkle-free `#FFFFFF` studio flat-lay generator, and Gmail purchase & return approval tool—built following the **Personal Apps — Master Build Blueprint & Engineering DNA**.

## Key Capabilities

- **White-Studio Wardrobe Catalog (`Closet`)**:
  - Displays every garment laid flat and wrinkle-free against a pure `#FFFFFF` studio background.
  - Tracks **Color** (with hex swatch), **Type / Category & Subcategory**, **Pattern**, **Designer / Brand**, **Size**, and **Material / Fabric**, with instant `/` search, color-family swatch chips, and deep-linkable slide-over detail sheets.
- **100+ Photo Mobile & Desktop Batch Studio (`Upload`)**:
  - Select 100+ photos directly from an iPhone Camera Roll or shoot live via camera.
  - On-device canvas downscaling keeps mobile batch uploads fast while preserving neck-tag legibility.
  - Concurrent studio queue extracts attributes via server-side Gemini Vision (`gemini-3.5-flash`) and isolates/presses each garment onto pure `#FFFFFF` white (`Gemini Image Studio` + local U2-Net `scripts/studio_cutout.py` fallback).
  - Optional **Garment + Neck/Care-Tag Pairer** reads collar/wash labels verbatim for designer, size, and fabric composition.
- **Gmail Purchase Scanner & Return Guard (`Emails`)**:
  - Scans connected Gmail history for clothing order confirmations, deduplicates shipping notifications, and cross-references return/refund emails so returned orders are automatically flagged before approval.
  - 1-tap **Approve to Closet** downloads embedded product imagery when available and normalizes it onto `#FFFFFF` studio white (or merges receipt details into an existing photo).
- **Editorial Wardrobe Breakdown (`Breakdown`)**:
  - D3-for-math / React-for-DOM category balance, proportional color palette bar, top makers, and pattern mix—structured for upcoming **Outfit Combinations**.

## Commands

```bash
npm install
cp .env.example .env.local   # Add GEMINI_API_KEY (never committed to Git)
npm run scan:gmail           # Scan connected Gmail for clothing orders & returns
npm run dev                  # Vite HMR + /api/* & /media/* middleware on port 5173
npm run typecheck            # Strict TypeScript check across src/, server/, and scripts/
npm run lint                 # oxlint check
npm run build                # Production bundle
npm start                    # Standalone Node 22 server on port 4173
```
