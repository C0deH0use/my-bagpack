import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  CatalogItem,
  ConnectResult,
  ItemAssignment,
  Person,
  TripPreset,
} from '../domain/entities';
import { CATEGORIES } from '../data/categories';
import { DEFAULT_ITEMS } from '../data/defaultItems';
import {
  getColorPresetIdForPerson,
  getFamilyMembers,
  PERSON_COLOR_PRESETS,
} from '../domain/services/personService';
import { resolveVariantForItem } from '../domain/services/graphicService';
import {
  fetchCloudHistory,
  getGistId,
  getLocalUpdatedAt,
  getToken,
  SCHEMA_VERSION,
  type GistRevision,
} from '../infra/gistClient';
import {
  buildCreateItemsIssueExport,
  buildDeleteItemsIssueExport,
  buildUpdateItemsIssueExport,
  formatCreateItemsJson,
  formatUpdateItemsJson,
  toRepoCustomItem,
} from '../infra/githubIssueExport';
import { AI_FEATURE_ENABLED, isAiConfigured, readAiConfig, saveAiConfig } from '../lib/ai/config';
import { hasFreshToken, minutesLeft, signInWithGoogle, signOutFromGoogle } from '../lib/ai/googleOAuth';
import { ItemGraphic } from './ItemGraphic';
import { EasterEggsAdminTab } from './EasterEggsAdminTab';
import { IconEdit, IconPlus, IconTrash } from './icons';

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
  initialTab?: AdminTab;
  persons: Person[];
  items: CatalogItem[];
  deletedItemIds: string[];
  assignments: ItemAssignment[];
  trips: TripPreset[];
  onClose: () => void;
  onAddItem: () => void;
  onEditItem: (item: CatalogItem) => void;
  onPreviewItem?: (item: CatalogItem) => void;
  onDeleteItems: (ids: string[]) => void;
  onRestoreLocalItem: (item: CatalogItem) => void;
  onCreatePerson: (input: { name: string; icon: string; colorPresetId: string }) => Person;
  onEditPerson: (id: string, patch: { name: string; icon: string; colorPresetId?: string }) => void;
  onReorderPerson: (id: string, direction: -1 | 1) => void;
  onDeletePerson: (id: string) => void;
  onConnect: (token: string, joinGistId: string) => Promise<ConnectResult>;
  onDisconnect: () => void;
  onSyncNow: () => Promise<'pulled' | 'pushed'>;
  onRestoreRevision: (versionSha: string) => Promise<void>;
  onImport: (payload: ImportPayload) => void;
  onResetToDefaults: () => Promise<void>;
  onDeleteCloud: () => Promise<void>;
}

interface Message {
  text: string;
  isError: boolean;
}

export type AdminTab = 'items' | 'persons' | 'easter-eggs' | 'sync';
type SyncSubTab = 'setup' | 'history' | 'backup';
type SetupMode = 'new' | 'existing';
type CatalogLayout = 'list' | 'grid';
type CatalogBucketFilter =
  | 'all'
  | 'pending'
  | 'pending-new'
  | 'pending-updated'
  | 'authors'
  | 'system';
type CatalogSortOption =
  | 'name-asc'
  | 'name-desc'
  | 'pending-first'
  | 'assign-desc'
  | 'assign-asc';

interface CatalogRepoEntry {
  item: CatalogItem;
  inState: boolean;
  /** true = element istnieje w repozytorium (src/data/items.json) */
  inRepo: boolean;
  modifiedLocally: boolean;
  deletedLocally: boolean;
  originKind: 'local' | 'author' | 'system';
  assignmentCount: number;
  assignedPersonIds: string[];
  assignedCategoryIds: string[];
}

const REPO_BASELINE_BY_ID = new Map(DEFAULT_ITEMS.map((i) => [i.id, i]));

function serializeForCompare(item: CatalogItem): string {
  return JSON.stringify(toRepoCustomItem(item));
}

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l');
}

export function AdminPanel({
  cloudConnected,
  initialTab = 'items',
  persons,
  items,
  deletedItemIds,
  assignments,
  trips,
  onClose,
  onAddItem,
  onEditItem,
  onPreviewItem,
  onDeleteItems,
  onRestoreLocalItem,
  onCreatePerson,
  onEditPerson,
  onReorderPerson,
  onDeletePerson,
  onConnect,
  onDisconnect,
  onSyncNow,
  onRestoreRevision,
  onImport,
  onResetToDefaults,
  onDeleteCloud,
}: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);

  // Stan konfiguracji osób
  const [newPersonName, setNewPersonName] = useState('');
  const [newPersonIcon, setNewPersonIcon] = useState('🧑');
  const [newPersonColorId, setNewPersonColorId] = useState(PERSON_COLOR_PRESETS[0].id);
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null);
  const [editPersonName, setEditPersonName] = useState('');
  const [editPersonIcon, setEditPersonIcon] = useState('🧑');
  const [editPersonColorId, setEditPersonColorId] = useState(PERSON_COLOR_PRESETS[0].id);

  // Stan katalogu elementów
  const [statsPanelExpanded, setStatsPanelExpanded] = useState(false);
  const [catalogLayout, setCatalogLayout] = useState<CatalogLayout>('list');
  const [filterBucket, setFilterBucket] = useState<CatalogBucketFilter>('all');
  const [filterAuthor, setFilterAuthor] = useState<string>('all');
  const [filterPerson, setFilterPerson] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [sortBy, setSortBy] = useState<CatalogSortOption>('name-asc');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [openRowMenuId, setOpenRowMenuId] = useState<string | null>(null);
  const [catalogMessage, setCatalogMessage] = useState<Message | null>(null);

  // Stan synchronizacji (GitHub Gist) i kopii zapasowej
  const [syncSubTab, setSyncSubTab] = useState<SyncSubTab>('setup');
  const [syncGuideOpen, setSyncGuideOpen] = useState<boolean>(() => !cloudConnected);
  const [setupMode, setSetupMode] = useState<SetupMode>('new');
  const [showToken, setShowToken] = useState(false);
  const [token, setTokenInput] = useState('');
  const [joinId, setJoinId] = useState('');
  const [gistId, setGistIdState] = useState('');
  const [lastUpdatedAt, setLastUpdatedAt] = useState('');
  const [message, setMessage] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [revisions, setRevisions] = useState<GistRevision[]>([]);
  const [historyState, setHistoryState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [historyError, setHistoryError] = useState('');
  const [restoringSha, setRestoringSha] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [aiClientId, setAiClientId] = useState('');
  const [aiProjectId, setAiProjectId] = useState('');
  const [aiSignedIn, setAiSignedIn] = useState(false);
  const [aiMinutes, setAiMinutes] = useState(0);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMessage, setAiMessage] = useState<Message | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setTokenInput(getToken());
    setGistIdState(getGistId());
    setLastUpdatedAt(getLocalUpdatedAt());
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

  const loadGistHistory = async () => {
    if (!cloudConnected) return;
    setHistoryState('loading');
    setHistoryError('');
    try {
      const list = await fetchCloudHistory();
      setRevisions(list);
      setHistoryState('ready');
    } catch (e) {
      setHistoryError(e instanceof Error ? e.message : String(e));
      setHistoryState('error');
    }
  };

  useEffect(() => {
    if (activeTab === 'sync' && syncSubTab === 'history' && cloudConnected && historyState === 'idle') {
      void loadGistHistory();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, syncSubTab, cloudConnected]);

  useEffect(() => {
    if (!openRowMenuId) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-row-menu-root]')) {
        setOpenRowMenuId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenRowMenuId(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openRowMenuId]);

  const familyMembers = useMemo(() => getFamilyMembers(persons), [persons]);
  const personByIdMap = useMemo(() => new Map(persons.map((p) => [p.id, p])), [persons]);

  const assignmentsByItem = useMemo(() => {
    const map = new Map<string, ItemAssignment[]>();
    for (const a of assignments) {
      const list = map.get(a.itemId);
      if (list) list.push(a);
      else map.set(a.itemId, [a]);
    }
    return map;
  }, [assignments]);

  const allCatalogEntries = useMemo<CatalogRepoEntry[]>(() => {
    const stateById = new Map(items.map((i) => [i.id, i]));
    const combinedById = new Map<string, CatalogItem>();

    for (const item of DEFAULT_ITEMS) combinedById.set(item.id, item);
    for (const item of items) combinedById.set(item.id, item);

    return [...combinedById.values()].map((item) => {
      const baseline = REPO_BASELINE_BY_ID.get(item.id);
      const inState = stateById.has(item.id);
      const inRepo = Boolean(baseline);
      const deletedLocally = inRepo && !inState;
      const modifiedLocally =
        inState &&
        baseline !== undefined &&
        serializeForCompare(item) !== serializeForCompare(baseline);
      const originKind: CatalogRepoEntry['originKind'] = !inRepo
        ? 'local'
        : item.author
          ? 'author'
          : 'system';
      const itemAssignments = assignmentsByItem.get(item.id) ?? [];
      const assignedPersonIds = [...new Set(itemAssignments.map((a) => a.personId))];
      const assignedCategoryIds = [...new Set(itemAssignments.map((a) => a.categoryId))];

      return {
        item,
        inState,
        inRepo,
        modifiedLocally,
        deletedLocally,
        originKind,
        assignmentCount: itemAssignments.length,
        assignedPersonIds,
        assignedCategoryIds,
      };
    });
  }, [items, assignmentsByItem]);

  const stats = useMemo(() => {
    const all = allCatalogEntries.length;
    const pendingNew = allCatalogEntries.filter((e) => !e.inRepo).length;
    const pendingUpdated = allCatalogEntries.filter(
      (e) => e.inRepo && (e.modifiedLocally || e.deletedLocally),
    ).length;
    const pendingTotal = pendingNew + pendingUpdated;
    const byAuthors = allCatalogEntries.filter((e) => e.originKind === 'author').length;
    const system = allCatalogEntries.filter((e) => e.originKind === 'system').length;
    const authorsList = [
      ...new Set(
        allCatalogEntries
          .filter((e) => e.originKind === 'author' && e.item.author)
          .map((e) => e.item.author!),
      ),
    ].sort((a, b) => a.localeCompare(b, 'pl'));
    return { all, pendingNew, pendingUpdated, pendingTotal, byAuthors, system, authorsList };
  }, [allCatalogEntries]);

  useEffect(() => {
    const existing = new Set(allCatalogEntries.map((e) => e.item.id));
    setSelectedIds((prev) => prev.filter((id) => existing.has(id)));
  }, [allCatalogEntries]);

  const filteredCatalogEntries = useMemo(() => {
    const q = normalizeSearch(catalogSearch.trim());
    const filtered = allCatalogEntries.filter((entry) => {
      if (filterBucket === 'pending' && entry.inRepo && !entry.modifiedLocally && !entry.deletedLocally) {
        return false;
      }
      if (filterBucket === 'pending-new' && entry.inRepo) return false;
      if (filterBucket === 'pending-updated' && (!entry.inRepo || (!entry.modifiedLocally && !entry.deletedLocally))) {
        return false;
      }
      if (filterBucket === 'authors' && entry.originKind !== 'author') return false;
      if (filterBucket === 'system' && entry.originKind !== 'system') return false;

      if (filterAuthor === '__system__' && entry.originKind !== 'system') return false;
      if (filterAuthor === '__local__' && entry.originKind !== 'local') return false;
      if (
        filterAuthor !== 'all' &&
        filterAuthor !== '__system__' &&
        filterAuthor !== '__local__' &&
        entry.item.author !== filterAuthor
      ) {
        return false;
      }

      if (filterPerson === 'unassigned' && entry.assignmentCount > 0) return false;
      if (
        filterPerson !== 'all' &&
        filterPerson !== 'unassigned' &&
        !entry.assignedPersonIds.includes(filterPerson)
      ) {
        return false;
      }

      if (filterCategory !== 'all' && !entry.assignedCategoryIds.includes(filterCategory)) {
        return false;
      }

      if (q) {
        const matchesName = normalizeSearch(entry.item.name).includes(q);
        const matchesId = normalizeSearch(entry.item.id).includes(q);
        if (!matchesName && !matchesId) return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'name-asc') return a.item.name.localeCompare(b.item.name, 'pl');
      if (sortBy === 'name-desc') return b.item.name.localeCompare(a.item.name, 'pl');
      if (sortBy === 'pending-first') {
        const aPending = !a.inRepo || a.modifiedLocally || a.deletedLocally;
        const bPending = !b.inRepo || b.modifiedLocally || b.deletedLocally;
        if (aPending !== bPending) return aPending ? -1 : 1;
        return a.item.name.localeCompare(b.item.name, 'pl');
      }
      if (sortBy === 'assign-desc') {
        return b.assignmentCount - a.assignmentCount || a.item.name.localeCompare(b.item.name, 'pl');
      }
      return a.assignmentCount - b.assignmentCount || a.item.name.localeCompare(b.item.name, 'pl');
    });
  }, [
    allCatalogEntries,
    filterBucket,
    filterAuthor,
    filterPerson,
    filterCategory,
    catalogSearch,
    sortBy,
  ]);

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

  const activeFiltersCount =
    (filterBucket !== 'all' ? 1 : 0) +
    (filterAuthor !== 'all' ? 1 : 0) +
    (filterPerson !== 'all' ? 1 : 0) +
    (filterCategory !== 'all' ? 1 : 0);

  const hasAnyFilterOrSearch =
    activeFiltersCount > 0 || catalogSearch.trim() !== '' || sortBy !== 'name-asc';

  const resetAllFilters = () => {
    setCatalogSearch('');
    setFilterBucket('all');
    setFilterAuthor('all');
    setFilterPerson('all');
    setFilterCategory('all');
    setSortBy('name-asc');
  };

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

  /* ---------- Synchronizacja (GitHub Gist) i kopia ---------- */

  const handleConnect = async () => {
    const trimmedToken = token.trim();
    const targetGistId = setupMode === 'existing' ? joinId.trim() : '';
    if (setupMode === 'existing' && !targetGistId) {
      setMessage({ text: 'Wpisz ID istniejącego Gist lub wybierz „Nowy lub mój Gist”.', isError: true });
      return;
    }

    setBusy(true);
    setMessage(null);
    const result = await onConnect(trimmedToken, targetGistId);
    setBusy(false);
    setMessage({ text: result.message, isError: !result.ok });
    setGistIdState(getGistId());
    setLastUpdatedAt(getLocalUpdatedAt());
    if (result.ok) {
      setSyncGuideOpen(false);
      setHistoryState('idle');
    }
  };

  const handleDisconnect = () => {
    onDisconnect();
    setGistIdState('');
    setRevisions([]);
    setHistoryState('idle');
    setSyncGuideOpen(true);
    setMessage({ text: 'Odłączono. Lista dalej zapisuje się lokalnie na tym urządzeniu.', isError: false });
  };

  const handleSyncNow = async () => {
    if (syncBusy || !cloudConnected) return;
    setSyncBusy(true);
    setMessage(null);
    try {
      const direction = await onSyncNow();
      setLastUpdatedAt(getLocalUpdatedAt());
      setMessage({
        text:
          direction === 'pulled'
            ? 'Pobrano nowszą wersję z GitHub Gist. 🔄'
            : 'Zapisano bieżący stan do GitHub Gist. ✅',
        isError: false,
      });
      await loadGistHistory();
    } catch (e) {
      setMessage({
        text: 'Błąd synchronizacji: ' + (e instanceof Error ? e.message : String(e)),
        isError: true,
      });
    } finally {
      setSyncBusy(false);
    }
  };

  const handleRestoreGistRevision = async (versionSha: string) => {
    if (!window.confirm('Przywrócić listę z tej rewizji Gist? Obecna wersja też zostanie zapamiętana w historii.')) {
      return;
    }
    setRestoringSha(versionSha);
    setMessage(null);
    try {
      await onRestoreRevision(versionSha);
      setLastUpdatedAt(getLocalUpdatedAt());
      setMessage({ text: 'Przywrócono wybraną wersję z historii Gist! 🎉', isError: false });
      await loadGistHistory();
    } catch (e) {
      setMessage({
        text: 'Nie udało się przywrócić rewizji: ' + (e instanceof Error ? e.message : String(e)),
        isError: true,
      });
    } finally {
      setRestoringSha(null);
    }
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

  const bucketLabelMap: Record<CatalogBucketFilter, string> = {
    all: 'Wszystkie',
    pending: 'Do wysyłki',
    'pending-new': 'Do wysyłki: Nowe',
    'pending-updated': 'Do wysyłki: Zaktualizowane',
    authors: 'Od autorów',
    system: 'Systemowe',
  };

  const tabs: { id: AdminTab; label: string; icon: string; badge?: number }[] = [
    { id: 'items', label: 'Katalog', icon: '📦', badge: allCatalogEntries.length },
    { id: 'persons', label: 'Osoby', icon: '👥', badge: persons.length },
    { id: 'easter-eggs', label: 'Easter Egg', icon: '🎉' },
    { id: 'sync', label: 'Synchronizacja i kopie', icon: '☁️' },
  ];

  const renderRowMenu = (entry: CatalogRepoEntry) => (
    <div
      data-row-menu-root
      className="absolute right-0 top-9 w-68 bg-white rounded-2xl border border-slate-200 shadow-2xl py-1.5 z-40 text-left"
    >
      {entry.inState ? (
        <button
          type="button"
          onClick={() => {
            setOpenRowMenuId(null);
            onEditItem(entry.item);
          }}
          className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-start gap-2.5 cursor-pointer"
        >
          <span className="text-sm mt-0.5">✏️</span>
          <div>
            <div className="text-xs font-bold text-slate-800">Edytuj element</div>
            <div className="text-[11px] text-slate-400">Nazwa, warianty, osoby i kategorie</div>
          </div>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => {
            setOpenRowMenuId(null);
            handleRestoreLocal(entry);
          }}
          className="w-full px-3.5 py-2 text-left hover:bg-indigo-50 flex items-start gap-2.5 cursor-pointer"
        >
          <span className="text-sm mt-0.5">↩️</span>
          <div>
            <div className="text-xs font-bold text-indigo-700">Przywróć lokalnie</div>
            <div className="text-[11px] text-slate-400">Przywraca na to urządzenie i do Gist</div>
          </div>
        </button>
      )}

      {entry.inState && (!entry.inRepo || entry.modifiedLocally) && (
        <button
          type="button"
          onClick={() => {
            setOpenRowMenuId(null);
            void handleOpenAddIssue([entry.item]);
          }}
          className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-start gap-2.5 cursor-pointer"
        >
          <span className="text-sm mt-0.5">🐙</span>
          <div>
            <div className="text-xs font-bold text-slate-800">Wyślij zmianę do GitHub</div>
            <div className="text-[11px] text-slate-400">Zapisze w src/data/items.json</div>
          </div>
        </button>
      )}

      {(entry.inState || entry.inRepo) && <div className="my-1 border-t border-slate-100" />}

      {entry.inState && (
        <button
          type="button"
          onClick={() => {
            setOpenRowMenuId(null);
            handleDeleteLocalEntries([entry]);
          }}
          className="w-full px-3.5 py-2 text-left hover:bg-rose-50 flex items-start gap-2.5 cursor-pointer"
        >
          <span className="text-sm mt-0.5">🗑️</span>
          <div>
            <div className="text-xs font-bold text-rose-700">Usuń tylko lokalnie</div>
            <div className="text-[11px] text-slate-400">
              Tylko z tego urządzenia{cloudConnected ? ' i chmury Gist' : ''}
            </div>
          </div>
        </button>
      )}

      {entry.inRepo && (
        <button
          type="button"
          onClick={() => {
            setOpenRowMenuId(null);
            void handleOpenDeleteIssue([entry.item]);
          }}
          className="w-full px-3.5 py-2 text-left hover:bg-rose-50 flex items-start gap-2.5 cursor-pointer"
        >
          <span className="text-sm mt-0.5">⚠️</span>
          <div>
            <div className="text-xs font-bold text-rose-700">Usuń trwale z GitHub</div>
            <div className="text-[11px] text-slate-400">Otwiera Issue DELETE dla items.json</div>
          </div>
        </button>
      )}
    </div>
  );

  // Na liście i kafelkach NIE wyświetlamy Katalogu bazowego ani Autora (dopiero w szczegółach!)
  const renderListStatusBadge = (entry: CatalogRepoEntry) => {
    if (!entry.inRepo) {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
          ✨ Nowy
        </span>
      );
    }
    if (entry.deletedLocally) {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-slate-200 text-slate-600 border border-slate-300">
          Usunięty lokalnie
        </span>
      );
    }
    if (entry.modifiedLocally) {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
          <span>Zaktualizowany</span>
        </span>
      );
    }
    return null;
  };

  return (
    <main className="max-w-6xl mx-auto px-4 mt-4 pb-24 space-y-4 no-print">
      {/* Kompaktowy nagłówek + pasek zakładek */}
      <div className="bg-white/95 backdrop-blur-sm rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs sm:text-sm rounded-xl transition shrink-0 cursor-pointer"
            >
              ← Wróć do listy
            </button>
            <div className="min-w-0 flex items-center gap-2.5 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold text-slate-800 leading-tight">
                🛠️ Panel admina
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  cloudConnected
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                {cloudConnected ? '🟢 Chmura połączona' : '⚪ Tryb lokalny'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onAddItem}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-xs transition flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <IconPlus className="w-4 h-4" />
            <span>Dodaj element</span>
          </button>
        </div>

        <div className="px-3 sm:px-4 flex items-center gap-1 overflow-x-auto border-t border-slate-100 bg-slate-50/70">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-2.5 text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  active
                    ? 'border-indigo-600 text-indigo-700 bg-white/80'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none ${
                      active ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: KATALOG ELEMENTÓW */}
      {activeTab === 'items' && (
        <div className="space-y-3">
          {/* Główny pasek: Szukaj + Sortuj + Lista/Kafelki */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={catalogSearch}
              onChange={(e) => setCatalogSearch(e.target.value)}
              placeholder="🔍 Szukaj po nazwie lub ID..."
              className="flex-1 min-w-[180px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
            />

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as CatalogSortOption)}
              aria-label="Sortowanie katalogu"
              className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 shadow-2xs cursor-pointer"
            >
              <option value="name-asc">🔤 A → Z</option>
              <option value="name-desc">🔤 Z → A</option>
              <option value="pending-first">📤 Do wysyłki pierwsze</option>
              <option value="assign-desc">📊 Najwięcej przypisań</option>
              <option value="assign-asc">📊 Najmniej przypisań</option>
            </select>

            <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-2xs shrink-0">
              <button
                type="button"
                onClick={() => setCatalogLayout('list')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                  catalogLayout === 'list'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                ☰ Lista
              </button>
              <button
                type="button"
                onClick={() => setCatalogLayout('grid')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                  catalogLayout === 'grid'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                ⊞ Kafelki
              </button>
            </div>
          </div>

          {/* Rozwijany panel Statystyki i filtry */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
              <button
                type="button"
                onClick={() => setStatsPanelExpanded((prev) => !prev)}
                className="flex items-center gap-2 text-left cursor-pointer group min-w-0 flex-1"
              >
                <span className="text-sm">📊</span>
                <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                  <span className="font-bold text-slate-800 group-hover:text-indigo-700 transition">
                    Statystyki i filtry
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-600 font-medium">
                    <b>{stats.all}</b> wszystkich
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="text-amber-700 font-semibold">
                    <b>{stats.pendingTotal}</b> do wysyłki ({stats.pendingNew} nowe,{' '}
                    {stats.pendingUpdated} aktualizacje)
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="text-emerald-700 font-semibold">
                    <b>{stats.byAuthors}</b> od autorów
                  </span>
                </div>
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                {activeFiltersCount > 0 && (
                  <>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-bold">
                      Filtr: {bucketLabelMap[filterBucket]}
                      {activeFiltersCount > 1 ? ` +${activeFiltersCount - 1}` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      title="Wyczyść filtry"
                      className="px-2 py-1 rounded-lg bg-rose-50 text-rose-700 text-[11px] font-bold hover:bg-rose-100 cursor-pointer"
                    >
                      ✕
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setStatsPanelExpanded((prev) => !prev)}
                  className="px-2.5 py-1 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold transition cursor-pointer"
                >
                  {statsPanelExpanded ? 'Zwiń ▲' : 'Rozwiń ▾'}
                </button>
              </div>
            </div>

            {statsPanelExpanded && (
              <div className="p-3.5 border-t border-slate-200 space-y-3 bg-white">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                  <button
                    type="button"
                    onClick={() => setFilterBucket('all')}
                    className={`text-left p-2.5 sm:p-3 rounded-2xl border transition cursor-pointer ${
                      filterBucket === 'all'
                        ? 'border-indigo-400 bg-indigo-50/50 ring-2 ring-indigo-500/30 shadow-2xs'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-[10px] font-bold uppercase text-slate-400">Wszystkie</div>
                    <div className="text-xl font-black text-slate-800 mt-0.5">{stats.all}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">Cały katalog</div>
                  </button>

                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() =>
                      setFilterBucket((prev) => (prev === 'pending' ? 'all' : 'pending'))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setFilterBucket((prev) => (prev === 'pending' ? 'all' : 'pending'));
                      }
                    }}
                    className={`text-left p-2.5 sm:p-3 rounded-2xl border transition cursor-pointer ${
                      filterBucket === 'pending' ||
                      filterBucket === 'pending-new' ||
                      filterBucket === 'pending-updated'
                        ? 'border-amber-400 bg-amber-50/60 ring-2 ring-indigo-500/30 shadow-2xs'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-bold uppercase text-amber-700">
                        Do wysyłki
                      </span>
                      <span className="text-xs">📤</span>
                    </div>
                    <div className="text-xl font-black text-amber-700 mt-0.5">
                      {stats.pendingTotal}
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFilterBucket((prev) =>
                            prev === 'pending-new' ? 'all' : 'pending-new',
                          );
                        }}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                          filterBucket === 'pending-new'
                            ? 'bg-amber-500 text-white border-amber-500'
                            : 'bg-white text-amber-800 border-amber-200 hover:bg-amber-100'
                        }`}
                      >
                        ✨ Nowe: {stats.pendingNew}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFilterBucket((prev) =>
                            prev === 'pending-updated' ? 'all' : 'pending-updated',
                          );
                        }}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                          filterBucket === 'pending-updated'
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                        }`}
                      >
                        ✏️ Aktualizacje: {stats.pendingUpdated}
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setFilterBucket((prev) => (prev === 'authors' ? 'all' : 'authors'))
                    }
                    className={`text-left p-2.5 sm:p-3 rounded-2xl border transition cursor-pointer ${
                      filterBucket === 'authors'
                        ? 'border-emerald-400 bg-emerald-50/60 ring-2 ring-indigo-500/30 shadow-2xs'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-bold uppercase text-emerald-700">
                        Od autorów
                      </span>
                      <span className="text-xs">🐙</span>
                    </div>
                    <div className="text-xl font-black text-emerald-700 mt-0.5">
                      {stats.byAuthors}
                    </div>
                    <div className="text-[10px] text-emerald-700/80 mt-0.5 truncate">
                      {stats.authorsList.length > 0
                        ? stats.authorsList.map((a) => `@${a}`).join(', ')
                        : 'Zaproponowane przez GitHub'}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setFilterBucket((prev) => (prev === 'system' ? 'all' : 'system'))
                    }
                    className={`text-left p-2.5 sm:p-3 rounded-2xl border transition cursor-pointer ${
                      filterBucket === 'system'
                        ? 'border-slate-400 bg-slate-100/80 ring-2 ring-indigo-500/30 shadow-2xs'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-bold uppercase text-slate-500">
                        Systemowe
                      </span>
                      <span className="text-xs">⚙️</span>
                    </div>
                    <div className="text-xl font-black text-slate-700 mt-0.5">{stats.system}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">Katalog bazowy</div>
                  </button>

                  <div className="col-span-2 sm:col-span-2 lg:col-span-1 p-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 flex flex-col justify-between gap-1.5">
                    <div className="text-[10px] font-bold uppercase text-slate-400">
                      Podział wysyłki
                    </div>
                    <div className="text-[11px] text-slate-600 space-y-0.5">
                      <div className="flex justify-between">
                        <span>✨ Nowe:</span>
                        <b>{stats.pendingNew}</b>
                      </div>
                      <div className="flex justify-between">
                        <span>✏️ Aktualizacje:</span>
                        <b>{stats.pendingUpdated}</b>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-[11px] font-bold uppercase text-slate-400">Zawęź:</span>

                  <select
                    value={filterAuthor}
                    onChange={(e) => setFilterAuthor(e.target.value)}
                    aria-label="Filtruj po autorze"
                    className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <option value="all">🐙 Każdy autor</option>
                    <option value="__system__">⚙️ Katalog bazowy</option>
                    <option value="__local__">✨ Nowe (lokalne)</option>
                    {stats.authorsList.map((author) => (
                      <option key={author} value={author}>
                        🐙 @{author}
                      </option>
                    ))}
                  </select>

                  <select
                    value={filterPerson}
                    onChange={(e) => setFilterPerson(e.target.value)}
                    aria-label="Filtruj po osobie"
                    className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <option value="all">👤 Każda osoba</option>
                    <option value="unassigned">⚪ Bez przypisań</option>
                    {persons.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.icon} {p.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={filterCategory}
                    onChange={(e) => setFilterCategory(e.target.value)}
                    aria-label="Filtruj po kategorii"
                    className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <option value="all">🏷️ Każda kategoria</option>
                    {CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.icon} {c.name}
                      </option>
                    ))}
                  </select>

                  {hasAnyFilterOrSearch && (
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold cursor-pointer ml-auto"
                    >
                      Wyczyść wszystko
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>

          {catalogMessage && (
            <p
              className={`text-sm font-semibold px-1 ${
                catalogMessage.isError ? 'text-rose-600' : 'text-emerald-600'
              }`}
            >
              {catalogMessage.text}
            </p>
          )}

          {/* Licznik wyników i szybkie zaznaczanie */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs font-semibold text-slate-500">
            <span>
              Wyświetlono: <b>{filteredCatalogEntries.length}</b> z {allCatalogEntries.length}{' '}
              elementów
            </span>
            {filteredCatalogEntries.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds(filteredCatalogEntries.map((e) => e.item.id))}
                className="text-indigo-600 hover:text-indigo-800 font-bold cursor-pointer"
              >
                Zaznacz widoczne ({filteredCatalogEntries.length})
              </button>
            )}
          </div>

          {filteredCatalogEntries.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400 bg-white rounded-2xl border border-dashed border-slate-200">
              Brak elementów spełniających wybrane filtry.
            </div>
          ) : catalogLayout === 'grid' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {filteredCatalogEntries.map((entry) => {
                const { item } = entry;
                const defVar = resolveVariantForItem(item);
                const checked = selectedSet.has(item.id);
                const menuOpen = openRowMenuId === item.id;

                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl bg-white border transition p-2.5 flex flex-col justify-between gap-2 shadow-2xs relative ${
                      checked
                        ? 'border-indigo-500 ring-1 ring-indigo-500 bg-indigo-50/20'
                        : entry.deletedLocally
                          ? 'border-slate-200 bg-slate-50/80'
                          : 'border-slate-200 hover:border-indigo-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelected(item.id)}
                        aria-label={`Zaznacz ${item.name}`}
                        className="w-3.5 h-3.5 rounded accent-indigo-600 cursor-pointer"
                      />
                      <div className="relative" data-row-menu-root>
                        <button
                          type="button"
                          onClick={() =>
                            setOpenRowMenuId((prev) => (prev === item.id ? null : item.id))
                          }
                          aria-expanded={menuOpen}
                          title="Akcje elementu"
                          className="w-6 h-6 rounded-lg hover:bg-slate-100 text-slate-500 font-bold text-xs cursor-pointer"
                        >
                          ⋯
                        </button>
                        {menuOpen && renderRowMenu(entry)}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        entry.inState ? onEditItem(item) : handleRestoreLocal(entry)
                      }
                      className="flex items-center gap-2 text-left cursor-pointer group min-w-0"
                    >
                      <div
                        role={onPreviewItem ? 'button' : undefined}
                        tabIndex={onPreviewItem ? 0 : undefined}
                        title={onPreviewItem ? 'Kliknij, aby powiększyć grafikę' : undefined}
                        onClick={
                          onPreviewItem
                            ? (e) => {
                                e.stopPropagation();
                                onPreviewItem(item);
                              }
                            : undefined
                        }
                        onKeyDown={
                          onPreviewItem
                            ? (e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  onPreviewItem(item);
                                }
                              }
                            : undefined
                        }
                        className={`w-10 h-10 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center p-1 shrink-0 overflow-hidden ${
                          onPreviewItem ? 'cursor-zoom-in hover:border-indigo-300 transition' : ''
                        } ${entry.deletedLocally ? 'opacity-50 grayscale' : ''}`}
                      >
                        <ItemGraphic
                          src={defVar.src}
                          alt={item.name}
                          className="w-full h-full object-contain"
                          emojiClassName="text-2xl select-none"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div
                          className={`font-bold text-xs truncate transition ${
                            entry.deletedLocally
                              ? 'text-slate-400 line-through'
                              : 'text-slate-800 group-hover:text-indigo-700'
                          }`}
                        >
                          {item.name}
                        </div>
                        <div className="text-[10px] text-slate-400 font-semibold">
                          {entry.assignmentCount} przypisań
                          {item.variants.length > 1 ? ` · ${item.variants.length} warianty` : ''}
                        </div>
                      </div>
                    </button>

                    <div className="pt-1.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-1">
                      <div className="flex flex-wrap gap-1">{renderListStatusBadge(entry)}</div>
                      <div className="flex items-center gap-0.5 text-xs">
                        {entry.assignedPersonIds.map((pid) => {
                          const p = personByIdMap.get(pid);
                          return p ? (
                            <span key={pid} title={p.name}>
                              {p.icon}
                            </span>
                          ) : null;
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs divide-y divide-slate-100">
              {filteredCatalogEntries.map((entry) => {
                const { item } = entry;
                const defVar = resolveVariantForItem(item);
                const checked = selectedSet.has(item.id);
                const menuOpen = openRowMenuId === item.id;

                return (
                  <div
                    key={item.id}
                    className={`p-2.5 sm:px-4 sm:py-3 transition flex items-center gap-2.5 sm:gap-3 ${
                      checked
                        ? 'bg-indigo-50/50'
                        : entry.deletedLocally
                          ? 'bg-slate-50/80'
                          : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelected(item.id)}
                      aria-label={`Zaznacz ${item.name}`}
                      className="w-4 h-4 rounded accent-indigo-600 shrink-0 cursor-pointer"
                    />

                    <button
                      type="button"
                      onClick={() =>
                        entry.inState ? onEditItem(item) : handleRestoreLocal(entry)
                      }
                      className="flex-1 min-w-0 flex items-center gap-2.5 sm:gap-3 text-left cursor-pointer group"
                    >
                      <div
                        role={onPreviewItem ? 'button' : undefined}
                        tabIndex={onPreviewItem ? 0 : undefined}
                        title={onPreviewItem ? 'Kliknij, aby powiększyć grafikę' : undefined}
                        onClick={
                          onPreviewItem
                            ? (e) => {
                                e.stopPropagation();
                                onPreviewItem(item);
                              }
                            : undefined
                        }
                        onKeyDown={
                          onPreviewItem
                            ? (e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  onPreviewItem(item);
                                }
                              }
                            : undefined
                        }
                        className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center p-1 shrink-0 overflow-hidden group-hover:border-indigo-300 transition ${
                          onPreviewItem ? 'cursor-zoom-in hover:border-indigo-400' : ''
                        } ${entry.deletedLocally ? 'opacity-50 grayscale' : ''}`}
                      >
                        <ItemGraphic
                          src={defVar.src}
                          alt={item.name}
                          className="w-full h-full object-contain"
                          emojiClassName="text-2xl select-none"
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`font-bold text-xs sm:text-sm truncate transition ${
                              entry.deletedLocally
                                ? 'text-slate-400 line-through'
                                : 'text-slate-800 group-hover:text-indigo-700'
                            }`}
                          >
                            {item.name}
                          </span>
                          {item.variants.length > 1 && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700">
                              {item.variants.length} warianty
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1">
                          {renderListStatusBadge(entry)}
                          {entry.assignedPersonIds.map((pid) => {
                            const p = personByIdMap.get(pid);
                            return p ? (
                              <span
                                key={pid}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${p.color}`}
                              >
                                {p.icon}
                                <span className="hidden sm:inline"> {p.name}</span>
                              </span>
                            ) : null;
                          })}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0 relative" data-row-menu-root>
                      {entry.inState ? (
                        <button
                          type="button"
                          onClick={() => onEditItem(item)}
                          className="hidden sm:inline-flex px-2.5 py-1.5 rounded-xl text-xs font-bold text-slate-600 hover:text-indigo-700 hover:bg-indigo-50 transition cursor-pointer"
                        >
                          Edytuj
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRestoreLocal(entry)}
                          className="px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition cursor-pointer"
                        >
                          ↩️ Przywróć
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setOpenRowMenuId((prev) => (prev === item.id ? null : item.id))
                        }
                        aria-expanded={menuOpen}
                        title="Więcej akcji"
                        className="w-8 h-8 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 font-bold text-sm flex items-center justify-center cursor-pointer"
                      >
                        ⋯
                      </button>
                      {menuOpen && renderRowMenu(entry)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Kontekstowy pływający pasek akcji zbiorczych — pojawia się tylko po zaznaczeniu pozycji */}
          {selectedEntries.length > 0 && (
            <div className="sticky bottom-3 z-30 mx-auto max-w-4xl bg-slate-900 text-white rounded-2xl shadow-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <span className="px-2 py-0.5 rounded-full bg-indigo-500 font-black">
                  {selectedEntries.length}
                </span>
                <span className="font-bold">zaznaczono</span>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-slate-300 hover:text-white underline ml-1 cursor-pointer"
                >
                  Anuluj
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleOpenAddIssue(selectedSavableItems)}
                  disabled={selectedSavableItems.length === 0}
                  className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-40 text-xs font-bold transition cursor-pointer"
                >
                  🐙 Wyślij do GitHub ({selectedSavableItems.length})
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteLocalEntries(selectedLocalEntries)}
                  disabled={selectedLocalEntries.length === 0}
                  className="px-3 py-1.5 rounded-xl bg-rose-500/90 hover:bg-rose-500 disabled:opacity-40 text-xs font-bold transition cursor-pointer"
                >
                  🗑️ Usuń lokalnie ({selectedLocalEntries.length})
                </button>
                <button
                  type="button"
                  onClick={() => void handleOpenDeleteIssue(selectedRepoItems)}
                  disabled={selectedRepoItems.length === 0}
                  className="px-3 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-600 disabled:opacity-40 text-xs font-bold transition cursor-pointer"
                >
                  ⚠️ Z GitHub ({selectedRepoItems.length})
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyItemsJson()}
                  disabled={selectedSavableItems.length === 0}
                  className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 text-xs font-bold transition cursor-pointer"
                >
                  📋 JSON
                </button>
                <button
                  type="button"
                  onClick={handleDownloadItemsJson}
                  disabled={selectedSavableItems.length === 0}
                  className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 text-xs font-bold transition cursor-pointer"
                >
                  ⬇️ Pobierz
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: KONFIGURACJA OSÓB (GIST) */}
      {activeTab === 'persons' && (
        <section className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-5">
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

      {/* TAB 3: SYNCHRONIZACJA I KOPIE (GITHUB GIST + PLIK JSON + RESET) */}
      {activeTab === 'easter-eggs' && <EasterEggsAdminTab persons={persons} />}

      {activeTab === 'sync' && (
        <div className="space-y-4">
          {/* Zwarty kokpit statusu + przycisk przewodnika „Po co Gist i jak działa?” */}
          <section className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center text-2xl shrink-0 ${
                    cloudConnected ? 'bg-emerald-100' : 'bg-slate-100'
                  }`}
                >
                  {cloudConnected ? '☁️' : '💾'}
                </span>
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-bold text-slate-800 truncate">
                    {cloudConnected
                      ? `GitHub Gist połączony (${gistId ? `${gistId.slice(0, 8)}…` : 'aktywny'})`
                      : 'Synchronizacja wyłączona (tylko to urządzenie)'}
                  </div>
                  <div className="text-xs text-slate-500">
                    {cloudConnected
                      ? `Ostatni zapis: ${
                          lastUpdatedAt
                            ? new Date(lastUpdatedAt).toLocaleString('pl-PL', {
                                day: 'numeric',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : 'aktywny'
                        } · Historia wersji włączona`
                      : 'Skonfiguruj prywatny GitHub Gist albo pobierz kopię zapasową do pliku JSON'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {cloudConnected && (
                  <button
                    type="button"
                    onClick={() => void handleSyncNow()}
                    disabled={syncBusy || busy}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer"
                  >
                    {syncBusy ? '⏳ Synchronizuję…' : '🔄 Synchronizuj'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSyncGuideOpen((prev) => !prev)}
                  className="px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition cursor-pointer"
                >
                  📖 {syncGuideOpen ? 'Ukryj opis i korzyści' : 'Po co Gist i jak działa?'}
                </button>
              </div>
            </div>

            {syncGuideOpen && (
              <div className="pt-3 border-t border-slate-100 space-y-3">
                <p className="text-xs text-slate-600 leading-relaxed">
                  <b>GitHub Gist</b> to bezpłatna, prywatna przestrzeń na jeden plik JSON na Twoim
                  koncie GitHub (<code className="font-mono">moj-plecaczek.json</code>). Zamiast
                  stawiać osobny serwer czy zakładać nowe konto w aplikacji, używamy Twojego Gist
                  jako bezpiecznej chmury z automatyczną historią każdej zmiany.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 flex items-start gap-2.5">
                    <span className="text-xl leading-none shrink-0 mt-0.5">📱</span>
                    <div>
                      <div className="text-xs font-bold text-slate-800">
                        Wspólna lista na każdym urządzeniu
                      </div>
                      <div className="text-[11px] text-slate-500 leading-relaxed mt-0.5">
                        Telefon i laptop widzą te same elementy, osoby, przypisania oraz szablony
                        wyjazdów.
                      </div>
                    </div>
                  </div>
                  <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 flex items-start gap-2.5">
                    <span className="text-xl leading-none shrink-0 mt-0.5">🔒</span>
                    <div>
                      <div className="text-xs font-bold text-slate-800">
                        Twoje prywatne dane pod pełną kontrolą
                      </div>
                      <div className="text-[11px] text-slate-500 leading-relaxed mt-0.5">
                        Wszystko trafia do tajnego Gist na Twoim koncie GitHub — bez zewnętrznych
                        serwerów.
                      </div>
                    </div>
                  </div>
                  <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 flex items-start gap-2.5">
                    <span className="text-xl leading-none shrink-0 mt-0.5">🕒</span>
                    <div>
                      <div className="text-xs font-bold text-slate-800">
                        Historia wersji (jak wehikuł czasu)
                      </div>
                      <div className="text-[11px] text-slate-500 leading-relaxed mt-0.5">
                        Każdy zapis tworzy nową rewizję Gist — jednym kliknięciem przywrócisz
                        wcześniejszy stan.
                      </div>
                    </div>
                  </div>
                  <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 flex items-start gap-2.5">
                    <span className="text-xl leading-none shrink-0 mt-0.5">👨‍👩‍👧‍👦</span>
                    <div>
                      <div className="text-xs font-bold text-slate-800">
                        Łatwe współdzielenie w rodzinie
                      </div>
                      <div className="text-[11px] text-slate-500 leading-relaxed mt-0.5">
                        Kolejne urządzenie podłączysz tym samym tokenem lub przez ID istniejącego
                        Gist.
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Sub-nawigacja wewnątrz zakładki Synchronizacja i kopie */}
          <div className="flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-2xs">
            {(
              [
                {
                  id: 'setup',
                  label: cloudConnected ? '⚙️ Połączenie i token' : '✨ Skonfiguruj Gist',
                },
                {
                  id: 'history',
                  label: '📜 Historia i stan Gist',
                  badge: cloudConnected && revisions.length > 0 ? revisions.length : undefined,
                },
                { id: 'backup', label: '💾 Plik JSON i Reset' },
              ] as { id: SyncSubTab; label: string; badge?: number }[]
            ).map((sub) => {
              const active = syncSubTab === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSyncSubTab(sub.id)}
                  className={`flex-1 min-w-[150px] px-3 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    active ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span>{sub.label}</span>
                  {sub.badge !== undefined && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none ${
                        active ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {sub.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {message && (
            <p
              className={`text-sm font-semibold px-1 ${
                message.isError ? 'text-rose-600' : 'text-emerald-600'
              }`}
            >
              {message.text}
            </p>
          )}

          {/* SUB-ZAKŁADKA 1: KONFIGURACJA GIST */}
          {syncSubTab === 'setup' && (
            <section className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-5">
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  1. Wybierz sposób połączenia
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSetupMode('new')}
                    className={`text-left p-3.5 rounded-2xl border-2 transition cursor-pointer ${
                      setupMode === 'new'
                        ? 'border-indigo-500 bg-indigo-50/40 shadow-2xs'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-bold text-slate-800">
                        ✨ Nowy lub mój Gist
                      </span>
                      <span
                        className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                          setupMode === 'new'
                            ? 'border-indigo-600 bg-indigo-600'
                            : 'border-slate-300'
                        }`}
                      >
                        {setupMode === 'new' && (
                          <span className="w-1.5 h-1.5 rounded-full bg-white" />
                        )}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      Aplikacja sama znajdzie plik <code className="font-mono">moj-plecaczek.json</code>{' '}
                      na Twoim koncie GitHub albo utworzy nowy tajny Gist.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSetupMode('existing')}
                    className={`text-left p-3.5 rounded-2xl border-2 transition cursor-pointer ${
                      setupMode === 'existing'
                        ? 'border-indigo-500 bg-indigo-50/40 shadow-2xs'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-bold text-slate-800">
                        🔗 Podłącz istniejący Gist (ID)
                      </span>
                      <span
                        className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                          setupMode === 'existing'
                            ? 'border-indigo-600 bg-indigo-600'
                            : 'border-slate-300'
                        }`}
                      >
                        {setupMode === 'existing' && (
                          <span className="w-1.5 h-1.5 rounded-full bg-white" />
                        )}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      Masz już ID Gist z innego konta lub urządzenia? Wklej token i ID, aby
                      pobrać wspólną listę.
                    </p>
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200/80 p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-indigo-900">
                    2. Jak uzyskać Token GitHub (zajmuje ~30 sek.)
                  </span>
                  <a
                    href="https://github.com/settings/tokens/new?description=Moj%20Plecaczek&scopes=gist"
                    target="_blank"
                    rel="noreferrer"
                    className="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-100 text-[11px] font-bold"
                  >
                    Otwórz GitHub Tokens ↗
                  </a>
                </div>
                <ol className="text-xs text-indigo-900/85 space-y-1 list-decimal list-inside leading-relaxed">
                  <li>
                    Kliknij przycisk powyżej (lub na GitHub otwórz{' '}
                    <b>Settings → Developer settings → Personal access tokens (classic)</b>).
                  </li>
                  <li>
                    Zaznacz wyłącznie uprawnienie{' '}
                    <code className="px-1 py-0.5 rounded bg-white border border-indigo-200 font-mono font-bold">
                      gist
                    </code>{' '}
                    i wygeneruj token.
                  </li>
                  <li>
                    Wklej token poniżej
                    {setupMode === 'existing' ? ' oraz podaj ID istniejącego Gist' : ''}.
                  </li>
                </ol>
              </div>

              <div className="max-w-xl space-y-3.5">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Token GitHub (PAT)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type={showToken ? 'text' : 'password'}
                      value={token}
                      onChange={(e) => setTokenInput(e.target.value)}
                      placeholder="ghp_... albo github_pat_..."
                      autoComplete="off"
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-100/90 border border-slate-300 text-xs sm:text-sm font-mono text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowToken((prev) => !prev)}
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-600 cursor-pointer shrink-0"
                    >
                      {showToken ? '🙈 Ukryj' : '👁️ Pokaż'}
                    </button>
                  </div>
                </div>

                {setupMode === 'existing' && (
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                      ID istniejącego Gist
                    </label>
                    <input
                      type="text"
                      value={joinId}
                      onChange={(e) => setJoinId(e.target.value)}
                      placeholder="np. 8a4f29e0c17b3d52a190 (z adresu URL Gist)"
                      autoComplete="off"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100/90 border border-slate-300 text-xs sm:text-sm font-mono text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleConnect()}
                    disabled={busy}
                    className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs sm:text-sm shadow-sm transition cursor-pointer"
                  >
                    {busy
                      ? '⏳ Łączenie…'
                      : setupMode === 'existing'
                        ? '🔗 Połącz z podanym Gist'
                        : '☁️ Połącz / Utwórz Gist'}
                  </button>

                  {cloudConnected && (
                    <button
                      type="button"
                      onClick={handleDisconnect}
                      className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs sm:text-sm transition cursor-pointer"
                    >
                      🔌 Odłącz to urządzenie
                    </button>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* SUB-ZAKŁADKA 2: HISTORIA I STAN GIST */}
          {syncSubTab === 'history' && (
            <section className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4">
              {!cloudConnected ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 p-6 text-center space-y-3">
                  <div className="text-3xl">📜</div>
                  <div className="text-sm font-bold text-slate-700">Brak połączonego Gist</div>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Po połączeniu zobaczysz tutaj informacje o swoim Gist (ID, liczbę zapisanych
                    wersji, ostatnią synchronizację) oraz pełną historię z możliwością przywracania.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSyncSubTab('setup')}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                  >
                    ✨ Przejdź do konfiguracji Gist
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        ID Twojego Gist
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-1">
                        <code className="text-xs font-mono font-bold text-slate-800 truncate">
                          {gistId}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(gistId).then(() => {
                              setMessage({ text: 'Skopiowano ID Gist 📋', isError: false });
                            });
                          }}
                          className="px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
                        >
                          Kopiuj
                        </button>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        Ostatnia synchronizacja
                      </div>
                      <div className="text-xs font-bold text-emerald-700 mt-1">
                        ✓{' '}
                        {lastUpdatedAt
                          ? new Date(lastUpdatedAt).toLocaleString('pl-PL', {
                              day: 'numeric',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : 'aktywna'}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        Format: schema {SCHEMA_VERSION} · Plik prywatny
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        Zawartość kopii w chmurze
                      </div>
                      <div className="text-xs font-bold text-slate-800 mt-1">
                        {items.length} elementów · {persons.length} osób
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        {assignments.length} przypisań · {trips.length} szablonów
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700">
                        Zapisane wersje w GitHub Gist ({revisions.length})
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void loadGistHistory()}
                          disabled={historyState === 'loading'}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                        >
                          🔄 Odśwież
                        </button>
                        {gistId && (
                          <a
                            href={`https://gist.github.com/${gistId}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs font-bold text-indigo-600 hover:text-indigo-800"
                          >
                            Zobacz na GitHubie ↗
                          </a>
                        )}
                      </div>
                    </div>

                    {historyState === 'loading' && (
                      <p className="text-center text-slate-400 py-8 text-xs font-semibold">
                        ⏳ Wczytuję historię wersji z GitHub Gist…
                      </p>
                    )}

                    {historyState === 'error' && (
                      <p className="text-center text-rose-600 py-6 text-xs font-semibold">
                        Nie udało się wczytać historii: {historyError}
                      </p>
                    )}

                    {historyState === 'ready' && revisions.length === 0 && (
                      <p className="text-center text-slate-400 py-6 text-xs">
                        Historia rewizji jest jeszcze pusta.
                      </p>
                    )}

                    {historyState === 'ready' && revisions.length > 0 && (
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white">
                        {revisions.map((rev, idx) => {
                          const isLatest = idx === 0;
                          const when = new Date(rev.committed_at).toLocaleString('pl-PL', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          });
                          return (
                            <div
                              key={rev.version}
                              className="p-3 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50/70"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-bold text-slate-800">{when}</span>
                                  {isLatest && (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                      Aktualna
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  Zmienionych pól: {rev.change_status?.total ?? 0} · rewizja{' '}
                                  <code className="font-mono text-slate-400">
                                    {rev.version.slice(0, 7)}
                                  </code>
                                </div>
                              </div>
                              {!isLatest && (
                                <button
                                  type="button"
                                  disabled={restoringSha !== null}
                                  onClick={() => void handleRestoreGistRevision(rev.version)}
                                  className="px-3 py-1.5 rounded-xl bg-violet-50 hover:bg-violet-100 text-violet-700 border border-violet-200 text-xs font-bold disabled:opacity-50 cursor-pointer"
                                >
                                  {restoringSha === rev.version
                                    ? '⏳ Przywracam…'
                                    : '↩️ Przywróć tę wersję'}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              )}
            </section>
          )}

          {/* SUB-ZAKŁADKA 3: PLIK JSON I RESET */}
          {syncSubTab === 'backup' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <section className="bg-white rounded-3xl border border-slate-200 shadow-2xs p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <span className="text-xl">💾</span>
                  <h3 className="text-base font-bold text-slate-800">
                    Kopia zapasowa w pliku (JSON)
                  </h3>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Pobierz pełną migawkę danych (osoby, katalog elementów, przypisania i szablony
                  wyjazdów) jako plik{' '}
                  <code className="font-mono">moj-plecaczek-kopia.json</code> (schema{' '}
                  {SCHEMA_VERSION}) lub wczytaj ją z dysku. Działa niezależnie od GitHub Gist.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleExport}
                    className="px-4 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 font-bold rounded-xl text-xs sm:text-sm transition cursor-pointer"
                  >
                    ⬇️ Pobierz plik kopii
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs sm:text-sm transition cursor-pointer"
                  >
                    ⬆️ Wczytaj z pliku
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json"
                    className="hidden"
                    onChange={handleImportFile}
                  />
                </div>
              </section>

              <section className="bg-white rounded-3xl border border-rose-200/80 shadow-2xs p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <span className="text-xl">⚠️</span>
                  <h3 className="text-base font-bold text-slate-800">Reset i usuwanie danych</h3>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  <b>Reset aplikacji</b> przywraca domyślne osoby, katalog z{' '}
                  <code className="font-mono">src/data/items.json</code> i startowe przypisania
                  (szablony wyjazdów zostają zachowane). <b>Usunięcie Gist</b> kasuje wyłącznie kopię
                  w chmurze GitHub.
                </p>

                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleResetToDefaults()}
                    disabled={resetBusy || busy || deleteBusy}
                    className="w-full px-4 py-2.5 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 font-bold rounded-xl text-xs sm:text-sm transition flex items-center justify-center gap-2 shadow-2xs disabled:opacity-50 cursor-pointer"
                  >
                    <span>{resetBusy ? '⏳ Resetowanie…' : '🔄'}</span>
                    <span>Zresetuj listę do wersji domyślnej</span>
                  </button>

                  {cloudConnected && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteCloud()}
                      disabled={deleteBusy || busy || resetBusy}
                      className="w-full px-4 py-2.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <span>{deleteBusy ? '⏳ Usuwanie…' : '🗑️'}</span>
                      <span>Trwale usuń Gist z konta GitHub</span>
                    </button>
                  )}
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      {AI_FEATURE_ENABLED && (
        <section className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-3">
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
