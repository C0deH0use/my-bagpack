import type {
  CatalogItem,
  ItemAssignment,
  PackingCardEntry,
  Person,
  PersonRelationDraft,
} from '../entities';
import { CATEGORIES } from '../../data/categories';
import { ALL_PERSONS_ID, SHARED_PERSON_ID } from './personService';
import { resolveVariantForItem } from './graphicService';

const VALID_CATEGORY_IDS = new Set(CATEGORIES.map((c) => c.id));
const clampQty = (n: number) => Math.min(99, Math.max(1, Math.round(n)));

export function makeAssignmentId(itemId: string, personId: string, categoryId: string): string {
  return `${itemId}__${personId}__${categoryId}`;
}

export function makeRelationKey(personId: string, itemId: string): string {
  return `${personId}::${itemId}`;
}

export function normalizeAssignments(raw: unknown): ItemAssignment[] {
  if (!Array.isArray(raw)) return [];

  const byKey = new Map<string, ItemAssignment>();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Partial<ItemAssignment>;
    if (typeof obj.itemId !== 'string' || !obj.itemId.trim()) continue;
    if (typeof obj.personId !== 'string' || !obj.personId.trim()) continue;
    if (typeof obj.categoryId !== 'string' || !VALID_CATEGORY_IDS.has(obj.categoryId)) continue;

    const itemId = obj.itemId.trim();
    const personId = obj.personId.trim();
    const categoryId = obj.categoryId;
    const id = makeAssignmentId(itemId, personId, categoryId);
    const quantity =
      typeof obj.quantity === 'number' && Number.isFinite(obj.quantity)
        ? clampQty(obj.quantity)
        : 1;
    const packed = obj.packed === true;
    const skipped = obj.skipped === true;

    byKey.set(id, {
      id,
      itemId,
      personId,
      categoryId,
      ...(typeof obj.variantId === 'string' && obj.variantId.trim()
        ? { variantId: obj.variantId.trim() }
        : {}),
      quantity,
      packed: skipped ? false : packed,
      ...(skipped ? { skipped: true } : {}),
    });
  }

  return [...byKey.values()];
}

export function cloneAssignments(assignments: ItemAssignment[]): ItemAssignment[] {
  return assignments.map((a) => ({ ...a }));
}

export function isAssignmentInPersonScope(
  personId: string,
  selectedPersonIds: string[],
  includeShared: boolean,
): boolean {
  if (personId === SHARED_PERSON_ID) return includeShared;
  return selectedPersonIds.includes(personId);
}

/** Zwraca karty do spakowania pogrupowane po (personId, itemId) dla wybranych kategorii i osób. */
export function buildPackingCards(params: {
  items: CatalogItem[];
  assignments: ItemAssignment[];
  persons: Person[];
  selectedCategoryIds: string[];
  selectedPersonIds: string[];
  includeShared: boolean;
  singlePersonId?: string | null;
}): PackingCardEntry[] {
  const {
    items,
    assignments,
    persons,
    selectedCategoryIds,
    selectedPersonIds,
    includeShared,
    singlePersonId,
  } = params;

  const catSet = new Set(selectedCategoryIds);
  const itemById = new Map(items.map((i) => [i.id, i]));
  const personById = new Map(persons.map((p) => [p.id, p]));

  const grouped = new Map<
    string,
    { item: CatalogItem; person: Person; rows: ItemAssignment[] }
  >();

  for (const a of assignments) {
    if (!catSet.has(a.categoryId)) continue;
    if (singlePersonId) {
      if (a.personId !== singlePersonId) continue;
    } else if (!isAssignmentInPersonScope(a.personId, selectedPersonIds, includeShared)) {
      continue;
    }

    const item = itemById.get(a.itemId);
    const person = personById.get(a.personId);
    if (!item || !person) continue;

    const key = makeRelationKey(person.id, item.id);
    const bucket = grouped.get(key);
    if (bucket) {
      bucket.rows.push(a);
    } else {
      grouped.set(key, { item, person, rows: [a] });
    }
  }

  // Zachowaj kolejność zgodną z kolejnością w katalogu i liście osób
  const itemOrder = new Map(items.map((i, idx) => [i.id, idx]));
  const personOrder = new Map(persons.map((p, idx) => [p.id, idx]));

  const cards: PackingCardEntry[] = [];
  for (const [key, { item, person, rows }] of grouped.entries()) {
    const activeCategoryIds = rows.map((r) => r.categoryId);
    const nonSkipped = rows.filter((r) => !r.skipped);
    const isSkipped = nonSkipped.length === 0;
    const isPacked = nonSkipped.length > 0 && nonSkipped.every((r) => r.packed);

    const qtySource = nonSkipped.length > 0 ? nonSkipped : rows;
    const quantity = Math.max(...qtySource.map((r) => r.quantity));

    // Wybierz wariant z aktywnej relacji (preferuj nieskipowaną w kolejności wybranych kategorii)
    const orderedRows = [...qtySource].sort(
      (a, b) => selectedCategoryIds.indexOf(a.categoryId) - selectedCategoryIds.indexOf(b.categoryId),
    );
    const chosenVariantId = orderedRows.find((r) => r.variantId)?.variantId;
    const resolvedVariant = resolveVariantForItem(item, chosenVariantId);

    cards.push({
      key,
      item,
      person,
      activeCategoryIds,
      resolvedVariant,
      quantity,
      isPacked,
      isSkipped,
    });
  }

  cards.sort((a, b) => {
    const pDiff = (personOrder.get(a.person.id) ?? 999) - (personOrder.get(b.person.id) ?? 999);
    if (pDiff !== 0) return pDiff;
    return (itemOrder.get(a.item.id) ?? 999) - (itemOrder.get(b.item.id) ?? 999);
  });

  return cards;
}

export function toggleAssignmentPacked(
  assignments: ItemAssignment[],
  itemId: string,
  personId: string,
  categoryIds: string[],
): ItemAssignment[] {
  const catSet = new Set(categoryIds);
  const matching = assignments.filter(
    (a) => a.itemId === itemId && a.personId === personId && catSet.has(a.categoryId),
  );
  if (matching.length === 0) return assignments;

  const allPacked = matching.every((a) => a.packed);
  const nextPacked = !allPacked;

  return assignments.map((a) => {
    if (a.itemId !== itemId || a.personId !== personId || !catSet.has(a.categoryId)) return a;
    const next: ItemAssignment = { ...a, packed: nextPacked };
    if (nextPacked) delete next.skipped;
    return next;
  });
}

export function toggleAssignmentSkipped(
  assignments: ItemAssignment[],
  itemId: string,
  personId: string,
  categoryIds: string[],
): ItemAssignment[] {
  const catSet = new Set(categoryIds);
  const matching = assignments.filter(
    (a) => a.itemId === itemId && a.personId === personId && catSet.has(a.categoryId),
  );
  if (matching.length === 0) return assignments;

  const allSkipped = matching.every((a) => a.skipped === true);
  const nextSkipped = !allSkipped;

  return assignments.map((a) => {
    if (a.itemId !== itemId || a.personId !== personId || !catSet.has(a.categoryId)) return a;
    if (nextSkipped) {
      return { ...a, packed: false, skipped: true };
    }
    const next: ItemAssignment = { ...a };
    delete next.skipped;
    return next;
  });
}

export function changeAssignmentQuantity(
  assignments: ItemAssignment[],
  itemId: string,
  personId: string,
  categoryIds: string[],
  delta: number,
): ItemAssignment[] {
  const catSet = new Set(categoryIds);
  const matching = assignments.filter(
    (a) => a.itemId === itemId && a.personId === personId && catSet.has(a.categoryId),
  );
  if (matching.length === 0) return assignments;

  const current = Math.max(...matching.map((a) => a.quantity));
  const nextQty = clampQty(current + delta);

  return assignments.map((a) => {
    if (a.itemId !== itemId || a.personId !== personId || !catSet.has(a.categoryId)) return a;
    return { ...a, quantity: nextQty };
  });
}

export function setAssignmentVariant(
  assignments: ItemAssignment[],
  itemId: string,
  personId: string,
  variantId: string,
  categoryIds?: string[],
): ItemAssignment[] {
  const catSet = categoryIds && categoryIds.length > 0 ? new Set(categoryIds) : null;
  return assignments.map((a) => {
    if (a.itemId !== itemId || a.personId !== personId) return a;
    if (catSet && !catSet.has(a.categoryId)) return a;
    return { ...a, variantId };
  });
}

export function toggleCategoryAssignment(
  assignments: ItemAssignment[],
  itemId: string,
  personId: string,
  categoryId: string,
  preferredVariantId?: string,
): ItemAssignment[] {
  const existing = assignments.find(
    (a) => a.itemId === itemId && a.personId === personId && a.categoryId === categoryId,
  );
  if (existing) {
    return assignments.filter((a) => a.id !== existing.id);
  }
  // Jeśli ta osoba ma już wariant wybrany w innej kategorii dla tego elementu — odziedzicz go
  const inheritedVariant =
    preferredVariantId ??
    assignments.find((a) => a.itemId === itemId && a.personId === personId && a.variantId)?.variantId;

  return [
    ...assignments,
    {
      id: makeAssignmentId(itemId, personId, categoryId),
      itemId,
      personId,
      categoryId,
      ...(inheritedVariant ? { variantId: inheritedVariant } : {}),
      quantity: 1,
      packed: false,
    },
  ];
}

export function unassignCategories(
  assignments: ItemAssignment[],
  itemId: string,
  personId: string,
  categoryIds: string[],
): ItemAssignment[] {
  const catSet = new Set(categoryIds);
  return assignments.filter(
    (a) => !(a.itemId === itemId && a.personId === personId && catSet.has(a.categoryId)),
  );
}

/**
 * Synchronizuje zestawienie relacji z formularza ItemModal dla danego elementu,
 * zachowując istniejące ilości oraz statusy spakowania/pominięcia dla nieusuniętych relacji.
 */
export function syncItemRelations(
  assignments: ItemAssignment[],
  itemId: string,
  relations: PersonRelationDraft[],
  validVariantIds: Set<string>,
  defaultVariantId: string,
): ItemAssignment[] {
  const prevById = new Map(
    assignments.filter((a) => a.itemId === itemId).map((a) => [a.id, a]),
  );
  const others = assignments.filter((a) => a.itemId !== itemId);
  const nextForItem: ItemAssignment[] = [];

  for (const rel of relations) {
    const safeVariantId = validVariantIds.has(rel.variantId) ? rel.variantId : defaultVariantId;
    const uniqueCats = [...new Set(rel.categoryIds.filter((c) => VALID_CATEGORY_IDS.has(c)))];
    for (const categoryId of uniqueCats) {
      const id = makeAssignmentId(itemId, rel.personId, categoryId);
      const prev = prevById.get(id);
      nextForItem.push({
        id,
        itemId,
        personId: rel.personId,
        categoryId,
        variantId: safeVariantId,
        quantity: prev?.quantity ?? 1,
        packed: prev?.packed ?? false,
        ...(prev?.skipped ? { skipped: true } : {}),
      });
    }
  }

  return [...others, ...nextForItem];
}

export function removeAssignmentsForItem(assignments: ItemAssignment[], itemId: string): ItemAssignment[] {
  return assignments.filter((a) => a.itemId !== itemId);
}

export function cleanupRemovedVariants(
  assignments: ItemAssignment[],
  itemId: string,
  validVariantIds: Set<string>,
  defaultVariantId: string,
): ItemAssignment[] {
  return assignments.map((a) => {
    if (a.itemId !== itemId) return a;
    if (a.variantId && !validVariantIds.has(a.variantId)) {
      return { ...a, variantId: defaultVariantId };
    }
    return a;
  });
}

export function resetAssignments(
  assignments: ItemAssignment[],
  categoryIds: string[],
  personFilter: string[] = [ALL_PERSONS_ID],
): ItemAssignment[] {
  const resetAllCats = categoryIds.includes('all');
  const catSet = new Set(categoryIds);
  const resetAllPersons = personFilter.includes(ALL_PERSONS_ID);
  const personSet = new Set(personFilter);

  return assignments.map((a) => {
    if (!resetAllPersons && !personSet.has(a.personId)) return a;
    if (!resetAllCats && !catSet.has(a.categoryId)) return a;
    const next: ItemAssignment = { ...a, packed: false };
    delete next.skipped;
    return next;
  });
}

export function restoreSkippedAssignments(
  assignments: ItemAssignment[],
  categoryIds: string[],
): ItemAssignment[] {
  const restoreAll = categoryIds.includes('all');
  const catSet = new Set(categoryIds);

  return assignments.map((a) => {
    if (!a.skipped) return a;
    if (!restoreAll && !catSet.has(a.categoryId)) return a;
    const next: ItemAssignment = { ...a };
    delete next.skipped;
    return next;
  });
}
