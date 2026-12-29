import fs from 'node:fs';
import path from 'node:path';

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
const ITEMS_PATH = path.join(REPO_ROOT, 'src', 'data', 'items.json');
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

function pendingKey(itemId, variantId) {
  return `${itemId}::${variantId}`;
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

function sanitizeVariant(raw, index) {
  if (!raw || typeof raw !== 'object') return null;
  const src = typeof raw.src === 'string' && raw.src.trim() ? raw.src.trim() : 'emoji:📦';
  const rawId = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `v-${index + 1}`;
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || `v-${index + 1}`;
  const label = typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim().slice(0, 60) : undefined;
  return {
    id,
    ...(label ? { label } : {}),
    src,
  };
}

function sanitizeItem(raw, index) {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.name !== 'string' || !raw.name.trim()) return null;

  const name = raw.name.trim().slice(0, 120);
  const rawId = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `custom-${Date.now()}-${index}`;
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || `custom-${Date.now()}-${index}`;

  const variants = [];
  const seenVariantIds = new Set();
  if (Array.isArray(raw.variants)) {
    raw.variants.forEach((v, vIdx) => {
      const cleanV = sanitizeVariant(v, vIdx);
      if (!cleanV || seenVariantIds.has(cleanV.id)) return;
      seenVariantIds.add(cleanV.id);
      variants.push(cleanV);
    });
  }
  if (variants.length === 0) {
    variants.push({ id: 'default', src: 'emoji:📦' });
  }

  const defaultVariantId =
    typeof raw.defaultVariantId === 'string' && variants.some((v) => v.id === raw.defaultVariantId)
      ? raw.defaultVariantId
      : variants[0].id;

  return {
    id,
    name,
    defaultVariantId,
    variants,
  };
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

function matchAttachedImage(item, variant, attachedImages, totalTargets, usedIndices) {
  const candidates = [variant.label, item.name, item.id, variant.id]
    .filter(Boolean)
    .map((s) => s.toLowerCase());

  const exactIdx = attachedImages.findIndex((img, idx) => {
    if (usedIndices.has(idx)) return false;
    const alt = img.alt.toLowerCase();
    return candidates.some((c) => alt === c || alt.includes(c));
  });
  if (exactIdx !== -1) {
    usedIndices.add(exactIdx);
    return attachedImages[exactIdx];
  }

  if (totalTargets === 1 && attachedImages.length === 1 && !usedIndices.has(0)) {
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

function buildImagePrompt(itemName, variantLabel, feedbackHistory) {
  const subject = variantLabel ? `${itemName} (${variantLabel})` : itemName;
  const parts = [
    `A single packing item: "${subject}" (Polish name if not English),`,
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

async function generateGeminiImage(itemName, variantLabel, feedbackHistory) {
  const prompt = buildImagePrompt(itemName, variantLabel, feedbackHistory);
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

function formatPreviewComment(state, regeneratedKeys, warnings = []) {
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
    lines.push(`#### 📦 ${item.name} (\`${item.id}\`)`);
    lines.push('');

    for (const variant of item.variants) {
      const pKey = pendingKey(item.id, variant.id);
      const pending = state.pending?.[pKey];
      const isUpdated = regeneratedKeys.includes(pKey);
      const vTitle = variant.label ? `${variant.label} (\`${variant.id}\`)` : `\`${variant.id}\``;

      if (pending?.file) {
        const badge = isUpdated ? ` *(wersja v${pending.version})*` : ` *(v${pending.version})*`;
        lines.push(`- **Wariant ${vTitle}**${badge}`);
        lines.push('');
        lines.push(`  ![${item.name} - ${variant.label || variant.id}](${buildPreviewUrl(pending.file)})`);
        lines.push('');
        if (pending.feedbackHistory?.length > 0) {
          lines.push(`  > Uwagi uwzględnione: ${pending.feedbackHistory.map((f) => `„${f}”`).join(', ')}`);
          lines.push('');
        }
        if (pending.lastPrompt) {
          lines.push(`  <details><summary>Prompt użyty do generowania</summary>\n\n  \`${pending.lastPrompt}\`\n  </details>`);
          lines.push('');
        }
      } else if (variant.src.startsWith('/items/')) {
        lines.push(`- **Wariant ${vTitle}** *(grafika z katalogu: \`${variant.src}\`)*`);
        lines.push('');
        lines.push(`  ![${item.name} - ${variant.label || variant.id}](${buildRepoPublicImageUrl(variant.src)})`);
        lines.push('');
      } else {
        lines.push(`- **Wariant ${vTitle}** — źródło: \`${variant.src}\``);
        lines.push('');
      }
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
  lines.push('- *dowolny opis poprawki* — generuje nową grafikę AI i nowy przycisk Approve');
  lines.push('- *wklej własne zdjęcie* — podmienia podgląd na Twoje zdjęcie');
  lines.push('- `/bez-obrazka` — przygotowuje podgląd bez grafiki AI');
  lines.push('- *zamknij to Issue* — anuluje zmiany bez modyfikowania `main`');

  return lines.join('\n');
}

/* ---------- Zapis / usuwanie w src/data/items.json ---------- */

function loadItemsJson() {
  if (!fs.existsSync(ITEMS_PATH)) return [];
  const rawExisting = JSON.parse(fs.readFileSync(ITEMS_PATH, 'utf8'));
  return Array.isArray(rawExisting) ? rawExisting : [];
}

function collectReferencedImages(itemsList) {
  const refs = new Set();
  for (const item of itemsList) {
    for (const v of item?.variants || []) {
      if (typeof v?.src === 'string' && v.src.startsWith('/items/')) {
        refs.add(v.src);
      }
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
      lines.push(`#### 📦 ${item.name} (\`${item.id}\`)`);
      lines.push('');
      for (const v of item.variants || []) {
        if (v.src && v.src.startsWith('/items/')) {
          lines.push(`![${item.name}](${buildRepoPublicImageUrl(v.src)})`);
          lines.push('');
          if (sharedImages.has(v.src)) {
            lines.push(`> Grafika \`${v.src}\` **zostanie zachowana** (używana także przez inne rzeczy).`);
          } else {
            lines.push(`> Plik grafiki \`public${v.src}\` **również zostanie usunięty**.`);
          }
          lines.push('');
        }
      }
    }
  } else {
    lines.push('ℹ️ Żadne ze wskazanych ID nie znajduje się obecnie w `src/data/items.json`.');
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
  const existing = loadItemsJson();
  const deletedItems = [];
  const remaining = [];

  for (const item of existing) {
    if (idSet.has(item?.id)) deletedItems.push(item);
    else remaining.push(item);
  }

  const deletedIdSet = new Set(deletedItems.map((i) => i.id));
  const missingIds = ids.filter((id) => !deletedIdSet.has(id));

  if (deletedItems.length > 0) {
    fs.mkdirSync(path.dirname(ITEMS_PATH), { recursive: true });
    fs.writeFileSync(ITEMS_PATH, JSON.stringify(remaining, null, 2) + '\n', 'utf8');
  }

  const candidateImages = deletedItems.flatMap((i) => (i.variants || []).map((v) => v.src));
  const { imagesDeleted, imagesKept } = cleanupUnusedImages(candidateImages, remaining);

  return { deletedItems, missingIds, imagesDeleted, imagesKept };
}

function mergeIntoItemsJson(items, authorMeta = {}) {
  const existing = loadItemsJson();
  const byId = new Map(existing.map((i) => [i.id, i]));
  let added = 0;
  let updated = 0;

  for (const item of items) {
    const prev = byId.get(item.id);
    const resolvedAuthor = item.author || prev?.author || authorMeta.author || undefined;
    const resolvedIssueNumber =
      item.issueNumber || prev?.issueNumber || (authorMeta.issueNumber > 0 ? authorMeta.issueNumber : undefined);
    const enriched = {
      ...item,
      ...(resolvedAuthor ? { author: resolvedAuthor } : {}),
      ...(resolvedIssueNumber ? { issueNumber: resolvedIssueNumber } : {}),
    };
    if (!prev) {
      byId.set(item.id, enriched);
      added++;
    } else if (JSON.stringify(prev) !== JSON.stringify(enriched)) {
      byId.set(item.id, enriched);
      updated++;
    }
  }

  const nextList = [...byId.values()].sort((a, b) => String(a.name).localeCompare(String(b.name), 'pl'));
  if (added > 0 || updated > 0) {
    fs.mkdirSync(path.dirname(ITEMS_PATH), { recursive: true });
    fs.writeFileSync(ITEMS_PATH, JSON.stringify(nextList, null, 2) + '\n', 'utf8');
  }

  return { added, updated };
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

function selectTargetPendingKeys(state, feedback) {
  const allTargets = [];
  for (const item of state.items) {
    for (const v of item.variants) {
      const k = pendingKey(item.id, v.id);
      if (state.pending?.[k]) allTargets.push({ key: k, item, variant: v });
    }
  }
  if (allTargets.length <= 1 || !feedback) return allTargets;

  const lowerFeedback = feedback.toLowerCase();
  const matched = allTargets.filter(
    ({ item, variant }) =>
      lowerFeedback.includes(item.name.toLowerCase()) ||
      (variant.label && lowerFeedback.includes(variant.label.toLowerCase())),
  );
  return matched.length > 0 ? matched : allTargets;
}

/* ---------- Tryb: opened ---------- */

async function prepareVariantPreviews({ state, aiRequestsByKey, attachedImages, previewDir }) {
  const usedImageIndices = new Set();
  const warnings = [];
  const generatedKeys = [];
  const variantsNeedingAi = [];

  for (const item of state.items) {
    for (const variant of item.variants) {
      const pKey = pendingKey(item.id, variant.id);
      const aiPrompt = aiRequestsByKey.get(pKey);
      const explicitlyRequestedAi = aiRequestsByKey.has(pKey);

      if (variant.src.startsWith('data:image/')) {
        const { buffer, ext } = decodeDataUrl(variant.src, item.name);
        const fileName = `${slugify(`${item.name}_${item.id}_${variant.id}`)}_v1.${ext}`;
        safeWriteFile(previewDir, fileName, buffer);
        state.pending[pKey] = {
          file: fileName,
          ext,
          version: 1,
          feedbackHistory: [],
          lastPrompt: 'Załączono obrazek data URL.',
        };
        variant.src = 'emoji:📦';
        generatedKeys.push(pKey);
        continue;
      }

      if (variant.src.startsWith('https://')) {
        const { buffer, ext } = await fetchGitHubImageBuffer(variant.src, item.name);
        const fileName = `${slugify(`${item.name}_${item.id}_${variant.id}`)}_v1.${ext}`;
        safeWriteFile(previewDir, fileName, buffer);
        state.pending[pKey] = {
          file: fileName,
          ext,
          version: 1,
          feedbackHistory: [],
          lastPrompt: 'Pobrano obrazek z adresu URL.',
        };
        variant.src = 'emoji:📦';
        generatedKeys.push(pKey);
        continue;
      }

      if (explicitlyRequestedAi) {
        const matched = matchAttachedImage(item, variant, attachedImages, aiRequestsByKey.size, usedImageIndices);
        if (matched) {
          const { buffer, ext } = await fetchGitHubImageBuffer(matched.url, item.name);
          const fileName = `${slugify(`${item.name}_${item.id}_${variant.id}`)}_v1.${ext}`;
          safeWriteFile(previewDir, fileName, buffer);
          state.pending[pKey] = {
            file: fileName,
            ext,
            version: 1,
            feedbackHistory: [],
            lastPrompt: 'Załączono własne zdjęcie w Issue.',
          };
          generatedKeys.push(pKey);
        } else {
          variantsNeedingAi.push({ pKey, item, variant, initialFeedback: aiPrompt ? [aiPrompt] : [] });
        }
      }
    }
  }

  const hasGeminiKey = Boolean((process.env.GEMINI_API_KEY || '').trim());
  if (variantsNeedingAi.length > 0) {
    if (!hasGeminiKey) {
      warnings.push('Nie ustawiono sekretu `GEMINI_API_KEY` — nie wygenerowano nowych grafik AI.');
    } else {
      for (const { pKey, item, variant, initialFeedback } of variantsNeedingAi) {
        try {
          const { buffer, ext, prompt } = await generateGeminiImage(
            item.name,
            variant.label,
            initialFeedback,
          );
          const fileName = `${slugify(`${item.name}_${item.id}_${variant.id}`)}_v1.${ext}`;
          safeWriteFile(previewDir, fileName, buffer);
          state.pending[pKey] = {
            file: fileName,
            ext,
            version: 1,
            feedbackHistory: initialFeedback,
            lastPrompt: prompt,
          };
          generatedKeys.push(pKey);
        } catch (err) {
          warnings.push(`Nie udało się wygenerować grafiki dla „${item.name} (${variant.label || variant.id})”: ${err.message}`);
        }
      }
    }
  }

  return { warnings, generatedKeys, aiCount: variantsNeedingAi.length };
}

async function handleIssueOpened() {
  const body = process.env.ISSUE_BODY || '';
  if (!body.trim()) throw new Error('Treść Issue jest pusta.');

  const jsonText = extractJsonBlock(body);
  const parsed = JSON.parse(jsonText);

  if (!PREVIEW_ROOT) {
    throw new Error('Brak zmiennej PREVIEW_ROOT — nie mogę przygotować podglądu do akceptacji.');
  }

  const rawOperation =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed) && typeof parsed.operation === 'string'
      ? parsed.operation.trim().toUpperCase()
      : 'CREATE';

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

    const existing = loadItemsJson();
    const byId = new Map(existing.map((i) => [i.id, i]));
    const matchedItems = deleteIds.map((id) => byId.get(id)).filter(Boolean);
    const missingIds = deleteIds.filter((id) => !byId.has(id));
    const remaining = existing.filter((i) => !deleteIds.includes(i.id));
    const sharedImages = collectReferencedImages(remaining);

    const state = {
      version: 2,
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
    return;
  }

  const previewDir = getIssuePreviewDir();
  const attachedImages = extractMarkdownImages(body);
  const aiRequestsByKey = new Map();

  if (rawOperation === 'UPDATE') {
    const rawUpdates = Array.isArray(parsed.updates) ? parsed.updates : [];
    if (rawUpdates.length === 0) {
      throw new Error('Żądanie UPDATE nie zawiera żadnych pozycji (`updates`).');
    }

    const existing = loadItemsJson();
    const existingById = new Map(existing.map((i) => [i.id, i]));
    const state = {
      version: 2,
      mode: 'update',
      issueNumber: Number(ISSUE_NUMBER),
      author: (process.env.ISSUE_AUTHOR || '').trim(),
      items: [],
      previousImagesByKey: {},
      pending: {},
    };

    rawUpdates.forEach((entry, idx) => {
      const targetId =
        typeof entry?.id === 'string' ? entry.id.trim().replace(/[^a-zA-Z0-9_-]/g, '') : '';
      if (!targetId) return;
      const prevItem = existingById.get(targetId);
      if (prevItem) {
        for (const v of prevItem.variants || []) {
          if (v.src?.startsWith('/items/')) {
            state.previousImagesByKey[pendingKey(targetId, v.id)] = v.src;
          }
        }
      }
      const sanitized = sanitizeItem({ ...(entry.item || {}), id: targetId }, idx);
      if (!sanitized) return;
      state.items.push(sanitized);

      for (const req of entry.generateVariants || []) {
        if (typeof req?.variantId === 'string') {
          const prompt = typeof req.imagePrompt === 'string' ? req.imagePrompt.trim().slice(0, 400) : '';
          aiRequestsByKey.set(pendingKey(targetId, req.variantId), prompt);
        }
      }
    });

    if (state.items.length === 0) {
      throw new Error('Brak poprawnych pozycji do aktualizacji (UPDATE).');
    }

    const { warnings, generatedKeys, aiCount } = await prepareVariantPreviews({
      state,
      aiRequestsByKey,
      attachedImages,
      previewDir,
    });

    savePreviewState(state);
    const previewComment = formatPreviewComment(state, generatedKeys, warnings);
    writeComment(previewComment);
    appendStepSummary([
      previewComment,
      aiCount > 0 ? `\n*Model obrazków:* \`${GEMINI_IMAGE_MODEL}\`` : '',
    ].filter(Boolean).join('\n'));
    writeOutput('outcome', 'preview');
    writeOutput('needs_approval', 'true');
    writeOutput('changed', 'false');
    writeOutput('cleanup_preview', 'false');
    writeOutput('summary', `Podgląd aktualizacji (UPDATE) ${state.items.length} rzeczy oczekuje na Approve`);
    return;
  }

  // Tryb CREATE
  const rawList = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.items)
      ? parsed.items
      : [parsed];
  const incoming = rawList.map((entry, idx) => sanitizeItem(entry, idx)).filter(Boolean);
  if (incoming.length === 0) throw new Error('Brak poprawnych przedmiotów do zapisania.');

  if (!Array.isArray(parsed) && Array.isArray(parsed?.generateVariants)) {
    for (const req of parsed.generateVariants) {
      if (typeof req?.itemId === 'string' && typeof req?.variantId === 'string') {
        const prompt = typeof req.imagePrompt === 'string' ? req.imagePrompt.trim().slice(0, 400) : '';
        aiRequestsByKey.set(pendingKey(req.itemId, req.variantId), prompt);
      }
    }
  }

  const state = {
    version: 2,
    mode: 'create',
    issueNumber: Number(ISSUE_NUMBER),
    author: (process.env.ISSUE_AUTHOR || '').trim(),
    items: incoming,
    pending: {},
  };

  const { warnings, generatedKeys, aiCount } = await prepareVariantPreviews({
    state,
    aiRequestsByKey,
    attachedImages,
    previewDir,
  });

  savePreviewState(state);
  const previewComment = formatPreviewComment(state, generatedKeys, warnings);
  writeComment(previewComment);
  appendStepSummary([
    previewComment,
    aiCount > 0 ? `\n*Model obrazków:* \`${GEMINI_IMAGE_MODEL}\`` : '',
  ].filter(Boolean).join('\n'));
  writeOutput('outcome', 'preview');
  writeOutput('needs_approval', 'true');
  writeOutput('changed', 'false');
  writeOutput('cleanup_preview', 'false');
  writeOutput('summary', `Podgląd dla ${incoming.length} rzeczy oczekuje na Approve`);
}

/* ---------- Tryb: apply ---------- */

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
      commentLines.push(`✅ Zatwierdzono i trwale usunięto z repozytorium (\`src/data/items.json\`). ${summary}.`);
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
      commentLines.push('ℹ️ Brak zmian — wskazane rzeczy nie znajdowały się już w `src/data/items.json`.');
    }
    if (missingIds.length > 0) {
      commentLines.push('', `Nie znaleziono ID: ${missingIds.map((id) => `\`${id}\``).join(', ')}`);
    }
    writeComment(commentLines.join('\n'));
    writeOutput('outcome', 'committed');
    writeOutput('changed', changed ? 'true' : 'false');
    writeOutput('cleanup_preview', 'true');
    writeOutput('summary', summary);
    return;
  }

  const previewDir = getIssuePreviewDir();
  let imagesSaved = 0;
  const items = state.items.map((i) => ({
    ...i,
    variants: (i.variants || []).map((v) => ({ ...v })),
  }));
  const replacedImages = [];

  for (const item of items) {
    for (const variant of item.variants) {
      const pKey = pendingKey(item.id, variant.id);
      const pending = state.pending?.[pKey];
      if (pending?.file) {
        const srcPath = path.join(previewDir, pending.file);
        if (fs.existsSync(srcPath)) {
          const buffer = fs.readFileSync(srcPath);
          const prevImg = state.previousImagesByKey?.[pKey];
          variant.src = saveBufferToItemsDir(
            buffer,
            `${item.name}_${item.id}_${variant.id}`,
            pending.ext || 'png',
          );
          imagesSaved++;
          if (prevImg && prevImg !== variant.src) {
            replacedImages.push(prevImg);
          }
        }
      }
    }
  }

  let extraNote = '';
  const { added, updated } = mergeIntoItemsJson(items, {
    author: state.author || (process.env.ISSUE_AUTHOR || '').trim(),
    issueNumber: Number(state.issueNumber || ISSUE_NUMBER),
  });
  if (replacedImages.length > 0) {
    const { imagesDeleted } = cleanupUnusedImages(replacedImages, loadItemsJson());
    if (imagesDeleted.length > 0) {
      extraNote = `🗑️ Usunięto zastąpione grafiki: ${imagesDeleted.map((p) => `\`public${p}\``).join(', ')}`;
    }
  }
  const changed = added > 0 || updated > 0 || imagesSaved > 0;
  const summary = `Dodano: ${added}, zaktualizowano: ${updated}, zapisano grafik: ${imagesSaved}`;
  const commentLines = [];
  if (changed) {
    commentLines.push(`✅ Zapisano w repozytorium (\`src/data/items.json\`). ${summary}. Uruchomiono ponowne budowanie GitHub Pages.`);
  } else {
    commentLines.push('ℹ️ Brak nowych zmian — wszystkie wskazane rzeczy były już zapisane w `src/data/items.json`.');
  }
  if (extraNote) commentLines.push('', extraNote);

  writeComment(commentLines.join('\n'));
  writeOutput('outcome', 'committed');
  writeOutput('changed', changed ? 'true' : 'false');
  writeOutput('cleanup_preview', 'true');
  writeOutput('summary', summary);
}

/* ---------- Tryb: comment ---------- */

async function handleIssueComment() {
  const commentBody = process.env.COMMENT_BODY || '';
  const state = loadPreviewState();

  if (!state || !Array.isArray(state.items)) {
    writeOutput('outcome', 'noop');
    writeOutput('needs_approval', 'false');
    writeOutput('changed', 'false');
    writeOutput('cleanup_preview', 'false');
    return;
  }

  const intent = parseCommentIntent(commentBody);
  const commentImages = extractMarkdownImages(commentBody);
  const previewDir = getIssuePreviewDir();

  if (state.mode === 'delete' || intent.kind === 'approve') {
    const approveHint = RUN_URL
      ? `[Otwórz uruchomienie w GitHub Actions](${RUN_URL}) → **Review deployments** → **Approve and deploy**`
      : 'Otwórz uruchomienie w GitHub Actions → **Review deployments** → **Approve and deploy**';
    writeComment(`ℹ️ Oczekuje na zatwierdzenie przyciskiem **Approve**: ${approveHint}.`);
    writeOutput('outcome', 'comment_only');
    writeOutput('needs_approval', 'false');
    writeOutput('changed', 'false');
    writeOutput('cleanup_preview', 'false');
    return;
  }

  if (intent.kind === 'skip') {
    state.pending = {};
    savePreviewState(state);
    const previewComment = formatPreviewComment(state, [], ['Usunięto podglądy grafik zgodnie z `/bez-obrazka`.']);
    writeComment(previewComment);
    writeOutput('outcome', 'preview');
    writeOutput('needs_approval', 'true');
    writeOutput('changed', 'false');
    writeOutput('cleanup_preview', 'false');
    return;
  }

  const targets = selectTargetPendingKeys(state, intent.feedback);
  const updatedKeys = [];
  const warnings = [];
  state.pending = state.pending || {};

  if (commentImages.length > 0 && !intent.feedback) {
    const usedImgIndices = new Set();
    for (const { key, item, variant } of targets) {
      const matched = matchAttachedImage(item, variant, commentImages, targets.length, usedImgIndices);
      if (!matched) continue;
      try {
        const { buffer, ext } = await fetchGitHubImageBuffer(matched.url, item.name);
        const prev = state.pending[key] || { version: 0, feedbackHistory: [] };
        const nextVersion = (prev.version || 0) + 1;
        const fileName = `${slugify(`${item.name}_${item.id}_${variant.id}`)}_v${nextVersion}.${ext}`;
        safeWriteFile(previewDir, fileName, buffer);
        state.pending[key] = {
          file: fileName,
          ext,
          version: nextVersion,
          feedbackHistory: [...(prev.feedbackHistory || []), 'własne zdjęcie z komentarza'],
          lastPrompt: 'Załączono własne zdjęcie w komentarzu.',
        };
        updatedKeys.push(key);
      } catch (err) {
        warnings.push(`Nie udało się pobrać zdjęcia dla „${item.name}”: ${err.message}`);
      }
    }
  } else if ((process.env.GEMINI_API_KEY || '').trim()) {
    for (const { key, item, variant } of targets) {
      const prev = state.pending[key] || { version: 0, feedbackHistory: [] };
      const nextHistory = intent.feedback
        ? [...(prev.feedbackHistory || []), intent.feedback]
        : [...(prev.feedbackHistory || [])];
      try {
        const { buffer, ext, prompt } = await generateGeminiImage(item.name, variant.label, nextHistory);
        const nextVersion = (prev.version || 0) + 1;
        const fileName = `${slugify(`${item.name}_${item.id}_${variant.id}`)}_v${nextVersion}.${ext}`;
        safeWriteFile(previewDir, fileName, buffer);
        state.pending[key] = {
          file: fileName,
          ext,
          version: nextVersion,
          feedbackHistory: nextHistory,
          lastPrompt: prompt,
        };
        updatedKeys.push(key);
      } catch (err) {
        warnings.push(`Nie udało się ponownie wygenerować grafiki dla „${item.name}”: ${err.message}`);
      }
    }
  } else {
    warnings.push('Brak sekretu `GEMINI_API_KEY` w ustawieniach repozytorium.');
  }

  if (updatedKeys.length === 0) {
    writeComment(`⚠️ Nie udało się zaktualizować podglądu:\n\n${warnings.map((w) => `- ${w}`).join('\n')}`);
    writeOutput('outcome', 'comment_only');
    writeOutput('needs_approval', 'false');
  } else {
    savePreviewState(state);
    const previewComment = formatPreviewComment(state, updatedKeys, warnings);
    writeComment(previewComment);
    writeOutput('outcome', 'preview');
    writeOutput('needs_approval', 'true');
  }
  writeOutput('changed', 'false');
  writeOutput('cleanup_preview', 'false');
}

async function main() {
  assertAuthorized();
  const mode = (process.env.ACTION_MODE || 'opened').trim();
  if (mode === 'apply') await handleApplyApproved();
  else if (mode === 'comment') await handleIssueComment();
  else await handleIssueOpened();
}

main().catch((err) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(message);
  appendStepSummary(`### ❌ Błąd przetwarzania\n\n\`${message}\``);
  writeComment(`❌ Nie udało się przetworzyć Issue #${ISSUE_NUMBER}:\n\n> ${message}`);
  writeOutput('outcome', 'error');
  process.exit(1);
});
