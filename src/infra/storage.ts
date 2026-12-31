import type { CatalogItem, ItemAssignment, Person, TripPreset } from '../domain/entities';
import { mergeCatalogWithRepo, normalizeCatalogItems } from '../domain/services/catalogService';
import { normalizeAssignments } from '../domain/services/assignmentService';
import { normalizePersons } from '../domain/services/personService';
import { normalizeTrips } from '../domain/services/tripService';

const PERSONS_STORAGE_KEY = 'mpc_persons_v1';
const CATALOG_ITEMS_STORAGE_KEY = 'mpc_catalog_items_v1';
const LEGACY_CUSTOM_ITEMS_STORAGE_KEY = 'mpc_custom_items_v2';
const DELETED_ITEM_IDS_STORAGE_KEY = 'mpc_deleted_item_ids_v1';
const ASSIGNMENTS_STORAGE_KEY = 'mpc_assignments_v1';
const TRIPS_STORAGE_KEY = 'mpc_trips_v2';
const DISMISSED_DEFAULT_TRIPS_KEY = 'mpc_dismissed_default_trips_v1';

export function loadStoredPersons(fallback: Person[]): Person[] {
  try {
    const raw = localStorage.getItem(PERSONS_STORAGE_KEY);
    if (raw === null) return fallback.map((p) => ({ ...p }));
    return normalizePersons(JSON.parse(raw), fallback);
  } catch {
    return fallback.map((p) => ({ ...p }));
  }
}

export function storePersons(persons: Person[]): void {
  try {
    localStorage.setItem(PERSONS_STORAGE_KEY, JSON.stringify(persons));
  } catch {
    // ignorujemy w trybie prywatnym
  }
}

export function loadDeletedItemIds(): string[] {
  try {
    const raw = localStorage.getItem(DELETED_ITEM_IDS_STORAGE_KEY);
    if (raw === null) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? [...new Set(parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0))]
      : [];
  } catch {
    return [];
  }
}

export function storeDeletedItemIds(ids: string[]): void {
  try {
    const unique = [...new Set(ids.filter((id) => typeof id === 'string' && id.trim().length > 0))];
    if (unique.length === 0) {
      localStorage.removeItem(DELETED_ITEM_IDS_STORAGE_KEY);
    } else {
      localStorage.setItem(DELETED_ITEM_IDS_STORAGE_KEY, JSON.stringify(unique));
    }
  } catch {
    // ignorujemy w trybie prywatnym
  }
}

function loadLegacyStoredCustomItems(): CatalogItem[] {
  try {
    const raw = localStorage.getItem(LEGACY_CUSTOM_ITEMS_STORAGE_KEY);
    if (raw === null) return [];
    return normalizeCatalogItems(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function loadStoredCatalogItems(repoItems: CatalogItem[]): CatalogItem[] {
  try {
    const deletedIds = loadDeletedItemIds();
    const legacyCustom = loadLegacyStoredCustomItems();
    const raw = localStorage.getItem(CATALOG_ITEMS_STORAGE_KEY);
    if (raw === null) {
      return mergeCatalogWithRepo(repoItems, legacyCustom, deletedIds);
    }
    const stored = normalizeCatalogItems(JSON.parse(raw));
    const storedIds = new Set(stored.map((i) => i.id));
    const mergedStored = [...stored, ...legacyCustom.filter((i) => !storedIds.has(i.id))];
    return mergeCatalogWithRepo(repoItems, mergedStored, deletedIds);
  } catch {
    return mergeCatalogWithRepo(repoItems, []);
  }
}

export function storeCatalogItems(items: CatalogItem[]): void {
  try {
    localStorage.setItem(CATALOG_ITEMS_STORAGE_KEY, JSON.stringify(items));
    localStorage.removeItem(LEGACY_CUSTOM_ITEMS_STORAGE_KEY);
  } catch {
    // ignorujemy w trybie prywatnym
  }
}

export function loadStoredAssignments(fallback: ItemAssignment[]): ItemAssignment[] {
  try {
    const raw = localStorage.getItem(ASSIGNMENTS_STORAGE_KEY);
    if (raw === null) return fallback.map((a) => ({ ...a }));
    return normalizeAssignments(JSON.parse(raw));
  } catch {
    return fallback.map((a) => ({ ...a }));
  }
}

export function storeAssignments(assignments: ItemAssignment[]): void {
  try {
    localStorage.setItem(ASSIGNMENTS_STORAGE_KEY, JSON.stringify(assignments));
  } catch {
    // ignorujemy w trybie prywatnym
  }
}

function cloneTrip(t: TripPreset): TripPreset {
  return {
    ...t,
    categoryIds: [...t.categoryIds],
    personIds: [...t.personIds],
    skippedKeys: [...t.skippedKeys],
    quantities: { ...t.quantities },
  };
}

function loadDismissedDefaultTripIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DISMISSED_DEFAULT_TRIPS_KEY);
    if (raw === null) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((id): id is string => typeof id === 'string' && id.length > 0))
      : new Set();
  } catch {
    return new Set();
  }
}

export function dismissDefaultTripId(id: string): void {
  const dismissed = loadDismissedDefaultTripIds();
  if (dismissed.has(id)) return;
  dismissed.add(id);
  try {
    localStorage.setItem(DISMISSED_DEFAULT_TRIPS_KEY, JSON.stringify([...dismissed]));
  } catch {
    // ignorujemy w trybie prywatnym
  }
}

export function clearDismissedDefaultTripIds(): void {
  try {
    localStorage.removeItem(DISMISSED_DEFAULT_TRIPS_KEY);
  } catch {
    // ignorujemy w trybie prywatnym
  }
}

/**
 * Dołącza brakujące domyślne szablony wyjazdów do istniejącej listy
 * (np. gdy w localStorage lub Gist była już zapisana pusta tablica `[]`).
 * Szablony usunięte przez użytkownika trafiają do `mpc_dismissed_default_trips_v1`
 * i nie wracają ponownie.
 */
export function mergeUnseededDefaultTrips(
  existing: TripPreset[],
  defaults: TripPreset[],
): { trips: TripPreset[]; added: boolean } {
  if (defaults.length === 0) return { trips: existing, added: false };
  const dismissedIds = loadDismissedDefaultTripIds();
  const existingIds = new Set(existing.map((t) => t.id));
  const toAdd = defaults
    .filter((def) => !existingIds.has(def.id) && !dismissedIds.has(def.id))
    .map(cloneTrip);

  if (toAdd.length === 0) return { trips: existing, added: false };
  return { trips: [...existing, ...toAdd], added: true };
}

export function loadStoredTrips(persons: Person[], fallback: TripPreset[] = []): TripPreset[] {
  try {
    const raw = localStorage.getItem(TRIPS_STORAGE_KEY);
    if (raw === null) {
      const dismissedIds = loadDismissedDefaultTripIds();
      return fallback.filter((def) => !dismissedIds.has(def.id)).map(cloneTrip);
    }
    const existing = normalizeTrips(JSON.parse(raw), persons);
    const { trips, added } = mergeUnseededDefaultTrips(existing, fallback);
    if (added) storeTrips(trips);
    return trips;
  } catch {
    return fallback.map(cloneTrip);
  }
}

export function storeTrips(trips: TripPreset[]): void {
  try {
    localStorage.setItem(TRIPS_STORAGE_KEY, JSON.stringify(trips));
  } catch {
    // ignorujemy w trybie prywatnym
  }
}
