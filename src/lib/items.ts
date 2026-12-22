import type { PackingItem } from '../types';
import { PERSONS } from '../data/persons';

/** Stare formaty danych (z localStorage / starszych wersji chmurki) */
interface LegacyItem {
  id?: unknown;
  personId?: unknown;
  categoryId?: unknown;
  categoryIds?: unknown;
  quantities?: unknown;
  packedIn?: unknown;
  skippedIn?: unknown;
  packed?: unknown;
  name?: unknown;
  svgKey?: unknown;
  emoji?: unknown;
  quantity?: unknown;
  aiImage?: unknown;
  isCustom?: unknown;
}

const clampQty = (n: number) => Math.min(99, Math.max(1, Math.round(n)));

/**
 * Ujednolica dane do aktualnego formatu:
 * - brak `personId` (starsze wersje) → rzecz wspólna ("wspolne"),
 * - stary `categoryId` (string) → kategorie,
 * - stara `quantity` + `packed` → ilości i spakowanie PRZYPISANE do kategorii,
 * - scala duplikaty o tej samej nazwie I właścicielu w jedną rzecz
 *   (ta sama nazwa u różnych osób to osobne rzeczy).
 */
export function normalizeItems(raw: unknown): PackingItem[] {
  if (!Array.isArray(raw)) return [];

  const items: PackingItem[] = [];
  raw.forEach((entry, index) => {
    const legacy = entry as LegacyItem;
    if (!legacy || typeof legacy.name !== 'string' || !legacy.name.trim()) return;

    const categoryIds = readCategoryIds(legacy);
    const quantities = readQuantities(legacy, categoryIds);
    const skippedIn = readSkippedIn(legacy, categoryIds);

    items.push({
      id: typeof legacy.id === 'string' ? legacy.id : `${Date.now()}-${index}`,
      personId: readPersonId(legacy),
      categoryIds: Object.keys(quantities),
      quantities,
      packedIn: readPackedIn(legacy, categoryIds),
      ...(skippedIn.length > 0 ? { skippedIn } : {}),
      name: legacy.name,
      svgKey: typeof legacy.svgKey === 'string' ? legacy.svgKey : '',
      emoji: typeof legacy.emoji === 'string' ? legacy.emoji : '📦',
      ...(typeof legacy.aiImage === 'string' && legacy.aiImage ? { aiImage: legacy.aiImage } : {}),
      ...(legacy.isCustom === true ? { isCustom: true } : {}),
    });
  });

  return mergeSameNameItems(items);
}

/** Migracja starych ID kategorii (z Notion / starszych wersji aplikacji) do nowego układu */
const LEGACY_CATEGORY_MAP: Record<string, string> = {
  ogolne: 'wyjazd',
  turystyczne: 'wyjazd',
  zagranica: 'wyjazd',
  samolot: 'wyjazd',
  gospodarcze: 'wyjazd',
  higiena: 'wyjazd',
  leki: 'wyjazd',
  zabawa: 'wyjazd',
  rowery: 'rower',
  wycieczka: 'wycieczka_szkolna',
};

function remapCategory(cat: string): string {
  return LEGACY_CATEGORY_MAP[cat] ?? cat;
}

function readPersonId(legacy: LegacyItem): string {
  if (typeof legacy.personId === 'string' && PERSONS.some((p) => p.id === legacy.personId)) {
    return legacy.personId;
  }
  return 'wspolne';
}

function readCategoryIds(legacy: LegacyItem): string[] {
  let raw: string[] = [];
  if (Array.isArray(legacy.categoryIds)) {
    raw = legacy.categoryIds.filter((c): c is string => typeof c === 'string');
  } else if (typeof legacy.categoryId === 'string' && legacy.categoryId) {
    raw = [legacy.categoryId];
  }
  return [...new Set(raw.map(remapCategory))];
}

function readQuantities(legacy: LegacyItem, categoryIds: string[]): Record<string, number> {
  const result: Record<string, number> = {};

  if (legacy.quantities && typeof legacy.quantities === 'object') {
    for (const [key, value] of Object.entries(legacy.quantities)) {
      if (typeof value === 'number' && Number.isFinite(value)) {
        const remapped = remapCategory(key);
        result[remapped] = Math.max(result[remapped] ?? 0, clampQty(value));
      }
    }
  }

  const fallback = typeof legacy.quantity === 'number' ? clampQty(legacy.quantity) : 1;
  for (const categoryId of categoryIds) {
    if (!(categoryId in result)) result[categoryId] = fallback;
  }
  return result;
}

function readPackedIn(legacy: LegacyItem, categoryIds: string[]): string[] {
  if (Array.isArray(legacy.packedIn)) {
    const remapped = legacy.packedIn
      .filter((c): c is string => typeof c === 'string')
      .map(remapCategory);
    return [...new Set(remapped.filter((c) => categoryIds.includes(c)))];
  }
  // bardzo stary format: packed=true dotyczyło wszystkich kategorii rzeczy
  if (legacy.packed === true) return [...categoryIds];
  return [];
}

function readSkippedIn(legacy: LegacyItem, categoryIds: string[]): string[] {
  if (!Array.isArray(legacy.skippedIn)) return [];
  const remapped = legacy.skippedIn
    .filter((c): c is string => typeof c === 'string')
    .map(remapCategory);
  return [...new Set(remapped.filter((c) => categoryIds.includes(c)))];
}

/** Scala wpisy o identycznej nazwie i właścicielu: łączy kategorie, ilości (max) i spakowanie. */
function mergeSameNameItems(items: PackingItem[]): PackingItem[] {
  const byName = new Map<string, PackingItem>();

  for (const item of items) {
    const key = `${item.personId}\u0000${item.name.trim().toLowerCase()}`;
    const existing = byName.get(key);
    if (!existing) {
      byName.set(key, item);
      continue;
    }

    for (const [categoryId, qty] of Object.entries(item.quantities)) {
      existing.quantities[categoryId] = Math.max(existing.quantities[categoryId] ?? 0, qty);
    }
    existing.categoryIds = Object.keys(existing.quantities);
    existing.packedIn = [...new Set([...existing.packedIn, ...item.packedIn])];
    const mergedSkipped = [...new Set([...(existing.skippedIn ?? []), ...(item.skippedIn ?? [])])];
    if (mergedSkipped.length > 0) existing.skippedIn = mergedSkipped;
    if (!existing.svgKey && item.svgKey) existing.svgKey = item.svgKey;
    if (existing.emoji === '📦' && item.emoji !== '📦') existing.emoji = item.emoji;
    if (!existing.aiImage && item.aiImage) existing.aiImage = item.aiImage;
    if (item.isCustom) existing.isCustom = true;
  }

  return [...byName.values()];
}
