import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CATEGORIES } from '../../data/categories';
import type { ItemAssignment, Person, TripPreset } from '../../domain/entities';
import { isAssignmentInPersonScope, makeRelationKey } from '../../domain/services/assignmentService';
import { formatTripPersonsLabel } from '../../domain/services/tripService';
import { IconCopy, IconEdit, IconLink, IconMaximize, IconPlus, IconReset, IconTrash } from '../icons';

interface FloatingTripMenuProps {
  anchorEl: HTMLElement;
  scrollContainerEl: HTMLElement | null;
  align?: 'left' | 'right' | 'responsive-right';
  onClose: () => void;
  className: string;
  children: React.ReactNode;
}

/**
 * Renders a trip action menu in a document-body portal so it is never clipped
 * by the modal's scroll container and never inflates scrollHeight.
 */
function FloatingTripMenu({
  anchorEl,
  scrollContainerEl,
  align = 'right',
  onClose,
  className,
  children,
}: FloatingTripMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; maxHeight?: number } | null>(null);

  const updatePosition = useCallback(() => {
    const menuEl = menuRef.current;
    if (!menuEl) return;

    const anchorRect = anchorEl.getBoundingClientRect();
    if (scrollContainerEl) {
      const containerRect = scrollContainerEl.getBoundingClientRect();
      if (anchorRect.bottom <= containerRect.top || anchorRect.top >= containerRect.bottom) {
        onClose();
        return;
      }
    }

    const menuRect = menuEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 8;
    const gap = 6;

    const effectiveAlign =
      align === 'responsive-right' ? (vw >= 768 ? 'right' : 'left') : align;
    const rawLeft =
      effectiveAlign === 'right' ? anchorRect.right - menuRect.width : anchorRect.left;
    const left = Math.max(pad, Math.min(rawLeft, vw - menuRect.width - pad));

    const spaceBelow = vh - anchorRect.bottom - gap - pad;
    const spaceAbove = anchorRect.top - gap - pad;
    const openBelow = spaceBelow >= menuRect.height || spaceBelow >= spaceAbove;
    const available = Math.max(120, openBelow ? spaceBelow : spaceAbove);
    const renderedHeight = Math.min(menuRect.height, available);
    const top = openBelow
      ? anchorRect.bottom + gap
      : Math.max(pad, anchorRect.top - gap - renderedHeight);

    setPos({
      top,
      left,
      maxHeight: menuRect.height > available ? available : undefined,
    });
  }, [anchorEl, scrollContainerEl, align, onClose]);

  useLayoutEffect(() => {
    updatePosition();
  }, [updatePosition]);

  useEffect(() => {
    const handleReposition = () => updatePosition();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, { passive: true });
    scrollContainerEl?.addEventListener('scroll', handleReposition, { passive: true });
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition);
      scrollContainerEl?.removeEventListener('scroll', handleReposition);
    };
  }, [scrollContainerEl, updatePosition]);

  return createPortal(
    <div
      ref={menuRef}
      data-trip-popover="true"
      style={
        pos
          ? { top: pos.top, left: pos.left, maxHeight: pos.maxHeight }
          : { top: 0, left: 0, visibility: 'hidden' }
      }
      className={`fixed z-[60] overflow-y-auto ${className}`}
    >
      {children}
    </div>,
    document.body,
  );
}

interface TripsHubViewProps {
  trips: TripPreset[];
  activeTripId: string | null;
  persons: Person[];
  assignments: ItemAssignment[];
  currentCategoryIds: string[];
  cloudConnected: boolean;
  onStartNewWizard: () => void;
  onEditTrip: (trip: TripPreset) => void;
  onOverwriteFromCurrent: (trip: TripPreset) => void;
  onCopyShareLink: (trip: TripPreset) => void;
  onDuplicateTrip: (trip: TripPreset) => void;
  onDeleteTrip: (trip: TripPreset) => void;
  onApplyTrip: (tripId: string, options?: { clearPacked?: boolean; enterFocusMode?: boolean }) => void;
  onEnterPackingFocus?: () => void;
  onResetCurrent?: () => void;
  onClearActiveTrip: (options?: { restoreSkipped?: boolean }) => void;
  onOpenCloudSettings: () => void;
}

export function TripsHubView({
  trips,
  activeTripId,
  persons,
  assignments,
  currentCategoryIds,
  cloudConnected,
  onStartNewWizard,
  onEditTrip,
  onOverwriteFromCurrent,
  onCopyShareLink,
  onDuplicateTrip,
  onDeleteTrip,
  onApplyTrip,
  onEnterPackingFocus,
  onResetCurrent,
  onClearActiveTrip,
  onOpenCloudSettings,
}: TripsHubViewProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [expandedCatsTripId, setExpandedCatsTripId] = useState<string | null>(null);
  const [openMenu, setOpenMenu] = useState<{
    tripId: string;
    kind: 'start' | 'more';
    anchorEl: HTMLElement;
  } | null>(null);

  const closeMenu = useCallback(() => setOpenMenu(null), []);

  const toggleMenu = (tripId: string, kind: 'start' | 'more', anchorEl: HTMLElement) => {
    setOpenMenu((prev) =>
      prev && prev.tripId === tripId && prev.kind === kind
        ? null
        : { tripId, kind, anchorEl },
    );
  };

  useEffect(() => {
    if (!openMenu) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-trip-popover="true"]')) return;
      setOpenMenu(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenu]);

  const activeTrip = activeTripId ? trips.find((t) => t.id === activeTripId) ?? null : null;
  const menuTrip = openMenu ? trips.find((t) => t.id === openMenu.tripId) ?? null : null;
  const currentSkippedCount = assignments.filter(
    (a) => currentCategoryIds.includes(a.categoryId) && a.skipped,
  ).length;
  const currentPackedCount = assignments.filter(
    (a) => currentCategoryIds.includes(a.categoryId) && !a.skipped && a.packed,
  ).length;

  const getTripStats = (trip: TripPreset) => {
    const catSet = new Set(trip.categoryIds);
    const skipped = new Set(trip.skippedKeys);
    const relKeys = new Set<string>();
    const packedKeys = new Set<string>();
    for (const a of assignments) {
      if (!catSet.has(a.categoryId)) continue;
      if (!isAssignmentInPersonScope(a.personId, trip.personIds, trip.includeShared)) continue;
      const key = makeRelationKey(a.personId, a.itemId);
      relKeys.add(key);
      if (a.packed) packedKeys.add(key);
    }
    const skippedCount = [...relKeys].filter((k) => skipped.has(k)).length;
    const includedCount = relKeys.size - skippedCount;
    const packedCount = [...relKeys].filter((k) => !skipped.has(k) && packedKeys.has(k)).length;
    return { includedCount, skippedCount, packedCount };
  };

  return (
    <div ref={scrollContainerRef} className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
      {!cloudConnected && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
          <span>
            ☁️ Wyjazdy zapisują się tylko w tej przeglądarce. Połącz GitHub Gist, aby mieć je na telefonie i tablecie.
          </span>
          <button
            type="button"
            onClick={onOpenCloudSettings}
            className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold transition shrink-0 cursor-pointer"
          >
            Połącz chmurkę
          </button>
        </div>
      )}

      {/* Pasek statusu aktualnego trybu (kompaktowy zamiast ciężkiego pudła) */}
      {activeTrip ? (
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white border border-indigo-100 flex items-center justify-center text-xl shrink-0">
              {activeTrip.icon}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  ● Aktywny plan
                </span>
                <span className="text-sm font-bold text-slate-800">{activeTrip.name}</span>
              </div>
              {(() => {
                const st = getTripStats(activeTrip);
                return (
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    Postęp pakowania: {st.packedCount}/{st.includedCount}
                  </p>
                );
              })()}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 w-full md:w-auto">
            {onResetCurrent && (() => {
              const st = getTripStats(activeTrip);
              if (st.packedCount === 0 && st.skippedCount === 0) return null;
              return (
                <button
                  type="button"
                  onClick={onResetCurrent}
                  title="Odznacz wszystkie spakowane i przywróć pominięte w bieżącym widoku"
                  className="flex-1 md:flex-none justify-center px-3.5 py-2 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <IconReset className="w-3.5 h-3.5" />
                  <span>Resetuj pakowanie</span>
                </button>
              );
            })()}
            {onEnterPackingFocus && (
              <button
                type="button"
                onClick={onEnterPackingFocus}
                className="flex-1 md:flex-none justify-center px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <IconMaximize className="w-3.5 h-3.5" />
                <span>Tryb pakowania</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onClearActiveTrip()}
              className="flex-1 md:flex-none px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition cursor-pointer shrink-0"
            >
              Wróć do pakowania swobodnego
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="text-lg shrink-0">🎒</span>
            <div className="text-xs leading-snug">
              <span className="font-bold text-slate-800 block">Tryb swobodny (bez planu wyjazdu)</span>
              <span className="text-slate-500">
                {currentSkippedCount > 0
                  ? `Masz ${currentSkippedCount} ręcznie pominiętych pozycji w bieżących kategoriach`
                  : 'Pakujesz ręcznie według wybranych kategorii i osób'}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 w-full md:w-auto">
            {onResetCurrent && (currentPackedCount > 0 || currentSkippedCount > 0) && (
              <button
                type="button"
                onClick={onResetCurrent}
                title="Odznacz wszystkie spakowane i przywróć pominięte w bieżącym widoku"
                className="flex-1 md:flex-none justify-center px-3.5 py-1.5 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <IconReset className="w-3.5 h-3.5" />
                <span>Resetuj pakowanie</span>
              </button>
            )}
            {onEnterPackingFocus && (
              <button
                type="button"
                onClick={onEnterPackingFocus}
                className="flex-1 md:flex-none justify-center px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <IconMaximize className="w-3.5 h-3.5" />
                <span>Tryb pakowania</span>
              </button>
            )}
            {currentSkippedCount > 0 && (
              <button
                type="button"
                onClick={() => onClearActiveTrip({ restoreSkipped: true })}
                className="flex-1 md:flex-none px-3 py-1.5 rounded-xl border border-amber-200 bg-white hover:bg-amber-50 text-amber-800 text-xs font-bold transition cursor-pointer shrink-0"
              >
                Przywróć pominięte ({currentSkippedCount})
              </button>
            )}
          </div>
        </div>
      )}

      {trips.length === 0 ? (
        <div className="text-center py-12 px-4 bg-slate-50 border-2 border-dashed border-slate-200 rounded-3xl">
          <div className="text-5xl mb-3">🗺️</div>
          <h4 className="text-base font-bold text-slate-700 mb-1">Brak zapisanych wyjazdów</h4>
          <p className="text-xs text-slate-500 max-w-md mx-auto mb-5 leading-relaxed">
            Przygotuj raz listę rzeczy na konkretny wyjazd w krótkim kreatorze, a potem otwieraj ją jednym kliknięciem.
          </p>
          <button
            type="button"
            onClick={onStartNewWizard}
            className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-2xl shadow-sm transition cursor-pointer inline-flex items-center gap-1.5"
          >
            <IconPlus className="w-4 h-4" />
            <span>Zaplanuj pierwszy wyjazd</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {trips.map((trip) => {
            const isActive = activeTripId === trip.id;
            const stats = getTripStats(trip);
            const tripCats = CATEGORIES.filter((c) => trip.categoryIds.includes(c.id));
            const showCats = expandedCatsTripId === trip.id;
            const startMenuOpen = openMenu?.tripId === trip.id && openMenu.kind === 'start';
            const menuOpen = openMenu?.tripId === trip.id && openMenu.kind === 'more';

            return (
              <div
                key={trip.id}
                className={`relative rounded-2xl border p-3.5 sm:p-4 transition ${
                  isActive
                    ? 'border-indigo-400 bg-indigo-50/40 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-200/70 flex items-center justify-center text-2xl shrink-0">
                      {trip.icon}
                    </div>

                    <div className="min-w-0 space-y-1 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="text-sm sm:text-base font-bold text-slate-800 leading-snug">
                          {trip.name}
                        </h4>
                        {isActive && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-600 text-white">
                            Aktywny
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 leading-snug">
                        <span>{formatTripPersonsLabel(persons, trip.personIds, trip.includeShared)}</span>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedCatsTripId((prev) => (prev === trip.id ? null : trip.id))
                          }
                          className="underline decoration-dotted underline-offset-2 hover:text-slate-800 cursor-pointer whitespace-nowrap"
                        >
                          {tripCats.length}{' '}
                          {tripCats.length === 1
                            ? 'kategoria'
                            : tripCats.length < 5
                              ? 'kategorie'
                              : 'kategorii'}{' '}
                          {showCats ? '▴' : '▾'}
                        </button>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                          ✅ {stats.includedCount} do spakowania
                        </span>
                        <span className="tabular-nums text-slate-400 whitespace-nowrap">
                          ({stats.skippedCount} pominiętych)
                        </span>
                      </div>

                      {showCats && (
                        <div className="flex flex-wrap gap-1.5 pt-1.5">
                          {tripCats.map((cat) => (
                            <span
                              key={cat.id}
                              className={`px-2 py-0.5 rounded-lg border text-[11px] font-bold ${cat.color}`}
                            >
                              {cat.icon} {cat.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Akcje: Tryb pakowania + Otwórz wyjazd z opcją startu na czysto + menu kontekstowe ⋯ */}
                  <div className="flex flex-wrap items-center justify-between pt-2.5 border-t border-slate-100 md:justify-end md:pt-0 md:border-t-0 gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onApplyTrip(trip.id, { clearPacked: false, enterFocusMode: true })}
                      title="Otwórz wyjazd w pełnoekranowym trybie pakowania"
                      className="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-bold transition inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <IconMaximize className="w-3.5 h-3.5" />
                      <span>Tryb pakowania</span>
                    </button>

                    <div
                      data-trip-popover="true"
                      className="relative flex items-center flex-1 md:flex-none"
                    >
                      <button
                        type="button"
                        onClick={() => onApplyTrip(trip.id, { clearPacked: false })}
                        className={`flex-1 md:flex-none justify-center px-3.5 py-2 rounded-l-xl text-xs font-bold border border-r-0 transition cursor-pointer flex items-center whitespace-nowrap ${
                          isActive
                            ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-800'
                            : 'bg-indigo-600 hover:bg-indigo-700 border-indigo-600 text-white'
                        }`}
                      >
                        {isActive ? '↻ Zastosuj ponownie' : 'Otwórz wyjazd'}
                      </button>
                      <button
                        type="button"
                        onClick={(e) =>
                          toggleMenu(
                            trip.id,
                            'start',
                            e.currentTarget.parentElement ?? e.currentTarget,
                          )
                        }
                        aria-expanded={startMenuOpen}
                        title="Opcje otwierania wyjazdu"
                        className={`px-2.5 py-2 rounded-r-xl text-xs font-bold border transition cursor-pointer ${
                          isActive
                            ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-800'
                            : 'bg-indigo-600 hover:bg-indigo-700 border-indigo-600 text-white border-l-indigo-400/50'
                        }`}
                      >
                        ▾
                      </button>
                    </div>

                    <div data-trip-popover="true" className="relative shrink-0">
                      <button
                        type="button"
                        onClick={(e) => toggleMenu(trip.id, 'more', e.currentTarget)}
                        aria-expanded={menuOpen}
                        title="Więcej opcji"
                        className="w-9 h-9 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 flex items-center justify-center font-black text-sm cursor-pointer transition"
                      >
                        ⋯
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {openMenu && menuTrip && openMenu.kind === 'start' && (
        <FloatingTripMenu
          key={`${menuTrip.id}-start`}
          anchorEl={openMenu.anchorEl}
          scrollContainerEl={scrollContainerRef.current}
          align="responsive-right"
          onClose={closeMenu}
          className="w-64 max-w-[calc(100vw-2.5rem)] bg-white border border-slate-200 rounded-2xl shadow-xl p-1.5 text-xs"
        >
          <button
            type="button"
            onClick={() => {
              closeMenu();
              onApplyTrip(menuTrip.id, { clearPacked: false });
            }}
            className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer"
          >
            ▶️ Kontynuuj pakowanie (zachowaj ptaszki)
          </button>
          <button
            type="button"
            onClick={() => {
              closeMenu();
              onApplyTrip(menuTrip.id, { clearPacked: true });
            }}
            className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer"
          >
            🧼 Zacznij na czysto (odznacz spakowane)
          </button>
          <button
            type="button"
            onClick={() => {
              closeMenu();
              onApplyTrip(menuTrip.id, { clearPacked: true, enterFocusMode: true });
            }}
            className="w-full text-left px-3 py-2 rounded-xl hover:bg-amber-50 font-semibold text-amber-800 cursor-pointer flex items-center gap-1.5"
          >
            <IconMaximize className="w-3.5 h-3.5 shrink-0" />
            <span>Zacznij na czysto w trybie pakowania</span>
          </button>
        </FloatingTripMenu>
      )}

      {openMenu && menuTrip && openMenu.kind === 'more' && (
        <FloatingTripMenu
          key={`${menuTrip.id}-more`}
          anchorEl={openMenu.anchorEl}
          scrollContainerEl={scrollContainerRef.current}
          align="right"
          onClose={closeMenu}
          className="w-56 max-w-[calc(100vw-2.5rem)] bg-white border border-slate-200 rounded-2xl shadow-xl p-1.5 text-xs"
        >
          <button
            type="button"
            onClick={() => {
              closeMenu();
              onEditTrip(menuTrip);
            }}
            className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer flex items-center gap-2"
          >
            <IconEdit className="w-3.5 h-3.5 text-indigo-600" />
            <span>Edytuj w kreatorze</span>
          </button>
          <button
            type="button"
            onClick={() => {
              closeMenu();
              onOverwriteFromCurrent(menuTrip);
            }}
            className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer flex items-center gap-2"
          >
            <IconReset className="w-3.5 h-3.5 text-amber-600" />
            <span>Nadpisz bieżącym widokiem</span>
          </button>
          <button
            type="button"
            onClick={() => {
              closeMenu();
              onCopyShareLink(menuTrip);
            }}
            className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer flex items-center gap-2"
          >
            <IconLink className="w-3.5 h-3.5 text-sky-600" />
            <span>Kopiuj link do wyjazdu</span>
          </button>
          <button
            type="button"
            onClick={() => {
              closeMenu();
              onDuplicateTrip(menuTrip);
            }}
            className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer flex items-center gap-2"
          >
            <IconCopy className="w-3.5 h-3.5 text-slate-500" />
            <span>Duplikuj</span>
          </button>
          <div className="my-1 border-t border-slate-100" />
          <button
            type="button"
            onClick={() => {
              closeMenu();
              onDeleteTrip(menuTrip);
            }}
            className="w-full text-left px-3 py-2 rounded-xl hover:bg-rose-50 text-rose-600 font-semibold cursor-pointer flex items-center gap-2"
          >
            <IconTrash className="w-3.5 h-3.5" />
            <span>Usuń wyjazd</span>
          </button>
        </FloatingTripMenu>
      )}
    </div>
  );
}
