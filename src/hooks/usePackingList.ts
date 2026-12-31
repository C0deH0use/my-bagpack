import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CatalogItem,
  ConnectResult,
  GraphicVariant,
  ItemAssignment,
  ItemFormValues,
  Person,
  SyncStatus,
  TripPreset,
} from '../domain/entities';
import { DEFAULT_ASSIGNMENTS } from '../data/defaultAssignments';
import { DEFAULT_ITEMS, REPO_ALL_ITEM_IDS } from '../data/defaultItems';
import { DEFAULT_PERSONS } from '../data/persons';
import { DEFAULT_TRIPS } from '../data/defaultTrips';
import * as assignmentService from '../domain/services/assignmentService';
import * as catalogService from '../domain/services/catalogService';
import * as personService from '../domain/services/personService';
import * as tripService from '../domain/services/tripService';
import type { TripPresetFormValues } from '../domain/services/tripService';
import {
  clearCloudCredentials,
  deleteCloudGist,
  fetchRevisionState,
  findExistingGistId,
  getGistId,
  getToken,
  isCloudConnected,
  pullStateFromCloud,
  pushStateToCloud,
  setGistId,
  setLocalUpdatedAt,
  setToken,
} from '../infra/gistClient';
import {
  clearDismissedDefaultTripIds,
  dismissDefaultTripId,
  loadDeletedItemIds,
  loadStoredAssignments,
  loadStoredCatalogItems,
  loadStoredPersons,
  loadStoredTrips,
  mergeUnseededDefaultTrips,
  storeAssignments,
  storeCatalogItems,
  storeDeletedItemIds,
  storePersons,
  storeTrips,
} from '../infra/storage';

const CLOUD_SAVE_DELAY_MS = 1200;

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

interface StateCommitPatch {
  persons?: Person[];
  items?: CatalogItem[];
  deletedItemIds?: string[];
  assignments?: ItemAssignment[];
  trips?: TripPreset[];
  cloud?: boolean;
}

export function usePackingList() {
  const [persons, setPersons] = useState<Person[]>(() => loadStoredPersons(DEFAULT_PERSONS));
  const [items, setItems] = useState<CatalogItem[]>(() => loadStoredCatalogItems(DEFAULT_ITEMS));
  const [deletedItemIds, setDeletedItemIds] = useState<string[]>(() => loadDeletedItemIds());
  const [assignments, setAssignments] = useState<ItemAssignment[]>(() =>
    loadStoredAssignments(DEFAULT_ASSIGNMENTS),
  );
  const [trips, setTrips] = useState<TripPreset[]>(() =>
    loadStoredTrips(loadStoredPersons(DEFAULT_PERSONS), DEFAULT_TRIPS),
  );
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(isCloudConnected() ? 'loading' : 'local');
  const [syncError, setSyncError] = useState('');
  const [cloudConnected, setCloudConnected] = useState(isCloudConnected());
  const [initialSyncDone, setInitialSyncDone] = useState(!isCloudConnected());

  const personsRef = useRef(persons);
  const itemsRef = useRef(items);
  const deletedItemIdsRef = useRef(deletedItemIds);
  const assignmentsRef = useRef(assignments);
  const tripsRef = useRef(trips);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pushToCloud = useCallback(async () => {
    if (!getToken()) {
      setSyncStatus('local');
      return;
    }
    setSyncStatus('saving');
    try {
      await pushStateToCloud({
        persons: personsRef.current,
        items: itemsRef.current,
        deletedItemIds: deletedItemIdsRef.current,
        assignments: assignmentsRef.current,
        trips: tripsRef.current,
      });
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

  const commit = useCallback(
    (patch: StateCommitPatch) => {
      if (patch.persons !== undefined) {
        personsRef.current = patch.persons;
        setPersons(patch.persons);
        storePersons(patch.persons);
      }
      if (patch.items !== undefined) {
        itemsRef.current = patch.items;
        setItems(patch.items);
        storeCatalogItems(patch.items);
      }
      if (patch.deletedItemIds !== undefined) {
        deletedItemIdsRef.current = patch.deletedItemIds;
        setDeletedItemIds(patch.deletedItemIds);
        storeDeletedItemIds(patch.deletedItemIds);
      }
      if (patch.assignments !== undefined) {
        assignmentsRef.current = patch.assignments;
        setAssignments(patch.assignments);
        storeAssignments(patch.assignments);
      }
      if (patch.trips !== undefined) {
        tripsRef.current = patch.trips;
        setTrips(patch.trips);
        storeTrips(patch.trips);
      }
      if (patch.cloud !== false) scheduleCloudSave();
    },
    [scheduleCloudSave],
  );

  /* ---------- akcje na relacjach ---------- */

  const togglePacked = useCallback(
    (itemId: string, personId: string, categoryIds: string[]): ItemAssignment[] => {
      const next = assignmentService.toggleAssignmentPacked(
        assignmentsRef.current,
        itemId,
        personId,
        categoryIds,
      );
      commit({ assignments: next });
      return next;
    },
    [commit],
  );

  const toggleSkipped = useCallback(
    (itemId: string, personId: string, categoryIds: string[]): ItemAssignment[] => {
      const next = assignmentService.toggleAssignmentSkipped(
        assignmentsRef.current,
        itemId,
        personId,
        categoryIds,
      );
      commit({ assignments: next });
      return next;
    },
    [commit],
  );

  const changeQuantity = useCallback(
    (itemId: string, personId: string, categoryIds: string[], delta: number): ItemAssignment[] => {
      const next = assignmentService.changeAssignmentQuantity(
        assignmentsRef.current,
        itemId,
        personId,
        categoryIds,
        delta,
      );
      commit({ assignments: next });
      return next;
    },
    [commit],
  );

  const setVariantForRelation = useCallback(
    (itemId: string, personId: string, variantId: string, categoryIds?: string[]): void => {
      const next = assignmentService.setAssignmentVariant(
        assignmentsRef.current,
        itemId,
        personId,
        variantId,
        categoryIds,
      );
      commit({ assignments: next });
    },
    [commit],
  );

  const toggleCategoryAssignment = useCallback(
    (itemId: string, personId: string, categoryId: string, preferredVariantId?: string): void => {
      const next = assignmentService.toggleCategoryAssignment(
        assignmentsRef.current,
        itemId,
        personId,
        categoryId,
        preferredVariantId,
      );
      commit({ assignments: next });
    },
    [commit],
  );

  const unassignCategories = useCallback(
    (itemId: string, personId: string, categoryIds: string[]): void => {
      const next = assignmentService.unassignCategories(
        assignmentsRef.current,
        itemId,
        personId,
        categoryIds,
      );
      commit({ assignments: next });
    },
    [commit],
  );

  const resetCategory = useCallback(
    (categoryIds: string[], personIds: string[] = [personService.ALL_PERSONS_ID]): void => {
      const next = assignmentService.resetAssignments(assignmentsRef.current, categoryIds, personIds);
      commit({ assignments: next });
    },
    [commit],
  );

  const restoreSkipped = useCallback(
    (categoryIds: string[]): void => {
      const next = assignmentService.restoreSkippedAssignments(assignmentsRef.current, categoryIds);
      commit({ assignments: next });
    },
    [commit],
  );

  /* ---------- akcje na elementach i wariantach ---------- */

  const addItem = useCallback(
    (values: ItemFormValues): CatalogItem => {
      const id = `item-${Date.now()}`;
      const variants: GraphicVariant[] = values.variants.map((v) => ({
        id: v.id,
        ...(v.label?.trim() ? { label: v.label.trim() } : {}),
        src: v.src,
      }));
      const defaultVariantId = variants.some((v) => v.id === values.defaultVariantId)
        ? values.defaultVariantId
        : variants[0]?.id ?? 'default';

      const newItem: CatalogItem = {
        id,
        name: values.name.trim(),
        defaultVariantId,
        variants,
      };

      const validVariantIds = new Set(variants.map((v) => v.id));
      const nextItems = catalogService.upsertCatalogItem(itemsRef.current, newItem);
      const nextDeleted = deletedItemIdsRef.current.filter((x) => x !== id);
      const nextAssignments = assignmentService.syncItemRelations(
        assignmentsRef.current,
        id,
        values.relations,
        validVariantIds,
        defaultVariantId,
      );

      commit({ items: nextItems, deletedItemIds: nextDeleted, assignments: nextAssignments });
      return newItem;
    },
    [commit],
  );

  const updateItem = useCallback(
    (id: string, values: ItemFormValues): CatalogItem | null => {
      const existing = itemsRef.current.find((i) => i.id === id);
      if (!existing) return null;

      const variants: GraphicVariant[] = values.variants.map((v) => ({
        id: v.id,
        ...(v.label?.trim() ? { label: v.label.trim() } : {}),
        src: v.src,
      }));
      const defaultVariantId = variants.some((v) => v.id === values.defaultVariantId)
        ? values.defaultVariantId
        : variants[0]?.id ?? 'default';

      const updated: CatalogItem = {
        id,
        name: values.name.trim(),
        defaultVariantId,
        variants,
        ...(existing.author ? { author: existing.author } : {}),
        ...(existing.issueNumber !== undefined ? { issueNumber: existing.issueNumber } : {}),
      };

      const validVariantIds = new Set(variants.map((v) => v.id));
      const nextItems = catalogService.upsertCatalogItem(itemsRef.current, updated);
      const nextDeleted = deletedItemIdsRef.current.filter((x) => x !== id);
      const synced = assignmentService.syncItemRelations(
        assignmentsRef.current,
        id,
        values.relations,
        validVariantIds,
        defaultVariantId,
      );
      const nextAssignments = assignmentService.cleanupRemovedVariants(
        synced,
        id,
        validVariantIds,
        defaultVariantId,
      );

      commit({ items: nextItems, deletedItemIds: nextDeleted, assignments: nextAssignments });
      return updated;
    },
    [commit],
  );

  const deleteItems = useCallback(
    (ids: string[]): void => {
      const idSet = new Set(ids);
      if (idSet.size === 0) return;

      const nextItems = itemsRef.current.filter((i) => !idSet.has(i.id));
      const nextAssignments = assignmentsRef.current.filter((a) => !idSet.has(a.itemId));
      const nextDeletedSet = new Set(deletedItemIdsRef.current);
      for (const id of idSet) {
        if (REPO_ALL_ITEM_IDS.has(id)) nextDeletedSet.add(id);
      }

      commit({
        items: nextItems,
        deletedItemIds: [...nextDeletedSet],
        assignments: nextAssignments,
      });
    },
    [commit],
  );

  const deleteItem = useCallback(
    (id: string): void => {
      deleteItems([id]);
    },
    [deleteItems],
  );

  const restoreLocalItem = useCallback(
    (item: CatalogItem): void => {
      const nextItems = catalogService.upsertCatalogItem(itemsRef.current, item);
      const nextDeleted = deletedItemIdsRef.current.filter((x) => x !== item.id);
      commit({ items: nextItems, deletedItemIds: nextDeleted });
    },
    [commit],
  );

  /* ---------- akcje na osobach (dynamiczna konfiguracja w Gist) ---------- */

  const createPerson = useCallback(
    (input: { name: string; icon: string; colorPresetId: string }): Person => {
      const { persons: nextPersons, created } = personService.addPerson(personsRef.current, input);
      commit({ persons: nextPersons });
      return created;
    },
    [commit],
  );

  const editPerson = useCallback(
    (id: string, patch: { name: string; icon: string; colorPresetId?: string }): void => {
      const nextPersons = personService.updatePerson(personsRef.current, id, patch);
      commit({ persons: nextPersons });
    },
    [commit],
  );

  const reorderPerson = useCallback(
    (id: string, direction: -1 | 1): void => {
      const nextPersons = personService.movePerson(personsRef.current, id, direction);
      commit({ persons: nextPersons });
    },
    [commit],
  );

  const deletePerson = useCallback(
    (id: string): void => {
      const {
        persons: nextPersons,
        assignments: nextAssignments,
        trips: nextTrips,
      } = personService.removePersonCascade(
        personsRef.current,
        assignmentsRef.current,
        tripsRef.current,
        id,
      );
      commit({ persons: nextPersons, assignments: nextAssignments, trips: nextTrips });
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
        skippedKeys: [...new Set(values.skippedKeys)],
        quantities: { ...values.quantities },
        ...(values.variantOverrides ? { variantOverrides: { ...values.variantOverrides } } : {}),
        ...(values.easterEggCategoryId ? { easterEggCategoryId: values.easterEggCategoryId } : {}),
        createdAt: now,
        updatedAt: now,
      };
      commit({ trips: [trip, ...tripsRef.current] });
      return trip;
    },
    [commit],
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
          skippedKeys: [...new Set(values.skippedKeys)],
          quantities: { ...values.quantities },
          updatedAt: now,
        };
        if (values.easterEggCategoryId) next.easterEggCategoryId = values.easterEggCategoryId;
        else delete next.easterEggCategoryId;
        if (notes) next.notes = notes;
        else delete next.notes;
        if (values.variantOverrides && Object.keys(values.variantOverrides).length > 0) {
          next.variantOverrides = { ...values.variantOverrides };
        } else {
          delete next.variantOverrides;
        }
        updatedTrip = next;
        return next;
      });
      if (updatedTrip) commit({ trips: nextTrips });
      return updatedTrip;
    },
    [commit],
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
        skippedKeys: [...source.skippedKeys],
        quantities: { ...source.quantities },
        ...(source.variantOverrides ? { variantOverrides: { ...source.variantOverrides } } : {}),
        createdAt: now,
        updatedAt: now,
      };
      commit({ trips: [copy, ...tripsRef.current] });
      return copy;
    },
    [commit],
  );

  const deleteTrip = useCallback(
    (id: string): void => {
      if (DEFAULT_TRIPS.some((t) => t.id === id)) {
        dismissDefaultTripId(id);
      }
      commit({ trips: tripsRef.current.filter((t) => t.id !== id) });
    },
    [commit],
  );

  const applyTrip = useCallback(
    (id: string, options: { clearPacked?: boolean } = {}): TripPreset | null => {
      const preset = tripsRef.current.find((t) => t.id === id);
      if (!preset) return null;
      const nextAssignments = tripService.applyTripPresetToAssignments(
        assignmentsRef.current,
        preset,
        options,
      );
      commit({ assignments: nextAssignments });
      return preset;
    },
    [commit],
  );

  /* ---------- import / chmura / reset ---------- */

  const replaceAllState = useCallback(
    (payload: {
      persons: Person[];
      items: CatalogItem[];
      customItems?: CatalogItem[];
      deletedItemIds?: string[];
      assignments: ItemAssignment[];
      trips?: TripPreset[];
      cloud?: boolean;
    }): void => {
      const nextPersons = personService.normalizePersons(payload.persons, DEFAULT_PERSONS);
      const baseItems = catalogService.normalizeCatalogItems(payload.items);
      const legacyCustom = Array.isArray(payload.customItems)
        ? catalogService.normalizeCatalogItems(payload.customItems)
        : [];
      const combinedMap = new Map(baseItems.map((i) => [i.id, i]));
      for (const item of legacyCustom) {
        if (!combinedMap.has(item.id)) combinedMap.set(item.id, item);
      }
      const nextDeleted =
        payload.deletedItemIds ??
        [...REPO_ALL_ITEM_IDS].filter((id) => !combinedMap.has(id));
      const mergedItems = catalogService.mergeCatalogWithRepo(
        DEFAULT_ITEMS,
        [...combinedMap.values()],
        nextDeleted,
      );

      commit({
        persons: nextPersons,
        items: mergedItems,
        deletedItemIds: nextDeleted,
        assignments: assignmentService.normalizeAssignments(payload.assignments),
        ...(payload.trips !== undefined
          ? { trips: tripService.normalizeTrips(payload.trips, nextPersons) }
          : {}),
        cloud: payload.cloud,
      });
    },
    [commit],
  );

  const pullFromCloud = useCallback(async () => {
    if (!isCloudConnected()) {
      setInitialSyncDone(true);
      return;
    }
    setSyncStatus('loading');
    try {
      const remote = await pullStateFromCloud();
      if (remote) {
        const nextDeleted = remote.deletedItemIds ?? [];
        const mergedItems = catalogService.mergeCatalogWithRepo(
          DEFAULT_ITEMS,
          remote.items,
          nextDeleted,
        );
        const remoteTrips = remote.trips ?? tripsRef.current;
        const { trips: mergedTrips, added: addedDefaultTrips } = mergeUnseededDefaultTrips(
          remoteTrips,
          DEFAULT_TRIPS,
        );
        commit({
          persons: remote.persons,
          items: mergedItems,
          deletedItemIds: nextDeleted,
          assignments: remote.assignments,
          ...(remote.trips !== undefined || addedDefaultTrips ? { trips: mergedTrips } : {}),
          cloud: addedDefaultTrips,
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

  useEffect(() => {
    void pullFromCloud();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connectCloud = useCallback(
    async (token: string, joinGistId: string): Promise<ConnectResult> => {
      if (!token) return { ok: false, message: 'Najpierw wklej token GitHub 🙂' };

      const wasConnected = isCloudConnected();
      setToken(token);
      setSyncStatus('loading');

      try {
        let gistId = joinGistId || getGistId();
        let foundAutomatically = false;
        if (!gistId) {
          gistId = await findExistingGistId();
          foundAutomatically = !!gistId;
        }

        if (gistId) {
          setGistId(gistId);
          const remote = await pullStateFromCloud();
          if (remote) {
            const nextDeleted = remote.deletedItemIds ?? [];
            const mergedItems = catalogService.mergeCatalogWithRepo(
              DEFAULT_ITEMS,
              remote.items,
              nextDeleted,
            );
            commit({
              persons: remote.persons,
              items: mergedItems,
              deletedItemIds: nextDeleted,
              assignments: remote.assignments,
              ...(remote.trips !== undefined ? { trips: remote.trips } : {}),
              cloud: false,
            });
          } else {
            await pushStateToCloud({
              persons: personsRef.current,
              items: itemsRef.current,
              deletedItemIds: deletedItemIdsRef.current,
              assignments: assignmentsRef.current,
              trips: tripsRef.current,
            });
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

        setSyncStatus('saving');
        await pushStateToCloud({
          persons: personsRef.current,
          items: itemsRef.current,
          deletedItemIds: deletedItemIdsRef.current,
          assignments: assignmentsRef.current,
          trips: tripsRef.current,
        });
        setSyncError('');
        setSyncStatus('saved');
        setCloudConnected(true);
        return { ok: true, message: 'Utworzyliśmy Waszą chmurkę! 🎉 Od teraz wystarczy sam token.' };
      } catch (e) {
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

  const restoreRevision = useCallback(
    async (versionSha: string): Promise<void> => {
      const remote = await fetchRevisionState(versionSha);
      setLocalUpdatedAt(remote.updatedAt);

      const nextDeleted = remote.deletedItemIds ?? [];
      const nextItems = catalogService.mergeCatalogWithRepo(
        DEFAULT_ITEMS,
        remote.items,
        nextDeleted,
      );

      commit({
        persons: remote.persons,
        items: nextItems,
        deletedItemIds: nextDeleted,
        assignments: remote.assignments,
        ...(remote.trips !== undefined ? { trips: remote.trips } : {}),
      });
    },
    [commit],
  );

  const resetToDefaults = useCallback(async (): Promise<void> => {
    clearDismissedDefaultTripIds();
    const cleanPersons = DEFAULT_PERSONS.map((p) => ({ ...p }));
    const cleanItems = DEFAULT_ITEMS.map((item) => catalogService.cloneCatalogItem(item));
    const cleanAssignments = assignmentService.cloneAssignments(DEFAULT_ASSIGNMENTS);
    const cleanTrips = DEFAULT_TRIPS.map((t) => ({
      ...t,
      categoryIds: [...t.categoryIds],
      personIds: [...t.personIds],
      skippedKeys: [...t.skippedKeys],
      quantities: { ...t.quantities },
    }));

    commit({
      persons: cleanPersons,
      items: cleanItems,
      deletedItemIds: [],
      assignments: cleanAssignments,
      trips: cleanTrips,
    });

    if (isCloudConnected()) {
      setSyncStatus('saving');
      try {
        await pushStateToCloud({
          persons: cleanPersons,
          items: cleanItems,
          deletedItemIds: [],
          assignments: cleanAssignments,
          trips: cleanTrips,
        });
        setSyncError('');
        setSyncStatus('saved');
      } catch (e) {
        setSyncError(errorMessage(e));
        setSyncStatus('error');
        throw e;
      }
    }
  }, [commit]);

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

  const syncNow = useCallback(async (): Promise<'pulled' | 'pushed'> => {
    if (!isCloudConnected()) {
      throw new Error('Najpierw połącz chmurkę GitHub.');
    }
    setSyncStatus('loading');
    try {
      const remote = await pullStateFromCloud();
      if (remote) {
        const nextDeleted = remote.deletedItemIds ?? [];
        const mergedItems = catalogService.mergeCatalogWithRepo(
          DEFAULT_ITEMS,
          remote.items,
          nextDeleted,
        );
        const remoteTrips = remote.trips ?? tripsRef.current;
        const { trips: mergedTrips, added: addedDefaultTrips } = mergeUnseededDefaultTrips(
          remoteTrips,
          DEFAULT_TRIPS,
        );
        commit({
          persons: remote.persons,
          items: mergedItems,
          deletedItemIds: nextDeleted,
          assignments: remote.assignments,
          ...(remote.trips !== undefined || addedDefaultTrips ? { trips: mergedTrips } : {}),
          cloud: addedDefaultTrips,
        });
        setSyncError('');
        setSyncStatus('saved');
        return 'pulled';
      }
      await pushToCloud();
      return 'pushed';
    } catch (e) {
      setSyncError(errorMessage(e));
      setSyncStatus('error');
      throw e;
    }
  }, [commit, pushToCloud]);

  return {
    persons,
    items,
    deletedItemIds,
    assignments,
    trips,
    syncStatus,
    syncError,
    cloudConnected,
    initialSyncDone,
    togglePacked,
    toggleSkipped,
    changeQuantity,
    setVariantForRelation,
    toggleCategoryAssignment,
    unassignCategories,
    resetCategory,
    restoreSkipped,
    addItem,
    updateItem,
    deleteItem,
    deleteItems,
    restoreLocalItem,
    createPerson,
    editPerson,
    reorderPerson,
    deletePerson,
    createTrip,
    updateTrip,
    duplicateTrip,
    deleteTrip,
    applyTrip,
    replaceAllState,
    pullFromCloud,
    syncNow,
    connectCloud,
    disconnectCloud,
    restoreRevision,
    resetToDefaults,
    deleteCloud,
  };
}
