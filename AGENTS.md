# AGENTS.md — Virtual Closet Rules & Invariants

1. **Secrets & Privacy**:
   - Never commit `.env`, `.env.local`, `GEMINI_API_KEY`, or `.data/` (uploaded personal wardrobe photos, generated flat-lays, or Gmail purchase metadata) to Git.
   - Never expose `GEMINI_API_KEY` via `VITE_*` client-bundled environment variables. Keep all Gemini calls strictly inside `server/`.
   - Maintain `<meta name="robots" content="noindex, nofollow, noarchive" />` in `index.html`.

2. **Schema & Stable IDs**:
   - All persisted data in `.data/store.json` carries `schemaVersion: 1`.
   - Never rename persisted `item.id` or `emailCandidate.id` slugs without a migration in `server/store.ts`.

3. **White-Studio Flat-Lay Pipeline**:
   - Garment stage surfaces (`.garment-card__stage` and `.detail-sheet__stage`) must always retain a pure `#FFFFFF` background in both light and dark themes so white-background studio flat-lays render cleanly.
   - Follow the 3-tier studio fallback: `Gemini Image Studio -> Local U2-Net Garment Cutout & Bilateral Wrinkle Press (scripts/studio_cutout.py) -> Tailored GarmentFlatLaySvg`.

4. **Verification**:
   - Always run `npm run typecheck && npm run lint && npm run build` before considering changes complete.
