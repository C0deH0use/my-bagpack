import { useEffect, useState } from 'react';
import type { CatalogItem, Category, ItemAssignment, Person } from '../domain/entities';
import { resolveVariantForItem } from '../domain/services/graphicService';
import { ItemGraphic } from './ItemGraphic';
import { IconCheck, IconClose, IconPlus } from './icons';

interface CatalogPickerModalProps {
  open: boolean;
  categories: Category[];
  /** Aktywne osoby, dla których możemy przypinać rzeczy z bazy */
  targetPersons: Person[];
  items: CatalogItem[];
  assignments: ItemAssignment[];
  onToggleAssignment: (
    itemId: string,
    personId: string,
    categoryId: string,
    preferredVariantId?: string,
  ) => void;
  onChangeVariant: (itemId: string, personId: string, variantId: string) => void;
  onCreateNew: () => void;
  onClose: () => void;
}

/**
 * Komponowanie kategorii z bazy elementów:
 * wybieramy osobę docelową i kategorię, a następnie zaznaczamy elementy
 * (oraz opcjonalnie ich wariant graficzny).
 */
export function CatalogPickerModal({
  open,
  categories,
  targetPersons,
  items,
  assignments,
  onToggleAssignment,
  onChangeVariant,
  onCreateNew,
  onClose,
}: CatalogPickerModalProps) {
  const [targetCategoryId, setTargetCategoryId] = useState(categories[0]?.id ?? '');
  const [targetPersonId, setTargetPersonId] = useState(targetPersons[0]?.id ?? '');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!open) return;
    if (categories.length > 0 && !categories.some((c) => c.id === targetCategoryId)) {
      setTargetCategoryId(categories[0].id);
    }
    if (targetPersons.length > 0 && !targetPersons.some((p) => p.id === targetPersonId)) {
      setTargetPersonId(targetPersons[0].id);
    }
    setSearch('');
  }, [open, categories, targetPersons, targetCategoryId, targetPersonId]);

  const category = categories.find((c) => c.id === targetCategoryId) ?? categories[0];
  const activePerson = targetPersons.find((p) => p.id === targetPersonId) ?? targetPersons[0];

  if (!open || !category || !activePerson) return null;

  const q = search.trim().toLowerCase();
  const visibleItems = q
    ? items.filter((i) => i.name.toLowerCase().includes(q))
    : items;

  const assignedSet = new Set(
    assignments
      .filter((a) => a.personId === activePerson.id && a.categoryId === category.id)
      .map((a) => a.itemId),
  );

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 no-print">
      <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-100 max-h-[90vh] flex flex-col gap-3">
        <div className="flex justify-between items-center gap-2">
          <h3 className="text-xl font-bold text-slate-800 flex items-center gap-1.5 flex-wrap">
            <span>{category.icon}</span>
            <span>{category.name}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
          >
            <IconClose className="w-4 h-4" />
          </button>
        </div>

        {/* Wybór kategorii (gdy wybrano kilka naraz) */}
        {categories.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {categories.map((c) => {
              const active = c.id === category.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setTargetCategoryId(c.id)}
                  className={`px-2.5 py-1 rounded-xl text-xs font-bold border transition flex items-center gap-1 cursor-pointer ${
                    active
                      ? `${c.color} ring-2 ring-indigo-500`
                      : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span>{c.icon}</span>
                  <span>{c.name}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Wybór osoby (gdy aktywnych jest kilka) */}
        {targetPersons.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {targetPersons.map((p) => {
              const active = p.id === activePerson.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setTargetPersonId(p.id)}
                  className={`px-2.5 py-1 rounded-xl text-xs font-bold border transition flex items-center gap-1 cursor-pointer ${
                    active
                      ? `${p.color} ring-2 ring-indigo-500`
                      : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span>{p.icon}</span>
                  <span>{p.name}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Przypisujesz dla: <b className="text-slate-700">{activePerson.icon} {activePerson.name}</b>
          </span>
          <b>Wybrano: {assignedSet.size}</b>
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="🔍 Szukaj elementu w bazie..."
          className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 text-xs font-semibold"
        />

        <div className="overflow-y-auto -mx-1 px-1 space-y-1.5 flex-1">
          {visibleItems.map((item) => {
            const assigned = assignedSet.has(item.id);
            const existingRow =
              assignments.find(
                (a) =>
                  a.itemId === item.id &&
                  a.personId === activePerson.id &&
                  a.categoryId === category.id,
              ) ??
              assignments.find(
                (a) => a.itemId === item.id && a.personId === activePerson.id && a.variantId,
              );
            const chosenVariant = resolveVariantForItem(item, existingRow?.variantId);

            return (
              <div
                key={item.id}
                className={`w-full flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-2xl border-2 transition ${
                  assigned
                    ? 'bg-emerald-50 border-emerald-400'
                    : 'bg-white border-slate-200 hover:bg-slate-50'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    onToggleAssignment(item.id, activePerson.id, category.id, chosenVariant.id)
                  }
                  className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                >
                  <span className="w-10 h-10 bg-slate-50 border border-slate-100 rounded-xl p-1 flex items-center justify-center shrink-0">
                    <ItemGraphic
                      src={chosenVariant.src}
                      alt={item.name}
                      svgFilter={activePerson.svgFilter}
                      className="w-full h-full object-contain"
                      emojiClassName="text-2xl select-none"
                    />
                  </span>
                  <span className="min-w-0">
                    <span
                      className={`block text-sm font-bold truncate ${
                        assigned ? 'text-emerald-900' : 'text-slate-700'
                      }`}
                    >
                      {item.name}
                    </span>
                    {chosenVariant.label && item.variants.length > 1 && (
                      <span className="block text-[11px] text-slate-400 truncate">
                        {chosenVariant.label}
                      </span>
                    )}
                  </span>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  {item.variants.length > 1 && (
                    <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1">
                      {item.variants.map((variant) => {
                        const selected = variant.id === chosenVariant.id;
                        return (
                          <button
                            key={variant.id}
                            type="button"
                            title={variant.label || 'Wybierz wariant'}
                            onClick={() => onChangeVariant(item.id, activePerson.id, variant.id)}
                            className={`w-7 h-7 rounded-lg border p-0.5 flex items-center justify-center cursor-pointer transition ${
                              selected
                                ? 'border-indigo-600 ring-2 ring-indigo-300 bg-indigo-50'
                                : 'border-transparent opacity-55 hover:opacity-100'
                            }`}
                          >
                            <ItemGraphic
                              src={variant.src}
                              alt={variant.label || item.name}
                              svgFilter={activePerson.svgFilter}
                              className="w-full h-full object-contain"
                              emojiClassName="text-sm select-none"
                            />
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      onToggleAssignment(item.id, activePerson.id, category.id, chosenVariant.id)
                    }
                    aria-pressed={assigned}
                    className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 transition cursor-pointer ${
                      assigned
                        ? 'border-emerald-500 bg-emerald-500 text-white'
                        : 'border-slate-300 bg-white text-transparent'
                    }`}
                  >
                    {assigned && <IconCheck className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            );
          })}

          <button
            type="button"
            onClick={onCreateNew}
            className="w-full flex items-center justify-center gap-2 px-3 py-3 rounded-2xl border-2 border-dashed border-slate-300 text-slate-400 hover:border-indigo-400 hover:text-indigo-600 transition text-sm font-bold cursor-pointer"
          >
            <IconPlus className="w-4 h-4" />
            Stwórz nowy element
          </button>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl text-sm shadow-md transition cursor-pointer"
          >
            Gotowe
          </button>
        </div>
      </div>
    </div>
  );
}
