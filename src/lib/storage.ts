import type { PackingItem } from '../types';
import { normalizeItems } from './items';

const STORAGE_KEY = 'kids_packing_list_data_v3';

const OBSOLETE_IDS = new Set([
  '18',  // Pieprz (scalony z 27 Sól, pieprz i przyprawy)
  '173', // Koc turystyczny (zastąpiony przez Koc czarny 7)
  '195', // Pieluszka wielorazowa
  '182', // Pasta truskawkowa (zbędny stary wariant katalogowy)
  '176', // Szczoteczka elektryczna katalogowa (scalona z 144)
  '177', // Szczoteczka dziecięca katalogowa
  '212', // Kubek ze szczoteczkami (zbędny wariant katalogowy)
  '162', // Szumiś (usunięty jako zbędny)
  '174', // Grzebień ze szpikulcem (stary wariant SVG)
  '175', // Szeroki grzebień (stary wariant SVG)
  '185', // Komin sportowy buff (duplikat 94 Szalik / Komin)
  '186', // Elegancki szal / apaszka (stary wariant SVG)
  '51',  // Komin/opaska Marka (scalony z 74 Szalik / Komin)
  '84',  // Komin/opaska Agi (scalony z 94 Szalik / Komin)
  '111', // Komin/opaska Ani (scalony z 143 Szalik / Komin)
  '106', // Grzebień Ani (duplikat 5 Grzebień we Wspólnych)
  '305', // Stara Szczotka do włosów v1 (zastąpiona przez 145)
  '308', // Stary Grzebień v1 (zastąpiony przez 5)
  '202', // Czapka z daszkiem (letnia) (duplikat 103)
  '166', // Czepek różowy (scalony z 165 Czepek Ani)
  '167', // Czepek sportowy Ani (scalony z 165 Czepek Ani)
  '169', // Czepek basenowy wspólny (duplikat czepków osobowych)
  '191', // Polar z misiem (sherpa) (usunięty)
  '192', // Kamizelka polarowa (usunięty)
  '198', // Softshell trekkingowy (turkusowy) (usunięty)
]);

const OBSOLETE_NAMES = new Set([
  'pieprz',
  'grzebień ze szpikulcem',
  'szeroki grzebień',
  'komin sportowy (buff)',
  'elegancki szal / apaszka',
  'czapka z daszkiem (letnia)',
  'polar z misiem (sherpa)',
  'kamizelka polarowa',
  'softshell trekkingowy (turkusowy)',
  'czepek basenowy',
]);

/** Mapowanie wycofanych wariantów na docelowe ID (przeniesienie przypisań/ilości z pamięci) */
const MERGE_TARGET_BY_ID: Record<string, string> = {
  '51': '74',
  '84': '94',
  '111': '143',
  '185': '94',
  '186': '94',
  '106': '5',
  '308': '5',
  '305': '145',
  '202': '103',
  '166': '165',
  '167': '165',
  '191': '129',
  '192': '129',
  '198': '137',
};

function mergeItemProgress(target: PackingItem, source: PackingItem): void {
  for (const catId of source.categoryIds) {
    if (!target.categoryIds.includes(catId)) {
      target.categoryIds.push(catId);
    }
    target.quantities[catId] = Math.max(target.quantities[catId] ?? 0, source.quantities[catId] ?? 1);
  }
  target.packedIn = [...new Set([...target.packedIn, ...source.packedIn])];
  if (source.skippedIn && source.skippedIn.length > 0) {
    const mergedSkipped = [...new Set([...(target.skippedIn ?? []), ...source.skippedIn])];
    if (mergedSkipped.length > 0) target.skippedIn = mergedSkipped;
  }
}

/**
 * Wzbogaca listę rzeczy (z localStorage lub z chmury Gist) o aktualne dane z katalogu domyślnego:
 * 1. Scala wycofane duplikaty (np. Komin/opaska -> Szalik / Komin, warianty grzebieni/szczotek).
 * 2. Dopasowuje po `id`, a pomocniczo po `personId` + `name`.
 * 3. Przypisuje `aiImage` z domyślnych, jeśli w zapisie brakowało lub plik uległ aktualizacji.
 * 4. Synchronizuje kanoniczną nazwę po ID (np. "Lampka - czołówka" -> "Lampka").
 * 5. Uzupełnia brakujący `svgKey` oraz emoji jeśli w zapisie było zastępcze '📦'.
 * 6. Dołącza nowo dodane pozycje z katalogu domyślnego (np. szlafrok, termos obiadowy).
 */
export function enrichWithDefaults(items: PackingItem[], fallback: PackingItem[]): PackingItem[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  for (const item of items) {
    const targetId = MERGE_TARGET_BY_ID[item.id];
    if (!targetId) continue;
    const target = byId.get(targetId);
    if (target) {
      mergeItemProgress(target, item);
    }
  }

  // Usuwamy pozycje wycofane lub scalone ze starych wersji lokalnych
  const cleanedItems = items.filter((item) => {
    if (OBSOLETE_IDS.has(item.id)) return false;
    const lowerName = item.name.trim().toLowerCase();
    if (OBSOLETE_NAMES.has(lowerName)) return false;
    if (item.personId === 'wspolne' && lowerName === 'szalik / komin') return false;
    if (item.personId === 'wspolne' && lowerName === 'szczotka do włosów') {
      const target = byId.get('145');
      if (target) mergeItemProgress(target, item);
      return false;
    }
    if (item.personId === 'ania' && (lowerName === 'czepek różowy' || lowerName === 'czepek sportowy')) {
      const target = byId.get('165');
      if (target) mergeItemProgress(target, item);
      return false;
    }
    return true;
  });

  const fallbackById = new Map(fallback.map((f) => [f.id, f]));
  const fallbackByName = new Map(fallback.map((f) => [`${f.personId}\u0000${f.name.trim().toLowerCase()}`, f]));

  for (const item of cleanedItems) {
    const fb =
      fallbackById.get(item.id) ??
      fallbackByName.get(`${item.personId}\u0000${item.name.trim().toLowerCase()}`);

    if (fb) {
      // Jeśli domyślna rzecz ma aiImage, upewnij się że zapisany element również go posiada
      if (fb.aiImage && (!item.aiImage || item.aiImage.startsWith('/items/'))) {
        item.aiImage = fb.aiImage;
      }
      if (fb.svgKey && !item.svgKey) {
        item.svgKey = fb.svgKey;
      }
      // Aktualizacja kanonicznych nazw dla domyślnych wpisów dopasowanych po ID
      if (fb.id === item.id && fb.name !== item.name) {
        item.name = fb.name;
      }
      if (fb.emoji && (!item.emoji || item.emoji === '📦')) {
        item.emoji = fb.emoji;
      }
      // Jeśli rzecz zyskała nowe precyzyjne kategorie w katalogu (np. narty, wycieczka_szkolna)
      // lub miała tylko generyczną kategorię 'wyjazd' z dawnego Notion:
      const onlyGenericWyjazd = item.categoryIds.length === 1 && item.categoryIds[0] === 'wyjazd';
      if ((onlyGenericWyjazd || item.categoryIds.length === 0) && fb.categoryIds.length > 0) {
        item.categoryIds = [...fb.categoryIds];
        item.quantities = { ...fb.quantities };
      } else {
        for (const catId of fb.categoryIds) {
          if (!item.categoryIds.includes(catId) && (catId === 'narty' || catId === 'wycieczka_szkolna' || catId === 'rower')) {
            item.categoryIds.push(catId);
            item.quantities[catId] = fb.quantities[catId] ?? 1;
          }
        }
      }
    }
  }

  const storedIds = new Set(cleanedItems.map((i) => i.id));
  const storedKeys = new Set(cleanedItems.map((i) => `${i.personId}\u0000${i.name.trim().toLowerCase()}`));
  const newItems = fallback.filter(
    (fb) => !storedIds.has(fb.id) && !storedKeys.has(`${fb.personId}\u0000${fb.name.trim().toLowerCase()}`)
  );

  return newItems.length > 0 ? [...cleanedItems, ...newItems] : cleanedItems;
}

export function loadStoredItems(fallback: PackingItem[]): PackingItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return fallback;
    const stored = normalizeItems(JSON.parse(raw));
    const enriched = enrichWithDefaults(stored, fallback);
    if (JSON.stringify(enriched) !== raw) {
      storeItems(enriched);
    }
    return enriched;
  } catch {
    return fallback;
  }
}

export function storeItems(items: PackingItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // np. tryb prywatny — lista dalej działa w pamięci
  }
}
