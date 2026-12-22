import type { PackingItem, TripPreset } from '../types';
import { CATEGORIES } from '../data/categories';
import { ALL_PERSONS_ID, FAMILY_MEMBERS, SHARED_PERSON, SHARED_PERSON_ID } from '../data/persons';

const VALID_CATEGORY_IDS = new Set(CATEGORIES.map((c) => c.id));
const FAMILY_MEMBER_IDS = FAMILY_MEMBERS.map((p) => p.id);
const VALID_FAMILY_MEMBER_IDS = new Set(FAMILY_MEMBER_IDS);

export const ALL_FAMILY_MEMBER_IDS: string[] = [...FAMILY_MEMBER_IDS];

const clampQty = (n: number) => Math.min(99, Math.max(1, Math.round(n)));

export interface TripPresetFormValues {
  name: string;
  icon: string;
  notes?: string;
  categoryIds: string[];
  personIds: string[];
  includeShared: boolean;
  skippedItemIds: string[];
  quantities: Record<string, number>;
}

/** Sprawdza czy rzecz należy do wybranego zestawu osób (+ opcjonalnie rzeczy wspólnych). */
export function isItemInPersonScope(
  item: PackingItem,
  personIds: string[],
  includeShared: boolean,
): boolean {
  if (item.personId === SHARED_PERSON_ID) return includeShared;
  return personIds.includes(item.personId);
}

/** Czytelna etykieta uczestników wyjazdu do list i potwierdzeń. */
export function formatTripPersonsLabel(personIds: string[], includeShared: boolean): string {
  const members = FAMILY_MEMBERS.filter((p) => personIds.includes(p.id));
  const isAllFamily = members.length === FAMILY_MEMBERS.length;

  if (isAllFamily) {
    return includeShared ? '👥 Wszyscy' : '👥 Rodzina (bez wspólnych)';
  }
  if (members.length === 0) {
    return includeShared ? `${SHARED_PERSON.icon} Tylko wspólne` : '— Brak osób';
  }
  const names = members.map((m) => `${m.icon} ${m.name}`).join(' + ');
  return includeShared ? `${names} + ${SHARED_PERSON.icon} Wspólne` : names;
}

/** Sprawdza czy lista kategorii szablonu zawiera poprawne ID; jeśli nie, wraca do ['wyjazd']. */
function sanitizeCategoryIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return ['wyjazd'];
  const unique = [...new Set(raw.filter((c): c is string => typeof c === 'string' && VALID_CATEGORY_IDS.has(c)))];
  return unique.length > 0 ? unique : ['wyjazd'];
}

/** Normalizuje tablicę uczestników oraz migruje starsze pole `personId`. */
function sanitizePersonIds(rawPersonIds: unknown, legacyPersonId: unknown, includeShared: boolean): string[] {
  if (Array.isArray(rawPersonIds)) {
    const valid = new Set(
      rawPersonIds.filter((p): p is string => typeof p === 'string' && VALID_FAMILY_MEMBER_IDS.has(p)),
    );
    const ordered = FAMILY_MEMBER_IDS.filter((id) => valid.has(id));
    if (ordered.length > 0 || includeShared) return ordered;
    return [...FAMILY_MEMBER_IDS];
  }

  if (typeof legacyPersonId === 'string') {
    if (legacyPersonId === ALL_PERSONS_ID) return [...FAMILY_MEMBER_IDS];
    if (legacyPersonId === 'none') return includeShared ? [] : [...FAMILY_MEMBER_IDS];
    if (VALID_FAMILY_MEMBER_IDS.has(legacyPersonId)) return [legacyPersonId];
  }

  return [...FAMILY_MEMBER_IDS];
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
    const obj = entry as Partial<TripPreset> & { personId?: unknown };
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
    const includeShared = typeof obj.includeShared === 'boolean' ? obj.includeShared : true;

    result.push({
      id,
      name: obj.name.trim(),
      icon: typeof obj.icon === 'string' && obj.icon.trim() ? obj.icon.trim() : '🧳',
      ...(notes ? { notes } : {}),
      categoryIds: sanitizeCategoryIds(obj.categoryIds),
      personIds: sanitizePersonIds(obj.personIds, obj.personId, includeShared),
      includeShared,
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
 * - zmienia wyłącznie rzeczy należące do kategorii ORAZ uczestników szablonu,
 * - rzeczy innych osób i spoza kategorii pozostają nietknięte,
 * - jeśli `clearPacked === true`, odznacza również spakowanie w zakresie szablonu.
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
    if (!isItemInPersonScope(item, preset.personIds, preset.includeShared)) return item;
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
 * Zbiera bieżący stan wybranych kategorii i osób jako dane do nowego lub aktualizowanego szablonu.
 */
export function snapshotViewToTripData(
  items: PackingItem[],
  categoryIds: string[],
  personIds: string[],
  includeShared: boolean,
): Pick<TripPresetFormValues, 'categoryIds' | 'personIds' | 'includeShared' | 'skippedItemIds' | 'quantities'> {
  const safeCats = categoryIds.length > 0 ? [...categoryIds] : ['wyjazd'];
  const validSet = new Set(personIds.filter((id) => VALID_FAMILY_MEMBER_IDS.has(id)));
  const orderedPersonIds = FAMILY_MEMBER_IDS.filter((id) => validSet.has(id));
  const safePersonIds = orderedPersonIds.length > 0 || includeShared ? orderedPersonIds : [...FAMILY_MEMBER_IDS];
  const skippedItemIds: string[] = [];
  const quantities: Record<string, number> = {};

  for (const item of items) {
    const activeCats = safeCats.filter((c) => item.categoryIds.includes(c));
    if (activeCats.length === 0) continue;
    if (!isItemInPersonScope(item, safePersonIds, includeShared)) continue;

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
    personIds: safePersonIds,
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
