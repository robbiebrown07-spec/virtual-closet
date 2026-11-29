import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { GoogleGenAI } from '@google/genai';
import type {
  ClothingCategory,
  ClothingPattern,
  FlatLayMode,
  StylistQueryPayload,
} from '../src/types.ts';
import { getGeminiApiKey, getStudioPythonBin } from './env.ts';
import { FLATLAYS_DIR, UPLOADS_DIR, ensureDataDirs } from './store.ts';

const execFileAsync = promisify(execFile);

export const VISION_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash',
];

export const IMAGE_STUDIO_MODELS = [
  'gemini-3.1-flash-image',
  'gemini-2.5-flash-image',
  'gemini-3-pro-image',
];

let imageQuotaCooldownUntil = 0;
let lastImageStatus: 'ready' | 'free-tier-quota' | 'missing-key' = 'ready';

export function getImageStudioAvailability(): 'ready' | 'free-tier-quota' | 'missing-key' {
  if (!getGeminiApiKey()) return 'missing-key';
  if (Date.now() < imageQuotaCooldownUntil) return 'free-tier-quota';
  return lastImageStatus;
}

export function isStudioCutoutReady(): boolean {
  const py = getStudioPythonBin();
  return fs.existsSync(py) && fs.existsSync(path.resolve(process.cwd(), 'scripts/studio_cutout.py'));
}

const VALID_CATEGORIES: ClothingCategory[] = [
  'Tops',
  'Dresses & One-Pieces',
  'Sweaters & Knits',
  'Bottoms',
  'Outerwear',
  'Tailoring & Formal',
  'Shoes',
  'Accessories',
];

const VALID_PATTERNS: ClothingPattern[] = [
  'Solid',
  'Stripe',
  'Plaid / Check',
  'Heathered / Donegal',
  'Herringbone',
  'Waffle / Textured',
  'Micro-Print',
  'Graphic',
  'Colorblock',
];

export function normalizeCategory(val?: string): ClothingCategory {
  if (!val) return 'Tops';
  const hit = VALID_CATEGORIES.find((c) => c.toLowerCase() === val.trim().toLowerCase());
  if (hit) return hit;
  const v = val.toLowerCase();
  if ((v.includes('dress') && !v.includes('shirt') && !v.includes('shoe') && !v.includes('pant')) || v.includes('jumpsuit') || v.includes('romper') || v.includes('swimsuit') || v.includes('bikini')) {
    return 'Dresses & One-Pieces';
  }
  if (v.includes('sweater') || v.includes('knit') || v.includes('cardigan') || v.includes('crewneck') || v.includes('hoodie') || v.includes('quarter')) {
    return 'Sweaters & Knits';
  }
  if (v.includes('skirt') || v.includes('legging') || v.includes('pant') || v.includes('trouser') || v.includes('jean') || v.includes('chino') || v.includes('short') || v.includes('swim') || v.includes('trunk') || v.includes('jogger') || v.includes('bottom')) {
    return 'Bottoms';
  }
  if (v.includes('jacket') || v.includes('coat') || v.includes('vest') || v.includes('overshirt') || v.includes('outerwear') || v.includes('parka')) {
    return 'Outerwear';
  }
  if (v.includes('suit') || v.includes('blazer') || v.includes('sport coat') || v.includes('formal') || v.includes('tux')) {
    return 'Tailoring & Formal';
  }
  if (v.includes('shoe') || v.includes('heel') || v.includes('flat') || v.includes('sneaker') || v.includes('boot') || v.includes('loafer') || v.includes('sandal') || v.includes('slipper')) {
    return 'Shoes';
  }
  if (v.includes('hat') || v.includes('cap') || v.includes('beanie') || v.includes('belt') || v.includes('scarf') || v.includes('sock') || v.includes('tie') || v.includes('accessor')) {
    return 'Accessories';
  }
  return 'Tops';
}

export function normalizePattern(val?: string): ClothingPattern {
  if (!val) return 'Solid';
  const hit = VALID_PATTERNS.find((p) => p.toLowerCase() === val.trim().toLowerCase());
  if (hit) return hit;
  const v = val.toLowerCase();
  if (v.includes('stripe')) return 'Stripe';
  if (v.includes('plaid') || v.includes('check') || v.includes('gingham') || v.includes('windowpane') || v.includes('tartan')) return 'Plaid / Check';
  if (v.includes('heather') || v.includes('donegal') || v.includes('marl') || v.includes('fleck') || v.includes('melange')) return 'Heathered / Donegal';
  if (v.includes('herringbone') || v.includes('houndstooth') || v.includes('twill')) return 'Herringbone';
  if (v.includes('waffle') || v.includes('rib') || v.includes('cable') || v.includes('pique') || v.includes('texture')) return 'Waffle / Textured';
  if (v.includes('floral') || v.includes('print') || v.includes('dot') || v.includes('paisley')) return 'Micro-Print';
  if (v.includes('graphic') || v.includes('logo')) return 'Graphic';
  if (v.includes('block')) return 'Colorblock';
  return 'Solid';
}

export function inferColorFamilyAndHex(colorName: string, providedHex?: string): { colorFamily: string; colorHex: string } {
  const c = (colorName || '').toLowerCase();
  const hexValid = providedHex && /^#[0-9a-fA-F]{6}$/.test(providedHex) ? providedHex : null;

  if (c.includes('navy') || c.includes('indigo') || c.includes('midnight') || c.includes('club blue')) {
    return { colorFamily: 'Navy', colorHex: hexValid ?? '#1f2d44' };
  }
  if (c.includes('blue') || c.includes('sky') || c.includes('chambray') || c.includes('cobalt') || c.includes('slate blue')) {
    return { colorFamily: 'Blue', colorHex: hexValid ?? '#5b8ec9' };
  }
  if (c.includes('white') || c.includes('ivory') || c.includes('cream') || c.includes('oat') || c.includes('ecru') || c.includes('bone')) {
    return { colorFamily: 'White / Cream', colorHex: hexValid ?? '#f2efe9' };
  }
  if (c.includes('black') || c.includes('obsidian') || c.includes('onyx') || c.includes('charcoal') || c.includes('grey') || c.includes('gray') || c.includes('ash') || c.includes('slate')) {
    return {
      colorFamily: 'Grey / Black',
      colorHex: hexValid ?? (c.includes('black') || c.includes('obsidian') ? '#222428' : '#6c7178'),
    };
  }
  if (c.includes('olive') || c.includes('sage') || c.includes('green') || c.includes('forest') || c.includes('moss') || c.includes('pine') || c.includes('cypress')) {
    return { colorFamily: 'Green / Olive', colorHex: hexValid ?? '#5e6b54' };
  }
  if (c.includes('khaki') || c.includes('tan') || c.includes('camel') || c.includes('sand') || c.includes('brown') || c.includes('espresso') || c.includes('taupe') || c.includes('stone') || c.includes('walnut')) {
    return { colorFamily: 'Brown / Tan', colorHex: hexValid ?? '#9f876c' };
  }
  if (c.includes('ember') || c.includes('rust') || c.includes('burgundy') || c.includes('maroon') || c.includes('red') || c.includes('terracotta') || c.includes('wine') || c.includes('coral') || c.includes('pink')) {
    return { colorFamily: 'Red / Rust', colorHex: hexValid ?? '#98432b' };
  }
  if (c.includes('yellow') || c.includes('mustard') || c.includes('gold')) {
    return { colorFamily: 'Other', colorHex: hexValid ?? '#d4a638' };
  }
  return { colorFamily: 'Other', colorHex: hexValid ?? '#7a828e' };
}

export interface AnalyzedGarmentMetadata {
  name: string;
  category: ClothingCategory;
  subcategory: string;
  color: string;
  colorFamily: string;
  colorHex: string;
  secondaryColor?: string;
  pattern: ClothingPattern;
  designer: string;
  size: string;
  material: string;
  season: 'Spring / Summer' | 'Fall / Winter' | 'Year-Round';
  formality: 'Casual' | 'Smart Casual' | 'Active' | 'Business / Formal';
  careNotes?: string;
}

function fileToInlinePart(filePath: string): { inlineData: { mimeType: string; data: string } } {
  const ext = path.extname(filePath).toLowerCase();
  let mimeType = 'image/jpeg';
  if (ext === '.png') mimeType = 'image/png';
  else if (ext === '.webp') mimeType = 'image/webp';
  else if (ext === '.heic') mimeType = 'image/heic';
  const data = fs.readFileSync(filePath).toString('base64');
  return { inlineData: { mimeType, data } };
}

export async function callGeminiJson<T>(parts: Array<Record<string, unknown>>): Promise<T | null> {
  const key = getGeminiApiKey();
  if (!key) return null;

  for (const model of VISION_MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key,
        },
        signal: AbortSignal.timeout(24_000),
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            temperature: 0.15,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (!resp.ok) {
        if (resp.status === 404 || resp.status === 429 || resp.status >= 500) {
          continue;
        }
        continue;
      }

      const body = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
      if (!text.trim()) continue;
      return JSON.parse(text) as T;
    } catch {
      continue;
    }
  }
  return null;
}

export async function analyzeGarmentPhotos(
  garmentPhotoPath: string,
  labelPhotoPath?: string,
): Promise<AnalyzedGarmentMetadata> {
  const prompt = `You are an expert menswear archivist and wardrobe stylist cataloging an item for "Virtual Closet".
Examine the garment photo${labelPhotoPath ? ' AND the second neck-label / care-tag close-up photo' : ''}.
Return ONLY a JSON object with these exact keys:
{
  "name": "Clean concise editorial garment name (<=6 words, e.g. 'Sky Blue Oxford Button-Down' or 'Navy Merino Quarter-Zip')",
  "category": "One of: Tops | Sweaters & Knits | Bottoms | Outerwear | Tailoring & Formal | Shoes | Accessories",
  "subcategory": "Specific type, e.g. Oxford Shirt, Dress Shirt, T-Shirt, Polo Shirt, Crewneck Sweater, Quarter-Zip, Chino, Technical Trouser, Jeans, Shorts, Chore Jacket, Blazer, Sneakers, Loafers, Cap",
  "color": "Specific primary color name (e.g. 'Club Navy', 'Heather Grey', 'Olive Sage', 'Sky Blue')",
  "colorHex": "Accurate 6-digit hex color sampled from the garment fabric (e.g. '#263852')",
  "secondaryColor": "Optional secondary accent/stripe color or empty string",
  "pattern": "One of: Solid | Stripe | Plaid / Check | Heathered / Donegal | Herringbone | Waffle / Textured | Micro-Print | Graphic | Colorblock",
  "designer": "Exact brand/designer if visible on neck tag, chest logo, buttons, insole, or distinctive label; otherwise 'Unknown'",
  "size": "Exact garment size if readable on neck/waist/care tag (e.g. 'M', 'L', '32x32', '10.5'); otherwise 'Unknown'",
  "material": "Exact fabric composition if readable on tag (e.g. '100% Supima Cotton') OR best textile identification from weave/knit (e.g. 'Cotton Pique', 'Merino Wool Knit', 'Technical Stretch Woven'); if uncertain say 'Cotton Blend (Est.)'",
  "season": "One of: Spring / Summer | Fall / Winter | Year-Round",
  "formality": "One of: Casual | Smart Casual | Active | Business / Formal",
  "careNotes": "Any care instructions visible on label (e.g. 'Machine wash cold' or 'Dry clean only'), or empty string"
}`;

  const parts: Array<Record<string, unknown>> = [
    { text: prompt },
    fileToInlinePart(garmentPhotoPath),
  ];
  if (labelPhotoPath && fs.existsSync(labelPhotoPath)) {
    parts.push(fileToInlinePart(labelPhotoPath));
  }

  const parsed = await callGeminiJson<Partial<AnalyzedGarmentMetadata>>(parts);
  const color = parsed?.color?.trim() || 'Slate Navy';
  const { colorFamily, colorHex } = inferColorFamilyAndHex(color, parsed?.colorHex);

  return {
    name: parsed?.name?.trim() || 'Wardrobe Garment',
    category: normalizeCategory(parsed?.category),
    subcategory: parsed?.subcategory?.trim() || 'Shirt',
    color,
    colorFamily,
    colorHex,
    secondaryColor: parsed?.secondaryColor?.trim() || undefined,
    pattern: normalizePattern(parsed?.pattern),
    designer: parsed?.designer?.trim() || 'Unknown',
    size: parsed?.size?.trim() || 'Unknown',
    material: parsed?.material?.trim() || 'Unknown',
    season:
      parsed?.season === 'Spring / Summer' || parsed?.season === 'Fall / Winter'
        ? parsed.season
        : 'Year-Round',
    formality:
      parsed?.formality === 'Casual' ||
      parsed?.formality === 'Active' ||
      parsed?.formality === 'Business / Formal'
        ? parsed.formality
        : 'Smart Casual',
    careNotes: parsed?.careNotes?.trim() || undefined,
  };
}

export async function generateStudioFlatLay(
  sourcePhotoPath: string,
  itemId: string,
  metaHint?: Partial<AnalyzedGarmentMetadata>,
): Promise<{ flatLayUrl: string; mode: FlatLayMode }> {
  ensureDataDirs();
  const outFilename = `${itemId}-flatlay.jpg`;
  const outPath = path.join(FLATLAYS_DIR, outFilename);
  const publicUrl = `/media/flatlays/${outFilename}?t=${Date.now()}`;

  // Tier 1: Live Gemini Image Studio (if API key present & not in 429 Free-Tier quota cooldown)
  const key = getGeminiApiKey();
  if (key && Date.now() >= imageQuotaCooldownUntil) {
    const desc = metaHint?.name
      ? `${metaHint.color ?? ''} ${metaHint.material ?? ''} ${metaHint.name} (${metaHint.pattern ?? 'Solid'})`
      : 'clothing garment';

    const studioPrompt = `Transform the clothing item in this photo (${desc}) into an overhead, top-down luxury e-commerce flat-lay product photograph laid completely flat, symmetrical, and 100% wrinkle-free on a pure solid #FFFFFF white background. Remove all creases, folds, wrinkles, hangers, hands, mannequins, and background surfaces while faithfully preserving the exact color, fabric weave, collar, buttons, zippers, pockets, stitching, logos, and pattern.`;

    for (const model of IMAGE_STUDIO_MODELS) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
        const resp = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': key,
          },
          signal: AbortSignal.timeout(28_000),
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [{ text: studioPrompt }, fileToInlinePart(sourcePhotoPath)],
              },
            ],
            generationConfig: {
              responseModalities: ['TEXT', 'IMAGE'],
            },
          }),
        });

        if (resp.status === 429) {
          // Quota / Free Tier limit: trip 90s circuit breaker so batch uploads fly immediately via Tier 2
          imageQuotaCooldownUntil = Date.now() + 90_000;
          lastImageStatus = 'free-tier-quota';
          break;
        }
        if (!resp.ok) continue;

        const body = (await resp.json()) as {
          candidates?: Array<{
            content?: {
              parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }>;
            };
          }>;
        };
        const imgPart = body.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
        if (imgPart?.inlineData?.data) {
          const rawOut = `${outPath}.raw.png`;
          fs.writeFileSync(rawOut, Buffer.from(imgPart.inlineData.data, 'base64'));
          // Normalize edges to pure #FFFFFF if studio worker available
          if (isStudioCutoutReady()) {
            try {
              await execFileAsync(
                getStudioPythonBin(),
                [path.resolve(process.cwd(), 'scripts/studio_cutout.py'), rawOut, outPath],
                { timeout: 30_000 },
              );
              fs.rmSync(rawOut, { force: true });
            } catch {
              fs.renameSync(rawOut, outPath);
            }
          } else {
            fs.renameSync(rawOut, outPath);
          }
          lastImageStatus = 'ready';
          return { flatLayUrl: publicUrl, mode: 'gemini-studio' };
        }
      } catch {
        continue;
      }
    }
  }

  // Tier 2: Local U2-Net Garment Segmentation + Bilateral Wrinkle Smoothing on Pure #FFFFFF
  if (isStudioCutoutReady()) {
    try {
      await execFileAsync(
        getStudioPythonBin(),
        [path.resolve(process.cwd(), 'scripts/studio_cutout.py'), sourcePhotoPath, outPath],
        { timeout: 40_000 },
      );
      if (fs.existsSync(outPath)) {
        return { flatLayUrl: publicUrl, mode: 'studio-cutout' };
      }
    } catch (err) {
      console.error('Studio cutout warning:', err);
    }
  }

  // Tier 3 Fallback: Copy original into flatlays dir
  fs.copyFileSync(sourcePhotoPath, outPath);
  return { flatLayUrl: publicUrl, mode: 'studio-cutout' };
}

export async function downloadRemoteProductPhoto(
  imageUrl: string,
  itemId: string,
): Promise<string | null> {
  ensureDataDirs();
  try {
    // Upgrade Shopify compact/medium thumbnails to crisp 1000px studio resolution when applicable
    let upgradedUrl = imageUrl.replace(/&amp;/g, '&');
    if (upgradedUrl.includes('cdn.shopify.com')) {
      upgradedUrl = upgradedUrl.replace(/_(compact|small|medium|500x|240x)(\.[a-zA-Z0-9]+)/i, '_1024x1024$2');
    } else if (upgradedUrl.includes('images.lululemon.com') && !upgradedUrl.includes('?')) {
      upgradedUrl = `${upgradedUrl}?wid=1080&op_usm=0.8,1,10,0&fmt=jpeg&qlt=90,1&fit=constrain,0&op_sharpen=0&resMode=sharp2&iccEmbed=0&printRes=72`;
    }

    const resp = await fetch(upgradedUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(12_000),
    });
    if (!resp.ok) return null;
    const ctype = resp.headers.get('content-type') ?? '';
    if (!ctype.startsWith('image/')) return null;

    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.length < 1500) return null; // Skip 1x1 tracking pixels!

    let ext = 'jpg';
    if (ctype.includes('png')) ext = 'png';
    else if (ctype.includes('webp')) ext = 'webp';

    const localPath = path.join(UPLOADS_DIR, `${itemId}-receipt.${ext}`);
    fs.writeFileSync(localPath, buf);
    return localPath;
  } catch {
    return null;
  }
}

const STYLIST_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
let stylistCooldownUntil = 0;

export interface RawGeminiStylistOutput {
  answer: string;
  modelUsed: string;
  outfits: Array<{
    title: string;
    occasion: string;
    weather: string;
    formality: string;
    rationale: string;
    slots: Partial<Record<string, string | null>>;
  }>;
  matchedItemIds: string[];
  followUpSuggestions: string[];
}

export async function askGeminiWardrobeStylist(
  payload: StylistQueryPayload,
): Promise<RawGeminiStylistOutput | null> {
  const key = getGeminiApiKey();
  if (!key || Date.now() < stylistCooldownUntil) return null;

  const ai = new GoogleGenAI({ apiKey: key });

  const catalogById = new Map(payload.catalog.map((c) => [c.id, c]));
  const anchorItems = payload.anchorIds
    .map((id) => catalogById.get(id))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const compactCatalogLines = payload.catalog
    .map(
      (c) =>
        `${c.id} | slot=${c.slot ?? 'none'} | ${c.name} | ${c.category}/${c.subcategory} | ${c.color} (${c.pattern}) | ${c.designer} | ${c.material}${c.styles?.length ? ` | styles=${c.styles.join(',')}` : ''}${c.microCategories?.length ? ` | motifs=${c.microCategories.join(',')}` : ''}${c.bestColor ? ' | BEST_COLOR:' + c.bestColor : ''}`,
    )
    .join('\n');

  const anchorDirective =
    payload.includePreselected && anchorItems.length > 0
      ? `PRE-SELECTED ANCHOR ITEMS (ENABLED — lock these exact item IDs into their slots in every packaged outfit unless the user explicitly asks to swap one or start from scratch):
${anchorItems.map((a) => `- id="${a.id}" slot="${a.slot}" (${a.name}, ${a.color})`).join('\n')}`
      : `PRE-SELECTED ANCHOR ITEMS: NONE (Build complete outfits freely from the catalog unless the user's question names a specific item to build around).`;

  const tripDirective = payload.tripContext
    ? `ACTIVE TRIP CONTEXT: "${payload.tripContext.name}"${payload.tripContext.location ? ` in ${payload.tripContext.location}` : ''}, target outfits=${payload.tripContext.outfitsNeeded}${payload.tripContext.forecastSummary ? `, forecast=${payload.tripContext.forecastSummary}` : ''}.`
    : '';

  const prompt = `You are the personal wardrobe stylist and natural-language search engine for ${
    payload.owner === 'briar' ? 'Briar (temperatures in °C)' : 'Robbie (temperatures in °F)'
  } inside "Virtual Closet".
Current tab: "${payload.activeTab}".
Flattering Best Colors: ${payload.bestColorNames.join(', ')}.
Colors to Skip: ${payload.avoidColorNames.join(', ')}.
${tripDirective}
${anchorDirective}

USER QUESTION / REQUEST:
"""
${payload.query}
"""

STYLING & SEARCH RULES:
1. Answer complex wardrobe questions directly, concisely, and editorially in "answer" (2-4 crisp sentences max). Cite specific garment names and explain why colors, fabrics, and layers work together.
2. ONLY use exact item IDs from the CATALOG below. Never invent item IDs.
3. Package 1 to 4 complete head-to-toe outfits in "outfits" whenever the user asks for outfits, styling, layering, packing, occasions, weather, styles, or "what goes with...", OR 1 outfit if a visual example helps answer their question (return [] only for pure inventory count/list questions where outfits make no sense).
4. Valid outfit slot keys inside each outfit's "slots" object: "top" (shirt/polo/tee), "outer" (sweater/quarter-zip/jacket/coat/blazer/suit), "bottom" (pants/jeans/chinos/shorts), "shoes", "belt", "watch" (watch/bracelet), "eyewear" (sunglasses/eyeglasses), "neckwear" (tie/scarf), "hat".
5. MULTI-LAYERING: You can and SHOULD populate BOTH "top" AND "outer" simultaneously when layering (e.g. an Oxford shirt or tee in "top" worn under an open jacket, blazer, quarter-zip, or crewneck sweater in "outer")!
6. MENSWEAR / STYLING & COMBINATION-STYLE HARMONY:
   - Honor specific style aesthetics (e.g., Preppy/Ivy, Quiet Luxury, British Country, Academic, Workwear, Coastal, Minimalist, Gorpcore), motifs/categories (e.g., Tartan, Gingham, Fair Isle, Critter jacquard, Repp stripe, Corduroy, Donegal, Cashmere, Linen), and Combination Styles:
     * Monochromatic: combine multiple shades within a single color family head-to-toe (e.g., deep navy + slate + sky blue, or camel + tan + oatmeal).
     * Tonal: layer low-contrast neutrals (cream, oatmeal, sand, camel, sage, heather grey).
     * Eclectic / Pattern-Play: intentionally pair expressive heritage patterns (tartan, Fair Isle, critter knits, stripes) and mixed textures.
     * High-Low Mix: pair sharp tailoring (blazer/sport coat) with casual staples (tee, hoodie, jeans, sneakers).
     * Sandwich Dressing: echo the top/outer color family in the shoes while contrasting the trousers/shorts in between.
     * Column of Color: unify top + bottom in one continuous color tone and frame with a contrasting outer jacket/blazer.
   - Never clash black dress leather with brown/tan leather across "shoes", "belt", and "watch".
   - Unless High-Low Mix or Eclectic is requested, never pair tailored suits/ties with shorts, athletic wear, or pool slides.
   - Strictly honor negative constraints (e.g., "without black", "no shorts", "not white", "avoiding jeans").
   - When packing multiple outfits for a trip, you may smartly reuse versatile shoes, pants, or outerwear across outfits while varying tops/knits.
7. Populate "matchedItemIds" (up to 16 exact item IDs) with individual closet pieces that best match the user's search criteria or question.
8. Return ONLY valid JSON with this exact structure:
{
  "answer": "Concise grounded stylist response...",
  "outfits": [
    {
      "title": "Short editorial look title",
      "occasion": "Work | Weekend | Golf | Date Night | Bellport",
      "weather": "Warm | Mild | Cold",
      "formality": "Casual | Smart Casual | Formal",
      "rationale": "1-sentence explanation of why these pieces work together",
      "slots": {
        "top": "item-id-or-null",
        "outer": "item-id-or-null",
        "bottom": "item-id-or-null",
        "shoes": "item-id-or-null",
        "eyewear": "item-id-or-null",
        "belt": "item-id-or-null",
        "watch": "item-id-or-null",
        "neckwear": null,
        "hat": null
      }
    }
  ],
  "matchedItemIds": ["id1", "id2"],
  "followUpSuggestions": ["Short follow-up prompt 1", "Short follow-up prompt 2", "Short follow-up prompt 3"]
}

CATALOG (${payload.catalog.length} items):
${compactCatalogLines}`;

  for (const model of STYLIST_MODELS) {
    try {
      const resp = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          temperature: 0.25,
          responseMimeType: 'application/json',
        },
      });
      const text = (resp.text ?? '').trim();
      if (!text) continue;
      const parsed = JSON.parse(text) as Partial<RawGeminiStylistOutput>;
      if (!parsed.answer) continue;
      return {
        answer: parsed.answer,
        modelUsed: model,
        outfits: Array.isArray(parsed.outfits) ? parsed.outfits : [],
        matchedItemIds: Array.isArray(parsed.matchedItemIds) ? parsed.matchedItemIds : [],
        followUpSuggestions: Array.isArray(parsed.followUpSuggestions)
          ? parsed.followUpSuggestions
          : [],
      };
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      if (status === 429) {
        stylistCooldownUntil = Date.now() + 60_000;
        break;
      }
      continue;
    }
  }

  return null;
}

