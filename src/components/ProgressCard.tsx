import type { Category, Person } from '../types';
import { IconMaximize, IconReset } from './icons';

interface ProgressCardProps {
  categories: Category[];
  /** kontekst osoby (null = "Wszyscy") — czyje rzeczy właśnie pakujemy */
  person?: Person | null;
  /** lista aktywnych osób (np. Marek + Wspólne) */
  activePersons?: Person[];
  packedCount: number;
  totalCount: number;
  /** liczba tymczasowo pominiętych rzeczy (wyłączonych z pakowania) */
  skippedCount?: number;
  packingFocusMode?: boolean;
  onEnterPackingFocus?: () => void;
  onReset?: () => void;
}

export function ProgressCard({
  categories,
  person,
  activePersons,
  packedCount,
  totalCount,
  skippedCount = 0,
  packingFocusMode = false,
  onEnterPackingFocus,
  onReset,
}: ProgressCardProps) {
  const percentage = totalCount > 0 ? Math.round((packedCount / totalCount) * 100) : 0;
  const allDone = percentage === 100 && totalCount > 0;
  const canReset = Boolean(onReset) && (packedCount > 0 || skippedCount > 0);
  const categoriesLabel = categories.map((c) => c.name).join(' + ');

  return (
    <section className="bg-white rounded-3xl p-4 sm:p-5 mb-5 shadow-xs border border-slate-200/80 no-print">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-3">
          {categories.length <= 1 ? (
            <span className="text-2xl sm:text-3xl p-2 bg-amber-100 rounded-2xl shrink-0">
              {categories[0]?.icon ?? '🧳'}
            </span>
          ) : (
            <div className="flex items-center gap-1 p-2 bg-amber-100 rounded-2xl text-xl sm:text-2xl shrink-0">
              {categories.map((c) => (
                <span key={c.id} title={c.name}>
                  {c.icon}
                </span>
              ))}
            </div>
          )}
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-800 flex items-center gap-2 flex-wrap">
              {categoriesLabel}
              {activePersons && activePersons.length > 0 ? (
                <span className="inline-flex items-center gap-1.5 flex-wrap">
                  {activePersons.map((p) => (
                    <span key={p.id} className={`text-xs font-bold px-2 py-0.5 rounded-md border ${p.color}`}>
                      {p.icon} {p.name}
                    </span>
                  ))}
                </span>
              ) : person ? (
                <span className={`text-xs font-bold px-2 py-0.5 rounded-md border ${person.color}`}>
                  {person.icon} {person.name}
                </span>
              ) : null}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              {totalCount === 0 && skippedCount > 0
                ? `Wszystkie rzeczy (${skippedCount}) są pominięte na ten wyjazd.`
                : allDone
                  ? `Super! Wszystko jest spakowane! 🎉${skippedCount > 0 ? ` (pominięto: ${skippedCount})` : ''}`
                  : `Zostało jeszcze ${totalCount - packedCount} rzeczy do spakowania.${skippedCount > 0 ? ` (pominięto: ${skippedCount})` : ''}`}
            </p>
          </div>
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-3 shrink-0 flex-wrap">
          <div className="flex items-center gap-2">
            {canReset && (
              <button
                type="button"
                onClick={onReset}
                title="Odznacz wszystkie spakowane i przywróć pominięte w tym widoku"
                className="px-3 py-2 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer"
              >
                <IconReset className="w-3.5 h-3.5" />
                <span>Resetuj pakowanie</span>
              </button>
            )}
            {!packingFocusMode && onEnterPackingFocus && (
              <button
                type="button"
                onClick={onEnterPackingFocus}
                title="Włącz pełnoekranowy tryb pakowania"
                className="px-3 py-2 rounded-2xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer"
              >
                <IconMaximize className="w-3.5 h-3.5" />
                <span>Tryb pakowania</span>
              </button>
            )}
          </div>
          <div className="text-right shrink-0">
            <div className="flex items-baseline justify-end gap-1.5">
              <span className="text-2xl font-black text-indigo-600">
                {packedCount} / {totalCount}
              </span>
              <span className="text-xs text-slate-400 font-semibold">({percentage}%)</span>
            </div>
            <span className="text-[11px] text-slate-400 block font-semibold">spakowanych rzeczy</span>
          </div>
        </div>
      </div>

      <div className="w-full bg-slate-100 rounded-full h-3.5 overflow-hidden p-0.5 border border-slate-200">
        <div
          className="bg-gradient-to-r from-amber-400 via-emerald-400 to-emerald-500 h-full rounded-full transition-all duration-500 ease-out"
          style={{ width: `${percentage}%` }}
        />
      </div>
    </section>
  );
}
