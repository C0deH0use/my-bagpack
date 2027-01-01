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
  /** Login autora na GitHubie (dla elementów dodanych przez GitHub Issue/PR) */
  author?: string;
  /** Numer Issue/PR na GitHubie, z którego pochodzi element */
  issueNumber?: number;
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
  /**
   * Główna kategoria wyjazdu, dla której po spakowaniu uruchamia się
   * jednorazowy Easter Egg (10-sekundowa mini-gra).
   * Wartość 'none' wyłącza Easter Egg dla tego wyjazdu.
   */
  easterEggCategoryId?: string;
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

export type EasterEggEngine = 'flight-collect' | 'ski-track' | 'squirrel-run';

export type EasterEggParticleEffect =
  | 'snow'
  | 'sunbeams'
  | 'bubbles'
  | 'leaves'
  | 'sparkles'
  | 'hearts'
  | 'confetti';

export interface EasterEggGame {
  id: string;
  /** Kategoria, do której gra jest na stałe przypisana (np. 'zima', 'narty') */
  categoryId: string;
  name: string;
  description: string;
  engine: EasterEggEngine;
  title: string;
  message: string;
  /** Opcjonalna ścieżka do grafiki w public/easter-eggs/... */
  imageUrl?: string;
  particleEffect: EasterEggParticleEffect;
  accentColor: string;
  fallbackEmoji: string;
  durationSeconds?: number;
}

export interface EasterEggAssignment {
  enabled: boolean;
  gameId: string;
}

export interface EasterEggsConfig {
  version: number;
  /** Dostępne gry zdefiniowane ręcznie w repozytorium */
  games: Record<string, EasterEggGame>;
  /** Domyślne przypisania: klucz `${personId}::${categoryId}` */
  assignments: Record<string, EasterEggAssignment>;
}
