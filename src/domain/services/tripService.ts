import type { ItemAssignment, Person, TripPreset } from '../entities';
import { CATEGORIES } from '../../data/categories';
import { isAssignmentInPersonScope, makeRelationKey } from './assignmentService';
import { ALL_PERSONS_ID, getFamilyMembers, getSharedPerson } from './personService';

const VALID_CATEGORY_IDS = new Set(CATEGORIES.map((c) => c.id));
const clampQty = (n: number) => Math.min(99, Math.max(1, Math.round(n)));

export interface TripPresetFormValues {
  name: string;
  icon: string;
  notes?: string;
  categoryIds: string[];
  personIds: string[];
  includeShared: boolean;
  skippedKeys: string[];
  quantities: Record<string, number>;
  variantOverrides?: Record<string, string>;
  easterEggCategoryId?: string;
}

export function formatTripPersonsLabel(
  persons: Person[],
  personIds: string[],
  includeShared: boolean,
): string {
  const familyMembers = getFamilyMembers(persons);
  const sharedPerson = getSharedPerson(persons);
  const selectedMembers = familyMembers.filter((p) => personIds.includes(p.id));
  const isAllFamily = familyMembers.length > 0 && selectedMembers.length === familyMembers.length;

  if (isAllFamily) {
    return includeShared ? '👥 Wszyscy' : '👥 Rodzina (bez wspólnych)';
  }
  if (selectedMembers.length === 0) {
    return includeShared ? `${sharedPerson.icon} Tylko wspólne` : '— Brak osób';
  }
  const names = selectedMembers.map((m) => `${m.icon} ${m.name}`).join(' + ');
  return includeShared ? `${names} + ${sharedPerson.icon} ${sharedPerson.name}` : names;
}

function sanitizeCategoryIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return ['wyjazd'];
  const unique = [...new Set(raw.filter((c): c is string => typeof c === 'string' && VALID_CATEGORY_IDS.has(c)))];
  return unique.length > 0 ? unique : ['wyjazd'];
}

function sanitizePersonIds(
  persons: Person[],
  rawPersonIds: unknown,
  legacyPersonId: unknown,
  includeShared: boolean,
): string[] {
  const familyMembers = getFamilyMembers(persons);
  const validIds = new Set(familyMembers.map((p) => p.id));

  if (Array.isArray(rawPersonIds)) {
    const selected = new Set(
      rawPersonIds.filter((p): p is string => typeof p === 'string' && validIds.has(p)),
    );
    const ordered = familyMembers.map((m) => m.id).filter((id) => selected.has(id));
    if (ordered.length > 0 || includeShared) return ordered;
    return familyMembers.map((m) => m.id);
  }

  if (typeof legacyPersonId === 'string') {
    if (legacyPersonId === ALL_PERSONS_ID) return familyMembers.map((m) => m.id);
    if (legacyPersonId === 'none') return includeShared ? [] : familyMembers.map((m) => m.id);
    if (validIds.has(legacyPersonId)) return [legacyPersonId];
  }

  return familyMembers.map((m) => m.id);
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

function sanitizeVariantOverrides(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'string' && value.trim()) {
      result[key] = value.trim();
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

export function normalizeTrips(raw: unknown, persons: Person[]): TripPreset[] {
  if (!Array.isArray(raw)) return [];
  const now = new Date().toISOString();
  const result: TripPreset[] = [];
  const seenIds = new Set<string>();

  raw.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object') return;
    const obj = entry as Partial<TripPreset> & { personId?: unknown };
    if (typeof obj.name !== 'string' || !obj.name.trim()) return;

    let id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `trip-${Date.now()}-${index}`;
    if (seenIds.has(id)) id = `${id}-${index}`;
    seenIds.add(id);

    const skippedKeys = Array.isArray(obj.skippedKeys)
      ? [...new Set(obj.skippedKeys.filter((s): s is string => typeof s === 'string'))]
      : [];

    const notes = typeof obj.notes === 'string' && obj.notes.trim() ? obj.notes.trim() : undefined;
    const includeShared = typeof obj.includeShared === 'boolean' ? obj.includeShared : true;
    const variantOverrides = sanitizeVariantOverrides(obj.variantOverrides);

    result.push({
      id,
      name: obj.name.trim(),
      icon: typeof obj.icon === 'string' && obj.icon.trim() ? obj.icon.trim() : '🧳',
      ...(notes ? { notes } : {}),
      categoryIds: sanitizeCategoryIds(obj.categoryIds),
      personIds: sanitizePersonIds(persons, obj.personIds, obj.personId, includeShared),
      includeShared,
      skippedKeys,
      quantities: sanitizeQuantities(obj.quantities),
      ...(variantOverrides ? { variantOverrides } : {}),
      ...(typeof obj.easterEggCategoryId === 'string' &&
      (obj.easterEggCategoryId === 'none' || VALID_CATEGORY_IDS.has(obj.easterEggCategoryId))
        ? { easterEggCategoryId: obj.easterEggCategoryId }
        : {}),
      createdAt: typeof obj.createdAt === 'string' && obj.createdAt ? obj.createdAt : now,
      updatedAt: typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : now,
    });
  });

  return result;
}

export function applyTripPresetToAssignments(
  assignments: ItemAssignment[],
  preset: TripPreset,
  options: { clearPacked?: boolean } = {},
): ItemAssignment[] {
  const catSet = new Set(preset.categoryIds);
  const skippedSet = new Set(preset.skippedKeys);
  const clearPacked = Boolean(options.clearPacked);

  return assignments.map((a) => {
    if (!catSet.has(a.categoryId)) return a;
    if (!isAssignmentInPersonScope(a.personId, preset.personIds, preset.includeShared)) return a;

    const relKey = makeRelationKey(a.personId, a.itemId);
    const isSkipped = skippedSet.has(relKey);
    const presetQty = preset.quantities[relKey];
    const presetVariant = preset.variantOverrides?.[relKey];

    const next: ItemAssignment = {
      ...a,
      quantity:
        typeof presetQty === 'number' && Number.isFinite(presetQty)
          ? clampQty(presetQty)
          : a.quantity,
      packed: isSkipped || clearPacked ? false : a.packed,
      ...(presetVariant ? { variantId: presetVariant } : {}),
    };
    if (isSkipped) next.skipped = true;
    else delete next.skipped;

    return next;
  });
}

export function snapshotViewToTripData(
  assignments: ItemAssignment[],
  persons: Person[],
  categoryIds: string[],
  personIds: string[],
  includeShared: boolean,
): Pick<
  TripPresetFormValues,
  'categoryIds' | 'personIds' | 'includeShared' | 'skippedKeys' | 'quantities' | 'variantOverrides'
> {
  const safeCats = categoryIds.length > 0 ? [...categoryIds] : ['wyjazd'];
  const catSet = new Set(safeCats);
  const familyMembers = getFamilyMembers(persons);
  const validSet = new Set(personIds.filter((id) => familyMembers.some((m) => m.id === id)));
  const orderedPersonIds = familyMembers.map((m) => m.id).filter((id) => validSet.has(id));
  const safePersonIds =
    orderedPersonIds.length > 0 || includeShared ? orderedPersonIds : familyMembers.map((m) => m.id);

  // Grupuj po relacji osoba::element w zakresie wybranych kategorii
  const byRel = new Map<string, ItemAssignment[]>();
  for (const a of assignments) {
    if (!catSet.has(a.categoryId)) continue;
    if (!isAssignmentInPersonScope(a.personId, safePersonIds, includeShared)) continue;
    const key = makeRelationKey(a.personId, a.itemId);
    const list = byRel.get(key);
    if (list) list.push(a);
    else byRel.set(key, [a]);
  }

  const skippedKeys: string[] = [];
  const quantities: Record<string, number> = {};
  const variantOverrides: Record<string, string> = {};

  for (const [key, rows] of byRel.entries()) {
    if (rows.every((r) => r.skipped === true)) {
      skippedKeys.push(key);
    }
    const maxQty = Math.max(...rows.map((r) => r.quantity));
    if (maxQty > 1) {
      quantities[key] = clampQty(maxQty);
    }
    const vId = rows.find((r) => r.variantId)?.variantId;
    if (vId) {
      variantOverrides[key] = vId;
    }
  }

  return {
    categoryIds: safeCats,
    personIds: safePersonIds,
    includeShared,
    skippedKeys,
    quantities,
    ...(Object.keys(variantOverrides).length > 0 ? { variantOverrides } : {}),
  };
}

export function buildTripShareUrl(tripId: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set('trip', tripId);
  return url.toString();
}
