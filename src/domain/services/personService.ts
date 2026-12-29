import type { ItemAssignment, Person, TripPreset } from '../entities';

export interface PersonColorPreset {
  id: string;
  label: string;
  color: string;
  dotClass: string;
  svgFilter?: string;
}

export const PERSON_COLOR_PRESETS: PersonColorPreset[] = [
  {
    id: 'indigo',
    label: 'Indygo',
    color: 'bg-indigo-100 text-indigo-800 border-indigo-300',
    dotClass: 'bg-indigo-500',
    svgFilter: 'hue-rotate(210deg) saturate(1.05)',
  },
  {
    id: 'rose',
    label: 'Różowy',
    color: 'bg-rose-100 text-rose-800 border-rose-300',
    dotClass: 'bg-rose-500',
    svgFilter: 'hue-rotate(300deg) saturate(1.05)',
  },
  {
    id: 'amber',
    label: 'Bursztynowy',
    color: 'bg-amber-100 text-amber-800 border-amber-300',
    dotClass: 'bg-amber-500',
    svgFilter: 'hue-rotate(40deg) saturate(1.05)',
  },
  {
    id: 'cyan',
    label: 'Turkusowy',
    color: 'bg-cyan-100 text-cyan-800 border-cyan-300',
    dotClass: 'bg-cyan-500',
    svgFilter: 'hue-rotate(140deg) saturate(1.05)',
  },
  {
    id: 'emerald',
    label: 'Szmaragdowy',
    color: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    dotClass: 'bg-emerald-500',
    svgFilter: 'hue-rotate(110deg) saturate(1.05)',
  },
  {
    id: 'violet',
    label: 'Fioletowy',
    color: 'bg-violet-100 text-violet-800 border-violet-300',
    dotClass: 'bg-violet-500',
    svgFilter: 'hue-rotate(255deg) saturate(1.05)',
  },
  {
    id: 'sky',
    label: 'Błękitny',
    color: 'bg-sky-100 text-sky-800 border-sky-300',
    dotClass: 'bg-sky-500',
    svgFilter: 'hue-rotate(185deg) saturate(1.05)',
  },
  {
    id: 'slate',
    label: 'Szary',
    color: 'bg-slate-100 text-slate-700 border-slate-300',
    dotClass: 'bg-slate-500',
  },
];

export const SHARED_PERSON_ID = 'wspolne';
export const ALL_PERSONS_ID = 'wszyscy';

export const ALL_PERSONS_VIEW: Person = {
  id: ALL_PERSONS_ID,
  name: 'Wszyscy',
  icon: '👥',
  color: 'bg-slate-700 text-white border-slate-700',
};

export function createPersonId(name: string, existing: Person[]): string {
  const base =
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ł/g, 'l')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 24) || 'osoba';

  const used = new Set(existing.map((p) => p.id));
  if (!used.has(base) && base !== ALL_PERSONS_ID && base !== SHARED_PERSON_ID) return base;
  return `${base}_${Date.now().toString(36)}`;
}

export function normalizePersons(raw: unknown, fallback: Person[]): Person[] {
  if (!Array.isArray(raw)) return fallback.map((p) => ({ ...p }));

  const result: Person[] = [];
  const seen = new Set<string>();

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Partial<Person>;
    if (typeof obj.id !== 'string' || !obj.id.trim()) continue;
    if (typeof obj.name !== 'string' || !obj.name.trim()) continue;
    const id = obj.id.trim();
    if (id === ALL_PERSONS_ID || seen.has(id)) continue;
    seen.add(id);

    const isShared = obj.isShared === true || id === SHARED_PERSON_ID;
    result.push({
      id,
      name: obj.name.trim(),
      icon: typeof obj.icon === 'string' && obj.icon.trim() ? obj.icon.trim() : isShared ? '🧳' : '🧑',
      color:
        typeof obj.color === 'string' && obj.color.trim()
          ? obj.color.trim()
          : PERSON_COLOR_PRESETS[0].color,
      ...(typeof obj.svgFilter === 'string' && obj.svgFilter ? { svgFilter: obj.svgFilter } : {}),
      ...(isShared ? { isShared: true } : {}),
    });
  }

  // Zawsze gwarantujemy obecność profilu wspólnego ("wspolne")
  if (!result.some((p) => p.isShared || p.id === SHARED_PERSON_ID)) {
    const sharedFallback = fallback.find((p) => p.isShared || p.id === SHARED_PERSON_ID);
    if (sharedFallback) result.unshift({ ...sharedFallback });
  }

  return result.length > 0 ? result : fallback.map((p) => ({ ...p }));
}

export function getSharedPerson(persons: Person[]): Person {
  return (
    persons.find((p) => p.isShared || p.id === SHARED_PERSON_ID) ?? {
      id: SHARED_PERSON_ID,
      name: 'Wspólne',
      icon: '🧳',
      color: PERSON_COLOR_PRESETS[7].color,
      isShared: true,
    }
  );
}

export function getFamilyMembers(persons: Person[]): Person[] {
  return persons.filter((p) => !p.isShared && p.id !== SHARED_PERSON_ID);
}

export function findPersonById(persons: Person[], id: string): Person {
  return persons.find((p) => p.id === id) ?? getSharedPerson(persons);
}

export function addPerson(
  persons: Person[],
  input: { name: string; icon: string; colorPresetId: string },
): { persons: Person[]; created: Person } {
  const name = input.name.trim();
  const preset = PERSON_COLOR_PRESETS.find((c) => c.id === input.colorPresetId) ?? PERSON_COLOR_PRESETS[0];
  const created: Person = {
    id: createPersonId(name, persons),
    name,
    icon: input.icon.trim() || '🧑',
    color: preset.color,
    ...(preset.svgFilter ? { svgFilter: preset.svgFilter } : {}),
  };
  return { persons: [...persons, created], created };
}

export function updatePerson(
  persons: Person[],
  id: string,
  patch: { name: string; icon: string; colorPresetId?: string },
): Person[] {
  const preset = patch.colorPresetId
    ? PERSON_COLOR_PRESETS.find((c) => c.id === patch.colorPresetId)
    : undefined;
  return persons.map((p) => {
    if (p.id !== id) return p;
    const next: Person = {
      ...p,
      name: patch.name.trim() || p.name,
      icon: patch.icon.trim() || p.icon,
      color: preset ? preset.color : p.color,
    };
    if (preset?.svgFilter) next.svgFilter = preset.svgFilter;
    else if (preset && !preset.svgFilter) delete next.svgFilter;
    return next;
  });
}

export function movePerson(persons: Person[], id: string, direction: -1 | 1): Person[] {
  const shared = getSharedPerson(persons);
  const members = getFamilyMembers(persons);
  const idx = members.findIndex((m) => m.id === id);
  if (idx === -1) return persons;
  const targetIdx = idx + direction;
  if (targetIdx < 0 || targetIdx >= members.length) return persons;

  const reordered = [...members];
  const [moved] = reordered.splice(idx, 1);
  reordered.splice(targetIdx, 0, moved);
  return [shared, ...reordered];
}

export function removePersonCascade(
  persons: Person[],
  assignments: ItemAssignment[],
  trips: TripPreset[],
  id: string,
): { persons: Person[]; assignments: ItemAssignment[]; trips: TripPreset[] } {
  const target = persons.find((p) => p.id === id);
  if (!target || target.isShared || target.id === SHARED_PERSON_ID) {
    return { persons, assignments, trips };
  }

  const nextPersons = persons.filter((p) => p.id !== id);
  const nextAssignments = assignments.filter((a) => a.personId !== id);
  const prefix = `${id}::`;
  const nextTrips = trips.map((trip) => {
    const personIds = trip.personIds.filter((pid) => pid !== id);
    const skippedKeys = trip.skippedKeys.filter((k) => !k.startsWith(prefix));
    const quantities: Record<string, number> = {};
    for (const [k, v] of Object.entries(trip.quantities)) {
      if (!k.startsWith(prefix)) quantities[k] = v;
    }
    const variantOverrides = trip.variantOverrides
      ? Object.fromEntries(Object.entries(trip.variantOverrides).filter(([k]) => !k.startsWith(prefix)))
      : undefined;
    return {
      ...trip,
      personIds,
      skippedKeys,
      quantities,
      ...(variantOverrides && Object.keys(variantOverrides).length > 0 ? { variantOverrides } : {}),
    };
  });

  return { persons: nextPersons, assignments: nextAssignments, trips: nextTrips };
}

export function getColorPresetIdForPerson(person: Person): string {
  return PERSON_COLOR_PRESETS.find((c) => c.color === person.color)?.id ?? PERSON_COLOR_PRESETS[0].id;
}
