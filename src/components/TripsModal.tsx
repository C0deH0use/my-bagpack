import { useEffect, useMemo, useState } from 'react';
import type { CatalogItem, ItemAssignment, Person, TripPreset } from '../domain/entities';
import { CATEGORIES } from '../data/categories';
import { isAssignmentInPersonScope, makeRelationKey } from '../domain/services/assignmentService';
import { resolveVariantForItem } from '../domain/services/graphicService';
import { ALL_PERSONS_VIEW, getFamilyMembers, getSharedPerson } from '../domain/services/personService';
import {
  buildTripShareUrl,
  formatTripPersonsLabel,
  snapshotViewToTripData,
  type TripPresetFormValues,
} from '../domain/services/tripService';
import { ItemGraphic } from './ItemGraphic';
import { IconCheck, IconClose, IconCopy, IconEdit, IconLink, IconPlus, IconReset, IconTrash } from './icons';

const TRIP_EMOJIS = ['🧳', '🏖️', '⛰️', '⛷️', '🚲', '🏕️', '✈️', '🚗', '🏊‍♀️', '🎒', '🌳', '🏙️', '🎄', '☀️', '❄️'];

interface TripsModalProps {
  open: boolean;
  trips: TripPreset[];
  activeTripId: string | null;
  persons: Person[];
  items: CatalogItem[];
  assignments: ItemAssignment[];
  currentCategoryIds: string[];
  currentPersonIds: string[];
  currentIncludeShared: boolean;
  cloudConnected: boolean;
  initialMode?: 'list' | 'snapshot' | 'edit';
  initialEditTripId?: string | null;
  onClose: () => void;
  onCreateTrip: (values: TripPresetFormValues) => TripPreset;
  onUpdateTrip: (id: string, values: TripPresetFormValues) => TripPreset | null;
  onDuplicateTrip: (id: string) => TripPreset | null;
  onDeleteTrip: (id: string) => void;
  onApplyTrip: (id: string, options?: { clearPacked?: boolean }) => void;
  onClearActiveTrip: (options?: { restoreSkipped?: boolean }) => void;
  onOpenSettings: () => void;
}

type EditorFilter = 'all' | 'included' | 'skipped';
type EditorTab = 'details' | 'items';

interface EditorRelationEntry {
  relKey: string;
  item: CatalogItem;
  person: Person;
  defaultQty: number;
  variantId?: string;
}

const clampQty = (n: number) => Math.min(99, Math.max(1, Math.round(n)));

export function TripsModal({
  open,
  trips,
  activeTripId,
  persons,
  items,
  assignments,
  currentCategoryIds,
  currentPersonIds,
  currentIncludeShared,
  cloudConnected,
  initialMode = 'list',
  initialEditTripId = null,
  onClose,
  onCreateTrip,
  onUpdateTrip,
  onDuplicateTrip,
  onDeleteTrip,
  onApplyTrip,
  onClearActiveTrip,
  onOpenSettings,
}: TripsModalProps) {
  const [mode, setMode] = useState<'list' | 'edit'>('list');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [clearPackedOnApply, setClearPackedOnApply] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [icon, setIcon] = useState('🧳');
  const [notes, setNotes] = useState('');
  const [categoryIds, setCategoryIds] = useState<string[]>(['wyjazd']);
  const [personIds, setPersonIds] = useState<string[]>([]);
  const [includeShared, setIncludeShared] = useState<boolean>(true);
  const [skippedSet, setSkippedSet] = useState<Set<string>>(new Set());
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  const [editorTab, setEditorTab] = useState<EditorTab>('details');
  const [editorSearch, setEditorSearch] = useState('');
  const [editorFilter, setEditorFilter] = useState<EditorFilter>('all');
  const [editorPersonFilter, setEditorPersonFilter] = useState<string>('all');

  const familyMembers = useMemo(() => getFamilyMembers(persons), [persons]);
  const sharedPerson = useMemo(() => getSharedPerson(persons), [persons]);
  const allFamilyIds = useMemo(() => familyMembers.map((m) => m.id), [familyMembers]);
  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const personById = useMemo(() => new Map(persons.map((p) => [p.id, p])), [persons]);

  const openEditorForNew = (fromSnapshot: boolean) => {
    setEditingId(null);
    setName('');
    setIcon('🧳');
    setNotes('');
    setEditorTab('details');
    setEditorSearch('');
    setEditorFilter('all');
    setEditorPersonFilter('all');

    if (fromSnapshot) {
      const snap = snapshotViewToTripData(
        assignments,
        persons,
        currentCategoryIds,
        currentPersonIds,
        currentIncludeShared,
      );
      setCategoryIds(snap.categoryIds);
      setPersonIds(snap.personIds);
      setIncludeShared(snap.includeShared);
      setSkippedSet(new Set(snap.skippedKeys));
      setQuantities(snap.quantities);
    } else {
      const safeCats = currentCategoryIds.length > 0 ? [...currentCategoryIds] : ['wyjazd'];
      setCategoryIds(safeCats);
      setPersonIds(allFamilyIds);
      setIncludeShared(true);
      setSkippedSet(new Set());
      setQuantities({});
    }

    setMode('edit');
    setFeedback(null);
  };

  const openEditorForTrip = (trip: TripPreset) => {
    setEditingId(trip.id);
    setName(trip.name);
    setIcon(trip.icon);
    setNotes(trip.notes ?? '');
    setCategoryIds([...trip.categoryIds]);
    setPersonIds([...trip.personIds]);
    setIncludeShared(trip.includeShared);
    setSkippedSet(new Set(trip.skippedKeys));
    setQuantities({ ...trip.quantities });
    setEditorTab('details');
    setEditorSearch('');
    setEditorFilter('all');
    setEditorPersonFilter('all');
    setMode('edit');
    setFeedback(null);
  };

  useEffect(() => {
    if (!open) return;
    setFeedback(null);
    setClearPackedOnApply(false);
    if (initialMode === 'snapshot') {
      openEditorForNew(true);
    } else if (initialMode === 'edit' && initialEditTripId) {
      const target = trips.find((t) => t.id === initialEditTripId);
      if (target) openEditorForTrip(target);
      else setMode('list');
    } else {
      setMode('list');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialMode, initialEditTripId]);

  const editorEntries = useMemo<EditorRelationEntry[]>(() => {
    const catSet = new Set(categoryIds);
    const byKey = new Map<string, { item: CatalogItem; person: Person; rows: ItemAssignment[] }>();

    for (const a of assignments) {
      if (!catSet.has(a.categoryId)) continue;
      if (!isAssignmentInPersonScope(a.personId, personIds, includeShared)) continue;
      const item = itemById.get(a.itemId);
      const person = personById.get(a.personId);
      if (!item || !person) continue;

      const relKey = makeRelationKey(person.id, item.id);
      const bucket = byKey.get(relKey);
      if (bucket) bucket.rows.push(a);
      else byKey.set(relKey, { item, person, rows: [a] });
    }

    return [...byKey.entries()].map(([relKey, { item, person, rows }]) => ({
      relKey,
      item,
      person,
      defaultQty: Math.max(...rows.map((r) => r.quantity)),
      variantId: rows.find((r) => r.variantId)?.variantId,
    }));
  }, [assignments, categoryIds, personIds, includeShared, itemById, personById]);

  const editorTripPeople = useMemo(() => {
    const members = familyMembers.filter((m) => personIds.includes(m.id));
    return includeShared ? [...members, sharedPerson] : members;
  }, [familyMembers, sharedPerson, personIds, includeShared]);

  useEffect(() => {
    if (editorPersonFilter !== 'all' && !editorTripPeople.some((p) => p.id === editorPersonFilter)) {
      setEditorPersonFilter('all');
    }
  }, [editorPersonFilter, editorTripPeople]);

  const editorEntriesByPerson = useMemo(() => {
    const map = new Map<string, EditorRelationEntry[]>();
    for (const person of editorTripPeople) map.set(person.id, []);
    for (const entry of editorEntries) {
      const arr = map.get(entry.person.id);
      if (arr) arr.push(entry);
      else map.set(entry.person.id, [entry]);
    }
    return map;
  }, [editorEntries, editorTripPeople]);

  const filteredEditorEntries = useMemo(() => {
    const q = editorSearch.trim().toLowerCase();
    return editorEntries.filter((entry) => {
      if (editorPersonFilter !== 'all' && entry.person.id !== editorPersonFilter) return false;
      if (editorFilter === 'included' && skippedSet.has(entry.relKey)) return false;
      if (editorFilter === 'skipped' && !skippedSet.has(entry.relKey)) return false;
      if (q && !entry.item.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [editorEntries, editorPersonFilter, editorFilter, editorSearch, skippedSet]);

  const groupedFilteredEntries = useMemo(() => {
    const q = editorSearch.trim().toLowerCase();
    return editorTripPeople
      .filter((person) => editorPersonFilter === 'all' || editorPersonFilter === person.id)
      .map((person) => {
        const allForPerson = editorEntriesByPerson.get(person.id) ?? [];
        const visible = allForPerson.filter((entry) => {
          if (editorFilter === 'included' && skippedSet.has(entry.relKey)) return false;
          if (editorFilter === 'skipped' && !skippedSet.has(entry.relKey)) return false;
          if (q && !entry.item.name.toLowerCase().includes(q)) return false;
          return true;
        });
        const includedCount = allForPerson.filter((e) => !skippedSet.has(e.relKey)).length;
        return { person, visible, totalCount: allForPerson.length, includedCount };
      })
      .filter((g) => g.visible.length > 0);
  }, [editorTripPeople, editorEntriesByPerson, editorPersonFilter, editorFilter, editorSearch, skippedSet]);

  const editorIncludedCount = useMemo(
    () => editorEntries.filter((e) => !skippedSet.has(e.relKey)).length,
    [editorEntries, skippedSet],
  );
  const editorSkippedCount = editorEntries.length - editorIncludedCount;

  if (!open) return null;

  const showToast = (text: string) => {
    setFeedback(text);
    setTimeout(() => {
      setFeedback((prev) => (prev === text ? null : prev));
    }, 3000);
  };

  const toggleEditorCategory = (catId: string) => {
    setCategoryIds((prev) => {
      if (prev.includes(catId)) return prev.length > 1 ? prev.filter((c) => c !== catId) : prev;
      return [...prev, catId];
    });
  };

  const toggleEditorPerson = (memberId: string) => {
    setPersonIds((prev) => {
      if (prev.includes(memberId)) {
        const next = prev.filter((id) => id !== memberId);
        if (next.length === 0 && !includeShared) return prev;
        return next;
      }
      return familyMembers.map((m) => m.id).filter((id) => id === memberId || prev.includes(id));
    });
  };

  const toggleEditorShared = () => {
    setIncludeShared((prev) => {
      if (prev && personIds.length === 0) return prev;
      return !prev;
    });
  };

  const toggleEditorEntrySkip = (relKey: string) => {
    setSkippedSet((prev) => {
      const next = new Set(prev);
      if (next.has(relKey)) next.delete(relKey);
      else next.add(relKey);
      return next;
    });
  };

  const getEditorEntryQty = (entry: EditorRelationEntry): number =>
    quantities[entry.relKey] ?? entry.defaultQty;

  const changeEditorEntryQty = (entry: EditorRelationEntry, delta: number) => {
    const nextQty = clampQty(getEditorEntryQty(entry) + delta);
    setQuantities((prev) => ({ ...prev, [entry.relKey]: nextQty }));
  };

  const bulkSetSkipped = (skip: boolean, targetEntries: EditorRelationEntry[] = filteredEditorEntries) => {
    setSkippedSet((prev) => {
      const next = new Set(prev);
      for (const entry of targetEntries) {
        if (skip) next.add(entry.relKey);
        else next.delete(entry.relKey);
      }
      return next;
    });
  };

  const buildFormValues = (): TripPresetFormValues => {
    const cleanQuantities: Record<string, number> = {};
    for (const [key, qty] of Object.entries(quantities)) {
      if (typeof qty === 'number' && Number.isFinite(qty) && qty >= 1) {
        cleanQuantities[key] = clampQty(qty);
      }
    }
    return {
      name: name.trim(),
      icon,
      notes: notes.trim() || undefined,
      categoryIds: categoryIds.length > 0 ? categoryIds : ['wyjazd'],
      personIds: personIds.length > 0 || includeShared ? personIds : allFamilyIds,
      includeShared,
      skippedKeys: [...skippedSet],
      quantities: cleanQuantities,
    };
  };

  const handleSave = (applyAfter: boolean) => {
    if (!name.trim()) return;
    const values = buildFormValues();
    const saved = editingId ? onUpdateTrip(editingId, values) : onCreateTrip(values);
    if (!saved) return;
    if (applyAfter) {
      onApplyTrip(saved.id, { clearPacked: clearPackedOnApply });
      onClose();
    } else {
      setMode('list');
      showToast(editingId ? `Zaktualizowano „${saved.name}” ✅` : `Zapisano szablon „${saved.name}” ✅`);
    }
  };

  const handleOverwriteFromCurrent = (trip: TripPreset) => {
    const snap = snapshotViewToTripData(
      assignments,
      persons,
      currentCategoryIds,
      currentPersonIds,
      currentIncludeShared,
    );
    if (
      !window.confirm(
        `Nadpisać szablon „${trip.name}” bieżącym wyborem kategorii, osób (${formatTripPersonsLabel(persons, snap.personIds, snap.includeShared)}), pominięć (${snap.skippedKeys.length}) i ilości?`,
      )
    ) {
      return;
    }
    onUpdateTrip(trip.id, {
      name: trip.name,
      icon: trip.icon,
      notes: trip.notes,
      ...snap,
    });
    showToast(`Zaktualizowano „${trip.name}” bieżącym widokiem ✅`);
  };

  const handleCopyShareLink = (trip: TripPreset) => {
    const url = buildTripShareUrl(trip.id);
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(url).then(() => {
        showToast(`Skopiowano link do „${trip.name}” 🔗`);
      });
    } else {
      window.prompt('Skopiuj link do tego szablonu:', url);
    }
  };

  const handleDelete = (trip: TripPreset) => {
    if (!window.confirm(`Usunąć szablon „${trip.name}”? Elementy w bazie pozostaną nietknięte.`)) return;
    onDeleteTrip(trip.id);
    showToast(`Usunięto szablon „${trip.name}”`);
  };

  const renderTripStats = (trip: TripPreset) => {
    const catSet = new Set(trip.categoryIds);
    const skipped = new Set(trip.skippedKeys);
    const relKeys = new Set<string>();
    for (const a of assignments) {
      if (!catSet.has(a.categoryId)) continue;
      if (!isAssignmentInPersonScope(a.personId, trip.personIds, trip.includeShared)) continue;
      relKeys.add(makeRelationKey(a.personId, a.itemId));
    }
    const skippedCount = [...relKeys].filter((k) => skipped.has(k)).length;
    return { includedCount: relKeys.size - skippedCount, skippedCount, total: relKeys.size };
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4 no-print">
      <div
        className={`bg-white rounded-3xl w-full shadow-2xl border border-slate-100 flex flex-col overflow-hidden ${
          mode === 'edit' ? 'max-w-5xl h-[92vh]' : 'max-w-3xl max-h-[92vh]'
        }`}
      >
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {mode === 'edit' && (
              <button
                type="button"
                onClick={() => setMode('list')}
                className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold transition shrink-0 cursor-pointer"
              >
                ← Lista
              </button>
            )}
            <div className="min-w-0">
              <h3 className="text-xl font-bold text-slate-800 truncate">
                {mode === 'edit'
                  ? editingId
                    ? 'Edytuj szablon wyjazdu'
                    : 'Nowy szablon wyjazdu'
                  : '🗺️ Szablony wyjazdów'}
              </h3>
              <p className="text-xs text-slate-500 truncate">
                {mode === 'edit'
                  ? 'Zaznacz rzeczy do zabrania lub pominięcia i zapisz plan na przyszłość.'
                  : 'Gotowe plany pakowania — ustaw raz i otwieraj jednym kliknięciem na dowolnym urządzeniu.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center shrink-0 cursor-pointer transition"
          >
            <IconClose className="w-4 h-4" />
          </button>
        </div>

        {feedback && (
          <div className="mx-5 sm:mx-6 mt-3 px-4 py-2 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
            {feedback}
          </div>
        )}

        {mode === 'list' ? (
          <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-4">
            {!cloudConnected && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                <span>
                  ☁️ Szablony zapisują się teraz tylko w tej przeglądarce. Połącz chmurkę GitHub Gist, aby otwierać je na telefonie i tablecie.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSettings();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold transition shrink-0 cursor-pointer"
                >
                  Połącz chmurkę
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openEditorForNew(true)}
                  className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold rounded-2xl shadow-sm transition flex items-center gap-1.5 cursor-pointer"
                >
                  <IconPlus className="w-4 h-4" />
                  <span>Zapisz bieżący widok jako szablon</span>
                </button>
                <button
                  type="button"
                  onClick={() => openEditorForNew(false)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold rounded-2xl transition flex items-center gap-1.5 cursor-pointer"
                >
                  <span>✨ Nowy pusty plan</span>
                </button>
              </div>

              {trips.length > 0 && (
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={clearPackedOnApply}
                    onChange={(e) => setClearPackedOnApply(e.target.checked)}
                    className="w-4 h-4 rounded accent-indigo-600"
                  />
                  <span>Przy zastosowaniu odznacz spakowane</span>
                </label>
              )}
            </div>

            {(() => {
              const noTripActive = activeTripId === null;
              const currentSkippedCount = assignments.filter(
                (a) => currentCategoryIds.includes(a.categoryId) && a.skipped,
              ).length;
              return (
                <div
                  className={`rounded-3xl border-2 p-4 transition ${
                    noTripActive
                      ? 'bg-emerald-50/50 border-emerald-400 shadow-sm'
                      : 'bg-slate-50 border-dashed border-slate-300 hover:border-slate-400'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-2xl bg-slate-200/80 flex items-center justify-center text-2xl shrink-0">
                        🎒
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-base font-bold text-slate-800">
                            Bez szablonu (swobodne pakowanie)
                          </h4>
                          {noTripActive && (
                            <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                              Aktywny
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                          Pakujesz ręcznie według wybranych kategorii i osób powyżej — bez przypisanego szablonu wyjazdu.
                        </p>
                        {currentSkippedCount > 0 && (
                          <p className="text-[11px] font-semibold text-amber-700 mt-1">
                            W bieżących kategoriach masz jeszcze {currentSkippedCount} pominiętych relacji.
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap sm:flex-col items-center sm:items-end gap-1.5 shrink-0">
                      {!noTripActive && (
                        <button
                          type="button"
                          onClick={() => {
                            onClearActiveTrip();
                            onClose();
                          }}
                          className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl shadow-sm transition cursor-pointer whitespace-nowrap"
                        >
                          Odznacz szablon
                        </button>
                      )}
                      {currentSkippedCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            onClearActiveTrip({ restoreSkipped: true });
                            onClose();
                          }}
                          className="px-3 py-1.5 bg-white hover:bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold rounded-xl transition cursor-pointer whitespace-nowrap"
                        >
                          {noTripActive ? 'Przywróć pominięte' : 'Odznacz + przywróć wszystkie'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {trips.length === 0 ? (
              <div className="text-center py-12 px-4 bg-slate-50 border-2 border-dashed border-slate-200 rounded-3xl">
                <div className="text-5xl mb-3">🗺️</div>
                <h4 className="text-base font-bold text-slate-700 mb-1">Brak zapisanych szablonów wyjazdów</h4>
                <p className="text-xs text-slate-500 max-w-md mx-auto mb-5 leading-relaxed">
                  Przygotuj raz listę rzeczy na konkretny wyjazd (co zabierasz, co pomijasz i ile sztuk),
                  a potem jednym kliknięciem załaduj ją ponownie na telefonie lub tablecie.
                </p>
                <button
                  type="button"
                  onClick={() => openEditorForNew(true)}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-2xl shadow-md transition cursor-pointer"
                >
                  📸 Zapisz pierwszy szablon
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {trips.map((trip) => {
                  const isActive = activeTripId === trip.id;
                  const stats = renderTripStats(trip);
                  const tripCats = CATEGORIES.filter((c) => trip.categoryIds.includes(c.id));
                  return (
                    <div
                      key={trip.id}
                      className={`rounded-3xl border-2 p-4 transition ${
                        isActive
                          ? 'bg-indigo-50/50 border-indigo-400 shadow-sm'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-12 h-12 rounded-2xl bg-amber-100 flex items-center justify-center text-2xl shrink-0">
                            {trip.icon}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-base font-bold text-slate-800">{trip.name}</h4>
                              {isActive && (
                                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-600 text-white">
                                  Aktywny
                                </span>
                              )}
                            </div>

                            {trip.notes && (
                              <p className="text-xs text-slate-500 mt-1 whitespace-pre-line line-clamp-3 leading-relaxed">
                                {trip.notes}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center gap-1.5 mt-2">
                              {tripCats.map((cat) => (
                                <span
                                  key={cat.id}
                                  className={`text-[11px] font-bold px-2 py-0.5 rounded-lg border ${cat.color}`}
                                >
                                  {cat.icon} {cat.name}
                                </span>
                              ))}
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg border bg-slate-100 text-slate-600 border-slate-200">
                                {formatTripPersonsLabel(persons, trip.personIds, trip.includeShared)}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-3 mt-2 text-xs font-semibold">
                              <span className="text-emerald-700">✅ {stats.includedCount} do spakowania</span>
                              <span className="text-slate-500">⏭️ {stats.skippedCount} pominiętych</span>
                              {Object.keys(trip.quantities).length > 0 && (
                                <span className="text-indigo-600">
                                  🔢 {Object.keys(trip.quantities).length} ilości niestandardowych
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-row sm:flex-col items-center sm:items-end gap-2 shrink-0">
                          <div className="flex items-center gap-1.5">
                            {isActive && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClearActiveTrip();
                                  showToast(`Odznaczono szablon „${trip.name}”`);
                                }}
                                className="px-3 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold rounded-xl transition cursor-pointer whitespace-nowrap"
                              >
                                Odznacz
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                onApplyTrip(trip.id, { clearPacked: clearPackedOnApply });
                                onClose();
                              }}
                              className={`px-4 py-2 text-xs font-bold rounded-xl shadow-sm transition cursor-pointer whitespace-nowrap ${
                                isActive
                                  ? 'bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800'
                                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              }`}
                            >
                              {isActive ? '↻ Zastosuj ponownie' : '▶️ Zastosuj szablon'}
                            </button>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditorForTrip(trip)}
                              title="Edytuj szablon"
                              className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-indigo-100 text-slate-500 hover:text-indigo-700 flex items-center justify-center transition cursor-pointer"
                            >
                              <IconEdit className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOverwriteFromCurrent(trip)}
                              title="Nadpisz bieżącym widokiem"
                              className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-amber-100 text-slate-500 hover:text-amber-700 flex items-center justify-center transition cursor-pointer"
                            >
                              <IconReset className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyShareLink(trip)}
                              title="Skopiuj link"
                              className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-sky-100 text-slate-500 hover:text-sky-700 flex items-center justify-center transition cursor-pointer"
                            >
                              <IconLink className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const copy = onDuplicateTrip(trip.id);
                                if (copy) showToast(`Utworzono kopię „${copy.name}”`);
                              }}
                              title="Duplikuj"
                              className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-700 flex items-center justify-center transition cursor-pointer"
                            >
                              <IconCopy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(trip)}
                              title="Usuń"
                              className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-rose-100 text-slate-500 hover:text-rose-600 flex items-center justify-center transition cursor-pointer"
                            >
                              <IconTrash className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="px-5 sm:px-6 pt-3 border-b border-slate-100 bg-slate-50/70 shrink-0">
              <div className="flex items-center gap-2 -mb-px">
                <button
                  type="button"
                  onClick={() => setEditorTab('details')}
                  className={`px-4 py-2.5 text-sm font-bold rounded-t-2xl border-b-2 transition cursor-pointer flex items-center gap-2 ${
                    editorTab === 'details'
                      ? 'border-indigo-600 text-indigo-700 bg-white shadow-2xs'
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-white/60'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full text-[11px] font-black flex items-center justify-center bg-indigo-100 text-indigo-700">
                    1
                  </span>
                  <span>Szczegóły wyjazdu</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditorTab('items')}
                  className={`px-4 py-2.5 text-sm font-bold rounded-t-2xl border-b-2 transition cursor-pointer flex items-center gap-2 ${
                    editorTab === 'items'
                      ? 'border-indigo-600 text-indigo-700 bg-white shadow-2xs'
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-white/60'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full text-[11px] font-black flex items-center justify-center bg-emerald-100 text-emerald-700">
                    2
                  </span>
                  <span>Wybór rzeczy</span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700">
                    {editorIncludedCount}/{editorEntries.length}
                  </span>
                </button>
              </div>
            </div>

            {editorTab === 'details' ? (
              <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">
                    Nazwa wyjazdu / szablonu
                  </label>
                  <div className="flex items-center gap-2.5">
                    <div className="w-11 h-11 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center text-2xl shrink-0">
                      {icon}
                    </div>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="np. Chorwacja 2026, Weekend w górach, Narty..."
                      className="flex-1 min-w-0 px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none text-slate-800 text-sm font-semibold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">Ikona</label>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {TRIP_EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => setIcon(emoji)}
                        aria-pressed={icon === emoji}
                        className={`w-9 h-9 rounded-xl border text-lg flex items-center justify-center transition cursor-pointer ${
                          icon === emoji
                            ? 'bg-indigo-100 border-indigo-500 ring-2 ring-indigo-300 scale-105 shadow-xs'
                            : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">
                    Plan wyjazdu / notatki{' '}
                    <span className="normal-case font-medium text-slate-400">(opcjonalnie)</span>
                  </label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={3}
                    placeholder="np. 12–16 lipca, wyjazd rano autem..."
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none text-slate-800 text-sm leading-relaxed resize-y"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold uppercase text-slate-500">
                      Kategorie objęte szablonem
                    </label>
                    <span className="text-[11px] font-semibold text-slate-400">
                      Wybrano: {categoryIds.length}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {CATEGORIES.map((cat) => {
                      const selected = categoryIds.includes(cat.id);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => toggleEditorCategory(cat.id)}
                          aria-pressed={selected}
                          className={`relative px-3.5 py-2 rounded-2xl border text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer select-none ${
                            selected
                              ? `${cat.color} ring-2 ring-indigo-500 shadow-sm`
                              : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50 hover:text-slate-700'
                          }`}
                        >
                          <span className="text-base leading-none">{cat.icon}</span>
                          <span className="whitespace-nowrap">{cat.name}</span>
                          {selected && (
                            <span className="w-4 h-4 rounded-full bg-indigo-600 text-white flex items-center justify-center ml-0.5">
                              <IconCheck className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <label className="block text-xs font-bold uppercase text-slate-500">
                      Kto jedzie / czyje rzeczy uwzględnić
                    </label>
                    <span className="text-[11px] font-semibold text-slate-400">
                      {formatTripPersonsLabel(persons, personIds, includeShared)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPersonIds(allFamilyIds);
                        setIncludeShared(true);
                      }}
                      className={`px-3.5 py-2 rounded-2xl border text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                        personIds.length === familyMembers.length && includeShared
                          ? 'bg-slate-700 text-white border-slate-700 shadow-sm'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span className="text-base leading-none">{ALL_PERSONS_VIEW.icon}</span>
                      <span>{ALL_PERSONS_VIEW.name}</span>
                    </button>
                    {familyMembers.map((member) => {
                      const selected = personIds.includes(member.id);
                      return (
                        <button
                          key={member.id}
                          type="button"
                          onClick={() => toggleEditorPerson(member.id)}
                          aria-pressed={selected}
                          className={`px-3.5 py-2 rounded-2xl border text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                            selected
                              ? `${member.color} ring-2 ring-indigo-500 shadow-sm`
                              : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50 hover:text-slate-700'
                          }`}
                        >
                          <span className="text-base leading-none">{member.icon}</span>
                          <span>{member.name}</span>
                          {selected && (
                            <span className="w-4 h-4 rounded-full bg-indigo-600 text-white flex items-center justify-center ml-0.5">
                              <IconCheck className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={toggleEditorShared}
                      aria-pressed={includeShared}
                      className={`px-3.5 py-2 rounded-2xl border text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                        includeShared
                          ? 'bg-indigo-50 text-indigo-800 border-indigo-300 shadow-sm'
                          : 'bg-white text-slate-400 border-dashed border-slate-300 hover:text-slate-600'
                      }`}
                    >
                      <span className="text-base leading-none">{sharedPerson.icon}</span>
                      <span>{sharedPerson.name} {includeShared ? '✓' : '+'}</span>
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl bg-indigo-50/70 border border-indigo-100 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-slate-700">
                    <span className="font-bold text-indigo-900">
                      {editorEntries.length} pozycji w zakresie tego wyjazdu
                    </span>
                    <span className="block text-slate-500 mt-0.5">
                      ✅ {editorIncludedCount} biorę · ⏭️ {editorSkippedCount} pominięte
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditorTab('items')}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                  >
                    Przejdź do wyboru rzeczy →
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="px-5 sm:px-6 py-3 border-b border-slate-100 bg-white space-y-2.5 shrink-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <input
                        type="text"
                        value={editorSearch}
                        onChange={(e) => setEditorSearch(e.target.value)}
                        placeholder="🔍 Szukaj rzeczy..."
                        className="w-full px-3.5 py-2 pr-8 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm font-medium"
                      />
                      {editorSearch && (
                        <button
                          type="button"
                          onClick={() => setEditorSearch('')}
                          aria-label="Wyczyść wyszukiwanie"
                          className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full hover:bg-slate-200/80 text-slate-400 hover:text-slate-600 flex items-center justify-center transition cursor-pointer"
                        >
                          <IconClose className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          ['all', `Wszystkie (${editorEntries.length})`],
                          ['included', `✅ Biorę (${editorIncludedCount})`],
                          ['skipped', `⏭️ Pominięte (${editorSkippedCount})`],
                        ] as const
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setEditorFilter(key)}
                          className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                            editorFilter === key
                              ? 'bg-slate-800 text-white border-slate-800'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5 ml-auto">
                      <button
                        type="button"
                        onClick={() => bulkSetSkipped(false)}
                        className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-xs font-bold transition cursor-pointer"
                      >
                        Bierz widoczne
                      </button>
                      <button
                        type="button"
                        onClick={() => bulkSetSkipped(true)}
                        className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold transition cursor-pointer"
                      >
                        Pomiń widoczne
                      </button>
                    </div>
                  </div>

                  {editorTripPeople.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditorPersonFilter('all')}
                        className={`px-2.5 py-1 rounded-xl border text-xs font-bold transition cursor-pointer ${
                          editorPersonFilter === 'all'
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        👥 Wszyscy ({editorIncludedCount}/{editorEntries.length})
                      </button>
                      {editorTripPeople.map((person) => {
                        const list = editorEntriesByPerson.get(person.id) ?? [];
                        const inc = list.filter((e) => !skippedSet.has(e.relKey)).length;
                        const active = editorPersonFilter === person.id;
                        return (
                          <button
                            key={person.id}
                            type="button"
                            onClick={() => setEditorPersonFilter(person.id)}
                            className={`px-2.5 py-1 rounded-xl border text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                              active
                                ? `${person.color} ring-2 ring-indigo-500 shadow-xs`
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            <span>{person.icon}</span>
                            <span>{person.name}</span>
                            <span className="text-[11px] opacity-75 font-black">
                              {inc}/{list.length}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 bg-slate-50/60 space-y-6">
                  {groupedFilteredEntries.length === 0 ? (
                    <div className="text-center py-16 text-sm text-slate-400 font-semibold">
                      Brak pozycji pasujących do wybranych filtrów.
                    </div>
                  ) : (
                    groupedFilteredEntries.map(({ person, visible, totalCount, includedCount }) => (
                      <section key={person.id} className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-200/80">
                          <div className="flex items-center gap-2">
                            <span className={`px-2.5 py-1 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${person.color}`}>
                              <span>{person.icon}</span>
                              <span>{person.name}</span>
                            </span>
                            <span className="text-xs font-bold text-slate-500">
                              {includedCount} / {totalCount} biorę
                            </span>
                          </div>
                          {visible.length > 1 && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => bulkSetSkipped(false, visible)}
                                className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-bold transition cursor-pointer"
                              >
                                Bierz ({visible.length})
                              </button>
                              <button
                                type="button"
                                onClick={() => bulkSetSkipped(true, visible)}
                                className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-bold transition cursor-pointer"
                              >
                                Pomiń ({visible.length})
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                          {visible.map((entry) => {
                            const isSkipped = skippedSet.has(entry.relKey);
                            const variant = resolveVariantForItem(entry.item, entry.variantId);
                            const qty = getEditorEntryQty(entry);
                            return (
                              <div
                                key={entry.relKey}
                                role="button"
                                tabIndex={0}
                                onClick={() => toggleEditorEntrySkip(entry.relKey)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    toggleEditorEntrySkip(entry.relKey);
                                  }
                                }}
                                className={`group relative flex flex-col rounded-2xl border-2 p-2.5 transition cursor-pointer select-none ${
                                  isSkipped
                                    ? 'bg-slate-100/80 border-dashed border-slate-300 opacity-70 hover:opacity-100 hover:border-indigo-300'
                                    : 'bg-white border-emerald-400 shadow-xs hover:shadow-md hover:border-emerald-500'
                                }`}
                              >
                                <span
                                  className={`absolute top-2 right-2 z-10 w-6 h-6 rounded-full border-2 flex items-center justify-center transition shadow-xs ${
                                    isSkipped
                                      ? 'bg-white/90 border-slate-300 text-transparent'
                                      : 'bg-emerald-500 border-emerald-500 text-white'
                                  }`}
                                >
                                  <IconCheck className="w-3.5 h-3.5" />
                                </span>

                                <div
                                  className={`w-full h-28 rounded-xl bg-slate-50 flex items-center justify-center p-2 mb-2 overflow-hidden ${
                                    isSkipped ? 'grayscale opacity-75' : ''
                                  }`}
                                >
                                  <ItemGraphic
                                    src={variant.src}
                                    alt={entry.item.name}
                                    svgFilter={person.svgFilter}
                                    className="w-full h-full object-contain"
                                    emojiClassName="text-5xl select-none"
                                  />
                                </div>

                                <p
                                  className={`text-xs sm:text-sm font-bold leading-snug line-clamp-2 min-h-[2.4em] ${
                                    isSkipped ? 'line-through text-slate-500' : 'text-slate-800'
                                  }`}
                                >
                                  {entry.item.name}
                                </p>

                                <div
                                  className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between gap-1"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <span className="text-[10px] font-bold text-slate-400 truncate">
                                    {variant.label || (isSkipped ? 'Pominięte' : 'Biorę')}
                                  </span>

                                  {!isSkipped ? (
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => changeEditorEntryQty(entry, -1)}
                                        className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-black text-sm flex items-center justify-center cursor-pointer"
                                      >
                                        −
                                      </button>
                                      <span className="w-6 text-center text-xs font-black text-indigo-600">
                                        {qty}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => changeEditorEntryQty(entry, 1)}
                                        className="w-7 h-7 rounded-lg bg-indigo-100 hover:bg-indigo-200 text-indigo-700 font-black text-sm flex items-center justify-center cursor-pointer"
                                      >
                                        +
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => toggleEditorEntrySkip(entry.relKey)}
                                      className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold cursor-pointer"
                                    >
                                      Przywróć
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    ))
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 px-5 sm:px-6 py-3.5 border-t border-slate-100 bg-slate-50/70 shrink-0">
              <div>
                {editorTab === 'details' ? (
                  <button
                    type="button"
                    onClick={() => setEditorTab('items')}
                    className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 font-bold rounded-xl text-xs sm:text-sm transition cursor-pointer"
                  >
                    Wybór rzeczy ({editorIncludedCount}/{editorEntries.length}) →
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditorTab('details')}
                    className="px-3.5 py-2 bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 font-bold rounded-xl text-xs sm:text-sm transition cursor-pointer"
                  >
                    ← Szczegóły wyjazdu
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMode('list')}
                  className="px-4 py-2 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition cursor-pointer"
                >
                  Anuluj
                </button>
                <button
                  type="button"
                  disabled={!name.trim()}
                  onClick={() => handleSave(false)}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold rounded-xl text-sm shadow-sm transition cursor-pointer"
                >
                  💾 Zapisz szablon
                </button>
                <button
                  type="button"
                  disabled={!name.trim()}
                  onClick={() => handleSave(true)}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold rounded-xl text-sm shadow-sm transition cursor-pointer"
                >
                  ▶️ Zapisz i zastosuj
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
