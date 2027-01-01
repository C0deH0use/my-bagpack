import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  CatalogItem,
  Category,
  EasterEggGame,
  GraphicVariant,
  PackingCardEntry,
  Person,
} from './domain/entities';
import { CATEGORIES } from './data/categories';
import { REPO_ALL_ITEM_IDS } from './data/defaultItems';
import * as assignmentService from './domain/services/assignmentService';
import {
  hasClaimedEasterEgg,
  markEasterEggClaimed,
  resolveEasterEggGame,
  resolveTripMainEasterEggCategoryId,
} from './domain/services/easterEggService';
import {
  ALL_PERSONS_ID,
  findPersonById,
  getFamilyMembers,
  getSharedPerson,
  SHARED_PERSON_ID,
} from './domain/services/personService';
import { formatTripPersonsLabel, snapshotViewToTripData } from './domain/services/tripService';
import {
  buildCreateItemsIssueExport,
  buildDeleteItemsIssueExport,
  buildUpdateItemsIssueExport,
} from './infra/githubIssueExport';
import { usePackingList } from './hooks/usePackingList';
import { playSound } from './lib/sounds';
import { Header } from './components/Header';
import { CategoryTabs } from './components/CategoryTabs';
import { PersonTabs } from './components/PersonTabs';
import { ProgressCard } from './components/ProgressCard';
import { ItemCard } from './components/ItemCard';
import { EmptyState } from './components/EmptyState';
import { ItemEditor } from './components/ItemEditor';
import { CatalogPickerModal } from './components/CatalogPickerModal';
import { ViewFilterBar, type SortOption, type StatusFilter } from './components/ViewFilterBar';
import { AdminPanel, type AdminTab, type ImportPayload } from './components/AdminPanel';
import { HistoryModal } from './components/HistoryModal';
import { TripsModal } from './components/TripsModal';
import { ActiveTripCard } from './components/ActiveTripCard';
import { ImageLightboxModal } from './components/ImageLightboxModal';
import { EasterEggOverlay } from './components/EasterEggOverlay';
import { ConfettiCanvas, type ConfettiHandle } from './components/ConfettiCanvas';
import { IconMinimize, IconPlus } from './components/icons';

const ACTIVE_TRIP_KEY = 'mpc_active_trip_id';

function normalizeForSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l');
}

export default function App() {
  const list = usePackingList();

  const familyMembers = useMemo(() => getFamilyMembers(list.persons), [list.persons]);
  const sharedPerson = useMemo(() => getSharedPerson(list.persons), [list.persons]);
  const allFamilyIds = useMemo(() => familyMembers.map((m) => m.id), [familyMembers]);

  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>(['wyjazd']);
  const [tripActivePersonId, setTripActivePersonId] = useState<string>(
    () => allFamilyIds[0] ?? sharedPerson.id,
  );
  const [selectedPersonIds, setSelectedPersonIds] = useState<string[]>(() => allFamilyIds);
  const [includeShared, setIncludeShared] = useState(true);

  const [itemEditorOpen, setItemEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CatalogItem | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('unpacked');
  const [sortBy, setSortBy] = useState<SortOption>('default');
  const [searchQuery, setSearchQuery] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [adminInitialTab, setAdminInitialTab] = useState<AdminTab>('items');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [tripsOpen, setTripsOpen] = useState(false);
  const [tripsModalMode, setTripsModalMode] = useState<'list' | 'snapshot' | 'edit'>('list');
  const [tripsEditId, setTripsEditId] = useState<string | null>(null);
  const [packingFocusMode, setPackingFocusMode] = useState(false);
  const [activeTripId, setActiveTripId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(ACTIVE_TRIP_KEY);
    } catch {
      return null;
    }
  });
  const [toast, setToast] = useState<string | null>(null);
  const [previewState, setPreviewState] = useState<{
    item: CatalogItem;
    person: Person | null;
    variant: GraphicVariant | null;
  } | null>(null);
  const [celebration, setCelebration] = useState<{
    categories: Category[];
    persons: Person[];
  } | null>(null);
  const [activeEasterEgg, setActiveEasterEgg] = useState<{
    game: EasterEggGame;
    person: Person;
    category: Category;
  } | null>(null);

  const confettiRef = useRef<ConfettiHandle>(null);
  const urlTripHandledRef = useRef(false);
  const prevFamilyIdsRef = useRef<string[]>(allFamilyIds);

  // Gdy użytkownik doda/usunie osobę w konfiguracji, dopasowujemy wybór filtrów
  useEffect(() => {
    const prevSet = new Set(prevFamilyIdsRef.current);
    const addedIds = allFamilyIds.filter((id) => !prevSet.has(id));
    prevFamilyIdsRef.current = allFamilyIds;

    setSelectedPersonIds((prev) => {
      const valid = prev.filter((id) => allFamilyIds.includes(id));
      const merged = [...valid, ...addedIds];
      if (merged.length === 0 && !includeShared && allFamilyIds.length > 0) {
        return [...allFamilyIds];
      }
      return merged;
    });
  }, [allFamilyIds, includeShared]);

  const activeTrip = useMemo(
    () => (activeTripId ? list.trips.find((t) => t.id === activeTripId) ?? null : null),
    [activeTripId, list.trips],
  );

  const showToast = (msg: string) => setToast(msg);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  const persistActiveTripId = (id: string | null) => {
    setActiveTripId(id);
    try {
      if (id) localStorage.setItem(ACTIVE_TRIP_KEY, id);
      else localStorage.removeItem(ACTIVE_TRIP_KEY);
    } catch {
      // ignorujemy w trybie prywatnym
    }
  };

  const selectedCategories = useMemo(
    () => CATEGORIES.filter((c) => selectedCategoryIds.includes(c.id)),
    [selectedCategoryIds],
  );

  const inTripPackingMode = Boolean(activeTrip);

  const activeTripPeople = useMemo<Person[]>(() => {
    if (!activeTrip) return [];
    return [
      ...familyMembers.filter((m) => activeTrip.personIds.includes(m.id)),
      ...(activeTrip.includeShared ? [sharedPerson] : []),
    ];
  }, [activeTrip, familyMembers, sharedPerson]);

  useEffect(() => {
    if (!activeTrip || activeTripPeople.length === 0) return;
    if (activeTripPeople.some((p) => p.id === tripActivePersonId)) return;
    setTripActivePersonId(activeTripPeople[0].id);
  }, [activeTrip, activeTripPeople, tripActivePersonId]);

  const activePersons = useMemo(() => {
    if (inTripPackingMode) {
      return [findPersonById(list.persons, tripActivePersonId)];
    }
    if (selectedPersonIds.length === familyMembers.length && includeShared) return [];
    const result: Person[] = familyMembers.filter((p) => selectedPersonIds.includes(p.id));
    if (includeShared) result.push(sharedPerson);
    return result;
  }, [inTripPackingMode, list.persons, tripActivePersonId, selectedPersonIds, familyMembers, includeShared, sharedPerson]);

  const currentPerson = inTripPackingMode
    ? findPersonById(list.persons, tripActivePersonId)
    : selectedPersonIds.length === 1 && !includeShared
      ? findPersonById(list.persons, selectedPersonIds[0])
      : null;

  const currentSnapshotPersonIds = inTripPackingMode
    ? tripActivePersonId === sharedPerson.id
      ? []
      : [tripActivePersonId]
    : selectedPersonIds;

  const currentSnapshotIncludeShared = inTripPackingMode
    ? tripActivePersonId === sharedPerson.id
    : includeShared;

  const activeTripProgress = useMemo(() => {
    if (!activeTrip) return [];
    return activeTripPeople.map((person) => {
      const cards = assignmentService.buildPackingCards({
        items: list.items,
        assignments: list.assignments,
        persons: list.persons,
        selectedCategoryIds,
        selectedPersonIds: [person.id],
        includeShared: person.id === sharedPerson.id,
        singlePersonId: person.id,
      });
      const active = cards.filter((c) => !c.isSkipped);
      const packed = active.filter((c) => c.isPacked).length;
      return {
        person,
        packed,
        total: active.length,
        isDone: active.length > 0 && packed === active.length,
      };
    });
  }, [activeTrip, activeTripPeople, selectedCategoryIds, list.items, list.assignments, list.persons, sharedPerson.id]);

  /* ---------- karty widoku pakowania ---------- */

  const packingCards = useMemo<PackingCardEntry[]>(() => {
    return assignmentService.buildPackingCards({
      items: list.items,
      assignments: list.assignments,
      persons: list.persons,
      selectedCategoryIds,
      selectedPersonIds,
      includeShared,
      singlePersonId: inTripPackingMode ? tripActivePersonId : null,
    });
  }, [
    list.items,
    list.assignments,
    list.persons,
    selectedCategoryIds,
    selectedPersonIds,
    includeShared,
    inTripPackingMode,
    tripActivePersonId,
  ]);

  const activePackingCards = useMemo(
    () => packingCards.filter((c) => !c.isSkipped),
    [packingCards],
  );
  const totalContextSkipped = packingCards.length - activePackingCards.length;
  const totalContextPacked = activePackingCards.filter((c) => c.isPacked).length;

  const viewTotalCount = packingCards.length;
  const viewSkippedCount = totalContextSkipped;
  const viewPackedCount = totalContextPacked;
  const viewUnpackedCount = viewTotalCount - viewPackedCount - viewSkippedCount;

  const displayedPackingCards = useMemo(() => {
    let result = packingCards;
    if (statusFilter === 'unpacked') {
      result = result.filter((c) => !c.isSkipped && !c.isPacked);
    } else if (statusFilter === 'packed') {
      result = result.filter((c) => !c.isSkipped && c.isPacked);
    } else if (statusFilter === 'skipped') {
      result = result.filter((c) => c.isSkipped);
    }
    if (searchQuery.trim()) {
      const q = normalizeForSearch(searchQuery.trim());
      result = result.filter((c) => normalizeForSearch(c.item.name).includes(q));
    }
    if (sortBy !== 'default') {
      result = [...result].sort((a, b) => {
        if (a.isSkipped !== b.isSkipped) return a.isSkipped ? 1 : -1;
        if (sortBy === 'name-asc') return a.item.name.localeCompare(b.item.name, 'pl');
        if (sortBy === 'name-desc') return b.item.name.localeCompare(a.item.name, 'pl');
        if (sortBy === 'status-unpacked') {
          if (a.isPacked !== b.isPacked) return a.isPacked ? 1 : -1;
          return a.item.name.localeCompare(b.item.name, 'pl');
        }
        if (sortBy === 'status-packed') {
          if (a.isPacked !== b.isPacked) return a.isPacked ? -1 : 1;
          return a.item.name.localeCompare(b.item.name, 'pl');
        }
        return 0;
      });
    } else if (viewSkippedCount > 0) {
      result = [...result].sort((a, b) => (a.isSkipped === b.isSkipped ? 0 : a.isSkipped ? 1 : -1));
    }
    return result;
  }, [packingCards, statusFilter, searchQuery, sortBy, viewSkippedCount]);

  const hasActiveFilters =
    statusFilter !== 'unpacked' ||
    sortBy !== 'default' ||
    searchQuery.trim() !== '';

  const handleResetFilters = () => {
    setStatusFilter('unpacked');
    setSortBy('default');
    setSearchQuery('');
  };

  const enterPackingFocusMode = () => {
    if (statusFilter === 'skipped' || statusFilter === 'all') {
      setStatusFilter('unpacked');
    }
    setPackingFocusMode(true);
  };

  useEffect(() => {
    if (!packingFocusMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (
        activeEasterEgg ||
        previewState ||
        pickerOpen ||
        tripsOpen ||
        historyOpen ||
        itemEditorOpen ||
        settingsOpen
      ) {
        return;
      }
      setPackingFocusMode(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    packingFocusMode,
    activeEasterEgg,
    previewState,
    pickerOpen,
    tripsOpen,
    historyOpen,
    itemEditorOpen,
    settingsOpen,
  ]);

  const doneIds = useMemo(
    () =>
      new Set(
        CATEGORIES.filter((cat) => {
          const active = list.assignments.filter(
            (a) => a.categoryId === cat.id && !a.skipped,
          );
          return active.length > 0 && active.every((a) => a.packed);
        }).map((c) => c.id),
      ),
    [list.assignments],
  );

  const personDoneIds = useMemo(() => {
    const catSet = new Set(selectedCategoryIds);
    const done = new Set<string>();
    for (const person of list.persons) {
      const relevant = list.assignments.filter(
        (a) => a.personId === person.id && catSet.has(a.categoryId) && !a.skipped,
      );
      if (relevant.length > 0 && relevant.every((a) => a.packed)) {
        done.add(person.id);
      }
    }
    return done;
  }, [list.persons, list.assignments, selectedCategoryIds]);

  // Skrót klawiaturowy do szybkiego testowania gry lokalnie (tylko w trybie dev: Vite)
  // Ctrl/Cmd + Shift + E lub Alt + E uruchamia mini-grę dla aktywnej osoby i kategorii.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
      ) {
        return;
      }
      const isTrigger =
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'e') ||
        (e.altKey && e.key.toLowerCase() === 'e');
      if (!isTrigger) return;
      e.preventDefault();

      const person =
        (inTripPackingMode
          ? findPersonById(list.persons, tripActivePersonId)
          : currentPerson) ??
        list.persons.find((p) => p.id === 'ania') ??
        familyMembers[0] ??
        sharedPerson;

      const mainCatId = activeTrip
        ? resolveTripMainEasterEggCategoryId(activeTrip.categoryIds, activeTrip.easterEggCategoryId)
        : null;
      const category =
        (mainCatId ? CATEGORIES.find((c) => c.id === mainCatId) : null) ??
        selectedCategories[0] ??
        CATEGORIES.find((c) => c.id === 'zima') ??
        CATEGORIES[0];

      const game = resolveEasterEggGame(person, category);
      if (game) {
        playSound('complete');
        setActiveEasterEgg({ game, person, category });
        showToast(`🎮 [DEV] Test gry: ${person.name} × ${category.name}`);
      } else {
        showToast(`Brak przypisanej gry dla ${person.name} × ${category.name}`);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTrip, currentPerson, familyMembers, inTripPackingMode, list.persons, selectedCategories, sharedPerson, tripActivePersonId]);

  useEffect(() => {
    if (!celebration) return;
    const timer = setTimeout(() => setCelebration(null), 2800);
    return () => clearTimeout(timer);
  }, [celebration]);

  const handleToggleCategory = (id: string) => {
    setSelectedCategoryIds((prev) => {
      if (prev.includes(id)) return prev.length > 1 ? prev.filter((c) => c !== id) : prev;
      return [...prev, id];
    });
  };

  const handleTogglePacked = (itemId: string, personId: string, catIds: string[]) => {
    if (catIds.length === 0) return;
    const prevAssignments = list.assignments;
    const nextAssignments = list.togglePacked(itemId, personId, catIds);
    const catSet = new Set(catIds);
    const isNowPacked = nextAssignments
      .filter((a) => a.itemId === itemId && a.personId === personId && catSet.has(a.categoryId))
      .every((a) => a.packed);

    playSound(isNowPacked ? 'check' : 'uncheck');

    // Easter Egg: w trybie zaplanowanego wyjazdu uruchamia się RAZ na wyjazd,
    // wyłącznie dla wybranej głównej kategorii (np. "Zima"), gdy dana osoba
    // właśnie spakuje w niej wszystkie niepominięte rzeczy.
    let triggeredEasterEgg = false;
    if (isNowPacked && inTripPackingMode && activeTrip) {
      const mainCatId = resolveTripMainEasterEggCategoryId(
        activeTrip.categoryIds,
        activeTrip.easterEggCategoryId,
      );
      if (mainCatId && catIds.includes(mainCatId) && !hasClaimedEasterEgg(activeTrip.id, personId, mainCatId)) {
        const prevCatActive = prevAssignments.filter(
          (a) => a.personId === personId && a.categoryId === mainCatId && !a.skipped,
        );
        const nextCatActive = nextAssignments.filter(
          (a) => a.personId === personId && a.categoryId === mainCatId && !a.skipped,
        );
        const wasCatDone = prevCatActive.length > 0 && prevCatActive.every((a) => a.packed);
        const isCatDone = nextCatActive.length > 0 && nextCatActive.every((a) => a.packed);
        if (!wasCatDone && isCatDone) {
          const category = CATEGORIES.find((c) => c.id === mainCatId);
          const targetPerson = findPersonById(list.persons, personId);
          if (category) {
            const game = resolveEasterEggGame(targetPerson, category);
            if (game) {
              markEasterEggClaimed(activeTrip.id, personId, mainCatId);
              triggeredEasterEgg = true;
              playSound('complete');
              confettiRef.current?.fire();
              setActiveEasterEgg({ game, person: targetPerson, category });
            }
          }
        }
      }
    }

    const nextCards = assignmentService.buildPackingCards({
      items: list.items,
      assignments: nextAssignments,
      persons: list.persons,
      selectedCategoryIds,
      selectedPersonIds,
      includeShared,
      singlePersonId: inTripPackingMode ? tripActivePersonId : null,
    });
    const relevant = nextCards.filter((c) => !c.isSkipped);
    const allPacked = relevant.length > 0 && relevant.every((c) => c.isPacked);
    if (isNowPacked && allPacked && !triggeredEasterEgg) {
      playSound('complete');
      confettiRef.current?.fire();
      setCelebration({ categories: selectedCategories, persons: activePersons });
    }
  };

  const handleToggleSkip = (itemId: string, personId: string, catIds: string[]) => {
    if (catIds.length === 0) return;
    list.toggleSkipped(itemId, personId, catIds);
    playSound('uncheck');
  };

  const handleChangeQuantity = (itemId: string, personId: string, catIds: string[], delta: number) => {
    if (catIds.length === 0) return;
    list.changeQuantity(itemId, personId, catIds, delta);
  };

  const handleReset = () => {
    const resetTargets =
      activePersons.length > 0 ? activePersons.map((p) => p.id) : [ALL_PERSONS_ID];
    const personsText =
      activePersons.length > 0 ? ` (${activePersons.map((p) => p.name).join(' + ')})` : '';

    if (totalContextPacked === 0 && totalContextSkipped === 0) return;
    const catNames = selectedCategories.map((c) => c.name).join(' + ');
    const catLabel = selectedCategories.length > 1 ? `kategoriach "${catNames}"` : `kategorii "${catNames}"`;
    const details: string[] = [];
    if (totalContextPacked > 0) details.push(`odznaczonych spakowanych: ${totalContextPacked}`);
    if (totalContextSkipped > 0) details.push(`przywróconych pominiętych: ${totalContextSkipped}`);

    if (window.confirm(`Zacząć od zera w ${catLabel}${personsText} (${details.join(', ')})?`)) {
      list.resetCategory(selectedCategoryIds, resetTargets);
      if (statusFilter === 'skipped' || statusFilter === 'packed') setStatusFilter('unpacked');
      playSound('uncheck');
      showToast('↺ Zresetowano stan pakowania');
    }
  };

  const handleTogglePerson = (id: string) => {
    setSelectedPersonIds((prev) => {
      if (prev.includes(id)) {
        const next = prev.filter((p) => p !== id);
        if (next.length === 0 && !includeShared) return prev;
        return next;
      }
      return allFamilyIds.filter((mId) => mId === id || prev.includes(mId));
    });
  };

  const handleToggleShared = () => {
    setIncludeShared((prev) => {
      if (prev && selectedPersonIds.length === 0) return prev;
      return !prev;
    });
  };

  const openAddModal = () => {
    setEditingItem(null);
    setItemEditorOpen(true);
  };

  const openEditModal = (item: CatalogItem) => {
    setEditingItem(item);
    setItemEditorOpen(true);
  };

  const handleSubmitItem = (
    values: Parameters<typeof list.addItem>[0],
    id?: string,
    options?: { sendToGitHub?: boolean },
  ) => {
    const aiRequests = values.variants
      .filter((v) => v.generateAiImage)
      .map((v) => ({
        variantId: v.id,
        ...(v.imagePrompt?.trim() ? { imagePrompt: v.imagePrompt.trim() } : {}),
      }));
    const shouldOpenGitHub = Boolean(options?.sendToGitHub) || aiRequests.length > 0;

    if (id) {
      const updated = list.updateItem(id, values);
      if (updated && shouldOpenGitHub) {
        const result = REPO_ALL_ITEM_IDS.has(id)
          ? buildUpdateItemsIssueExport([
              { id, item: updated, ...(aiRequests.length > 0 ? { generateVariants: aiRequests } : {}) },
            ])
          : buildCreateItemsIssueExport(
              [updated],
              aiRequests.length > 0
                ? aiRequests.map((r) => ({ itemId: updated.id, ...r }))
                : undefined,
            );
        if (result.needsClipboardPaste) {
          void navigator.clipboard.writeText(result.json).catch(() => {});
        }
        window.open(result.url, '_blank', 'noopener,noreferrer');
        showToast(
          `Otwarto Issue ${result.operation} na GitHubie — kliknij Create i zatwierdź przyciskiem Approve.`,
        );
      } else if (updated) {
        showToast(`✓ Zapisano „${updated.name}”`);
      }
    } else {
      const created = list.addItem(values);
      if (shouldOpenGitHub) {
        const result = buildCreateItemsIssueExport(
          [created],
          aiRequests.length > 0
            ? aiRequests.map((r) => ({ itemId: created.id, ...r }))
            : undefined,
        );
        if (result.needsClipboardPaste) {
          void navigator.clipboard.writeText(result.json).catch(() => {});
        }
        window.open(result.url, '_blank', 'noopener,noreferrer');
        showToast(
          'Otwarto Issue CREATE na GitHubie — kliknij Create i zatwierdź przyciskiem Approve.',
        );
      } else {
        showToast(`✓ Dodano „${created.name}”`);
      }
    }
    setItemEditorOpen(false);
    setEditingItem(null);
  };

  const handleDeleteLocalFromEditor = (item: CatalogItem) => {
    const inRepo = REPO_ALL_ITEM_IDS.has(item.id);
    const repoHint = inRepo
      ? '\n\nElement nadal pozostanie w repozytorium GitHub (src/data/items.json).'
      : '';
    if (
      !window.confirm(
        `Usunąć „${item.name}” lokalnie (z tego urządzenia${list.cloudConnected ? ' i chmury Gist' : ''})?${repoHint}`,
      )
    ) {
      return;
    }
    list.deleteItem(item.id);
    setItemEditorOpen(false);
    setEditingItem(null);
    showToast(`Usunięto lokalnie „${item.name}”. 🗑️`);
  };

  const handleDeleteGitHubFromEditor = (item: CatalogItem) => {
    const result = buildDeleteItemsIssueExport([item]);
    if (result.needsClipboardPaste) {
      void navigator.clipboard.writeText(result.json).catch(() => {});
    }
    window.open(result.url, '_blank', 'noopener,noreferrer');
    showToast('Otwarto Issue DELETE na GitHubie — kliknij Create i zatwierdź przyciskiem Approve.');
  };

  const handleImport = (payload: ImportPayload) => {
    list.replaceAllState({ ...payload, cloud: true });
    playSound('check');
  };

  const handleRestore = async (versionSha: string) => {
    await list.restoreRevision(versionSha);
    playSound('check');
  };

  const openTripsModal = (
    mode: 'list' | 'snapshot' | 'edit' = 'list',
    editTripId: string | null = null,
  ) => {
    setTripsModalMode(mode);
    setTripsEditId(editTripId);
    setTripsOpen(true);
  };

  const handleApplyTrip = (
    tripId: string,
    options: { clearPacked?: boolean; enterFocusMode?: boolean } = {},
  ) => {
    const applied = list.applyTrip(tripId, options);
    if (!applied) return;
    setSelectedCategoryIds(applied.categoryIds.length > 0 ? [...applied.categoryIds] : ['wyjazd']);
    setTripActivePersonId(
      applied.personIds[0] ?? (applied.includeShared ? sharedPerson.id : allFamilyIds[0] ?? SHARED_PERSON_ID),
    );
    setStatusFilter('unpacked');
    persistActiveTripId(applied.id);
    if (options.enterFocusMode) {
      setPackingFocusMode(true);
    }
    playSound('check');
    showToast(`${applied.icon} Załadowano szablon „${applied.name}”`);
  };

  const handleUpdateActiveTripFromCurrent = () => {
    if (!activeTrip) return;
    const snap = snapshotViewToTripData(
      list.assignments,
      list.persons,
      selectedCategoryIds,
      activeTrip.personIds,
      activeTrip.includeShared,
    );
    if (
      !window.confirm(
        `Zapisać bieżące ustawienia (kategorie, pominięcia: ${snap.skippedKeys.length}, ilości) do szablonu „${activeTrip.name}” dla: ${formatTripPersonsLabel(list.persons, snap.personIds, snap.includeShared)}?`,
      )
    ) {
      return;
    }
    list.updateTrip(activeTrip.id, {
      name: activeTrip.name,
      icon: activeTrip.icon,
      ...(activeTrip.easterEggCategoryId
        ? { easterEggCategoryId: activeTrip.easterEggCategoryId }
        : {}),
      ...snap,
    });
    showToast(`💾 Zaktualizowano szablon „${activeTrip.name}”`);
  };

  const handleDeleteTrip = (id: string) => {
    list.deleteTrip(id);
    if (activeTripId === id) persistActiveTripId(null);
  };

  const handleClearActiveTrip = (options: { restoreSkipped?: boolean } = {}) => {
    const hadActive = Boolean(activeTripId);
    persistActiveTripId(null);
    if (options.restoreSkipped) {
      list.restoreSkipped(selectedCategoryIds);
      showToast('🎒 Tryb bez szablonu — przywrócono pominięte rzeczy');
    } else if (hadActive) {
      showToast('🎒 Tryb bez szablonu — pakujesz swobodnie');
    }
  };

  useEffect(() => {
    if (urlTripHandledRef.current || !list.initialSyncDone) return;
    const params = new URLSearchParams(window.location.search);
    const tripIdFromUrl = params.get('trip');
    if (!tripIdFromUrl) {
      urlTripHandledRef.current = true;
      return;
    }
    urlTripHandledRef.current = true;
    const exists = list.trips.some((t) => t.id === tripIdFromUrl);
    if (exists) {
      const applied = list.applyTrip(tripIdFromUrl, { clearPacked: false });
      if (applied) {
        setSelectedCategoryIds(applied.categoryIds.length > 0 ? [...applied.categoryIds] : ['wyjazd']);
        setTripActivePersonId(
          applied.personIds[0] ?? (applied.includeShared ? sharedPerson.id : allFamilyIds[0] ?? SHARED_PERSON_ID),
        );
        setStatusFilter('unpacked');
        persistActiveTripId(applied.id);
        showToast(`${applied.icon} Otwarto szablon „${applied.name}” z linku`);
      }
    } else {
      showToast('Nie znaleziono szablonu z linku — połącz chmurkę GitHub, aby pobrać szablony.');
    }
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete('trip');
    window.history.replaceState({}, '', cleanUrl.toString());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.initialSyncDone]);

  const pickerTargetPersons = useMemo(() => {
    if (inTripPackingMode) return [findPersonById(list.persons, tripActivePersonId)];
    const selected: Person[] = familyMembers.filter((p) => selectedPersonIds.includes(p.id));
    if (includeShared) selected.push(sharedPerson);
    return selected.length > 0 ? selected : list.persons;
  }, [inTripPackingMode, list.persons, tripActivePersonId, familyMembers, selectedPersonIds, includeShared, sharedPerson]);

  const activePreviewItem = previewState
    ? list.items.find((i) => i.id === previewState.item.id) ?? previewState.item
    : null;

  return (
    <div className="min-h-screen text-slate-800 pb-24 sm:pb-12">
      <ConfettiCanvas ref={confettiRef} />

      {activeEasterEgg && (
        <EasterEggOverlay
          game={activeEasterEgg.game}
          person={activeEasterEgg.person}
          category={activeEasterEgg.category}
          allowReplay={import.meta.env.DEV}
          maxRestarts={3}
          durationSeconds={activeEasterEgg.game.durationSeconds ?? 60}
          onClose={() => setActiveEasterEgg(null)}
        />
      )}

      {celebration && !activeEasterEgg && (
        <div className="fixed inset-0 z-40 flex items-center justify-center pointer-events-none no-print">
          <div className="bounce-in bg-white rounded-3xl shadow-2xl border-4 border-emerald-300 px-10 py-8 text-center">
            <div className="text-7xl mb-3 wiggle">
              {celebration.persons.length === 1
                ? celebration.persons[0].icon
                : celebration.categories[0]?.icon ?? '🎉'}
            </div>
            <p className="text-3xl font-black text-emerald-600 tracking-wide">SPAKOWANE!</p>
            <p className="text-sm font-semibold text-slate-500 mt-1">
              {(() => {
                const catsText = celebration.categories.map((c) => c.name).join(' + ');
                return celebration.persons.length > 0
                  ? `${celebration.persons.map((p) => p.name).join(' + ')} — ${catsText} — gotowe! 🎉`
                  : `${catsText} — gotowe! 🎉`;
              })()}
            </p>
          </div>
        </div>
      )}

      {!packingFocusMode && (
        <Header
          syncStatus={list.syncStatus}
          settingsOpen={settingsOpen}
          tripsCount={list.trips.length}
          onOpenSettings={() => {
            setItemEditorOpen(false);
            setEditingItem(null);
            setAdminInitialTab('items');
            setSettingsOpen((prev) => !prev);
          }}
          onOpenTrips={() => openTripsModal('list')}
          onOpenHistory={() => setHistoryOpen(true)}
          onReset={handleReset}
          onAdd={() => {
            setSettingsOpen(false);
            openAddModal();
          }}
        />
      )}

      {itemEditorOpen ? (
        <ItemEditor
          editingItem={editingItem}
          persons={list.persons}
          assignments={list.assignments}
          defaultCategoryIds={settingsOpen ? [] : selectedCategoryIds}
          defaultPersonId={currentPerson ? currentPerson.id : sharedPerson.id}
          backLabel={settingsOpen ? '← Katalog' : '← Wróć do listy'}
          onCancel={() => {
            setItemEditorOpen(false);
            setEditingItem(null);
          }}
          onSubmit={handleSubmitItem}
          onResetToRepo={(repoItem) => {
            list.restoreLocalItem(repoItem);
            setEditingItem(repoItem);
            showToast(`↺ Przywrócono „${repoItem.name}” z GitHub`);
          }}
          onDeleteLocal={handleDeleteLocalFromEditor}
          onDeleteFromGitHub={handleDeleteGitHubFromEditor}
        />
      ) : settingsOpen ? (
        <AdminPanel
          cloudConnected={list.cloudConnected}
          initialTab={adminInitialTab}
          persons={list.persons}
          items={list.items}
          deletedItemIds={list.deletedItemIds}
          assignments={list.assignments}
          trips={list.trips}
          onClose={() => setSettingsOpen(false)}
          onAddItem={openAddModal}
          onEditItem={openEditModal}
          onPreviewItem={(item) => setPreviewState({ item, person: null, variant: null })}
          onDeleteItems={list.deleteItems}
          onRestoreLocalItem={list.restoreLocalItem}
          onCreatePerson={list.createPerson}
          onEditPerson={list.editPerson}
          onReorderPerson={list.reorderPerson}
          onDeletePerson={list.deletePerson}
          onConnect={list.connectCloud}
          onDisconnect={list.disconnectCloud}
          onSyncNow={list.syncNow}
          onRestoreRevision={list.restoreRevision}
          onImport={handleImport}
          onResetToDefaults={list.resetToDefaults}
          onDeleteCloud={list.deleteCloud}
        />
      ) : (
        <main className={packingFocusMode ? 'max-w-7xl mx-auto px-4 sm:px-6 pt-4' : 'max-w-6xl mx-auto px-4 mt-5'}>
          {packingFocusMode && (
            <div className="flex items-center justify-between gap-2 mb-3 no-print">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <span>🎒</span>
                <span>Tryb pakowania</span>
              </span>
              <button
                type="button"
                onClick={() => setPackingFocusMode(false)}
                title="Wyjdź z trybu pełnoekranowego (Esc)"
                className="px-3 py-1.5 rounded-xl bg-white/90 hover:bg-white border border-slate-200/90 text-slate-600 hover:text-slate-900 text-xs font-bold shadow-xs transition inline-flex items-center gap-1.5 cursor-pointer"
              >
                <IconMinimize className="w-3.5 h-3.5" />
                <span>Wyjdź z pełnego ekranu</span>
                <span className="hidden sm:inline text-[10px] font-semibold text-slate-400">(Esc)</span>
              </button>
            </div>
          )}

          {!packingFocusMode && (
            <section className="bg-white/90 backdrop-blur-xs rounded-3xl border border-slate-200/80 shadow-xs p-3.5 sm:p-4 mb-5 space-y-3.5 no-print">
              <CategoryTabs
                categories={CATEGORIES}
                selectedIds={selectedCategoryIds}
                doneIds={doneIds}
                onToggleCategory={handleToggleCategory}
              />

              {!inTripPackingMode && (
                <div className="pt-3 border-t border-slate-100">
                  <PersonTabs
                    persons={list.persons}
                    selectedPersonIds={selectedPersonIds}
                    includeShared={includeShared}
                    doneIds={personDoneIds}
                    onTogglePerson={handleTogglePerson}
                    onToggleShared={handleToggleShared}
                  />
                </div>
              )}

              {!activeTrip && (
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                      Szablony:
                    </span>
                    <span className="px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-1">
                      <span>✓</span>
                      <span>Bez szablonu</span>
                    </span>
                    {list.trips.slice(0, 4).map((trip) => (
                      <button
                        key={trip.id}
                        type="button"
                        onClick={() => handleApplyTrip(trip.id)}
                        className="px-2.5 py-1 rounded-xl bg-slate-50 hover:bg-amber-50 border border-slate-200 hover:border-amber-300 text-slate-700 text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                      >
                        <span>{trip.icon}</span>
                        <span>{trip.name}</span>
                      </button>
                    ))}
                    {list.trips.length > 4 && (
                      <button
                        type="button"
                        onClick={() => openTripsModal('list')}
                        className="px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold transition cursor-pointer"
                      >
                        +{list.trips.length - 4} więcej
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openTripsModal('snapshot')}
                      className="px-2.5 py-1 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold transition cursor-pointer"
                    >
                      📸 Zapisz widok jako szablon
                    </button>
                    <button
                      type="button"
                      onClick={() => openTripsModal('list')}
                      className="px-2.5 py-1 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
                    >
                      🗺️ Zarządzaj ({list.trips.length})
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {activeTrip && (
            <section className="mb-5 no-print">
              <ActiveTripCard
                trip={activeTrip}
                tripsCount={list.trips.length}
                progress={activeTripProgress}
                activePersonId={tripActivePersonId}
                packingFocusMode={packingFocusMode}
                onFocusParticipant={setTripActivePersonId}
                onUpdateFromCurrent={handleUpdateActiveTripFromCurrent}
                onEdit={() => openTripsModal('edit', activeTrip.id)}
                onOpenList={() => openTripsModal('list')}
                onClear={() => handleClearActiveTrip()}
              />
            </section>
          )}

          <ProgressCard
            categories={selectedCategories}
            person={currentPerson}
            activePersons={activePersons}
            packedCount={totalContextPacked}
            totalCount={activePackingCards.length}
            skippedCount={totalContextSkipped}
            packingFocusMode={packingFocusMode}
            onEnterPackingFocus={enterPackingFocusMode}
            onReset={handleReset}
          />

          <div className="hidden print:block mb-6 text-center border-b pb-4">
            <h1 className="text-3xl font-bold text-slate-900 mb-1">Moja Lista do Spakowania 🎒</h1>
            <p className="text-lg text-slate-600 font-semibold">
              {selectedCategories.map((c) => `${c.icon} ${c.name}`).join(' + ')}
              {activePersons.length > 0 && ` — ${activePersons.map((p) => `${p.icon} ${p.name}`).join(' + ')}`}
            </p>
            <p className="text-sm text-slate-400 mt-1">Sprawdź i zaznacz ptaszkiem lub naklejką przed wyjściem!</p>
          </div>

          <ViewFilterBar
            totalCount={viewTotalCount}
            unpackedCount={viewUnpackedCount}
            packedCount={viewPackedCount}
            skippedCount={viewSkippedCount}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            sortBy={sortBy}
            onSortChange={setSortBy}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            hasActiveFilters={hasActiveFilters}
            onResetFilters={handleResetFilters}
            packingFocusMode={packingFocusMode}
          />

          {viewTotalCount === 0 ? (
            packingFocusMode ? (
              <div className="text-center py-16 bg-white rounded-3xl border border-dashed border-slate-300 p-6 no-print">
                <div className="text-5xl mb-3">📦</div>
                <h3 className="text-lg font-bold text-slate-700 mb-1">Tu jeszcze nic nie ma</h3>
                <p className="text-sm text-slate-500 mb-4">Wyjdź z trybu pełnoekranowego, aby dodać rzeczy do tej listy.</p>
                <button
                  type="button"
                  onClick={() => setPackingFocusMode(false)}
                  className="px-4 py-2 bg-indigo-600 text-white font-semibold rounded-xl text-sm hover:bg-indigo-700 transition cursor-pointer"
                >
                  Wyjdź z pełnego ekranu
                </button>
              </div>
            ) : (
              <EmptyState
                onAdd={openAddModal}
                onPickFromCatalog={() => setPickerOpen(true)}
              />
            )
          ) : displayedPackingCards.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-3xl border border-dashed border-slate-300 p-6 no-print">
              <div className="text-4xl mb-3">
                {statusFilter === 'unpacked'
                  ? '🎉'
                  : statusFilter === 'packed'
                    ? '📦'
                    : statusFilter === 'skipped'
                      ? '⏭️'
                      : '🔍'}
              </div>
              <h3 className="text-lg font-bold text-slate-700 mb-1">
                {statusFilter === 'unpacked'
                  ? 'Wszystko spakowane!'
                  : statusFilter === 'packed'
                    ? 'Brak spakowanych przedmiotów'
                    : statusFilter === 'skipped'
                      ? 'Brak pominiętych przedmiotów'
                      : 'Brak pasujących przedmiotów'}
              </h3>
              <p className="text-sm text-slate-500 mb-4 max-w-md mx-auto">
                {statusFilter === 'unpacked'
                  ? 'Wszystkie aktywne rzeczy w tym widoku zostały już spakowane.'
                  : statusFilter === 'packed'
                    ? 'Żadna rzecz w tym widoku nie została jeszcze oznaczona jako spakowana.'
                    : statusFilter === 'skipped'
                      ? 'Żadna rzecz nie jest obecnie pominięta na ten wyjazd.'
                      : 'Żadna rzecz nie spełnia kryteriów wyszukiwania lub wybranych filtrów.'}
              </p>
              {packingFocusMode ? (
                <button
                  type="button"
                  onClick={() => {
                    if (searchQuery.trim()) {
                      setSearchQuery('');
                    } else if (statusFilter === 'unpacked') {
                      setStatusFilter('packed');
                      setSortBy('default');
                    } else {
                      setStatusFilter('unpacked');
                      setSortBy('default');
                    }
                  }}
                  className="px-4 py-2 bg-indigo-600 text-white font-semibold rounded-xl text-sm hover:bg-indigo-700 transition shadow-sm cursor-pointer"
                >
                  {searchQuery.trim()
                    ? 'Wyczyść wyszukiwanie'
                    : statusFilter === 'unpacked'
                      ? 'Zobacz spakowane'
                      : 'Pokaż do spakowania'}
                </button>
              ) : (
                <button
                  onClick={() => {
                    setStatusFilter('all');
                    setSortBy('default');
                    setSearchQuery('');
                  }}
                  className="px-4 py-2 bg-indigo-600 text-white font-semibold rounded-xl text-sm hover:bg-indigo-700 transition shadow-sm cursor-pointer"
                >
                  Pokaż wszystkie przedmioty
                </button>
              )}
            </div>
          ) : (
            <div
              className={
                packingFocusMode
                  ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4'
                  : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'
              }
            >
              {displayedPackingCards.map((entry) => (
                <ItemCard
                  key={entry.key}
                  entry={entry}
                  selectedCategories={selectedCategories}
                  showOwner={!inTripPackingMode && (selectedPersonIds.length > 1 || (includeShared && selectedPersonIds.length > 0))}
                  packingFocusMode={packingFocusMode}
                  onToggle={handleTogglePacked}
                  onToggleSkip={handleToggleSkip}
                  onChangeQuantity={handleChangeQuantity}
                  onEdit={openEditModal}
                  onRemove={(itemId, personId, catIds) =>
                    list.unassignCategories(itemId, personId, catIds)
                  }
                  onPreviewImage={(item, person, variant) =>
                    setPreviewState({ item, person: person ?? null, variant: variant ?? null })
                  }
                />
              ))}
              {!packingFocusMode && (
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="rounded-3xl border-2 border-dashed border-slate-300 text-slate-400 hover:border-indigo-400 hover:text-indigo-500 transition flex flex-col items-center justify-center gap-2 p-6 min-h-[180px] cursor-pointer"
                >
                  <span className="text-4xl">📦</span>
                  <span className="font-bold text-sm">Dodaj z katalogu</span>
                </button>
              )}
            </div>
          )}
        </main>
      )}

      <CatalogPickerModal
        open={pickerOpen}
        categories={selectedCategories}
        targetPersons={pickerTargetPersons}
        items={list.items}
        assignments={list.assignments}
        onToggleAssignment={list.toggleCategoryAssignment}
        onCreateNew={() => {
          setPickerOpen(false);
          openAddModal();
        }}
        onClose={() => setPickerOpen(false)}
      />

      <TripsModal
        open={tripsOpen}
        trips={list.trips}
        activeTripId={activeTripId}
        persons={list.persons}
        items={list.items}
        assignments={list.assignments}
        currentCategoryIds={selectedCategoryIds}
        currentPersonIds={currentSnapshotPersonIds}
        currentIncludeShared={currentSnapshotIncludeShared}
        cloudConnected={list.cloudConnected}
        initialMode={tripsModalMode}
        initialEditTripId={tripsEditId}
        onClose={() => setTripsOpen(false)}
        onCreateTrip={list.createTrip}
        onUpdateTrip={list.updateTrip}
        onDuplicateTrip={list.duplicateTrip}
        onDeleteTrip={handleDeleteTrip}
        onApplyTrip={handleApplyTrip}
        onEnterPackingFocus={enterPackingFocusMode}
        onResetCurrent={handleReset}
        onClearActiveTrip={handleClearActiveTrip}
        onOpenSettings={() => {
          setAdminInitialTab('sync');
          setSettingsOpen(true);
        }}
      />

      <HistoryModal
        open={historyOpen}
        connected={list.cloudConnected}
        onClose={() => setHistoryOpen(false)}
        onOpenSettings={() => {
          setAdminInitialTab('sync');
          setSettingsOpen(true);
        }}
        onRestore={handleRestore}
      />

      {!settingsOpen && !itemEditorOpen && !packingFocusMode && (
        <button
          type="button"
          onClick={() => {
            setSettingsOpen(false);
            openAddModal();
          }}
          className="sm:hidden fixed bottom-5 right-4 z-30 px-4 py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white text-sm font-bold shadow-xl flex items-center gap-2 cursor-pointer no-print"
        >
          <IconPlus className="w-4 h-4" />
          <span>Dodaj rzecz</span>
        </button>
      )}

      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 bg-slate-900/90 text-white text-sm font-bold rounded-2xl shadow-xl backdrop-blur-sm no-print bounce-in max-w-[92vw] text-center">
          {toast}
        </div>
      )}

      <ImageLightboxModal
        item={activePreviewItem}
        person={previewState?.person ?? null}
        variant={previewState?.variant ?? null}
        assignments={list.assignments}
        persons={list.persons}
        selectedCategories={selectedCategories}
        onEdit={
          packingFocusMode
            ? undefined
            : (item) => {
                setPreviewState(null);
                openEditModal(item);
              }
        }
        onClose={() => setPreviewState(null)}
      />
    </div>
  );
}
