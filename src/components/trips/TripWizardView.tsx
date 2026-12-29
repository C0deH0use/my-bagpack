import { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES } from '../../data/categories';
import type { CatalogItem, ItemAssignment, Person } from '../../domain/entities';
import { isAssignmentInPersonScope, makeRelationKey } from '../../domain/services/assignmentService';
import { resolveVariantForItem } from '../../domain/services/graphicService';
import { ALL_PERSONS_VIEW, getFamilyMembers, getSharedPerson } from '../../domain/services/personService';
import {
  formatTripPersonsLabel,
  snapshotViewToTripData,
  type TripPresetFormValues,
} from '../../domain/services/tripService';
import { ItemGraphic } from '../ItemGraphic';
import { IconCheck, IconClose } from '../icons';
import {
  QUICK_TRIP_PRESETS,
  resolvePresetPersonIds,
  TRIP_EMOJIS,
  type QuickTripPreset,
} from './tripPresets';

type WizardStep = 1 | 2 | 3 | 4;
type SourceMode = 'blank' | 'snapshot';
type ItemStatusFilter = 'all' | 'included' | 'skipped';
type ItemViewMode = 'list' | 'grid';

interface EditorRelationEntry {
  relKey: string;
  item: CatalogItem;
  person: Person;
  defaultQty: number;
  variantId?: string;
  categoryIds: string[];
}

export interface TripWizardInitialState {
  editingId: string | null;
  sourceMode: SourceMode;
  name: string;
  icon: string;
  categoryIds: string[];
  personIds: string[];
  includeShared: boolean;
  skippedKeys: string[];
  quantities: Record<string, number>;
  easterEggEnabled: boolean;
  easterEggCategoryId: string;
}

interface TripWizardViewProps {
  initialState: TripWizardInitialState;
  persons: Person[];
  items: CatalogItem[];
  assignments: ItemAssignment[];
  currentCategoryIds: string[];
  currentPersonIds: string[];
  currentIncludeShared: boolean;
  onBackToList: () => void;
  onSave: (values: TripPresetFormValues, options: { applyAfter: boolean; clearPacked: boolean }) => void;
}

const STEPS: { n: WizardStep; title: string }[] = [
  { n: 1, title: 'Start i nazwa' },
  { n: 2, title: 'Kto i co' },
  { n: 3, title: 'Lista rzeczy' },
  { n: 4, title: 'Finał' },
];

const TRIP_CATEGORIES = CATEGORIES.slice(0, 4);
const ACTIVITY_CATEGORIES = CATEGORIES.slice(4);
const clampQty = (n: number) => Math.min(99, Math.max(1, Math.round(n)));

export function TripWizardView({
  initialState,
  persons,
  items,
  assignments,
  currentCategoryIds,
  currentPersonIds,
  currentIncludeShared,
  onBackToList,
  onSave,
}: TripWizardViewProps) {
  const [step, setStep] = useState<WizardStep>(1);
  const [sourceMode, setSourceMode] = useState<SourceMode>(initialState.sourceMode);
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);
  const [name, setName] = useState(initialState.name);
  const [icon, setIcon] = useState(initialState.icon);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);

  const [categoryIds, setCategoryIds] = useState<string[]>(initialState.categoryIds);
  const [personIds, setPersonIds] = useState<string[]>(initialState.personIds);
  const [includeShared, setIncludeShared] = useState<boolean>(initialState.includeShared);
  const [skippedSet, setSkippedSet] = useState<Set<string>>(() => new Set(initialState.skippedKeys));
  const [quantities, setQuantities] = useState<Record<string, number>>(initialState.quantities);

  const [easterEggEnabled, setEasterEggEnabled] = useState(initialState.easterEggEnabled);
  const [easterEggCategoryId, setEasterEggCategoryId] = useState(initialState.easterEggCategoryId);
  const [clearPackedOnApply, setClearPackedOnApply] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ItemStatusFilter>('all');
  const [personFilter, setPersonFilter] = useState<string>('all');
  const [itemViewMode, setItemViewMode] = useState<ItemViewMode>('list');
  const [expandedPersonIds, setExpandedPersonIds] = useState<Set<string>>(() => {
    const firstMember = getFamilyMembers(persons).find((m) =>
      initialState.personIds.includes(m.id),
    );
    if (firstMember) return new Set([firstMember.id]);
    return initialState.includeShared ? new Set([getSharedPerson(persons).id]) : new Set();
  });

  const iconPickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!iconPickerOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (iconPickerRef.current && !iconPickerRef.current.contains(e.target as Node)) {
        setIconPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [iconPickerOpen]);

  const familyMembers = useMemo(() => getFamilyMembers(persons), [persons]);
  const sharedPerson = useMemo(() => getSharedPerson(persons), [persons]);
  const allFamilyIds = useMemo(() => familyMembers.map((m) => m.id), [familyMembers]);
  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const personById = useMemo(() => new Map(persons.map((p) => [p.id, p])), [persons]);
  const categoryById = useMemo(() => new Map(CATEGORIES.map((c) => [c.id, c])), []);

  const scopedEntries = useMemo<EditorRelationEntry[]>(() => {
    const catSet = new Set(categoryIds);
    const byKey = new Map<
      string,
      { item: CatalogItem; person: Person; rows: ItemAssignment[]; catIds: Set<string> }
    >();

    for (const a of assignments) {
      if (!catSet.has(a.categoryId)) continue;
      if (!isAssignmentInPersonScope(a.personId, personIds, includeShared)) continue;
      const item = itemById.get(a.itemId);
      const person = personById.get(a.personId);
      if (!item || !person) continue;

      const relKey = makeRelationKey(person.id, item.id);
      const bucket = byKey.get(relKey);
      if (bucket) {
        bucket.rows.push(a);
        bucket.catIds.add(a.categoryId);
      } else {
        byKey.set(relKey, { item, person, rows: [a], catIds: new Set([a.categoryId]) });
      }
    }

    return [...byKey.entries()].map(([relKey, { item, person, rows, catIds }]) => ({
      relKey,
      item,
      person,
      defaultQty: Math.max(...rows.map((r) => r.quantity)),
      variantId: rows.find((r) => r.variantId)?.variantId,
      categoryIds: [...catIds],
    }));
  }, [assignments, categoryIds, personIds, includeShared, itemById, personById]);

  const categoryCountsForPeople = useMemo(() => {
    const counts = new Map<string, Set<string>>();
    for (const c of CATEGORIES) counts.set(c.id, new Set());
    for (const a of assignments) {
      if (!isAssignmentInPersonScope(a.personId, personIds, includeShared)) continue;
      const set = counts.get(a.categoryId);
      if (set) set.add(makeRelationKey(a.personId, a.itemId));
    }
    const result: Record<string, number> = {};
    for (const [catId, set] of counts.entries()) result[catId] = set.size;
    return result;
  }, [assignments, personIds, includeShared]);

  const tripPeople = useMemo(() => {
    const members = familyMembers.filter((m) => personIds.includes(m.id));
    return includeShared ? [...members, sharedPerson] : members;
  }, [familyMembers, sharedPerson, personIds, includeShared]);

  useEffect(() => {
    if (personFilter !== 'all' && !tripPeople.some((p) => p.id === personFilter)) {
      setPersonFilter('all');
    }
    setExpandedPersonIds((prev) => {
      if (prev.size === 0 || tripPeople.length === 0) return prev;
      if (tripPeople.some((p) => prev.has(p.id))) return prev;
      return new Set([tripPeople[0].id]);
    });
  }, [personFilter, tripPeople]);

  const entriesByPerson = useMemo(() => {
    const map = new Map<string, EditorRelationEntry[]>();
    for (const person of tripPeople) map.set(person.id, []);
    for (const entry of scopedEntries) {
      const arr = map.get(entry.person.id);
      if (arr) arr.push(entry);
      else map.set(entry.person.id, [entry]);
    }
    return map;
  }, [scopedEntries, tripPeople]);

  const groupedVisibleEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tripPeople
      .filter((person) => personFilter === 'all' || personFilter === person.id)
      .map((person) => {
        const allForPerson = entriesByPerson.get(person.id) ?? [];
        const visible = allForPerson.filter((entry) => {
          if (statusFilter === 'included' && skippedSet.has(entry.relKey)) return false;
          if (statusFilter === 'skipped' && !skippedSet.has(entry.relKey)) return false;
          if (q && !entry.item.name.toLowerCase().includes(q)) return false;
          return true;
        });
        const includedCount = allForPerson.filter((e) => !skippedSet.has(e.relKey)).length;
        return { person, visible, totalCount: allForPerson.length, includedCount };
      })
      .filter((g) => g.visible.length > 0);
  }, [tripPeople, entriesByPerson, personFilter, statusFilter, search, skippedSet]);

  const includedCount = useMemo(
    () => scopedEntries.filter((e) => !skippedSet.has(e.relKey)).length,
    [scopedEntries, skippedSet],
  );
  const skippedCount = scopedEntries.length - includedCount;

  const isEditing = Boolean(initialState.editingId);
  const selectedCategories = useMemo(
    () => CATEGORIES.filter((c) => categoryIds.includes(c.id)),
    [categoryIds],
  );
  const activeEggCategoryId = categoryIds.includes(easterEggCategoryId)
    ? easterEggCategoryId
    : (categoryIds[0] ?? '');

  const handleSelectSourceMode = (mode: SourceMode) => {
    setSourceMode(mode);
    setSelectedPresetId(null);
    if (mode === 'snapshot') {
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
      setCategoryIds(currentCategoryIds.length > 0 ? [...currentCategoryIds] : ['wyjazd']);
      setPersonIds(allFamilyIds);
      setIncludeShared(true);
      setSkippedSet(new Set());
      setQuantities({});
    }
  };

  const handleApplyQuickPreset = (preset: QuickTripPreset) => {
    const prevPreset = QUICK_TRIP_PRESETS.find((p) => p.id === selectedPresetId);
    setSelectedPresetId(preset.id);
    setIcon(preset.icon);
    setCategoryIds([...preset.categoryIds]);
    setPersonIds(resolvePresetPersonIds(preset, persons));
    setIncludeShared(preset.includeShared);
    setSkippedSet(new Set());
    setQuantities({});
    setEasterEggCategoryId(preset.suggestedEasterEggCategoryId);
    if (!name.trim() || (prevPreset && name.trim() === prevPreset.label)) {
      setName(preset.label);
    }
  };

  const toggleCategory = (catId: string) => {
    setCategoryIds((prev) => {
      if (prev.includes(catId)) return prev.length > 1 ? prev.filter((c) => c !== catId) : prev;
      return [...prev, catId];
    });
  };

  const togglePerson = (memberId: string) => {
    setPersonIds((prev) => {
      if (prev.includes(memberId)) {
        const next = prev.filter((id) => id !== memberId);
        if (next.length === 0 && !includeShared) return prev;
        return next;
      }
      return familyMembers.map((m) => m.id).filter((id) => id === memberId || prev.includes(id));
    });
  };

  const toggleShared = () => {
    setIncludeShared((prev) => {
      if (prev && personIds.length === 0) return prev;
      return !prev;
    });
  };

  const toggleEntrySkip = (relKey: string) => {
    setSkippedSet((prev) => {
      const next = new Set(prev);
      if (next.has(relKey)) next.delete(relKey);
      else next.add(relKey);
      return next;
    });
  };

  const bulkSetSkipped = (skip: boolean, targetEntries: EditorRelationEntry[]) => {
    setSkippedSet((prev) => {
      const next = new Set(prev);
      for (const entry of targetEntries) {
        if (skip) next.add(entry.relKey);
        else next.delete(entry.relKey);
      }
      return next;
    });
  };

  const getEntryQty = (entry: EditorRelationEntry): number =>
    quantities[entry.relKey] ?? entry.defaultQty;

  const changeEntryQty = (entry: EditorRelationEntry, delta: number) => {
    const nextQty = clampQty(getEntryQty(entry) + delta);
    setQuantities((prev) => ({ ...prev, [entry.relKey]: nextQty }));
  };

  const togglePersonSection = (personId: string) => {
    setExpandedPersonIds((prev) => {
      const next = new Set(prev);
      if (next.has(personId)) next.delete(personId);
      else next.add(personId);
      return next;
    });
  };

  const handleSelectPersonFilter = (id: string) => {
    setPersonFilter(id);
    if (id !== 'all') {
      setExpandedPersonIds((prev) => {
        if (prev.has(id)) return prev;
        const next = new Set(prev);
        next.add(id);
        return next;
      });
    }
  };

  const handleSearchChange = (value: string) => {
    setSearch(value);
    if (value.trim()) {
      setExpandedPersonIds(new Set(tripPeople.map((p) => p.id)));
    }
  };

  const allVisibleExpanded =
    groupedVisibleEntries.length > 0 &&
    groupedVisibleEntries.every((g) => expandedPersonIds.has(g.person.id));

  const toggleAllPersonSections = () => {
    if (allVisibleExpanded) {
      setExpandedPersonIds(new Set());
    } else {
      setExpandedPersonIds(new Set(groupedVisibleEntries.map((g) => g.person.id)));
    }
  };

  const handleStepClick = (targetStep: WizardStep) => {
    if (targetStep > 1 && !name.trim()) return;
    setStep(targetStep);
  };

  const handleSave = (applyAfter: boolean) => {
    if (!name.trim()) return;
    const cleanQuantities: Record<string, number> = {};
    for (const [key, qty] of Object.entries(quantities)) {
      if (typeof qty === 'number' && Number.isFinite(qty) && qty >= 1) {
        cleanQuantities[key] = clampQty(qty);
      }
    }
    const finalEggCat =
      easterEggEnabled && categoryIds.includes(activeEggCategoryId)
        ? activeEggCategoryId
        : 'none';

    onSave(
      {
        name: name.trim(),
        icon,
        categoryIds: categoryIds.length > 0 ? categoryIds : ['wyjazd'],
        personIds: personIds.length > 0 || includeShared ? personIds : allFamilyIds,
        includeShared,
        skippedKeys: [...skippedSet],
        quantities: cleanQuantities,
        easterEggCategoryId: finalEggCat,
      },
      { applyAfter, clearPacked: clearPackedOnApply },
    );
  };

  const currentStepMeta = STEPS.find((s) => s.n === step) ?? STEPS[0];
  const nextStepMeta = STEPS.find((s) => s.n === step + 1) ?? null;
  const canProceedFromStep1 = name.trim().length > 0;

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Standardowy Stepper: Mobile pasek postępu / Desktop połączony stepper liniowy */}
      <div className="px-4 sm:px-6 py-3 bg-slate-50/80 border-b border-slate-100 shrink-0">
        <div className="sm:hidden space-y-2">
          <div className="grid grid-cols-4 gap-1.5">
            {STEPS.map((s) => (
              <button
                key={s.n}
                type="button"
                onClick={() => handleStepClick(s.n)}
                disabled={s.n > 1 && !canProceedFromStep1}
                aria-label={`Krok ${s.n}: ${s.title}`}
                className={`h-1.5 rounded-full transition-colors cursor-pointer disabled:cursor-not-allowed ${
                  s.n <= step ? 'bg-indigo-600' : 'bg-slate-200'
                }`}
              />
            ))}
          </div>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-800">
              Krok {currentStepMeta.n} z {STEPS.length}: {currentStepMeta.title}
            </span>
            <span className="text-slate-400 font-medium">
              {nextStepMeta ? `Następny: ${nextStepMeta.title}` : 'Gotowe do startu'}
            </span>
          </div>
        </div>

        <div className="hidden sm:flex items-center justify-between gap-2">
          {STEPS.map((s, idx) => {
            const current = step === s.n;
            const done = step > s.n;
            const isLast = idx === STEPS.length - 1;
            const blocked = s.n > 1 && !canProceedFromStep1;
            return (
              <div
                key={s.n}
                className={`flex items-center ${isLast ? 'shrink-0' : 'flex-1'} min-w-0`}
              >
                <button
                  type="button"
                  disabled={blocked}
                  onClick={() => handleStepClick(s.n)}
                  className="group flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed shrink-0 py-0.5 rounded-lg focus:outline-none"
                >
                  <span
                    className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center transition ${
                      current
                        ? 'bg-indigo-600 text-white ring-4 ring-indigo-100'
                        : done
                          ? 'bg-emerald-500 text-white'
                          : 'bg-white border border-slate-300 text-slate-400 group-hover:border-indigo-400'
                    }`}
                  >
                    {done ? <IconCheck className="w-3.5 h-3.5" /> : s.n}
                  </span>
                  <span
                    className={`text-xs whitespace-nowrap transition ${
                      current
                        ? 'font-bold text-slate-900'
                        : done
                          ? 'font-semibold text-slate-700'
                          : 'font-medium text-slate-400 group-hover:text-slate-700'
                    }`}
                  >
                    {s.title}
                  </span>
                </button>
                {!isLast && (
                  <div
                    className={`flex-1 h-0.5 mx-3 rounded-full transition-colors ${
                      done ? 'bg-emerald-400' : 'bg-slate-200'
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Treść aktualnego kroku */}
      {step === 1 && (
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
          <div className="max-w-3xl mx-auto space-y-5">
            {!isEditing && (
              <>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Skąd bierzemy punkt startowy?
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleSelectSourceMode('blank')}
                      className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                        sourceMode === 'blank'
                          ? 'border-indigo-500 bg-indigo-50/50 ring-1 ring-indigo-500'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-800">
                        ✨ Nowy plan (preset lub od zera)
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 leading-snug">
                        Użyj gotowego szablonu wyjazdu albo ustaw po swojemu
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectSourceMode('snapshot')}
                      className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                        sourceMode === 'snapshot'
                          ? 'border-indigo-500 bg-indigo-50/50 ring-1 ring-indigo-500'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-800">📸 Z bieżącego widoku</div>
                      <div className="text-xs text-slate-500 mt-0.5 leading-snug">
                        Zapisz aktywne kategorie, osoby i obecne pominięcia
                      </div>
                    </button>
                  </div>
                </div>

                {sourceMode === 'blank' && (
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        ⚡ Szybki start — wybierz typ wyjazdu
                      </span>
                      {selectedPresetId && (
                        <button
                          type="button"
                          onClick={() => setSelectedPresetId(null)}
                          className="text-xs text-slate-500 hover:text-slate-800 underline cursor-pointer"
                        >
                          Wyczyść wybór
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {QUICK_TRIP_PRESETS.map((preset) => {
                        const active = selectedPresetId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => handleApplyQuickPreset(preset)}
                            className={`p-3 rounded-2xl border text-left transition cursor-pointer flex items-start gap-2.5 ${
                              active
                                ? 'border-indigo-500 bg-indigo-50/60 ring-1 ring-indigo-500'
                                : 'border-slate-200 bg-slate-50/60 hover:border-indigo-300 hover:bg-white'
                            }`}
                          >
                            <span className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-xl shrink-0">
                              {preset.icon}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold text-slate-800 flex items-center justify-between gap-1 leading-snug">
                                <span>{preset.label}</span>
                                {active && <span className="text-indigo-600 shrink-0">✓</span>}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                                {preset.desc}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                Nazwa i ikona wyjazdu
              </label>
              <div ref={iconPickerRef} className="relative flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIconPickerOpen((prev) => !prev)}
                  title="Zmień ikonę"
                  aria-expanded={iconPickerOpen}
                  className="w-12 h-12 rounded-xl border border-slate-300 bg-amber-50 hover:border-indigo-400 flex items-center justify-center text-2xl shrink-0 cursor-pointer transition"
                >
                  {icon}
                </button>
                <input
                  type="text"
                  required
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="np. Chorwacja 2026, Weekend w górach, Narty..."
                  className="flex-1 min-w-0 px-4 py-3 rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none text-slate-800 text-sm font-semibold"
                />

                {iconPickerOpen && (
                  <div className="absolute left-0 top-full mt-2 p-2.5 rounded-2xl bg-white border border-slate-200 shadow-xl z-30 flex flex-wrap gap-1.5 w-64 max-w-[calc(100vw-3rem)]">
                    {TRIP_EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => {
                          setIcon(emoji);
                          setIconPickerOpen(false);
                        }}
                        className={`w-9 h-9 rounded-lg text-lg flex items-center justify-center cursor-pointer transition ${
                          icon === emoji
                            ? 'bg-indigo-100 ring-2 ring-indigo-500'
                            : 'hover:bg-slate-100'
                        }`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
          <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Lewa kolumna: Uczestnicy */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-slate-800">1. Kto jedzie?</h4>
                  <p className="text-xs text-slate-500">Wybierz osoby, których listy połączymy</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const allSelected =
                      personIds.length === familyMembers.length && includeShared;
                    if (allSelected) {
                      setPersonIds(allFamilyIds.slice(0, 1));
                    } else {
                      setPersonIds(allFamilyIds);
                      setIncludeShared(true);
                    }
                  }}
                  className="px-2.5 py-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer shrink-0 transition"
                >
                  {personIds.length === familyMembers.length && includeShared
                    ? 'Ogranicz wybór'
                    : `${ALL_PERSONS_VIEW.icon} Wszyscy`}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {familyMembers.map((member) => {
                  const selected = personIds.includes(member.id);
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => togglePerson(member.id)}
                      aria-pressed={selected}
                      className={`p-3 rounded-2xl border text-left transition cursor-pointer flex items-center justify-between gap-2 ${
                        selected
                          ? `${member.color} ring-2 ring-indigo-500 shadow-2xs`
                          : 'border-slate-200 bg-slate-50/70 text-slate-500 hover:bg-white hover:text-slate-700'
                      }`}
                    >
                      <span className="flex items-center gap-2 font-bold text-xs sm:text-sm min-w-0">
                        <span className="text-lg shrink-0">{member.icon}</span>
                        <span className="leading-tight">{member.name}</span>
                      </span>
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                          selected
                            ? 'bg-indigo-600 text-white'
                            : 'border border-slate-300 bg-white text-transparent'
                        }`}
                      >
                        <IconCheck className="w-3 h-3" />
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={toggleShared}
                aria-pressed={includeShared}
                className={`w-full p-3 rounded-2xl border text-left transition cursor-pointer flex items-center justify-between gap-3 ${
                  includeShared
                    ? 'border-indigo-400 bg-indigo-50/60 text-slate-800'
                    : 'border-dashed border-slate-300 bg-slate-50/70 text-slate-500 hover:bg-white'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-lg shrink-0">{sharedPerson.icon}</span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold">Uwzględnij rzeczy wspólne</div>
                    <div className="text-[11px] text-slate-500 leading-snug">
                      Apteczka, ładowarki, dokumenty, rzeczy dla wszystkich
                    </div>
                  </div>
                </div>
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                    includeShared
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-300 bg-white text-transparent'
                  }`}
                >
                  <IconCheck className="w-3 h-3" />
                </span>
              </button>
            </div>

            {/* Prawa kolumna: Pogrupowane kategorie */}
            <div className="space-y-4">
              <div>
                <h4 className="text-sm font-bold text-slate-800">2. Co zawiera wyjazd?</h4>
                <p className="text-xs text-slate-500">Kategorie określają bazową listę rzeczy</p>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Podróż i pogoda
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {TRIP_CATEGORIES.map((cat) => {
                    const selected = categoryIds.includes(cat.id);
                    const count = categoryCountsForPeople[cat.id] ?? 0;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => toggleCategory(cat.id)}
                        aria-pressed={selected}
                        className={`px-3 py-2.5 rounded-2xl border text-left transition cursor-pointer flex items-center justify-between gap-2 ${
                          selected
                            ? `${cat.color} ring-2 ring-indigo-500 font-bold shadow-2xs`
                            : 'border-slate-200 bg-slate-50/70 text-slate-500 hover:bg-white hover:text-slate-700 font-medium'
                        }`}
                      >
                        <span className="flex items-center gap-2 text-xs min-w-0">
                          <span className="text-base shrink-0">{cat.icon}</span>
                          <span className="leading-tight">{cat.name}</span>
                        </span>
                        <span className="text-[11px] opacity-75 tabular-nums shrink-0 font-bold">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Aktywności na miejscu
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {ACTIVITY_CATEGORIES.map((cat) => {
                    const selected = categoryIds.includes(cat.id);
                    const count = categoryCountsForPeople[cat.id] ?? 0;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => toggleCategory(cat.id)}
                        aria-pressed={selected}
                        className={`px-3 py-2.5 rounded-2xl border text-left transition cursor-pointer flex items-center justify-between gap-2 ${
                          selected
                            ? `${cat.color} ring-2 ring-indigo-500 font-bold shadow-2xs`
                            : 'border-slate-200 bg-slate-50/70 text-slate-500 hover:bg-white hover:text-slate-700 font-medium'
                        }`}
                      >
                        <span className="flex items-center gap-2 text-xs min-w-0">
                          <span className="text-base shrink-0">{cat.icon}</span>
                          <span className="leading-tight">{cat.name}</span>
                        </span>
                        <span className="text-[11px] opacity-75 tabular-nums shrink-0 font-bold">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="px-4 sm:px-6 py-3 border-b border-slate-100 bg-white space-y-2.5 shrink-0">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <input
                  type="text"
                  value={search}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder="🔍 Szukaj rzeczy..."
                  className="w-full px-3.5 py-2 pr-8 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 text-xs sm:text-sm font-medium"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => handleSearchChange('')}
                    aria-label="Wyczyść wyszukiwanie"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full hover:bg-slate-200 text-slate-400 hover:text-slate-600 flex items-center justify-center cursor-pointer"
                  >
                    <IconClose className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-0.5 bg-slate-100 border border-slate-200 rounded-xl p-0.5 text-xs">
                  {(
                    [
                      ['all', `Wszystkie (${scopedEntries.length})`],
                      ['included', `Wybrane (${includedCount})`],
                      ['skipped', `Niewybrane (${skippedCount})`],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setStatusFilter(key)}
                      className={`px-2.5 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                        statusFilter === key
                          ? 'bg-white text-slate-800 shadow-2xs'
                          : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-0.5 bg-slate-100 border border-slate-200 rounded-xl p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setItemViewMode('list')}
                    title="Widok listy"
                    className={`px-2.5 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                      itemViewMode === 'list' ? 'bg-white text-slate-800 shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    ☰
                  </button>
                  <button
                    type="button"
                    onClick={() => setItemViewMode('grid')}
                    title="Widok siatki"
                    className={`px-2.5 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                      itemViewMode === 'grid' ? 'bg-white text-slate-800 shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    ▦
                  </button>
                </div>
              </div>
            </div>

            {tripPeople.length > 1 && (
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => handleSelectPersonFilter('all')}
                    className={`px-2.5 py-1 rounded-xl border text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                      personFilter === 'all'
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    👥 Wszyscy ({includedCount}/{scopedEntries.length})
                  </button>
                  {tripPeople.map((person) => {
                    const list = entriesByPerson.get(person.id) ?? [];
                    const inc = list.filter((e) => !skippedSet.has(e.relKey)).length;
                    const active = personFilter === person.id;
                    return (
                      <button
                        key={person.id}
                        type="button"
                        onClick={() => handleSelectPersonFilter(person.id)}
                        className={`px-2.5 py-1 rounded-xl border text-xs font-bold whitespace-nowrap transition flex items-center gap-1 cursor-pointer ${
                          active
                            ? `${person.color} ring-2 ring-indigo-500 shadow-2xs`
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <span>{person.icon}</span>
                        <span>{person.name}</span>
                        <span className="opacity-75 tabular-nums">
                          ({inc}/{list.length})
                        </span>
                      </button>
                    );
                  })}
                </div>

                {groupedVisibleEntries.length > 1 && (
                  <button
                    type="button"
                    onClick={toggleAllPersonSections}
                    className="px-2.5 py-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition"
                  >
                    {allVisibleExpanded ? 'Zwiń wszystkie' : 'Rozwiń wszystkie'}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 bg-slate-50/70 space-y-3">
            {groupedVisibleEntries.length === 0 ? (
              <div className="text-center py-14 text-xs sm:text-sm text-slate-400 font-semibold">
                Brak pozycji pasujących do wybranych filtrów.
              </div>
            ) : (
              groupedVisibleEntries.map(({ person, visible, totalCount, includedCount: pInc }) => {
                const isExpanded = expandedPersonIds.has(person.id);
                return (
                <section
                  key={person.id}
                  className="rounded-2xl border border-slate-200/90 bg-white overflow-hidden shadow-2xs"
                >
                  <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-white hover:bg-slate-50/70 transition">
                    <button
                      type="button"
                      onClick={() => togglePersonSection(person.id)}
                      aria-expanded={isExpanded}
                      className="flex items-center gap-2 text-xs font-bold text-slate-700 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span
                        className={`w-6 h-6 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center text-xs transition-transform shrink-0 ${
                          isExpanded ? 'rotate-90' : ''
                        }`}
                        aria-hidden="true"
                      >
                        ▸
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-xl border flex items-center gap-1.5 shrink-0 ${person.color}`}
                      >
                        <span>{person.icon}</span>
                        <span>{person.name}</span>
                      </span>
                      <span className="text-slate-500 tabular-nums">
                        {pInc} z {totalCount} wybranych
                      </span>
                    </button>

                    {isExpanded && visible.length > 1 && (
                      <div className="flex items-center gap-1.5 text-xs shrink-0">
                        <button
                          type="button"
                          onClick={() => bulkSetSkipped(false, visible)}
                          className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold cursor-pointer transition"
                        >
                          Zaznacz wszystkie
                        </button>
                        <button
                          type="button"
                          onClick={() => bulkSetSkipped(true, visible)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 font-bold cursor-pointer transition"
                        >
                          Odznacz
                        </button>
                      </div>
                    )}
                  </div>

                  {isExpanded && (
                  <div
                    className={`p-2.5 sm:p-3 border-t border-slate-100 bg-slate-50/50 ${
                      itemViewMode === 'grid'
                        ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2'
                        : 'space-y-1.5'
                    }`}
                  >
                    {visible.map((entry) => {
                      const isSelected = !skippedSet.has(entry.relKey);
                      const variant = resolveVariantForItem(entry.item, entry.variantId);
                      const qty = getEntryQty(entry);
                      const entryCats = entry.categoryIds
                        .map((cid) => categoryById.get(cid))
                        .filter((c): c is NonNullable<typeof c> => Boolean(c));
                      const fullCatsTitle = entryCats.map((c) => `${c.icon} ${c.name}`).join(' · ');
                      const shortCatsLabel =
                        entryCats.length <= 2
                          ? fullCatsTitle
                          : `${entryCats[0].icon} ${entryCats[0].name} +${entryCats.length - 1}`;
                      const showVariantLabel =
                        Boolean(variant.label) &&
                        variant.label!.trim().toLowerCase() !== entry.item.name.trim().toLowerCase();

                      return (
                        <div
                          key={entry.relKey}
                          className={`group rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition ${
                            isSelected
                              ? 'border-emerald-400 bg-white shadow-xs hover:border-emerald-500'
                              : 'border-slate-200/90 bg-slate-50/70 hover:bg-white hover:border-indigo-300'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleEntrySkip(entry.relKey)}
                            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <span
                              className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition ${
                                isSelected
                                  ? 'bg-emerald-500 border-emerald-500 text-white'
                                  : 'border-slate-300 bg-white text-transparent group-hover:border-indigo-400'
                              }`}
                            >
                              <IconCheck className="w-3.5 h-3.5" />
                            </span>

                            <div
                              className={`w-9 h-9 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center p-1 shrink-0 overflow-hidden ${
                                isSelected ? '' : 'opacity-70 grayscale-[35%]'
                              }`}
                            >
                              <ItemGraphic
                                src={variant.src}
                                alt={entry.item.name}
                                svgFilter={person.svgFilter}
                                className="w-full h-full object-contain"
                                emojiClassName="text-xl select-none"
                              />
                            </div>

                            <div className="min-w-0 flex-1">
                              <div
                                className={`text-xs sm:text-sm font-bold leading-snug ${
                                  isSelected ? 'text-slate-800' : 'text-slate-600'
                                }`}
                              >
                                {entry.item.name}
                              </div>
                              <div
                                title={fullCatsTitle}
                                className="text-[11px] text-slate-400 leading-snug truncate"
                              >
                                {shortCatsLabel}
                                {showVariantLabel ? ` · ${variant.label}` : ''}
                              </div>
                            </div>
                          </button>

                          {isSelected ? (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => changeEntryQty(entry, -1)}
                                className="w-7 h-7 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-200 text-slate-700 font-black text-sm flex items-center justify-center cursor-pointer"
                              >
                                −
                              </button>
                              <span className="w-6 text-center text-xs font-black text-indigo-600 tabular-nums">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => changeEntryQty(entry, 1)}
                                className="w-7 h-7 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 font-black text-sm flex items-center justify-center cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => toggleEntrySkip(entry.relKey)}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white group-hover:border-indigo-300 text-slate-500 group-hover:text-indigo-700 text-[11px] font-bold cursor-pointer shrink-0 transition"
                            >
                              + Dodaj
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  )}
                </section>
                );
              })
            )}
          </div>
        </div>
      )}

      {step === 4 && (
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
          <div className="max-w-2xl mx-auto space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-amber-100 border border-amber-200 flex items-center justify-center text-2xl shrink-0">
                  {icon}
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Gotowy plan wyjazdu
                  </div>
                  <h4 className="text-base font-bold text-slate-800 leading-snug">
                    {name.trim() || 'Nowy wyjazd'}
                  </h4>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-200/80 text-xs">
                <div className="rounded-xl bg-white border border-slate-200/80 p-2.5">
                  <div className="text-slate-400">Uczestnicy</div>
                  <div className="font-bold text-slate-700 mt-0.5 leading-snug">
                    {formatTripPersonsLabel(persons, personIds, includeShared)}
                  </div>
                </div>
                <div className="rounded-xl bg-white border border-slate-200/80 p-2.5">
                  <div className="text-slate-400">Kategorie</div>
                  <div className="font-bold text-slate-700 mt-0.5 leading-snug">
                    {selectedCategories.map((c) => `${c.icon} ${c.name}`).join(', ')}
                  </div>
                </div>
                <div className="rounded-xl bg-white border border-slate-200/80 p-2.5">
                  <div className="text-slate-400">Lista rzeczy</div>
                  <div className="font-bold text-slate-700 mt-0.5 tabular-nums leading-snug">
                    ✅ {includedCount} na liście · {skippedCount} poza listą
                  </div>
                </div>
              </div>
            </div>

            {/* Oddzielna sekcja na końcu: Easter Egg z przełącznikiem ON/OFF i kafelkami kategorii */}
            <div
              className={`rounded-2xl border p-4 space-y-3 transition ${
                easterEggEnabled
                  ? 'border-indigo-300 bg-indigo-50/40'
                  : 'border-slate-200 bg-slate-50/70'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="text-xl leading-none mt-0.5 shrink-0">🎮</span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-800 leading-snug">
                      Mini-gra niespodzianka po spakowaniu
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 leading-snug">
                      Jednorazowy Easter Egg (10 sek.), który uruchomi się dzieciom po spakowaniu wybranej kategorii.
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={easterEggEnabled}
                  onClick={() => {
                    const next = !easterEggEnabled;
                    setEasterEggEnabled(next);
                    if (next && !categoryIds.includes(easterEggCategoryId)) {
                      setEasterEggCategoryId(categoryIds[0] ?? '');
                    }
                  }}
                  className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
                    easterEggEnabled ? 'bg-indigo-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                      easterEggEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {easterEggEnabled && (
                <div className="pt-3 border-t border-indigo-200/60 space-y-2">
                  <div className="text-xs font-semibold text-slate-700">
                    Po spakowaniu której kategorii uruchomić niespodziankę?
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {selectedCategories.map((cat) => {
                      const picked = activeEggCategoryId === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setEasterEggCategoryId(cat.id)}
                          className={`px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                            picked
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-300'
                          }`}
                        >
                          <span>{cat.icon}</span>
                          <span>{cat.name}</span>
                          {picked && <IconCheck className="w-3.5 h-3.5" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <label className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 cursor-pointer select-none">
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-800">
                  🧼 Zacznij pakowanie na czysto
                </div>
                <div className="text-xs text-slate-500 leading-snug">
                  Odznacz wcześniej spakowane rzeczy w tym zakresie przy uruchomieniu
                </div>
              </div>
              <input
                type="checkbox"
                checked={clearPackedOnApply}
                onChange={(e) => setClearPackedOnApply(e.target.checked)}
                className="w-4 h-4 rounded accent-indigo-600 cursor-pointer shrink-0"
              />
            </label>
          </div>
        </div>
      )}

      {/* Jednolita stopka nawigacji */}
      <div className="px-4 sm:px-6 py-3.5 border-t border-slate-100 bg-white flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-3 text-xs text-slate-500">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((prev) => (prev > 1 ? ((prev - 1) as WizardStep) : prev))}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold transition cursor-pointer"
            >
              ← Wstecz
            </button>
          ) : (
            <button
              type="button"
              onClick={onBackToList}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold transition cursor-pointer"
            >
              Anuluj
            </button>
          )}

          {step === 2 && (
            <span className="hidden sm:inline tabular-nums">
              Zakres: {scopedEntries.length} pozycji do przeglądu
            </span>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          {step < 4 ? (
            <button
              type="button"
              disabled={step === 1 && !canProceedFromStep1}
              onClick={() => setStep((prev) => (prev < 4 ? ((prev + 1) as WizardStep) : prev))}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs sm:text-sm font-bold shadow-xs transition cursor-pointer text-center"
            >
              {step === 1
                ? 'Dalej: Kto i kategorie →'
                : step === 2
                  ? `Dalej: Wybierz rzeczy (${scopedEntries.length}) →`
                  : 'Dalej: Podsumowanie →'}
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={!canProceedFromStep1}
                onClick={() => handleSave(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700 text-xs sm:text-sm font-bold transition cursor-pointer text-center"
              >
                Zapisz plan
              </button>
              <button
                type="button"
                disabled={!canProceedFromStep1}
                onClick={() => handleSave(true)}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs sm:text-sm font-bold shadow-xs transition cursor-pointer text-center"
              >
                ▶️ Zapisz i zacznij pakowanie
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
