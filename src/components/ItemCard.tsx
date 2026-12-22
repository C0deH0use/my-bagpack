import type { Category, PackingItem, Person } from '../types';
import { SVG_DRAWINGS } from '../data/svgDrawings';
import { IconCheck, IconEdit, IconReset, IconSkip, IconTrash } from './icons';
import { getItemImageUrl } from '../lib/imageUrl';

interface ItemCardProps {
  item: PackingItem;
  /** wybrane kategorie, w których kontekście pokazujemy kartę */
  selectedCategories: Category[];
  /** tryb katalogu ("Wszystkie rzeczy"): bez odhaczania, pokazujemy przypisania */
  catalogMode: boolean;
  catalogCategoryFilter?: string | null;
  /** właściciel rzeczy — chip widoczny, gdy na ekranie mieszają się rzeczy różnych osób */
  owner: Person;
  showOwner: boolean;
  onToggle: (id: string) => void;
  onToggleSkip?: (id: string) => void;
  onChangeQuantity: (id: string, delta: number) => void;
  onEdit: (item: PackingItem) => void;
  /** w kategorii: odpina rzecz od aktywnych kategorii; w katalogu: usuwa rzecz na zawsze */
  onRemove: (id: string) => void;
  onPreviewImage?: (item: PackingItem) => void;
}

export function ItemCard({
  item,
  selectedCategories,
  catalogMode,
  catalogCategoryFilter,
  owner,
  showOwner,
  onToggle,
  onToggleSkip,
  onChangeQuantity,
  onEdit,
  onRemove,
  onPreviewImage,
}: ItemCardProps) {
  let isPacked = false;
  let isSkipped = false;
  let catalogStatusText = '';
  let catalogStatusType: 'packed' | 'partial' | 'unpacked' = 'unpacked';

  const activeCats = catalogMode
    ? []
    : selectedCategories.filter((c) => item.categoryIds.includes(c.id));
  const skippedIn = item.skippedIn ?? [];
  const activeNonSkippedCats = catalogMode
    ? []
    : activeCats.filter((c) => !skippedIn.includes(c.id));

  if (!catalogMode) {
    isSkipped = activeCats.length > 0 && activeNonSkippedCats.length === 0;
    isPacked =
      activeNonSkippedCats.length > 0 &&
      activeNonSkippedCats.every((c) => item.packedIn.includes(c.id));
  } else {
    if (catalogCategoryFilter) {
      isPacked = item.packedIn.includes(catalogCategoryFilter);
      catalogStatusText = isPacked ? 'Spakowane' : 'Do spakowania';
      catalogStatusType = isPacked ? 'packed' : 'unpacked';
    } else {
      const totalCats = item.categoryIds.length;
      const packedCats = item.packedIn.filter((c) => item.categoryIds.includes(c)).length;
      isPacked = totalCats > 0 && packedCats === totalCats;
      if (isPacked) {
        catalogStatusText = 'Spakowane';
        catalogStatusType = 'packed';
      } else if (packedCats > 0) {
        catalogStatusText = `Spakowane (${packedCats}/${totalCats})`;
        catalogStatusType = 'partial';
      } else {
        catalogStatusText = 'Do spakowania';
        catalogStatusType = 'unpacked';
      }
    }
  }

  const quantitySource = activeNonSkippedCats.length > 0 ? activeNonSkippedCats : activeCats;
  const quantity =
    quantitySource.length > 0
      ? Math.max(...quantitySource.map((c) => item.quantities[c.id] ?? 1))
      : 1;
  const svg = item.svgKey ? SVG_DRAWINGS[item.svgKey] : undefined;
  /** tymczasowe zabarwienie rysunku kolorem właściciela (nie dotyczy obrazków AI) */
  const imageStyle = !item.aiImage && owner.svgFilter ? { filter: owner.svgFilter } : undefined;

  const image = (
    <button
      type="button"
      onClick={() => onPreviewImage?.(item)}
      title="Kliknij, aby powiększyć grafikę"
      aria-label={`Powiększ grafikę: ${item.name}`}
      className={`group relative bg-slate-50 border border-slate-100 hover:border-indigo-300 hover:shadow-md rounded-2xl p-2 flex items-center justify-center shrink-0 shadow-inner transition cursor-zoom-in ${
        isSkipped ? 'grayscale opacity-70' : ''
      }`}
      style={imageStyle}
    >
      {item.aiImage ? (
        <img src={getItemImageUrl(item.aiImage)} alt={item.name} draggable={false} className="w-20 h-20 object-contain p-1 rounded-xl" />
      ) : svg ? (
        <div className="w-20 h-20 flex items-center justify-center p-1" dangerouslySetInnerHTML={{ __html: svg }} />
      ) : (
        <div className="text-5xl select-none flex items-center justify-center w-20 h-20">{item.emoji || '📦'}</div>
      )}
    </button>
  );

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
              className={`text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${owner.color}`}
              title={`Rzecz ${owner.name}`}
            >
              {owner.icon} {owner.name}
            </span>
          )}

          {item.isCustom && (
            <span
              className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md border bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200"
              title="Własna rzecz — trwale zachowana poza katalogiem domyślnym"
            >
              ✨ Własna
            </span>
          )}

          {catalogMode ? (
            <span
              className={`text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${
                catalogStatusType === 'packed'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                  : catalogStatusType === 'partial'
                  ? 'bg-amber-50 text-amber-700 border-amber-300'
                  : 'bg-slate-100 text-slate-500 border-slate-200'
              }`}
            >
              {catalogStatusText}
            </span>
          ) : isSkipped ? (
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

          {!catalogMode &&
            selectedCategories.length > 1 &&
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
          {!catalogMode && onToggleSkip && (
            <button
              onClick={() => onToggleSkip(item.id)}
              title={isSkipped ? 'Przywróć na ten wyjazd' : 'Pomiń na ten wyjazd (nie biorę)'}
              className={`h-7 px-2 rounded-lg flex items-center gap-1 text-[11px] font-bold transition ${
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
          )}
          <button
            onClick={() => onEdit(item)}
            title="Edytuj"
            className="w-7 h-7 text-slate-400 hover:text-indigo-600 hover:bg-slate-100 rounded-lg flex items-center justify-center"
          >
            <IconEdit className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onRemove(item.id)}
            title={
              catalogMode
                ? 'Usuń z katalogu'
                : selectedCategories.length > 1
                  ? 'Usuń z wybranych kategorii'
                  : 'Usuń z tej kategorii'
            }
            className="w-7 h-7 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg flex items-center justify-center"
          >
            <IconTrash className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-4 my-2">
        {image}
        <div className="flex-1">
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

          {/* baza: tylko grafika i nazwa — bez przypisań i ilości */}
          {!catalogMode && (
            /* kategoria: duża ilość wybrana dla tej kategorii */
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
          )}
        </div>

        {!catalogMode && !isSkipped && (
          /* kontrolki ilości z boku karty */
          <div className="flex flex-col gap-1.5 shrink-0 no-print">
            <button
              onClick={() => onChangeQuantity(item.id, 1)}
              title="Jedna więcej"
              className="w-10 h-10 rounded-xl bg-indigo-100 hover:bg-indigo-200 text-indigo-700 text-xl font-black flex items-center justify-center transition"
            >
              +
            </button>
            <button
              onClick={() => onChangeQuantity(item.id, -1)}
              title="Jedna mniej"
              className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 text-xl font-black flex items-center justify-center transition"
            >
              −
            </button>
          </div>
        )}
      </div>

      {!catalogMode && (
        <div className="mt-3 pt-3 border-t border-slate-100">
          {isSkipped ? (
            <button
              onClick={() => onToggleSkip?.(item.id)}
              className="w-full py-3 px-4 rounded-2xl font-bold text-sm transition-all duration-200 flex items-center justify-center gap-2 no-print bg-slate-200/80 hover:bg-indigo-100 text-slate-600 hover:text-indigo-700"
            >
              <IconReset className="w-4 h-4" />
              <span>Nie biorę teraz — Przywróć</span>
            </button>
          ) : (
            <button
              onClick={() => onToggle(item.id)}
              className={`w-full py-3 px-4 rounded-2xl font-bold text-sm transition-all duration-200 flex items-center justify-center gap-2 no-print ${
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
      )}
    </div>
  );
}
