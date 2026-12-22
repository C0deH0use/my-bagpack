import { useEffect, useRef, useState } from 'react';
import type { ConnectResult, PackingItem, TripPreset } from '../types';
import { REPO_CUSTOM_ITEM_IDS } from '../data/defaultItems';
import { getGistId, getToken } from '../lib/gist';
import {
  buildCustomItemsIssueExport,
  formatCustomItemsJson,
  GITHUB_REPO_URL,
} from '../lib/githubRepo';
import { AI_FEATURE_ENABLED, isAiConfigured, readAiConfig, saveAiConfig } from '../lib/ai/config';
import { hasFreshToken, minutesLeft, signInWithGoogle, signOutFromGoogle } from '../lib/ai/googleOAuth';
import { IconClose } from './icons';

export interface ImportPayload {
  items: PackingItem[];
  customItems?: PackingItem[];
  trips?: TripPreset[];
}

interface SettingsModalProps {
  open: boolean;
  cloudConnected: boolean;
  items: PackingItem[];
  customItems: PackingItem[];
  trips: TripPreset[];
  onClose: () => void;
  onConnect: (token: string, joinGistId: string) => Promise<ConnectResult>;
  onDisconnect: () => void;
  onImport: (payload: ImportPayload) => void;
  onResetToDefaults: () => Promise<void>;
  onDeleteCloud: () => Promise<void>;
}

interface Message {
  text: string;
  isError: boolean;
}

export function SettingsModal({
  open,
  cloudConnected,
  items,
  customItems,
  trips,
  onClose,
  onConnect,
  onDisconnect,
  onImport,
  onResetToDefaults,
  onDeleteCloud,
}: SettingsModalProps) {
  const [token, setTokenInput] = useState('');
  const [joinId, setJoinId] = useState('');
  const [gistId, setGistIdState] = useState('');
  const [message, setMessage] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [exportAllCustom, setExportAllCustom] = useState(false);
  const [repoMessage, setRepoMessage] = useState<Message | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Obrazki AI: konfiguracja Google (Client ID + Project ID — publiczne, nie sekrety)
  const [aiClientId, setAiClientId] = useState('');
  const [aiProjectId, setAiProjectId] = useState('');
  const [aiSignedIn, setAiSignedIn] = useState(false);
  const [aiMinutes, setAiMinutes] = useState(0);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMessage, setAiMessage] = useState<Message | null>(null);

  useEffect(() => {
    if (!open) return;
    setTokenInput(getToken());
    setGistIdState(getGistId());
    setJoinId('');
    setMessage(null);
    setRepoMessage(null);
    setExportAllCustom(false);
    setBusy(false);
    const aiConfig = readAiConfig();
    setAiClientId(aiConfig.clientId);
    setAiProjectId(aiConfig.projectId);
    setAiSignedIn(hasFreshToken());
    setAiMinutes(minutesLeft());
    setAiMessage(null);
    setAiBusy(false);
  }, [open]);

  if (!open) return null;

  const handleConnect = async () => {
    setBusy(true);
    setMessage(null);
    const result = await onConnect(token.trim(), cloudConnected ? '' : joinId.trim());
    setBusy(false);
    setMessage({ text: result.message, isError: !result.ok });
    setGistIdState(getGistId());
  };

  const handleDisconnect = () => {
    onDisconnect();
    setGistIdState('');
    setMessage({ text: 'Odłączono. Lista dalej zapisuje się w tej przeglądarce.', isError: false });
  };

  /* ---------- Obrazki AI ---------- */

  const handleSaveAi = () => {
    saveAiConfig({ clientId: aiClientId.trim(), projectId: aiProjectId.trim() });
    setAiMessage({ text: 'Zapisano ✅ — teraz kliknij „Zaloguj przez Google”.', isError: false });
  };

  const handleAiSignIn = async () => {
    if (aiBusy) return;
    setAiBusy(true);
    setAiMessage(null);
    try {
      await signInWithGoogle();
      setAiSignedIn(true);
      setAiMinutes(minutesLeft());
      setAiMessage({ text: 'Zalogowano ✅ — token trzymamy tylko w pamięci przeglądarki.', isError: false });
    } catch (e) {
      setAiMessage({
        text: 'Logowanie nie udało się: ' + (e instanceof Error ? e.message : String(e)),
        isError: true,
      });
    } finally {
      setAiBusy(false);
    }
  };

  const handleAiSignOut = () => {
    signOutFromGoogle();
    setAiSignedIn(false);
    setAiMinutes(0);
    setAiMessage({ text: 'Wylogowano i cofnięto zgodę — token usunięty z pamięci.', isError: false });
  };

  const handleCopyGistId = () => {
    void navigator.clipboard.writeText(gistId).then(() => {
      setMessage({ text: 'Skopiowano ID chmurki 📋', isError: false });
    });
  };

  const handleResetToDefaults = async () => {
    const confirmed = window.confirm(
      cloudConnected
        ? 'Czy na pewno chcesz przywrócić katalog domyślny do czystej wersji?\n\nSpowoduje to zresetowanie listy fabrycznej (Wyjazd, Lato, Zima, Narty, Rower, Basen, Wycieczka szkolna, Spacer) i odznaczenie spakowania.\n\nTwoje własne dodane rzeczy oraz zapisane szablony wyjazdów ZOSTANĄ ZACHOWANE. Dotychczasowe wersje w historii chmury również pozostaną.'
        : 'Czy na pewno chcesz przywrócić katalog domyślny do czystej wersji?\n\nTwoje własne dodane rzeczy oraz zapisane szablony wyjazdów ZOSTANĄ ZACHOWANE.',
    );
    if (!confirmed) return;

    setResetBusy(true);
    setMessage(null);
    try {
      await onResetToDefaults();
      setMessage({
        text: cloudConnected
          ? 'Zresetowano listę do nowej czystej wersji i zaktualizowano chmurę! 🎉'
          : 'Zresetowano listę do nowej czystej wersji! 🎉',
        isError: false,
      });
    } catch (e) {
      setMessage({
        text: 'Błąd podczas resetowania: ' + (e instanceof Error ? e.message : String(e)),
        isError: true,
      });
    } finally {
      setResetBusy(false);
    }
  };

  const handleDeleteCloud = async () => {
    const confirmed = window.confirm(
      'UWAGA: Czy na pewno chcesz całkowicie skasować swoją kopię w chmurze z konta GitHub?\n\nChmurka (Gist) zostanie trwale usunięta z Twojego konta GitHub, a aplikacja zostanie rozłączona. Rzeczy zapisane lokalnie w tej przeglądarce NIE zostaną usunięte.',
    );
    if (!confirmed) return;

    setDeleteBusy(true);
    setMessage(null);
    try {
      await onDeleteCloud();
      setGistIdState('');
      setMessage({
        text: 'Chmurka została trwale usunięta z GitHub. Aplikacja działa teraz w trybie lokalnym. 🗑️',
        isError: false,
      });
    } catch (e) {
      setMessage({
        text: 'Nie udało się usunąć chmurki: ' + (e instanceof Error ? e.message : String(e)),
        isError: true,
      });
    } finally {
      setDeleteBusy(false);
    }
  };

  const pendingRepoItems = customItems.filter((item) => !REPO_CUSTOM_ITEM_IDS.has(item.id));
  const repoExportItems = exportAllCustom ? customItems : pendingRepoItems;

  const handleOpenRepoIssue = async () => {
    if (repoExportItems.length === 0) {
      setRepoMessage({
        text: 'Wszystkie własne rzeczy są już zapisane w repozytorium (zaznacz „Wszystkie własne”, jeśli chcesz zaktualizować istniejące).',
        isError: false,
      });
      return;
    }

    const result = buildCustomItemsIssueExport(repoExportItems);

    if (result.needsClipboardPaste) {
      try {
        await navigator.clipboard.writeText(result.json);
        setRepoMessage({
          text:
            result.inlineImageCount > 0
              ? 'Skopiowano JSON ze zdjęciami do schowka! W otwartym Issue wklej go w miejsce `[]` (Ctrl+V / Cmd+V) i kliknij Create — GitHub Action zapisze też obrazki w `public/items/`.'
              : 'Skopiowano JSON do schowka (lista była za duża na URL). W otwartym Issue wklej go w miejsce `[]` (Ctrl+V / Cmd+V) i kliknij Create.',
          isError: false,
        });
      } catch {
        setRepoMessage({
          text: 'Nie udało się automatycznie skopiować — kliknij „Kopiuj JSON” i wklej go do otwartego Issue.',
          isError: true,
        });
      }
    } else {
      setRepoMessage({
        text: 'Otwarto gotowe Issue na GitHubie — zaloguj się (jeśli trzeba) i kliknij Create. GitHub Action dopisze rzeczy do `src/data/customItems.json` i przebuduje stronę.',
        isError: false,
      });
    }

    window.open(result.url, '_blank', 'noopener,noreferrer');
  };

  const handleCopyCustomItemsJson = async () => {
    if (repoExportItems.length === 0) return;
    const json = formatCustomItemsJson(repoExportItems);
    try {
      await navigator.clipboard.writeText(json);
      setRepoMessage({ text: `Skopiowano JSON (${repoExportItems.length} rzeczy) 📋`, isError: false });
    } catch {
      setRepoMessage({ text: 'Nie udało się skopiować do schowka — użyj „Pobierz JSON”.', isError: true });
    }
  };

  const handleDownloadCustomItemsJson = () => {
    if (repoExportItems.length === 0) return;
    const json = formatCustomItemsJson(repoExportItems);
    const blob = new Blob([json + '\n'], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'customItems.json';
    a.click();
    URL.revokeObjectURL(a.href);
    setRepoMessage({ text: 'Pobrano plik customItems.json ⬇️', isError: false });
  };

  const handleExport = () => {
    const payload = {
      app: 'Mój Plecaczek',
      exportedAt: new Date().toISOString(),
      items,
      customItems,
      trips,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'moj-plecaczek-kopia.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result)) as Partial<ImportPayload>;
        if (!Array.isArray(data.items)) throw new Error('zły format pliku');
        onImport({
          items: data.items,
          customItems: Array.isArray(data.customItems) ? data.customItems : undefined,
          trips: Array.isArray(data.trips) ? data.trips : undefined,
        });
        onClose();
      } catch (err) {
        setMessage({
          text: 'Nie udało się wczytać pliku: ' + (err instanceof Error ? err.message : String(err)),
          isError: true,
        });
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 no-print">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-xl font-bold text-slate-800">☁️ Pamięć i chmura</h3>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center"
          >
            <IconClose className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-indigo-50 border border-indigo-100 rounded-2xl p-3 mb-4 text-xs text-indigo-800 leading-relaxed">
          Lista zapisuje się sama w tej przeglądarce. Po wklejeniu <b>tokenu GitHub</b> aplikacja{' '}
          <b>sama znajdzie albo utworzy</b> Waszą chmurkę (tajny GitHub Gist) — lista, własne rzeczy i{' '}
          <b>szablony wyjazdów</b> będą takie same na telefonie i komputerze, a w zakładce{' '}
          <b>Historia</b> przywrócisz każdą starszą wersję. Na drugim urządzeniu wystarczy wkleić{' '}
          <b>ten sam token</b>.
          <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-bold">
            <span className="px-2 py-0.5 rounded-lg bg-white/80 border border-indigo-200">
              ✨ Własne rzeczy: {customItems.length}
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-white/80 border border-indigo-200">
              🗺️ Szablony wyjazdów: {trips.length}
            </span>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Token GitHub (PAT)</label>
            <input
              type="password"
              value={token}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="ghp_... albo github_pat_..."
              autoComplete="off"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none text-slate-800 text-sm font-mono"
            />
            <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
              Token zostaje tylko w tej przeglądarce – nie trafia do kodu strony. Utworzysz go tu:{' '}
              <a
                href="https://github.com/settings/tokens/new"
                target="_blank"
                rel="noreferrer"
                className="text-indigo-600 underline"
              >
                github.com/settings/tokens/new
              </a>{' '}
              (token typu <b>classic</b>, zaznacz tylko uprawnienie <b>gist</b>).
            </p>
          </div>

          {gistId && (
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Twoja chmurka (ID)</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={gistId}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-500 text-xs font-mono"
                />
                <button
                  onClick={handleCopyGistId}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold rounded-xl transition"
                >
                  Kopiuj
                </button>
              </div>
            </div>
          )}

          {!cloudConnected && (
            <details className="text-xs text-slate-500">
              <summary className="cursor-pointer font-semibold hover:text-slate-700">
                Zaawansowane: mam ID chmurki z innego konta
              </summary>
              <input
                type="text"
                value={joinId}
                onChange={(e) => setJoinId(e.target.value)}
                placeholder="ID chmurki (zwykle zostaw puste)"
                autoComplete="off"
                className="mt-2 w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none text-slate-800 text-sm font-mono"
              />
            </details>
          )}

          {message && (
            <p className={`text-sm font-semibold ${message.isError ? 'text-rose-600' : 'text-emerald-600'}`}>
              {message.text}
            </p>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              onClick={() => void handleConnect()}
              disabled={busy}
              className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold rounded-xl text-sm shadow-md transition"
            >
              {busy ? '⏳ Łączenie…' : '☁️ Połącz chmurkę'}
            </button>
            <button
              onClick={handleDisconnect}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition"
            >
              Odłącz chmurę
            </button>
          </div>

          {/* Sekcja: Zapis własnych rzeczy do repozytorium GitHub (bez tokenu) */}
          <div className="border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-xs font-bold uppercase text-slate-500">
                🐙 Zapis w repozytorium GitHub (bez tokenu)
              </label>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                nowe: {pendingRepoItems.length}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mb-3 leading-relaxed">
              Otwiera gotowe <b>GitHub Issue</b> na Twoim koncie (bez zapisywania żadnego tokenu w przeglądarce). Jeśli
              ustawisz sekret <code className="text-[10px] bg-slate-100 px-1 rounded">GEMINI_API_KEY</code> w repozytorium,
              workflow najpierw <b>pokaże podgląd grafiki AI w komentarzu Issue</b> — po wpisaniu <b>/ok</b> dopisze rzecz
              do <code className="text-[10px] bg-slate-100 px-1 rounded">src/data/customItems.json</code> (a obrazek do{' '}
              <code className="text-[10px] bg-slate-100 px-1 rounded">public/items/</code>) i przebuduje GitHub Pages.
              Inny komentarz wygeneruje nową wersję z Twoimi uwagami.
            </p>

            {customItems.length > 0 && pendingRepoItems.length !== customItems.length && (
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 mb-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={exportAllCustom}
                  onChange={(e) => setExportAllCustom(e.target.checked)}
                  className="w-4 h-4 rounded accent-indigo-600"
                />
                <span>Uwzględnij wszystkie własne ({customItems.length}) zamiast tylko nowych ({pendingRepoItems.length})</span>
              </label>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleOpenRepoIssue()}
                disabled={repoExportItems.length === 0}
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-900 disabled:opacity-40 text-white font-semibold rounded-xl text-xs shadow-sm transition cursor-pointer"
              >
                🐙 Wyślij do GitHub przez Issue ({repoExportItems.length})
              </button>
              <button
                type="button"
                onClick={() => void handleCopyCustomItemsJson()}
                disabled={repoExportItems.length === 0}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 font-semibold rounded-xl text-xs transition cursor-pointer"
              >
                📋 Kopiuj JSON
              </button>
              <button
                type="button"
                onClick={handleDownloadCustomItemsJson}
                disabled={repoExportItems.length === 0}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 font-semibold rounded-xl text-xs transition cursor-pointer"
              >
                ⬇️ Pobierz JSON
              </button>
            </div>

            {repoMessage && (
              <p className={`text-xs font-semibold mt-2 leading-relaxed ${repoMessage.isError ? 'text-rose-600' : 'text-emerald-700'}`}>
                {repoMessage.text}
              </p>
            )}

            <p className="text-[10px] text-slate-400 mt-2">
              Plik docelowy:{' '}
              <a
                href={`${GITHUB_REPO_URL}/blob/main/src/data/customItems.json`}
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-slate-600"
              >
                src/data/customItems.json
              </a>
            </p>
          </div>

          {/* Sekcja: Reset i czysta wersja */}
          <div className="border-t border-slate-100 pt-4">
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
              Reset i czysta wersja
            </label>
            <p className="text-[11px] text-slate-400 mb-3 leading-relaxed">
              Przydatne, gdy chcesz zacząć od zera z nowym układem 8 kategorii i zresetować katalog domyślny.{' '}
              <b>Własne dodane rzeczy i szablony wyjazdów zostają zachowane.</b>
            </p>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => void handleResetToDefaults()}
                disabled={resetBusy || busy || deleteBusy}
                className="w-full px-4 py-2.5 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 font-semibold rounded-xl text-sm transition flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
              >
                <span>{resetBusy ? '⏳ Resetowanie…' : '🔄'}</span>
                <span>
                  {cloudConnected
                    ? 'Zresetuj chmurę i pamięć do czystej wersji domyślnej'
                    : 'Zresetuj listę do czystej wersji domyślnej'}
                </span>
              </button>

              {cloudConnected && (
                <button
                  type="button"
                  onClick={() => void handleDeleteCloud()}
                  disabled={deleteBusy || busy || resetBusy}
                  className="w-full px-4 py-2 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-semibold rounded-xl text-xs transition flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <span>{deleteBusy ? '⏳ Usuwanie…' : '🗑️'}</span>
                  <span>Skasuj zapisaną kopię w chmurze (usuń Gist z GitHub)</span>
                </button>
              )}
            </div>
          </div>

          {/* Obrazki AI — na razie wyłączone: flaga AI_FEATURE_ENABLED w src/lib/ai/config.ts */}
          {AI_FEATURE_ENABLED && (
          <div className="border-t border-slate-100 pt-4">
            <label className="block text-xs font-bold uppercase text-slate-500 mb-2">✨ Obrazki AI (Google Gemini)</label>
            <div className="bg-fuchsia-50 border border-fuchsia-100 rounded-2xl p-3 mb-3 text-xs text-fuchsia-800 leading-relaxed">
              Przy dodawaniu rzeczy Gemini może sam narysować obrazek. Logujesz się{' '}
              <b>przez Google (OAuth)</b> — <b>bez żadnego klucza API</b>. Token dostępu trzymamy{' '}
              <b>tylko w pamięci</b> strony (wygasa po ~1 h) i nic nie zapisujemy. Client ID i ID
              projektu to wartości publiczne, nie sekrety.
            </div>
            <div className="space-y-2">
              <input
                type="text"
                value={aiClientId}
                onChange={(e) => setAiClientId(e.target.value)}
                placeholder="Client ID OAuth (…apps.googleusercontent.com)"
                autoComplete="off"
                spellCheck={false}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none text-slate-800 text-sm font-mono"
              />
              <input
                type="text"
                value={aiProjectId}
                onChange={(e) => setAiProjectId(e.target.value)}
                placeholder="ID projektu Google Cloud (opcjonalnie)"
                autoComplete="off"
                spellCheck={false}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none text-slate-800 text-sm font-mono"
              />
            </div>
            <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
              Skąd wziąć te dwie wartości — instrukcja krok po kroku w README („Obrazki AI”). W
              skrócie:{' '}
              <a
                href="https://console.cloud.google.com/"
                target="_blank"
                rel="noreferrer"
                className="text-indigo-600 underline"
              >
                console.cloud.google.com
              </a>{' '}
              → włącz <b>Generative Language API</b> → utwórz <b>OAuth client ID</b> (typ Web
              application, origin tej strony) → wklej powyżej.
            </p>
            {aiMessage && (
              <p className={`text-sm font-semibold mt-2 ${aiMessage.isError ? 'text-rose-600' : 'text-emerald-600'}`}>
                {aiMessage.text}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <button
                onClick={handleSaveAi}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition"
              >
                💾 Zapisz konfigurację
              </button>
              <button
                onClick={() => void handleAiSignIn()}
                disabled={aiBusy || (!aiClientId.trim() && !isAiConfigured())}
                className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold rounded-xl text-sm shadow-md transition"
              >
                {aiBusy ? '⏳ Loguję…' : '🔐 Zaloguj przez Google'}
              </button>
              {aiSignedIn && (
                <>
                  <span className="text-xs font-bold text-emerald-600">
                    ✅ Zalogowano (token jeszcze ~{aiMinutes} min)
                  </span>
                  <button
                    onClick={handleAiSignOut}
                    className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition"
                  >
                    Wyloguj i cofnij zgodę
                  </button>
                </>
              )}
            </div>
          </div>
          )}

          <div className="border-t border-slate-100 pt-4">
            <label className="block text-xs font-bold uppercase text-slate-500 mb-2">Kopia zapasowa na dysku</label>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleExport}
                className="px-4 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 font-semibold rounded-xl text-sm transition"
              >
                ⬇️ Pobierz kopię
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition"
              >
                ⬆️ Wczytaj kopię
              </button>
              <input ref={fileInputRef} type="file" accept="application/json" className="hidden" onChange={handleImportFile} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
