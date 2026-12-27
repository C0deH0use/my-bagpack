import type { PackingItem } from '../types';

export const GITHUB_REPO_OWNER = 'C0deH0use';
export const GITHUB_REPO_NAME = 'my-bagpack';
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}`;

/** Bezpieczny limit długości URL dla przeglądarek przy otwieraniu nowego Issue na GitHubie */
const MAX_ISSUE_URL_LENGTH = 6500;

export interface RepoCustomItem {
  id: string;
  personId: string;
  name: string;
  svgKey: string;
  emoji: string;
  categoryIds: string[];
  quantities: Record<string, number>;
  packedIn: string[];
  aiImage?: string;
}

export interface IssueExportResult {
  url: string;
  json: string;
  /** true = JSON nie zmieścił się w URL — skopiuj go ze schowka i wklej do treści Issue */
  needsClipboardPaste: boolean;
  /** liczba rzeczy z inline obrazkiem data URL (zapiszą się jako pliki w public/items/) */
  inlineImageCount: number;
}

/** Konwertuje rzecz na czysty format katalogowy do zapisu w `src/data/customItems.json`. */
export function toRepoCustomItem(item: PackingItem): RepoCustomItem {
  const quantities: Record<string, number> = {};
  for (const catId of item.categoryIds) {
    quantities[catId] = item.quantities[catId] ?? 1;
  }
  const clean: RepoCustomItem = {
    id: item.id,
    personId: item.personId,
    name: item.name.trim(),
    svgKey: item.svgKey || '',
    emoji: item.emoji || '📦',
    categoryIds: [...item.categoryIds],
    quantities,
    packedIn: [],
  };
  if (item.aiImage) {
    clean.aiImage = item.aiImage;
  }
  return clean;
}

export function formatCustomItemsJson(items: PackingItem[]): string {
  return JSON.stringify(items.map(toRepoCustomItem), null, 2);
}

/**
 * Buduje link do nowego Issue na GitHubie z prefiksem `[custom-items]`.
 * Zero tokenu w przeglądarce — autoryzacja odbywa się przez normalne logowanie na github.com,
 * a GitHub Action sprawdza autora Issue po stronie serwera.
 */
export function buildCustomItemsIssueExport(items: PackingItem[]): IssueExportResult {
  const cleanItems = items.map(toRepoCustomItem);
  const json = JSON.stringify(cleanItems, null, 2);
  const inlineImageCount = cleanItems.filter((i) => i.aiImage?.startsWith('data:image/')).length;

  const titleCount = cleanItems.length === 1 ? cleanItems[0].name : `${cleanItems.length} rzeczy`;
  const title = `[custom-items] Dodaj do katalogu: ${titleCount}`;

  const headerLines = [
    'Automatyczny zapis własnych rzeczy do `src/data/customItems.json` przez GitHub Actions.',
    '',
    '💡 **Nowe zdjęcie?** Przeciągnij lub wklej obrazek poniżej (np. z nazwą rzeczy jako opis alt) — GitHub Action zapisze go w `public/items/` i podepnie automatycznie.',
    '',
  ];

  const fullBody = [...headerLines, '```json', json, '```'].join('\n');
  const fullUrl = `${GITHUB_REPO_URL}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(fullBody)}`;

  if (inlineImageCount === 0 && fullUrl.length <= MAX_ISSUE_URL_LENGTH) {
    return {
      url: fullUrl,
      json,
      needsClipboardPaste: false,
      inlineImageCount,
    };
  }

  // Jeśli JSON jest duży (np. zawiera inline obrazek data URL), przygotowujemy krótszy szablon Issue
  const pasteBody = [
    ...headerLines,
    '⚠️ Lista jest za duża dla adresu URL (lub zawiera osadzone obrazki). **Wklej tutaj skopiowany JSON** (`Ctrl+V` / `Cmd+V`):',
    '',
    '```json',
    '[]',
    '```',
  ].join('\n');
  const shortUrl = `${GITHUB_REPO_URL}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(pasteBody)}`;

  return {
    url: shortUrl,
    json,
    needsClipboardPaste: true,
    inlineImageCount,
  };
}

export interface DeleteItemsIssuePayload {
  action: 'delete';
  ids: string[];
}

export function formatDeleteItemsJson(items: PackingItem[]): string {
  const payload: DeleteItemsIssuePayload = {
    action: 'delete',
    ids: items.map((i) => i.id),
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Buduje link do Issue na GitHubie z żądaniem trwałego usunięcia wybranych rzeczy
 * z `src/data/customItems.json` (oraz nieużywanych grafik z `public/items/`).
 * Workflow zawsze najpierw pokazuje podgląd i czeka na `/ok`.
 */
export function buildDeleteCustomItemsIssueExport(items: PackingItem[]): IssueExportResult {
  const json = formatDeleteItemsJson(items);
  const titleCount = items.length === 1 ? items[0].name : `${items.length} rzeczy`;
  const title = `[custom-items] Usuń z katalogu: ${titleCount}`;

  const itemListLines = items.map(
    (item) => `- **${item.name}** (\`${item.id}\`)${item.aiImage ? ` — grafika: \`${item.aiImage}\`` : ''}`,
  );
  const headerLines = [
    'Trwałe usunięcie wybranych własnych rzeczy z `src/data/customItems.json` przez GitHub Actions.',
    '',
    'Pozycje do usunięcia:',
    ...itemListLines,
    '',
    'Workflow najpierw pokaże podgląd i poczeka na zatwierdzenie przyciskiem **Approve** w GitHub Actions.',
    '',
  ];

  const fullBody = [...headerLines, '```json', json, '```'].join('\n');
  const fullUrl = `${GITHUB_REPO_URL}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(fullBody)}`;

  if (fullUrl.length <= MAX_ISSUE_URL_LENGTH) {
    return {
      url: fullUrl,
      json,
      needsClipboardPaste: false,
      inlineImageCount: 0,
    };
  }

  const pasteBody = [
    'Trwałe usunięcie wybranych własnych rzeczy z `src/data/customItems.json` przez GitHub Actions.',
    '',
    '⚠️ Lista jest za duża dla adresu URL. **Wklej tutaj skopiowany JSON** (`Ctrl+V` / `Cmd+V`):',
    '',
    '```json',
    '{"action":"delete","ids":[]}',
    '```',
  ].join('\n');
  const shortUrl = `${GITHUB_REPO_URL}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(pasteBody)}`;

  return {
    url: shortUrl,
    json,
    needsClipboardPaste: true,
    inlineImageCount: 0,
  };
}
