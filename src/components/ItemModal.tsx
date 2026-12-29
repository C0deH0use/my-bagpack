import { useEffect, useMemo, useState } from 'react';
import type {
  CatalogItem,
  ItemAssignment,
  ItemFormValues,
  Person,
  PersonRelationDraft,
  VariantDraft,
} from '../domain/entities';
import { CATEGORIES } from '../data/categories';
import { EMOJI_LIST } from '../data/emojiList';
import { GALLERY_IMAGES } from '../data/galleryImages';
import { SVG_DRAWINGS } from '../data/svgDrawings';
import { describeGraphicSrc, saveLocalMedia } from '../domain/services/graphicService';
import { AI_FEATURE_ENABLED, isAiConfigured } from '../lib/ai/config';
import { getItemImageUrl } from '../lib/imageUrl';
import { ItemGraphic } from './ItemGraphic';
import { IconCheck, IconClose, IconEdit, IconPlus, IconTrash } from './icons';

interface ItemModalProps {
  open: boolean;
  editingItem: CatalogItem | null;
  persons: Person[];
  assignments: ItemAssignment[];
  defaultCategoryIds: string[];
  defaultPersonId: string;
  onClose: () => void;
  onSubmit: (values: ItemFormValues, id?: string) => void;
}

type ModalTab = 'item' | 'relations';
type RelationSubTab = 'variants' | 'categories';
type GraphicSourceTab = 'gallery' | 'ai' | 'svg' | 'emoji';

export function ItemModal({
  open,
  editingItem,
  persons,
  assignments,
  defaultCategoryIds,
  defaultPersonId,
  onClose,
  onSubmit,
}: ItemModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>('item');
  const [relationSubTab, setRelationSubTab] = useState<RelationSubTab>('variants');
  const [name, setName] = useState('');
  const [variants, setVariants] = useState<VariantDraft[]>([]);
  const [defaultVariantId, setDefaultVariantId] = useState('');
  const [relations, setRelations] = useState<PersonRelationDraft[]>([]);

  // Stan inline wyboru grafiki (otwiera się od razu przy "+ Dodaj wariant graficzny" lub ikonie edycji)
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

  useEffect(() => {
    if (!open) return;

    setActiveTab('item');
    setRelationSubTab(editingItem && editingItem.variants.length > 1 ? 'variants' : 'categories');
    setPickerOpen(false);
    setEditingVariantId(null);
    setVariantLabelDraft('');
    setGallerySearch('');
    setGalleryCategory('all');
    setAiPromptDraft('');
    setAiBusy(false);
    setAiFailure('');
    setAiAvailable(AI_FEATURE_ENABLED && isAiConfigured());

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

      const activeCats = [...defaultCategoryIds];
      const targetPerson = persons.some((p) => p.id === defaultPersonId)
        ? defaultPersonId
        : persons[0]?.id ?? '';
      const nextRelations: PersonRelationDraft[] = persons.map((p) => ({
        personId: p.id,
        categoryIds: p.id === targetPerson ? [...activeCats] : [],
        variantId: initialVariant.id,
      }));
      setRelations(nextRelations);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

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

  if (!open) return null;

  const totalRelationsCount = relations.reduce((sum, r) => sum + r.categoryIds.length, 0);
  const activePeopleCount = relations.filter((r) => r.categoryIds.length > 0).length;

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
    setSourceTab(variant.generateAiImage ? 'ai' : variant.src.startsWith('svg:') ? 'svg' : variant.src.startsWith('emoji:') ? 'emoji' : 'gallery');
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
    setVariants((prev) =>
      prev.map((v) => (v.id === variantId ? { ...v, label } : v)),
    );
  };

  const setPersonVariant = (personId: string, variantId: string) => {
    setRelations((prev) =>
      prev.map((r) => (r.personId === personId ? { ...r, variantId } : r)),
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || variants.length === 0) return;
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
    );
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4 no-print">
      <div className="bg-white rounded-3xl max-w-3xl w-full shadow-2xl border border-slate-100 max-h-[92vh] flex flex-col overflow-hidden">
        {/* Nagłówek modala + 2 zakładki */}
        <div className="px-4 sm:px-6 pt-4 pb-3 border-b border-slate-100 space-y-3 shrink-0">
          <div className="flex justify-between items-center gap-3">
            <h3 className="text-lg sm:text-xl font-bold text-slate-800">
              {editingItem ? 'Edytuj element' : 'Dodaj element'}
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center cursor-pointer transition"
            >
              <IconClose className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-100">
            <button
              type="button"
              onClick={() => setActiveTab('item')}
              className={`py-2 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeTab === 'item'
                  ? 'bg-white text-slate-800 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              🎨 Element i grafiki ({variants.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('relations')}
              className={`py-2 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeTab === 'relations'
                  ? 'bg-white text-slate-800 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              👥 Relacje ({totalRelationsCount})
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
            {activeTab === 'item' ? (
              <>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                    Nazwa elementu
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="np. Odzież termiczna, Jedzenie na podróż..."
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none text-slate-800 font-semibold"
                  />
                </div>

                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold uppercase text-slate-500">
                      Warianty graficzne
                    </label>
                    <button
                      type="button"
                      onClick={openAddVariantPicker}
                      className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition flex items-center gap-1 shadow-xs cursor-pointer"
                    >
                      <IconPlus className="w-3.5 h-3.5" />
                      <span>Dodaj wariant graficzny</span>
                    </button>
                  </div>

                  {/* Panel natychmiastowego wyboru grafiki / Generuj AI */}
                  {pickerOpen && (
                    <div className="p-3.5 rounded-2xl border-2 border-indigo-400 bg-indigo-50/40 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-slate-800">
                          {pickerMode === 'edit'
                            ? 'Zmień grafikę wariantu'
                            : 'Nowy wariant — wybierz grafikę lub wygeneruj AI'}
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
                        placeholder="Etykieta wariantu (opcjonalnie, np. Męska, Biała, Owoce)..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
                            className={`py-1.5 px-2 rounded-lg text-xs font-bold transition cursor-pointer ${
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
                        <div className="p-3.5 rounded-xl border border-indigo-200 bg-white space-y-3">
                          <p className="text-xs text-slate-600 leading-relaxed">
                            Po kliknięciu <strong>Zapisz</strong> otworzymy gotowe GitHub Issue, które
                            wygeneruje ilustrację 2D dla tego wariantu (do czasu zatwierdzenia
                            przyciskiem <strong>Approve</strong> zachowamy ikonę zastępczą).
                          </p>
                          <div className="space-y-1">
                            <label className="block text-[11px] font-bold uppercase text-slate-500">
                              Opis grafiki <span className="normal-case font-medium text-slate-400">(opcjonalnie)</span>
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
                              ✨ {pickerMode === 'edit' ? 'Zapisz generowanie AI dla wariantu' : 'Dodaj wariant z generowaniem AI'}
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

                  {/* Siatka aktualnych wariantów elementu */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {variants.map((variant) => {
                      const isDef = variant.id === defaultVariantId;
                      return (
                        <div
                          key={variant.id}
                          className="rounded-2xl border border-slate-200 bg-slate-50 p-2.5 flex items-center gap-2.5"
                        >
                          <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 flex items-center justify-center p-1 shrink-0 overflow-hidden">
                            {variant.generateAiImage ? (
                              <span className="text-xl" title="Wygeneruje się w GitHub Issue">
                                ✨
                              </span>
                            ) : (
                              <ItemGraphic
                                src={variant.src}
                                alt={variant.label || name}
                                className="w-full h-full object-contain"
                                emojiClassName="text-2xl select-none"
                              />
                            )}
                          </div>

                          <div className="flex-1 min-w-0 space-y-1">
                            <input
                              type="text"
                              value={variant.label ?? ''}
                              onChange={(e) => updateVariantLabel(variant.id, e.target.value)}
                              placeholder="Etykieta wariantu..."
                              className="w-full px-2 py-1 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
              </>
            ) : (
              /* ZAKŁADKA 2: RELACJE — PODSTRONA Z DWOMA ZAKŁADKAMI (WARIANTY / KATEGORIE) */
              <div className="space-y-4">
                {variants.length > 1 && (
                  <div className="flex gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200/80">
                    <button
                      type="button"
                      onClick={() => setRelationSubTab('variants')}
                      className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                        relationSubTab === 'variants'
                          ? 'bg-white text-indigo-700 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      🎨 Dopasowanie wariantu do osoby
                    </button>
                    <button
                      type="button"
                      onClick={() => setRelationSubTab('categories')}
                      className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                        relationSubTab === 'categories'
                          ? 'bg-white text-emerald-700 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      🏷️ Kategorie ({totalRelationsCount})
                    </button>
                  </div>
                )}

                {variants.length > 1 && relationSubTab === 'variants' ? (
                  <div className="space-y-2">
                    <div>
                      <h4 className="text-xs font-bold uppercase text-slate-500">
                        Dopasowanie wariantu do osoby
                      </h4>
                      <p className="text-xs text-slate-400">
                        Kliknij w tabelce, której grafiki używa dana osoba.
                      </p>
                    </div>
                    {(() => {
                      const assignedPersons = persons.filter((person) => {
                        const rel = relations.find((r) => r.personId === person.id);
                        return (rel?.categoryIds.length ?? 0) > 0;
                      });
                      if (assignedPersons.length === 0) {
                        return (
                          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center space-y-2.5">
                            <p className="text-xs font-semibold text-slate-500">
                              Ten element nie jest jeszcze przypisany do żadnej osoby.
                            </p>
                            <button
                              type="button"
                              onClick={() => setRelationSubTab('categories')}
                              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition cursor-pointer"
                            >
                              Przypisz osoby w zakładce Kategorie →
                            </button>
                          </div>
                        );
                      }
                      return (
                        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                          <table
                            className="w-full table-fixed border-collapse text-left"
                            style={{ minWidth: `${112 + variants.length * 64}px` }}
                          >
                            <colgroup>
                              <col className="w-28 sm:w-36" />
                              {variants.map((v) => (
                                <col key={v.id} />
                              ))}
                            </colgroup>
                            <thead className="bg-slate-50">
                              <tr>
                                <th className="sticky left-0 z-10 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-500">
                                  Osoba
                                </th>
                                {variants.map((v) => (
                                  <th
                                    key={v.id}
                                    className="px-1.5 py-2 text-center border-l border-slate-200"
                                  >
                                    <div className="flex flex-col items-center gap-1 min-w-0">
                                      <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 p-0.5 flex items-center justify-center">
                                        <ItemGraphic
                                          src={v.src}
                                          alt={v.label || name}
                                          className="w-full h-full object-contain"
                                          emojiClassName="text-lg select-none"
                                        />
                                      </div>
                                      <span
                                        className="text-[11px] font-bold text-slate-700 truncate w-full px-0.5"
                                        title={v.label || 'Wariant'}
                                      >
                                        {v.label || 'Wariant'}
                                      </span>
                                    </div>
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {assignedPersons.map((person) => {
                                const rel = relations.find((r) => r.personId === person.id);
                                const chosenId = rel?.variantId || defaultVariantId;
                                return (
                                  <tr key={person.id} className="border-t border-slate-200 bg-white">
                                    <td className="sticky left-0 z-10 bg-white px-2.5 py-2 truncate">
                                      <span className="text-xs font-bold text-slate-800 block truncate">
                                        {person.icon} {person.name}
                                      </span>
                                    </td>
                                    {variants.map((v) => {
                                      const chosen = v.id === chosenId;
                                      return (
                                        <td
                                          key={v.id}
                                          className="px-1.5 py-1.5 text-center border-l border-slate-200"
                                        >
                                          <button
                                            type="button"
                                            onClick={() => setPersonVariant(person.id, v.id)}
                                            className={`mx-auto w-8 h-8 rounded-xl border flex items-center justify-center text-xs font-black transition cursor-pointer ${
                                              chosen
                                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                                : 'bg-slate-50 text-transparent border-slate-200 hover:border-indigo-400'
                                            }`}
                                          >
                                            <IconCheck className="w-3.5 h-3.5" />
                                          </button>
                                        </td>
                                      );
                                    })}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div>
                      <h4 className="text-xs font-bold uppercase text-slate-500">Kategorie</h4>
                      <p className="text-xs text-slate-400">
                        Zaznacz w tabelce, dla kogo i w jakich kategoriach element ma być pakowany.
                      </p>
                    </div>

                    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                      <table
                        className="w-full table-fixed border-collapse text-left"
                        style={{ minWidth: `${112 + CATEGORIES.length * 56 + 48}px` }}
                      >
                        <colgroup>
                          <col className="w-28 sm:w-36" />
                          {CATEGORIES.map((cat) => (
                            <col key={cat.id} />
                          ))}
                          <col className="w-12" />
                        </colgroup>
                        <thead className="bg-slate-50">
                          <tr>
                            <th className="sticky left-0 z-10 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-500">
                              Osoba
                            </th>
                            {CATEGORIES.map((cat) => (
                              <th
                                key={cat.id}
                                title={cat.name}
                                className="px-1 py-2 text-center border-l border-slate-200"
                              >
                                <div className="flex flex-col items-center gap-0.5 min-w-0">
                                  <span className="text-base leading-none">{cat.icon}</span>
                                  <span className="text-[10px] font-bold text-slate-600 truncate w-full px-0.5">
                                    {cat.id === 'wycieczka_szkolna' ? 'Szkoła' : cat.name}
                                  </span>
                                </div>
                              </th>
                            ))}
                            <th
                              title="Zaznacz lub odznacz wszystkie kategorie dla osoby"
                              className="px-1 py-2 text-center border-l border-slate-200 text-[10px] font-bold text-slate-400"
                            >
                              All
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {persons.map((person) => {
                            const rel = relations.find((r) => r.personId === person.id);
                            const selectedCats = rel?.categoryIds ?? [];
                            const allSelected = selectedCats.length === CATEGORIES.length;
                            return (
                              <tr key={person.id} className="border-t border-slate-200 bg-white">
                                <td className="sticky left-0 z-10 bg-white px-2.5 py-2 truncate">
                                  <div className="flex items-center justify-between gap-1 min-w-0">
                                    <span className="text-xs font-bold text-slate-800 truncate">
                                      {person.icon} {person.name}
                                    </span>
                                    <span className="text-[10px] font-bold text-slate-400 shrink-0">
                                      {selectedCats.length}
                                    </span>
                                  </div>
                                </td>
                                {CATEGORIES.map((cat) => {
                                  const on = selectedCats.includes(cat.id);
                                  return (
                                    <td
                                      key={cat.id}
                                      className="px-1 py-1.5 text-center border-l border-slate-200"
                                    >
                                      <button
                                        type="button"
                                        onClick={() => togglePersonCategory(person.id, cat.id)}
                                        aria-pressed={on}
                                        title={`${person.name}: ${cat.name}`}
                                        className={`mx-auto w-8 h-8 rounded-xl border flex items-center justify-center transition cursor-pointer ${
                                          on
                                            ? 'bg-emerald-500 text-white border-emerald-500 shadow-xs'
                                            : 'bg-slate-50 text-transparent border-slate-200 hover:border-indigo-400'
                                        }`}
                                      >
                                        <IconCheck className="w-3.5 h-3.5" />
                                      </button>
                                    </td>
                                  );
                                })}
                                <td className="px-1 py-1.5 text-center border-l border-slate-200">
                                  <button
                                    type="button"
                                    onClick={() => toggleAllCategoriesForPerson(person.id)}
                                    title={
                                      allSelected
                                        ? `Odznacz wszystkie dla: ${person.name}`
                                        : `Zaznacz wszystkie dla: ${person.name}`
                                    }
                                    className={`mx-auto px-1.5 h-7 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                                      allSelected
                                        ? 'bg-indigo-100 text-indigo-700 border-indigo-300'
                                        : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                                    }`}
                                  >
                                    {allSelected ? '−' : '+'}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="px-4 sm:px-6 py-3.5 border-t border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span className="text-xs text-slate-500 font-semibold">
              {variants.length} graf. · {activePeopleCount} os. · {totalRelationsCount} przypisań
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition cursor-pointer"
              >
                Anuluj
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl text-sm shadow-md transition cursor-pointer"
              >
                Zapisz element
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
