import { spawn } from 'node:child_process';
import type { EmailPurchaseCandidate } from '../src/types.ts';
import {
  callGeminiJson,
  inferColorFamilyAndHex,
  normalizeCategory,
  normalizePattern,
} from './gemini-service.ts';
import { readStore, writeStore } from './store.ts';

function runGmailCli(
  args: string[],
  timeoutMs = 14_000,
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn('gmail', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const outChunks: Buffer[] = [];
    const errChunks: Buffer[] = [];
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      reject(new Error(`gmail CLI timeout after ${timeoutMs}ms`));
    }, timeoutMs);

    child.stdout.on('data', (c: Buffer) => outChunks.push(c));
    child.stderr.on('data', (c: Buffer) => errChunks.push(c));
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({
        code: code ?? 1,
        stdout: Buffer.concat(outChunks).toString('utf8'),
        stderr: Buffer.concat(errChunks).toString('utf8'),
      });
    });
  });
}

export async function isGmailConnected(): Promise<boolean> {
  try {
    const { code, stdout, stderr } = await runGmailCli(['auth', 'status'], 6000);
    return code === 0 && `${stdout}\n${stderr}`.includes('Logged in');
  } catch {
    return false;
  }
}

interface RawGmailSummary {
  id: string;
  from: string;
  subject: string;
  date: string;
}

interface RawGmailFullMessage {
  id: string;
  threadId?: string;
  from: string;
  subject: string;
  date: string;
  plainText: string;
  productImageUrls: string[];
}

function parseSearchTable(stdout: string): RawGmailSummary[] {
  const lines = stdout.split(/\r?\n/);
  const rows: RawGmailSummary[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('ID ') || trimmed.startsWith('---')) continue;
    const match = trimmed.match(/^([0-9a-f]{15,17})\s{2,}(.+?)\s{2,}(.+?)\s{2,}([A-Z][a-z]{2},.+|\d{4}-\d{2}-\d{2}.*)$/);
    if (match) {
      rows.push({
        id: match[1].trim(),
        from: match[2].trim(),
        subject: match[3].trim(),
        date: match[4].trim(),
      });
    } else {
      const idMatch = trimmed.match(/^([0-9a-f]{15,17})\s+(.+)$/);
      if (idMatch) {
        rows.push({
          id: idMatch[1],
          from: '',
          subject: idMatch[2],
          date: '',
        });
      }
    }
  }
  return rows;
}

function decodeBase64Url(data: string): string {
  const padded = data.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(padded, 'base64').toString('utf8');
}

function stripHtmlToReadableText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<\/(tr|p|div|li|h1|h2|h3|h4|br)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#847;|&zwnj;|&nbsp;/gi, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&rsquo;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

function extractProductImageCandidates(html: string): string[] {
  const srcs: string[] = [];
  const imgRegex = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = imgRegex.exec(html)) !== null) {
    const url = m[1].replace(/&amp;/g, '&').trim();
    if (!url.startsWith('http')) continue;
    const lower = url.toLowerCase();
    if (
      lower.includes('open.aspx') ||
      lower.includes('livecontent.aspx') ||
      lower.includes('logo') ||
      lower.includes('masthead') ||
      lower.includes('footer') ||
      lower.includes('arrow') ||
      lower.includes('social') ||
      lower.includes('instagram') ||
      lower.includes('facebook') ||
      lower.includes('tiktok') ||
      lower.includes('youtube') ||
      lower.includes('twitter') ||
      lower.includes('spacer') ||
      lower.includes('pixel') ||
      lower.includes('badge') ||
      lower.includes('star') ||
      lower.includes('icon')
    ) {
      continue;
    }
    if (!srcs.includes(url)) {
      srcs.push(url);
    }
  }
  return srcs.slice(0, 8);
}

async function fetchGmailMessageDetails(id: string): Promise<RawGmailFullMessage | null> {
  try {
    const { code, stdout } = await runGmailCli(['readonly', 'get', id, '--json'], 12_000);
    if (code !== 0 || !stdout.trim()) return null;
    const msg = JSON.parse(stdout) as {
      id: string;
      threadId?: string;
      payload?: {
        headers?: Array<{ name: string; value: string }>;
        mimeType?: string;
        body?: { data?: string };
        parts?: unknown[];
      };
    };

    const headers = msg.payload?.headers ?? [];
    const getHeader = (name: string) =>
      headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? '';

    const plainParts: string[] = [];
    const htmlParts: string[] = [];

    const walk = (part: Record<string, unknown> | undefined) => {
      if (!part) return;
      const mime = String(part.mimeType ?? '');
      const bodyObj = part.body as { data?: string } | undefined;
      if (bodyObj?.data) {
        const decoded = decodeBase64Url(bodyObj.data);
        if (mime === 'text/plain') plainParts.push(decoded);
        else if (mime === 'text/html') htmlParts.push(decoded);
      }
      const subparts = part.parts as Array<Record<string, unknown>> | undefined;
      if (Array.isArray(subparts)) {
        for (const sp of subparts) walk(sp);
      }
    };
    walk(msg.payload as Record<string, unknown> | undefined);

    const combinedHtml = htmlParts.join('\n');
    const productImageUrls = extractProductImageCandidates(combinedHtml);
    let plainText = plainParts.join('\n').trim();
    if (plainText.length < 120 && combinedHtml) {
      plainText = stripHtmlToReadableText(combinedHtml);
    } else if (combinedHtml) {
      const htmlText = stripHtmlToReadableText(combinedHtml);
      if (htmlText.length > plainText.length) {
        plainText = `${plainText}\n\n${htmlText}`;
      }
    }

    plainText = plainText
      .replace(/(\s*&#847;\s*)+/g, ' ')
      .replace(/\s+\n/g, '\n')
      .slice(0, 5500);

    return {
      id: msg.id || id,
      threadId: msg.threadId,
      from: getHeader('From'),
      subject: getHeader('Subject'),
      date: getHeader('Date'),
      plainText,
      productImageUrls,
    };
  } catch {
    return null;
  }
}

interface GeminiExtractedReceiptItem {
  isMensOrUnisexClothing: boolean;
  name: string;
  category: string;
  subcategory: string;
  color: string;
  colorHex: string;
  pattern: string;
  designer: string;
  size: string;
  material: string;
  price?: number;
  orderNumber?: string;
  retailer?: string;
  bestImageUrl?: string;
}

const APPAREL_SEARCH_QUERIES = [
  'category:purchases ("order" OR "purchase" OR "payment" OR "confirmation" OR "we got your order" OR "processed your order") (from:taylorstitch OR from:huckberry OR from:lululemon OR from:holdernessandbourne OR from:macadegolf OR from:jcrew OR from:bonobos OR from:toddsnyder OR from:buckmason OR from:thenormalbrand OR from:reef OR from:vuori OR from:rhone OR from:uniqlo OR from:propercloth OR from:suitsupply OR from:patagonia OR from:faherty OR from:nike OR from:allbirds OR from:nordstrom OR from:mrporter OR from:golfapparel OR from:comfythreads OR from:petermillar OR from:untuckit OR from:charlestyrwhitt OR from:brooksbrothers OR from:ralphlauren OR from:clubmonaco OR from:theory OR from:tracksmith)',
  'from:auto-confirm@amazon.com ("Clothing" OR "Shirts" OR "Pants" OR "Sweaters" OR "Jackets" OR "Coats" OR "Shoes" OR "Boots" OR "Sneakers" OR "Swimwear" OR "Shorts" OR "Hats" OR "Scarves" OR "Socks" OR "Polos" OR "Jeans")',
  'subject:("Order #" OR "Order confirmed" OR "Your order confirmation" OR "Thanks for your order" OR "We got your order") ("Size:" OR "Size " OR "Medium" OR "Large" OR "32" OR "33" OR "34" OR "10.5" OR "11" OR "Shirt" OR "Sweater" OR "Pant" OR "Trouser" OR "Polo" OR "Jacket" OR "Shorts" OR "Pullover") -snack -food -dog -pet -baby -yoto -crap -audible -decor -hardware',
];

const RETURN_SEARCH_QUERY =
  '(subject:return OR subject:refund OR subject:returned OR from:return@amazon.com) (order OR shirt OR sweater OR pant OR shoe OR size OR huckberry OR jcrew OR macade OR lululemon OR taylor OR bonobos OR nike OR allbirds OR golf OR coofandy OR maelreg)';

export async function scanGmailForClothingOrders(options?: {
  maxMessages?: number;
}): Promise<{
  scannedMessages: number;
  addedCandidates: number;
  flaggedReturns: number;
  totalPending: number;
}> {
  const maxTotal = options?.maxMessages ?? 48;
  const store = readStore();
  const existingMsgIds = new Set(store.emailCandidates.map((c) => c.gmailMessageId));

  // 1. Gather return/refund emails + apparel search queries in parallel!
  const [returnRes, ...searchResults] = await Promise.all([
    runGmailCli(['readonly', 'search', RETURN_SEARCH_QUERY, '--max', '80'], 15_000).catch(() => ({
      code: 1,
      stdout: '',
      stderr: '',
    })),
    ...APPAREL_SEARCH_QUERIES.map((q) =>
      runGmailCli(['readonly', 'search', q, '--max', '40'], 15_000).catch(() => ({
        code: 1,
        stdout: '',
        stderr: '',
      })),
    ),
  ]);

  const returnSummaries = returnRes.code === 0 ? parseSearchTable(returnRes.stdout) : [];
  const returnCorpus = returnSummaries.map((r) => ({
    subject: r.subject,
    from: r.from,
    date: r.date,
    text: `${r.from} ${r.subject}`,
  }));

  const candidateMap = new Map<string, RawGmailSummary>();
  for (const sr of searchResults) {
    if (sr.code !== 0) continue;
    for (const row of parseSearchTable(sr.stdout)) {
      const subjLower = row.subject.toLowerCase();
      if (
        subjLower.includes('out for delivery') ||
        subjLower.includes('arriving today') ||
        subjLower.includes('on the way') ||
        subjLower.includes('on its way') ||
        subjLower.includes('return ') ||
        subjLower.includes('refund')
      ) {
        continue;
      }
      if (!candidateMap.has(row.id)) {
        candidateMap.set(row.id, row);
      }
    }
  }

  const toInspect = Array.from(candidateMap.values())
    .filter((m) => !existingMsgIds.has(m.id))
    .slice(0, maxTotal);

  const fullMessages: RawGmailFullMessage[] = [];
  for (let i = 0; i < toInspect.length; i += 8) {
    const chunk = toInspect.slice(i, i + 8);
    const details = await Promise.all(chunk.map((c) => fetchGmailMessageDetails(c.id)));
    for (const d of details) {
      if (d && d.plainText.length > 40) fullMessages.push(d);
    }
  }

  // Build chunks of 6 messages and parse 3 chunks concurrently via Gemini 3.5 Flash!
  const chunks: RawGmailFullMessage[][] = [];
  for (let i = 0; i < fullMessages.length; i += 6) {
    chunks.push(fullMessages.slice(i, i + 6));
  }

  const newlyExtracted: EmailPurchaseCandidate[] = [];

  const processBatch = async (batch: RawGmailFullMessage[]) => {
    const batchPayload = batch.map((m) => ({
      gmailMessageId: m.id,
      from: m.from,
      subject: m.subject,
      date: m.date,
      candidateImageUrls: m.productImageUrls.slice(0, 4),
      bodyExcerpt: m.plainText.slice(0, 2400),
    }));

    const prompt = `You are extracting Robbie's purchased clothing, footwear, and wardrobe accessories from Gmail order confirmation receipts for his "Virtual Closet" app.
Inspect each email in the input JSON array.
Rules:
1. Extract ONLY actual clothing, shoes, hats, scarves, belts, socks, golf apparel, swimwear, or outerwear items that were ORDERED in that receipt.
2. Ignore "Recommended For You" / upsell items at the bottom of marketing footers! Only extract items under "Order summary" / "Items Purchased" / "Ordered".
3. Ignore non-clothing items (snacks, dog bowls, electronics, household supplies, golf nets, books, baby toys) and clearly women's shoes/dresses (e.g. women's ballet flats).
4. Match each extracted clothing item to its corresponding URL from "candidateImageUrls" if one matches the product (never pick a "Recommended For You" image!).
5. Return ONLY a JSON object with shape:
{
  "results": [
    {
      "gmailMessageId": "string",
      "retailer": "Clean store name, e.g. 'Taylor Stitch', 'lululemon', 'Huckberry', 'Amazon'",
      "orderNumber": "Order ID string without '#' if present, e.g. '1431187' or 'R678641592'",
      "items": [
        {
          "isMensOrUnisexClothing": true,
          "name": "Clean garment title (e.g. 'The Seafarer Crew Sweater', 'ABC Slim-Fit Golf Trouser 32L')",
          "category": "One of: Tops | Sweaters & Knits | Bottoms | Outerwear | Golf & Athletic | Tailoring & Formal | Shoes | Accessories",
          "subcategory": "Specific type, e.g. Crewneck Sweater, Golf Trouser, Golf Polo, Chino, Oxford Shirt, Sneakers, Sandals, Cap",
          "color": "Color name from receipt (e.g. 'Ember Donegal', 'Club Blue', 'Navy'), or 'Unknown'",
          "colorHex": "Accurate 6-digit hex for that color (e.g. '#9d4626')",
          "pattern": "One of: Solid | Stripe | Plaid / Check | Heathered / Donegal | Herringbone | Waffle / Textured | Micro-Print | Graphic | Colorblock",
          "designer": "Brand / designer name (often same as retailer, or brand inside Huckberry/Amazon/Nordstrom order, e.g. 'Flint and Tinder', 'Nike', 'Taylor Stitch')",
          "size": "Exact size from receipt (e.g. 'M', 'M - 40', '32', '10.5'), or 'Unknown'",
          "material": "Material if mentioned or well-known for that exact model (e.g. 'Merino Wool Donegal', 'Warpstreme Technical Stretch', 'Cotton Pique'), else 'Unknown'",
          "price": 178.00,
          "bestImageUrl": "Exact matching product image URL from candidateImageUrls, or empty string"
        }
      ]
    }
  ]
}

Input emails:
${JSON.stringify(batchPayload)}`;

    const parsed = await callGeminiJson<{
      results?: Array<{
        gmailMessageId: string;
        retailer?: string;
        orderNumber?: string;
        items?: GeminiExtractedReceiptItem[];
      }>;
    }>([{ text: prompt }]);

    for (const res of parsed?.results ?? []) {
      const srcMsg = batch.find((b) => b.id === res.gmailMessageId);
      if (!srcMsg) continue;

      const items = (res.items ?? []).filter((it) => it.isMensOrUnisexClothing !== false && it.name);
      items.forEach((it, idx) => {
        const orderNum = (res.orderNumber ?? it.orderNumber ?? '').replace(/^#/, '').trim();
        const retailer =
          (res.retailer ?? it.retailer ?? srcMsg.from.split('<')[0].replace(/"/g, '').trim()) ||
          'Online Order';
        const color = it.color?.trim() || 'Unknown';
        const { colorFamily, colorHex } = inferColorFamilyAndHex(color, it.colorHex);

        let returnDetected = false;
        let returnReason: string | undefined;

        for (const ret of returnCorpus) {
          const hay = `${ret.from} ${ret.subject} ${ret.text}`.toLowerCase();
          if (orderNum && orderNum.length >= 5 && hay.includes(orderNum.toLowerCase())) {
            returnDetected = true;
            returnReason = `Return/refund email matched Order ${orderNum}: "${ret.subject}"`;
            break;
          }
          const firstWords = it.name
            .toLowerCase()
            .replace(/[^a-z0-9 ]/g, ' ')
            .split(/\s+/)
            .filter((w) => w.length >= 4)
            .slice(0, 2);
          if (
            firstWords.length >= 2 &&
            hay.includes(firstWords[0]) &&
            hay.includes(firstWords[1])
          ) {
            returnDetected = true;
            returnReason = `Possible return/refund email: "${ret.subject}"`;
            break;
          }
          if (
            retailer.toLowerCase().includes('macade') &&
            hay.includes('macade') &&
            hay.includes('refund')
          ) {
            returnDetected = true;
            returnReason = `Refund notification from ${retailer} ("${ret.subject}") — verify if returned`;
            break;
          }
          if (
            retailer.toLowerCase().includes('j.crew') &&
            hay.includes('j.crew') &&
            hay.includes('return')
          ) {
            returnDetected = true;
            returnReason = `J.Crew return email found ("${ret.subject}") — verify if kept`;
            break;
          }
        }

        const parsedDate = (() => {
          const d = new Date(srcMsg.date);
          return Number.isNaN(d.getTime()) ? srcMsg.date : d.toISOString().slice(0, 10);
        })();

        newlyExtracted.push({
          id: `gmail-${srcMsg.id}-${idx}`,
          gmailMessageId: srcMsg.id,
          gmailThreadId: srcMsg.threadId,
          subject: srcMsg.subject,
          from: srcMsg.from,
          retailer,
          orderNumber: orderNum || undefined,
          orderDate: parsedDate,
          name: it.name.trim(),
          category: normalizeCategory(it.category),
          subcategory: it.subcategory?.trim() || 'Apparel',
          color,
          colorFamily,
          colorHex,
          pattern: normalizePattern(it.pattern),
          designer: it.designer?.trim() || retailer,
          size: it.size?.trim() || 'Unknown',
          material: it.material?.trim() || 'Unknown',
          price: typeof it.price === 'number' && Number.isFinite(it.price) ? it.price : undefined,
          productImageUrl: it.bestImageUrl?.trim() || undefined,
          returnDetected,
          returnReason,
          status: 'pending',
        });
      });
    }
  };

  for (let i = 0; i < chunks.length; i += 3) {
    const wave = chunks.slice(i, i + 3);
    await Promise.all(wave.map((b) => processBatch(b)));
  }

  // Deduplicate by (retailer + normalized item name + color + orderNumber)
  const merged = [...store.emailCandidates];
  const seenKeys = new Set(
    merged.map((c) => `${c.retailer.toLowerCase()}|${c.name.toLowerCase()}|${c.orderNumber ?? c.orderDate}`),
  );

  let addedCount = 0;
  for (const cand of newlyExtracted) {
    const dedupKey = `${cand.retailer.toLowerCase()}|${cand.name.toLowerCase()}|${cand.orderNumber ?? cand.orderDate}`;
    if (seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey);
    merged.push(cand);
    addedCount++;
  }

  // Sort newest orders first
  merged.sort((a, b) => b.orderDate.localeCompare(a.orderDate));

  const flaggedReturns = merged.filter((c) => c.status === 'pending' && c.returnDetected).length;
  const totalPending = merged.filter((c) => c.status === 'pending').length;

  store.emailCandidates = merged;
  store.lastGmailScanAt = new Date().toISOString();
  store.gmailScanSummary = `Scanned ${fullMessages.length} new order emails · ${totalPending} items awaiting review (${flaggedReturns} flagged with return/refund notices)`;
  writeStore(store);

  return {
    scannedMessages: fullMessages.length,
    addedCandidates: addedCount,
    flaggedReturns,
    totalPending,
  };
}

export async function parseRawForwardedEmail(rawText: string): Promise<EmailPurchaseCandidate[]> {
  const prompt = `Extract all clothing, footwear, or wardrobe accessory items from this forwarded purchase email or receipt text.
Return ONLY JSON:
{
  "retailer": "Store or brand name",
  "orderNumber": "Order number if present or empty string",
  "orderDate": "YYYY-MM-DD if present or today's date",
  "items": [
    {
      "name": "Clean garment name",
      "category": "One of: Tops | Sweaters & Knits | Bottoms | Outerwear | Golf & Athletic | Tailoring & Formal | Shoes | Accessories",
      "subcategory": "Specific garment type",
      "color": "Color name",
      "colorHex": "6-digit hex color",
      "pattern": "One of: Solid | Stripe | Plaid / Check | Heathered / Donegal | Herringbone | Waffle / Textured | Micro-Print | Graphic | Colorblock",
      "designer": "Brand / designer",
      "size": "Size or 'Unknown'",
      "material": "Material or 'Unknown'",
      "price": 0
    }
  ]
}

Forwarded email text:
${rawText.slice(0, 8000)}`;

  const parsed = await callGeminiJson<{
    retailer?: string;
    orderNumber?: string;
    orderDate?: string;
    items?: GeminiExtractedReceiptItem[];
  }>([{ text: prompt }]);

  const store = readStore();
  const created: EmailPurchaseCandidate[] = [];
  const ts = Date.now();

  (parsed?.items ?? []).forEach((it, idx) => {
    if (!it.name) return;
    const color = it.color?.trim() || 'Unknown';
    const { colorFamily, colorHex } = inferColorFamilyAndHex(color, it.colorHex);
    const cand: EmailPurchaseCandidate = {
      id: `manual-email-${ts}-${idx}`,
      gmailMessageId: `manual-${ts}`,
      subject: `Forwarded receipt — ${parsed?.retailer ?? 'Order'}`,
      from: parsed?.retailer ?? 'Forwarded Email',
      retailer: parsed?.retailer?.trim() || it.designer?.trim() || 'Forwarded Receipt',
      orderNumber: parsed?.orderNumber?.trim() || undefined,
      orderDate: parsed?.orderDate?.trim() || new Date().toISOString().slice(0, 10),
      name: it.name.trim(),
      category: normalizeCategory(it.category),
      subcategory: it.subcategory?.trim() || 'Apparel',
      color,
      colorFamily,
      colorHex,
      pattern: normalizePattern(it.pattern),
      designer: it.designer?.trim() || parsed?.retailer?.trim() || 'Unknown',
      size: it.size?.trim() || 'Unknown',
      material: it.material?.trim() || 'Unknown',
      price: typeof it.price === 'number' && it.price > 0 ? it.price : undefined,
      returnDetected: false,
      status: 'pending',
    };
    store.emailCandidates.unshift(cand);
    created.push(cand);
  });

  writeStore(store);
  return created;
}
