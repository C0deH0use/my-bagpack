import type { Category } from '../types';

interface CategoryTabsProps {
  categories: Category[];
  selectedIds: string[];
  /** kategorie w pełni spakowane — dostają zieloną odznakę ✓ */
  doneIds: ReadonlySet<string>;
  onToggleCategory: (id: string) => void;
}

export function CategoryTabs({
  categories,
  selectedIds,
  doneIds,
  onToggleCategory,
}: CategoryTabsProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Dokąd idziecie:
        </h2>
        <span className="text-[11px] text-slate-400 hidden sm:inline">
          Możesz wybrać kilka kategorii naraz
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        {categories.map((cat) => {
          const isActive = selectedIds.includes(cat.id);
          const isDone = doneIds.has(cat.id);
          const classes = isActive
            ? `${cat.color} ring-2 ring-indigo-500 font-bold shadow-xs`
            : isDone
              ? 'bg-emerald-100 text-emerald-800 border-emerald-400 font-bold'
              : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border-slate-200 font-medium';
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onToggleCategory(cat.id)}
              className={`relative px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-2xl border text-xs sm:text-sm transition-all flex items-center gap-1.5 cursor-pointer ${classes}`}
            >
              <span className="text-base sm:text-lg leading-none">{cat.icon}</span>
              <span>{cat.name}</span>
              {isDone && (
                <span className="w-4 h-4 bg-emerald-500 text-white text-[10px] font-black rounded-full flex items-center justify-center shadow-xs bounce-in">
                  ✓
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
