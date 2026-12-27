import fs from 'node:fs';
import path from 'node:path';

const ALLOWED_PERSONS = new Set(['wspolne', 'marek', 'aga', 'ania', 'tymek']);
const ALLOWED_CATEGORIES = new Set([
  'wyjazd',
  'lato',
  'zima',
  'narty',
  'rower',
  'basen',
  'wycieczka_szkolna',
  'spacer',
]);
const ALLOWED_IMAGE_HOSTS = new Set([
  'github.com',
  'user-images.githubusercontent.com',
  'private-user-images.githubusercontent.com',
  'raw.githubusercontent.com',
  'objects.githubusercontent.com',
]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const EXT_BY_MIME = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const REPO_ROOT = process.env.REPO_ROOT || process.cwd();
const CUSTOM_ITEMS_PATH = path.join(REPO_ROOT, 'src', 'data', 'customItems.json');
const DEFAULT_ITEMS_PATH = path.join(REPO_ROOT, 'src', 'data', 'defaultItems.ts');
const ITEMS_DIR = path.join(REPO_ROOT, 'public', 'items');
const PREVIEW_ROOT = process.env.PREVIEW_ROOT || '';
const PREVIEW_BRANCH = process.env.PREVIEW_BRANCH || 'ai-previews';
const ISSUE_NUMBER = (process.env.ISSUE_NUMBER || '0').replace(/[^0-9]/g, '') || '0';
const GITHUB_REPOSITORY = process.env.GITHUB_REPOSITORY || 'C0deH0use/my-bagpack';
const COMMENT_FILE = process.env.COMMENT_FILE || '';
const RUN_URL = (process.env.RUN_URL || '').trim();

const GEMINI_API = 'https://generativelanguage.googleapis.com/v1beta';
const GEMINI_IMAGE_MODEL = process.env.GEMINI_IMAGE_MODEL || 'gemini-3.1-flash-lite-image';

function slugify(value) {
  const cleaned = String(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return cleaned || `custom_${Date.now()}`;
}

function clampQty(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return 1;
  return Math.min(99, Math.max(1, Math.round(n)));
}

function writeOutput(key, value) {
  const outFile = process.env.GITHUB_OUTPUT;
  if (!outFile) return;
  const serialized = String(value).replace(/\r?\n/g, ' ');
  fs.appendFileSync(outFile, `${key}=${serialized}\n`, 'utf8');
}

function writeComment(markdown) {
  if (!COMMENT_FILE) {
    console.log('\n--- COMMENT PREVIEW ---\n' + markdown + '\n-----------------------\n');
    return;
  }
  fs.mkdirSync(path.dirname(COMMENT_FILE), { recursive: true });
  fs.writeFileSync(COMMENT_FILE, markdown, 'utf8');
}

function appendStepSummary(markdown) {
  const summaryFile = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryFile) return;
  fs.appendFileSync(summaryFile, `${markdown.trim()}\n\n`, 'utf8');
}

function assertAuthorized() {
  const allowlistRaw = (process.env.ALLOWED_ITEM_SUBMITTERS || '').trim();
  const actor = (process.env.ISSUE_AUTHOR || '').trim();
  if (!allowlistRaw) return;
  const allowed = new Set(allowlistRaw.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
  if (!allowed.has(actor.toLowerCase())) {
    throw new Error(`Użytkownik "${actor}" nie znajduje się na liście ALLOWED_ITEM_SUBMITTERS.`);
  }
}

function extractJsonBlock(body) {
  const fenceMatch = body.match(/```(?:json)?\s*\r?\n([\s\S]*?)```/i);
  if (fenceMatch) return fenceMatch[1].trim();
  const trimmed = body.trim();
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) return trimmed;
  throw new Error('Nie znaleziono bloku JSON (```json ... ```) w treści Issue.');
}

function extractMarkdownImages(body) {
  const images = [];
  const regex = /!\[([^\]]*)\]\((https:\/\/[^\s)]+)\)/g;
  let match;
  while ((match = regex.exec(body)) !== null) {
    images.push({ alt: match[1].trim(), url: match[2].trim() });
  }
  return images;
}

function sanitizeItem(raw, index) {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.name !== 'string' || !raw.name.trim()) return null;

  const name = raw.name.trim().slice(0, 120);
  const rawId = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `custom-${Date.now()}-${index}`;
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || `custom-${Date.now()}-${index}`;
  const personId =
    typeof raw.personId === 'string' && ALLOWED_PERSONS.has(raw.personId) ? raw.personId : 'wspolne';

  const rawCategories = Array.isArray(raw.categoryIds)
    ? raw.categoryIds.filter((c) => typeof c === 'string' && ALLOWED_CATEGORIES.has(c))
    : [];

  const quantities = {};
  if (raw.quantities && typeof raw.quantities === 'object') {
    for (const [k, v] of Object.entries(raw.quantities)) {
      if (ALLOWED_CATEGORIES.has(k)) {
        quantities[k] = clampQty(v);
      }
    }
  }
  for (const cat of rawCategories) {
    if (!(cat in quantities)) quantities[cat] = 1;
  }

  const categoryIds = Object.keys(quantities);
  const svgKey = typeof raw.svgKey === 'string' ? raw.svgKey.trim().slice(0, 64) : '';
  const emoji = typeof raw.emoji === 'string' && raw.emoji.trim() ? raw.emoji.trim().slice(0, 16) : '📦';

  const item = {
    id,
    personId,
    name,
    svgKey,
    emoji,
    categoryIds,
    quantities,
    packedIn: [],
  };

  if (typeof raw.aiImage === 'string' && raw.aiImage.trim()) {
    item.aiImage = raw.aiImage.trim();
  }

  return item;
}

function safeWriteFile(dir, fileName, buffer) {
  fs.mkdirSync(dir, { recursive: true });
  const targetPath = path.join(dir, fileName);
  if (!path.resolve(targetPath).startsWith(path.resolve(dir) + path.sep)) {
    throw new Error('Nieprawidłowa ścieżka pliku obrazka.');
  }
  fs.writeFileSync(targetPath, buffer);
  return targetPath;
}

function saveBufferToItemsDir(buffer, baseName, ext) {
  const fileName = `${slugify(baseName)}.${ext}`;
  safeWriteFile(ITEMS_DIR, fileName, buffer);
  return `/items/${fileName}`;
}

function decodeDataUrl(dataUrl, itemName) {
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) {
    throw new Error(`Nieobsługiwany format data URL dla rzeczy "${itemName}".`);
  }
  const mime = match[1].toLowerCase();
  const ext = EXT_BY_MIME[mime];
  const base64 = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(base64, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    throw new Error(`Obrazek dla "${itemName}" jest pusty lub przekracza 5 MB.`);
  }
  return { buffer, ext };
}

async function fetchGitHubImageBuffer(urlStr, itemName) {
  let parsed;
  try {
    parsed = new URL(urlStr);
  } catch {
    throw new Error(`Nieprawidłowy URL obrazka: ${urlStr}`);
  }
  if (parsed.protocol !== 'https:' || !ALLOWED_IMAGE_HOSTS.has(parsed.hostname)) {
    throw new Error(`Pominięto obrazek z nieobsługiwanego hosta: ${parsed.hostname}`);
  }

  // Nie wysyłamy GITHUB_TOKEN poza hosty GitHub (podpisany redirect S3 odrzuca nagłówek Authorization)
  let res = await fetch(urlStr, { redirect: 'follow' });
  if (
    !res.ok &&
    process.env.GITHUB_TOKEN &&
    (parsed.hostname === 'github.com' || parsed.hostname === 'raw.githubusercontent.com')
  ) {
    const manualRes = await fetch(urlStr, {
      redirect: 'manual',
      headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` },
    });
    const loc = manualRes.headers.get('location');
    if (loc && manualRes.status >= 300 && manualRes.status < 400) {
      res = await fetch(loc, { redirect: 'follow' });
    } else {
      res = manualRes;
    }
  }
  if (!res.ok) {
    throw new Error(`Nie udało się pobrać obrazka (HTTP ${res.status}): ${urlStr}`);
  }

  const contentType = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const ext = EXT_BY_MIME[contentType];
  if (!ext) {
    throw new Error(`Nieobsługiwany typ pliku obrazka: ${contentType || 'nieznany'}`);
  }

  const arrayBuffer = await res.arrayBuffer();
  if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_IMAGE_BYTES) {
    throw new Error(`Obrazek dla "${itemName}" jest pusty lub przekracza 5 MB.`);
  }
  return { buffer: Buffer.from(arrayBuffer), ext };
}

function matchAttachedImage(item, attachedImages, totalItems, usedIndices) {
  const lowerName = item.name.toLowerCase();
  const lowerId = item.id.toLowerCase();

  const exactIdx = attachedImages.findIndex((img, idx) => {
    if (usedIndices.has(idx)) return false;
    const alt = img.alt.toLowerCase();
    return alt === lowerId || alt === lowerName || alt.includes(lowerId) || alt.includes(lowerName);
  });
  if (exactIdx !== -1) {
    usedIndices.add(exactIdx);
    return attachedImages[exactIdx];
  }

  if (totalItems === 1 && attachedImages.length === 1 && !usedIndices.has(0)) {
    usedIndices.add(0);
    return attachedImages[0];
  }

  return null;
}

/* ---------- Gemini API (opcjonalne, wymaga GEMINI_API_KEY) ---------- */

async function geminiFetch(model, body) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) throw new Error('Brak GEMINI_API_KEY');

  const res = await fetch(`${GEMINI_API}/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: {
      'x-goog-api-key': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Gemini HTTP ${res.status}`);
  }
  return data;
}

function buildImagePrompt(itemName, feedbackHistory) {
  const parts = [
    `A single packing item: "${itemName}" (Polish name if not English),`,
    'shown completely unfolded and laid out flat in full front-facing view (never folded, stacked, or rolled up),',
    'in a charming 2D cartoon cel-shaded animation series style (aesthetic of Bluey and Gravity Falls).',
    'Bold clean dark ink outlines, smooth flat cel-shading with crisp highlights,',
    'centered composition isolated on a pure flat solid white background (#ffffff) with a soft subtle grey drop shadow underneath.',
    'Square 1:1 composition, empty item with no human hands or person, no text, no labels, no watermark, no extra objects.',
  ];
  if (feedbackHistory.length > 0) {
    parts.push(`User adjustments (highest priority, follow strictly): ${feedbackHistory.join('; ')}.`);
  }
  return parts.join(' ');
}

async function generateGeminiImage(itemName, feedbackHistory) {
  const prompt = buildImagePrompt(itemName, feedbackHistory);
  const data = await geminiFetch(GEMINI_IMAGE_MODEL, {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
  });

  const imgPart = (data.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData?.data);
  if (!imgPart) {
    throw new Error(`Gemini nie zwrócił obrazka dla "${itemName}".`);
  }

  const mime = (imgPart.inlineData.mimeType || 'image/png').toLowerCase();
  const ext = EXT_BY_MIME[mime] || 'png';
  const buffer = Buffer.from(imgPart.inlineData.data, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    throw new Error(`Wygenerowany obrazek dla "${itemName}" jest pusty lub przekracza 5 MB.`);
  }
  return { buffer, ext, prompt };
}

/* ---------- Stan podglądów (branch ai-previews) ---------- */

function getIssuePreviewDir() {
  if (!PREVIEW_ROOT) {
    throw new Error('Brak zmiennej PREVIEW_ROOT.');
  }
  return path.join(PREVIEW_ROOT, `issue-${ISSUE_NUMBER}`);
}

function getPreviewStatePath() {
  return path.join(getIssuePreviewDir(), 'state.json');
}

function loadPreviewState() {
  const statePath = getPreviewStatePath();
  if (!fs.existsSync(statePath)) return null;
  return JSON.parse(fs.readFileSync(statePath, 'utf8'));
}

function savePreviewState(state) {
  const dir = getIssuePreviewDir();
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(getPreviewStatePath(), JSON.stringify(state, null, 2) + '\n', 'utf8');
}

function buildPreviewUrl(fileName) {
  return `https://github.com/${GITHUB_REPOSITORY}/blob/${PREVIEW_BRANCH}/issue-${ISSUE_NUMBER}/${fileName}?raw=true`;
}

function buildRepoPublicImageUrl(aiImagePath) {
  return `https://raw.githubusercontent.com/${GITHUB_REPOSITORY}/main/public${aiImagePath}`;
}

function formatPreviewComment(state, regeneratedIds, warnings = []) {
  const heading =
    state.mode === 'update'
      ? '### ✏️ Podgląd aktualizacji (UPDATE) do zatwierdzenia'
      : '### 👀 Podgląd zmian (CREATE) do zatwierdzenia';
  const lines = [
    heading,
    '',
    'Sprawdź propozycję poniżej — **nic nie zostało jeszcze zmienione w `main`** ani opublikowane na GitHub Pages.',
    '',
  ];

  for (const item of state.items) {
    const pending = state.pending?.[item.id];
    const isUpdated = regeneratedIds.includes(item.id);
    if (pending?.file) {
      const badge = isUpdated ? ` *(wersja v${pending.version})*` : ` *(v${pending.version})*`;
      lines.push(`#### ${item.emoji || '📦'} ${item.name}${badge}`);
      lines.push('');
      lines.push(`![${item.name}](${buildPreviewUrl(pending.file)})`);
      lines.push('');
      if (pending.feedbackHistory?.length > 0) {
        lines.push(`> Uwagi uwzględnione: ${pending.feedbackHistory.map((f) => `„${f}”`).join(', ')}`);
        lines.push('');
      }
      if (pending.lastPrompt) {
        lines.push(`<details><summary>Prompt użyty do generowania</summary>\n\n\`${pending.lastPrompt}\`\n</details>`);
        lines.push('');
      }
    } else if (item.aiImage && item.aiImage.startsWith('/items/')) {
      lines.push(`#### ${item.emoji || '📦'} ${item.name} *(wybrana grafika z katalogu)*`);
      lines.push('');
      lines.push(`![${item.name}](${buildRepoPublicImageUrl(item.aiImage)})`);
      lines.push('');
      lines.push(`> Plik: \`${item.aiImage}\` — osoba: \`${item.personId}\`, kategorie: ${item.categoryIds.map((c) => `\`${c}\``).join(', ') || 'brak'}`);
      lines.push('');
    } else {
      lines.push(`#### ${item.emoji || '📦'} ${item.name} *(bez nowej grafiki)*`);
      lines.push('');
      lines.push(`> Osoba: \`${item.personId}\`, kategorie: ${item.categoryIds.map((c) => `\`${c}\``).join(', ') || 'brak'}`);
      lines.push('');
    }
  }

  if (warnings.length > 0) {
    lines.push('⚠️ **Uwagi:**');
    for (const w of warnings) lines.push(`- ${w}`);
    lines.push('');
  }

  lines.push('---');
  if (RUN_URL) {
    lines.push(`**Zatwierdzenie:** [Otwórz ten run w GitHub Actions](${RUN_URL}) → **Review deployments** → **Approve and deploy** *(lub **Reject**, aby odrzucić)*.`);
  } else {
    lines.push('**Zatwierdzenie:** otwórz ten run w GitHub Actions → **Review deployments** → **Approve and deploy** *(lub **Reject**, aby odrzucić)*.');
  }
  lines.push('');
  lines.push('**Lub odpowiedz w komentarzu pod tym Issue, zanim klikniesz Approve:**');
  lines.push('- *dowolny opis poprawki* (np. `zielone spodnie dresowe, widok z przodu`) — generuje nową grafikę AI i nowy przycisk Approve');
  lines.push('- *wklej własne zdjęcie* — podmienia podgląd na Twoje zdjęcie');
  lines.push('- `/bez-obrazka` — przygotowuje podgląd bez grafiki AI (z emoji / SVG)');
  lines.push('- *zamknij to Issue* — anuluje zmiany bez modyfikowania `main`');

  return lines.join('\n');
}

/* ---------- Zapis / usuwanie w src/data/customItems.json ---------- */

function loadCustomItemsJson() {
  if (!fs.existsSync(CUSTOM_ITEMS_PATH)) return [];
  const rawExisting = JSON.parse(fs.readFileSync(CUSTOM_ITEMS_PATH, 'utf8'));
  return Array.isArray(rawExisting) ? rawExisting : [];
}

function collectReferencedImages(customList) {
  const refs = new Set();
  for (const item of customList) {
    if (typeof item?.aiImage === 'string' && item.aiImage.startsWith('/items/')) {
      refs.add(item.aiImage);
    }
  }
  if (fs.existsSync(DEFAULT_ITEMS_PATH)) {
    const src = fs.readFileSync(DEFAULT_ITEMS_PATH, 'utf8');
    const regex = /\/items\/[a-zA-Z0-9._-]+/g;
    let match;
    while ((match = regex.exec(src)) !== null) {
      refs.add(match[0]);
    }
  }
  return refs;
}

function formatDeletePreviewComment(matchedItems, missingIds, sharedImages = new Set()) {
  const lines = [
    '### 🗑️ Podgląd trwałego usunięcia do akceptacji',
    '',
    'Sprawdź listę poniżej — **nic nie zostało jeszcze usunięte z `main`** ani z GitHub Pages.',
    '',
  ];

  if (matchedItems.length > 0) {
    for (const item of matchedItems) {
      lines.push(`#### ${item.emoji || '📦'} ${item.name} (\`${item.id}\`)`);
      lines.push('');
      if (item.aiImage && item.aiImage.startsWith('/items/')) {
        lines.push(`![${item.name}](${buildRepoPublicImageUrl(item.aiImage)})`);
        lines.push('');
        if (sharedImages.has(item.aiImage)) {
          lines.push(`> Grafika \`${item.aiImage}\` **zostanie zachowana** (używana także przez inne rzeczy).`);
        } else {
          lines.push(`> Plik grafiki \`public${item.aiImage}\` **również zostanie usunięty**.`);
        }
        lines.push('');
      }
      lines.push(`> Osoba: \`${item.personId}\`, kategorie: ${(item.categoryIds || []).map((c) => `\`${c}\``).join(', ') || 'brak'}`);
      lines.push('');
    }
  } else {
    lines.push('ℹ️ Żadne ze wskazanych ID nie znajduje się obecnie w `src/data/customItems.json`.');
    lines.push('');
  }

  if (missingIds.length > 0) {
    lines.push(`⚠️ **Nie znaleziono w repozytorium (już usunięte):** ${missingIds.map((id) => `\`${id}\``).join(', ')}`);
    lines.push('');
  }

  lines.push('---');
  if (RUN_URL) {
    lines.push(`**Zatwierdzenie:** [Otwórz ten run w GitHub Actions](${RUN_URL}) → **Review deployments** → **Approve and deploy** *(lub **Reject**, aby odrzucić)*.`);
  } else {
    lines.push('**Zatwierdzenie:** otwórz ten run w GitHub Actions → **Review deployments** → **Approve and deploy** *(lub **Reject**, aby odrzucić)*.');
  }
  lines.push('- *zamknij to Issue* — anuluje usuwanie bez zmian w `main`');

  return lines.join('\n');
}

function cleanupUnusedImages(candidatePaths, remainingCustomList) {
  const stillReferenced = collectReferencedImages(remainingCustomList);
  const imagesDeleted = [];
  const imagesKept = [];

  for (const imgPath of new Set(candidatePaths)) {
    if (typeof imgPath !== 'string' || !imgPath.startsWith('/items/')) continue;
    if (stillReferenced.has(imgPath)) {
      imagesKept.push(imgPath);
      continue;
    }
    const relName = imgPath.slice('/items/'.length);
    if (!relName || relName.includes('/') || relName.includes('..')) continue;
    const targetPath = path.join(ITEMS_DIR, relName);
    if (!path.resolve(targetPath).startsWith(path.resolve(ITEMS_DIR) + path.sep)) continue;
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
      imagesDeleted.push(imgPath);
    }
  }

  return { imagesDeleted, imagesKept };
}

function deleteItemsFromRepo(ids) {
  const idSet = new Set(ids);
  const existing = loadCustomItemsJson();
  const deletedItems = [];
  const remaining = [];

  for (const item of existing) {
    if (idSet.has(item?.id)) {
      deletedItems.push(item);
    } else {
      remaining.push(item);
    }
  }

  const deletedIdSet = new Set(deletedItems.map((i) => i.id));
  const missingIds = ids.filter((id) => !deletedIdSet.has(id));

  if (deletedItems.length > 0) {
    fs.mkdirSync(path.dirname(CUSTOM_ITEMS_PATH), { recursive: true });
    fs.writeFileSync(CUSTOM_ITEMS_PATH, JSON.stringify(remaining, null, 2) + '\n', 'utf8');
  }

  const { imagesDeleted, imagesKept } = cleanupUnusedImages(
    deletedItems.map((i) => i.aiImage).filter(Boolean),
    remaining,
  );

  return { deletedItems, missingIds, imagesDeleted, imagesKept };
}

function mergeIntoCustomItemsJson(items) {
  const existing = loadCustomItemsJson();

  const byId = new Map(existing.map((i) => [i.id, i]));
  let added = 0;
  let updated = 0;

  for (const item of items) {
    const prev = byId.get(item.id);
    if (!prev) {
      byId.set(item.id, item);
      added++;
    } else if (JSON.stringify(prev) !== JSON.stringify(item)) {
      byId.set(item.id, item);
      updated++;
    }
  }

  const nextList = [...byId.values()].sort((a, b) => String(a.name).localeCompare(String(b.name), 'pl'));
  if (added > 0 || updated > 0) {
    fs.mkdirSync(path.dirname(CUSTOM_ITEMS_PATH), { recursive: true });
    fs.writeFileSync(CUSTOM_ITEMS_PATH, JSON.stringify(nextList, null, 2) + '\n', 'utf8');
  }

  return { added, updated };
}

function finalizeCommit(items, imagesSaved, extraNote = '', cleanupPreview = false) {
  const { added, updated } = mergeIntoCustomItemsJson(items);
  const changed = added > 0 || updated > 0 || imagesSaved > 0;
  const summary = `Dodano: ${added}, zaktualizowano: ${updated}, zapisano grafik: ${imagesSaved}`;

  const commentLines = [];
  if (changed) {
    commentLines.push(`✅ Zapisano w repozytorium (\`src/data/customItems.json\`). ${summary}. Uruchomiono ponowne budowanie GitHub Pages.`);
  } else {
    commentLines.push('ℹ️ Brak nowych zmian — wszystkie wskazane rzeczy były już zapisane w `src/data/customItems.json`.');
  }
  if (extraNote) {
    commentLines.push('', extraNote);
  }
  writeComment(commentLines.join('\n'));
  appendStepSummary([
    '### Wynik zapisu',
    `- **Status:** ${changed ? '✅ zapisano zmiany w `main`' : 'ℹ️ brak nowych zmian'}`,
    `- **Podsumowanie:** ${summary}`,
    extraNote ? `- **Uwaga:** ${extraNote.replace(/\n+/g, ' ')}` : '',
  ].filter(Boolean).join('\n'));

  writeOutput('outcome', 'committed');
  writeOutput('changed', changed ? 'true' : 'false');
  writeOutput('cleanup_preview', cleanupPreview ? 'true' : 'false');
  writeOutput('summary', summary);
  console.log(summary);
}

/* ---------- Komendy w komentarzu ---------- */

function parseCommentIntent(commentBody) {
  const textWithoutImages = commentBody.replace(/!\[[^\]]*\]\([^)]+\)/g, '').trim();
  const normalized = textWithoutImages.toLowerCase().replace(/\s+/g, ' ').replace(/[.!]+$/, '');

  if (['/ok', 'ok', '/akceptuj', 'akceptuj', 'akceptuję', 'akceptuje', '/approve', 'approve', 'zatwierdzam', 'lgtm', 'tak'].includes(normalized)) {
    return { kind: 'approve', feedback: '' };
  }
  if (['/bez-obrazka', '/bezobrazka', '/skip', 'skip', '/pomiń', '/pomin'].includes(normalized)) {
    return { kind: 'skip', feedback: '' };
  }

  const regenMatch = textWithoutImages.match(/^\/(?:regen|nowy|popraw|zmien|zmień)\b\s*([\s\S]*)$/i);
  if (regenMatch) {
    return { kind: 'regenerate', feedback: regenMatch[1].trim() };
  }

  return { kind: 'regenerate', feedback: textWithoutImages };
}

function selectTargetPendingIds(state, feedback) {
  const allIds = state.items.map((item) => item.id);
  if (allIds.length <= 1 || !feedback) return allIds;

  const lowerFeedback = feedback.toLowerCase();
  const matched = state.items
    .filter((item) => lowerFeedback.includes(item.name.toLowerCase()))
    .map((item) => item.id);

  return matched.length > 0 ? matched : allIds;
}

/* ---------- Tryb: opened ---------- */

async function handleIssueOpened() {
  const body = process.env.ISSUE_BODY || '';
  if (!body.trim()) throw new Error('Treść Issue jest pusta.');

  const jsonText = extractJsonBlock(body);
  const parsed = JSON.parse(jsonText);

  if (!PREVIEW_ROOT) {
    throw new Error('Brak zmiennej PREVIEW_ROOT — nie mogę przygotować podglądu do akceptacji.');
  }

  // Rozpoznaj operację REST: CREATE / UPDATE / DELETE (plus wsteczna kompatybilność)
  const rawOperation =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed) && typeof parsed.operation === 'string'
      ? parsed.operation.trim().toUpperCase()
      : parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.action === 'delete'
        ? 'DELETE'
        : 'CREATE';

  // Tryb DELETE: { "operation": "DELETE", "ids": ["custom-..."] }
  if (rawOperation === 'DELETE') {
    const rawIds = Array.isArray(parsed.ids) ? parsed.ids : [];
    const deleteIds = [
      ...new Set(
        rawIds
          .filter((id) => typeof id === 'string')
          .map((id) => id.trim().replace(/[^a-zA-Z0-9_-]/g, ''))
          .filter(Boolean),
      ),
    ];
    if (deleteIds.length === 0) {
      throw new Error('Żądanie DELETE nie zawiera żadnych poprawnych ID (`ids`).');
    }

    const existing = loadCustomItemsJson();
    const byId = new Map(existing.map((i) => [i.id, i]));
    const matchedItems = deleteIds.map((id) => byId.get(id)).filter(Boolean);
    const missingIds = deleteIds.filter((id) => !byId.has(id));
    const remaining = existing.filter((i) => !deleteIds.includes(i.id));
    const sharedImages = collectReferencedImages(remaining);

    const state = {
      version: 1,
      mode: 'delete',
      issueNumber: Number(ISSUE_NUMBER),
      deleteIds,
      items: matchedItems,
      missingIds,
    };

    savePreviewState(state);
    const deleteComment = formatDeletePreviewComment(matchedItems, missingIds, sharedImages);
    writeComment(deleteComment);
    appendStepSummary(deleteComment);
    writeOutput('outcome', 'preview');
    writeOutput('needs_approval', matchedItems.length > 0 ? 'true' : 'false');
    writeOutput('changed', 'false');
    writeOutput('cleanup_preview', 'false');
    writeOutput('summary', `Podgląd usunięcia ${matchedItems.length} rzeczy oczekuje na Approve`);
    console.log(`Podgląd usunięcia ${matchedItems.length} rzeczy oczekuje na Approve.`);
    return;
  }

  // Tryb UPDATE: { "operation": "UPDATE", "updates": [{ "id": "...", "item": {...}, "generateAiImage": true }] }
  // (obsługuje też pojedyncze { "operation": "UPDATE", "id": "...", "item": {...}, "generateAiImage": true })
  if (rawOperation === 'UPDATE') {
    const rawUpdates = Array.isArray(parsed.updates)
      ? parsed.updates
      : parsed.id && parsed.item
        ? [{ id: parsed.id, item: parsed.item, generateAiImage: parsed.generateAiImage }]
        : [];
    if (rawUpdates.length === 0) {
      throw new Error('Żądanie UPDATE nie zawiera żadnych pozycji (`updates`).');
    }

    const existing = loadCustomItemsJson();
    const existingById = new Map(existing.map((i) => [i.id, i]));
    const previewDir = getIssuePreviewDir();
    const state = {
      version: 1,
      mode: 'update',
      issueNumber: Number(ISSUE_NUMBER),
      items: [],
      previousImagesById: {},
      pending: {},
    };
    const attachedImages = extractMarkdownImages(body);
    const usedImageIndices = new Set();
    const itemsNeedingAi = [];
    const promptById = new Map();
    const fallbackUpdatePrompt = typeof parsed.imagePrompt === 'string' ? parsed.imagePrompt.trim() : '';
    const warnings = [];
    const generatedIds = [];

    rawUpdates.forEach((entry, idx) => {
      const targetId =
        typeof entry?.id === 'string' ? entry.id.trim().replace(/[^a-zA-Z0-9_-]/g, '') : '';
      if (!targetId) return;
      const prevItem = existingById.get(targetId);
      if (!prevItem) {
        warnings.push(`Nie znaleziono pozycji o ID \`${targetId}\` w \`src/data/customItems.json\` — pominięto.`);
        return;
      }
      if (prevItem.aiImage) {
        state.previousImagesById[targetId] = prevItem.aiImage;
      }

      const rawItem = entry.item && typeof entry.item === 'object' ? entry.item : {};
      const entryPrompt =
        typeof entry?.imagePrompt === 'string'
          ? entry.imagePrompt.trim()
          : typeof rawItem?.imagePrompt === 'string'
            ? rawItem.imagePrompt.trim()
            : fallbackUpdatePrompt;
      if (entryPrompt) {
        promptById.set(targetId, entryPrompt.slice(0, 400));
      }

      const mergedRaw = {
        ...prevItem,
        ...rawItem,
        id: targetId,
      };
      const sanitized = sanitizeItem(mergedRaw, idx);
      if (!sanitized) return;

      const forceGenerate = entry.generateAiImage === true;
      state.items.push(sanitized);

      if (forceGenerate) {
        delete sanitized.aiImage;
        itemsNeedingAi.push(sanitized);
        return;
      }

      if (sanitized.aiImage && sanitized.aiImage.startsWith('/items/')) {
        return;
      }

      if (!sanitized.aiImage) {
        itemsNeedingAi.push(sanitized);
      }
    });

    if (state.items.length === 0) {
      throw new Error(`Brak pasujących pozycji do aktualizacji (UPDATE). ${warnings.join(' ')}`.trim());
    }

    // Obsługa załączonych obrazków (data URL / https / markdown) w UPDATE
    for (const item of [...state.items]) {
      const aiIdx = itemsNeedingAi.findIndex((x) => x.id === item.id);
      if (item.aiImage && item.aiImage.startsWith('data:image/')) {
        const { buffer, ext } = decodeDataUrl(item.aiImage, item.name);
        const fileName = `${slugify(`${item.name}_${item.id}`)}_v1.${ext}`;
        safeWriteFile(previewDir, fileName, buffer);
        state.pending[item.id] = { file: fileName, ext, version: 1, feedbackHistory: [], lastPrompt: 'Załączono obrazek data URL w UPDATE.' };
        delete item.aiImage;
        generatedIds.push(item.id);
        if (aiIdx !== -1) itemsNeedingAi.splice(aiIdx, 1);
        continue;
      }
      if (item.aiImage && item.aiImage.startsWith('https://')) {
        const { buffer, ext } = await fetchGitHubImageBuffer(item.aiImage, item.name);
        const fileName = `${slugify(`${item.name}_${item.id}`)}_v1.${ext}`;
        safeWriteFile(previewDir, fileName, buffer);
        state.pending[item.id] = { file: fileName, ext, version: 1, feedbackHistory: [], lastPrompt: 'Pobrano obrazek z URL w UPDATE.' };
        delete item.aiImage;
        generatedIds.push(item.id);
        if (aiIdx !== -1) itemsNeedingAi.splice(aiIdx, 1);
        continue;
      }
      const matched = matchAttachedImage(item, attachedImages, state.items.length, usedImageIndices);
      if (matched) {
        const { buffer, ext } = await fetchGitHubImageBuffer(matched.url, item.name);
        const fileName = `${slugify(`${item.name}_${item.id}`)}_v1.${ext}`;
        safeWriteFile(previewDir, fileName, buffer);
        state.pending[item.id] = { file: fileName, ext, version: 1, feedbackHistory: [], lastPrompt: 'Załączono własne zdjęcie w UPDATE.' };
        delete item.aiImage;
        generatedIds.push(item.id);
        if (aiIdx !== -1) itemsNeedingAi.splice(aiIdx, 1);
      }
    }

    const hasGeminiKey = Boolean((process.env.GEMINI_API_KEY || '').trim());
    if (itemsNeedingAi.length > 0) {
      if (!hasGeminiKey) {
        warnings.push('Nie ustawiono sekretu `GEMINI_API_KEY` — nie wygenerowano nowych grafik AI.');
        // zachowaj poprzednie grafiki jako domyślne
        for (const item of itemsNeedingAi) {
          if (state.previousImagesById[item.id]) item.aiImage = state.previousImagesById[item.id];
        }
      } else {
        for (const item of itemsNeedingAi) {
          const initialFeedback = promptById.has(item.id) ? [promptById.get(item.id)] : [];
          try {
            const { buffer, ext, prompt } = await generateGeminiImage(item.name, initialFeedback);
            const fileName = `${slugify(`${item.name}_${item.id}`)}_v1.${ext}`;
            safeWriteFile(previewDir, fileName, buffer);
            state.pending[item.id] = { file: fileName, ext, version: 1, feedbackHistory: initialFeedback, lastPrompt: prompt };
            generatedIds.push(item.id);
          } catch (err) {
            warnings.push(`Nie udało się wygenerować grafiki dla „${item.name}”: ${err.message}`);
            if (state.previousImagesById[item.id]) item.aiImage = state.previousImagesById[item.id];
          }
        }
      }
    }

    savePreviewState(state);
    const previewComment = formatPreviewComment(state, generatedIds, warnings);
    writeComment(previewComment);
    appendStepSummary([
      previewComment,
      itemsNeedingAi.length > 0 ? `\n*Model obrazków:* \`${GEMINI_IMAGE_MODEL}\`` : '',
    ].filter(Boolean).join('\n'));
    writeOutput('outcome', 'preview');
    writeOutput('needs_approval', 'true');
    writeOutput('changed', 'false');
    writeOutput('cleanup_preview', 'false');
    writeOutput('summary', `Podgląd aktualizacji (UPDATE) ${state.items.length} rzeczy oczekuje na Approve`);
    console.log(`Podgląd aktualizacji (UPDATE) ${state.items.length} rzeczy oczekuje na Approve.`);
    return;
  }

  // Tryb CREATE: { "operation": "CREATE", "items": [...] } (lub starsza tablica [...])
  const rawList = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.items)
      ? parsed.items
      : [parsed];
  const incoming = rawList.map((entry, idx) => sanitizeItem(entry, idx)).filter(Boolean);
  if (incoming.length === 0) throw new Error('Brak poprawnych przedmiotów do zapisania.');

  const createPromptById = new Map();
  const fallbackCreatePrompt =
    !Array.isArray(parsed) && typeof parsed?.imagePrompt === 'string'
      ? parsed.imagePrompt.trim()
      : '';
  rawList.forEach((entry, idx) => {
    const sanitized = sanitizeItem(entry, idx);
    if (!sanitized) return;
    const itemPrompt =
      typeof entry?.imagePrompt === 'string' ? entry.imagePrompt.trim() : fallbackCreatePrompt;
    if (itemPrompt) {
      createPromptById.set(sanitized.id, itemPrompt.slice(0, 400));
    }
  });

  // Zawsze zapisujemy propozycję najpierw na branchu ai-previews — NIGDY nie dotykamy main bez Approve
  const previewDir = getIssuePreviewDir();
  const state = {
    version: 1,
    mode: 'create',
    issueNumber: Number(ISSUE_NUMBER),
    items: incoming,
    pending: {},
  };
  const attachedImages = extractMarkdownImages(body);
  const usedImageIndices = new Set();
  const itemsNeedingAi = [];
  const warnings = [];
  const generatedIds = [];

  for (const item of incoming) {
    if (item.aiImage && item.aiImage.startsWith('data:image/')) {
      const { buffer, ext } = decodeDataUrl(item.aiImage, item.name);
      const fileName = `${slugify(`${item.name}_${item.id}`)}_v1.${ext}`;
      safeWriteFile(previewDir, fileName, buffer);
      state.pending[item.id] = {
        file: fileName,
        ext,
        version: 1,
        feedbackHistory: [],
        lastPrompt: 'Załączono obrazek data URL z Issue.',
      };
      delete item.aiImage;
      generatedIds.push(item.id);
      continue;
    }

    if (item.aiImage && item.aiImage.startsWith('https://')) {
      const { buffer, ext } = await fetchGitHubImageBuffer(item.aiImage, item.name);
      const fileName = `${slugify(`${item.name}_${item.id}`)}_v1.${ext}`;
      safeWriteFile(previewDir, fileName, buffer);
      state.pending[item.id] = {
        file: fileName,
        ext,
        version: 1,
        feedbackHistory: [],
        lastPrompt: 'Pobrano obrazek z adresu URL w Issue.',
      };
      delete item.aiImage;
      generatedIds.push(item.id);
      continue;
    }

    if (item.aiImage && item.aiImage.startsWith('/items/')) {
      continue;
    }

    // Sprawdź czy użytkownik załączył zdjęcie bezpośrednio w Issue
    const matched = matchAttachedImage(item, attachedImages, incoming.length, usedImageIndices);
    if (matched) {
      const { buffer, ext } = await fetchGitHubImageBuffer(matched.url, item.name);
      const fileName = `${slugify(`${item.name}_${item.id}`)}_v1.${ext}`;
      safeWriteFile(previewDir, fileName, buffer);
      state.pending[item.id] = {
        file: fileName,
        ext,
        version: 1,
        feedbackHistory: [],
        lastPrompt: 'Załączono własne zdjęcie w Issue.',
      };
      delete item.aiImage;
      generatedIds.push(item.id);
      continue;
    }

    delete item.aiImage;
    itemsNeedingAi.push(item);
  }

  const hasGeminiKey = Boolean((process.env.GEMINI_API_KEY || '').trim());
  if (itemsNeedingAi.length > 0) {
    if (!hasGeminiKey) {
      warnings.push('Nie ustawiono sekretu `GEMINI_API_KEY` — nie wygenerowano nowych grafik AI.');
    } else {
      for (const item of itemsNeedingAi) {
        const initialFeedback = createPromptById.has(item.id) ? [createPromptById.get(item.id)] : [];
        try {
          const { buffer, ext, prompt } = await generateGeminiImage(item.name, initialFeedback);
          const fileName = `${slugify(`${item.name}_${item.id}`)}_v1.${ext}`;
          safeWriteFile(previewDir, fileName, buffer);
          state.pending[item.id] = {
            file: fileName,
            ext,
            version: 1,
            feedbackHistory: initialFeedback,
            lastPrompt: prompt,
          };
          generatedIds.push(item.id);
        } catch (err) {
          warnings.push(`Nie udało się wygenerować grafiki dla „${item.name}”: ${err.message}`);
        }
      }
    }
  }

  savePreviewState(state);
  const previewComment = formatPreviewComment(state, generatedIds, warnings);
  writeComment(previewComment);
  appendStepSummary([
    previewComment,
    itemsNeedingAi.length > 0 ? `\n*Model obrazków:* \`${GEMINI_IMAGE_MODEL}\`` : '',
  ].filter(Boolean).join('\n'));
  writeOutput('outcome', 'preview');
  writeOutput('needs_approval', 'true');
  writeOutput('changed', 'false');
  writeOutput('cleanup_preview', 'false');
  writeOutput('summary', `Podgląd dla ${incoming.length} rzeczy oczekuje na Approve`);
  console.log(`Podgląd dla ${incoming.length} rzeczy oczekuje na Approve.`);
}

/* ---------- Tryb: apply (po kliknięciu Approve w GitHub Environment) ---------- */

async function handleApplyApproved() {
  const state = loadPreviewState();
  if (!state || !Array.isArray(state.items)) {
    throw new Error('Brak zapisanego podglądu na branchu ai-previews dla tego Issue.');
  }

  if (state.mode === 'delete') {
    const { deletedItems, missingIds, imagesDeleted, imagesKept } = deleteItemsFromRepo(state.deleteIds || []);
    const changed = deletedItems.length > 0 || imagesDeleted.length > 0;
    const summary = `Usunięto: ${deletedItems.length}, usunięto grafik: ${imagesDeleted.length}`;
    const commentLines = [];
    if (changed) {
      commentLines.push(`✅ Zatwierdzono i trwale usunięto z repozytorium (\`src/data/customItems.json\`). ${summary}. Uruchomiono ponowne budowanie GitHub Pages.`);
      if (deletedItems.length > 0) {
        commentLines.push('', ...deletedItems.map((i) => `- **${i.name}** (\`${i.id}\`)`));
      }
      if (imagesDeleted.length > 0) {
        commentLines.push('', `🗑️ Usunięte pliki grafik: ${imagesDeleted.map((p) => `\`public${p}\``).join(', ')}`);
      }
      if (imagesKept.length > 0) {
        commentLines.push('', `ℹ️ Zachowane współdzielone grafiki: ${imagesKept.map((p) => `\`public${p}\``).join(', ')}`);
      }
    } else {
      commentLines.push('ℹ️ Brak zmian — wskazane rzeczy nie znajdowały się już w `src/data/customItems.json`.');
    }
    if (missingIds.length > 0) {
      commentLines.push('', `Nie znaleziono ID: ${missingIds.map((id) => `\`${id}\``).join(', ')}`);
    }
    writeComment(commentLines.join('\n'));
    appendStepSummary([
      '### Wynik trwałego usunięcia',
      `- **Status:** ${changed ? '✅ usunięto z `main`' : 'ℹ️ brak zmian'}`,
      `- **Podsumowanie:** ${summary}`,
    ].join('\n'));
    writeOutput('outcome', 'committed');
    writeOutput('changed', changed ? 'true' : 'false');
    writeOutput('cleanup_preview', 'true');
    writeOutput('summary', summary);
    console.log(summary);
    return;
  }

  const previewDir = getIssuePreviewDir();
  let imagesSaved = 0;
  const items = state.items.map((i) => ({ ...i }));
  const replacedImages = [];

  for (const item of items) {
    const pending = state.pending?.[item.id];
    if (pending?.file) {
      const srcPath = path.join(previewDir, pending.file);
      if (fs.existsSync(srcPath)) {
        const buffer = fs.readFileSync(srcPath);
        const prevImg = state.previousImagesById?.[item.id];
        item.aiImage = saveBufferToItemsDir(buffer, `${item.name}_${item.id}`, pending.ext || 'png');
        imagesSaved++;
        if (prevImg && prevImg !== item.aiImage) {
          replacedImages.push(prevImg);
        }
      }
    }
  }

  let extraNote = '';
  const { added, updated } = mergeIntoCustomItemsJson(items);
  if (replacedImages.length > 0) {
    const { imagesDeleted } = cleanupUnusedImages(replacedImages, loadCustomItemsJson());
    if (imagesDeleted.length > 0) {
      extraNote = `🗑️ Usunięto zastąpione grafiki: ${imagesDeleted.map((p) => `\`public${p}\``).join(', ')}`;
    }
  }
  const changed = added > 0 || updated > 0 || imagesSaved > 0;
  const summary = `Dodano: ${added}, zaktualizowano: ${updated}, zapisano grafik: ${imagesSaved}`;
  const commentLines = [];
  if (changed) {
    commentLines.push(`✅ Zapisano w repozytorium (\`src/data/customItems.json\`). ${summary}. Uruchomiono ponowne budowanie GitHub Pages.`);
  } else {
    commentLines.push('ℹ️ Brak nowych zmian — wszystkie wskazane rzeczy były już zapisane w `src/data/customItems.json`.');
  }
  if (extraNote) {
    commentLines.push('', extraNote);
  }
  writeComment(commentLines.join('\n'));
  appendStepSummary([
    '### Wynik zapisu',
    `- **Status:** ${changed ? '✅ zapisano zmiany w `main`' : 'ℹ️ brak nowych zmian'}`,
    `- **Podsumowanie:** ${summary}`,
    extraNote ? `- **Uwaga:** ${extraNote}` : '',
  ].filter(Boolean).join('\n'));
  writeOutput('outcome', 'committed');
  writeOutput('changed', changed ? 'true' : 'false');
  writeOutput('cleanup_preview', 'true');
  writeOutput('summary', summary);
  console.log(summary);
}

/* ---------- Tryb: comment ---------- */

async function handleIssueComment() {
  const commentBody = process.env.COMMENT_BODY || '';
  const state = loadPreviewState();

  if (!state || !Array.isArray(state.items)) {
    console.log('Brak aktywnego stanu podglądu dla tego Issue — pomijam.');
    appendStepSummary('### Komentarz pominięty\n\nBrak aktywnego podglądu dla tego Issue.');
    writeOutput('outcome', 'noop');
    writeOutput('needs_approval', 'false');
    writeOutput('changed', 'false');
    writeOutput('cleanup_preview', 'false');
    return;
  }

  const intent = parseCommentIntent(commentBody);
  const commentImages = extractMarkdownImages(commentBody);
  const previewDir = getIssuePreviewDir();

  // Tryb podglądu trwałego usuwania z repozytorium
  if (state.mode === 'delete') {
    const approveHint = RUN_URL
      ? `[Otwórz uruchomienie w GitHub Actions](${RUN_URL}) → **Review deployments** → **Approve and deploy**`
      : 'Otwórz uruchomienie w GitHub Actions → **Review deployments** → **Approve and deploy**';
    writeComment(`ℹ️ Usuwanie oczekuje na zatwierdzenie przyciskiem **Approve**: ${approveHint} *(lub zamknij Issue, aby anulować)*.`);
    writeOutput('outcome', 'comment_only');
    writeOutput('needs_approval', 'false');
    writeOutput('changed', 'false');
    writeOutput('cleanup_preview', 'false');
    return;
  }

  // 1. Komentarz "/ok" — informujemy o natywnym przycisku Approve (nie pomijamy bramki Environment)
  if (intent.kind === 'approve') {
    const approveHint = RUN_URL
      ? `[Otwórz uruchomienie w GitHub Actions](${RUN_URL}) → **Review deployments** → **Approve and deploy**`
      : 'Otwórz uruchomienie w GitHub Actions → **Review deployments** → **Approve and deploy**';
    writeComment(`ℹ️ Zatwierdzanie odbywa się teraz przyciskiem **Approve** w GitHub Actions: ${approveHint}.\n\n*(Jeśli chcesz poprawić grafikę, napisz uwagi w komentarzu lub wklej własne zdjęcie.)*`);
    writeOutput('outcome', 'comment_only');
    writeOutput('needs_approval', 'false');
    writeOutput('changed', 'false');
    writeOutput('cleanup_preview', 'false');
    return;
  }

  // 2. Zapis bez obrazka (/bez-obrazka, /skip) — przygotowuje nowy podgląd do Approve
  if (intent.kind === 'skip') {
    state.items = state.items.map((item) => {
      const clean = { ...item };
      delete clean.aiImage;
      return clean;
    });
    state.pending = {};
    savePreviewState(state);
    const previewComment = formatPreviewComment(state, [], ['Usunięto grafiki z podglądu zgodnie z `/bez-obrazka` — kliknij **Approve and deploy**, aby zapisać same rzeczy.']);
    writeComment(previewComment);
    appendStepSummary(previewComment);
    writeOutput('outcome', 'preview');
    writeOutput('needs_approval', 'true');
    writeOutput('changed', 'false');
    writeOutput('cleanup_preview', 'false');
    return;
  }

  // 3. Użytkownik wkleił własne zdjęcie w komentarzu (podgląd przed Approve)
  if (commentImages.length > 0 && !intent.feedback) {
    const targetIds = state.items.map((i) => i.id);
    const usedImgIndices = new Set();
    const updatedIds = [];
    const warnings = [];
    state.pending = state.pending || {};

    for (const item of state.items) {
      if (!targetIds.includes(item.id)) continue;
      const matched = matchAttachedImage(item, commentImages, targetIds.length, usedImgIndices);
      if (!matched) continue;
      try {
        const { buffer, ext } = await fetchGitHubImageBuffer(matched.url, item.name);
        const prev = state.pending[item.id] || { version: 0, feedbackHistory: [] };
        const nextVersion = (prev.version || 0) + 1;
        const fileName = `${slugify(`${item.name}_${item.id}`)}_v${nextVersion}.${ext}`;
        safeWriteFile(previewDir, fileName, buffer);
        state.pending[item.id] = {
          file: fileName,
          ext,
          version: nextVersion,
          feedbackHistory: [...(prev.feedbackHistory || []), 'własne zdjęcie z komentarza'],
          lastPrompt: 'Załączono własne zdjęcie w komentarzu.',
        };
        updatedIds.push(item.id);
      } catch (err) {
        warnings.push(`Nie udało się pobrać załączonego zdjęcia dla „${item.name}”: ${err.message}`);
      }
    }

    if (updatedIds.length === 0) {
      writeComment(`⚠️ Nie udało się dopasować załączonego zdjęcia.\n\n${warnings.map((w) => `- ${w}`).join('\n')}`);
      writeOutput('outcome', 'comment_only');
      writeOutput('needs_approval', 'false');
    } else {
      savePreviewState(state);
      const previewComment = formatPreviewComment(state, updatedIds, warnings);
      writeComment(previewComment);
      appendStepSummary(previewComment);
      writeOutput('outcome', 'preview');
      writeOutput('needs_approval', 'true');
    }
    writeOutput('changed', 'false');
    writeOutput('cleanup_preview', 'false');
    return;
  }

  // 4. Ponowne generowanie z komentarzem / uwagami użytkownika
  if (!(process.env.GEMINI_API_KEY || '').trim()) {
    writeComment('⚠️ Nie można wygenerować nowej wersji — brak sekretu `GEMINI_API_KEY` w ustawieniach repozytorium. Możesz kliknąć **Approve and deploy** przy ostatnim runie lub odpisać `/bez-obrazka`.');
    writeOutput('outcome', 'comment_only');
    writeOutput('needs_approval', 'false');
    writeOutput('changed', 'false');
    writeOutput('cleanup_preview', 'false');
    return;
  }

  const targetIds = selectTargetPendingIds(state, intent.feedback);
  const updatedIds = [];
  const warnings = [];
  state.pending = state.pending || {};

  for (const item of state.items) {
    if (!targetIds.includes(item.id)) continue;
    const prev = state.pending[item.id] || { version: 0, feedbackHistory: [] };
    const nextHistory = intent.feedback
      ? [...(prev.feedbackHistory || []), intent.feedback]
      : [...(prev.feedbackHistory || [])];
    try {
      const { buffer, ext, prompt } = await generateGeminiImage(item.name, nextHistory);
      const nextVersion = (prev.version || 0) + 1;
      const fileName = `${slugify(`${item.name}_${item.id}`)}_v${nextVersion}.${ext}`;
      safeWriteFile(previewDir, fileName, buffer);
      state.pending[item.id] = {
        file: fileName,
        ext,
        version: nextVersion,
        feedbackHistory: nextHistory,
        lastPrompt: prompt,
      };
      updatedIds.push(item.id);
    } catch (err) {
      warnings.push(`Nie udało się ponownie wygenerować grafiki dla „${item.name}”: ${err.message}`);
    }
  }

  if (updatedIds.length === 0) {
    const comment = `⚠️ Nie udało się wygenerować nowej wersji:\n\n${warnings.map((w) => `- ${w}`).join('\n')}\n\nPoprzedni podgląd pozostaje aktywny — możesz spróbować ponownie, odpisać \`/bez-obrazka\` albo zatwierdzić poprzedni run.`;
    writeComment(comment);
    appendStepSummary(`### Ponowne generowanie nieudane\n\n${warnings.map((w) => `- ${w}`).join('\n')}`);
    writeOutput('outcome', 'comment_only');
    writeOutput('needs_approval', 'false');
  } else {
    savePreviewState(state);
    const previewComment = formatPreviewComment(state, updatedIds, warnings);
    writeComment(previewComment);
    appendStepSummary([
      previewComment,
      `\n*Model obrazków:* \`${GEMINI_IMAGE_MODEL}\``,
    ].join('\n'));
    writeOutput('outcome', 'preview');
    writeOutput('needs_approval', 'true');
  }
  writeOutput('changed', 'false');
  writeOutput('cleanup_preview', 'false');
}

async function main() {
  assertAuthorized();
  const mode = (process.env.ACTION_MODE || 'opened').trim();
  if (mode === 'apply') {
    await handleApplyApproved();
  } else if (mode === 'comment') {
    await handleIssueComment();
  } else {
    await handleIssueOpened();
  }
}

main().catch((err) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(message);
  appendStepSummary(`### ❌ Błąd przetwarzania\n\n\`${message}\``);
  writeComment(`❌ Nie udało się przetworzyć Issue #${ISSUE_NUMBER}:\n\n> ${message}`);
  writeOutput('outcome', 'error');
  process.exit(1);
});
