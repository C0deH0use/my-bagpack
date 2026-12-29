import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  CatalogItem,
  ConnectResult,
  ItemAssignment,
  Person,
  TripPreset,
} from '../domain/entities';
import { DEFAULT_ITEMS } from '../data/defaultItems';
import {
  getColorPresetIdForPerson,
  getFamilyMembers,
  PERSON_COLOR_PRESETS,
} from '../domain/services/personService';
import { resolveVariantForItem } from '../domain/services/graphicService';
import { getGistId, getToken, SCHEMA_VERSION } from '../infra/gistClient';
import {
  buildCreateItemsIssueExport,
  buildDeleteItemsIssueExport,
  buildUpdateItemsIssueExport,
  formatCreateItemsJson,
  formatUpdateItemsJson,
  GITHUB_REPO_URL,
  toRepoCustomItem,
} from '../infra/githubIssueExport';
import { AI_FEATURE_ENABLED, isAiConfigured, readAiConfig, saveAiConfig } from '../lib/ai/config';
import { hasFreshToken, minutesLeft, signInWithGoogle, signOutFromGoogle } from '../lib/ai/googleOAuth';
import { ItemGraphic } from './ItemGraphic';
import { IconEdit, IconTrash } from './icons';

const PERSON_ICONS = ['👨', '👩', '👧', '👶', '🧑', '👵', '👴', '🧒', '🧳', '🐶'];

export interface ImportPayload {
  persons: Person[];
  items: CatalogItem[];
  customItems?: CatalogItem[];
  deletedItemIds?: string[];
  assignments: ItemAssignment[];
  trips?: TripPreset[];
}

interface AdminPanelProps {
  cloudConnected: boolean;
  persons: Person[];
  items: CatalogItem[];
  deletedItemIds: string[];
  assignments: ItemAssignment[];
  trips: TripPreset[];
  onClose: () => void;
  onEditItem: (item: CatalogItem) => void;
  onDeleteItems: (ids: string[]) => void;
  onRestoreLocalItem: (item: CatalogItem) => void;
  onCreatePerson: (input: { name: string; icon: string; colorPresetId: string }) => Person;
  onEditPerson: (id: string, patch: { name: string; icon: string; colorPresetId?: string }) => void;
  onReorderPerson: (id: string, direction: -1 | 1) => void;
  onDeletePerson: (id: string) => void;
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

type AdminTab = 'persons' | 'items' | 'cloud' | 'backup';
type CatalogFilter = 'all' | 'pending' | 'repo';

interface CatalogRepoEntry {
  item: CatalogItem;
  inState: boolean;
  /** true = element istnieje w repozytorium (src/data/items.json) */
  inRepo: boolean;
  modifiedLocally: boolean;
  deletedLocally: boolean;
}

const REPO_BASELINE_BY_ID = new Map(DEFAULT_ITEMS.map((i) => [i.id, i]));

function serializeForCompare(item: CatalogItem): string {
  return JSON.stringify(toRepoCustomItem(item));
}

export function AdminPanel({
  cloudConnected,
  persons,
  items,
  deletedItemIds,
  assignments,
  trips,
  onClose,
  onEditItem,
  onDeleteItems,
  onRestoreLocalItem,
  onCreatePerson,
  onEditPerson,
  onReorderPerson,
  onDeletePerson,
  onConnect,
  onDisconnect,
  onImport,
  onResetToDefaults,
  onDeleteCloud,
}: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('persons');

  // Stan konfiguracji osób
  const [newPersonName, setNewPersonName] = useState('');
  const [newPersonIcon, setNewPersonIcon] = useState('🧑');
  const [newPersonColorId, setNewPersonColorId] = useState(PERSON_COLOR_PRESETS[0].id);
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null);
  const [editPersonName, setEditPersonName] = useState('');
  const [editPersonIcon, setEditPersonIcon] = useState('🧑');
  const [editPersonColorId, setEditPersonColorId] = useState(PERSON_COLOR_PRESETS[0].id);

  // Stan jednolitego katalogu elementów
  const [catalogFilter, setCatalogFilter] = useState<CatalogFilter>('all');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [catalogMessage, setCatalogMessage] = useState<Message | null>(null);

  // Stan chmury i kopii zapasowej
  const [token, setTokenInput] = useState('');
  const [joinId, setJoinId] = useState('');
  const [gistId, setGistIdState] = useState('');
  const [message, setMessage] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    setCatalogMessage(null);
    setBusy(false);
    const aiConfig = readAiConfig();
    setAiClientId(aiConfig.clientId);
    setAiProjectId(aiConfig.projectId);
    setAiSignedIn(hasFreshToken());
    setAiMinutes(minutesLeft());
    setAiMessage(null);
    setAiBusy(false);
  }, []);

  const familyMembers = useMemo(() => getFamilyMembers(persons), [persons]);
  const personByIdMap = useMemo(() => new Map(persons.map((p) => [p.id, p])), [persons]);

  const allCatalogEntries = useMemo<CatalogRepoEntry[]>(() => {
    const stateById = new Map(items.map((i) => [i.id, i]));
    const combinedById = new Map<string, CatalogItem>();

    for (const item of DEFAULT_ITEMS) combinedById.set(item.id, item);
    for (const item of items) combinedById.set(item.id, item);

    return [...combinedById.values()]
      .sort((a, b) => a.name.localeCompare(b.name, 'pl'))
      .map((item) => {
        const baseline = REPO_BASELINE_BY_ID.get(item.id);
        const inState = stateById.has(item.id);
        const inRepo = Boolean(baseline);
        const deletedLocally = inRepo && !inState;
        const modifiedLocally =
          inState &&
          baseline !== undefined &&
          serializeForCompare(item) !== serializeForCompare(baseline);
        return {
          item,
          inState,
          inRepo,
          modifiedLocally,
          deletedLocally,
        };
      });
  }, [items]);

  const pendingEntries = useMemo(
    () => allCatalogEntries.filter((e) => !e.inRepo || e.modifiedLocally || e.deletedLocally),
    [allCatalogEntries],
  );
  const repoEntries = useMemo(
    () => allCatalogEntries.filter((e) => e.inRepo),
    [allCatalogEntries],
  );

  useEffect(() => {
    const existing = new Set(allCatalogEntries.map((e) => e.item.id));
    setSelectedIds((prev) => prev.filter((id) => existing.has(id)));
  }, [allCatalogEntries]);

  const filteredCatalogEntries = useMemo(() => {
    const normalize = (value: string) =>
      value
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/ł/g, 'l');
    const q = normalize(catalogSearch.trim());
    return allCatalogEntries.filter((entry) => {
      if (catalogFilter === 'pending' && entry.inRepo && !entry.modifiedLocally && !entry.deletedLocally) {
        return false;
      }
      if (catalogFilter === 'repo' && !entry.inRepo) return false;
      if (!q) return true;
      return normalize(entry.item.name).includes(q) || normalize(entry.item.id).includes(q);
    });
  }, [allCatalogEntries, catalogFilter, catalogSearch]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedEntries = useMemo(
    () => allCatalogEntries.filter((e) => selectedSet.has(e.item.id)),
    [allCatalogEntries, selectedSet],
  );
  const selectedSavableItems = useMemo(
    () => selectedEntries.filter((e) => e.inState).map((e) => e.item),
    [selectedEntries],
  );
  const selectedLocalEntries = useMemo(
    () => selectedEntries.filter((e) => e.inState),
    [selectedEntries],
  );
  const selectedRepoItems = useMemo(
    () => selectedEntries.filter((e) => e.inRepo).map((e) => e.item),
    [selectedEntries],
  );

  /* ---------- Osoby ---------- */

  const handleAddPerson = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPersonName.trim()) return;
    onCreatePerson({
      name: newPersonName.trim(),
      icon: newPersonIcon,
      colorPresetId: newPersonColorId,
    });
    setNewPersonName('');
  };

  const startEditPerson = (person: Person) => {
    setEditingPersonId(person.id);
    setEditPersonName(person.name);
    setEditPersonIcon(person.icon);
    setEditPersonColorId(getColorPresetIdForPerson(person));
  };

  const saveEditPerson = () => {
    if (!editingPersonId || !editPersonName.trim()) return;
    onEditPerson(editingPersonId, {
      name: editPersonName.trim(),
      icon: editPersonIcon,
      colorPresetId: editPersonColorId,
    });
    setEditingPersonId(null);
  };

  const handleDeletePerson = (person: Person) => {
    const relCount = assignments.filter((a) => a.personId === person.id).length;
    const confirmed = window.confirm(
      `Usunąć osobę „${person.name}”${relCount > 0 ? ` oraz jej ${relCount} przypisań` : ''}?`,
    );
    if (!confirmed) return;
    onDeletePerson(person.id);
    if (editingPersonId === person.id) setEditingPersonId(null);
  };

  /* ---------- Katalog elementów / Issue ---------- */

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleDeleteLocalEntries = (entries: CatalogRepoEntry[]) => {
    const targets = entries.filter((e) => e.inState);
    if (targets.length === 0) return;

    const targetNames =
      targets.length === 1
        ? `„${targets[0].item.name}”`
        : `${targets.length} zaznaczonych elementów`;
    const hasRepoItem = targets.some((e) => e.inRepo);
    const repoHint = hasRepoItem
      ? '\n\nElementy zapisane w repozytorium GitHub nadal tam pozostaną (możesz je przywrócić albo usunąć z GitHub osobnym przyciskiem).'
      : '';
    const confirmed = window.confirm(
      `Usunąć ${targetNames} lokalnie (z tego urządzenia${cloudConnected ? ' i chmury Gist' : ''})?${repoHint}`,
    );
    if (!confirmed) return;

    onDeleteItems(targets.map((e) => e.item.id));
    setCatalogMessage({
      text:
        targets.length === 1
          ? `Usunięto lokalnie „${targets[0].item.name}”. 🗑️`
          : `Usunięto lokalnie ${targets.length} elementów. 🗑️`,
      isError: false,
    });
  };

  const handleRestoreLocal = (entry: CatalogRepoEntry) => {
    onRestoreLocalItem(entry.item);
    setCatalogMessage({
      text: `Przywrócono „${entry.item.name}” do lokalnej listy. ↩️`,
      isError: false,
    });
  };

  const handleOpenAddIssue = async (targetItems: CatalogItem[]) => {
    if (targetItems.length === 0) {
      setCatalogMessage({ text: 'Zaznacz przynajmniej jedną aktywną pozycję.', isError: true });
      return;
    }

    const toCreate = targetItems.filter((item) => !REPO_BASELINE_BY_ID.has(item.id));
    const toUpdate = targetItems.filter((item) => REPO_BASELINE_BY_ID.has(item.id));

    if (toCreate.length > 0 && toUpdate.length > 0) {
      setCatalogMessage({
        text: `Zaznaczono jednocześnie nowe (${toCreate.length}) i istniejące w repozytorium (${toUpdate.length}). Wyślij je osobno.`,
        isError: true,
      });
      return;
    }

    const result =
      toUpdate.length > 0
        ? buildUpdateItemsIssueExport(toUpdate.map((item) => ({ id: item.id, item })))
        : buildCreateItemsIssueExport(toCreate);

    if (result.needsClipboardPaste) {
      try {
        await navigator.clipboard.writeText(result.json);
        setCatalogMessage({
          text: `Skopiowano JSON (${result.operation}) do schowka! Wklej go w otwartym Issue i kliknij Create.`,
          isError: false,
        });
      } catch {
        setCatalogMessage({
          text: 'Kliknij „Kopiuj JSON” i wklej go do otwartego Issue.',
          isError: true,
        });
      }
    } else {
      setCatalogMessage({
        text: `Otwarto GitHub Issue (${result.operation}) — kliknij Create i zatwierdź przyciskiem Approve.`,
        isError: false,
      });
    }

    window.open(result.url, '_blank', 'noopener,noreferrer');
  };

  const handleOpenDeleteIssue = async (targetItems: CatalogItem[]) => {
    if (targetItems.length === 0) return;
    const result = buildDeleteItemsIssueExport(targetItems);
    if (result.needsClipboardPaste) {
      await navigator.clipboard.writeText(result.json).catch(() => {});
    }
    setCatalogMessage({
      text: `Otwarto GitHub Issue DELETE (${targetItems.length} pozycji). Kliknij Create i zatwierdź przyciskiem Approve, aby trwale usunąć z repozytorium.`,
      isError: false,
    });
    window.open(result.url, '_blank', 'noopener,noreferrer');
  };

  const buildSelectedJson = () => {
    const toUpdate = selectedSavableItems.filter((item) => REPO_BASELINE_BY_ID.has(item.id));
    if (toUpdate.length === selectedSavableItems.length && toUpdate.length > 0) {
      return formatUpdateItemsJson(toUpdate.map((item) => ({ id: item.id, item })));
    }
    return formatCreateItemsJson(selectedSavableItems);
  };

  const handleCopyItemsJson = async () => {
    if (selectedSavableItems.length === 0) return;
    try {
      await navigator.clipboard.writeText(buildSelectedJson());
      setCatalogMessage({ text: `Skopiowano JSON (${selectedSavableItems.length}) 📋`, isError: false });
    } catch {
      setCatalogMessage({ text: 'Nie udało się skopiować do schowka.', isError: true });
    }
  };

  const handleDownloadItemsJson = () => {
    if (selectedSavableItems.length === 0) return;
    const blob = new Blob([buildSelectedJson() + '\n'], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'items.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  /* ---------- Chmura i kopia ---------- */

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
    setMessage({ text: 'Odłączono. Lista dalej zapisuje się lokalnie.', isError: false });
  };

  const handleResetToDefaults = async () => {
    const confirmed = window.confirm(
      'Przywrócić katalog elementów z repozytorium (src/data/items.json), osoby startowe i domyślne relacje? Szablony wyjazdów zostaną zachowane.',
    );
    if (!confirmed) return;

    setResetBusy(true);
    setMessage(null);
    try {
      await onResetToDefaults();
      setMessage({ text: 'Zresetowano do czystej wersji domyślnej! 🎉', isError: false });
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
    if (!window.confirm('Czy na pewno trwale skasować chmurkę (Gist) z konta GitHub?')) return;
    setDeleteBusy(true);
    setMessage(null);
    try {
      await onDeleteCloud();
      setGistIdState('');
      setMessage({ text: 'Chmurka została usunięta z GitHub. 🗑️', isError: false });
    } catch (e) {
      setMessage({
        text: 'Nie udało się usunąć chmurki: ' + (e instanceof Error ? e.message : String(e)),
        isError: true,
      });
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleExport = () => {
    const payload = {
      app: 'Mój Plecaczek',
      schema: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      persons,
      items,
      ...(deletedItemIds.length > 0 ? { deletedItemIds } : {}),
      assignments,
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
        const data = JSON.parse(String(reader.result)) as Partial<ImportPayload> & { schema?: number };
        if (data.schema !== SCHEMA_VERSION || !Array.isArray(data.items) || !Array.isArray(data.assignments)) {
          throw new Error(`wymagany plik w formacie schema ${SCHEMA_VERSION}`);
        }
        onImport({
          persons: Array.isArray(data.persons) ? data.persons : persons,
          items: data.items,
          customItems: Array.isArray(data.customItems) ? data.customItems : undefined,
          deletedItemIds: Array.isArray(data.deletedItemIds) ? data.deletedItemIds : undefined,
          assignments: data.assignments,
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
      setAiMessage({ text: 'Zalogowano ✅', isError: false });
    } catch (e) {
      setAiMessage({
        text: 'Logowanie nie udało się: ' + (e instanceof Error ? e.message : String(e)),
        isError: true,
      });
    } finally {
      setAiBusy(false);
    }
  };

  const tabs: { id: AdminTab; label: string; badge?: number }[] = [
    { id: 'persons', label: '👥 Osoby', badge: persons.length },
    { id: 'items', label: '📦 Wszystkie elementy', badge: allCatalogEntries.length },
    { id: 'cloud', label: '☁️ Chmura (Gist)' },
    { id: 'backup', label: '💾 Kopia i reset' },
  ];

  return (
    <main className="max-w-6xl mx-auto px-4 mt-6 pb-16 space-y-5 no-print">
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
              Konfiguracja osób (Gist), wszystkie elementy, chmura i kopia zapasowa
            </p>
          </div>
        </div>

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

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <div className="text-[11px] font-bold uppercase text-slate-400">Elementy w bazie</div>
          <div className="text-2xl font-black text-slate-800 mt-1">{items.length}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <div className="text-[11px] font-bold uppercase text-slate-400">Relacje (osoba × kat.)</div>
          <div className="text-2xl font-black text-indigo-600 mt-1">{assignments.length}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <div className="text-[11px] font-bold uppercase text-slate-400">Osoby</div>
          <div className="text-2xl font-black text-emerald-600 mt-1">{persons.length}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <div className="text-[11px] font-bold uppercase text-slate-400">Szablony wyjazdów</div>
          <div className="text-2xl font-black text-slate-800 mt-1">{trips.length}</div>
        </div>
      </div>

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

      {/* TAB 1: KONFIGURACJA OSÓB (GIST) */}
      {activeTab === 'persons' && (
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-5">
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-slate-800">Osoby i profile pakowania</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Lista osób jest zapisywana w Twojej konfiguracji lokalnej i w GitHub Gist — nie jest na
              stałe zaszyta w kodzie. Możesz dodawać, edytować, zmieniać kolejność oraz usuwać osoby.
            </p>
          </div>

          <form onSubmit={handleAddPerson} className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="text-xs font-bold uppercase text-slate-500">Dodaj nową osobę</div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={newPersonIcon}
                onChange={(e) => setNewPersonIcon(e.target.value)}
                aria-label="Ikona osoby"
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-lg"
              >
                {PERSON_ICONS.map((ic) => (
                  <option key={ic} value={ic}>
                    {ic}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={newPersonName}
                onChange={(e) => setNewPersonName(e.target.value)}
                placeholder="Imię lub nazwa profilu, np. Kuba, Babcia..."
                className="flex-1 min-w-[180px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <div className="flex items-center gap-1.5 px-2">
                {PERSON_COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.label}
                    onClick={() => setNewPersonColorId(preset.id)}
                    className={`w-6 h-6 rounded-full ${preset.dotClass} cursor-pointer transition ${
                      newPersonColorId === preset.id
                        ? 'ring-2 ring-offset-2 ring-indigo-600 scale-110'
                        : 'opacity-65 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-xs transition cursor-pointer"
              >
                + Dodaj osobę
              </button>
            </div>
          </form>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
            {persons.map((person) => {
              const isEditing = editingPersonId === person.id;
              const relCount = assignments.filter((a) => a.personId === person.id).length;
              const memberIdx = familyMembers.findIndex((m) => m.id === person.id);
              const colorPreset = PERSON_COLOR_PRESETS.find((c) => c.color === person.color);

              if (isEditing) {
                return (
                  <div key={person.id} className="p-4 bg-indigo-50/40 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={editPersonIcon}
                        onChange={(e) => setEditPersonIcon(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-lg"
                      >
                        {PERSON_ICONS.map((ic) => (
                          <option key={ic} value={ic}>
                            {ic}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={editPersonName}
                        onChange={(e) => setEditPersonName(e.target.value)}
                        className="flex-1 min-w-[160px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-500 mr-1">Kolor:</span>
                        {PERSON_COLOR_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            title={preset.label}
                            onClick={() => setEditPersonColorId(preset.id)}
                            className={`w-6 h-6 rounded-full ${preset.dotClass} cursor-pointer transition ${
                              editPersonColorId === preset.id
                                ? 'ring-2 ring-offset-2 ring-indigo-600 scale-110'
                                : 'opacity-65 hover:opacity-100'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingPersonId(null)}
                          className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs font-bold cursor-pointer"
                        >
                          Anuluj
                        </button>
                        <button
                          type="button"
                          onClick={saveEditPerson}
                          className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                        >
                          Zapisz
                        </button>
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={person.id}
                  className="p-3.5 sm:p-4 bg-white hover:bg-slate-50/70 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-3 h-3 rounded-full shrink-0 ${
                        colorPreset?.dotClass ?? 'bg-slate-400'
                      }`}
                    />
                    <span className="text-2xl leading-none">{person.icon}</span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-800">{person.name}</span>
                        {person.isShared && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                            Profil wspólny
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-slate-400 font-medium">
                        {relCount} przypisań w kategoriach · id: <code className="font-mono">{person.id}</code>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!person.isShared && (
                      <>
                        <button
                          type="button"
                          disabled={memberIdx <= 0}
                          onClick={() => onReorderPerson(person.id, -1)}
                          title="Przesuń wyżej"
                          className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-30 text-slate-600 text-xs font-bold cursor-pointer"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          disabled={memberIdx === -1 || memberIdx >= familyMembers.length - 1}
                          onClick={() => onReorderPerson(person.id, 1)}
                          title="Przesuń niżej"
                          className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-30 text-slate-600 text-xs font-bold cursor-pointer"
                        >
                          ↓
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => startEditPerson(person)}
                      title="Edytuj osobę"
                      className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-indigo-100 text-slate-600 hover:text-indigo-700 flex items-center justify-center cursor-pointer transition"
                    >
                      <IconEdit className="w-3.5 h-3.5" />
                    </button>
                    {!person.isShared && (
                      <button
                        type="button"
                        onClick={() => handleDeletePerson(person)}
                        title="Usuń osobę"
                        className="w-8 h-8 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center cursor-pointer transition"
                      >
                        <IconTrash className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 2: WSZYSTKIE ELEMENTY (UJEDNOLICONY KATALOG) */}
      {activeTab === 'items' && (
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-slate-800">Wszystkie elementy katalogu</h3>
            <p className="text-xs text-slate-500 leading-relaxed max-w-3xl">
              Jednolita lista wszystkich elementów w aplikacji oraz w repozytorium (
              <a
                href={`${GITHUB_REPO_URL}/blob/main/src/data/items.json`}
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-slate-700"
              >
                src/data/items.json
              </a>
              ). Każdy element ma identyczne akcje — możesz go edytować, usunąć lokalnie albo
              zapisać lub usunąć w GitHubie.
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl px-3.5 py-2.5 text-xs text-slate-600 flex flex-wrap gap-x-5 gap-y-1">
            <span>
              <b>🗑️ Usuń lokalnie</b> — usuwa tylko z Twojej listy (to urządzenie{cloudConnected ? ' i chmura Gist' : ''}).
            </span>
            <span>
              <b>🐙 Usuń z GitHub</b> — otwiera Issue <code className="font-mono">DELETE</code> i po Approve trwale usuwa z <code className="font-mono">src/data/items.json</code>.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={catalogSearch}
              onChange={(e) => setCatalogSearch(e.target.value)}
              placeholder="🔍 Szukaj po nazwie lub ID..."
              className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
            />
            <div className="flex gap-1 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setCatalogFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  catalogFilter === 'all' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                }`}
              >
                Wszystkie ({allCatalogEntries.length})
              </button>
              <button
                type="button"
                onClick={() => setCatalogFilter('pending')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  catalogFilter === 'pending' ? 'bg-white text-amber-700 shadow-2xs' : 'text-slate-600'
                }`}
              >
                Zmiany lokalne ({pendingEntries.length})
              </button>
              <button
                type="button"
                onClick={() => setCatalogFilter('repo')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  catalogFilter === 'repo' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600'
                }`}
              >
                W repozytorium ({repoEntries.length})
              </button>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="font-bold text-slate-700">Zaznaczono: {selectedEntries.length}</span>
              <button
                type="button"
                onClick={() => setSelectedIds(filteredCatalogEntries.map((e) => e.item.id))}
                disabled={filteredCatalogEntries.length === 0}
                className="text-indigo-600 hover:text-indigo-800 disabled:opacity-40 font-bold cursor-pointer"
              >
                Zaznacz widoczne
              </button>
              {pendingEntries.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds(pendingEntries.map((e) => e.item.id))}
                  className="text-amber-700 hover:text-amber-900 font-bold cursor-pointer"
                >
                  Zaznacz zmiany lokalne ({pendingEntries.length})
                </button>
              )}
              {selectedEntries.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-slate-500 hover:text-slate-700 font-bold cursor-pointer"
                >
                  Odznacz
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleOpenAddIssue(selectedSavableItems)}
                disabled={selectedSavableItems.length === 0}
                title="Wyślij nowe lub zmodyfikowane elementy do src/data/items.json"
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 disabled:opacity-40 text-white font-semibold rounded-xl text-xs shadow-sm transition cursor-pointer"
              >
                🐙 Wyślij do GitHub ({selectedSavableItems.length})
              </button>
              <button
                type="button"
                onClick={() => handleDeleteLocalEntries(selectedLocalEntries)}
                disabled={selectedLocalEntries.length === 0}
                title="Usuń zaznaczone elementy tylko z tego urządzenia i chmury Gist"
                className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 border border-rose-200 disabled:opacity-40 text-rose-700 font-semibold rounded-xl text-xs transition cursor-pointer"
              >
                🗑️ Usuń lokalnie ({selectedLocalEntries.length})
              </button>
              <button
                type="button"
                onClick={() => void handleOpenDeleteIssue(selectedRepoItems)}
                disabled={selectedRepoItems.length === 0}
                title="Otwórz GitHub Issue DELETE, aby trwale usunąć zaznaczone elementy z repozytorium"
                className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white font-semibold rounded-xl text-xs shadow-sm transition cursor-pointer"
              >
                🐙 Usuń z GitHub ({selectedRepoItems.length})
              </button>
              <button
                type="button"
                onClick={() => void handleCopyItemsJson()}
                disabled={selectedSavableItems.length === 0}
                className="px-3 py-2 bg-white hover:bg-slate-100 border border-slate-200 disabled:opacity-40 text-slate-700 font-semibold rounded-xl text-xs transition cursor-pointer"
              >
                📋 Kopiuj JSON
              </button>
              <button
                type="button"
                onClick={handleDownloadItemsJson}
                disabled={selectedSavableItems.length === 0}
                className="px-3 py-2 bg-white hover:bg-slate-100 border border-slate-200 disabled:opacity-40 text-slate-700 font-semibold rounded-xl text-xs transition cursor-pointer"
              >
                ⬇️ Pobierz JSON
              </button>
            </div>
          </div>

          {catalogMessage && (
            <p className={`text-sm font-semibold ${catalogMessage.isError ? 'text-rose-600' : 'text-emerald-600'}`}>
              {catalogMessage.text}
            </p>
          )}

          {filteredCatalogEntries.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
              Brak elementów spełniających wybrane filtry.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
              {filteredCatalogEntries.map((entry) => {
                const { item } = entry;
                const defVar = resolveVariantForItem(item);
                const checked = selectedSet.has(item.id);
                const assignedPersonIds = [
                  ...new Set(assignments.filter((a) => a.itemId === item.id).map((a) => a.personId)),
                ];

                return (
                  <div
                    key={item.id}
                    className={`p-3.5 sm:p-4 transition flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 ${
                      checked ? 'bg-indigo-50/40' : entry.deletedLocally ? 'bg-slate-50/80' : 'bg-white hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelected(item.id)}
                        aria-label={`Zaznacz ${item.name}`}
                        className="w-4 h-4 rounded accent-indigo-600 shrink-0 cursor-pointer"
                      />

                      <div className={`w-12 h-12 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center p-1 shrink-0 overflow-hidden ${entry.deletedLocally ? 'opacity-50 grayscale' : ''}`}>
                        <ItemGraphic
                          src={defVar.src}
                          alt={item.name}
                          className="w-full h-full object-contain"
                          emojiClassName="text-2xl select-none"
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`font-bold truncate ${entry.deletedLocally ? 'text-slate-400 line-through' : 'text-slate-800'}`}>
                            {item.name}
                          </span>
                          {item.variants.length > 1 && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                              🎨 {item.variants.length} warianty
                            </span>
                          )}
                          {!entry.inRepo ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                              Nowy (tylko lokalnie)
                            </span>
                          ) : entry.deletedLocally ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-600 border border-slate-300">
                              Usunięty lokalnie
                            </span>
                          ) : entry.modifiedLocally ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-fuchsia-50 text-fuchsia-700 border border-fuchsia-200">
                              Zmieniony lokalnie
                            </span>
                          ) : null}
                        </div>

                        {assignedPersonIds.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {assignedPersonIds.map((pid) => {
                              const p = personByIdMap.get(pid);
                              return p ? (
                                <span
                                  key={pid}
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${p.color}`}
                                >
                                  {p.icon} {p.name}
                                </span>
                              ) : null;
                            })}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {entry.inState ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onEditItem(item)}
                            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
                          >
                            ✏️ Edytuj
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteLocalEntries([entry])}
                            title="Usuń z tego urządzenia i chmury Gist (nie usuwa z repozytorium GitHub)"
                            className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition cursor-pointer"
                          >
                            🗑️ Usuń lokalnie
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRestoreLocal(entry)}
                          title="Przywróć element na lokalną listę"
                          className="px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold transition cursor-pointer"
                        >
                          ↩️ Przywróć lokalnie
                        </button>
                      )}
                      {entry.inRepo && (
                        <button
                          type="button"
                          onClick={() => void handleOpenDeleteIssue([item])}
                          title="Otwórz GitHub Issue DELETE, aby trwale usunąć element z src/data/items.json"
                          className="px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition cursor-pointer"
                        >
                          🐙 Usuń z GitHub
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: CHMURA (GIST) */}
      {activeTab === 'cloud' && (
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="bg-indigo-50 border border-indigo-100 rounded-2xl p-4 text-xs text-indigo-800 leading-relaxed">
            Lista, konfiguracja <b>osób</b>, <b>zestawienie relacji</b> i <b>szablony wyjazdów</b>{' '}
            zapisują się w tajnym GitHub Gist (`schema {SCHEMA_VERSION}`). Na drugim urządzeniu
            wystarczy wkleić ten sam token.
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
                    onClick={() => {
                      void navigator.clipboard.writeText(gistId).then(() => {
                        setMessage({ text: 'Skopiowano ID chmurki 📋', isError: false });
                      });
                    }}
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

      {/* TAB 4: KOPIA I RESET */}
      {activeTab === 'backup' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-3">
            <h3 className="text-base font-bold text-slate-800">Kopia zapasowa na dysku</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Pobierz pełną kopię osób, katalogu, zestawienia relacji oraz szablonów jako JSON (schema {SCHEMA_VERSION}).
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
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

          <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-3">
            <h3 className="text-base font-bold text-slate-800">Reset i czysta wersja</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Przywraca domyślne osoby, bazę elementów z repozytorium (<code className="font-mono">src/data/items.json</code>) i domyślne przypisania.{' '}
              <b>Szablony wyjazdów zostają zachowane.</b>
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
                <span>Zresetuj do czystej wersji domyślnej</span>
              </button>

              {cloudConnected && (
                <button
                  type="button"
                  onClick={() => void handleDeleteCloud()}
                  disabled={deleteBusy || busy || resetBusy}
                  className="w-full px-4 py-2 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-semibold rounded-xl text-xs transition flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <span>{deleteBusy ? '⏳ Usuwanie…' : '🗑️'}</span>
                  <span>Skasuj kopię w chmurze (usuń Gist z GitHub)</span>
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {AI_FEATURE_ENABLED && (
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-3">
          <h3 className="text-base font-bold text-slate-800">✨ Obrazki AI (Google Gemini)</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <input
              type="text"
              value={aiClientId}
              onChange={(e) => setAiClientId(e.target.value)}
              placeholder="Client ID OAuth"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-mono"
            />
            <input
              type="text"
              value={aiProjectId}
              onChange={(e) => setAiProjectId(e.target.value)}
              placeholder="ID projektu Google Cloud"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-mono"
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
                  ✅ Zalogowano (~{aiMinutes} min)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    signOutFromGoogle();
                    setAiSignedIn(false);
                    setAiMinutes(0);
                  }}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition cursor-pointer"
                >
                  Wyloguj
                </button>
              </>
            )}
          </div>
        </section>
      )}
    </main>
  );
}
