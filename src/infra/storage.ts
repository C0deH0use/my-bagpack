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

export function loadStoredTrips(persons: Person[], fallback: TripPreset[] = []): TripPreset[] {
  try {
    const raw = localStorage.getItem(TRIPS_STORAGE_KEY);
    if (raw === null) return fallback.map((t) => ({ ...t, categoryIds: [...t.categoryIds], personIds: [...t.personIds], skippedKeys: [...t.skippedKeys], quantities: { ...t.quantities } }));
    return normalizeTrips(JSON.parse(raw), persons);
  } catch {
    return fallback.map((t) => ({ ...t, categoryIds: [...t.categoryIds], personIds: [...t.personIds], skippedKeys: [...t.skippedKeys], quantities: { ...t.quantities } }));
  }
}

export function storeTrips(trips: TripPreset[]): void {
  try {
    localStorage.setItem(TRIPS_STORAGE_KEY, JSON.stringify(trips));
  } catch {
    // ignorujemy w trybie prywatnym
  }
}
