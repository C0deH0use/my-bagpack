import { useEffect, useMemo, useState } from 'react';
import type { CatalogItem, ItemAssignment, Person, TripPreset } from '../domain/entities';
import { getFamilyMembers } from '../domain/services/personService';
import {
  buildTripShareUrl,
  formatTripPersonsLabel,
  snapshotViewToTripData,
  type TripPresetFormValues,
} from '../domain/services/tripService';
import { IconClose, IconPlus } from './icons';
import { TripsHubView } from './trips/TripsHubView';
import { TripWizardView, type TripWizardInitialState } from './trips/TripWizardView';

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
  onApplyTrip: (id: string, options?: { clearPacked?: boolean; enterFocusMode?: boolean }) => void;
  onEnterPackingFocus?: () => void;
  onResetCurrent?: () => void;
  onClearActiveTrip: (options?: { restoreSkipped?: boolean }) => void;
  onOpenSettings: () => void;
}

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
  onEnterPackingFocus,
  onResetCurrent,
  onClearActiveTrip,
  onOpenSettings,
}: TripsModalProps) {
  const [mode, setMode] = useState<'list' | 'wizard'>('list');
  const [wizardState, setWizardState] = useState<TripWizardInitialState | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const familyMembers = useMemo(() => getFamilyMembers(persons), [persons]);
  const allFamilyIds = useMemo(() => familyMembers.map((m) => m.id), [familyMembers]);

  const buildNewWizardState = (fromSnapshot: boolean): TripWizardInitialState => {
    if (fromSnapshot) {
      const snap = snapshotViewToTripData(
        assignments,
        persons,
        currentCategoryIds,
        currentPersonIds,
        currentIncludeShared,
      );
      return {
        editingId: null,
        sourceMode: 'snapshot',
        name: '',
        icon: '🧳',
        categoryIds: snap.categoryIds,
        personIds: snap.personIds,
        includeShared: snap.includeShared,
        skippedKeys: snap.skippedKeys,
        quantities: snap.quantities,
        easterEggEnabled: false,
        easterEggCategoryId: snap.categoryIds[0] ?? 'wyjazd',
      };
    }
    const safeCats = currentCategoryIds.length > 0 ? [...currentCategoryIds] : ['wyjazd'];
    return {
      editingId: null,
      sourceMode: 'blank',
      name: '',
      icon: '🧳',
      categoryIds: safeCats,
      personIds: allFamilyIds,
      includeShared: true,
      skippedKeys: [],
      quantities: {},
      easterEggEnabled: false,
      easterEggCategoryId: safeCats[0] ?? 'wyjazd',
    };
  };

  const buildEditWizardState = (trip: TripPreset): TripWizardInitialState => {
    const eggValid =
      Boolean(trip.easterEggCategoryId) &&
      trip.easterEggCategoryId !== 'none' &&
      trip.categoryIds.includes(trip.easterEggCategoryId!);
    return {
      editingId: trip.id,
      sourceMode: 'blank',
      name: trip.name,
      icon: trip.icon,
      categoryIds: [...trip.categoryIds],
      personIds: [...trip.personIds],
      includeShared: trip.includeShared,
      skippedKeys: [...trip.skippedKeys],
      quantities: { ...trip.quantities },
      easterEggEnabled: eggValid,
      easterEggCategoryId: eggValid ? trip.easterEggCategoryId! : (trip.categoryIds[0] ?? 'wyjazd'),
    };
  };

  useEffect(() => {
    if (!open) return;
    setFeedback(null);
    if (initialMode === 'snapshot') {
      setWizardState(buildNewWizardState(true));
      setMode('wizard');
    } else if (initialMode === 'edit' && initialEditTripId) {
      const target = trips.find((t) => t.id === initialEditTripId);
      if (target) {
        setWizardState(buildEditWizardState(target));
        setMode('wizard');
      } else {
        setMode('list');
      }
    } else {
      setMode('list');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialMode, initialEditTripId]);

  if (!open) return null;

  const showToast = (text: string) => {
    setFeedback(text);
    setTimeout(() => {
      setFeedback((prev) => (prev === text ? null : prev));
    }, 3000);
  };

  const handleOpenNewWizard = () => {
    setFeedback(null);
    setWizardState(buildNewWizardState(false));
    setMode('wizard');
  };

  const handleOpenEditWizard = (trip: TripPreset) => {
    setFeedback(null);
    setWizardState(buildEditWizardState(trip));
    setMode('wizard');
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
        `Nadpisać wyjazd „${trip.name}” bieżącym wyborem kategorii, osób (${formatTripPersonsLabel(persons, snap.personIds, snap.includeShared)}), pominięć (${snap.skippedKeys.length}) i ilości?`,
      )
    ) {
      return;
    }
    onUpdateTrip(trip.id, {
      name: trip.name,
      icon: trip.icon,
      ...(trip.easterEggCategoryId ? { easterEggCategoryId: trip.easterEggCategoryId } : {}),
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
      window.prompt('Skopiuj link do tego wyjazdu:', url);
    }
  };

  const handleDelete = (trip: TripPreset) => {
    if (!window.confirm(`Usunąć wyjazd „${trip.name}”? Elementy w bazie pozostaną nietknięte.`)) return;
    onDeleteTrip(trip.id);
    showToast(`Usunięto plan „${trip.name}”`);
  };

  const handleWizardSave = (
    values: TripPresetFormValues,
    options: { applyAfter: boolean; clearPacked: boolean },
  ) => {
    const editingId = wizardState?.editingId ?? null;
    const saved = editingId ? onUpdateTrip(editingId, values) : onCreateTrip(values);
    if (!saved) return;
    if (options.applyAfter) {
      onApplyTrip(saved.id, { clearPacked: options.clearPacked });
      onClose();
    } else {
      setMode('list');
      showToast(editingId ? `Zaktualizowano „${saved.name}” ✅` : `Zapisano plan „${saved.name}” ✅`);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4 no-print">
      <div
        className={`bg-white rounded-3xl w-full shadow-2xl border border-slate-100 flex flex-col overflow-hidden ${
          mode === 'wizard' ? 'max-w-5xl h-[92vh]' : 'max-w-3xl max-h-[92vh]'
        }`}
      >
        {mode === 'list' ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-100 shrink-0">
            <div className="flex items-start justify-between gap-3 min-w-0">
              <div className="min-w-0">
                <h3 className="text-lg sm:text-xl font-bold text-slate-800">
                  🗺️ Wyjazdy i plany pakowania
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                  Wybierz gotowy plan albo skonfiguruj nowy wyjazd krok po kroku.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="sm:hidden w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center shrink-0 cursor-pointer transition"
              >
                <IconClose className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleOpenNewWizard}
                className="w-full sm:w-auto justify-center px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold rounded-2xl shadow-xs transition flex items-center gap-1.5 cursor-pointer"
              >
                <IconPlus className="w-4 h-4" />
                <span>Zaplanuj wyjazd</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="hidden sm:flex w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 items-center justify-center shrink-0 cursor-pointer transition"
              >
                <IconClose className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2.5 px-4 sm:px-6 py-3.5 border-b border-slate-100 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMode('list')}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 transition shrink-0 cursor-pointer flex items-center gap-1"
              >
                <span>←</span>
                <span>Wyjazdy</span>
              </button>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <h3 className="text-sm sm:text-base font-bold text-slate-800 truncate">
                {wizardState?.editingId ? `Edycja: ${wizardState.name}` : 'Nowy wyjazd'}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              title="Zamknij"
              className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center shrink-0 cursor-pointer transition"
            >
              <IconClose className="w-4 h-4" />
            </button>
          </div>
        )}

        {feedback && (
          <div className="mx-4 sm:mx-6 mt-3 px-4 py-2 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold shrink-0">
            {feedback}
          </div>
        )}

        {mode === 'list' ? (
          <TripsHubView
            trips={trips}
            activeTripId={activeTripId}
            persons={persons}
            assignments={assignments}
            currentCategoryIds={currentCategoryIds}
            cloudConnected={cloudConnected}
            onStartNewWizard={handleOpenNewWizard}
            onEditTrip={handleOpenEditWizard}
            onOverwriteFromCurrent={handleOverwriteFromCurrent}
            onCopyShareLink={handleCopyShareLink}
            onDuplicateTrip={(trip) => {
              const copy = onDuplicateTrip(trip.id);
              if (copy) showToast(`Utworzono kopię „${copy.name}” 📋`);
            }}
            onDeleteTrip={handleDelete}
            onApplyTrip={(tripId, opts) => {
              onApplyTrip(tripId, opts);
              onClose();
            }}
            onEnterPackingFocus={
              onEnterPackingFocus
                ? () => {
                    onEnterPackingFocus();
                    onClose();
                  }
                : undefined
            }
            onResetCurrent={onResetCurrent}
            onClearActiveTrip={(opts) => {
              onClearActiveTrip(opts);
              if (opts?.restoreSkipped) onClose();
              else showToast('Przełączono na pakowanie swobodne 🎒');
            }}
            onOpenCloudSettings={() => {
              onClose();
              onOpenSettings();
            }}
          />
        ) : (
          wizardState && (
            <TripWizardView
              key={`${wizardState.editingId ?? 'new'}-${wizardState.sourceMode}`}
              initialState={wizardState}
              persons={persons}
              items={items}
              assignments={assignments}
              currentCategoryIds={currentCategoryIds}
              currentPersonIds={currentPersonIds}
              currentIncludeShared={currentIncludeShared}
              onBackToList={() => setMode('list')}
              onSave={handleWizardSave}
            />
          )
        )}
      </div>
    </div>
  );
}
