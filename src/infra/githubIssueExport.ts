import type { CatalogItem, GraphicVariant } from '../domain/entities';
import { resolveExportableSrc } from '../domain/services/graphicService';

export const GITHUB_REPO_OWNER = 'C0deH0use';
export const GITHUB_REPO_NAME = 'my-bagpack';
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}`;

const MAX_ISSUE_URL_LENGTH = 6500;

export type IssueOperation = 'CREATE' | 'UPDATE' | 'DELETE';

export interface RepoCustomItem {
  id: string;
  name: string;
  defaultVariantId: string;
  variants: GraphicVariant[];
}

export interface VariantAiRequest {
  variantId: string;
  imagePrompt?: string;
}

export interface UpdateCustomItemInput {
  id: string;
  item: CatalogItem;
  generateVariants?: VariantAiRequest[];
}

export interface CreateIssuePayload {
  operation: 'CREATE';
  items: RepoCustomItem[];
  generateVariants?: Array<{ itemId: string; variantId: string; imagePrompt?: string }>;
}

export interface UpdateIssuePayload {
  operation: 'UPDATE';
  updates: Array<{
    id: string;
    item: RepoCustomItem;
    generateVariants?: VariantAiRequest[];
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
  needsClipboardPaste: boolean;
  inlineImageCount: number;
}

export function toRepoCustomItem(
  item: CatalogItem,
  options?: { omitVariantIds?: Set<string> },
): RepoCustomItem {
  const variants: GraphicVariant[] = item.variants.map((v) => {
    const omit = options?.omitVariantIds?.has(v.id);
    const src = omit ? 'emoji:📦' : resolveExportableSrc(v.src);
    return {
      id: v.id,
      ...(v.label?.trim() ? { label: v.label.trim() } : {}),
      src,
    };
  });

  return {
    id: item.id,
    name: item.name.trim(),
    defaultVariantId: item.defaultVariantId || variants[0]?.id || 'default',
    variants,
  };
}

export function formatCreateItemsJson(
  items: CatalogItem[],
  generateVariants?: Array<{ itemId: string; variantId: string; imagePrompt?: string }>,
): string {
  const omitByItem = new Map<string, Set<string>>();
  for (const req of generateVariants ?? []) {
    if (!omitByItem.has(req.itemId)) omitByItem.set(req.itemId, new Set());
    omitByItem.get(req.itemId)!.add(req.variantId);
  }

  const cleanRequests = (generateVariants ?? []).map((r) => ({
    itemId: r.itemId,
    variantId: r.variantId,
    ...(r.imagePrompt?.trim() ? { imagePrompt: r.imagePrompt.trim() } : {}),
  }));

  const payload: CreateIssuePayload = {
    operation: 'CREATE',
    items: items.map((item) => toRepoCustomItem(item, { omitVariantIds: omitByItem.get(item.id) })),
    ...(cleanRequests.length > 0 ? { generateVariants: cleanRequests } : {}),
  };
  return JSON.stringify(payload, null, 2);
}

export function formatUpdateItemsJson(updates: UpdateCustomItemInput[]): string {
  const payload: UpdateIssuePayload = {
    operation: 'UPDATE',
    updates: updates.map(({ id, item, generateVariants }) => {
      const omitSet = new Set((generateVariants ?? []).map((g) => g.variantId));
      const cleanReqs = (generateVariants ?? []).map((g) => ({
        variantId: g.variantId,
        ...(g.imagePrompt?.trim() ? { imagePrompt: g.imagePrompt.trim() } : {}),
      }));
      return {
        id,
        item: toRepoCustomItem(item, { omitVariantIds: omitSet }),
        ...(cleanReqs.length > 0 ? { generateVariants: cleanReqs } : {}),
      };
    }),
  };
  return JSON.stringify(payload, null, 2);
}

export function formatDeleteItemsJson(items: CatalogItem[]): string {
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

function countInlineDataImages(items: RepoCustomItem[]): number {
  return items.reduce(
    (sum, item) => sum + item.variants.filter((v) => v.src.startsWith('data:image/')).length,
    0,
  );
}

export function buildCreateItemsIssueExport(
  items: CatalogItem[],
  generateVariants?: Array<{ itemId: string; variantId: string; imagePrompt?: string }>,
): IssueExportResult {
  const json = formatCreateItemsJson(items, generateVariants);
  const parsed = JSON.parse(json) as CreateIssuePayload;
  const inlineImageCount = countInlineDataImages(parsed.items);
  const titleCount = parsed.items.length === 1 ? parsed.items[0].name : `${parsed.items.length} rzeczy`;
  const title = `[custom-items] CREATE: ${titleCount}`;

  const promptNotes = (generateVariants ?? [])
    .filter((g) => g.imagePrompt?.trim())
    .map((g) => `> Opis grafiki AI (${g.variantId}): „${g.imagePrompt!.trim()}”`);

  const headerLines = [
    'Operacja **CREATE** — dodanie nowych elementów / wariantów do `src/data/items.json` przez GitHub Actions.',
    '',
    ...promptNotes,
    ...(promptNotes.length > 0 ? [''] : []),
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

export function buildUpdateItemsIssueExport(updates: UpdateCustomItemInput[]): IssueExportResult {
  const json = formatUpdateItemsJson(updates);
  const parsed = JSON.parse(json) as UpdateIssuePayload;
  const inlineImageCount = countInlineDataImages(parsed.updates.map((u) => u.item));
  const titleCount = updates.length === 1 ? updates[0].item.name : `${updates.length} rzeczy`;
  const title = `[custom-items] UPDATE: ${titleCount}`;

  const lines = updates.map((u) => {
    const genCount = u.generateVariants?.length ?? 0;
    const promptNote = (u.generateVariants ?? [])
      .filter((g) => g.imagePrompt?.trim())
      .map((g) => `„${g.imagePrompt!.trim()}”`)
      .join(', ');
    return `- **${u.item.name}** (\`${u.id}\`)${genCount > 0 ? ` — *wygeneruj AI (${genCount} war.)*` : ''}${promptNote ? ` *(opis: ${promptNote})*` : ''}`;
  });

  const headerLines = [
    'Operacja **UPDATE** — aktualizacja elementu i wariantów graficznych w `src/data/items.json` przez GitHub Actions.',
    '',
    'Pozycje do aktualizacji:',
    ...lines,
    '',
    'Workflow najpierw pokaże podgląd i poczeka na przycisk **Approve**.',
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

export function buildDeleteItemsIssueExport(items: CatalogItem[]): IssueExportResult {
  const json = formatDeleteItemsJson(items);
  const titleCount = items.length === 1 ? items[0].name : `${items.length} rzeczy`;
  const title = `[custom-items] DELETE: ${titleCount}`;

  const itemListLines = items.map((item) => {
    const imgs = item.variants.map((v) => v.src).filter((s) => s.startsWith('/items/'));
    return `- **${item.name}** (\`${item.id}\`)${imgs.length > 0 ? ` — grafiki: ${imgs.map((p) => `\`${p}\``).join(', ')}` : ''}`;
  });
  const headerLines = [
    'Operacja **DELETE** — trwałe usunięcie wybranych elementów z `src/data/items.json` przez GitHub Actions.',
    '',
    'Pozycje do usunięcia:',
    ...itemListLines,
    '',
    'Workflow najpierw pokaże podgląd i poczeka na zatwierdzenie przyciskiem **Approve**.',
    '',
  ];

  return buildIssueResult('DELETE', title, headerLines, json, '{"operation":"DELETE","ids":[]}');
}
