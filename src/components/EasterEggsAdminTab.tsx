import { useMemo, useState } from 'react';
import type {
  Category,
  EasterEggAssignment,
  EasterEggGame,
  Person,
} from '../domain/entities';
import { CATEGORIES } from '../data/categories';
import {
  easterEggKey,
  getAvailableEasterEggGames,
  getMergedEasterEggAssignments,
  loadLocalEasterEggAssignments,
  saveLocalEasterEggAssignments,
} from '../domain/services/easterEggService';
import { getFamilyMembers } from '../domain/services/personService';
import { getItemImageUrl } from '../lib/imageUrl';
import { EasterEggOverlay } from './EasterEggOverlay';

interface EasterEggsAdminTabProps {
  persons: Person[];
}

export function EasterEggsAdminTab({ persons }: EasterEggsAdminTabProps) {
  const family = useMemo(() => getFamilyMembers(persons), [persons]);
  const games = useMemo(() => getAvailableEasterEggGames(), []);
  const [localOverrides, setLocalOverrides] = useState<Record<string, EasterEggAssignment>>(() =>
    loadLocalEasterEggAssignments(),
  );
  const [selectedPersonId, setSelectedPersonId] = useState<string>(family[0]?.id ?? '');
  const [preview, setPreview] = useState<{
    game: EasterEggGame;
    person: Person;
    category: Category;
  } | null>(null);

  const assignments = getMergedEasterEggAssignments(localOverrides);
  const selectedPerson = family.find((p) => p.id === selectedPersonId) ?? family[0] ?? null;

  const updateAssignment = (
    personId: string,
    categoryId: string,
    patch: Partial<EasterEggAssignment>,
  ) => {
    const key = easterEggKey(personId, categoryId);
    const current = assignments[key] ?? { enabled: false, gameId: '' };
    const nextGameId = patch.gameId !== undefined ? patch.gameId : current.gameId;
    const nextEnabled =
      patch.enabled !== undefined ? patch.enabled : Boolean(nextGameId);

    const updated: EasterEggAssignment = {
      enabled: nextGameId ? nextEnabled : false,
      gameId: nextGameId,
    };
    const nextLocal = { ...localOverrides, [key]: updated };
    setLocalOverrides(nextLocal);
    saveLocalEasterEggAssignments(nextLocal);
  };

  return (
    <div className="space-y-4">
      {preview && (
        <EasterEggOverlay
          game={preview.game}
          person={preview.person}
          category={preview.category}
          allowReplay={true}
          maxRestarts={3}
          durationSeconds={preview.game.durationSeconds ?? 60}
          onClose={() => setPreview(null)}
        />
      )}

      {/* Sekcja 1: Biblioteka dostępnych gier */}
      <section className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-3">
        <div>
          <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <span>🎮</span>
            <span>Easter Egg — dostępne gry i przypisania</span>
          </h3>
          <p className="text-sm text-slate-500 mt-0.5 max-w-2xl">
            Gry i grafiki dodawane są ręcznie do repozytorium. Tutaj decydujesz, która gra jest
            przypisana do danej osoby oraz kategorii i czy jest włączona.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
          {games.map((game) => (
            <div
              key={game.id}
              className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-col gap-2.5"
            >
              <div className="flex items-start gap-3">
                {game.imageUrl ? (
                  <img
                    src={getItemImageUrl(game.imageUrl)}
                    alt={game.name}
                    className="w-14 h-14 object-contain rounded-xl bg-sky-100 border border-slate-200 shrink-0"
                  />
                ) : (
                  <div
                    className="w-14 h-14 rounded-xl flex items-center justify-center text-3xl leading-none overflow-hidden border border-slate-200 shrink-0"
                    style={{ backgroundColor: `${game.accentColor}1a` }}
                  >
                    {game.fallbackEmoji}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="font-bold text-sm text-slate-800 leading-snug">
                    {game.name}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1">
                    {(() => {
                      const cat = CATEGORIES.find((c) => c.id === game.categoryId);
                      return cat ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 border border-sky-200 text-sky-800">
                          {cat.icon} {cat.name}
                        </span>
                      ) : null;
                    })()}
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border border-slate-200 text-slate-600">
                      {game.engine === 'ski-track'
                        ? '⛷️ Slalom przez bramki'
                        : game.engine === 'squirrel-run'
                          ? '🐿️ Skakanie po konarach'
                          : '✈️ Lot (zbieranie)'}
                    </span>
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-500 flex-1 leading-relaxed">{game.description}</p>

              <button
                type="button"
                onClick={() => {
                  const defaultPerson = selectedPerson ?? family[0];
                  const defaultCategory =
                    CATEGORIES.find((c) => c.id === game.categoryId) ?? CATEGORIES[0];
                  if (defaultPerson && defaultCategory) {
                    setPreview({ game, person: defaultPerson, category: defaultCategory });
                  }
                }}
                className="w-full px-3 py-1.5 rounded-xl bg-white hover:bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold transition cursor-pointer"
              >
                ▶️ Podgląd gry
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Sekcja 2: Przypisanie gier do osoby i kategorii */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-4 bg-white rounded-3xl border border-slate-200 p-4 shadow-xs space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 px-2 pb-1">
            Wybierz osobę
          </h4>
          {family.map((person) => {
            const isSelected = selectedPerson?.id === person.id;
            const activeCount = CATEGORIES.filter((c) => {
              const a = assignments[easterEggKey(person.id, c.id)];
              return a?.enabled && Boolean(a.gameId);
            }).length;

            return (
              <button
                key={person.id}
                type="button"
                onClick={() => setSelectedPersonId(person.id)}
                className={`w-full text-left px-3.5 py-3 rounded-2xl border-2 transition flex items-center gap-3 cursor-pointer ${
                  isSelected
                    ? 'border-indigo-500 bg-indigo-50/70'
                    : 'border-slate-100 hover:border-slate-200 bg-slate-50/50'
                }`}
              >
                <span className="text-2xl">{person.icon}</span>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-slate-800 text-sm truncate">{person.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {activeCount > 0 ? `Aktywne gry: ${activeCount}` : 'Brak przypisanych gier'}
                  </div>
                </div>
                {activeCount > 0 && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-pink-100 text-pink-700 shrink-0">
                    {activeCount} 🎮
                  </span>
                )}
              </button>
            );
          })}
        </section>

        {selectedPerson && (
          <section className="lg:col-span-8 bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <span className="text-3xl">{selectedPerson.icon}</span>
              <div>
                <h4 className="text-lg font-bold text-slate-800">
                  Przypisania gier: {selectedPerson.name}
                </h4>
                <p className="text-xs text-slate-500">
                  Zmiany zapisują się lokalnie natychmiast. Na wyjeździe gra odpala się tylko dla
                  kategorii wybranej w szablonie wyjazdu (1×).
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {CATEGORIES.map((category) => {
                const key = easterEggKey(selectedPerson.id, category.id);
                const categoryGames = games.filter((g) => g.categoryId === category.id);
                const assignment = assignments[key] ?? { enabled: false, gameId: '' };
                const assignedGame =
                  categoryGames.find((g) => g.id === assignment.gameId) ?? null;
                const isActive = assignment.enabled && Boolean(assignedGame);

                return (
                  <div
                    key={category.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-[180px] shrink-0">
                      <input
                        type="checkbox"
                        checked={isActive}
                        disabled={!assignedGame}
                        onChange={(e) =>
                          updateAssignment(selectedPerson.id, category.id, {
                            enabled: e.target.checked,
                          })
                        }
                        className="w-4 h-4 accent-indigo-600 rounded disabled:opacity-40 cursor-pointer shrink-0"
                        title={
                          assignedGame
                            ? 'Włącz lub wyłącz grę dla tej kategorii'
                            : 'Brak wybranej gry dla tej kategorii'
                        }
                      />
                      <span className="text-lg w-6 text-center shrink-0">{category.icon}</span>
                      <span className="text-sm font-bold text-slate-800 whitespace-nowrap">
                        {category.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 sm:justify-end">
                      {categoryGames.length === 0 ? (
                        <span className="text-xs text-slate-400 italic sm:text-right sm:w-[348px]">
                          Brak dostępnych gier dla tej kategorii
                        </span>
                      ) : (
                        <>
                          <div className="relative w-56 sm:w-60 shrink-0">
                            <select
                              value={assignedGame ? assignedGame.id : ''}
                              onChange={(e) =>
                                updateAssignment(selectedPerson.id, category.id, {
                                  gameId: e.target.value,
                                  enabled: Boolean(e.target.value),
                                })
                              }
                              className="w-full appearance-none pl-3.5 pr-9 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-400 cursor-pointer truncate"
                            >
                              <option value="">— Brak gry —</option>
                              {categoryGames.map((g) => (
                                <option key={g.id} value={g.id}>
                                  {g.name}
                                </option>
                              ))}
                            </select>
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 20 20"
                              fill="none"
                              className="w-4 h-4 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                            >
                              <path
                                d="M6 8l4 4 4-4"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          </div>

                          <button
                            type="button"
                            disabled={!assignedGame}
                            onClick={() => {
                              if (assignedGame) {
                                setPreview({ game: assignedGame, person: selectedPerson, category });
                              }
                            }}
                            className="w-[100px] shrink-0 px-3 py-1.5 rounded-xl bg-white hover:bg-indigo-50 disabled:opacity-40 disabled:cursor-not-allowed border border-indigo-200 text-indigo-700 text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1"
                          >
                            <span>▶️</span>
                            <span>Podgląd</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
