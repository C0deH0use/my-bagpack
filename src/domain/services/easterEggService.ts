import rawConfig from '../../data/easterEggs.json';
import type {
  Category,
  EasterEggAssignment,
  EasterEggGame,
  EasterEggsConfig,
  Person,
} from '../entities';

const LOCAL_ASSIGNMENTS_KEY = 'mpc_easter_egg_assignments_v2';
const CLAIMED_EGGS_KEY = 'mpc_easter_egg_claimed_v1';

export const DEFAULT_EASTER_EGGS_CONFIG = rawConfig as EasterEggsConfig;

export function easterEggKey(personId: string, categoryId: string): string {
  return `${personId}::${categoryId}`;
}

export function getAvailableEasterEggGames(): EasterEggGame[] {
  return Object.values(DEFAULT_EASTER_EGGS_CONFIG.games ?? {});
}

export function getAvailableEasterEggGamesForCategory(categoryId: string): EasterEggGame[] {
  return getAvailableEasterEggGames().filter((g) => g.categoryId === categoryId);
}

export function getEasterEggGameById(gameId: string | undefined): EasterEggGame | null {
  if (!gameId) return null;
  return DEFAULT_EASTER_EGGS_CONFIG.games?.[gameId] ?? null;
}

export function loadLocalEasterEggAssignments(): Record<string, EasterEggAssignment> {
  try {
    const raw = localStorage.getItem(LOCAL_ASSIGNMENTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, EasterEggAssignment>;
  } catch {
    return {};
  }
}

export function saveLocalEasterEggAssignments(
  assignments: Record<string, EasterEggAssignment>,
): void {
  try {
    localStorage.setItem(LOCAL_ASSIGNMENTS_KEY, JSON.stringify(assignments));
  } catch {
    // ignorujemy w trybie prywatnym
  }
}

export function getMergedEasterEggAssignments(
  localOverrides: Record<string, EasterEggAssignment> = loadLocalEasterEggAssignments(),
): Record<string, EasterEggAssignment> {
  return {
    ...(DEFAULT_EASTER_EGGS_CONFIG.assignments ?? {}),
    ...localOverrides,
  };
}

export function resolveEasterEggGame(
  person: Person,
  category: Category,
  localOverrides?: Record<string, EasterEggAssignment>,
): EasterEggGame | null {
  const assignments = getMergedEasterEggAssignments(localOverrides);
  const key = easterEggKey(person.id, category.id);
  const assignment = assignments[key];
  if (!assignment || !assignment.enabled || !assignment.gameId) {
    return null;
  }
  const game = getEasterEggGameById(assignment.gameId);
  if (!game || game.categoryId !== category.id) {
    return null;
  }
  return game;
}

/* ---------- Śledzenie jednorazowego użycia per (wyjazd, osoba, kategoria) ---------- */

export function claimedEasterEggKey(
  tripId: string,
  personId: string,
  categoryId: string,
): string {
  return `${tripId}::${personId}::${categoryId}`;
}

export function loadClaimedEasterEggs(): Set<string> {
  try {
    const raw = localStorage.getItem(CLAIMED_EGGS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((s): s is string => typeof s === 'string' && s.length > 0));
  } catch {
    return new Set();
  }
}

export function hasClaimedEasterEgg(
  tripId: string,
  personId: string,
  categoryId: string,
): boolean {
  return loadClaimedEasterEggs().has(claimedEasterEggKey(tripId, personId, categoryId));
}

export function markEasterEggClaimed(
  tripId: string,
  personId: string,
  categoryId: string,
): void {
  try {
    const claimed = loadClaimedEasterEggs();
    claimed.add(claimedEasterEggKey(tripId, personId, categoryId));
    localStorage.setItem(CLAIMED_EGGS_KEY, JSON.stringify([...claimed]));
  } catch {
    // ignorujemy w trybie prywatnym
  }
}

/**
 * Zwraca wybraną główną kategorię wyjazdu, dla której ma pojawić się jednorazowy Easter Egg.
 * Konfiguracja jest opcjonalna: jeśli nie wybrano konkretnej kategorii, zwraca null.
 */
export function resolveTripMainEasterEggCategoryId(
  categoryIds: string[],
  explicitCategoryId?: string,
): string | null {
  if (!explicitCategoryId || explicitCategoryId === 'none') return null;
  if (categoryIds.includes(explicitCategoryId)) {
    return explicitCategoryId;
  }
  return null;
}
