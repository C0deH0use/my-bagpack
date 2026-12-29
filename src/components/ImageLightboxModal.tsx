import { useEffect, useState } from 'react';
import type {
  CatalogItem,
  Category,
  GraphicVariant,
  ItemAssignment,
  Person,
} from '../domain/entities';
import { CATEGORIES } from '../data/categories';
import { describeGraphicSrc, resolveVariantForItem } from '../domain/services/graphicService';
import { ItemGraphic } from './ItemGraphic';
import { IconClose, IconEdit } from './icons';

interface ImageLightboxModalProps {
  item: CatalogItem | null;
  person: Person | null;
  variant: GraphicVariant | null;
  assignments: ItemAssignment[];
  persons: Person[];
  selectedCategories: Category[];
  onEdit?: (item: CatalogItem) => void;
  onClose: () => void;
}

export function ImageLightboxModal({
  item,
  person,
  variant,
  assignments,
  persons,
  selectedCategories,
  onEdit,
  onClose,
}: ImageLightboxModalProps) {
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    setSelectedVariantId(variant?.id ?? null);
    setZoomed(false);
  }, [item?.id, variant?.id]);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (zoomed) {
          setZoomed(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, zoomed, onClose]);

  if (!item) return null;

  const activeVariant =
    (selectedVariantId ? item.variants.find((v) => v.id === selectedVariantId) : null) ??
    variant ??
    resolveVariantForItem(item);
  const itemAssignments = assignments.filter((a) => a.itemId === item.id);
  const scopedAssignments = person
    ? itemAssignments.filter((a) => a.personId === person.id)
    : itemAssignments;

  const selectedIdSet = new Set(selectedCategories.map((c) => c.id));
  const personById = new Map(persons.map((p) => [p.id, p]));
  const categoryById = new Map(CATEGORIES.map((c) => [c.id, c]));

  const matchingActive = scopedAssignments.filter((a) => selectedIdSet.has(a.categoryId));
  const activeNonSkipped = matchingActive.filter((a) => !a.skipped);

  const isSelectedNow = matchingActive.length > 0;
  const isSkippedNow = isSelectedNow && activeNonSkipped.length === 0;
  const isPackedNow =
    activeNonSkipped.length > 0 && activeNonSkipped.every((a) => a.packed);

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
            {person && (
              <span
                className={`text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg border shrink-0 ${person.color}`}
              >
                {person.icon} {person.name}
              </span>
            )}
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-800 truncate">
              {item.name}
            </h2>
            {activeVariant.label && (
              <span className="text-xs font-bold px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600">
                {activeVariant.label}
              </span>
            )}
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
          <button
            type="button"
            onClick={() => setZoomed(true)}
            title="Kliknij, aby powiększyć grafikę"
            aria-label={`Powiększ grafikę: ${item.name}`}
            className="flex-1 min-h-[180px] min-w-0 bg-slate-50/70 hover:bg-slate-100/80 border border-slate-100 hover:border-indigo-200 rounded-2xl p-4 sm:p-6 flex items-center justify-center overflow-hidden cursor-zoom-in transition group relative"
          >
            <ItemGraphic
              src={activeVariant.src}
              alt={item.name}
              svgFilter={person?.svgFilter}
              className="w-full h-full object-contain rounded-xl select-none transition-transform duration-200 group-hover:scale-[1.03]"
              emojiClassName="text-[min(24vw,24vh)] leading-none select-none transition-transform duration-200 group-hover:scale-105"
            />
            <span className="absolute bottom-2.5 right-2.5 px-2 py-1 rounded-lg bg-slate-900/65 text-white text-[10px] font-bold opacity-0 group-hover:opacity-100 transition pointer-events-none">
              🔍 Powiększ
            </span>
          </button>

          <aside className="w-full md:w-80 lg:w-96 shrink-0 bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4 flex flex-col gap-4 overflow-y-auto">
            {person && (
              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Status dla: {person.icon} {person.name}
                </h3>
                {isSelectedNow ? (
                  <div
                    className={`rounded-xl border p-3 text-xs space-y-1 ${
                      isSkippedNow
                        ? 'bg-slate-100 border-slate-300 text-slate-700'
                        : isPackedNow
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          : 'bg-indigo-50 border-indigo-200 text-indigo-900'
                    }`}
                  >
                    <p className="font-bold">
                      {isSkippedNow
                        ? '⏭️ Pominięta na ten wyjazd'
                        : isPackedNow
                          ? '✅ Wybrana i spakowana'
                          : '🎒 Do zabrania w bieżącym widoku'}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">Nie należy do wybranych kategorii.</p>
                )}
              </div>
            )}

            {item.variants.length > 1 && (
              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Warianty graficzne ({item.variants.length})
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {item.variants.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVariantId(v.id)}
                      title={`Pokaż wariant: ${v.label || 'Wariant'}`}
                      className={`flex items-center gap-1.5 px-2 py-1 rounded-xl border text-xs bg-white cursor-pointer transition ${
                        v.id === activeVariant.id
                          ? 'border-indigo-500 ring-1 ring-indigo-300'
                          : 'border-slate-200 hover:border-indigo-300'
                      }`}
                    >
                      <span className="w-6 h-6 flex items-center justify-center shrink-0">
                        <ItemGraphic
                          src={v.src}
                          alt={v.label || item.name}
                          className="w-full h-full object-contain"
                          emojiClassName="text-base"
                        />
                      </span>
                      <span className="font-semibold text-slate-700">{v.label || 'Wariant'}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                Przypisania ({scopedAssignments.length})
              </h3>
              {scopedAssignments.length === 0 ? (
                <p className="text-xs text-slate-400 bg-white border border-dashed border-slate-200 rounded-xl p-3">
                  Brak przypisań do kategorii.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {scopedAssignments.map((a) => {
                    const cat = categoryById.get(a.categoryId);
                    const p = personById.get(a.personId);
                    const isActiveTab = selectedIdSet.has(a.categoryId);
                    return (
                      <div
                        key={a.id}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs bg-white ${
                          isActiveTab ? 'border-indigo-400 ring-1 ring-indigo-300' : 'border-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                          {!person && p && (
                            <span className={`px-1.5 py-0.5 rounded border font-bold ${p.color}`}>
                              {p.icon} {p.name}
                            </span>
                          )}
                          {cat && (
                            <span className={`px-2 py-0.5 rounded-md border font-bold ${cat.color}`}>
                              {cat.icon} {cat.name}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-black text-slate-700">{a.quantity} szt.</span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              a.skipped
                                ? 'bg-slate-200 text-slate-600'
                                : a.packed
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {a.skipped ? 'Pominięta' : a.packed ? 'Spakowana' : 'Do zabrania'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-200/80 text-[11px] text-slate-500 space-y-1">
              <div className="flex justify-between gap-2">
                <span className="font-semibold text-slate-400">Typ grafiki:</span>
                <span className="font-medium text-slate-600">{describeGraphicSrc(activeVariant.src)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="font-semibold text-slate-400">ID pozycji:</span>
                <span className="font-mono text-slate-500">#{item.id}</span>
              </div>
            </div>
          </aside>
        </div>
      </div>

      {zoomed && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8 cursor-zoom-out"
          onClick={(e) => {
            e.stopPropagation();
            setZoomed(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label={`Powiększona grafika: ${item.name}`}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setZoomed(false);
            }}
            aria-label="Zamknij powiększenie"
            className="fixed top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition cursor-pointer"
          >
            <IconClose className="w-5 h-5" />
          </button>
          <div
            className="w-full h-full max-w-[92vw] max-h-[90vh] bg-white rounded-3xl p-4 sm:p-8 flex items-center justify-center shadow-2xl"
            onClick={(e) => {
              e.stopPropagation();
              setZoomed(false);
            }}
          >
            <ItemGraphic
              src={activeVariant.src}
              alt={item.name}
              svgFilter={person?.svgFilter}
              className="w-full h-full object-contain select-none"
              emojiClassName="text-[min(45vw,45vh)] leading-none select-none"
            />
          </div>
        </div>
      )}
    </div>
  );
}
