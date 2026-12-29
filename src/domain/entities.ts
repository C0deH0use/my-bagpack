export type GraphicSourceKind = 'image' | 'svg' | 'emoji' | 'local';

/**
 * Pojedynczy wariant graficzny elementu.
 * Wszystkie typy grafik (obraz z pliku, wektor SVG, emoji, lokalny cache)
 * używają jednego ujednoliconego pola `src`.
 */
export interface GraphicVariant {
  id: string;
  label?: string;
  /**
   * Źródło grafiki:
   * - "/items/..." lub "https://..." — plik graficzny (JPG/PNG/SVG)
   * - "svg:<klucz>" — wbudowany wektor z svgDrawings.ts
   * - "emoji:<znak>" — emotka tekstowa
   * - "local:<id>" — tymczasowy obrazek base64 w lokalnym magazynie mediów
   */
  src: string;
}

/**
 * Definicja elementu w katalogu (niezależna od osoby i kategorii).
 */
export interface CatalogItem {
  id: string;
  name: string;
  defaultVariantId: string;
  variants: GraphicVariant[];
}

/**
 * Pojedyncza relacja: kto (personId), w jakiej kategorii (categoryId),
 * z jakim wariantem graficznym (variantId), w jakiej ilości i z jakim statusem
 * chce dany element (itemId).
 */
export interface ItemAssignment {
  id: string;
  itemId: string;
  personId: string;
  categoryId: string;
  variantId?: string;
  quantity: number;
  packed: boolean;
  skipped?: boolean;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
}

export interface Person {
  id: string;
  name: string;
  icon: string;
  color: string;
  svgFilter?: string;
  /** true dla profilu "Wspólne" (rzeczy wspólne wszystkich uczestników) */
  isShared?: boolean;
}

/**
 * Szablon / plan wyjazdu — zapisuje zestaw kategorii, uczestników
 * oraz pominięcia/ilości/warianty per relacja `${personId}::${itemId}`.
 */
export interface TripPreset {
  id: string;
  name: string;
  icon: string;
  notes?: string;
  categoryIds: string[];
  personIds: string[];
  includeShared: boolean;
  /** klucze relacji `${personId}::${itemId}` pominiętych w szablonie */
  skippedKeys: string[];
  /** docelowe ilości per `${personId}::${itemId}` */
  quantities: Record<string, number>;
  /** opcjonalne nadpisania wariantu graficznego per `${personId}::${itemId}` */
  variantOverrides?: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export interface PackingCardEntry {
  key: string;
  item: CatalogItem;
  person: Person;
  activeCategoryIds: string[];
  resolvedVariant: GraphicVariant;
  quantity: number;
  isPacked: boolean;
  isSkipped: boolean;
}

export interface VariantDraft {
  id: string;
  label?: string;
  src: string;
  /** true = po zapisie wysłać do GitHub Issue w celu wygenerowania nowej grafiki AI */
  generateAiImage?: boolean;
  imagePrompt?: string;
}

export interface PersonRelationDraft {
  personId: string;
  categoryIds: string[];
  variantId: string;
}

export interface ItemFormValues {
  name: string;
  defaultVariantId: string;
  variants: VariantDraft[];
  relations: PersonRelationDraft[];
}

export type SyncStatus = 'local' | 'saving' | 'saved' | 'loading' | 'error';

export interface ConnectResult {
  ok: boolean;
  message: string;
}
