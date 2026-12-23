import { useEffect, useMemo, useRef, useState } from 'react';
import type { ConnectResult, PackingItem, TripPreset } from '../types';
import { CATEGORIES } from '../data/categories';
import { REPO_CUSTOM_ITEM_IDS, REPO_CUSTOM_ITEMS } from '../data/defaultItems';
import { personById } from '../data/persons';
import { SVG_DRAWINGS } from '../data/svgDrawings';
import { getGistId, getToken } from '../lib/gist';
import {
  buildCustomItemsIssueExport,
  formatCustomItemsJson,
  GITHUB_REPO_URL,
} from '../lib/githubRepo';
import { getItemImageUrl } from '../lib/imageUrl';
import { loadStoredCustomItems, storeCustomItems } from '../lib/storage';
import { AI_FEATURE_ENABLED, isAiConfigured, readAiConfig, saveAiConfig } from '../lib/ai/config';
import { hasFreshToken, minutesLeft, signInWithGoogle, signOutFromGoogle } from '../lib/ai/googleOAuth';

export interface ImportPayload {
  items: PackingItem[];
  customItems?: PackingItem[];
  trips?: TripPreset[];
}

interface AdminPanelProps {
  cloudConnected: boolean;
  items: PackingItem[];
  customItems: PackingItem[];
  trips: TripPreset[];
  onClose: () => void;
  onDeleteItem: (id: string) => void;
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

type AdminTab = 'repo' | 'cloud' | 'custom';
type CustomFilter = 'all' | 'local' | 'repo';

interface CustomEntry {
  item: PackingItem;
  inLocalStorage: boolean;
  inState: boolean;
  inRepo: boolean;
}

const CATEGORY_BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));

export function AdminPanel({
  cloudConnected,
  items,
  customItems,
  trips,
  onClose,
  onDeleteItem,
  onConnect,
  onDisconnect,
  onImport,
  onResetToDefaults,
  onDeleteCloud,
}: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('repo');
  const [customFilter, setCustomFilter] = useState<CustomFilter>('all');
  const [customSearch, setCustomSearch] = useState('');
  const [customMessage, setCustomMessage] = useState<Message | null>(null);
  const [localSnapshot, setLocalSnapshot] = useState<PackingItem[]>(() => loadStoredCustomItems());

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
    setTokenInput(getToken());
    setGistIdState(getGistId());
    setJoinId('');
    setMessage(null);
    setRepoMessage(null);
    setCustomMessage(null);
    setExportAllCustom(false);
    setBusy(false);
    setLocalSnapshot(loadStoredCustomItems());
    const aiConfig = readAiConfig();
    setAiClientId(aiConfig.clientId);
    setAiProjectId(aiConfig.projectId);
    setAiSignedIn(hasFreshToken());
    setAiMinutes(minutesLeft());
    setAiMessage(null);
    setAiBusy(false);
  }, []);

  // Odświeżaj snapshot z localStorage przy każdej zmianie customItems/items
  useEffect(() => {
    setLocalSnapshot(loadStoredCustomItems());
  }, [customItems, items]);

  // Łączna lista wszystkich własnych rzeczy: state + localStorage + repozytorium
  const allCustomEntries = useMemo<CustomEntry[]>(() => {
    const localIds = new Set(localSnapshot.map((i) => i.id));
    const stateIds = new Set([
      ...customItems.map((i) => i.id),
      ...items.filter((i) => i.isCustom).map((i) => i.id),
    ]);
    const byId = new Map<string, PackingItem>();

    for (const item of REPO_CUSTOM_ITEMS) byId.set(item.id, item);
    for (const item of localSnapshot) byId.set(item.id, item);
    for (const item of items) {
      if (item.isCustom) byId.set(item.id, item);
    }
    for (const item of customItems) byId.set(item.id, item);

    return [...byId.values()]
      .sort((a, b) => a.name.localeCompare(b.name, 'pl'))
      .map((item) => ({
        item,
        inLocalStorage: localIds.has(item.id),
        inState: stateIds.has(item.id),
        inRepo: REPO_CUSTOM_ITEM_IDS.has(item.id),
      }));
  }, [localSnapshot, customItems, items]);

  const localOnlyEntries = useMemo(
    () => allCustomEntries.filter((e) => !e.inRepo),
    [allCustomEntries],
  );
  const repoEntries = useMemo(
    () => allCustomEntries.filter((e) => e.inRepo),
    [allCustomEntries],
  );

  const filteredCustomEntries = useMemo(() => {
    const normalize = (value: string) =>
      value
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/ł/g, 'l');
    const q = normalize(customSearch.trim());
    return allCustomEntries.filter((entry) => {
      if (customFilter === 'local' && entry.inRepo) return false;
      if (customFilter === 'repo' && !entry.inRepo) return false;
      if (!q) return true;
      return (
        normalize(entry.item.name).includes(q) ||
        normalize(entry.item.id).includes(q) ||
        normalize(personById(entry.item.personId)?.name ?? '').includes(q)
      );
    });
  }, [allCustomEntries, customFilter, customSearch]);

  const pendingRepoItems = customItems.filter((item) => !REPO_CUSTOM_ITEM_IDS.has(item.id));
  const repoExportItems = exportAllCustom ? customItems : pendingRepoItems;

  const handleDeleteCustomEntry = (entry: CustomEntry) => {
    const extraNote = entry.inRepo
      ? '\n\nTa rzecz jest zapisana także w repozytorium (src/data/customItems.json) — usunięcie tutaj skasuje ją z tej przeglądarki i chmury, ale może wrócić po resecie, dopóki nie zostanie usunięta z repo.'
      : '';
    const confirmed = window.confirm(
      `Usunąć własną rzecz „${entry.item.name}” (${entry.item.id}) z pamięci lokalnej${cloudConnected ? ' i chmury' : ''}?${extraNote}`,
    );
    if (!confirmed) return;

    onDeleteItem(entry.item.id);
    const updatedLocal = loadStoredCustomItems().filter((i) => i.id !== entry.item.id);
    storeCustomItems(updatedLocal);
    setLocalSnapshot(updatedLocal);
    setCustomMessage({
      text: `Usunięto „${entry.item.name}” z localStorage${cloudConnected ? ' i chmury' : ''}. 🗑️`,
      isError: false,
    });
  };

  const handleRefreshLocal = () => {
    setLocalSnapshot(loadStoredCustomItems());
    setCustomMessage({ text: 'Odświeżono listę z localStorage.', isError: false });
  };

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
      setLocalSnapshot(loadStoredCustomItems());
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
              ? 'Skopiowano JSON ze zdjęciami do schowka! W otwartym Issue wklej go w miejsce `[]` (Ctrl+V / Cmd+V) i kliknij Create — workflow pokaże podgląd do akceptacji (`/ok`).'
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
        text: 'Otwarto gotowe Issue na GitHubie — kliknij Create. Workflow zawsze najpierw pokaże podgląd w komentarzu i poczeka na `/ok` przed zapisem w `main`.',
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

  const tabs: { id: AdminTab; label: string; badge?: number }[] = [
    { id: 'repo', label: '🐙 GitHub i kopia', badge: pendingRepoItems.length || undefined },
    { id: 'cloud', label: '☁️ Chmura (Gist)' },
    { id: 'custom', label: '📦 Własne rzeczy', badge: allCustomEntries.length },
  ];

  return (
    <main className="max-w-6xl mx-auto px-4 mt-6 pb-16 space-y-5 no-print">
      {/* Górny pasek panelu admina */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm rounded-xl transition cursor-pointer"
          >
            ← Wróć do listy
          </button>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-800 leading-tight">
              🛠️ Panel admina
            </h2>
            <p className="text-xs text-slate-500">
              Pamięć lokalna, chmura Gist, własne rzeczy i eksport do GitHub
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`px-3 py-1.5 rounded-full text-xs font-bold border ${
              cloudConnected
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-slate-100 text-slate-600 border-slate-200'
            }`}
          >
            {cloudConnected ? '🟢 Chmura połączona' : '⚪ Tryb lokalny'}
          </span>
        </div>
      </div>

      {/* Statystyki */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <div className="text-[11px] font-bold uppercase text-slate-400">Wszystkie rzeczy</div>
          <div className="text-2xl font-black text-slate-800 mt-1">{items.length}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <div className="text-[11px] font-bold uppercase text-slate-400">Własne (razem)</div>
          <div className="text-2xl font-black text-indigo-600 mt-1">{allCustomEntries.length}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <div className="text-[11px] font-bold uppercase text-slate-400">Tylko lokalnie / nowe</div>
          <div className={`text-2xl font-black mt-1 ${localOnlyEntries.length > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
            {localOnlyEntries.length}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <div className="text-[11px] font-bold uppercase text-slate-400">Szablony wyjazdów</div>
          <div className="text-2xl font-black text-slate-800 mt-1">{trips.length}</div>
        </div>
      </div>

      {/* Zakładki */}
      <div className="flex flex-wrap gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-2xs">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`flex-1 min-w-[140px] px-4 py-2.5 rounded-xl text-sm font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === tab.id
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[11px] font-black leading-none ${
                  activeTab === tab.id ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {tab.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* TAB 1: Własne rzeczy (localStorage + stan + repo) */}
      {activeTab === 'custom' && (
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-slate-800">Własne rzeczy (Custom items)</h3>
              <p className="text-xs text-slate-500">
                Lista obejmuje rzeczy z <code>localStorage</code>, bieżącego stanu aplikacji oraz repozytorium{' '}
                <code>src/data/customItems.json</code>.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRefreshLocal}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition cursor-pointer"
            >
              🔄 Odśwież z localStorage
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={customSearch}
              onChange={(e) => setCustomSearch(e.target.value)}
              placeholder="🔍 Szukaj po nazwie, ID lub osobie..."
              className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
            />
            <div className="flex gap-1 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setCustomFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  customFilter === 'all' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                }`}
              >
                Wszystkie ({allCustomEntries.length})
              </button>
              <button
                type="button"
                onClick={() => setCustomFilter('local')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  customFilter === 'local' ? 'bg-white text-amber-700 shadow-2xs' : 'text-slate-600'
                }`}
              >
                Tylko lokalnie ({localOnlyEntries.length})
              </button>
              <button
                type="button"
                onClick={() => setCustomFilter('repo')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  customFilter === 'repo' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600'
                }`}
              >
                W repo ({repoEntries.length})
              </button>
            </div>
          </div>

          {customMessage && (
            <p className={`text-sm font-semibold ${customMessage.isError ? 'text-rose-600' : 'text-emerald-600'}`}>
              {customMessage.text}
            </p>
          )}

          {filteredCustomEntries.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
              Brak własnych rzeczy spełniających wybrane filtry.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
              {filteredCustomEntries.map((entry) => {
                const { item } = entry;
                const owner = personById(item.personId);
                return (
                  <div
                    key={item.id}
                    className="p-3.5 sm:p-4 bg-white hover:bg-slate-50/70 transition flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center p-1 shrink-0 overflow-hidden">
                        {item.aiImage ? (
                          <img
                            src={getItemImageUrl(item.aiImage)}
                            alt={item.name}
                            className="w-full h-full object-contain"
                          />
                        ) : item.svgKey && SVG_DRAWINGS[item.svgKey] ? (
                          <div
                            className="w-full h-full"
                            dangerouslySetInnerHTML={{ __html: SVG_DRAWINGS[item.svgKey] }}
                          />
                        ) : (
                          <span className="text-2xl select-none">{item.emoji || '📦'}</span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-800 truncate">{item.name}</span>
                          {owner && (
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${owner.color}`}>
                              {owner.icon} {owner.name}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono truncate mt-0.5">
                          {item.id}
                        </div>
                        <div className="flex flex-wrap gap-1.5 mt-1.5">
                          {entry.inLocalStorage && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
                              localStorage
                            </span>
                          )}
                          {cloudConnected && entry.inState && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                              chmura
                            </span>
                          )}
                          {entry.inRepo ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              w repo
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              tylko lokalnie (nie ma w repo)
                            </span>
                          )}
                          {item.categoryIds.map((catId) => {
                            const cat = CATEGORY_BY_ID.get(catId);
                            return (
                              <span
                                key={catId}
                                className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600"
                              >
                                {cat ? `${cat.icon} ${cat.name}` : catId}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteCustomEntry(entry)}
                      className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition shrink-0 cursor-pointer"
                    >
                      🗑️ Usuń
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: Chmura (GitHub Gist) */}
      {activeTab === 'cloud' && (
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="bg-indigo-50 border border-indigo-100 rounded-2xl p-4 text-xs text-indigo-800 leading-relaxed">
            Lista zapisuje się sama w tej przeglądarce. Po wklejeniu <b>tokenu GitHub</b> aplikacja{' '}
            <b>sama znajdzie albo utworzy</b> Waszą chmurkę (tajny GitHub Gist) — lista, własne rzeczy i{' '}
            <b>szablony wyjazdów</b> będą takie same na telefonie i komputerze, a w zakładce{' '}
            <b>Historia</b> przywrócisz każdą starszą wersję. Na drugim urządzeniu wystarczy wkleić{' '}
            <b>ten sam token</b>.
          </div>

          <div className="max-w-xl space-y-4">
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
                    type="button"
                    onClick={handleCopyGistId}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold rounded-xl transition cursor-pointer"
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
                type="button"
                onClick={() => void handleConnect()}
                disabled={busy}
                className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold rounded-xl text-sm shadow-md transition cursor-pointer"
              >
                {busy ? '⏳ Łączenie…' : '☁️ Połącz chmurkę'}
              </button>
              <button
                type="button"
                onClick={handleDisconnect}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition cursor-pointer"
              >
                Odłącz chmurę
              </button>
            </div>
          </div>
        </section>
      )}

      {/* TAB 3: GitHub Issue, kopia zapasowa i reset */}
      {activeTab === 'repo' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Zapis do repozytorium GitHub */}
          <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-800">
                🐙 Zapis w repozytorium GitHub (bez tokenu)
              </h3>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                nowe: {pendingRepoItems.length}
              </span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Otwiera gotowe <b>GitHub Issue</b> na Twoim koncie (bez tokenu w przeglądarce). Workflow{' '}
              <b>zawsze najpierw pokazuje podgląd w komentarzu</b> (z wygenerowaną grafiką AI, jeśli ustawiony jest{' '}
              <code className="text-[10px] bg-slate-100 px-1 rounded">GEMINI_API_KEY</code>) i dopiero po wpisaniu{' '}
              <b>/ok</b> zapisuje rzeczy do <code className="text-[10px] bg-slate-100 px-1 rounded">src/data/customItems.json</code>{' '}
              oraz przebudowuje GitHub Pages.
            </p>

            {customItems.length > 0 && pendingRepoItems.length !== customItems.length && (
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={exportAllCustom}
                  onChange={(e) => setExportAllCustom(e.target.checked)}
                  className="w-4 h-4 rounded accent-indigo-600"
                />
                <span>Uwzględnij wszystkie własne ({customItems.length}) zamiast tylko nowych ({pendingRepoItems.length})</span>
              </label>
            )}

            {repoExportItems.length > 0 && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-600">
                <div className="font-bold text-slate-700 mb-1">Do wysłania ({repoExportItems.length}):</div>
                <ul className="list-disc list-inside space-y-0.5">
                  {repoExportItems.map((i) => (
                    <li key={i.id}>
                      {i.name} <span className="text-[10px] text-slate-400 font-mono">({i.id})</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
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
              <p className={`text-xs font-semibold leading-relaxed ${repoMessage.isError ? 'text-rose-600' : 'text-emerald-700'}`}>
                {repoMessage.text}
              </p>
            )}

            <p className="text-[10px] text-slate-400">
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
          </section>

          <div className="space-y-4">
            {/* Kopia zapasowa */}
            <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-3">
              <h3 className="text-base font-bold text-slate-800">Kopia zapasowa na dysku</h3>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleExport}
                  className="px-4 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 font-semibold rounded-xl text-sm transition cursor-pointer"
                >
                  ⬇️ Pobierz kopię
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition cursor-pointer"
                >
                  ⬆️ Wczytaj kopię
                </button>
                <input ref={fileInputRef} type="file" accept="application/json" className="hidden" onChange={handleImportFile} />
              </div>
            </section>

            {/* Reset i czysta wersja */}
            <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-3">
              <h3 className="text-base font-bold text-slate-800">Reset i czysta wersja</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Przydatne, gdy chcesz zacząć od zera z nowym układem 8 kategorii i zresetować katalog domyślny.{' '}
                <b>Własne dodane rzeczy i szablony wyjazdów zostają zachowane.</b>
              </p>

              {message && (
                <p className={`text-sm font-semibold ${message.isError ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {message.text}
                </p>
              )}

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => void handleResetToDefaults()}
                  disabled={resetBusy || busy || deleteBusy}
                  className="w-full px-4 py-2.5 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 font-semibold rounded-xl text-sm transition flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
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
                    className="w-full px-4 py-2 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-semibold rounded-xl text-xs transition flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <span>{deleteBusy ? '⏳ Usuwanie…' : '🗑️'}</span>
                    <span>Skasuj zapisaną kopię w chmurze (usuń Gist z GitHub)</span>
                  </button>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Obrazki AI — na razie wyłączone: flaga AI_FEATURE_ENABLED w src/lib/ai/config.ts */}
      {AI_FEATURE_ENABLED && (
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-3">
          <h3 className="text-base font-bold text-slate-800">✨ Obrazki AI (Google Gemini)</h3>
          <div className="bg-fuchsia-50 border border-fuchsia-100 rounded-2xl p-3 text-xs text-fuchsia-800 leading-relaxed">
            Przy dodawaniu rzeczy Gemini może sam narysować obrazek. Logujesz się{' '}
            <b>przez Google (OAuth)</b> — <b>bez żadnego klucza API</b>. Token dostępu trzymamy{' '}
            <b>tylko w pamięci</b> strony (wygasa po ~1 h) i nic nie zapisujemy. Client ID i ID
            projektu to wartości publiczne, nie sekrety.
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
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
          {aiMessage && (
            <p className={`text-sm font-semibold ${aiMessage.isError ? 'text-rose-600' : 'text-emerald-600'}`}>
              {aiMessage.text}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSaveAi}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition cursor-pointer"
            >
              💾 Zapisz konfigurację
            </button>
            <button
              type="button"
              onClick={() => void handleAiSignIn()}
              disabled={aiBusy || (!aiClientId.trim() && !isAiConfigured())}
              className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold rounded-xl text-sm shadow-md transition cursor-pointer"
            >
              {aiBusy ? '⏳ Loguję…' : '🔐 Zaloguj przez Google'}
            </button>
            {aiSignedIn && (
              <>
                <span className="text-xs font-bold text-emerald-600">
                  ✅ Zalogowano (token jeszcze ~{aiMinutes} min)
                </span>
                <button
                  type="button"
                  onClick={handleAiSignOut}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition cursor-pointer"
                >
                  Wyloguj i cofnij zgodę
                </button>
              </>
            )}
          </div>
        </section>
      )}
    </main>
  );
}
