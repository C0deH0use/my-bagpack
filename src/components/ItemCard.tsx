import type {
  CatalogItem,
  Category,
  GraphicVariant,
  PackingCardEntry,
  Person,
} from '../domain/entities';
import { CATEGORIES } from '../data/categories';
import { ItemGraphic } from './ItemGraphic';
import { IconCheck, IconEdit, IconReset, IconSkip, IconTrash } from './icons';

interface ItemCardProps {
  entry: PackingCardEntry;
  selectedCategories: Category[];
  showOwner: boolean;
  onToggle: (itemId: string, personId: string, categoryIds: string[]) => void;
  onToggleSkip: (itemId: string, personId: string, categoryIds: string[]) => void;
  onChangeQuantity: (itemId: string, personId: string, categoryIds: string[], delta: number) => void;
  onChangeVariant: (itemId: string, personId: string, variantId: string, categoryIds: string[]) => void;
  onEdit: (item: CatalogItem) => void;
  onRemove: (itemId: string, personId: string, categoryIds: string[]) => void;
  onPreviewImage: (item: CatalogItem, person?: Person, variant?: GraphicVariant) => void;
}

const CATEGORY_BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));

export function ItemCard(props: ItemCardProps) {
  // Tryb pakowania (karta relacji osoba + element)
  const {
    entry,
    selectedCategories,
    showOwner,
    onToggle,
    onToggleSkip,
    onChangeQuantity,
    onChangeVariant,
    onEdit,
    onRemove,
    onPreviewImage,
  } = props;
  const { item, person, activeCategoryIds, resolvedVariant, quantity, isPacked, isSkipped } = entry;
  const activeCats = activeCategoryIds
    .map((id) => CATEGORY_BY_ID.get(id))
    .filter((c): c is Category => Boolean(c));

  return (
    <div
      className={`item-card rounded-3xl p-4 border-2 transition-all duration-300 relative flex flex-col justify-between ${
        isSkipped
          ? 'bg-slate-100/80 border-slate-200 border-dashed opacity-70 no-print'
          : isPacked
            ? 'card-packed bg-white border-emerald-400 shadow-sm'
            : 'bg-white border-slate-200/90 shadow-sm'
      }`}
    >
      <div className="flex items-start mb-2 justify-between no-print gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {showOwner && (
            <span
              className={`text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${person.color}`}
              title={`Pakuje: ${person.name}`}
            >
              {person.icon} {person.name}
            </span>
          )}

          {isSkipped ? (
            <span className="text-xs font-bold text-slate-600 uppercase tracking-wider bg-slate-200 border border-slate-300 px-2 py-0.5 rounded-md">
              Pominięte
            </span>
          ) : isPacked ? (
            <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-md">
              Spakowane
            </span>
          ) : (
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
              Do zabrania
            </span>
          )}

          {selectedCategories.length > 1 &&
            activeCats.map((cat) => (
              <span
                key={cat.id}
                className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${cat.color}`}
                title={`Kategoria: ${cat.name}`}
              >
                {cat.icon} {cat.name}
              </span>
            ))}
        </div>

        <div className="flex gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onToggleSkip(item.id, person.id, activeCategoryIds)}
            title={isSkipped ? 'Przywróć na ten wyjazd' : 'Pomiń na ten wyjazd'}
            className={`h-7 px-2 rounded-lg flex items-center gap-1 text-[11px] font-bold transition cursor-pointer ${
              isSkipped
                ? 'bg-indigo-100 text-indigo-700 hover:bg-indigo-200'
                : 'text-slate-400 hover:text-amber-700 hover:bg-amber-50'
            }`}
          >
            {isSkipped ? (
              <>
                <IconReset className="w-3.5 h-3.5" />
                <span>Przywróć</span>
              </>
            ) : (
              <>
                <IconSkip className="w-3.5 h-3.5" />
                <span>Pomiń</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => onEdit(item)}
            title="Edytuj element, warianty i relacje"
            className="w-7 h-7 text-slate-400 hover:text-indigo-600 hover:bg-slate-100 rounded-lg flex items-center justify-center cursor-pointer"
          >
            <IconEdit className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onRemove(item.id, person.id, activeCategoryIds)}
            title={
              selectedCategories.length > 1
                ? 'Odepnij od wybranych kategorii'
                : 'Odepnij od tej kategorii'
            }
            className="w-7 h-7 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg flex items-center justify-center cursor-pointer"
          >
            <IconTrash className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-4 my-2">
        <button
          type="button"
          onClick={() => onPreviewImage(item, person, resolvedVariant)}
          title="Kliknij, aby powiększyć grafikę"
          aria-label={`Powiększ grafikę: ${item.name}`}
          className={`w-24 h-24 group relative bg-slate-50 border border-slate-100 hover:border-indigo-300 hover:shadow-md rounded-2xl p-2 flex items-center justify-center shrink-0 shadow-inner transition cursor-zoom-in ${
            isSkipped ? 'grayscale opacity-70' : ''
          }`}
        >
          <ItemGraphic
            src={resolvedVariant.src}
            alt={item.name}
            svgFilter={person.svgFilter}
            className="w-full h-full object-contain p-1 rounded-xl"
            emojiClassName="text-5xl select-none"
          />
        </button>

        <div className="flex-1 min-w-0">
          <h3
            className={`text-lg font-bold leading-snug ${
              isSkipped
                ? 'text-slate-400 line-through'
                : isPacked
                  ? 'line-through text-slate-500'
                  : 'text-slate-800'
            }`}
          >
            {item.name}
          </h3>

          {resolvedVariant.label && item.variants.length > 1 && (
            <p className="text-[11px] font-semibold text-slate-400 truncate mt-0.5">
              {resolvedVariant.label}
            </p>
          )}

          <div className="mt-1 flex items-end gap-1.5">
            <span className="text-xs text-slate-500 font-semibold mb-1">Ilość:</span>
            <span
              className={`text-4xl font-black leading-none ${
                isSkipped || isPacked ? 'text-slate-400' : 'text-indigo-600'
              }`}
            >
              {quantity}
            </span>
            <span className="text-xs text-slate-400 font-semibold mb-0.5">szt.</span>
          </div>

          {item.variants.length > 1 && !isSkipped && (
            <div className="mt-2 flex flex-wrap items-center gap-1 no-print">
              {item.variants.map((variant) => {
                const selected = variant.id === resolvedVariant.id;
                return (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => onChangeVariant(item.id, person.id, variant.id, activeCategoryIds)}
                    title={variant.label ? `Wariant: ${variant.label}` : 'Wybierz wariant'}
                    className={`w-7 h-7 rounded-lg border p-0.5 flex items-center justify-center transition cursor-pointer ${
                      selected
                        ? 'border-indigo-600 ring-2 ring-indigo-300 bg-indigo-50'
                        : 'border-slate-200 bg-white opacity-60 hover:opacity-100'
                    }`}
                  >
                    <ItemGraphic
                      src={variant.src}
                      alt={variant.label || item.name}
                      svgFilter={person.svgFilter}
                      className="w-full h-full object-contain"
                      emojiClassName="text-sm select-none"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {!isSkipped && (
          <div className="flex flex-col gap-1.5 shrink-0 no-print">
            <button
              type="button"
              onClick={() => onChangeQuantity(item.id, person.id, activeCategoryIds, 1)}
              title="Jedna więcej"
              className="w-10 h-10 rounded-xl bg-indigo-100 hover:bg-indigo-200 text-indigo-700 text-xl font-black flex items-center justify-center transition cursor-pointer"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => onChangeQuantity(item.id, person.id, activeCategoryIds, -1)}
              title="Jedna mniej"
              className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 text-xl font-black flex items-center justify-center transition cursor-pointer"
            >
              −
            </button>
          </div>
        )}
      </div>

      <div className="mt-3 pt-3 border-t border-slate-100">
        {isSkipped ? (
          <button
            type="button"
            onClick={() => onToggleSkip(item.id, person.id, activeCategoryIds)}
            className="w-full py-3 px-4 rounded-2xl font-bold text-sm transition-all duration-200 flex items-center justify-center gap-2 no-print bg-slate-200/80 hover:bg-indigo-100 text-slate-600 hover:text-indigo-700 cursor-pointer"
          >
            <IconReset className="w-4 h-4" />
            <span>Nie biorę teraz — Przywróć</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onToggle(item.id, person.id, activeCategoryIds)}
            className={`w-full py-3 px-4 rounded-2xl font-bold text-sm transition-all duration-200 flex items-center justify-center gap-2 no-print cursor-pointer ${
              isPacked ? 'custom-checkbox-active' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            <div
              className={`w-5 h-5 rounded-md border-2 flex items-center justify-center ${
                isPacked ? 'border-white bg-emerald-600' : 'border-slate-400 bg-white'
              }`}
            >
              {isPacked && <IconCheck className="w-3 h-3 text-white" />}
            </div>
            <span>{isPacked ? 'SPAKOWANE! 🎉' : 'Czy spakowane?'}</span>
          </button>
        )}

        <div className="hidden print:flex items-center justify-between pt-1">
          <span className="text-xs text-slate-400 font-medium">Status:</span>
          <div className="w-6 h-6 border-2 border-slate-400 rounded-md" />
        </div>
      </div>
    </div>
  );
}
