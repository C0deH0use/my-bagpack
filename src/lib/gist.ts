import type { PackingItem, TripPreset } from '../types';
import { normalizeItems } from './items';
import { normalizeTrips } from './trips';

/**
 * Pamięć w chmurze = tajny GitHub Gist z plikiem `moj-plecaczek.json`.
 * Gist automatycznie zapamiętuje WSZYSTKIE swoje wersje,
 * więc dostajemy historię listy za darmo.
 *
 * Token trzymamy tylko w localStorage tej przeglądarki —
 * nigdy nie trafia do kodu strony.
 */

const GIST_FILENAME = 'moj-plecaczek.json';
const TOKEN_KEY = 'mpc_gh_token';
const GIST_ID_KEY = 'mpc_gist_id';
const UPDATED_KEY = 'mpc_updated_at';

/** Wersja formatu danych; zmieniamy przy niekompatybilnych zmianach modelu. */
const SCHEMA_VERSION = 2;

const API = 'https://api.github.com';

export interface GistRevision {
  version: string;
  committed_at: string;
  change_status?: { total?: number; additions?: number; deletions?: number };
}

export interface CloudData {
  items: PackingItem[];
  customItems?: PackingItem[];
  trips?: TripPreset[];
  updatedAt: string;
}

interface CloudPayload {
  app: string;
  schema?: number;
  updatedAt: string;
  items: PackingItem[];
  /** Własne rzeczy użytkownika — trwale oddzielone od katalogu domyślnego */
  customItems?: PackingItem[];
  /** Zapisane szablony / plany wyjazdów */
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

/**
 * Szuka na koncie GitHub chmurki z naszym plikiem.
 * Dzięki temu wystarczy sam token — bez przepisywania żadnych ID.
 */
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

/**
 * Trwale usuwa Gist z konta GitHub i czyści lokalne dane połączenia.
 */
export async function deleteCloudGist(): Promise<void> {
  const gistId = getGistId();
  if (!gistId) return;
  try {
    await ghFetch<void>(`/gists/${gistId}`, {
      method: 'DELETE',
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (!msg.includes('404')) {
      throw e;
    }
  } finally {
    clearCloudCredentials();
  }
}

function buildPayload(
  items: PackingItem[],
  customItems?: PackingItem[],
  trips?: TripPreset[],
): string {
  const updatedAt = new Date().toISOString();
  setLocalUpdatedAt(updatedAt);
  const payload: CloudPayload = {
    app: 'Mój Plecaczek',
    schema: SCHEMA_VERSION,
    updatedAt,
    items,
    ...(customItems ? { customItems } : {}),
    ...(trips ? { trips } : {}),
  };
  return JSON.stringify(payload, null, 2);
}

/** Zapisuje listę, własne rzeczy i szablony wyjazdów w chmurze; przy pierwszym zapisie tworzy nową chmurkę. */
export async function pushItemsToCloud(
  items: PackingItem[],
  customItems?: PackingItem[],
  trips?: TripPreset[],
): Promise<void> {
  const content = buildPayload(items, customItems, trips);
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

/**
 * Pobiera dane z chmury, ale tylko jeśli są NOWSZE niż lokalne
 * i zapisane w aktualnym formacie danych (schema).
 * Zwraca null, gdy lokalna wersja jest aktualniejsza, chmurka jest pusta
 * albo ma stary format — wtedy najbliższy zapis nadpisze chmurkę.
 */
export async function pullItemsFromCloud(): Promise<CloudData | null> {
  const gist = await ghFetch<GistResponse>(`/gists/${getGistId()}`);
  const file = gist.files?.[GIST_FILENAME];
  if (!file?.content) return null;

  const data = JSON.parse(file.content) as Partial<CloudPayload>;
  if (!Array.isArray(data.items)) return null;
  if (data.schema !== SCHEMA_VERSION) return null;

  const remoteAt = data.updatedAt ?? '';
  if (remoteAt && remoteAt > getLocalUpdatedAt()) {
    setLocalUpdatedAt(remoteAt);
    return {
      items: normalizeItems(data.items),
      customItems: Array.isArray(data.customItems)
        ? normalizeItems(data.customItems).map((i) => ({ ...i, isCustom: true }))
        : undefined,
      trips: Array.isArray(data.trips) ? normalizeTrips(data.trips) : undefined,
      updatedAt: remoteAt,
    };
  }
  return null;
}

/** Historia wersji chmurki (najnowsza pierwsza). */
export async function fetchCloudHistory(): Promise<GistRevision[]> {
  const gist = await ghFetch<GistResponse>(`/gists/${getGistId()}`);
  return gist.history ?? [];
}

/** Pobiera rzeczy (oraz własne rzeczy i szablony, jeśli istnieją) z konkretnej wersji chmurki. */
export async function fetchRevisionItems(versionSha: string): Promise<CloudData> {
  const rev = await ghFetch<GistResponse>(`/gists/${getGistId()}/${versionSha}`);
  const file = rev.files?.[GIST_FILENAME];
  if (!file?.content) throw new Error('brak danych w tej wersji');

  const data = JSON.parse(file.content) as Partial<CloudPayload>;
  if (!Array.isArray(data.items)) throw new Error('brak danych w tej wersji');

  return {
    items: normalizeItems(data.items),
    customItems: Array.isArray(data.customItems)
      ? normalizeItems(data.customItems).map((i) => ({ ...i, isCustom: true }))
      : undefined,
    trips: Array.isArray(data.trips) ? normalizeTrips(data.trips) : undefined,
    updatedAt: data.updatedAt ?? new Date().toISOString(),
  };
}
