import { useCallback, useEffect, useRef, useState } from 'react';
import type { ConnectResult, PackingItem, SyncStatus, TripPreset } from '../types';
import { DEFAULT_ITEMS } from '../data/defaultItems';
import { ALL_PERSONS_ID } from '../data/persons';
import {
  enrichWithDefaults,
  extractCustomItems,
  loadStoredCustomItems,
  loadStoredItems,
  loadStoredTrips,
  storeCustomItems,
  storeItems,
  storeTrips,
} from '../lib/storage';
import { applyTripPresetToItems, normalizeTrips, type TripPresetFormValues } from '../lib/trips';
import {
  clearCloudCredentials,
  deleteCloudGist,
  fetchRevisionItems,
  findExistingGistId,
  getGistId,
  getToken,
  isCloudConnected,
  pullItemsFromCloud,
  pushItemsToCloud,
  setGistId,
  setLocalUpdatedAt,
  setToken,
} from '../lib/gist';

export interface ItemFormValues {
  name: string;
  emoji: string;
  /** klucz rysunku SVG; pusty string = pokazuj emoji zamiast rysunku */
  svgKey: string;
  /** właściciel rzeczy (osoba pakująca) */
  personId: string;
  /** kategorie wybrane w multi-selekcie (może być pusto = tylko katalog) */
  categoryIds: string[];
  /** obrazek AI (data URL); pusty string = bez obrazka */
  aiImage?: string;
  /** true = formularz prosi o wygenerowanie nowej grafiki przez GitHub Issue (CREATE / UPDATE) */
  generateAiImage?: boolean;
  /** opcjonalny opis dla generatora AI (używany tylko przy otwieraniu Issue, nie zapisywany w liście) */
  imagePrompt?: string;
}

const clampQty = (n: number) => Math.min(99, Math.max(1, n));

const CLOUD_SAVE_DELAY_MS = 1200;

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** Uzupełnia brakujący aiImage w customItems, jeśli repozytorium ma już wygenerowaną grafikę. */
function backfillCustomImages(list: PackingItem[]): { next: PackingItem[]; changed: boolean } {
  const defaultById = new Map(DEFAULT_ITEMS.map((d) => [d.id, d]));
  let changed = false;
  const next = list.map((item) => {
    const fb = defaultById.get(item.id);
    if (fb?.aiImage && !item.aiImage) {
      changed = true;
      return { ...item, aiImage: fb.aiImage };
    }
    return item;
  });
  return { next, changed };
}

export function usePackingList() {
  const [items, setItems] = useState<PackingItem[]>(() => loadStoredItems(DEFAULT_ITEMS));
  const [customItems, setCustomItems] = useState<PackingItem[]>(() => loadStoredCustomItems());
  const [trips, setTrips] = useState<TripPreset[]>(() => loadStoredTrips());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(isCloudConnected() ? 'loading' : 'local');
  const [syncError, setSyncError] = useState('');
  const [cloudConnected, setCloudConnected] = useState(isCloudConnected());
  const [initialSyncDone, setInitialSyncDone] = useState(!isCloudConnected());

  // Refy zawsze trzymają świeże dane — dzięki temu akcje nie mają "starych" referencji
  const itemsRef = useRef(items);
  const customItemsRef = useRef(customItems);
  const tripsRef = useRef(trips);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pushToCloud = useCallback(async () => {
    if (!getToken()) {
      setSyncStatus('local');
      return;
    }
    setSyncStatus('saving');
    try {
      await pushItemsToCloud(itemsRef.current, customItemsRef.current, tripsRef.current);
      setSyncError('');
      setSyncStatus('saved');
      setCloudConnected(isCloudConnected());
    } catch (e) {
      setSyncError(errorMessage(e));
      setSyncStatus('error');
    }
  }, []);

  const scheduleCloudSave = useCallback(() => {
    if (!getToken()) {
      setSyncStatus('local');
      return;
    }
    setSyncStatus('saving');
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void pushToCloud();
    }, CLOUD_SAVE_DELAY_MS);
  }, [pushToCloud]);

  const commitCustomItems = useCallback((nextCustom: PackingItem[]) => {
    const flagged = nextCustom.map((i) => ({ ...i, isCustom: true }));
    customItemsRef.current = flagged;
    setCustomItems(flagged);
    storeCustomItems(flagged);
  }, []);

  const commitTrips = useCallback(
    (nextTrips: TripPreset[], options: { cloud?: boolean } = {}): TripPreset[] => {
      tripsRef.current = nextTrips;
      setTrips(nextTrips);
      storeTrips(nextTrips);
      if (options.cloud !== false) scheduleCloudSave();
      return nextTrips;
    },
    [scheduleCloudSave],
  );

  /**
   * commit = jedyna brama zmian listy: aktualizuje stan, zapisuje
   * w localStorage i (domyślnie) planuje zapis do chmury.
   * Zwraca nową listę, żeby można było od razu zareagować (dźwięk, konfetti).
   */
  const commit = useCallback(
    (
      next: PackingItem[],
      options: { cloud?: boolean; customItems?: PackingItem[]; trips?: TripPreset[] } = {},
    ): PackingItem[] => {
      itemsRef.current = next;
      setItems(next);
      storeItems(next);
      if (options.customItems !== undefined) {
        commitCustomItems(options.customItems);
      }
      if (options.trips !== undefined) {
        tripsRef.current = options.trips;
        setTrips(options.trips);
        storeTrips(options.trips);
      }
      if (options.cloud !== false) scheduleCloudSave();
      return next;
    },
    [commitCustomItems, scheduleCloudSave],
  );

  /* ---------- akcje na liście ---------- */

  /** Odhacza rzecz w RAMACH podanej kategorii lub listy aktywnych kategorii */
  const togglePacked = useCallback(
    (id: string, categoryIds: string | string[]): PackingItem[] => {
      const targets = Array.isArray(categoryIds) ? categoryIds : [categoryIds];
      return commit(
        itemsRef.current.map((item) => {
          if (item.id !== id) return item;
          const active = targets.filter((c) => item.categoryIds.includes(c));
          const effective = active.length > 0 ? active : targets;
          const allPacked = effective.length > 0 && effective.every((c) => item.packedIn.includes(c));
          const packedIn = allPacked
            ? item.packedIn.filter((c) => !effective.includes(c))
            : [...item.packedIn, ...effective.filter((c) => !item.packedIn.includes(c))];
          // spakowanie automatycznie przywraca ewentualne pominięcie w tych kategoriach
          const nextSkipped = (item.skippedIn ?? []).filter((c) => !effective.includes(c));
          const nextItem: PackingItem = { ...item, packedIn };
          if (nextSkipped.length > 0) nextItem.skippedIn = nextSkipped;
          else delete nextItem.skippedIn;
          return nextItem;
        }),
      );
    },
    [commit],
  );

  /** Tymczasowo pomija lub przywraca rzecz w RAMACH podanej kategorii lub listy kategorii */
  const toggleSkipped = useCallback(
    (id: string, categoryIds: string | string[]): PackingItem[] => {
      const targets = Array.isArray(categoryIds) ? categoryIds : [categoryIds];
      return commit(
        itemsRef.current.map((item) => {
          if (item.id !== id) return item;
          const active = targets.filter((c) => item.categoryIds.includes(c));
          const effective = active.length > 0 ? active : targets;
          const currentSkipped = item.skippedIn ?? [];
          const allSkipped = effective.length > 0 && effective.every((c) => currentSkipped.includes(c));
          const nextSkipped = allSkipped
            ? currentSkipped.filter((c) => !effective.includes(c))
            : [...currentSkipped, ...effective.filter((c) => !currentSkipped.includes(c))];
          // pominięta rzecz przestaje być oznaczona jako spakowana na ten wyjazd
          const packedIn = allSkipped
            ? item.packedIn
            : item.packedIn.filter((c) => !effective.includes(c));
          const nextItem: PackingItem = { ...item, packedIn };
          if (nextSkipped.length > 0) nextItem.skippedIn = nextSkipped;
          else delete nextItem.skippedIn;
          return nextItem;
        }),
      );
    },
    [commit],
  );

  /** Ilość w RAMACH podanej kategorii lub listy aktywnych kategorii */
  const changeQuantity = useCallback(
    (id: string, categoryIds: string | string[], delta: number): PackingItem[] => {
      const targets = Array.isArray(categoryIds) ? categoryIds : [categoryIds];
      return commit(
        itemsRef.current.map((item) => {
          if (item.id !== id) return item;
          const active = targets.filter((c) => item.categoryIds.includes(c));
          const effective = active.length > 0 ? active : targets;
          const current = Math.max(...effective.map((c) => item.quantities[c] ?? 1));
          const nextQty = clampQty(current + delta);
          const nextQuantities = { ...item.quantities };
          for (const c of effective) {
            nextQuantities[c] = nextQty;
          }
          return { ...item, quantities: nextQuantities };
        }),
      );
    },
    [commit],
  );

  /** Nowa rzecz w katalogu; oznaczana jako własna i zapisywana trwale w rejestrze customItems */
  const addItem = useCallback(
    (values: ItemFormValues): PackingItem[] => {
      const quantities = Object.fromEntries(values.categoryIds.map((c) => [c, 1]));
      const newItem: PackingItem = {
        id: `custom-${Date.now()}`,
        personId: values.personId,
        name: values.name,
        emoji: values.emoji,
        svgKey: values.svgKey,
        quantities,
        categoryIds: values.categoryIds,
        packedIn: [],
        isCustom: true,
        ...(values.aiImage ? { aiImage: values.aiImage } : {}),
      };
      const nextCustom = [...customItemsRef.current, newItem];
      return commit([...itemsRef.current, newItem], { customItems: nextCustom });
    },
    [commit],
  );

  /** Edycja rzeczy: właściciel, nazwa, grafika i przypisania; ilości zachowane tam, gdzie kategoria zostaje */
  const updateItem = useCallback(
    (id: string, values: ItemFormValues): PackingItem[] => {
      let updatedItem: PackingItem | null = null;
      const nextItems = itemsRef.current.map((item) => {
        if (item.id !== id) return item;
        const quantities: Record<string, number> = {};
        for (const categoryId of values.categoryIds) {
          quantities[categoryId] = item.quantities[categoryId] ?? 1;
        }
        const nextSkipped = (item.skippedIn ?? []).filter((c) => values.categoryIds.includes(c));
        const updated: PackingItem = {
          ...item,
          personId: values.personId,
          name: values.name,
          emoji: values.emoji,
          svgKey: values.svgKey,
          quantities,
          categoryIds: values.categoryIds,
          // jeśli odpięto kategorię, zapominamy o spakowaniu i pominięciu w niej
          packedIn: item.packedIn.filter((c) => values.categoryIds.includes(c)),
        };
        if (nextSkipped.length > 0) updated.skippedIn = nextSkipped;
        else delete updated.skippedIn;
        // obrazek AI: nowy nadpisuje, pusty czyści
        if (values.aiImage) updated.aiImage = values.aiImage;
        else delete updated.aiImage;
        updatedItem = updated;
        return updated;
      });
      const isTrackedCustom =
        customItemsRef.current.some((c) => c.id === id) || Boolean(updatedItem?.['isCustom']);
      const nextCustom =
        isTrackedCustom && updatedItem
          ? customItemsRef.current.some((c) => c.id === id)
            ? customItemsRef.current.map((c) => (c.id === id ? updatedItem! : c))
            : [...customItemsRef.current, updatedItem]
          : undefined;
      return commit(nextItems, nextCustom ? { customItems: nextCustom } : {});
    },
    [commit],
  );

  /** Przypina rzecz do kategorii (z ilością 1) albo odpina, gdy już jest */
  const toggleAssignment = useCallback(
    (id: string, categoryId: string): PackingItem[] => {
      let updatedCustom: PackingItem | null = null;
      const nextItems = itemsRef.current.map((item) => {
        if (item.id !== id) return item;
        const quantities = { ...item.quantities };
        let packedIn = item.packedIn;
        let nextSkipped = item.skippedIn ?? [];
        if (categoryId in quantities) {
          delete quantities[categoryId];
          packedIn = packedIn.filter((c) => c !== categoryId);
          nextSkipped = nextSkipped.filter((c) => c !== categoryId);
        } else {
          quantities[categoryId] = 1;
        }
        const updated: PackingItem = {
          ...item,
          quantities,
          categoryIds: Object.keys(quantities),
          packedIn,
        };
        if (nextSkipped.length > 0) updated.skippedIn = nextSkipped;
        else delete updated.skippedIn;
        if (item.isCustom || customItemsRef.current.some((c) => c.id === id)) {
          updatedCustom = { ...updated, isCustom: true };
        }
        return updated;
      });
      const nextCustom = updatedCustom
        ? customItemsRef.current.some((c) => c.id === id)
          ? customItemsRef.current.map((c) => (c.id === id ? updatedCustom! : c))
          : [...customItemsRef.current, updatedCustom]
        : undefined;
      return commit(nextItems, nextCustom ? { customItems: nextCustom } : {});
    },
    [commit],
  );

  /** Odpina rzecz ze wskazanych kategorii */
  const unassignCategories = useCallback(
    (id: string, categoryIds: string[]): PackingItem[] => {
      let updatedCustom: PackingItem | null = null;
      const nextItems = itemsRef.current.map((item) => {
        if (item.id !== id) return item;
        const quantities = { ...item.quantities };
        for (const c of categoryIds) {
          delete quantities[c];
        }
        const packedIn = item.packedIn.filter((c) => !categoryIds.includes(c));
        const nextSkipped = (item.skippedIn ?? []).filter((c) => !categoryIds.includes(c));
        const updated: PackingItem = {
          ...item,
          quantities,
          categoryIds: Object.keys(quantities),
          packedIn,
        };
        if (nextSkipped.length > 0) updated.skippedIn = nextSkipped;
        else delete updated.skippedIn;
        if (item.isCustom || customItemsRef.current.some((c) => c.id === id)) {
          updatedCustom = { ...updated, isCustom: true };
        }
        return updated;
      });
      const nextCustom = updatedCustom
        ? customItemsRef.current.some((c) => c.id === id)
          ? customItemsRef.current.map((c) => (c.id === id ? updatedCustom! : c))
          : [...customItemsRef.current, updatedCustom]
        : undefined;
      return commit(nextItems, nextCustom ? { customItems: nextCustom } : {});
    },
    [commit],
  );

  /** Usuwa rzecz na zawsze, z całego katalogu (również z trwałego rejestru własnych rzeczy) */
  const deleteItem = useCallback(
    (id: string): PackingItem[] => {
      const nextCustom = customItemsRef.current.filter((c) => c.id !== id);
      return commit(
        itemsRef.current.filter((item) => item.id !== id),
        nextCustom.length !== customItemsRef.current.length ? { customItems: nextCustom } : {},
      );
    },
    [commit],
  );

  /**
   * Czyści status wyjazdu w danej kategorii lub kategoriach ('all' = wszędzie):
   * odznacza spakowanie ORAZ przywraca wszystkie pominięte rzeczy ("czysta kartka").
   * Z podanym kontekstem osoby resetuje tylko JEJ rzeczy w tych kategoriach.
   */
  const resetCategory = useCallback(
    (categoryIds: string | string[], personFilter: string | string[] = ALL_PERSONS_ID): PackingItem[] => {
      const targetIds = Array.isArray(categoryIds) ? categoryIds : [categoryIds];
      const resetAll = targetIds.includes('all');
      const filterArray = Array.isArray(personFilter) ? personFilter : [personFilter];
      const isAll = filterArray.includes(ALL_PERSONS_ID);
      return commit(
        itemsRef.current.map((item) => {
          if (!isAll && !filterArray.includes(item.personId)) return item;
          const nextSkipped = resetAll
            ? []
            : (item.skippedIn ?? []).filter((c) => !targetIds.includes(c));
          const updated: PackingItem = {
            ...item,
            packedIn: resetAll ? [] : item.packedIn.filter((c) => !targetIds.includes(c)),
          };
          if (nextSkipped.length > 0) updated.skippedIn = nextSkipped;
          else delete updated.skippedIn;
          return updated;
        }),
      );
    },
    [commit],
  );

  /** Przywraca wszystkie pominięte rzeczy w podanych kategoriach (bez odznaczania spakowanych). */
  const restoreSkipped = useCallback(
    (categoryIds: string | string[]): PackingItem[] => {
      const targetIds = Array.isArray(categoryIds) ? categoryIds : [categoryIds];
      const restoreAll = targetIds.includes('all');
      return commit(
        itemsRef.current.map((item) => {
          if (!item.skippedIn || item.skippedIn.length === 0) return item;
          const nextSkipped = restoreAll ? [] : item.skippedIn.filter((c) => !targetIds.includes(c));
          if (nextSkipped.length === item.skippedIn.length) return item;
          const updated: PackingItem = { ...item };
          if (nextSkipped.length > 0) updated.skippedIn = nextSkipped;
          else delete updated.skippedIn;
          return updated;
        }),
      );
    },
    [commit],
  );

  /** Podmienia całą listę (import z pliku, przywracanie z historii). */
  const replaceAll = useCallback(
    (
      next: PackingItem[],
      options: { cloud?: boolean; customItems?: PackingItem[]; trips?: TripPreset[] } = {},
    ): PackingItem[] => {
      const derivedCustom = options.customItems ?? extractCustomItems(next, DEFAULT_ITEMS);
      return commit(next, {
        cloud: options.cloud,
        customItems: derivedCustom,
        ...(options.trips !== undefined ? { trips: normalizeTrips(options.trips) } : {}),
      });
    },
    [commit],
  );

  /* ---------- szablony wyjazdów ---------- */

  const createTrip = useCallback(
    (values: TripPresetFormValues): TripPreset => {
      const now = new Date().toISOString();
      const notes = values.notes?.trim();
      const trip: TripPreset = {
        id: `trip-${Date.now().toString(36)}`,
        name: values.name.trim(),
        icon: values.icon.trim() || '🧳',
        ...(notes ? { notes } : {}),
        categoryIds: values.categoryIds.length > 0 ? [...new Set(values.categoryIds)] : ['wyjazd'],
        personIds: [...new Set(values.personIds)],
        includeShared: values.includeShared,
        skippedItemIds: [...new Set(values.skippedItemIds)],
        quantities: { ...values.quantities },
        createdAt: now,
        updatedAt: now,
      };
      commitTrips([trip, ...tripsRef.current]);
      return trip;
    },
    [commitTrips],
  );

  const updateTrip = useCallback(
    (id: string, values: TripPresetFormValues): TripPreset | null => {
      let updatedTrip: TripPreset | null = null;
      const now = new Date().toISOString();
      const notes = values.notes?.trim();
      const nextTrips = tripsRef.current.map((trip) => {
        if (trip.id !== id) return trip;
        const next: TripPreset = {
          ...trip,
          name: values.name.trim(),
          icon: values.icon.trim() || '🧳',
          categoryIds: values.categoryIds.length > 0 ? [...new Set(values.categoryIds)] : ['wyjazd'],
          personIds: [...new Set(values.personIds)],
          includeShared: values.includeShared,
          skippedItemIds: [...new Set(values.skippedItemIds)],
          quantities: { ...values.quantities },
          updatedAt: now,
        };
        if (notes) next.notes = notes;
        else delete next.notes;
        updatedTrip = next;
        return next;
      });
      if (updatedTrip) commitTrips(nextTrips);
      return updatedTrip;
    },
    [commitTrips],
  );

  const duplicateTrip = useCallback(
    (id: string): TripPreset | null => {
      const source = tripsRef.current.find((t) => t.id === id);
      if (!source) return null;
      const now = new Date().toISOString();
      const copy: TripPreset = {
        ...source,
        id: `trip-${Date.now().toString(36)}`,
        name: `${source.name} (kopia)`,
        categoryIds: [...source.categoryIds],
        personIds: [...source.personIds],
        skippedItemIds: [...source.skippedItemIds],
        quantities: { ...source.quantities },
        createdAt: now,
        updatedAt: now,
      };
      commitTrips([copy, ...tripsRef.current]);
      return copy;
    },
    [commitTrips],
  );

  const deleteTrip = useCallback(
    (id: string): void => {
      commitTrips(tripsRef.current.filter((t) => t.id !== id));
    },
    [commitTrips],
  );

  const applyTrip = useCallback(
    (id: string, options: { clearPacked?: boolean } = {}): TripPreset | null => {
      const preset = tripsRef.current.find((t) => t.id === id);
      if (!preset) return null;
      const nextItems = applyTripPresetToItems(itemsRef.current, preset, options);
      commit(nextItems);
      return preset;
    },
    [commit],
  );

  /* ---------- chmura ---------- */

  const pullFromCloud = useCallback(async () => {
    if (!isCloudConnected()) {
      setInitialSyncDone(true);
      return;
    }
    setSyncStatus('loading');
    try {
      const remote = await pullItemsFromCloud();
      if (remote) {
        const rawCustom = remote.customItems ?? extractCustomItems(remote.items, DEFAULT_ITEMS);
        const { next: nextCustom } = backfillCustomImages(rawCustom);
        const nextItems = enrichWithDefaults(remote.items, DEFAULT_ITEMS, nextCustom);
        commit(nextItems, {
          cloud: false,
          customItems: nextCustom,
          ...(remote.trips !== undefined ? { trips: remote.trips } : {}),
        });
      }
      setSyncError('');
      setSyncStatus('saved');
    } catch (e) {
      setSyncError(errorMessage(e));
      setSyncStatus('error');
    } finally {
      setInitialSyncDone(true);
    }
  }, [commit]);

  // Na starcie (oraz po odświeżeniu katalogu w HMR): migruj własne rzeczy do rejestru i sprawdź chmurę
  useEffect(() => {
    const discoveredCustom = extractCustomItems(itemsRef.current, DEFAULT_ITEMS);
    const mergedCustomMap = new Map(customItemsRef.current.map((c) => [c.id, c]));
    let customChanged = false;
    for (const item of discoveredCustom) {
      if (!mergedCustomMap.has(item.id)) {
        mergedCustomMap.set(item.id, item);
        customChanged = true;
      }
    }
    const { next: backfilledCustom, changed: customBackfilled } = backfillCustomImages([...mergedCustomMap.values()]);
    const nextCustom = customChanged || customBackfilled ? backfilledCustom : customItemsRef.current;
    const cleaned = enrichWithDefaults(itemsRef.current, DEFAULT_ITEMS, nextCustom);
    if (customChanged || customBackfilled || JSON.stringify(cleaned) !== JSON.stringify(itemsRef.current)) {
      commit(cleaned, {
        cloud: isCloudConnected(),
        ...(customChanged || customBackfilled ? { customItems: nextCustom } : {}),
      });
    }
    void pullFromCloud();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Podłączenie chmurki: wystarczy sam token (PAT).
   * Aplikacja sama szuka istniejącej chmurki na koncie GitHub,
   * a gdy jej nie ma — tworzy nową z bieżącą listą.
   * (Opcjonalnie można podać ID chmurki ręcznie, np. z innego konta.)
   */
  const connectCloud = useCallback(
    async (token: string, joinGistId: string): Promise<ConnectResult> => {
      if (!token) return { ok: false, message: 'Najpierw wklej token GitHub 🙂' };

      const wasConnected = isCloudConnected();
      setToken(token);
      setSyncStatus('loading');

      try {
        // Skąd wziąć chmurkę: ręczne ID > zapamiętane ID > auto-wyszukiwanie na koncie
        let gistId = joinGistId || getGistId();
        let foundAutomatically = false;
        if (!gistId) {
          gistId = await findExistingGistId();
          foundAutomatically = !!gistId;
        }

        if (gistId) {
          // Mamy chmurkę — pobieramy nowszą wersję listy (albo wysyłamy naszą, jeśli nowsza)
          setGistId(gistId);
          const remote = await pullItemsFromCloud();
          if (remote) {
            const nextCustom = remote.customItems ?? extractCustomItems(remote.items, DEFAULT_ITEMS);
            const nextItems = enrichWithDefaults(remote.items, DEFAULT_ITEMS, nextCustom);
            commit(nextItems, {
              cloud: false,
              customItems: nextCustom,
              ...(remote.trips !== undefined ? { trips: remote.trips } : {}),
            });
          } else {
            await pushItemsToCloud(itemsRef.current, customItemsRef.current, tripsRef.current);
          }
          setSyncError('');
          setSyncStatus('saved');
          setCloudConnected(true);
          const message = joinGistId
            ? 'Połączono z podaną chmurką! 🎉'
            : foundAutomatically
              ? 'Znaleźliśmy Waszą chmurkę i połączyliśmy! 🎉'
              : 'Połączono! 🎉';
          return { ok: true, message };
        }

        // Nie ma nigdzie chmurki — tworzymy nową z bieżącą listą
        setSyncStatus('saving');
        await pushItemsToCloud(itemsRef.current, customItemsRef.current, tripsRef.current);
        setSyncError('');
        setSyncStatus('saved');
        setCloudConnected(true);
        return { ok: true, message: 'Utworzyliśmy Waszą chmurkę! 🎉 Od teraz wystarczy sam token.' };
      } catch (e) {
        // Jeśli to była pierwsza próba połączenia, nie zostawiamy złych danych
        if (!wasConnected) clearCloudCredentials();
        setCloudConnected(isCloudConnected());
        setSyncError(errorMessage(e));
        setSyncStatus('error');
        return { ok: false, message: 'Nie udało się połączyć: ' + errorMessage(e) };
      }
    },
    [commit],
  );

  const disconnectCloud = useCallback(() => {
    clearCloudCredentials();
    setCloudConnected(false);
    setSyncError('');
    setSyncStatus('local');
  }, []);

  /**
   * Przywraca wersję z historii; własne rzeczy użytkownika dodane w systemie
   * zostają zachowane (nie giną przy cofaniu historii), a szablony wracają z rewizji
   * jeśli były w niej zapisane.
   */
  const restoreRevision = useCallback(
    async (versionSha: string): Promise<void> => {
      const { items: oldItems, customItems: oldCustom, trips: oldTrips, updatedAt } =
        await fetchRevisionItems(versionSha);
      setLocalUpdatedAt(updatedAt);

      // Zachowaj wszystkie dotychczasowe własne rzeczy (łączymy stare z obecnymi)
      const mergedCustomMap = new Map<string, PackingItem>();
      for (const item of oldCustom ?? extractCustomItems(oldItems, DEFAULT_ITEMS)) {
        mergedCustomMap.set(item.id, { ...item, isCustom: true });
      }
      for (const item of customItemsRef.current) {
        if (!mergedCustomMap.has(item.id)) {
          mergedCustomMap.set(item.id, { ...item, isCustom: true });
        }
      }
      const mergedCustom = [...mergedCustomMap.values()];

      commit(enrichWithDefaults(oldItems, DEFAULT_ITEMS, mergedCustom), {
        customItems: mergedCustom,
        ...(oldTrips !== undefined ? { trips: oldTrips } : {}),
      }); // cloud: true — historia zachowa też obecną wersję
    },
    [commit],
  );

  /**
   * Resetuje domyślny katalog do fabrycznych DEFAULT_ITEMS z aktualnymi kategoriami.
   * Własne rzeczy użytkownika (`customItems`) oraz szablony wyjazdów (`trips`) zostają zachowane!
   */
  const resetToDefaults = useCallback(async (): Promise<void> => {
    const cleanDefaults: PackingItem[] = DEFAULT_ITEMS.map((item) => ({
      ...item,
      categoryIds: [...item.categoryIds],
      quantities: { ...item.quantities },
      packedIn: [],
    }));
    const currentById = new Map(itemsRef.current.map((i) => [i.id, i]));
    const cleanCustom: PackingItem[] = customItemsRef.current.map((stored) => {
      const latest = currentById.get(stored.id) ?? stored;
      const clean: PackingItem = {
        ...latest,
        categoryIds: [...latest.categoryIds],
        quantities: { ...latest.quantities },
        packedIn: [],
        isCustom: true,
      };
      delete clean.skippedIn;
      return clean;
    });
    const cleanItems = [...cleanDefaults, ...cleanCustom];

    commit(cleanItems, { customItems: cleanCustom });
    if (isCloudConnected()) {
      setSyncStatus('saving');
      try {
        await pushItemsToCloud(cleanItems, cleanCustom, tripsRef.current);
        setSyncError('');
        setSyncStatus('saved');
      } catch (e) {
        setSyncError(errorMessage(e));
        setSyncStatus('error');
        throw e;
      }
    }
  }, [commit]);

  /**
   * Trwale usuwa kopię w chmurze (Gist) z konta GitHub i odłącza chmurę.
   */
  const deleteCloud = useCallback(async (): Promise<void> => {
    if (!isCloudConnected()) return;
    setSyncStatus('loading');
    try {
      await deleteCloudGist();
      setCloudConnected(false);
      setSyncError('');
      setSyncStatus('local');
    } catch (e) {
      setSyncError(errorMessage(e));
      setSyncStatus('error');
      throw e;
    }
  }, []);

  return {
    items,
    customItems,
    trips,
    syncStatus,
    syncError,
    cloudConnected,
    initialSyncDone,
    togglePacked,
    toggleSkipped,
    changeQuantity,
    addItem,
    updateItem,
    toggleAssignment,
    unassignCategories,
    deleteItem,
    resetCategory,
    restoreSkipped,
    replaceAll,
    createTrip,
    updateTrip,
    duplicateTrip,
    deleteTrip,
    applyTrip,
    pullFromCloud,
    connectCloud,
    disconnectCloud,
    restoreRevision,
    resetToDefaults,
    deleteCloud,
  };
}
