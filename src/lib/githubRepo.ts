import type { PackingItem } from '../types';

export const GITHUB_REPO_OWNER = 'C0deH0use';
export const GITHUB_REPO_NAME = 'my-bagpack';
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}`;

/** Bezpieczny limit długości URL dla przeglądarek przy otwieraniu nowego Issue na GitHubie */
const MAX_ISSUE_URL_LENGTH = 6500;

export type IssueOperation = 'CREATE' | 'UPDATE' | 'DELETE';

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

export interface UpdateCustomItemInput {
  id: string;
  item: PackingItem;
  generateAiImage?: boolean;
  imagePrompt?: string;
}

export interface CreateIssuePayload {
  operation: 'CREATE';
  items: RepoCustomItem[];
  imagePrompt?: string;
}

export interface UpdateIssuePayload {
  operation: 'UPDATE';
  updates: Array<{
    id: string;
    item: RepoCustomItem;
    generateAiImage?: boolean;
    imagePrompt?: string;
  }>;
}

export interface DeleteIssuePayload {
  operation: 'DELETE';
  ids: string[];
}

export interface IssueExportResult {
  operation: IssueOperation;
  url: string;
  json: string;
  /** true = JSON nie zmieścił się w URL — skopiuj go ze schowka i wklej do treści Issue */
  needsClipboardPaste: boolean;
  /** liczba rzeczy z inline obrazkiem data URL (zapiszą się jako pliki w public/items/) */
  inlineImageCount: number;
}

/** Konwertuje rzecz na czysty format katalogowy do zapisu w `src/data/customItems.json`. */
export function toRepoCustomItem(item: PackingItem, options?: { omitAiImage?: boolean }): RepoCustomItem {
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
  if (item.aiImage && !options?.omitAiImage) {
    clean.aiImage = item.aiImage;
  }
  return clean;
}

export function formatCreateItemsJson(items: PackingItem[], imagePrompt?: string): string {
  const trimmedPrompt = imagePrompt?.trim();
  const payload: CreateIssuePayload = {
    operation: 'CREATE',
    items: items.map((item) => toRepoCustomItem(item)),
    ...(trimmedPrompt ? { imagePrompt: trimmedPrompt } : {}),
  };
  return JSON.stringify(payload, null, 2);
}

export function formatUpdateItemsJson(updates: UpdateCustomItemInput[]): string {
  const payload: UpdateIssuePayload = {
    operation: 'UPDATE',
    updates: updates.map(({ id, item, generateAiImage, imagePrompt }) => {
      const trimmedPrompt = imagePrompt?.trim();
      return {
        id,
        item: toRepoCustomItem(item, { omitAiImage: generateAiImage }),
        ...(generateAiImage ? { generateAiImage: true } : {}),
        ...(trimmedPrompt ? { imagePrompt: trimmedPrompt } : {}),
      };
    }),
  };
  return JSON.stringify(payload, null, 2);
}

export function formatDeleteItemsJson(items: PackingItem[]): string {
  const payload: DeleteIssuePayload = {
    operation: 'DELETE',
    ids: items.map((i) => i.id),
  };
  return JSON.stringify(payload, null, 2);
}

function buildIssueResult(
  operation: IssueOperation,
  title: string,
  headerLines: string[],
  json: string,
  fallbackJson: string,
  inlineImageCount = 0,
): IssueExportResult {
  const fullBody = [...headerLines, '```json', json, '```'].join('\n');
  const fullUrl = `${GITHUB_REPO_URL}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(fullBody)}`;

  if (inlineImageCount === 0 && fullUrl.length <= MAX_ISSUE_URL_LENGTH) {
    return {
      operation,
      url: fullUrl,
      json,
      needsClipboardPaste: false,
      inlineImageCount,
    };
  }

  const pasteBody = [
    ...headerLines,
    '⚠️ Lista jest za duża dla adresu URL (lub zawiera osadzone obrazki). **Wklej tutaj skopiowany JSON** (`Ctrl+V` / `Cmd+V`):',
    '',
    '```json',
    fallbackJson,
    '```',
  ].join('\n');
  const shortUrl = `${GITHUB_REPO_URL}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(pasteBody)}`;

  return {
    operation,
    url: shortUrl,
    json,
    needsClipboardPaste: true,
    inlineImageCount,
  };
}

/** CREATE (odpowiednik POST): dodaje nowe własne rzeczy do `src/data/customItems.json`. */
export function buildCreateItemsIssueExport(
  items: PackingItem[],
  options?: { imagePrompt?: string },
): IssueExportResult {
  const cleanItems = items.map((item) => toRepoCustomItem(item));
  const trimmedPrompt = options?.imagePrompt?.trim();
  const json = formatCreateItemsJson(items, trimmedPrompt);
  const inlineImageCount = cleanItems.filter((i) => i.aiImage?.startsWith('data:image/')).length;
  const titleCount = cleanItems.length === 1 ? cleanItems[0].name : `${cleanItems.length} rzeczy`;
  const title = `[custom-items] CREATE: ${titleCount}`;

  const headerLines = [
    'Operacja **CREATE** — dodanie nowych własnych rzeczy do `src/data/customItems.json` przez GitHub Actions.',
    '',
    ...(trimmedPrompt ? [`> Opis grafiki AI: „${trimmedPrompt}”`, ''] : []),
    '💡 **Nowe zdjęcie?** Przeciągnij lub wklej obrazek poniżej (np. z nazwą rzeczy jako opis alt).',
    'Workflow najpierw pokaże podgląd i poczeka na zatwierdzenie przyciskiem **Approve** w GitHub Actions.',
    '',
  ];

  return buildIssueResult(
    'CREATE',
    title,
    headerLines,
    json,
    '{"operation":"CREATE","items":[]}',
    inlineImageCount,
  );
}

/** UPDATE (odpowiednik PATCH/PUT po ID): aktualizuje istniejące rzeczy w `src/data/customItems.json`. */
export function buildUpdateItemsIssueExport(updates: UpdateCustomItemInput[]): IssueExportResult {
  const json = formatUpdateItemsJson(updates);
  const inlineImageCount = updates.filter(
    (u) => !u.generateAiImage && u.item.aiImage?.startsWith('data:image/'),
  ).length;
  const titleCount = updates.length === 1 ? updates[0].item.name : `${updates.length} rzeczy`;
  const title = `[custom-items] UPDATE: ${titleCount}`;

  const lines = updates.map((u) => {
    const promptNote = u.imagePrompt?.trim() ? ` *(opis: „${u.imagePrompt.trim()}”)*` : '';
    return `- **${u.item.name}** (\`${u.id}\`)${u.generateAiImage ? ' — *wygeneruj nową grafikę AI*' : ''}${promptNote}`;
  });
  const headerLines = [
    'Operacja **UPDATE** — aktualizacja istniejących pozycji w `src/data/customItems.json` przez GitHub Actions.',
    '',
    'Pozycje do aktualizacji:',
    ...lines,
    '',
    'Workflow najpierw pokaże podgląd (dotychczasowa grafika zostaje bez zmian do czasu zatwierdzenia) i poczeka na przycisk **Approve**.',
    '',
  ];

  return buildIssueResult(
    'UPDATE',
    title,
    headerLines,
    json,
    '{"operation":"UPDATE","updates":[]}',
    inlineImageCount,
  );
}

/** DELETE (odpowiednik DELETE po ID): trwale usuwa wybrane rzeczy z `src/data/customItems.json`. */
export function buildDeleteItemsIssueExport(items: PackingItem[]): IssueExportResult {
  const json = formatDeleteItemsJson(items);
  const titleCount = items.length === 1 ? items[0].name : `${items.length} rzeczy`;
  const title = `[custom-items] DELETE: ${titleCount}`;

  const itemListLines = items.map(
    (item) => `- **${item.name}** (\`${item.id}\`)${item.aiImage ? ` — grafika: \`${item.aiImage}\`` : ''}`,
  );
  const headerLines = [
    'Operacja **DELETE** — trwałe usunięcie wybranych własnych rzeczy z `src/data/customItems.json` przez GitHub Actions.',
    '',
    'Pozycje do usunięcia:',
    ...itemListLines,
    '',
    'Workflow najpierw pokaże podgląd i poczeka na zatwierdzenie przyciskiem **Approve** w GitHub Actions.',
    '',
  ];

  return buildIssueResult('DELETE', title, headerLines, json, '{"operation":"DELETE","ids":[]}');
}
