import type { Person } from '../domain/entities';
import {
  ALL_PERSONS_ID,
  ALL_PERSONS_VIEW,
  PERSON_COLOR_PRESETS,
  SHARED_PERSON_ID,
} from '../domain/services/personService';

export { ALL_PERSONS_ID, ALL_PERSONS_VIEW, SHARED_PERSON_ID };

export const DEFAULT_SHARED_PERSON: Person = {
  id: SHARED_PERSON_ID,
  name: 'Wspólne',
  icon: '🧳',
  color: PERSON_COLOR_PRESETS[7].color,
  isShared: true,
};

/**
 * Startowy zestaw profili osób używany wyłącznie przy pierwszym uruchomieniu
 * (albo po resecie do ustawień fabrycznych). Właściwa lista osób żyje w
 * konfiguracji użytkownika w localStorage / GitHub Gist.
 */
export const DEFAULT_FAMILY_MEMBERS: Person[] = [
  {
    id: 'marek',
    name: 'Marek',
    icon: '👨',
    color: PERSON_COLOR_PRESETS[0].color,
    svgFilter: PERSON_COLOR_PRESETS[0].svgFilter,
  },
  {
    id: 'aga',
    name: 'Aga',
    icon: '👩',
    color: PERSON_COLOR_PRESETS[1].color,
    svgFilter: PERSON_COLOR_PRESETS[1].svgFilter,
  },
  {
    id: 'ania',
    name: 'Ania',
    icon: '👧',
    color: PERSON_COLOR_PRESETS[2].color,
    svgFilter: PERSON_COLOR_PRESETS[2].svgFilter,
  },
  {
    id: 'tymek',
    name: 'Tymek',
    icon: '👶',
    color: PERSON_COLOR_PRESETS[3].color,
    svgFilter: PERSON_COLOR_PRESETS[3].svgFilter,
  },
];

export const DEFAULT_PERSONS: Person[] = [DEFAULT_SHARED_PERSON, ...DEFAULT_FAMILY_MEMBERS];
