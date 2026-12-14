import { useCallback, useEffect, useRef, useState } from 'react';
import type { ConnectResult, PackingItem, SyncStatus } from '../types';
import { DEFAULT_ITEMS } from '../data/defaultItems';
import { ALL_PERSONS_ID } from '../data/persons';
import { enrichWithDefaults, loadStoredItems, storeItems } from '../lib/storage';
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
}

const clampQty = (n: number) => Math.min(99, Math.max(1, n));

const CLOUD_SAVE_DELAY_MS = 1200;

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export function usePackingList() {
  const [items, setItems] = useState<PackingItem[]>(() => loadStoredItems(DEFAULT_ITEMS));
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(isCloudConnected() ? 'loading' : 'local');
  const [syncError, setSyncError] = useState('');
  const [cloudConnected, setCloudConnected] = useState(isCloudConnected());

  // itemsRef zawsze trzyma świeżą listę — dzięki temu akcje nie mają "starych" danych
  const itemsRef = useRef(items);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pushToCloud = useCallback(async () => {
    if (!getToken()) {
      setSyncStatus('local');
      return;
    }
    setSyncStatus('saving');
    try {
      await pushItemsToCloud(itemsRef.current);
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

  /**
   * commit = jedyna brama zmian listy: aktualizuje stan, zapisuje
   * w localStorage i (domyślnie) planuje zapis do chmury.
   * Zwraca nową listę, żeby można było od razu zareagować (dźwięk, konfetti).
   */
  const commit = useCallback(
    (next: PackingItem[], options: { cloud?: boolean } = {}): PackingItem[] => {
      itemsRef.current = next;
      setItems(next);
      storeItems(next);
      if (options.cloud !== false) scheduleCloudSave();
      return next;
    },
    [scheduleCloudSave],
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

  /** Nowa rzecz w katalogu; nowe kategorie startują z ilością 1 (zmienisz ją na karcie) */
  const addItem = useCallback(
    (values: ItemFormValues): PackingItem[] => {
      const quantities = Object.fromEntries(values.categoryIds.map((c) => [c, 1]));
      const newItem: PackingItem = {
        id: Date.now().toString(),
        personId: values.personId,
        name: values.name,
        emoji: values.emoji,
        svgKey: values.svgKey,
        quantities,
        categoryIds: values.categoryIds,
        packedIn: [],
        ...(values.aiImage ? { aiImage: values.aiImage } : {}),
      };
      return commit([...itemsRef.current, newItem]);
    },
    [commit],
  );

  /** Edycja rzeczy: właściciel, nazwa, grafika i przypisania; ilości zachowane tam, gdzie kategoria zostaje */
  const updateItem = useCallback(
    (id: string, values: ItemFormValues): PackingItem[] =>
      commit(
        itemsRef.current.map((item) => {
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
          return updated;
        }),
      ),
    [commit],
  );

  /** Przypina rzecz do kategorii (z ilością 1) albo odpina, gdy już jest */
  const toggleAssignment = useCallback(
    (id: string, categoryId: string): PackingItem[] =>
      commit(
        itemsRef.current.map((item) => {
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
          return updated;
        }),
      ),
    [commit],
  );

  /** Odpina rzecz ze wskazanych kategorii */
  const unassignCategories = useCallback(
    (id: string, categoryIds: string[]): PackingItem[] =>
      commit(
        itemsRef.current.map((item) => {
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
          return updated;
        }),
      ),
    [commit],
  );

  /** Usuwa rzecz na zawsze, z całego katalogu */
  const deleteItem = useCallback(
    (id: string): PackingItem[] => commit(itemsRef.current.filter((item) => item.id !== id)),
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

  /** Podmienia całą listę (import z pliku, przywracanie z historii). */
  const replaceAll = useCallback(
    (next: PackingItem[], options: { cloud?: boolean } = {}): PackingItem[] => commit(next, options),
    [commit],
  );

  /* ---------- chmura ---------- */

  const pullFromCloud = useCallback(async () => {
    if (!isCloudConnected()) return;
    setSyncStatus('loading');
    try {
      const remote = await pullItemsFromCloud();
      if (remote) commit(enrichWithDefaults(remote, DEFAULT_ITEMS), { cloud: false });
      setSyncError('');
      setSyncStatus('saved');
    } catch (e) {
      setSyncError(errorMessage(e));
      setSyncStatus('error');
    }
  }, [commit]);

  // Na starcie: jeśli chmura jest podłączona, sprawdź czy nie ma nowszej listy
  useEffect(() => {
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
            commit(enrichWithDefaults(remote, DEFAULT_ITEMS), { cloud: false });
          } else {
            await pushItemsToCloud(itemsRef.current);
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
        await pushItemsToCloud(itemsRef.current);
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

  /** Przywraca wersję z historii; przywrócenie samo też zapisuje się jako nowa wersja. */
  const restoreRevision = useCallback(
    async (versionSha: string): Promise<void> => {
      const { items: oldItems, updatedAt } = await fetchRevisionItems(versionSha);
      setLocalUpdatedAt(updatedAt);
      commit(enrichWithDefaults(oldItems, DEFAULT_ITEMS)); // cloud: true — historia zachowa też obecną wersję
    },
    [commit],
  );

  /**
   * Resetuje dane do fabrycznych DEFAULT_ITEMS z aktualnymi kategoriami.
   * Czyści spakowanie, zapisuje w localStorage i natychmiast wysyła czystą wersję do chmury.
   */
  const resetToDefaults = useCallback(async (): Promise<void> => {
    const cleanItems: PackingItem[] = DEFAULT_ITEMS.map((item) => ({
      ...item,
      categoryIds: [...item.categoryIds],
      quantities: { ...item.quantities },
      packedIn: [],
    }));

    commit(cleanItems);
    if (isCloudConnected()) {
      setSyncStatus('saving');
      try {
        await pushItemsToCloud(cleanItems);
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
    syncStatus,
    syncError,
    cloudConnected,
    togglePacked,
    toggleSkipped,
    changeQuantity,
    addItem,
    updateItem,
    toggleAssignment,
    unassignCategories,
    deleteItem,
    resetCategory,
    replaceAll,
    pullFromCloud,
    connectCloud,
    disconnectCloud,
    restoreRevision,
    resetToDefaults,
    deleteCloud,
  };
}
