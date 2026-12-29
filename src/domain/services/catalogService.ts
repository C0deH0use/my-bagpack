import type { CatalogItem } from '../entities';
import { normalizeVariants } from './graphicService';

export function normalizeCatalogItems(raw: unknown): CatalogItem[] {
  if (!Array.isArray(raw)) return [];

  const byId = new Map<string, CatalogItem>();
  raw.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object') return;
    const obj = entry as Partial<CatalogItem>;
    if (typeof obj.name !== 'string' || !obj.name.trim()) return;

    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `item-${Date.now()}-${index}`;
    const { variants, defaultVariantId } = normalizeVariants(obj.variants, obj.defaultVariantId);
    const author = typeof obj.author === 'string' && obj.author.trim() ? obj.author.trim() : undefined;
    const issueNumber =
      typeof obj.issueNumber === 'number' && Number.isInteger(obj.issueNumber) && obj.issueNumber > 0
        ? obj.issueNumber
        : undefined;

    byId.set(id, {
      id,
      name: obj.name.trim(),
      defaultVariantId,
      variants,
      ...(author ? { author } : {}),
      ...(issueNumber !== undefined ? { issueNumber } : {}),
    });
  });

  return [...byId.values()];
}

function upgradePendingImagesFromRepo(item: CatalogItem, repoItem: CatalogItem | undefined): CatalogItem {
  const cloned = cloneCatalogItem(item);
  if (!repoItem) return cloned;

  const repoVarById = new Map(repoItem.variants.map((v) => [v.id, v]));
  cloned.variants = cloned.variants.map((v) => {
    const rv = repoVarById.get(v.id);
    if (rv?.src.startsWith('/items/') && (v.src === 'emoji:📦' || v.src.startsWith('svg:'))) {
      return { ...v, src: rv.src };
    }
    return v;
  });
  if (!cloned.author && repoItem.author) cloned.author = repoItem.author;
  if (cloned.issueNumber === undefined && repoItem.issueNumber !== undefined) {
    cloned.issueNumber = repoItem.issueNumber;
  }
  return cloned;
}

/**
 * Scala zapisany katalog użytkownika z jednolitym katalogiem repozytorium (`items.json`).
 * Wpisy użytkownika o tym samym ID zachowują lokalne zmiany, przy czym tymczasowy
 * placeholder `emoji:📦` lub starszy wektor `svg:...` zostają automatycznie zastąpione
 * wygenerowaną grafiką `/items/...` z repo (dla tego samego ID wariantu).
 * Nowe elementy z repozytorium (nieobecne w `deletedIds`) są automatycznie dopisywane.
 */
export function mergeCatalogWithRepo(
  repoItems: CatalogItem[],
  storedItems: CatalogItem[],
  deletedIds: Iterable<string> = [],
): CatalogItem[] {
  const deletedSet = new Set(deletedIds);
  const repoById = new Map(repoItems.map((i) => [i.id, i]));
  const byId = new Map<string, CatalogItem>();

  for (const item of storedItems) {
    if (deletedSet.has(item.id)) continue;
    byId.set(item.id, upgradePendingImagesFromRepo(item, repoById.get(item.id)));
  }

  for (const repoItem of repoItems) {
    if (deletedSet.has(repoItem.id) || byId.has(repoItem.id)) continue;
    byId.set(repoItem.id, cloneCatalogItem(repoItem));
  }

  return [...byId.values()];
}

export function cloneCatalogItem(item: CatalogItem): CatalogItem {
  return {
    id: item.id,
    name: item.name,
    defaultVariantId: item.defaultVariantId,
    variants: item.variants.map((v) => ({ ...v })),
    ...(item.author ? { author: item.author } : {}),
    ...(item.issueNumber !== undefined ? { issueNumber: item.issueNumber } : {}),
  };
}

export function upsertCatalogItem(items: CatalogItem[], item: CatalogItem): CatalogItem[] {
  const exists = items.some((i) => i.id === item.id);
  if (exists) {
    return items.map((i) => (i.id === item.id ? cloneCatalogItem(item) : i));
  }
  return [...items, cloneCatalogItem(item)];
}

export function removeCatalogItem(items: CatalogItem[], id: string): CatalogItem[] {
  return items.filter((i) => i.id !== id);
}
