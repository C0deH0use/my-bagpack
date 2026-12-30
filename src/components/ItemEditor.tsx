import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  CatalogItem,
  ItemAssignment,
  ItemFormValues,
  Person,
  PersonRelationDraft,
  VariantDraft,
} from '../domain/entities';
import { CATEGORIES } from '../data/categories';
import { DEFAULT_ITEMS } from '../data/defaultItems';
import { EMOJI_LIST } from '../data/emojiList';
import { GALLERY_IMAGES } from '../data/galleryImages';
import { SVG_DRAWINGS } from '../data/svgDrawings';
import { describeGraphicSrc, saveLocalMedia } from '../domain/services/graphicService';
import { toRepoCustomItem } from '../infra/githubIssueExport';
import { AI_FEATURE_ENABLED, isAiConfigured } from '../lib/ai/config';
import { getItemImageUrl } from '../lib/imageUrl';
import { ItemGraphic } from './ItemGraphic';
import { IconCheck, IconClose, IconEdit, IconPlus, IconReset, IconTrash } from './icons';

interface ItemEditorProps {
  editingItem: CatalogItem | null;
  persons: Person[];
  assignments: ItemAssignment[];
  defaultCategoryIds: string[];
  defaultPersonId: string;
  backLabel?: string;
  onCancel: () => void;
  onSubmit: (
    values: ItemFormValues,
    id?: string,
    options?: { sendToGitHub?: boolean },
  ) => void;
  onResetToRepo?: (repoItem: CatalogItem) => void;
  onDeleteLocal?: (item: CatalogItem) => void;
  onDeleteFromGitHub?: (item: CatalogItem) => void;
}

type RelationViewMode = 'by-person' | 'by-category';
type GraphicSourceTab = 'gallery' | 'ai' | 'svg' | 'emoji';

const REPO_BASELINE_BY_ID = new Map(DEFAULT_ITEMS.map((i) => [i.id, i]));

function formatCategoryCount(count: number): string {
  if (count === 0) return 'nie przypisano';
  if (count === 1) return '1 kategoria';
  if (count >= 2 && count <= 4) return `${count} kategorie`;
  return `${count} kategorii`;
}

export function ItemEditor({
  editingItem,
  persons,
  assignments,
  defaultCategoryIds,
  defaultPersonId,
  backLabel = '← Katalog',
  onCancel,
  onSubmit,
  onResetToRepo,
  onDeleteLocal,
  onDeleteFromGitHub,
}: ItemEditorProps) {
  const [relationView, setRelationView] = useState<RelationViewMode>('by-person');
  const [name, setName] = useState('');
  const [variants, setVariants] = useState<VariantDraft[]>([]);
  const [defaultVariantId, setDefaultVariantId] = useState('');
  const [relations, setRelations] = useState<PersonRelationDraft[]>([]);

  // Inline wybór grafiki (bez zagnieżdżonego modala)
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerMode, setPickerMode] = useState<'add' | 'edit'>('add');
  const [editingVariantId, setEditingVariantId] = useState<string | null>(null);
  const [variantLabelDraft, setVariantLabelDraft] = useState('');
  const [sourceTab, setSourceTab] = useState<GraphicSourceTab>('gallery');
  const [gallerySearch, setGallerySearch] = useState('');
  const [galleryCategory, setGalleryCategory] = useState('all');
  const [aiPromptDraft, setAiPromptDraft] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiFailure, setAiFailure] = useState('');
  const [aiAvailable, setAiAvailable] = useState(false);

  // Menu zapisu i akcji w górnym pasku
  const [saveMenuOpen, setSaveMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [previewVariant, setPreviewVariant] = useState<VariantDraft | null>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    setPickerOpen(false);
    setEditingVariantId(null);
    setVariantLabelDraft('');
    setGallerySearch('');
    setGalleryCategory('all');
    setAiPromptDraft('');
    setAiBusy(false);
    setAiFailure('');
    setAiAvailable(AI_FEATURE_ENABLED && isAiConfigured());
    setSaveMenuOpen(false);
    setMoreMenuOpen(false);

    if (editingItem) {
      setName(editingItem.name);
      const nextVariants: VariantDraft[] = editingItem.variants.map((v) => ({
        id: v.id,
        label: v.label,
        src: v.src,
      }));
      setVariants(nextVariants);
      const defId = editingItem.defaultVariantId || nextVariants[0]?.id || 'default';
      setDefaultVariantId(defId);

      const itemAssignments = assignments.filter((a) => a.itemId === editingItem.id);
      const nextRelations: PersonRelationDraft[] = persons.map((p) => {
        const rows = itemAssignments.filter((a) => a.personId === p.id);
        const categoryIds = [...new Set(rows.map((r) => r.categoryId))];
        const chosenVariant = rows.find((r) => r.variantId)?.variantId ?? defId;
        return {
          personId: p.id,
          categoryIds,
          variantId: nextVariants.some((v) => v.id === chosenVariant) ? chosenVariant : defId,
        };
      });
      setRelations(nextRelations);
    } else {
      setName('');
      const initialVariant: VariantDraft = {
        id: 'default',
        src: `emoji:${EMOJI_LIST[0]}`,
      };
      setVariants([initialVariant]);
      setDefaultVariantId(initialVariant.id);

      const targetPerson = persons.some((p) => p.id === defaultPersonId)
        ? defaultPersonId
        : persons[0]?.id ?? '';
      const nextRelations: PersonRelationDraft[] = persons.map((p) => ({
        personId: p.id,
        categoryIds: p.id === targetPerson ? [...defaultCategoryIds] : [],
        variantId: initialVariant.id,
      }));
      setRelations(nextRelations);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingItem?.id]);

  useEffect(() => {
    if (!saveMenuOpen && !moreMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (actionsRef.current && !actionsRef.current.contains(e.target as Node)) {
        setSaveMenuOpen(false);
        setMoreMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSaveMenuOpen(false);
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [saveMenuOpen, moreMenuOpen]);

  const galleryCategories = useMemo(
    () => ['all', ...Array.from(new Set(GALLERY_IMAGES.map((img) => img.category)))],
    [],
  );

  const filteredGalleryImages = useMemo(() => {
    const q = gallerySearch.trim().toLowerCase();
    return GALLERY_IMAGES.filter((img) => {
      const matchesCat = galleryCategory === 'all' || img.category === galleryCategory;
      const matchesQuery =
        !q ||
        img.name.toLowerCase().includes(q) ||
        img.category.toLowerCase().includes(q) ||
        img.id.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [gallerySearch, galleryCategory]);

  const repoBaseline = editingItem ? REPO_BASELINE_BY_ID.get(editingItem.id) : undefined;
  const inRepo = Boolean(repoBaseline);

  const hasUnsentChanges = useMemo(() => {
    if (!editingItem || !repoBaseline) return true;
    const draftItem: CatalogItem = {
      id: editingItem.id,
      name: name.trim() || editingItem.name,
      defaultVariantId: variants.some((v) => v.id === defaultVariantId)
        ? defaultVariantId
        : variants[0]?.id ?? 'default',
      variants: variants.map((v) => ({
        id: v.id,
        ...(v.label?.trim() ? { label: v.label.trim() } : {}),
        src: v.src,
      })),
    };
    return (
      JSON.stringify(toRepoCustomItem(draftItem)) !==
      JSON.stringify(toRepoCustomItem(repoBaseline))
    );
  }, [editingItem, repoBaseline, name, variants, defaultVariantId]);

  const handleResetToRepo = () => {
    if (!editingItem || !repoBaseline) return;
    if (
      !window.confirm(
        `Przywrócić „${repoBaseline.name}” do wersji bazowej z GitHub (src/data/items.json)?\n\nLokalne zmiany nazwy i wariantów zostaną cofnięte.`,
      )
    ) {
      return;
    }
    const nextVariants: VariantDraft[] = repoBaseline.variants.map((v) => ({
      id: v.id,
      label: v.label,
      src: v.src,
    }));
    const defId = repoBaseline.defaultVariantId || nextVariants[0]?.id || 'default';
    setName(repoBaseline.name);
    setVariants(nextVariants);
    setDefaultVariantId(defId);
    setRelations((prev) =>
      prev.map((rel) => ({
        ...rel,
        variantId: nextVariants.some((v) => v.id === rel.variantId) ? rel.variantId : defId,
      })),
    );
    setMoreMenuOpen(false);
    setSaveMenuOpen(false);
    onResetToRepo?.(repoBaseline);
  };

  const openAddVariantPicker = () => {
    setPickerMode('add');
    setEditingVariantId(null);
    setVariantLabelDraft('');
    setAiPromptDraft('');
    setSourceTab('gallery');
    setPickerOpen(true);
  };

  const openEditVariantPicker = (variant: VariantDraft) => {
    setPickerMode('edit');
    setEditingVariantId(variant.id);
    setVariantLabelDraft(variant.label ?? '');
    setAiPromptDraft(variant.imagePrompt ?? '');
    setSourceTab(
      variant.generateAiImage
        ? 'ai'
        : variant.src.startsWith('svg:')
          ? 'svg'
          : variant.src.startsWith('emoji:')
            ? 'emoji'
            : 'gallery',
    );
    setPickerOpen(true);
  };

  const commitVariantChoice = (
    src: string,
    suggestedLabel?: string,
    aiOptions?: { generateAiImage?: boolean; imagePrompt?: string },
  ) => {
    const cleanLabel = variantLabelDraft.trim() || suggestedLabel?.trim() || undefined;

    if (pickerMode === 'edit' && editingVariantId) {
      setVariants((prev) =>
        prev.map((v) => {
          if (v.id !== editingVariantId) return v;
          return {
            ...v,
            ...(cleanLabel ? { label: cleanLabel } : {}),
            src: aiOptions?.generateAiImage ? v.src : src,
            ...(aiOptions?.generateAiImage
              ? {
                  generateAiImage: true,
                  ...(aiOptions.imagePrompt ? { imagePrompt: aiOptions.imagePrompt } : {}),
                }
              : { generateAiImage: false, imagePrompt: undefined }),
          };
        }),
      );
    } else {
      const newId = `v-${Date.now().toString(36)}`;
      const nextVariant: VariantDraft = {
        id: newId,
        ...(cleanLabel ? { label: cleanLabel } : {}),
        src,
        ...(aiOptions?.generateAiImage
          ? {
              generateAiImage: true,
              ...(aiOptions.imagePrompt ? { imagePrompt: aiOptions.imagePrompt } : {}),
            }
          : {}),
      };
      setVariants((prev) => [...prev, nextVariant]);
    }

    setPickerOpen(false);
    setEditingVariantId(null);
  };

  const handleBrowserGenerateAi = async () => {
    const query = (aiPromptDraft.trim() || name.trim()).trim();
    if (!AI_FEATURE_ENABLED || !query || aiBusy) return;
    setAiBusy(true);
    setAiFailure('');
    try {
      const { generateItemPicture } = await import('../lib/ai/imageGraph');
      const result = await generateItemPicture(query);
      if (result.image) {
        const localSrc = saveLocalMedia(`ai_${Date.now().toString(36)}`, result.image);
        commitVariantChoice(localSrc, variantLabelDraft.trim() || undefined);
      } else {
        setAiFailure(result.failure || 'Nie udało się narysować obrazka.');
      }
    } catch (e) {
      setAiFailure(e instanceof Error ? e.message : String(e));
    } finally {
      setAiBusy(false);
    }
  };

  const removeVariant = (variantId: string) => {
    if (variants.length <= 1) return;
    const remaining = variants.filter((v) => v.id !== variantId);
    const nextDefault =
      defaultVariantId === variantId ? remaining[0].id : defaultVariantId;
    setVariants(remaining);
    setDefaultVariantId(nextDefault);
    setRelations((prev) =>
      prev.map((r) => (r.variantId === variantId ? { ...r, variantId: nextDefault } : r)),
    );
    if (editingVariantId === variantId) {
      setPickerOpen(false);
      setEditingVariantId(null);
    }
  };

  const updateVariantLabel = (variantId: string, label: string) => {
    setVariants((prev) => prev.map((v) => (v.id === variantId ? { ...v, label } : v)));
  };

  const setPersonVariant = (personId: string, variantId: string) => {
    setRelations((prev) =>
      prev.map((r) => {
        if (r.personId !== personId || r.categoryIds.length === 0) return r;
        return { ...r, variantId };
      }),
    );
  };

  const togglePersonCategory = (personId: string, categoryId: string) => {
    setRelations((prev) =>
      prev.map((r) => {
        if (r.personId !== personId) return r;
        const has = r.categoryIds.includes(categoryId);
        return {
          ...r,
          categoryIds: has
            ? r.categoryIds.filter((c) => c !== categoryId)
            : [...r.categoryIds, categoryId],
        };
      }),
    );
  };

  const toggleAllCategoriesForPerson = (personId: string) => {
    setRelations((prev) =>
      prev.map((r) => {
        if (r.personId !== personId) return r;
        const allSelected = r.categoryIds.length === CATEGORIES.length;
        return {
          ...r,
          categoryIds: allSelected ? [] : CATEGORIES.map((c) => c.id),
        };
      }),
    );
  };

  const toggleAllPersonsForCategory = (categoryId: string) => {
    const allSelected = persons.every((p) =>
      relations.find((r) => r.personId === p.id)?.categoryIds.includes(categoryId),
    );
    setRelations((prev) =>
      prev.map((r) => {
        if (allSelected) {
          return { ...r, categoryIds: r.categoryIds.filter((c) => c !== categoryId) };
        }
        if (r.categoryIds.includes(categoryId)) return r;
        return { ...r, categoryIds: [...r.categoryIds, categoryId] };
      }),
    );
  };

  const submitWithOptions = (sendToGitHub = false) => {
    const trimmed = name.trim();
    if (!trimmed) {
      formRef.current?.reportValidity();
      return;
    }
    if (variants.length === 0) return;

    setSaveMenuOpen(false);
    setMoreMenuOpen(false);
    onSubmit(
      {
        name: trimmed,
        defaultVariantId: variants.some((v) => v.id === defaultVariantId)
          ? defaultVariantId
          : variants[0].id,
        variants,
        relations,
      },
      editingItem?.id,
      { sendToGitHub },
    );
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitWithOptions(false);
  };

  return (
    <main className="max-w-6xl mx-auto px-4 mt-4 pb-16 space-y-4 no-print">
      {/* Górny pasek edytora: Powrót, nazwa, pochodzenie/autor, zjednoczony Zapisz | ▾ oraz menu ⋯ */}
      <div className="bg-white/95 backdrop-blur-sm rounded-3xl border border-slate-200 shadow-xs px-4 py-3 flex flex-wrap items-center justify-between gap-3 sticky top-[61px] z-20">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs sm:text-sm rounded-xl transition shrink-0 cursor-pointer"
          >
            {backLabel}
          </button>
          <div className="min-w-0 space-y-1">
            <h2 className="text-base sm:text-lg font-bold text-slate-800 truncate leading-tight">
              {name.trim() || (editingItem ? editingItem.name : 'Nowy element')}
            </h2>
            <div className="flex flex-wrap items-center gap-1.5">
              {!editingItem || !inRepo ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                  ✨ Nowy — nieopublikowany na GitHub
                </span>
              ) : editingItem.author ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  🐙 Autor: @{editingItem.author}
                  {editingItem.issueNumber ? ` (#${editingItem.issueNumber})` : ''}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                  ⚙️ Katalog bazowy
                </span>
              )}

              {editingItem && inRepo && hasUnsentChanges && (
                <>
                  <span
                    title="Masz zmiany względem pliku src/data/items.json na GitHub"
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                    <span>Zaktualizowany (do wysyłki)</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleResetToRepo}
                    title="Cofnij lokalne zmiany i przywróć wersję z src/data/items.json na GitHub"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition cursor-pointer"
                  >
                    <IconReset className="w-3 h-3" />
                    <span>Resetuj</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        <div ref={actionsRef} className="flex items-center gap-1.5 shrink-0 ml-auto relative">
          <div className="inline-flex rounded-xl shadow-xs">
            <button
              type="button"
              onClick={() => submitWithOptions(false)}
              className="px-3.5 py-2 rounded-l-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold transition cursor-pointer"
            >
              ✓ Zapisz
            </button>
            <button
              type="button"
              onClick={() => {
                setSaveMenuOpen((prev) => !prev);
                setMoreMenuOpen(false);
              }}
              aria-expanded={saveMenuOpen}
              title="Więcej opcji zapisu (np. Zapisz i wyślij do GitHub)"
              className="px-2 py-2 rounded-r-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold border-l border-indigo-500/60 transition cursor-pointer"
            >
              ▾
            </button>
          </div>

          {saveMenuOpen && (
            <div className="absolute right-10 top-12 w-68 bg-white rounded-2xl border border-slate-200 shadow-2xl py-1.5 z-40 text-left">
              <button
                type="button"
                onClick={() => submitWithOptions(false)}
                className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-start gap-2.5 cursor-pointer"
              >
                <span className="text-sm mt-0.5">✓</span>
                <div>
                  <div className="text-xs font-bold text-slate-800">Zapisz lokalnie i w chmurze</div>
                  <div className="text-[11px] text-slate-400">
                    Zapisuje zmiany na urządzeniu i w Gist
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => submitWithOptions(true)}
                className="w-full px-3.5 py-2 text-left hover:bg-indigo-50 flex items-start gap-2.5 cursor-pointer"
              >
                <span className="text-sm mt-0.5">🐙</span>
                <div>
                  <div className="text-xs font-bold text-indigo-700">
                    Zapisz i wyślij do GitHub
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Zapisuje zmiany i otwiera Issue dla items.json
                  </div>
                </div>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setMoreMenuOpen((prev) => !prev);
              setSaveMenuOpen(false);
            }}
            aria-expanded={moreMenuOpen}
            title="Więcej akcji"
            className="w-9 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 font-bold text-sm flex items-center justify-center cursor-pointer"
          >
            ⋯
          </button>

          {moreMenuOpen && (
            <div className="absolute right-0 top-12 w-68 bg-white rounded-2xl border border-slate-200 shadow-2xl py-1.5 z-40 text-left">
              <button
                type="button"
                onClick={() => submitWithOptions(true)}
                className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-start gap-2.5 cursor-pointer"
              >
                <span className="text-sm mt-0.5">🐙</span>
                <div>
                  <div className="text-xs font-bold text-slate-800">Zapisz i wyślij do GitHub</div>
                  <div className="text-[11px] text-slate-400">
                    Opublikuj w src/data/items.json
                  </div>
                </div>
              </button>

              {editingItem && inRepo && hasUnsentChanges && (
                <button
                  type="button"
                  onClick={handleResetToRepo}
                  className="w-full px-3.5 py-2 text-left hover:bg-amber-50 flex items-start gap-2.5 cursor-pointer"
                >
                  <IconReset className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-amber-800">
                      Przywróć wersję z GitHub
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Cofnij lokalne zmiany do src/data/items.json
                    </div>
                  </div>
                </button>
              )}

              {editingItem && (onDeleteLocal || (inRepo && onDeleteFromGitHub)) && (
                <div className="my-1 border-t border-slate-100" />
              )}

              {editingItem && onDeleteLocal && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    onDeleteLocal(editingItem);
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-rose-50 flex items-start gap-2.5 cursor-pointer"
                >
                  <span className="text-sm mt-0.5">🗑️</span>
                  <div>
                    <div className="text-xs font-bold text-rose-700">Usuń tylko lokalnie</div>
                    <div className="text-[11px] text-slate-400">
                      Znika z tego urządzenia i chmury Gist
                    </div>
                  </div>
                </button>
              )}

              {editingItem && inRepo && onDeleteFromGitHub && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    onDeleteFromGitHub(editingItem);
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-rose-50 flex items-start gap-2.5 cursor-pointer"
                >
                  <span className="text-sm mt-0.5">⚠️</span>
                  <div>
                    <div className="text-xs font-bold text-rose-700">Usuń trwale z GitHub</div>
                    <div className="text-[11px] text-slate-400">
                      Otwiera Issue DELETE dla src/data/items.json
                    </div>
                  </div>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <form ref={formRef} onSubmit={handleFormSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEWA KOLUMNA: Nazwa i warianty graficzne */}
        <section className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-4">
          <div>
            <label
              htmlFor="item-editor-name"
              className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5"
            >
              Nazwa elementu
            </label>
            <input
              id="item-editor-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="np. Odzież termiczna, Jedzenie na podróż..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100/90 border border-slate-300 text-sm font-bold text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition shadow-inner"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Warianty graficzne ({variants.length})
              </span>
              <button
                type="button"
                onClick={openAddVariantPicker}
                className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition flex items-center gap-1 cursor-pointer"
              >
                <IconPlus className="w-3.5 h-3.5" />
                <span>Dodaj wariant</span>
              </button>
            </div>

            {pickerOpen && (
              <div className="p-3.5 rounded-2xl border-2 border-indigo-400 bg-indigo-50/40 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-800">
                    {pickerMode === 'edit'
                      ? 'Zmień grafikę wariantu'
                      : 'Nowy wariant — wybierz grafikę lub AI'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPickerOpen(false);
                      setEditingVariantId(null);
                    }}
                    className="text-xs font-bold text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    Anuluj ✕
                  </button>
                </div>

                <input
                  type="text"
                  value={variantLabelDraft}
                  onChange={(e) => setVariantLabelDraft(e.target.value)}
                  placeholder="Etykieta wariantu (opcjonalnie, np. Męska, Biała)..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-white rounded-xl border border-slate-200">
                  {(
                    [
                      ['gallery', `🌟 Galeria (${GALLERY_IMAGES.length})`],
                      ['ai', '✨ Wygeneruj AI'],
                      ['svg', `✏️ Wektor (${Object.keys(SVG_DRAWINGS).length})`],
                      ['emoji', `😀 Emoji (${EMOJI_LIST.length})`],
                    ] as const
                  ).map(([tabKey, label]) => (
                    <button
                      key={tabKey}
                      type="button"
                      onClick={() => setSourceTab(tabKey)}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                        sourceTab === tabKey
                          ? 'bg-indigo-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {sourceTab === 'gallery' && (
                  <div className="space-y-2">
                    <div className="relative">
                      <input
                        type="text"
                        value={gallerySearch}
                        onChange={(e) => setGallerySearch(e.target.value)}
                        placeholder="🔍 Szukaj ilustracji..."
                        className="w-full text-xs px-3 py-2 pr-7 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      {gallerySearch && (
                        <button
                          type="button"
                          onClick={() => setGallerySearch('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs px-1 cursor-pointer"
                        >
                          ✕
                        </button>
                      )}
                    </div>

                    <div className="flex gap-1.5 overflow-x-auto py-0.5 text-[11px] no-scrollbar">
                      {galleryCategories.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setGalleryCategory(cat)}
                          className={`px-2.5 py-1 rounded-lg shrink-0 font-medium transition cursor-pointer ${
                            galleryCategory === cat
                              ? 'bg-indigo-600 text-white'
                              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {cat === 'all' ? 'Wszystkie' : cat}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-52 overflow-y-auto pr-1">
                      {filteredGalleryImages.map((img) => (
                        <button
                          key={img.id}
                          type="button"
                          onClick={() => commitVariantChoice(img.url, img.name)}
                          className="flex flex-col items-center p-2 rounded-xl bg-white border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40 transition cursor-pointer"
                        >
                          <div className="w-12 h-12 flex items-center justify-center mb-1">
                            <img
                              src={getItemImageUrl(img.url)}
                              alt={img.name}
                              className="w-full h-full object-contain"
                            />
                          </div>
                          <span className="text-[10px] font-semibold text-slate-700 text-center line-clamp-2 leading-tight">
                            {img.name}
                          </span>
                        </button>
                      ))}
                      {filteredGalleryImages.length === 0 && (
                        <div className="col-span-full py-6 text-center text-xs text-slate-400 space-y-2">
                          <div>Brak ilustracji pasujących do „{gallerySearch}”</div>
                          <button
                            type="button"
                            onClick={() => setSourceTab('ai')}
                            className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold text-xs cursor-pointer"
                          >
                            ✨ Wygeneruj przez AI
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {sourceTab === 'ai' && (
                  <div className="p-3 rounded-xl border border-indigo-200 bg-white space-y-3">
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Wybierz <strong>Zapisz i wyślij do GitHub</strong>, aby otworzyć gotowe Issue,
                      które wygeneruje ilustrację 2D dla tego wariantu (do czasu akceptacji zachowamy
                      ikonę zastępczą).
                    </p>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold uppercase text-slate-500">
                        Opis grafiki{' '}
                        <span className="normal-case font-medium text-slate-400">(opcjonalnie)</span>
                      </label>
                      <textarea
                        rows={2}
                        maxLength={400}
                        value={aiPromptDraft}
                        onChange={(e) => setAiPromptDraft(e.target.value)}
                        placeholder="np. ciemnozielone, srebrna klamra, otwarte wnętrze, bez napisów..."
                        className="w-full px-3 py-2 rounded-xl border border-indigo-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 text-xs text-slate-800 resize-y"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          commitVariantChoice(
                            `emoji:${EMOJI_LIST[0]}`,
                            variantLabelDraft.trim() || undefined,
                            {
                              generateAiImage: true,
                              imagePrompt: aiPromptDraft.trim() || undefined,
                            },
                          )
                        }
                        className="flex-1 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition cursor-pointer"
                      >
                        ✨{' '}
                        {pickerMode === 'edit'
                          ? 'Zleć generowanie AI dla wariantu'
                          : 'Dodaj wariant z generowaniem AI'}
                      </button>
                      {AI_FEATURE_ENABLED && aiAvailable && (
                        <button
                          type="button"
                          disabled={aiBusy || (!name.trim() && !aiPromptDraft.trim())}
                          onClick={() => void handleBrowserGenerateAi()}
                          className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                        >
                          {aiBusy ? '🎨 Maluję…' : '🎨 Od razu w przeglądarce'}
                        </button>
                      )}
                    </div>
                    {aiFailure && <p className="text-xs text-rose-600 font-semibold">{aiFailure}</p>}
                  </div>
                )}

                {sourceTab === 'svg' && (
                  <div className="max-h-52 overflow-y-auto p-2 border border-slate-200 rounded-xl bg-white">
                    <div className="grid grid-cols-5 gap-1.5">
                      {Object.entries(SVG_DRAWINGS).map(([key, svg]) => (
                        <button
                          key={key}
                          type="button"
                          title={key}
                          onClick={() => commitVariantChoice(`svg:${key}`, key)}
                          className="h-12 p-1.5 rounded-xl border border-transparent hover:border-indigo-400 hover:bg-indigo-50 cursor-pointer flex items-center justify-center"
                          dangerouslySetInnerHTML={{ __html: svg }}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {sourceTab === 'emoji' && (
                  <div className="max-h-52 overflow-y-auto p-2 border border-slate-200 rounded-xl bg-white">
                    <div className="grid grid-cols-6 gap-1.5">
                      {EMOJI_LIST.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => commitVariantChoice(`emoji:${emoji}`)}
                          className="text-2xl p-2 rounded-xl border border-transparent hover:border-indigo-400 hover:bg-indigo-50 cursor-pointer"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              {variants.map((variant) => {
                const isDef = variant.id === defaultVariantId;
                return (
                  <div
                    key={variant.id}
                    className={`rounded-2xl border p-2.5 flex items-center gap-2.5 ${
                      isDef ? 'border-indigo-300 bg-indigo-50/30' : 'border-slate-200 bg-slate-50/70'
                    }`}
                  >
                    {variant.generateAiImage ? (
                      <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 flex items-center justify-center p-1 shrink-0 overflow-hidden">
                        <span className="text-xl" title="Wygeneruje się w GitHub Issue">
                          ✨
                        </span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPreviewVariant(variant)}
                        title="Kliknij, aby powiększyć grafikę"
                        aria-label={`Powiększ grafikę: ${variant.label || name}`}
                        className="w-11 h-11 rounded-xl bg-white border border-slate-200 hover:border-indigo-400 flex items-center justify-center p-1 shrink-0 overflow-hidden cursor-zoom-in transition"
                      >
                        <ItemGraphic
                          src={variant.src}
                          alt={variant.label || name}
                          className="w-full h-full object-contain"
                          emojiClassName="text-2xl select-none"
                        />
                      </button>
                    )}

                    <div className="flex-1 min-w-0 space-y-1">
                      <input
                        type="text"
                        value={variant.label ?? ''}
                        onChange={(e) => updateVariantLabel(variant.id, e.target.value)}
                        placeholder="Etykieta wariantu..."
                        className="w-full px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDefaultVariantId(variant.id)}
                          title={
                            variant.generateAiImage
                              ? 'Zlecono generowanie AI'
                              : describeGraphicSrc(variant.src)
                          }
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-lg transition cursor-pointer ${
                            isDef
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-500 hover:bg-slate-200'
                          }`}
                        >
                          {isDef ? '★ Domyślny' : '☆ Domyślny'}
                        </button>

                        <button
                          type="button"
                          onClick={() => openEditVariantPicker(variant)}
                          title="Zmień grafikę"
                          aria-label="Zmień grafikę"
                          className="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:border-indigo-400 text-slate-600 hover:text-indigo-600 flex items-center justify-center ml-auto cursor-pointer transition"
                        >
                          <IconEdit className="w-3.5 h-3.5" />
                        </button>

                        {variants.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeVariant(variant.id)}
                            title="Usuń wariant"
                            aria-label="Usuń wariant"
                            className="w-7 h-7 rounded-lg text-rose-500 hover:bg-rose-50 flex items-center justify-center cursor-pointer transition"
                          >
                            <IconTrash className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* PRAWA KOLUMNA: Przypisania Wg osób / Wg kategorii (wszystko widoczne, wariant wyszarzony gdy brak kategorii) */}
        <section className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-800">Kto i gdzie pakuje?</h3>
              <p className="text-xs text-slate-500">
                Wszystkie osoby i kategorie widoczne od razu — wybierz wygodny układ.
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 text-xs font-bold">
              <button
                type="button"
                onClick={() => setRelationView('by-person')}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  relationView === 'by-person'
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                👥 Wg osób
              </button>
              <button
                type="button"
                onClick={() => setRelationView('by-category')}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  relationView === 'by-category'
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                🏷️ Wg kategorii
              </button>
            </div>
          </div>

          {relationView === 'by-person' ? (
            <div className="space-y-2.5">
              {persons.map((person) => {
                const rel = relations.find((r) => r.personId === person.id);
                const selectedCats = rel?.categoryIds ?? [];
                const hasCats = selectedCats.length > 0;
                const allSelected = selectedCats.length === CATEGORIES.length;
                const chosenVariantId = rel?.variantId || defaultVariantId;

                return (
                  <div
                    key={person.id}
                    className={`rounded-2xl border p-3 sm:p-3.5 space-y-2.5 transition ${
                      hasCats
                        ? 'border-slate-200 bg-white shadow-2xs'
                        : 'border-slate-200/80 bg-slate-50/70'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-lg leading-none">{person.icon}</span>
                        <span className="text-xs sm:text-sm font-bold text-slate-800">
                          {person.name}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            hasCats
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200/70 text-slate-500'
                          }`}
                        >
                          {formatCategoryCount(selectedCats.length)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleAllCategoriesForPerson(person.id)}
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-lg transition cursor-pointer ${
                          allSelected
                            ? 'bg-indigo-100 text-indigo-700 hover:bg-indigo-200'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {allSelected ? 'Odznacz wszystkie' : 'Wszystkie'}
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {CATEGORIES.map((cat) => {
                        const on = selectedCats.includes(cat.id);
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            aria-pressed={on}
                            onClick={() => togglePersonCategory(person.id, cat.id)}
                            className={`px-2.5 py-1 rounded-xl border text-[11px] sm:text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                              on
                                ? 'bg-emerald-500 text-white border-emerald-500 shadow-2xs'
                                : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300'
                            }`}
                          >
                            <span>{cat.icon}</span>
                            <span>{cat.name}</span>
                          </button>
                        );
                      })}
                    </div>

                    {variants.length > 1 && (
                      <div
                        aria-disabled={!hasCats}
                        className={`pt-2.5 border-t border-slate-100 transition ${
                          hasCats ? '' : 'opacity-40 grayscale pointer-events-none select-none'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Wariant graficzny dla: {person.name}
                          </span>
                          {!hasCats && (
                            <span className="text-[11px] font-semibold text-slate-400">
                              (wybierz minimum 1 kategorię)
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {variants.map((v) => {
                            const selected = v.id === chosenVariantId;
                            return (
                              <button
                                key={v.id}
                                type="button"
                                disabled={!hasCats}
                                onClick={() => setPersonVariant(person.id, v.id)}
                                className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer ${
                                  selected && hasCats
                                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                                }`}
                              >
                                <span className="w-5 h-5 rounded bg-white/90 flex items-center justify-center shrink-0">
                                  {v.generateAiImage ? (
                                    <span className="text-xs leading-none" title="Wygeneruje się w GitHub Issue">
                                      ✨
                                    </span>
                                  ) : (
                                    <ItemGraphic
                                      src={v.src}
                                      alt={v.label || name}
                                      className="w-full h-full object-contain"
                                      emojiClassName="text-sm select-none"
                                    />
                                  )}
                                </span>
                                <span>{v.label || 'Wariant'}</span>
                                {selected && hasCats && <IconCheck className="w-3 h-3" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {CATEGORIES.map((cat) => {
                  const allOn = persons.every((p) =>
                    relations.find((r) => r.personId === p.id)?.categoryIds.includes(cat.id),
                  );
                  return (
                    <div
                      key={cat.id}
                      className="rounded-2xl border border-slate-200 bg-white p-3 space-y-2 shadow-2xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-base leading-none">{cat.icon}</span>
                          <span className="text-xs font-bold text-slate-800">{cat.name}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleAllPersonsForCategory(cat.id)}
                          className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                        >
                          {allOn ? 'Odznacz' : 'Wszyscy'}
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {persons.map((person) => {
                          const on =
                            relations
                              .find((r) => r.personId === person.id)
                              ?.categoryIds.includes(cat.id) ?? false;
                          return (
                            <button
                              key={person.id}
                              type="button"
                              aria-pressed={on}
                              onClick={() => togglePersonCategory(person.id, cat.id)}
                              className={`px-2 py-1 rounded-xl border text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
                                on
                                  ? `${person.color} ring-1 ring-indigo-500`
                                  : 'bg-slate-50 text-slate-400 border-slate-200 hover:text-slate-700'
                              }`}
                            >
                              <span>{person.icon}</span>
                              <span>{person.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {variants.length > 1 && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Wariant graficzny dla osoby
                  </div>
                  <div className="space-y-1.5">
                    {persons.map((person) => {
                      const rel = relations.find((r) => r.personId === person.id);
                      const hasCats = (rel?.categoryIds.length ?? 0) > 0;
                      const chosenVariantId = rel?.variantId || defaultVariantId;
                      return (
                        <div
                          key={person.id}
                          aria-disabled={!hasCats}
                          className={`flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl bg-white border border-slate-200 transition ${
                            hasCats ? '' : 'opacity-40 grayscale pointer-events-none select-none'
                          }`}
                        >
                          <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                            <span>{person.icon}</span>
                            <span>{person.name}</span>
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {variants.map((v) => {
                              const selected = v.id === chosenVariantId;
                              return (
                                <button
                                  key={v.id}
                                  type="button"
                                  disabled={!hasCats}
                                  onClick={() => setPersonVariant(person.id, v.id)}
                                  className={`px-2 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                                    selected && hasCats
                                      ? 'bg-indigo-600 text-white border-indigo-600'
                                      : 'bg-slate-50 text-slate-600 border-slate-200'
                                  }`}
                                >
                                  <span className="w-4 h-4 rounded flex items-center justify-center shrink-0">
                                    {v.generateAiImage ? (
                                      <span className="text-[11px] leading-none" title="Wygeneruje się w GitHub Issue">
                                        ✨
                                      </span>
                                    ) : (
                                      <ItemGraphic
                                        src={v.src}
                                        alt={v.label || name}
                                        className="w-full h-full object-contain"
                                        emojiClassName="text-xs select-none"
                                      />
                                    )}
                                  </span>
                                  <span>{v.label || 'Wariant'}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </form>

      {previewVariant && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4 sm:p-8 cursor-zoom-out"
          onClick={() => setPreviewVariant(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`Powiększona grafika: ${previewVariant.label || name}`}
        >
          <button
            type="button"
            onClick={() => setPreviewVariant(null)}
            aria-label="Zamknij podgląd"
            className="fixed top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition cursor-pointer"
          >
            <IconClose className="w-5 h-5" />
          </button>
          <div
            className="w-full h-full max-w-[85vw] max-h-[85vh] bg-white rounded-3xl p-6 sm:p-10 flex flex-col items-center justify-center gap-3 shadow-2xl"
            onClick={(e) => {
              e.stopPropagation();
              setPreviewVariant(null);
            }}
          >
            <div className="flex-1 min-h-0 w-full flex items-center justify-center">
              <ItemGraphic
                src={previewVariant.src}
                alt={previewVariant.label || name}
                className="w-full h-full object-contain select-none"
                emojiClassName="text-[min(36vw,36vh)] leading-none select-none"
              />
            </div>
            {(previewVariant.label || name) && (
              <span className="text-sm font-bold text-slate-700">
                {previewVariant.label || name}
              </span>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
