import type { Person } from '../domain/entities';
import {
  ALL_PERSONS_VIEW,
  getFamilyMembers,
  getSharedPerson,
} from '../domain/services/personService';

interface PersonTabsProps {
  persons: Person[];
  selectedPersonIds: string[];
  includeShared: boolean;
  doneIds: ReadonlySet<string>;
  onSelectAll: () => void;
  onTogglePerson: (id: string) => void;
  onToggleShared: () => void;
}

/**
 * Pasek kontekstu osób w trybie bez szablonu wyjazdu i w katalogu (multiselect).
 * Lista osób jest pobierana dynamicznie z konfiguracji użytkownika.
 */
export function PersonTabs({
  persons,
  selectedPersonIds,
  includeShared,
  doneIds,
  onSelectAll,
  onTogglePerson,
  onToggleShared,
}: PersonTabsProps) {
  const familyMembers = getFamilyMembers(persons);
  const sharedPerson = getSharedPerson(persons);
  const allActive =
    familyMembers.every((m) => selectedPersonIds.includes(m.id)) && includeShared;
  const isSharedDone = doneIds.has(sharedPerson.id);
  const onlySharedActive = selectedPersonIds.length === 0 && includeShared;

  return (
    <section className="mb-6 no-print">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2 px-1">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
          Kto pakuje:
        </h2>
        <span className="text-[11px] text-slate-400 font-medium hidden sm:inline">
          💡 Możesz wybrać kilka osób naraz
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onSelectAll}
          title="Pokaż rzeczy wszystkich osób i wspólne"
          className={`px-4 py-2.5 rounded-2xl border text-sm transition-all flex items-center gap-2 cursor-pointer ${
            allActive
              ? 'bg-slate-700 text-white border-slate-700 ring-2 ring-indigo-500 scale-105 font-bold shadow-md'
              : 'bg-white text-slate-600 hover:bg-slate-50 border-slate-200 font-medium'
          }`}
        >
          <span className="text-xl">{ALL_PERSONS_VIEW.icon}</span>
          <span>{ALL_PERSONS_VIEW.name}</span>
        </button>

        {familyMembers.length > 0 && (
          <span className="w-px self-stretch bg-slate-300 mx-1" aria-hidden="true" />
        )}

        {familyMembers.map((person) => {
          const isActive = selectedPersonIds.includes(person.id);
          const isDone = doneIds.has(person.id);
          const classes = isActive
            ? `${person.color} ring-2 ring-indigo-500 scale-105 font-bold shadow-md`
            : isDone
              ? 'bg-emerald-100 text-emerald-800 border-emerald-400 font-bold'
              : 'bg-white text-slate-600 hover:bg-slate-50 border-slate-200 font-medium';
          return (
            <button
              key={person.id}
              type="button"
              onClick={() => onTogglePerson(person.id)}
              aria-pressed={isActive}
              title={isActive ? `Ukryj rzeczy: ${person.name}` : `Pokaż rzeczy: ${person.name}`}
              className={`relative px-4 py-2.5 rounded-2xl border text-sm transition-all flex items-center gap-2 cursor-pointer ${classes}`}
            >
              <span className="text-xl">{person.icon}</span>
              <span>{person.name}</span>
              {isDone && (
                <span className="absolute -top-2 -right-1.5 w-6 h-6 bg-emerald-500 text-white text-xs font-black rounded-full flex items-center justify-center shadow-md bounce-in">
                  ✓
                </span>
              )}
            </button>
          );
        })}

        <span className="w-px self-stretch bg-slate-300 mx-1" aria-hidden="true" />

        <button
          type="button"
          onClick={onToggleShared}
          aria-pressed={includeShared}
          title={
            includeShared
              ? 'Rzeczy wspólne są dołączone do widoku (kliknij, aby odłączyć)'
              : 'Kliknij, aby dołączyć rzeczy wspólne'
          }
          className={`relative px-4 py-2.5 rounded-2xl border text-sm transition-all flex items-center gap-2 cursor-pointer ${
            onlySharedActive
              ? 'bg-slate-800 text-white border-slate-800 ring-2 ring-indigo-500 scale-105 font-bold shadow-md'
              : includeShared
                ? 'bg-indigo-50 text-indigo-900 border-indigo-300 ring-2 ring-indigo-400 font-bold shadow-sm'
                : 'bg-white text-slate-400 border-dashed border-slate-300 hover:border-slate-400 hover:text-slate-600 font-medium'
          }`}
        >
          <span className="text-xl">{sharedPerson.icon}</span>
          <span>{sharedPerson.name}</span>
          <span
            className={`text-xs px-2 py-0.5 rounded-full font-bold transition flex items-center gap-1 ${
              onlySharedActive
                ? 'bg-indigo-500 text-white'
                : includeShared
                  ? 'bg-indigo-200 text-indigo-800'
                  : 'bg-slate-100 text-slate-400'
            }`}
          >
            {onlySharedActive ? 'Tylko wspólne' : includeShared ? '✓ dołączone' : '+ dodaj'}
          </span>
          {isSharedDone && (
            <span className="absolute -top-2 -right-1.5 w-6 h-6 bg-emerald-500 text-white text-xs font-black rounded-full flex items-center justify-center shadow-md bounce-in">
              ✓
            </span>
          )}
        </button>
      </div>
    </section>
  );
}
