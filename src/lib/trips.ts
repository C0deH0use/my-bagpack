import type { PackingItem, TripPreset } from '../types';
import { CATEGORIES } from '../data/categories';
import { ALL_PERSONS_ID, FAMILY_MEMBERS } from '../data/persons';

const VALID_CATEGORY_IDS = new Set(CATEGORIES.map((c) => c.id));
const VALID_PERSON_IDS = new Set([ALL_PERSONS_ID, 'none', ...FAMILY_MEMBERS.map((p) => p.id)]);

const clampQty = (n: number) => Math.min(99, Math.max(1, Math.round(n)));

export interface TripPresetFormValues {
  name: string;
  icon: string;
  notes?: string;
  categoryIds: string[];
  personId: string;
  includeShared: boolean;
  skippedItemIds: string[];
  quantities: Record<string, number>;
}

/** Sprawdza czy lista kategorii szablonu zawiera poprawne ID; jeśli nie, wraca do ['wyjazd']. */
function sanitizeCategoryIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return ['wyjazd'];
  const unique = [...new Set(raw.filter((c): c is string => typeof c === 'string' && VALID_CATEGORY_IDS.has(c)))];
  return unique.length > 0 ? unique : ['wyjazd'];
}

function sanitizePersonId(raw: unknown): string {
  if (typeof raw === 'string' && VALID_PERSON_IDS.has(raw)) return raw;
  return ALL_PERSONS_ID;
}

function sanitizeQuantities(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      result[key] = clampQty(value);
    }
  }
  return result;
}

/** Ujednolica tablicę szablonów z localStorage, pliku JSON lub Gist. */
export function normalizeTrips(raw: unknown): TripPreset[] {
  if (!Array.isArray(raw)) return [];
  const now = new Date().toISOString();
  const result: TripPreset[] = [];
  const seenIds = new Set<string>();

  raw.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object') return;
    const obj = entry as Partial<TripPreset>;
    if (typeof obj.name !== 'string' || !obj.name.trim()) return;

    let id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `trip-${Date.now()}-${index}`;
    if (seenIds.has(id)) {
      id = `${id}-${index}`;
    }
    seenIds.add(id);

    const skippedItemIds = Array.isArray(obj.skippedItemIds)
      ? [...new Set(obj.skippedItemIds.filter((s): s is string => typeof s === 'string'))]
      : [];

    const notes = typeof obj.notes === 'string' && obj.notes.trim() ? obj.notes.trim() : undefined;

    result.push({
      id,
      name: obj.name.trim(),
      icon: typeof obj.icon === 'string' && obj.icon.trim() ? obj.icon.trim() : '🧳',
      ...(notes ? { notes } : {}),
      categoryIds: sanitizeCategoryIds(obj.categoryIds),
      personId: sanitizePersonId(obj.personId),
      includeShared: typeof obj.includeShared === 'boolean' ? obj.includeShared : true,
      skippedItemIds,
      quantities: sanitizeQuantities(obj.quantities),
      createdAt: typeof obj.createdAt === 'string' && obj.createdAt ? obj.createdAt : now,
      updatedAt: typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : now,
    });
  });

  return result;
}

/**
 * Zwraca nową listę rzeczy po zastosowaniu szablonu wyjazdu:
 * - dla kategorii z szablonu nadpisuje pominięcia (`skippedIn`) i ilości (`quantities`),
 * - rzeczy poza kategoriami szablonu pozostają nietknięte,
 * - jeśli `clearPacked === true`, odznacza również spakowanie w kategoriach szablonu.
 */
export function applyTripPresetToItems(
  items: PackingItem[],
  preset: TripPreset,
  options: { clearPacked?: boolean } = {},
): PackingItem[] {
  const targetCatSet = new Set(preset.categoryIds);
  const skippedSet = new Set(preset.skippedItemIds);
  const clearPacked = Boolean(options.clearPacked);

  return items.map((item) => {
    const affectedCats = item.categoryIds.filter((c) => targetCatSet.has(c));
    if (affectedCats.length === 0) return item;

    const isSkipped = skippedSet.has(item.id);
    const affectedSet = new Set(affectedCats);

    // Pominięcia: w kategoriach szablonu nadpisujemy według preset.skippedItemIds
    const otherSkipped = (item.skippedIn ?? []).filter((c) => !affectedSet.has(c));
    const nextSkipped = isSkipped ? [...otherSkipped, ...affectedCats] : otherSkipped;

    // Spakowanie: pominięte lub przy clearPacked odznaczamy w kategoriach szablonu
    const nextPacked =
      isSkipped || clearPacked
        ? item.packedIn.filter((c) => !affectedSet.has(c))
        : item.packedIn;

    // Ilości: jeśli szablon definiuje ilość dla tej rzeczy, nadpisujemy w kategoriach szablonu
    let nextQuantities = item.quantities;
    const presetQty = preset.quantities[item.id];
    if (typeof presetQty === 'number' && Number.isFinite(presetQty)) {
      const clamped = clampQty(presetQty);
      nextQuantities = { ...item.quantities };
      for (const catId of affectedCats) {
        nextQuantities[catId] = clamped;
      }
    }

    const updated: PackingItem = {
      ...item,
      quantities: nextQuantities,
      packedIn: nextPacked,
    };
    if (nextSkipped.length > 0) updated.skippedIn = nextSkipped;
    else delete updated.skippedIn;
    return updated;
  });
}

/**
 * Zbiera bieżący stan wybranych kategorii/osoby jako dane do nowego lub aktualizowanego szablonu.
 */
export function snapshotViewToTripData(
  items: PackingItem[],
  categoryIds: string[],
  personId: string,
  includeShared: boolean,
): Pick<TripPresetFormValues, 'categoryIds' | 'personId' | 'includeShared' | 'skippedItemIds' | 'quantities'> {
  const safeCats = categoryIds.length > 0 ? [...categoryIds] : ['wyjazd'];
  const skippedItemIds: string[] = [];
  const quantities: Record<string, number> = {};

  for (const item of items) {
    const activeCats = safeCats.filter((c) => item.categoryIds.includes(c));
    if (activeCats.length === 0) continue;

    // Czy rzecz jest w bieżącym kontekście osoby?
    const inPersonScope =
      personId === ALL_PERSONS_ID
        ? includeShared || item.personId !== 'wspolne'
        : personId === 'none'
          ? includeShared && item.personId === 'wspolne'
          : item.personId === personId || (includeShared && item.personId === 'wspolne');

    if (!inPersonScope) continue;

    const itemSkipped = item.skippedIn ?? [];
    if (activeCats.every((c) => itemSkipped.includes(c))) {
      skippedItemIds.push(item.id);
    }

    const maxQty = Math.max(...activeCats.map((c) => item.quantities[c] ?? 1));
    if (maxQty > 1) {
      quantities[item.id] = clampQty(maxQty);
    }
  }

  return {
    categoryIds: safeCats,
    personId,
    includeShared,
    skippedItemIds,
    quantities,
  };
}

/** Generuje link do natychmiastowego otwarcia konkretnego szablonu na innym urządzeniu. */
export function buildTripShareUrl(tripId: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set('trip', tripId);
  return url.toString();
}
