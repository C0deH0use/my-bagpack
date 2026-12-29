import type { CatalogItem, ItemAssignment, Person, TripPreset } from '../domain/entities';
import { DEFAULT_PERSONS } from '../data/persons';
import { normalizeAssignments } from '../domain/services/assignmentService';
import { normalizeCatalogItems } from '../domain/services/catalogService';
import { normalizePersons } from '../domain/services/personService';
import { normalizeTrips } from '../domain/services/tripService';

const GIST_FILENAME = 'moj-plecaczek.json';
const TOKEN_KEY = 'mpc_gh_token';
const GIST_ID_KEY = 'mpc_gist_id';
const UPDATED_KEY = 'mpc_updated_at';

/** Wersja formatu danych relacyjnych (bez migracji ze starszych wersji). */
export const SCHEMA_VERSION = 3;

const API = 'https://api.github.com';

export interface GistRevision {
  version: string;
  committed_at: string;
  change_status?: { total?: number; additions?: number; deletions?: number };
}

export interface CloudData {
  persons: Person[];
  items: CatalogItem[];
  deletedItemIds?: string[];
  assignments: ItemAssignment[];
  trips?: TripPreset[];
  updatedAt: string;
}

interface CloudPayload {
  app: string;
  schema: number;
  updatedAt: string;
  persons: Person[];
  items: CatalogItem[];
  customItems?: CatalogItem[];
  deletedItemIds?: string[];
  assignments: ItemAssignment[];
  trips?: TripPreset[];
}

interface GistFile {
  content?: string;
}

interface GistResponse {
  id: string;
  files?: Record<string, GistFile>;
  history?: GistRevision[];
}

interface GistListItem {
  id: string;
  files?: Record<string, unknown>;
}

export async function findExistingGistId(): Promise<string> {
  const gists = await ghFetch<GistListItem[]>('/gists?per_page=100');
  const found = gists.find((g) => g.files && GIST_FILENAME in g.files);
  return found ? found.id : '';
}

export function getToken(): string {
  return localStorage.getItem(TOKEN_KEY) ?? '';
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function getGistId(): string {
  return localStorage.getItem(GIST_ID_KEY) ?? '';
}

export function setGistId(id: string): void {
  localStorage.setItem(GIST_ID_KEY, id);
}

export function clearCloudCredentials(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(GIST_ID_KEY);
  localStorage.removeItem(UPDATED_KEY);
}

export function isCloudConnected(): boolean {
  return !!(getToken() && getGistId());
}

export function getLocalUpdatedAt(): string {
  return localStorage.getItem(UPDATED_KEY) ?? '';
}

export function setLocalUpdatedAt(value: string): void {
  localStorage.setItem(UPDATED_KEY, value);
}

async function ghFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${getToken()}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    if (res.status === 401) throw new Error('zły token (401)');
    if (res.status === 404) throw new Error('nie znaleziono chmurki (404)');
    throw new Error(`GitHub odpowiedział: ${res.status}`);
  }
  if (res.status === 204) {
    return null as T;
  }
  return (await res.json()) as T;
}

export async function deleteCloudGist(): Promise<void> {
  const gistId = getGistId();
  if (!gistId) return;
  try {
    await ghFetch<void>(`/gists/${gistId}`, { method: 'DELETE' });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (!msg.includes('404')) throw e;
  } finally {
    clearCloudCredentials();
  }
}

function buildPayload(data: {
  persons: Person[];
  items: CatalogItem[];
  deletedItemIds?: string[];
  assignments: ItemAssignment[];
  trips?: TripPreset[];
}): string {
  const updatedAt = new Date().toISOString();
  setLocalUpdatedAt(updatedAt);
  const payload: CloudPayload = {
    app: 'Mój Plecaczek',
    schema: SCHEMA_VERSION,
    updatedAt,
    persons: data.persons,
    items: data.items,
    ...(data.deletedItemIds && data.deletedItemIds.length > 0
      ? { deletedItemIds: data.deletedItemIds }
      : {}),
    assignments: data.assignments,
    ...(data.trips ? { trips: data.trips } : {}),
  };
  return JSON.stringify(payload, null, 2);
}

export async function pushStateToCloud(data: {
  persons: Person[];
  items: CatalogItem[];
  deletedItemIds?: string[];
  assignments: ItemAssignment[];
  trips?: TripPreset[];
}): Promise<void> {
  const content = buildPayload(data);
  const gistId = getGistId();

  if (!gistId) {
    const gist = await ghFetch<GistResponse>('/gists', {
      method: 'POST',
      body: JSON.stringify({
        description: 'Mój Plecaczek – dane aplikacji (nie usuwaj!)',
        public: false,
        files: { [GIST_FILENAME]: { content } },
      }),
    });
    setGistId(gist.id);
    return;
  }

  await ghFetch<GistResponse>(`/gists/${gistId}`, {
    method: 'PATCH',
    body: JSON.stringify({ files: { [GIST_FILENAME]: { content } } }),
  });
}

function parseCloudPayload(rawContent: string): CloudData | null {
  const data = JSON.parse(rawContent) as Partial<CloudPayload>;
  if (data.schema !== SCHEMA_VERSION) return null;
  if (!Array.isArray(data.items) || !Array.isArray(data.assignments)) return null;

  const persons = normalizePersons(data.persons, DEFAULT_PERSONS);
  const baseItems = normalizeCatalogItems(data.items);
  const legacyCustom = Array.isArray(data.customItems) ? normalizeCatalogItems(data.customItems) : [];
  const mergedMap = new Map(baseItems.map((i) => [i.id, i]));
  for (const item of legacyCustom) {
    if (!mergedMap.has(item.id)) mergedMap.set(item.id, item);
  }

  const deletedItemIds = Array.isArray(data.deletedItemIds)
    ? [...new Set(data.deletedItemIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0))]
    : undefined;

  return {
    persons,
    items: [...mergedMap.values()],
    ...(deletedItemIds ? { deletedItemIds } : {}),
    assignments: normalizeAssignments(data.assignments),
    trips: Array.isArray(data.trips) ? normalizeTrips(data.trips, persons) : undefined,
    updatedAt: data.updatedAt ?? new Date().toISOString(),
  };
}

/**
 * Pobiera dane z chmury wyłącznie dla aktualnego formatu (schema 3)
 * i gdy wersja zdalna jest nowsza niż lokalna.
 */
export async function pullStateFromCloud(): Promise<CloudData | null> {
  const gist = await ghFetch<GistResponse>(`/gists/${getGistId()}`);
  const file = gist.files?.[GIST_FILENAME];
  if (!file?.content) return null;

  const parsed = parseCloudPayload(file.content);
  if (!parsed) return null;

  if (parsed.updatedAt > getLocalUpdatedAt()) {
    setLocalUpdatedAt(parsed.updatedAt);
    return parsed;
  }
  return null;
}

export async function fetchCloudHistory(): Promise<GistRevision[]> {
  const gist = await ghFetch<GistResponse>(`/gists/${getGistId()}`);
  return gist.history ?? [];
}

export async function fetchRevisionState(versionSha: string): Promise<CloudData> {
  const rev = await ghFetch<GistResponse>(`/gists/${getGistId()}/${versionSha}`);
  const file = rev.files?.[GIST_FILENAME];
  if (!file?.content) throw new Error('brak danych w tej wersji');

  const parsed = parseCloudPayload(file.content);
  if (!parsed) {
    throw new Error('ta wersja pochodzi sprzed zmiany struktury (schema < 3) i nie może zostać przywrócona');
  }
  return parsed;
}
