import { useEffect } from 'react';
import type { Category, PackingItem, Person } from '../types';
import { CATEGORIES } from '../data/categories';
import { SVG_DRAWINGS } from '../data/svgDrawings';
import { getItemImageUrl } from '../lib/imageUrl';
import { IconClose, IconEdit } from './icons';

interface ImageLightboxModalProps {
  item: PackingItem | null;
  owner: Person | null;
  selectedCategories: Category[];
  catalogMode: boolean;
  onEdit?: (item: PackingItem) => void;
  onClose: () => void;
}

/**
 * Powiększony podgląd grafiki przedmiotu (3/4 ekranu) wraz ze wszystkimi
 * szczegółami pozycji: kategoriami występowania, ilościami i statusem w bieżącym widoku.
 */
export function ImageLightboxModal({
  item,
  owner,
  selectedCategories,
  catalogMode,
  onEdit,
  onClose,
}: ImageLightboxModalProps) {
  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  const svg = item.svgKey ? SVG_DRAWINGS[item.svgKey] : undefined;
  const imageStyle = !item.aiImage && owner?.svgFilter ? { filter: owner.svgFilter } : undefined;
  const skippedIn = item.skippedIn ?? [];
  const selectedIdSet = new Set(selectedCategories.map((c) => c.id));

  const assignedCategories = CATEGORIES.filter((cat) => item.categoryIds.includes(cat.id));
  const unassignedCategories = CATEGORIES.filter((cat) => !item.categoryIds.includes(cat.id));

  const activeMatchingCats = catalogMode
    ? []
    : selectedCategories.filter((c) => item.categoryIds.includes(c.id));
  const activeNonSkippedCats = activeMatchingCats.filter((c) => !skippedIn.includes(c.id));

  const isSelectedNow = !catalogMode && activeMatchingCats.length > 0;
  const isSkippedNow = isSelectedNow && activeNonSkippedCats.length === 0;
  const isPackedNow =
    activeNonSkippedCats.length > 0 && activeNonSkippedCats.every((c) => item.packedIn.includes(c.id));

  const graphicType = item.aiImage ? 'Ilustracja 2D (JPG/PNG)' : svg ? 'Grafika wektorowa (SVG)' : 'Emoji';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center no-print"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Podgląd i szczegóły: ${item.name}`}
    >
      <div
        className="w-[90vw] sm:w-[75vw] h-[85vh] sm:h-[75vh] bg-white rounded-3xl shadow-2xl border border-slate-200 p-4 sm:p-6 flex flex-col gap-4 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
            {owner && (
              <span
                className={`text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg border shrink-0 ${owner.color}`}
              >
                {owner.icon} {owner.name}
              </span>
            )}
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-800 truncate">
              {item.name}
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onEdit && (
              <button
                type="button"
                onClick={() => onEdit(item)}
                className="h-9 px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              >
                <IconEdit className="w-3.5 h-3.5" />
                <span>Edytuj</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              title="Zamknij podgląd (Esc)"
              aria-label="Zamknij podgląd"
              className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition cursor-pointer"
            >
              <IconClose className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex flex-col md:flex-row gap-4 overflow-hidden">
          <div
            className="flex-1 min-h-[180px] min-w-0 bg-slate-50/70 border border-slate-100 rounded-2xl p-4 sm:p-6 flex items-center justify-center overflow-hidden"
            style={imageStyle}
          >
            {item.aiImage ? (
              <img
                src={getItemImageUrl(item.aiImage)}
                alt={item.name}
                draggable={false}
                className="w-full h-full object-contain rounded-xl select-none"
              />
            ) : svg ? (
              <div
                className="w-full h-full max-w-[min(45vw,45vh)] max-h-[min(45vw,45vh)] flex items-center justify-center"
                dangerouslySetInnerHTML={{ __html: svg }}
              />
            ) : (
              <div className="text-[min(24vw,24vh)] leading-none select-none">
                {item.emoji || '📦'}
              </div>
            )}
          </div>

          <aside className="w-full md:w-80 lg:w-96 shrink-0 bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4 flex flex-col gap-4 overflow-y-auto">
            {/* Czy pozycja jest wybrana aktualnie */}
            <div>
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                Czy wybrana aktualnie?
              </h3>
              {catalogMode ? (
                <div className="rounded-xl bg-white border border-slate-200 p-3 text-xs text-slate-600 space-y-1">
                  <p className="font-bold text-slate-800">📦 Tryb bazy (Wszystkie przedmioty)</p>
                  <p>
                    {assignedCategories.length > 0
                      ? `Przypisana do ${assignedCategories.length} z ${CATEGORIES.length} kategorii.`
                      : 'Tylko w bazie — nie przypisano jeszcze do żadnej kategorii.'}
                  </p>
                </div>
              ) : isSelectedNow ? (
                <div
                  className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                    isSkippedNow
                      ? 'bg-slate-100 border-slate-300 text-slate-700'
                      : isPackedNow
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : 'bg-indigo-50 border-indigo-200 text-indigo-900'
                  }`}
                >
                  <div className="font-bold flex items-center justify-between gap-2">
                    <span>
                      {isSkippedNow
                        ? '⏭️ Pominięta na ten wyjazd'
                        : isPackedNow
                          ? '✅ Wybrana i spakowana'
                          : '🎒 Wybrana w bieżącym widoku'}
                    </span>
                  </div>
                  <p className="text-[11px] opacity-85">
                    Aktywne teraz: {activeMatchingCats.map((c) => `${c.icon} ${c.name}`).join(' + ')}
                  </p>
                </div>
              ) : (
                <div className="rounded-xl bg-white border border-slate-200 p-3 text-xs text-slate-500">
                  <p className="font-bold text-slate-700">Nie należy do wybranych kategorii</p>
                  <p className="text-[11px] mt-0.5">
                    Aktualnie wybrane: {selectedCategories.map((c) => `${c.icon} ${c.name}`).join(' + ')}
                  </p>
                </div>
              )}
            </div>

            {/* Kategorie, w których pozycja występuje */}
            <div>
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                Występuje w kategoriach ({assignedCategories.length})
              </h3>
              {assignedCategories.length === 0 ? (
                <p className="text-xs text-slate-400 bg-white border border-dashed border-slate-200 rounded-xl p-3">
                  Nie przypisano jeszcze do żadnej kategorii wyjazdu.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {assignedCategories.map((cat) => {
                    const isActiveTab = !catalogMode && selectedIdSet.has(cat.id);
                    const qty = item.quantities[cat.id] ?? 1;
                    const isCatSkipped = skippedIn.includes(cat.id);
                    const isCatPacked = !isCatSkipped && item.packedIn.includes(cat.id);
                    return (
                      <div
                        key={cat.id}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs bg-white ${
                          isActiveTab ? 'border-indigo-400 ring-1 ring-indigo-300' : 'border-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                          <span className={`px-2 py-0.5 rounded-md border font-bold ${cat.color}`}>
                            {cat.icon} {cat.name}
                          </span>
                          {isActiveTab && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700">
                              Wybrana
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-black text-slate-700">{qty} szt.</span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              isCatSkipped
                                ? 'bg-slate-200 text-slate-600'
                                : isCatPacked
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {isCatSkipped ? 'Pominięta' : isCatPacked ? 'Spakowana' : 'Do zabrania'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {unassignedCategories.length > 0 && (
                <div className="mt-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Poza kategoriami:
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {unassignedCategories.map((cat) => (
                      <span
                        key={cat.id}
                        className="text-[11px] px-2 py-0.5 rounded-md border border-slate-200 bg-white/70 text-slate-400"
                      >
                        {cat.icon} {cat.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Dodatkowe szczegóły techniczne */}
            <div className="pt-3 border-t border-slate-200/80 text-[11px] text-slate-500 space-y-1">
              <div className="flex justify-between gap-2">
                <span className="font-semibold text-slate-400">Właściciel:</span>
                <span className="font-bold text-slate-700">
                  {owner ? `${owner.icon} ${owner.name}` : '—'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="font-semibold text-slate-400">Typ grafiki:</span>
                <span className="font-medium text-slate-600">{graphicType}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="font-semibold text-slate-400">ID pozycji:</span>
                <span className="font-mono text-slate-500">#{item.id}</span>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
