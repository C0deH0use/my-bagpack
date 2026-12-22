import { useEffect, useMemo, useRef, useState } from 'react';
import type { Category, PackingItem, Person } from './types';
import { CATEGORIES } from './data/categories';
import { ALL_PERSONS_ID, FAMILY_MEMBERS, PERSONS, SHARED_PERSON, SHARED_PERSON_ID, personById } from './data/persons';
import { usePackingList, type ItemFormValues } from './hooks/usePackingList';
import { normalizeItems } from './lib/items';
import { playSound } from './lib/sounds';
import { Header } from './components/Header';
import { CategoryTabs } from './components/CategoryTabs';
import { PersonTabs } from './components/PersonTabs';
import { ProgressCard } from './components/ProgressCard';
import { ItemCard } from './components/ItemCard';
import { EmptyState } from './components/EmptyState';
import { ItemModal } from './components/ItemModal';
import { CatalogPickerModal } from './components/CatalogPickerModal';
import { ViewFilterBar, type SortOption, type StatusFilter } from './components/ViewFilterBar';
import { SettingsModal, type ImportPayload } from './components/SettingsModal';
import { HistoryModal } from './components/HistoryModal';
import { TripsModal } from './components/TripsModal';
import { ImageLightboxModal } from './components/ImageLightboxModal';
import { ConfettiCanvas, type ConfettiHandle } from './components/ConfettiCanvas';
import {
  ALL_FAMILY_MEMBER_IDS,
  formatTripPersonsLabel,
  isItemInPersonScope,
  snapshotViewToTripData,
} from './lib/trips';

const ACTIVE_TRIP_KEY = 'mpc_active_trip_id';

export default function App() {
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>(['wyjazd']);
  const [isCatalog, setIsCatalog] = useState(false);
  /** wybrane osoby w filtrze "kto pakuje" — tablica id z FAMILY_MEMBERS (pusta = tylko wspólne) */
  const [selectedPersonIds, setSelectedPersonIds] = useState<string[]>(ALL_FAMILY_MEMBER_IDS);
  /** czy dołączać rzeczy "Wspólne" niezależnie od wybranych osób (multiselect) */
  const [includeShared, setIncludeShared] = useState(true);
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PackingItem | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [catalogFilter, setCatalogFilter] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('default');
  const [searchQuery, setSearchQuery] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [tripsOpen, setTripsOpen] = useState(false);
  const [tripsModalMode, setTripsModalMode] = useState<'list' | 'snapshot' | 'edit'>('list');
  const [tripsEditId, setTripsEditId] = useState<string | null>(null);
  const [activeTripId, setActiveTripId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(ACTIVE_TRIP_KEY);
    } catch {
      return null;
    }
  });
  const [toast, setToast] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<PackingItem | null>(null);
  const [celebration, setCelebration] = useState<{ categories: Category[]; persons: Person[] } | null>(null);
  const confettiRef = useRef<ConfettiHandle>(null);
  const urlTripHandledRef = useRef(false);

  const list = usePackingList();

  const activeTrip = useMemo(
    () => (activeTripId ? list.trips.find((t) => t.id === activeTripId) ?? null : null),
    [activeTripId, list.trips],
  );

  const showToast = (msg: string) => {
    setToast(msg);
  };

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

  /** Lista aktualnie aktywnych osób (do nagłówków, postępu i filtrów) */
  const activePersons = useMemo(() => {
    const allFamilySelected = selectedPersonIds.length === FAMILY_MEMBERS.length;
    if (allFamilySelected && includeShared) {
      return [];
    }
    const result: Person[] = FAMILY_MEMBERS.filter((p) => selectedPersonIds.includes(p.id));
    if (includeShared) {
      result.push(SHARED_PERSON);
    }
    return result;
  }, [selectedPersonIds, includeShared]);

  /** Pojedyncza wybrana osoba (do domyślnego właściciela nowej rzeczy itp.) */
  const currentPerson =
    selectedPersonIds.length === 1 ? personById(selectedPersonIds[0]) : null;

  const activeTripParticipantIds = useMemo(
    () => (activeTrip ? new Set(activeTrip.personIds) : undefined),
    [activeTrip],
  );

  /** Czy aktualny filtr dokładnie pokrywa się z pełnym składem aktywnej wycieczki */
  const isViewingFullTrip = useMemo(() => {
    if (!activeTrip) return true;
    if (includeShared !== activeTrip.includeShared) return false;
    if (selectedPersonIds.length !== activeTrip.personIds.length) return false;
    return activeTrip.personIds.every((id) => selectedPersonIds.includes(id));
  }, [activeTrip, selectedPersonIds, includeShared]);

  /** Mini-statystyki postępu dla każdego uczestnika aktywnej wycieczki */
  const activeTripProgress = useMemo(() => {
    if (!activeTrip) return [];
    const targetCatIds = isCatalog ? null : selectedCategoryIds;
    const people: Person[] = [
      ...FAMILY_MEMBERS.filter((p) => activeTrip.personIds.includes(p.id)),
      ...(activeTrip.includeShared ? [SHARED_PERSON] : []),
    ];

    return people.map((person) => {
      const relevant = list.items.filter((item) => {
        if (item.personId !== person.id) return false;
        const cats = targetCatIds
          ? targetCatIds.filter((c) => item.categoryIds.includes(c))
          : item.categoryIds;
        if (cats.length === 0) return false;
        const skippedIn = item.skippedIn ?? [];
        return cats.some((c) => !skippedIn.includes(c));
      });
      const packed = relevant.filter((item) => {
        const cats = targetCatIds
          ? targetCatIds.filter((c) => item.categoryIds.includes(c))
          : item.categoryIds;
        const skippedIn = item.skippedIn ?? [];
        const nonSkipped = cats.filter((c) => !skippedIn.includes(c));
        return nonSkipped.length > 0 && nonSkipped.every((c) => item.packedIn.includes(c));
      }).length;
      return {
        person,
        packed,
        total: relevant.length,
        isDone: relevant.length > 0 && packed === relevant.length,
      };
    });
  }, [activeTrip, list.items, selectedCategoryIds, isCatalog]);

  const activeCatIdsForItem = (item: PackingItem) =>
    selectedCategoryIds.filter((c) => item.categoryIds.includes(c));

  const byContext = (items: PackingItem[]) => {
    const result = isCatalog
      ? items
      : items.filter((i) => i.categoryIds.some((c) => selectedCategoryIds.includes(c)));
    return result.filter((i) => isItemInPersonScope(i, selectedPersonIds, includeShared));
  };

  // Rzeczy w bieżącym kontekście (wybrane kategorie + osoba)
  const contextItems = byContext(list.items);

  // Funkcja sprawdzająca czy rzecz jest tymczasowo pominięta w bieżącym widoku
  const isItemSkipped = (item: PackingItem) => {
    if (isCatalog) return false;
    const activeCats = activeCatIdsForItem(item);
    if (activeCats.length === 0) return false;
    const skippedIn = item.skippedIn ?? [];
    return activeCats.every((c) => skippedIn.includes(c));
  };

  // Funkcja sprawdzająca czy rzecz jest spakowana w bieżącym widoku (z wyłączeniem kategorii pominiętych)
  const isItemPacked = (item: PackingItem) => {
    if (!isCatalog) {
      const activeCats = activeCatIdsForItem(item);
      const skippedIn = item.skippedIn ?? [];
      const activeNonSkipped = activeCats.filter((c) => !skippedIn.includes(c));
      return activeNonSkipped.length > 0 && activeNonSkipped.every((c) => item.packedIn.includes(c));
    }
    if (catalogFilter) {
      return item.packedIn.includes(catalogFilter);
    }
    return item.categoryIds.length > 0 && item.categoryIds.every((c) => item.packedIn.includes(c));
  };

  const activeContextItems = isCatalog
    ? contextItems
    : contextItems.filter((i) => !isItemSkipped(i));

  const totalContextSkipped = isCatalog
    ? 0
    : contextItems.length - activeContextItems.length;

  // Całkowita liczba spakowanych rzeczy w kontekście (do karty postępu)
  const totalContextPacked = isCatalog
    ? 0
    : activeContextItems.filter(isItemPacked).length;

  // Baza rzeczy widocznych w bieżącym widoku (przed filtrem statusu i wyszukiwania)
  const baseViewItems = isCatalog && catalogFilter
    ? contextItems.filter((i) => i.categoryIds.includes(catalogFilter))
    : contextItems;

  // Liczniki do paska filtrów (pominięte nie liczą się jako "Do spakowania" ani "Spakowane")
  const viewTotalCount = baseViewItems.length;
  const viewSkippedCount = isCatalog ? 0 : baseViewItems.filter(isItemSkipped).length;
  const viewPackedCount = baseViewItems.filter((i) => !isItemSkipped(i) && isItemPacked(i)).length;
  const viewUnpackedCount = viewTotalCount - viewPackedCount - viewSkippedCount;

  // Filtrowanie i sortowanie listy rzeczy
  let displayedItems = baseViewItems;

  if (statusFilter === 'unpacked') {
    displayedItems = displayedItems.filter((i) => !isItemSkipped(i) && !isItemPacked(i));
  } else if (statusFilter === 'packed') {
    displayedItems = displayedItems.filter((i) => !isItemSkipped(i) && isItemPacked(i));
  } else if (statusFilter === 'skipped') {
    displayedItems = displayedItems.filter(isItemSkipped);
  }

  if (searchQuery.trim()) {
    const q = searchQuery.trim().toLowerCase();
    displayedItems = displayedItems.filter((i) => i.name.toLowerCase().includes(q));
  }

  if (sortBy !== 'default') {
    displayedItems = [...displayedItems].sort((a, b) => {
      // w widoku pakowania pominięte zawsze schodzą na koniec listy
      const aSkipped = isItemSkipped(a);
      const bSkipped = isItemSkipped(b);
      if (aSkipped !== bSkipped) return aSkipped ? 1 : -1;

      if (sortBy === 'name-asc') {
        return a.name.localeCompare(b.name, 'pl');
      }
      if (sortBy === 'name-desc') {
        return b.name.localeCompare(a.name, 'pl');
      }
      if (sortBy === 'status-unpacked') {
        const aPacked = isItemPacked(a);
        const bPacked = isItemPacked(b);
        if (aPacked !== bPacked) {
          return aPacked ? 1 : -1;
        }
        return a.name.localeCompare(b.name, 'pl');
      }
      if (sortBy === 'status-packed') {
        const aPacked = isItemPacked(a);
        const bPacked = isItemPacked(b);
        if (aPacked !== bPacked) {
          return aPacked ? -1 : 1;
        }
        return a.name.localeCompare(b.name, 'pl');
      }
      return 0;
    });
  } else if (!isCatalog && viewSkippedCount > 0) {
    displayedItems = [...displayedItems].sort((a, b) => {
      const aSkipped = isItemSkipped(a);
      const bSkipped = isItemSkipped(b);
      return aSkipped === bSkipped ? 0 : aSkipped ? 1 : -1;
    });
  }

  const hasActiveFilters =
    statusFilter !== 'all' ||
    sortBy !== 'default' ||
    searchQuery.trim() !== '' ||
    (isCatalog && catalogFilter !== null);

  const handleResetFilters = () => {
    setStatusFilter('all');
    setSortBy('default');
    setSearchQuery('');
    if (isCatalog) {
      setCatalogFilter(null);
    }
  };

  /** kategorie w pełni spakowane (z pominięciem rzeczy czasowo wyłączonych) → zielona odznaka na zakładce */
  const doneIds = useMemo(
    () =>
      new Set(
        CATEGORIES.filter((cat) => {
          const inCat = list.items.filter(
            (i) => i.categoryIds.includes(cat.id) && !(i.skippedIn ?? []).includes(cat.id),
          );
          return inCat.length > 0 && inCat.every((i) => i.packedIn.includes(cat.id));
        }).map((c) => c.id),
      ),
    [list.items],
  );

  /** osoby, które spakowały CAŁĄ swoją część wybranych kategorii → odznaka na chipie osoby */
  const personDoneIds = useMemo(() => {
    if (isCatalog) return new Set<string>();
    const done = new Set<string>();
    for (const person of PERSONS) {
      const inContext = list.items.filter((i) => {
        if (i.personId !== person.id) return false;
        const skippedIn = i.skippedIn ?? [];
        return i.categoryIds.some(
          (c) => selectedCategoryIds.includes(c) && !skippedIn.includes(c),
        );
      });
      if (
        inContext.length > 0 &&
        inContext.every((i) => {
          const skippedIn = i.skippedIn ?? [];
          const activeCats = i.categoryIds.filter(
            (c) => selectedCategoryIds.includes(c) && !skippedIn.includes(c),
          );
          return activeCats.length > 0 && activeCats.every((c) => i.packedIn.includes(c));
        })
      ) {
        done.add(person.id);
      }
    }
    return done;
  }, [list.items, selectedCategoryIds, isCatalog]);

  // wielkie "SPAKOWANE!" samo się chowa po chwili
  useEffect(() => {
    if (!celebration) return;
    const timer = setTimeout(() => setCelebration(null), 2800);
    return () => clearTimeout(timer);
  }, [celebration]);

  const handleToggleCategory = (id: string) => {
    if (isCatalog) {
      setIsCatalog(false);
      setSelectedCategoryIds([id]);
      return;
    }
    setSelectedCategoryIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((c) => c !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const handleSelectCatalog = () => {
    setIsCatalog((prev) => {
      if (!prev && statusFilter === 'skipped') {
        setStatusFilter('all');
      }
      return !prev;
    });
  };

  const handleToggle = (id: string) => {
    if (isCatalog) return; // w katalogu nie pakujemy, tylko oglądamy
    const existing = list.items.find((i) => i.id === id);
    if (!existing) return;
    const targetCatIds = activeCatIdsForItem(existing);
    if (targetCatIds.length === 0) return;

    const next = list.togglePacked(id, targetCatIds);
    const item = next.find((i) => i.id === id);
    if (!item) return;

    const isPacked = targetCatIds.every((c) => item.packedIn.includes(c));
    playSound(isPacked ? 'check' : 'uncheck');

    const relevant = byContext(next).filter((i) => {
      const skippedIn = i.skippedIn ?? [];
      return activeCatIdsForItem(i).some((c) => !skippedIn.includes(c));
    });
    const allPacked =
      relevant.length > 0 &&
      relevant.every((i) => {
        const skippedIn = i.skippedIn ?? [];
        const cats = activeCatIdsForItem(i).filter((c) => !skippedIn.includes(c));
        return cats.length > 0 && cats.every((c) => i.packedIn.includes(c));
      });
    if (isPacked && allPacked) {
      playSound('complete');
      confettiRef.current?.fire();
      setCelebration({ categories: selectedCategories, persons: activePersons });
    }
  };

  const handleToggleSkip = (id: string) => {
    if (isCatalog) return;
    const existing = list.items.find((i) => i.id === id);
    if (!existing) return;
    const targetCatIds = activeCatIdsForItem(existing);
    if (targetCatIds.length === 0) return;
    list.toggleSkipped(id, targetCatIds);
    playSound('uncheck');
  };

  const handleChangeQuantity = (id: string, delta: number) => {
    if (isCatalog) return;
    const existing = list.items.find((i) => i.id === id);
    if (!existing) return;
    const targetCatIds = activeCatIdsForItem(existing);
    if (targetCatIds.length === 0) return;
    list.changeQuantity(id, targetCatIds, delta);
  };

  const handleReset = () => {
    const resetTargets =
      activePersons.length > 0 ? activePersons.map((p) => p.id) : ALL_PERSONS_ID;
    const personsText =
      activePersons.length > 0 ? ` (${activePersons.map((p) => p.name).join(' + ')})` : '';

    if (isCatalog) {
      if (
        window.confirm(
          `Zacząć od czystej kartki we WSZYSTKICH kategoriach${personsText}? Wszystkie spakowane rzeczy zostaną odznaczone, a pominięte przywrócone.`,
        )
      ) {
        list.resetCategory('all', resetTargets);
        playSound('uncheck');
      }
      return;
    }

    if (totalContextPacked === 0 && totalContextSkipped === 0) return;
    const catNames = selectedCategories.map((c) => c.name).join(' + ');
    const catLabel = selectedCategories.length > 1 ? `kategoriach "${catNames}"` : `kategorii "${catNames}"`;
    const details: string[] = [];
    if (totalContextPacked > 0) details.push(`odznaczonych spakowanych: ${totalContextPacked}`);
    if (totalContextSkipped > 0) details.push(`przywróconych pominiętych: ${totalContextSkipped}`);

    if (
      window.confirm(
        `Zacząć od zera w ${catLabel}${personsText} (${details.join(', ')})?`,
      )
    ) {
      list.resetCategory(selectedCategoryIds, resetTargets);
      if (statusFilter === 'skipped') setStatusFilter('all');
      playSound('uncheck');
    }
  };

  const handleSelectAllPersons = () => {
    setSelectedPersonIds(ALL_FAMILY_MEMBER_IDS);
    setIncludeShared(true);
  };

  const handleTogglePerson = (id: string) => {
    setSelectedPersonIds((prev) => {
      if (prev.includes(id)) {
        const next = prev.filter((p) => p !== id);
        // Nie pozwalamy na całkowicie pusty filtr (brak osób i brak wspólnych)
        if (next.length === 0 && !includeShared) return prev;
        return next;
      }
      return FAMILY_MEMBERS.map((m) => m.id).filter((mId) => mId === id || prev.includes(mId));
    });
  };

  const handleToggleShared = () => {
    setIncludeShared((prev) => {
      if (prev && selectedPersonIds.length === 0) return prev;
      return !prev;
    });
  };

  const handleFocusTripParticipant = (personId: string) => {
    if (personId === SHARED_PERSON_ID) {
      setSelectedPersonIds([]);
      setIncludeShared(true);
    } else {
      setSelectedPersonIds([personId]);
      setIncludeShared(false);
    }
  };

  const handleShowFullTrip = () => {
    if (!activeTrip) return;
    setSelectedPersonIds(
      activeTrip.personIds.length > 0 || activeTrip.includeShared
        ? [...activeTrip.personIds]
        : ALL_FAMILY_MEMBER_IDS,
    );
    setIncludeShared(activeTrip.includeShared);
  };

  const openAddModal = () => {
    setEditingItem(null);
    setItemModalOpen(true);
  };

  const openEditModal = (item: PackingItem) => {
    setEditingItem(item);
    setItemModalOpen(true);
  };

  const handleSubmitItem = (values: ItemFormValues, id?: string) => {
    if (id) {
      list.updateItem(id, values);
    } else {
      list.addItem(values);
    }
    setItemModalOpen(false);
    setEditingItem(null);
  };

  /** Kosz na karcie: w kategorii odpina rzecz z aktywnych kategorii, w katalogu usuwa ją na zawsze */
  const handleRemove = (id: string) => {
    if (isCatalog) {
      if (window.confirm('Usunąć tę rzecz z katalogu? Zniknie ze wszystkich kategorii.')) {
        list.deleteItem(id);
      }
    } else {
      const existing = list.items.find((i) => i.id === id);
      const targetCatIds = existing ? activeCatIdsForItem(existing) : selectedCategoryIds;
      list.unassignCategories(id, targetCatIds);
    }
  };

  const handleImport = (payload: ImportPayload) => {
    list.replaceAll(normalizeItems(payload.items), {
      customItems: payload.customItems ? normalizeItems(payload.customItems) : undefined,
      trips: payload.trips,
    });
    playSound('check');
  };

  const handleRestore = async (versionSha: string) => {
    await list.restoreRevision(versionSha);
    playSound('check');
  };

  const openTripsModal = (mode: 'list' | 'snapshot' | 'edit' = 'list', editTripId: string | null = null) => {
    setTripsModalMode(mode);
    setTripsEditId(editTripId);
    setTripsOpen(true);
  };

  const handleApplyTrip = (tripId: string, options: { clearPacked?: boolean } = {}) => {
    const applied = list.applyTrip(tripId, options);
    if (!applied) return;
    setIsCatalog(false);
    setSelectedCategoryIds(applied.categoryIds.length > 0 ? [...applied.categoryIds] : ['wyjazd']);
    setSelectedPersonIds(
      applied.personIds.length > 0 || applied.includeShared
        ? [...applied.personIds]
        : ALL_FAMILY_MEMBER_IDS,
    );
    setIncludeShared(applied.includeShared);
    setStatusFilter('all');
    persistActiveTripId(applied.id);
    playSound('check');
    showToast(`${applied.icon} Załadowano szablon „${applied.name}”`);
  };

  const handleUpdateActiveTripFromCurrent = () => {
    if (!activeTrip) return;
    // Zapisujemy pominięcia i ilości dla WSZYSTKICH uczestników wycieczki,
    // nawet jeśli użytkownik chwilowo zawęził widok np. tylko do Ani.
    const snap = snapshotViewToTripData(
      list.items,
      selectedCategoryIds,
      activeTrip.personIds,
      activeTrip.includeShared,
    );
    if (
      !window.confirm(
        `Zapisać bieżące ustawienia (kategorie, pominięcia: ${snap.skippedItemIds.length}, ilości) do szablonu „${activeTrip.name}” dla: ${formatTripPersonsLabel(snap.personIds, snap.includeShared)}?`,
      )
    ) {
      return;
    }
    list.updateTrip(activeTrip.id, {
      name: activeTrip.name,
      icon: activeTrip.icon,
      notes: activeTrip.notes,
      ...snap,
    });
    showToast(`💾 Zaktualizowano szablon „${activeTrip.name}”`);
  };

  const handleDeleteTrip = (id: string) => {
    list.deleteTrip(id);
    if (activeTripId === id) persistActiveTripId(null);
  };

  // Obsługa linku ?trip=<id> po zakończeniu pierwszego pobrania z chmury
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
        setIsCatalog(false);
        setSelectedCategoryIds(applied.categoryIds.length > 0 ? [...applied.categoryIds] : ['wyjazd']);
        setSelectedPersonIds(
          applied.personIds.length > 0 || applied.includeShared
            ? [...applied.personIds]
            : ALL_FAMILY_MEMBER_IDS,
        );
        setIncludeShared(applied.includeShared);
        setStatusFilter('all');
        persistActiveTripId(applied.id);
        showToast(`${applied.icon} Otwarto szablon „${applied.name}” z linku`);
      }
    } else {
      showToast('Nie znaleziono szablonu z linku — połącz chmurkę GitHub, aby pobrać szablony.');
    }
    // czyścimy ?trip= z paska adresu, aby odświeżenie nie nadpisywało późniejszych ręcznych zmian
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete('trip');
    window.history.replaceState({}, '', cleanUrl.toString());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.initialSyncDone]);

  return (
    <div className="min-h-screen text-slate-800 pb-12">
      <ConfettiCanvas ref={confettiRef} />

      {/* wielka, zabawna nagroda za spakowanie całej checklisty w kontekście */}
      {celebration && (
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

      <Header
        syncStatus={list.syncStatus}
        tripsCount={list.trips.length}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenTrips={() => openTripsModal('list')}
        onOpenHistory={() => setHistoryOpen(true)}
        onReset={handleReset}
        onAdd={openAddModal}
      />

      <main className="max-w-6xl mx-auto px-4 mt-6">
        <CategoryTabs
          categories={CATEGORIES}
          selectedIds={selectedCategoryIds}
          catalogActive={isCatalog}
          doneIds={doneIds}
          onToggleCategory={handleToggleCategory}
          onSelectCatalog={handleSelectCatalog}
        />

        {/* kontekst osób działa też w katalogu — tam również pokazuje czyje to rzeczy */}
        <PersonTabs
          selectedPersonIds={selectedPersonIds}
          includeShared={includeShared}
          doneIds={personDoneIds}
          tripParticipantIds={activeTripParticipantIds}
          onSelectAll={handleSelectAllPersons}
          onTogglePerson={handleTogglePerson}
          onToggleShared={handleToggleShared}
        />

        {/* Pasek aktywnego szablonu / szybki dostęp do planów wyjazdów */}
        <section className="mb-4 no-print">
          {activeTrip ? (
            <div className="bg-amber-50/90 border border-amber-200 rounded-2xl px-4 py-2.5 space-y-2.5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xl shrink-0">{activeTrip.icon}</span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 bg-amber-200/70 px-1.5 py-0.5 rounded-md">
                        Aktywny wyjazd
                      </span>
                      <span className="text-sm font-bold text-slate-800 truncate">{activeTrip.name}</span>
                      <span className="text-[11px] font-semibold text-amber-800/80">
                        · {formatTripPersonsLabel(activeTrip.personIds, activeTrip.includeShared)}
                      </span>
                    </div>
                    {activeTrip.notes && (
                      <p className="text-[11px] text-slate-600 truncate max-w-xl" title={activeTrip.notes}>
                        {activeTrip.notes}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleUpdateActiveTripFromCurrent}
                    className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold transition cursor-pointer"
                  >
                    💾 Zaktualizuj szablon
                  </button>
                  <button
                    type="button"
                    onClick={() => openTripsModal('edit', activeTrip.id)}
                    className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-indigo-50 border border-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
                  >
                    ✏️ Edytuj
                  </button>
                  <button
                    type="button"
                    onClick={() => openTripsModal('list')}
                    className="px-2.5 py-1.5 rounded-xl bg-amber-200/80 hover:bg-amber-300/80 text-amber-950 text-xs font-bold transition cursor-pointer"
                  >
                    🗺️ Wszystkie ({list.trips.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => persistActiveTripId(null)}
                    title="Ukryj pasek aktywnego szablonu (nie zmienia listy rzeczy)"
                    className="w-7 h-7 rounded-xl bg-white/70 hover:bg-white text-slate-500 hover:text-slate-700 text-xs font-bold flex items-center justify-center transition cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              </div>

              {/* Postęp spakowania per uczestnik wyjazdu (kliknij, aby pokazać tylko tę osobę) */}
              {!isCatalog && activeTripProgress.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-amber-200/70">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800/70 mr-1">
                    Postęp osób:
                  </span>
                  {activeTripProgress.map(({ person, packed, total, isDone }) => {
                    const isFocused =
                      person.id === SHARED_PERSON_ID
                        ? selectedPersonIds.length === 0 && includeShared
                        : selectedPersonIds.length === 1 && selectedPersonIds[0] === person.id && !includeShared;
                    return (
                      <button
                        key={person.id}
                        type="button"
                        onClick={() => handleFocusTripParticipant(person.id)}
                        title={`Pokaż status pakowania tylko dla: ${person.name}`}
                        className={`px-2.5 py-1 rounded-xl border text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                          isFocused
                            ? `${person.color} ring-2 ring-indigo-500 shadow-xs`
                            : isDone
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300 hover:bg-emerald-200/70'
                              : 'bg-white/90 text-slate-700 border-amber-200/80 hover:bg-white'
                        }`}
                      >
                        <span>{person.icon}</span>
                        <span>{person.name}</span>
                        <span
                          className={`text-[11px] font-black ${
                            isDone ? 'text-emerald-700' : 'text-indigo-600'
                          }`}
                        >
                          {packed}/{total}
                          {isDone ? ' ✓' : ''}
                        </span>
                      </button>
                    );
                  })}
                  {!isViewingFullTrip && activeTripProgress.length > 1 && (
                    <button
                      type="button"
                      onClick={handleShowFullTrip}
                      className="px-2.5 py-1 rounded-xl bg-amber-200/70 hover:bg-amber-300/80 text-amber-950 text-xs font-bold transition cursor-pointer ml-auto"
                    >
                      👥 Cały wyjazd
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                  Szablony wyjazdów:
                </span>
                {list.trips.slice(0, 4).map((trip) => (
                  <button
                    key={trip.id}
                    type="button"
                    onClick={() => handleApplyTrip(trip.id)}
                    className="px-2.5 py-1 rounded-xl bg-white hover:bg-amber-50 border border-slate-200 hover:border-amber-300 text-slate-700 text-xs font-bold transition flex items-center gap-1 shadow-2xs cursor-pointer"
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
                {!isCatalog && (
                  <button
                    type="button"
                    onClick={() => openTripsModal('snapshot')}
                    className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold transition cursor-pointer"
                  >
                    📸 Zapisz widok jako szablon
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openTripsModal('list')}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-amber-50 border border-slate-200 hover:border-amber-300 text-slate-700 text-xs font-bold transition cursor-pointer"
                >
                  🗺️ Zarządzaj ({list.trips.length})
                </button>
              </div>
            </div>
          )}
        </section>

        <ProgressCard
          categories={selectedCategories}
          person={currentPerson}
          activePersons={activePersons}
          packedCount={totalContextPacked}
          totalCount={activeContextItems.length}
          skippedCount={totalContextSkipped}
          catalogMode={isCatalog}
          onResetCategory={handleReset}
        />

        {/* nagłówek widoczny tylko na wydruku */}
        <div className="hidden print:block mb-6 text-center border-b pb-4">
          <h1 className="text-3xl font-bold text-slate-900 mb-1">Moja Lista do Spakowania 🎒</h1>
          <p className="text-lg text-slate-600 font-semibold">
            {isCatalog
              ? '📦 Wszystkie przedmioty'
              : selectedCategories.map((c) => `${c.icon} ${c.name}`).join(' + ')}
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
          isCatalog={isCatalog}
          catalogCategoryFilter={catalogFilter}
          onCatalogCategoryChange={setCatalogFilter}
          hasActiveFilters={hasActiveFilters}
          onResetFilters={handleResetFilters}
          onResetCategory={handleReset}
        />

        {baseViewItems.length === 0 ? (
          <EmptyState
            onAdd={openAddModal}
            onPickFromCatalog={isCatalog ? undefined : () => setPickerOpen(true)}
          />
        ) : displayedItems.length === 0 ? (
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
                ? 'Wszystkie aktywne rzeczy w tym widoku zostały już spakowane. Możesz zmienić filtr, aby zobaczyć całą listę.'
                : statusFilter === 'packed'
                ? 'Żadna rzecz w tym widoku nie została jeszcze oznaczona jako spakowana.'
                : statusFilter === 'skipped'
                ? 'Żadna rzecz nie jest obecnie pominięta na ten wyjazd.'
                : 'Żadna rzecz nie spełnia kryteriów wyszukiwania lub wybranych filtrów.'}
            </p>
            <button
              onClick={handleResetFilters}
              className="px-4 py-2 bg-indigo-600 text-white font-semibold rounded-xl text-sm hover:bg-indigo-700 transition shadow-sm"
            >
              Pokaż wszystkie przedmioty
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {displayedItems.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                selectedCategories={selectedCategories}
                catalogMode={isCatalog}
                catalogCategoryFilter={catalogFilter}
                owner={personById(item.personId)}
                showOwner={selectedPersonIds.length > 1 || (includeShared && selectedPersonIds.length > 0)}
                onToggle={handleToggle}
                onToggleSkip={handleToggleSkip}
                onChangeQuantity={handleChangeQuantity}
                onEdit={openEditModal}
                onRemove={handleRemove}
                onPreviewImage={setPreviewItem}
              />
            ))}
            {!isCatalog && (
              <button
                onClick={() => setPickerOpen(true)}
                className="rounded-3xl border-2 border-dashed border-slate-300 text-slate-400 hover:border-indigo-400 hover:text-indigo-500 transition flex flex-col items-center justify-center gap-2 p-6 min-h-[180px]"
              >
                <span className="text-4xl">📦</span>
                <span className="font-bold text-sm">Dodaj z katalogu</span>
              </button>
            )}
          </div>
        )}
      </main>

      <ItemModal
        open={itemModalOpen}
        editingItem={editingItem}
        defaultCategoryIds={isCatalog ? [] : selectedCategoryIds}
        defaultPersonId={currentPerson ? currentPerson.id : 'wspolne'}
        onClose={() => setItemModalOpen(false)}
        onSubmit={handleSubmitItem}
      />

      {!isCatalog && (
        <CatalogPickerModal
          open={pickerOpen}
          categories={selectedCategories}
          person={currentPerson}
          activePersons={activePersons}
          items={list.items}
          onToggleAssignment={list.toggleAssignment}
          onCreateNew={() => {
            setPickerOpen(false);
            openAddModal();
          }}
          onClose={() => setPickerOpen(false)}
        />
      )}

      <SettingsModal
        open={settingsOpen}
        cloudConnected={list.cloudConnected}
        items={list.items}
        customItems={list.customItems}
        trips={list.trips}
        onClose={() => setSettingsOpen(false)}
        onConnect={list.connectCloud}
        onDisconnect={list.disconnectCloud}
        onImport={handleImport}
        onResetToDefaults={list.resetToDefaults}
        onDeleteCloud={list.deleteCloud}
      />

      <TripsModal
        open={tripsOpen}
        trips={list.trips}
        activeTripId={activeTripId}
        items={list.items}
        currentCategoryIds={selectedCategoryIds}
        currentPersonIds={selectedPersonIds}
        currentIncludeShared={includeShared}
        cloudConnected={list.cloudConnected}
        initialMode={tripsModalMode}
        initialEditTripId={tripsEditId}
        onClose={() => setTripsOpen(false)}
        onCreateTrip={list.createTrip}
        onUpdateTrip={list.updateTrip}
        onDuplicateTrip={list.duplicateTrip}
        onDeleteTrip={handleDeleteTrip}
        onApplyTrip={handleApplyTrip}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <HistoryModal
        open={historyOpen}
        connected={list.cloudConnected}
        onClose={() => setHistoryOpen(false)}
        onOpenSettings={() => setSettingsOpen(true)}
        onRestore={handleRestore}
      />

      {/* Lekki komunikat (toast) po zastosowaniu/zapisaniu szablonu */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 bg-slate-900/90 text-white text-sm font-bold rounded-2xl shadow-xl backdrop-blur-sm no-print bounce-in max-w-[92vw] text-center">
          {toast}
        </div>
      )}

      <ImageLightboxModal
        item={previewItem ? list.items.find((i) => i.id === previewItem.id) ?? previewItem : null}
        owner={previewItem ? personById(previewItem.personId) : null}
        selectedCategories={selectedCategories}
        catalogMode={isCatalog}
        onEdit={(item) => {
          setPreviewItem(null);
          openEditModal(item);
        }}
        onClose={() => setPreviewItem(null)}
      />
    </div>
  );
}
