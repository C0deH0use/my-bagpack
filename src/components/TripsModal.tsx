import { useEffect, useMemo, useState } from 'react';
import type { PackingItem, TripPreset } from '../types';
import { CATEGORIES } from '../data/categories';
import { ALL_PERSONS, ALL_PERSONS_ID, FAMILY_MEMBERS, SHARED_PERSON, SHARED_PERSON_ID, personById } from '../data/persons';
import { SVG_DRAWINGS } from '../data/svgDrawings';
import { getItemImageUrl } from '../lib/imageUrl';
import { buildTripShareUrl, snapshotViewToTripData, type TripPresetFormValues } from '../lib/trips';
import { IconCheck, IconClose, IconCopy, IconEdit, IconLink, IconPlus, IconReset, IconTrash } from './icons';

const TRIP_EMOJIS = ['🧳', '🏖️', '⛰️', '⛷️', '🚲', '🏕️', '✈️', '🚗', '🏊‍♀️', '🎒', '🌳', '🏙️', '🎄', '☀️', '❄️'];

interface TripsModalProps {
  open: boolean;
  trips: TripPreset[];
  activeTripId: string | null;
  items: PackingItem[];
  currentCategoryIds: string[];
  currentPersonId: string;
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
  onOpenSettings: () => void;
}

type EditorFilter = 'all' | 'included' | 'skipped';

const clampQty = (n: number) => Math.min(99, Math.max(1, Math.round(n)));

function isItemInPersonScope(item: PackingItem, personId: string, includeShared: boolean): boolean {
  if (personId === ALL_PERSONS_ID) {
    return includeShared || item.personId !== SHARED_PERSON_ID;
  }
  if (personId === 'none') {
    return includeShared && item.personId === SHARED_PERSON_ID;
  }
  return item.personId === personId || (includeShared && item.personId === SHARED_PERSON_ID);
}

function getPersonLabel(personId: string, includeShared: boolean): string {
  if (personId === ALL_PERSONS_ID) {
    return includeShared ? '👥 Wszyscy' : '👥 Rodzina (bez wspólnych)';
  }
  if (personId === 'none') {
    return includeShared ? '🧳 Tylko wspólne' : '— Brak osób';
  }
  const member = FAMILY_MEMBERS.find((p) => p.id === personId);
  if (!member) return '👥 Wszyscy';
  return includeShared ? `${member.icon} ${member.name} + Wspólne` : `${member.icon} ${member.name}`;
}

export function TripsModal({
  open,
  trips,
  activeTripId,
  items,
  currentCategoryIds,
  currentPersonId,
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
  onOpenSettings,
}: TripsModalProps) {
  const [mode, setMode] = useState<'list' | 'edit'>('list');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [clearPackedOnApply, setClearPackedOnApply] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Pola formularza edytora szablonu
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('🧳');
  const [notes, setNotes] = useState('');
  const [categoryIds, setCategoryIds] = useState<string[]>(['wyjazd']);
  const [personId, setPersonId] = useState<string>(ALL_PERSONS_ID);
  const [includeShared, setIncludeShared] = useState<boolean>(true);
  const [skippedSet, setSkippedSet] = useState<Set<string>>(new Set());
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  // Filtry listy rzeczy w edytorze
  const [editorSearch, setEditorSearch] = useState('');
  const [editorFilter, setEditorFilter] = useState<EditorFilter>('all');

  const openEditorForNew = (fromSnapshot: boolean) => {
    setEditingId(null);
    setName('');
    setIcon('🧳');
    setNotes('');
    setEditorSearch('');
    setEditorFilter('all');

    if (fromSnapshot) {
      const snap = snapshotViewToTripData(items, currentCategoryIds, currentPersonId, currentIncludeShared);
      setCategoryIds(snap.categoryIds);
      setPersonId(snap.personId);
      setIncludeShared(snap.includeShared);
      setSkippedSet(new Set(snap.skippedItemIds));
      setQuantities(snap.quantities);
    } else {
      const safeCats = currentCategoryIds.length > 0 ? [...currentCategoryIds] : ['wyjazd'];
      setCategoryIds(safeCats);
      setPersonId(ALL_PERSONS_ID);
      setIncludeShared(true);
      setSkippedSet(new Set());
      const defaultQtys: Record<string, number> = {};
      for (const item of items) {
        const activeCats = safeCats.filter((c) => item.categoryIds.includes(c));
        if (activeCats.length === 0) continue;
        const maxQty = Math.max(...activeCats.map((c) => item.quantities[c] ?? 1));
        if (maxQty > 1) defaultQtys[item.id] = maxQty;
      }
      setQuantities(defaultQtys);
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
    setPersonId(trip.personId);
    setIncludeShared(trip.includeShared);
    setSkippedSet(new Set(trip.skippedItemIds));
    setQuantities({ ...trip.quantities });
    setEditorSearch('');
    setEditorFilter('all');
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

  const editorItems = useMemo(() => {
    const catSet = new Set(categoryIds);
    return items.filter(
      (item) =>
        item.categoryIds.some((c) => catSet.has(c)) &&
        isItemInPersonScope(item, personId, includeShared),
    );
  }, [items, categoryIds, personId, includeShared]);

  const filteredEditorItems = useMemo(() => {
    const q = editorSearch.trim().toLowerCase();
    return editorItems.filter((item) => {
      if (editorFilter === 'included' && skippedSet.has(item.id)) return false;
      if (editorFilter === 'skipped' && !skippedSet.has(item.id)) return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [editorItems, editorFilter, editorSearch, skippedSet]);

  const editorIncludedCount = useMemo(
    () => editorItems.filter((i) => !skippedSet.has(i.id)).length,
    [editorItems, skippedSet],
  );
  const editorSkippedCount = editorItems.length - editorIncludedCount;

  if (!open) return null;

  const showToast = (text: string) => {
    setFeedback(text);
    setTimeout(() => {
      setFeedback((prev) => (prev === text ? null : prev));
    }, 3000);
  };

  const toggleEditorCategory = (catId: string) => {
    setCategoryIds((prev) => {
      if (prev.includes(catId)) {
        return prev.length > 1 ? prev.filter((c) => c !== catId) : prev;
      }
      return [...prev, catId];
    });
  };

  const toggleEditorItemSkip = (itemId: string) => {
    setSkippedSet((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  };

  const getEditorItemQty = (item: PackingItem): number => {
    if (quantities[item.id]) return quantities[item.id];
    const activeCats = categoryIds.filter((c) => item.categoryIds.includes(c));
    if (activeCats.length === 0) return 1;
    return Math.max(...activeCats.map((c) => item.quantities[c] ?? 1));
  };

  const changeEditorItemQty = (item: PackingItem, delta: number) => {
    const nextQty = clampQty(getEditorItemQty(item) + delta);
    setQuantities((prev) => ({ ...prev, [item.id]: nextQty }));
  };

  const bulkSetSkipped = (skip: boolean) => {
    setSkippedSet((prev) => {
      const next = new Set(prev);
      for (const item of filteredEditorItems) {
        if (skip) next.add(item.id);
        else next.delete(item.id);
      }
      return next;
    });
  };

  const buildFormValues = (): TripPresetFormValues => {
    const cleanQuantities: Record<string, number> = {};
    for (const [id, qty] of Object.entries(quantities)) {
      if (typeof qty === 'number' && Number.isFinite(qty) && qty >= 1) {
        cleanQuantities[id] = clampQty(qty);
      }
    }
    return {
      name: name.trim(),
      icon,
      notes: notes.trim() || undefined,
      categoryIds: categoryIds.length > 0 ? categoryIds : ['wyjazd'],
      personId,
      includeShared,
      skippedItemIds: [...skippedSet],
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
    const snap = snapshotViewToTripData(items, currentCategoryIds, currentPersonId, currentIncludeShared);
    if (
      !window.confirm(
        `Nadpisać szablon „${trip.name}” bieżącym wyborem kategorii, osoby, pominięć (${snap.skippedItemIds.length}) i ilości?`,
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
    if (!window.confirm(`Usunąć szablon „${trip.name}”? Rzeczy w katalogu pozostaną nietknięte.`)) return;
    onDeleteTrip(trip.id);
    showToast(`Usunięto szablon „${trip.name}”`);
  };

  const renderTripStats = (trip: TripPreset) => {
    const catSet = new Set(trip.categoryIds);
    const skipped = new Set(trip.skippedItemIds);
    const inScope = items.filter(
      (i) => i.categoryIds.some((c) => catSet.has(c)) && isItemInPersonScope(i, trip.personId, trip.includeShared),
    );
    const skippedCount = inScope.filter((i) => skipped.has(i.id)).length;
    const includedCount = inScope.length - skippedCount;
    return { includedCount, skippedCount, total: inScope.length };
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 no-print">
      <div className="bg-white rounded-3xl max-w-3xl w-full shadow-2xl border border-slate-100 max-h-[92vh] flex flex-col overflow-hidden">
        {/* Nagłówek */}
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

        {/* Komunikat / powiadomienie */}
        {feedback && (
          <div className="mx-5 sm:mx-6 mt-3 px-4 py-2 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
            {feedback}
          </div>
        )}

        {/* TREŚĆ */}
        {mode === 'list' ? (
          <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-4">
            {/* Informacja o chmurze */}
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

            {/* Akcje tworzenia */}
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

            {/* Lista szablonów */}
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
                                {getPersonLabel(trip.personId, trip.includeShared)}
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
                          <button
                            type="button"
                            onClick={() => {
                              onApplyTrip(trip.id, { clearPacked: clearPackedOnApply });
                              onClose();
                            }}
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm transition cursor-pointer whitespace-nowrap"
                          >
                            ▶️ Zastosuj szablon
                          </button>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditorForTrip(trip)}
                              title="Edytuj szablon i wybór rzeczy"
                              className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-indigo-100 text-slate-500 hover:text-indigo-700 flex items-center justify-center transition cursor-pointer"
                            >
                              <IconEdit className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOverwriteFromCurrent(trip)}
                              title="Nadpisz szablon bieżącym ustawieniem z głównej listy"
                              className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-amber-100 text-slate-500 hover:text-amber-700 flex items-center justify-center transition cursor-pointer"
                            >
                              <IconReset className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyShareLink(trip)}
                              title="Skopiuj link do otwarcia na innym telefonie/tablecie"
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
                              title="Duplikuj szablon"
                              className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-700 flex items-center justify-center transition cursor-pointer"
                            >
                              <IconCopy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(trip)}
                              title="Usuń szablon"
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
          /* EDYTOR SZABLONU */
          <>
            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-4">
              {/* Nazwa + ikonka */}
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                    Nazwa wyjazdu / szablonu
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="np. Chorwacja 2026, Weekend w górach, Narty..."
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none text-slate-800 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Ikona</label>
                  <div className="flex items-center gap-1.5 flex-wrap max-w-[220px] sm:max-w-[260px]">
                    {TRIP_EMOJIS.slice(0, 8).map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => setIcon(emoji)}
                        className={`w-9 h-9 rounded-xl border text-lg flex items-center justify-center transition cursor-pointer ${
                          icon === emoji
                            ? 'bg-indigo-100 border-indigo-500 ring-2 ring-indigo-300'
                            : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Dodatkowe ikonki */}
              <div className="flex items-center gap-1.5 flex-wrap -mt-2">
                {TRIP_EMOJIS.slice(8).map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setIcon(emoji)}
                    className={`w-8 h-8 rounded-lg border text-base flex items-center justify-center transition cursor-pointer ${
                      icon === emoji
                        ? 'bg-indigo-100 border-indigo-500 ring-2 ring-indigo-300'
                        : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>

              {/* Plan / itinerarium */}
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Plan wyjazdu / notatki{' '}
                  <span className="normal-case font-medium text-slate-400">(opcjonalnie)</span>
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  placeholder="np. 12–16 lipca, wyjazd rano autem. Dzień 1: plaża, dzień 2: rejs, zabrać krem z filtrem..."
                  className="w-full px-4 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none text-slate-800 text-xs leading-relaxed resize-y"
                />
              </div>

              {/* Kategorie — karuzela do szybkiego zaznaczania wielu opcji */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold uppercase text-slate-500">
                    Kategorie objęte szablonem
                  </label>
                  <span className="text-[11px] font-semibold text-slate-400">
                    Wybrano: {categoryIds.length}
                  </span>
                </div>
                <div
                  className="flex items-center gap-2 overflow-x-auto py-1.5 px-0.5 no-scrollbar scroll-smooth"
                  onWheel={(e) => {
                    if (e.deltaY !== 0) {
                      e.currentTarget.scrollLeft += e.deltaY;
                    }
                  }}
                >
                  {CATEGORIES.map((cat) => {
                    const selected = categoryIds.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => toggleEditorCategory(cat.id)}
                        aria-pressed={selected}
                        className={`relative shrink-0 px-3.5 py-2 rounded-2xl border text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer select-none ${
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

              {/* Osoba + wspólne */}
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">
                  Domyślny widok osoby
                </label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPersonId(ALL_PERSONS_ID);
                      setIncludeShared(true);
                    }}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                      personId === ALL_PERSONS_ID
                        ? 'bg-slate-700 text-white border-slate-700'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span>{ALL_PERSONS.icon}</span>
                    <span>{ALL_PERSONS.name}</span>
                  </button>
                  {FAMILY_MEMBERS.map((member) => (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => setPersonId(member.id)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                        personId === member.id
                          ? `${member.color} ring-2 ring-indigo-400`
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span>{member.icon}</span>
                      <span>{member.name}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      if (personId === 'none') {
                        setPersonId(ALL_PERSONS_ID);
                        setIncludeShared(true);
                      } else {
                        setIncludeShared((prev) => !prev);
                      }
                    }}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                      includeShared
                        ? 'bg-indigo-50 text-indigo-800 border-indigo-300'
                        : 'bg-white text-slate-400 border-dashed border-slate-300'
                    }`}
                  >
                    <span>{SHARED_PERSON.icon}</span>
                    <span>Wspólne {includeShared ? '✓' : '+'}</span>
                  </button>
                </div>
              </div>

              {/* Lista rzeczy w szablonie: Biorę / Pominięte + ilość */}
              <div className="border-t border-slate-100 pt-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold uppercase text-slate-500">
                    Wybór rzeczy do zabrania ({editorIncludedCount} biorę · {editorSkippedCount} pominięte)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => bulkSetSkipped(false)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-bold transition cursor-pointer"
                    >
                      Bierz widoczne
                    </button>
                    <button
                      type="button"
                      onClick={() => bulkSetSkipped(true)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-bold transition cursor-pointer"
                    >
                      Pomiń widoczne
                    </button>
                  </div>
                </div>

                {/* Filtry edytora */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[160px]">
                    <input
                      type="text"
                      value={editorSearch}
                      onChange={(e) => setEditorSearch(e.target.value)}
                      placeholder="🔍 Szukaj rzeczy..."
                      className="w-full px-3 py-1.5 pr-7 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 text-xs font-semibold"
                    />
                    {editorSearch && (
                      <button
                        type="button"
                        onClick={() => setEditorSearch('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
                      >
                        ×
                      </button>
                    )}
                  </div>
                  <div className="flex gap-1">
                    {(
                      [
                        ['all', `Wszystkie (${editorItems.length})`],
                        ['included', `✅ Biorę (${editorIncludedCount})`],
                        ['skipped', `⏭️ Pominięte (${editorSkippedCount})`],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setEditorFilter(key)}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                          editorFilter === key
                            ? 'bg-slate-800 text-white border-slate-800'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Siatka / lista rzeczy */}
                <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                  {filteredEditorItems.length === 0 ? (
                    <div className="text-center py-8 text-xs text-slate-400 font-semibold">
                      Brak rzeczy pasujących do wybranych filtrów.
                    </div>
                  ) : (
                    filteredEditorItems.map((item) => {
                      const isSkipped = skippedSet.has(item.id);
                      const owner = personById(item.personId);
                      const svg = item.svgKey ? SVG_DRAWINGS[item.svgKey] : undefined;
                      const qty = getEditorItemQty(item);
                      return (
                        <div
                          key={item.id}
                          className={`flex items-center gap-2.5 px-3 py-2 rounded-2xl border transition ${
                            isSkipped
                              ? 'bg-slate-50 border-dashed border-slate-200 opacity-75'
                              : 'bg-white border-emerald-200'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleEditorItemSkip(item.id)}
                            className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 transition cursor-pointer ${
                              isSkipped
                                ? 'bg-white border-slate-300 text-transparent'
                                : 'bg-emerald-500 border-emerald-500 text-white'
                            }`}
                            title={isSkipped ? 'Kliknij, aby zabrać' : 'Kliknij, aby pominąć'}
                          >
                            {!isSkipped && <IconCheck className="w-3.5 h-3.5" />}
                          </button>

                          <span
                            className={`w-9 h-9 rounded-xl bg-slate-50 border border-slate-100 p-0.5 flex items-center justify-center shrink-0 ${
                              isSkipped ? 'grayscale opacity-70' : ''
                            }`}
                            style={!item.aiImage && owner.svgFilter ? { filter: owner.svgFilter } : undefined}
                          >
                            {item.aiImage ? (
                              <img src={getItemImageUrl(item.aiImage)} alt="" className="w-full h-full object-contain" />
                            ) : svg ? (
                              <span className="w-full h-full block" dangerouslySetInnerHTML={{ __html: svg }} />
                            ) : (
                              <span className="text-xl">{item.emoji || '📦'}</span>
                            )}
                          </span>

                          <div className="flex-1 min-w-0">
                            <p
                              className={`text-xs font-bold truncate ${
                                isSkipped ? 'line-through text-slate-400' : 'text-slate-800'
                              }`}
                            >
                              {item.name}
                            </p>
                            <span className="text-[10px] font-semibold text-slate-400">
                              {owner.icon} {owner.name}
                              {item.isCustom ? ' · ✨ własna' : ''}
                            </span>
                          </div>

                          {!isSkipped ? (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => changeEditorItemQty(item, -1)}
                                className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 font-black text-sm flex items-center justify-center cursor-pointer"
                              >
                                −
                              </button>
                              <span className="w-6 text-center text-xs font-black text-indigo-600">{qty}</span>
                              <button
                                type="button"
                                onClick={() => changeEditorItemQty(item, 1)}
                                className="w-7 h-7 rounded-lg bg-indigo-100 hover:bg-indigo-200 text-indigo-700 font-black text-sm flex items-center justify-center cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => toggleEditorItemSkip(item.id)}
                              className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold shrink-0 cursor-pointer"
                            >
                              Przywróć
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* Stopka edytora */}
            <div className="flex flex-wrap items-center justify-end gap-2 px-5 sm:px-6 py-3.5 border-t border-slate-100 bg-slate-50/70 shrink-0">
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
          </>
        )}
      </div>
    </div>
  );
}
