export interface PackingItem {
  id: string;
  /** właściciel rzeczy (id osoby z PERSONS) — w czyim kontekście ją pakujemy */
  personId: string;
  /** kategorie, do których rzecz jest przypisana (≥1) */
  categoryIds: string[];
  /** ilość wybierana OSOBNO dla każdej kategorii (klucz = id kategorii) */
  quantities: Record<string, number>;
  /** kategorie, w których rzecz jest już spakowana */
  packedIn: string[];
  /** kategorie, w których rzecz jest tymczasowo pominięta na ten wyjazd */
  skippedIn?: string[];
  name: string;
  svgKey: string;
  emoji: string;
  /** obrazek AI (data URL) wygenerowany przez Gemini — pokazywany zamiast SVG/emoji */
  aiImage?: string;
  /** true = rzecz dodana ręcznie przez użytkownika (trwale zachowywana przy resecie do domyślnych) */
  isCustom?: boolean;
}

/**
 * Szablon / plan wyjazdu — zestaw gotowych ustawień (kategorie, osoba,
 * które rzeczy brać / pominąć oraz ilości), który można zapisać w jednym miejscu
 * i zastosować jednym kliknięciem na dowolnym urządzeniu.
 */
export interface TripPreset {
  id: string;
  name: string;
  /** ikonka wyjazdu (emoji) */
  icon: string;
  /** opcjonalny krótki plan / itinerarium wyjazdu */
  notes?: string;
  /** kategorie aktywowane po zastosowaniu szablonu */
  categoryIds: string[];
  /** uczestnicy wyjazdu (id członków rodziny z FAMILY_MEMBERS; pusta tablica = tylko wspólne) */
  personIds: string[];
  /** czy dołączać rzeczy wspólne */
  includeShared: boolean;
  /** identyfikatory rzeczy POMINIĘTYCH w tym szablonie (reszta z wybranych kategorii = brana) */
  skippedItemIds: string[];
  /** docelowe ilości dla rzeczy (klucz = item.id) */
  quantities: Record<string, number>;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  /** klasy Tailwinda dla aktywnej zakładki */
  color: string;
}

/**
 * Osoba = kontekst pakowania ("kto pakuje"). Każdy członek rodziny
 * pakuje się samodzielnie; "Wspólne" trzyma rzeczy wspólne dla wszystkich.
 */
export interface Person {
  id: string;
  name: string;
  icon: string;
  /** klasy Tailwinda dla aktywnego chipa */
  color: string;
  /** filtr CSS przesuwający kolory rysunku rzeczy tej osoby — tymczasowo, do czasu obrazków AI */
  svgFilter?: string;
}

export type SyncStatus = 'local' | 'saving' | 'saved' | 'loading' | 'error';

/** Wynik próby połączenia z chmurą (do pokazania w ustawieniach) */
export interface ConnectResult {
  ok: boolean;
  message: string;
}
