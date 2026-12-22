import type { Person, TripPreset } from '../types';
import { IconClose, IconEdit } from './icons';

export interface TripParticipantProgress {
  person: Person;
  packed: number;
  total: number;
  isDone: boolean;
}

interface ActiveTripCardProps {
  trip: TripPreset;
  tripsCount: number;
  progress: TripParticipantProgress[];
  activePersonId: string;
  catalogMode: boolean;
  onFocusParticipant: (personId: string) => void;
  onUpdateFromCurrent: () => void;
  onEdit: () => void;
  onOpenList: () => void;
  onClear: () => void;
}

export function ActiveTripCard({
  trip,
  tripsCount,
  progress,
  activePersonId,
  catalogMode,
  onFocusParticipant,
  onUpdateFromCurrent,
  onEdit,
  onOpenList,
  onClear,
}: ActiveTripCardProps) {
  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm px-5 py-4 space-y-3.5">
      {/* Górny rząd: ikona + tytuł + spójne akcje */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-amber-100 border border-amber-200/70 flex items-center justify-center text-2xl shrink-0">
            {trip.icon}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 bg-amber-100/80 px-2 py-0.5 rounded-full">
                Aktywny wyjazd
              </span>
              <h3 className="text-base font-bold text-slate-800 truncate">{trip.name}</h3>
            </div>
            {trip.notes && (
              <p className="text-xs text-slate-500 truncate max-w-xl mt-0.5" title={trip.notes}>
                {trip.notes}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onUpdateFromCurrent}
            title="Zapisz bieżące pominięcia i ilości do tego szablonu"
            className="px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-amber-50 border border-slate-200 hover:border-amber-200 text-slate-700 hover:text-amber-800 text-xs font-bold transition cursor-pointer"
          >
            💾 Zapisz
          </button>
          <button
            type="button"
            onClick={onEdit}
            title="Edytuj szablon wyjazdu (w tym listę uczestników)"
            className="px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 text-slate-700 hover:text-indigo-700 text-xs font-bold transition flex items-center gap-1 cursor-pointer"
          >
            <IconEdit className="w-3.5 h-3.5" />
            <span>Edytuj</span>
          </button>
          <button
            type="button"
            onClick={onOpenList}
            title="Otwórz listę wszystkich szablonów"
            className="px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
          >
            🗺️ Zmień ({tripsCount})
          </button>
          <span className="w-px h-5 bg-slate-200 mx-0.5 hidden sm:block" aria-hidden="true" />
          <button
            type="button"
            onClick={onClear}
            title="Odznacz aktywny szablon i pakuj swobodnie (bez zmiany listy rzeczy)"
            className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-slate-600 hover:text-rose-600 text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <IconClose className="w-3.5 h-3.5 shrink-0" />
            <span>Bez szablonu</span>
          </button>
        </div>
      </div>

      {/* Dolny rząd: klikalne mini-karty postępu każdego uczestnika */}
      {!catalogMode && progress.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
          {progress.map(({ person, packed, total, isDone }) => {
            const pct = total > 0 ? Math.round((packed / total) * 100) : 0;
            const isFocused = person.id === activePersonId;
            return (
              <button
                key={person.id}
                type="button"
                onClick={() => onFocusParticipant(person.id)}
                aria-pressed={isFocused}
                title={`Pokaż status pakowania dla: ${person.name}`}
                className={`group flex-1 sm:flex-none min-w-[138px] max-w-[200px] text-left px-3 py-2 rounded-2xl border transition cursor-pointer ${
                  isFocused
                    ? `${person.color} ring-2 ring-indigo-500 shadow-xs`
                    : isDone
                      ? 'bg-emerald-50/70 border-emerald-300 hover:bg-emerald-50'
                      : 'bg-slate-50/80 border-slate-200/80 hover:bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className="text-base leading-none">{person.icon}</span>
                    <span className="text-xs font-bold text-slate-800 truncate">{person.name}</span>
                  </span>
                  <span
                    className={`text-[11px] font-black shrink-0 ${
                      isDone ? 'text-emerald-700' : 'text-slate-600'
                    }`}
                  >
                    {packed}/{total}
                    {isDone ? ' ✓' : ''}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isDone ? 'bg-emerald-500' : 'bg-indigo-500'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
