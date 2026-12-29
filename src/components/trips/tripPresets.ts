import type { Person } from '../../domain/entities';
import { getFamilyMembers } from '../../domain/services/personService';

export interface QuickTripPreset {
  id: string;
  label: string;
  icon: string;
  desc: string;
  categoryIds: string[];
  /** Jeśli podane, wybierze osoby o pasujących imionach/ID; puste = wszyscy domownicy */
  targetMemberIds?: string[];
  includeShared: boolean;
  suggestedEasterEggCategoryId: string;
}

export const TRIP_EMOJIS = [
  '🧳',
  '🏖️',
  '⛰️',
  '⛷️',
  '🚲',
  '🏕️',
  '✈️',
  '🚗',
  '🏊‍♀️',
  '🎒',
  '🌳',
  '🏙️',
  '🎄',
  '☀️',
  '❄️',
];

export const QUICK_TRIP_PRESETS: QuickTripPreset[] = [
  {
    id: 'summer',
    label: 'Wakacje letnie',
    icon: '🏖️',
    desc: 'Wyjazd + Lato + Basen · Wszyscy',
    categoryIds: ['wyjazd', 'lato', 'basen'],
    includeShared: true,
    suggestedEasterEggCategoryId: 'lato',
  },
  {
    id: 'ski',
    label: 'Ferie na nartach',
    icon: '⛷️',
    desc: 'Wyjazd + Zima + Narty · Wszyscy',
    categoryIds: ['wyjazd', 'zima', 'narty'],
    includeShared: true,
    suggestedEasterEggCategoryId: 'narty',
  },
  {
    id: 'weekend',
    label: 'Weekend rodzinny',
    icon: '🚗',
    desc: 'Wyjazd + Spacer · Wszyscy',
    categoryIds: ['wyjazd', 'spacer'],
    includeShared: true,
    suggestedEasterEggCategoryId: 'wyjazd',
  },
  {
    id: 'bike',
    label: 'Wypad rowerowy',
    icon: '🚲',
    desc: 'Rower + Spacer · Bez noclegu',
    categoryIds: ['rower', 'spacer'],
    includeShared: true,
    suggestedEasterEggCategoryId: 'rower',
  },
  {
    id: 'school',
    label: 'Wycieczka szkolna',
    icon: '🎒',
    desc: 'Wycieczka + Spacer · Plecak szkolny',
    categoryIds: ['wycieczka_szkolna', 'spacer'],
    targetMemberIds: ['ania'],
    includeShared: false,
    suggestedEasterEggCategoryId: 'wycieczka_szkolna',
  },
  {
    id: 'pool',
    label: 'Wyjście na basen',
    icon: '🏊‍♀️',
    desc: 'Basen · Szybki plecak',
    categoryIds: ['basen'],
    includeShared: true,
    suggestedEasterEggCategoryId: 'basen',
  },
];

export function resolvePresetPersonIds(preset: QuickTripPreset, persons: Person[]): string[] {
  const family = getFamilyMembers(persons);
  const allIds = family.map((m) => m.id);
  if (!preset.targetMemberIds || preset.targetMemberIds.length === 0) {
    return allIds;
  }
  const matched = family
    .filter((m) => preset.targetMemberIds!.includes(m.id))
    .map((m) => m.id);
  return matched.length > 0 ? matched : allIds;
}
