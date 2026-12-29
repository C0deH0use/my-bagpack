import { useEffect, useRef, useState } from 'react';
import type { SyncStatus } from '../types';
import { IconHistory, IconPlus, IconPrint, IconReset, IconTrip } from './icons';

const SYNC_META: Record<SyncStatus, { dot: string; label: string; textClass: string; pulse: boolean }> = {
  local: { dot: 'bg-slate-400', label: 'Tylko to urządzenie', textClass: 'text-slate-500', pulse: false },
  saving: { dot: 'bg-amber-400', label: 'Zapisywanie…', textClass: 'text-amber-700', pulse: true },
  loading: { dot: 'bg-sky-400', label: 'Łączenie z chmurą…', textClass: 'text-sky-700', pulse: true },
  saved: { dot: 'bg-emerald-500', label: 'Zapisano w chmurze', textClass: 'text-emerald-700', pulse: false },
  error: { dot: 'bg-rose-500', label: 'Błąd chmury', textClass: 'text-rose-600', pulse: false },
};

interface HeaderProps {
  syncStatus: SyncStatus;
  settingsOpen?: boolean;
  tripsCount?: number;
  onOpenSettings: () => void;
  onOpenTrips: () => void;
  onOpenHistory: () => void;
  onReset: () => void;
  onAdd: () => void;
}

export function Header({
  syncStatus,
  settingsOpen = false,
  tripsCount = 0,
  onOpenSettings,
  onOpenTrips,
  onOpenHistory,
  onReset,
  onAdd,
}: HeaderProps) {
  const sync = SYNC_META[syncStatus];
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moreOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [moreOpen]);

  return (
    <header className="bg-white/95 backdrop-blur-sm border-b border-slate-200 sticky top-0 z-30 shadow-2xs no-print">
      <div className="max-w-6xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 bg-amber-400 rounded-2xl flex items-center justify-center text-xl shadow-sm -rotate-3 shrink-0">
            🎒
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-slate-800 leading-tight truncate">
              Mój Plecaczek
            </h1>
            <div
              title={`Status zapisu w chmurze: ${sync.label}`}
              className="text-[11px] text-slate-500 font-medium flex items-center gap-1.5 truncate"
            >
              <span className="hidden sm:inline">Spakujmy się razem</span>
              <span className="hidden sm:inline" aria-hidden="true">·</span>
              <span className={`inline-flex items-center gap-1 font-semibold ${sync.textClass}`}>
                <span className={`sync-dot ${sync.dot} ${sync.pulse ? 'sync-pulse' : ''}`} />
                <span>{sync.label}</span>
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenTrips}
            title="Szablony i plany wyjazdów"
            className="px-2.5 sm:px-3 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs sm:text-sm font-semibold rounded-xl transition flex items-center gap-1.5 cursor-pointer"
          >
            <IconTrip className="w-4 h-4 text-amber-600" />
            <span className="hidden sm:inline">Wyjazdy</span>
            {tripsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-black leading-none">
                {tripsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-pressed={settingsOpen}
            title="Panel admina — osoby, wszystkie elementy, chmura i kopia zapasowa"
            className={`px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-semibold rounded-xl transition flex items-center gap-1.5 border cursor-pointer ${
              settingsOpen
                ? 'bg-slate-800 border-slate-800 text-white shadow-sm'
                : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <span>🛠️</span>
            <span className="sm:hidden">Admin</span>
            <span className="hidden sm:inline">Panel admina</span>
          </button>

          <button
            type="button"
            onClick={onAdd}
            className="hidden sm:flex px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold rounded-xl transition items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <IconPlus className="w-4 h-4" />
            <span>Dodaj rzecz</span>
          </button>

          <div ref={moreRef} className="relative">
            <button
              type="button"
              onClick={() => setMoreOpen((prev) => !prev)}
              aria-expanded={moreOpen}
              aria-haspopup="menu"
              title="Więcej opcji (Historia, Drukuj, Zacznij od nowa)"
              className={`w-9 h-9 rounded-xl border flex items-center justify-center font-black text-base transition cursor-pointer ${
                moreOpen
                  ? 'bg-slate-100 border-slate-300 text-slate-900'
                  : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              ⋯
            </button>

            {moreOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-56 bg-white rounded-2xl border border-slate-200 shadow-xl py-1.5 z-40 text-xs"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMoreOpen(false);
                    onOpenHistory();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 font-semibold cursor-pointer"
                >
                  <IconHistory className="w-4 h-4 text-violet-600" />
                  <span>Historia wersji (Gist)</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMoreOpen(false);
                    window.print();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 font-semibold cursor-pointer"
                >
                  <IconPrint className="w-4 h-4 text-emerald-600" />
                  <span>Drukuj listę</span>
                </button>
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMoreOpen(false);
                    onReset();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-amber-700 hover:bg-amber-50 flex items-center gap-2.5 font-semibold cursor-pointer"
                >
                  <IconReset className="w-4 h-4 text-amber-600" />
                  <span>Zacznij od nowa</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
