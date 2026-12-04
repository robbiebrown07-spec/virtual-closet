/**
 * Virtual Closet — 24/7 Email-to-Closet Agent (Google Apps Script)
 *
 * Automatically watches Gmail every 5 minutes for any photo, screenshot,
 * forwarded order receipt, or product URL sent to:
 *   - robbiebrown07+closet@gmail.com  (adds to Robbie's closet, or Briar's if sent from Briar)
 *   - robbiebrown07+briar@gmail.com   (adds to Briar's closet)
 *
 * Extracts garment details + generates a pure #FFFFFF studio flat-lay via Gemini,
 * saves permanently to Google Drive (virtual_closet_email_items.json), serves a
 * live CORS-friendly JSON feed via doGet(), labels the email "Closet-Added",
 * and replies with a 1-line confirmation.
 *
 * ONE-TIME 30-SECOND SETUP:
 *   1. Open https://script.google.com/home -> New Project -> paste this file.
 *   2. In Project Settings (gear icon) -> Script Properties -> add:
 *        Property: GEMINI_API_KEY   Value: <your Gemini API key>
 *   3. Click Deploy -> New deployment -> Select type: Web app ->
 *        Execute as: Me
 *        Who has access: Anyone
 *      -> Click Deploy and copy the Web App URL.
 *   4. Select "setupEmailToCloset" in the toolbar dropdown and click Run once.
 *      It installs the 5-minute trigger and emails you a 1-tap activation link!
 */

const DRIVE_FEED_FILENAME = 'virtual_closet_email_items.json';
const GMAIL_ADDED_LABEL = 'Closet-Added';
const APP_BASE_URL = 'https://robbiebrown07-spec.github.io/virtual-closet/';

function setupEmailToCloset() {
  const label = GmailApp.getUserLabelByName(GMAIL_ADDED_LABEL) || GmailApp.createLabel(GMAIL_ADDED_LABEL);
  console.log('Verified Gmail label: ' + label.getName());

  getOrCreateFeedFile_();

  const triggers = ScriptApp.getProjectTriggers();
  for (const t of triggers) {
    if (t.getHandlerFunction() === 'runEmailToCloset') {
      ScriptApp.deleteTrigger(t);
    }
  }
  ScriptApp.newTrigger('runEmailToCloset').timeBased().everyMinutes(5).create();

  const webAppUrl = ScriptApp.getService().getUrl();
  if (webAppUrl) {
    const activateLink = APP_BASE_URL + '#vc-email-feed=' + encodeURIComponent(webAppUrl);
    GmailApp.sendEmail(
      'robbiebrown07@gmail.com',
      '[Virtual Closet] Email-to-Closet is active — tap once to connect your feed',
      'Email-to-Closet is now running every 5 minutes!\n\n' +
        '1. Tap once to connect your browser & Household Sync:\n' +
        activateLink + '\n\n' +
        '2. Anytime you or Briar want to add an item, email a photo, screenshot, or store link to:\n' +
        '   • Robbie: robbiebrown07+closet@gmail.com\n' +
        '   • Briar:  robbiebrown07+briar@gmail.com'
    );
    console.log('Sent 1-tap activation link to robbiebrown07@gmail.com: ' + activateLink);
  } else {
    console.log('Reminder: Deploy -> New deployment -> Web app (Anyone), then re-run setupEmailToCloset to email your 1-tap link.');
  }

  runEmailToCloset();
}

function doGet() {
  const file = getOrCreateFeedFile_();
  const raw = file.getBlob().getDataAsString() || '{"version":1,"items":[]}';
  return ContentService.createTextOutput(raw).setMimeType(ContentService.MimeType.JSON);
}

function runEmailToCloset() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(8000)) return;

  try {
    const apiKey = (PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY') || '').trim();
    if (!apiKey) {
      console.warn('Set GEMINI_API_KEY in Project Settings -> Script Properties.');
      return;
    }

    const addedLabel = GmailApp.getUserLabelByName(GMAIL_ADDED_LABEL) || GmailApp.createLabel(GMAIL_ADDED_LABEL);
    const query = 'to:(robbiebrown07+closet@gmail.com OR robbiebrown07+briar@gmail.com) -label:' + GMAIL_ADDED_LABEL + ' newer_than:14d';
    const threads = GmailApp.search(query, 0, 10);
    if (!threads || threads.length === 0) return;

    const feedFile = getOrCreateFeedFile_();
    let feed = { version: 1, updatedAt: new Date().toISOString(), items: [] };
    try {
      feed = JSON.parse(feedFile.getBlob().getDataAsString());
      if (!Array.isArray(feed.items)) feed.items = [];
    } catch (e) {}

    const existingIds = {};
    for (const it of feed.items) existingIds[it.id] = true;

    const newItems = [];

    for (const thread of threads) {
      const msgs = thread.getMessages();
      for (const msg of msgs) {
        const msgId = msg.getId();
        const itemId = 'email-' + msgId;
        if (existingIds[itemId]) continue;

        const toHeader = (msg.getTo() || '') + ' ' + (msg.getCc() || '');
        const fromHeader = (msg.getFrom() || '').toLowerCase();
        const subject = msg.getSubject() || '';
        const plainBody = (msg.getPlainBody() || '').slice(0, 4000);

        let owner = 'robbie';
        if (
          toHeader.toLowerCase().indexOf('+briar@') !== -1 ||
          fromHeader.indexOf('briar') !== -1 ||
          /\bfor\s+briar\b|^briar\b/i.test(subject)
        ) {
          owner = 'briar';
        }

        // 1. Check image attachments (or inline images)
        let imgBlob = null;
        const atts = msg.getAttachments({ includeInlineImages: true, includeAttachments: true }) || [];
        for (const att of atts) {
          const ct = (att.getContentType() || '').toLowerCase();
          if (ct.indexOf('image/') === 0 && att.getSize() > 4000) {
            imgBlob = att.copyBlob();
            break;
          }
        }

        // 2. Extract first product URL if present
        const urlMatch = /https?:\/\/[^\s<>")]+/i.exec(plainBody + ' ' + subject);
        const productUrl = urlMatch ? urlMatch[0] : '';
        let pageSnippet = '';
        if (!imgBlob && productUrl) {
          try {
            const pageResp = UrlFetchApp.fetch(productUrl, { muteHttpExceptions: true, followRedirects: true });
            const html = pageResp.getContentText().slice(0, 40000);
            const ogTitle = /property=["']og:title["'][^>]*content=["']([^"']+)["']/i.exec(html);
            const ogDesc = /property=["']og:description["'][^>]*content=["']([^"']+)["']/i.exec(html);
            const ogImg = /property=["']og:image["'][^>]*content=["']([^"']+)["']/i.exec(html);
            pageSnippet = [ogTitle ? ogTitle[1] : '', ogDesc ? ogDesc[1] : ''].filter(Boolean).join(' — ');
            if (ogImg && ogImg[1] && ogImg[1].indexOf('http') === 0) {
              const imgResp = UrlFetchApp.fetch(ogImg[1], { muteHttpExceptions: true });
              if (imgResp.getResponseCode() === 200) {
                imgBlob = imgResp.getBlob();
              }
            }
          } catch (e) {}
        }

        const item = buildClosetItemWithGemini_(apiKey, {
          id: itemId,
          owner: owner,
          subject: subject,
          bodyText: plainBody,
          productUrl: productUrl,
          pageSnippet: pageSnippet,
          imgBlob: imgBlob
        });

        if (item) {
          feed.items.unshift(item);
          existingIds[item.id] = true;
          newItems.push(item);

          try {
            msg.reply(
              '✓ Added "' + item.name + '" (' + item.color + ', ' + item.designer + ') to ' +
                (owner === 'briar' ? "Briar's" : "Robbie's") + ' Virtual Closet!\n' + APP_BASE_URL +
                (owner === 'briar' ? '?owner=briar&view=closet' : '?view=closet')
            );
          } catch (e) {}
        }
      }

      thread.addLabel(addedLabel);
      thread.markRead();
    }

    if (newItems.length > 0) {
      feed.updatedAt = new Date().toISOString();
      feedFile.setContent(JSON.stringify(feed));
      console.log('Added ' + newItems.length + ' emailed item(s) to Virtual Closet feed.');
    }
  } finally {
    lock.releaseLock();
  }
}

function buildClosetItemWithGemini_(apiKey, ctx) {
  const parts = [];
  if (ctx.imgBlob) {
    const mime = ctx.imgBlob.getContentType() || 'image/jpeg';
    parts.push({
      inlineData: {
        mimeType: mime,
        data: Utilities.base64Encode(ctx.imgBlob.getBytes())
      }
    });
  }
  parts.push({
    text:
      'Extract structured clothing item metadata for ' + (ctx.owner === 'briar' ? 'Briar (womenswear)' : 'Robbie (menswear, typically Medium / 32x32 slim fit)') + '.\n' +
      'Subject: ' + ctx.subject + '\n' +
      (ctx.productUrl ? 'Product URL: ' + ctx.productUrl + '\n' : '') +
      (ctx.pageSnippet ? 'Page Info: ' + ctx.pageSnippet + '\n' : '') +
      'Email Text:\n' + ctx.bodyText.slice(0, 1800) + '\n\n' +
      'Return ONLY valid JSON: {"name":"...","category":"Tops|Sweaters & Knits|Outerwear|Tailoring & Formal|Bottoms|Dresses & One-Pieces|Shoes|Accessories","subcategory":"...","color":"...","colorFamily":"...","colorHex":"#RRGGBB","pattern":"Solid|Stripe|Tartan|Plaid / Check|Heathered / Donegal|Herringbone|Waffle / Textured|Micro-Print|Graphic|Colorblock","designer":"...","size":"...","material":"...","fitNote":"..."}'
  });

  const metaUrl = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=' + encodeURIComponent(apiKey);
  const metaResp = UrlFetchApp.fetch(metaUrl, {
    method: 'post',
    contentType: 'application/json',
    muteHttpExceptions: true,
    payload: JSON.stringify({
      contents: [{ role: 'user', parts: parts }],
      generationConfig: { temperature: 0.1, responseMimeType: 'application/json' }
    })
  });

  let meta = { name: ctx.subject || 'Emailed Wardrobe Item', category: 'Tops', subcategory: 'Shirt', color: 'Navy', colorHex: '#3b4a62', pattern: 'Solid', designer: 'Unknown', size: ctx.owner === 'briar' ? 'S' : 'M', material: 'Unknown' };
  if (metaResp.getResponseCode() === 200) {
    try {
      const j = JSON.parse(metaResp.getContentText());
      const txt = j.candidates[0].content.parts[0].text;
      meta = Object.assign(meta, JSON.parse(txt));
    } catch (e) {}
  }

  // Generate clean #FFFFFF studio flat-lay via gemini-3.1-flash-image
  let flatLayDataUrl = '';
  const imgParts = [];
  if (ctx.imgBlob) {
    imgParts.push({
      inlineData: {
        mimeType: ctx.imgBlob.getContentType() || 'image/jpeg',
        data: Utilities.base64Encode(ctx.imgBlob.getBytes())
      }
    });
  }
  imgParts.push({
    text:
      'Overhead studio e-commerce flat-lay product photograph on a pure solid #FFFFFF white background (1:1 square). ' +
      'Show ONLY the ' + (meta.designer && meta.designer !== 'Unknown' ? meta.designer + ' ' : '') + meta.name +
      ' (' + meta.color + ', ' + meta.subcategory + '), laid flat, full-length, wrinkle-free, and neatly pressed on pure #FFFFFF white. No person, no mannequin, no text.'
  });

  const imgUrl = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-image:generateContent?key=' + encodeURIComponent(apiKey);
  const imgResp = UrlFetchApp.fetch(imgUrl, {
    method: 'post',
    contentType: 'application/json',
    muteHttpExceptions: true,
    payload: JSON.stringify({
      contents: [{ role: 'user', parts: imgParts }],
      generationConfig: { responseModalities: ['IMAGE', 'TEXT'], imageConfig: { aspectRatio: '1:1' } }
    })
  });

  if (imgResp.getResponseCode() === 200) {
    try {
      const ij = JSON.parse(imgResp.getContentText());
      const cParts = ij.candidates[0].content.parts || [];
      for (const cp of cParts) {
        if (cp.inlineData && cp.inlineData.data) {
          flatLayDataUrl = 'data:' + (cp.inlineData.mimeType || 'image/jpeg') + ';base64,' + cp.inlineData.data;
          break;
        }
      }
    } catch (e) {}
  }

  const nowIso = new Date().toISOString();
  return {
    id: ctx.id,
    owner: ctx.owner,
    name: meta.name || 'Emailed Wardrobe Item',
    category: meta.category || 'Tops',
    subcategory: meta.subcategory || 'Shirt',
    color: meta.color || 'Navy',
    colorFamily: meta.colorFamily || meta.color || 'Navy',
    colorHex: meta.colorHex || '#3b4a62',
    pattern: meta.pattern || 'Solid',
    designer: meta.designer || 'Unknown',
    size: meta.size || (ctx.owner === 'briar' ? 'S' : 'M'),
    material: meta.material || 'Unknown',
    fitNote: meta.fitNote || undefined,
    notes: ctx.productUrl ? 'Emailed link: ' + ctx.productUrl : 'Added via Email-to-Closet',
    flatLayUrl: flatLayDataUrl,
    flatLayMode: flatLayDataUrl ? 'studio-cutout' : 'vector-silhouette',
    source: 'gmail-approved',
    favorite: false,
    createdAt: nowIso,
    updatedAt: nowIso
  };
}

function getOrCreateFeedFile_() {
  const files = DriveApp.getFilesByName(DRIVE_FEED_FILENAME);
  if (files.hasNext()) return files.next();
  return DriveApp.createFile(DRIVE_FEED_FILENAME, JSON.stringify({ version: 1, items: [] }), MimeType.PLAIN_TEXT);
}
