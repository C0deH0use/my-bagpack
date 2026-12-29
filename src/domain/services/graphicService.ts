import type { CatalogItem, GraphicSourceKind, GraphicVariant } from '../entities';
import { SVG_DRAWINGS } from '../../data/svgDrawings';
import { getItemImageUrl } from '../../lib/imageUrl';

const LOCAL_MEDIA_STORAGE_KEY = 'mpc_local_media_v1';
const FALLBACK_VARIANT: GraphicVariant = { id: 'default', src: 'emoji:📦' };

export function getGraphicKind(src: string): GraphicSourceKind {
  if (src.startsWith('emoji:')) return 'emoji';
  if (src.startsWith('svg:')) return 'svg';
  if (src.startsWith('local:')) return 'local';
  return 'image';
}

export function isValidGraphicSrc(src: unknown): src is string {
  return typeof src === 'string' && src.trim().length > 0;
}

export function getEmojiValue(src: string): string {
  if (!src.startsWith('emoji:')) return '📦';
  return src.slice('emoji:'.length).trim() || '📦';
}

export function getSvgKey(src: string): string {
  if (!src.startsWith('svg:')) return '';
  return src.slice('svg:'.length).trim();
}

export function svgKeyToDataUrl(svgKey: string): string {
  const raw = SVG_DRAWINGS[svgKey];
  if (!raw) return '';
  const withNs = raw.includes('xmlns=')
    ? raw
    : raw.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
  return `data:image/svg+xml;utf8,${encodeURIComponent(withNs)}`;
}

/* ---------- Lokalny magazyn obrazków base64 (poza głównym JSON/Gist) ---------- */

function readMediaMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(LOCAL_MEDIA_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function writeMediaMap(map: Record<string, string>): void {
  try {
    localStorage.setItem(LOCAL_MEDIA_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignorujemy w trybie prywatnym / przy przekroczeniu limitu
  }
}

export function saveLocalMedia(mediaId: string, dataUrl: string): string {
  const cleanId = mediaId.replace(/[^a-zA-Z0-9_-]/g, '');
  const map = readMediaMap();
  map[cleanId] = dataUrl;
  writeMediaMap(map);
  return `local:${cleanId}`;
}

export function getLocalMedia(src: string): string {
  if (!src.startsWith('local:')) return '';
  const id = src.slice('local:'.length);
  return readMediaMap()[id] ?? '';
}

export function deleteLocalMedia(src: string): void {
  if (!src.startsWith('local:')) return;
  const id = src.slice('local:'.length);
  const map = readMediaMap();
  if (!(id in map)) return;
  delete map[id];
  writeMediaMap(map);
}

/**
 * Zamienia dowolne `src` typu obraz/wektor/lokalne na URL możliwy do wyświetlenia w `<img>`.
 * Dla `emoji:...` zwraca pusty string (renderowane natywnie jako tekst albo przez svg fallback).
 */
export function resolveGraphicImageUrl(src: string): string {
  const kind = getGraphicKind(src);
  if (kind === 'emoji') return '';
  if (kind === 'svg') return svgKeyToDataUrl(getSvgKey(src));
  if (kind === 'local') return getLocalMedia(src);
  return getItemImageUrl(src);
}

/** Rozwija `local:<id>` do surowego `data:image/...` na potrzeby eksportu lub GitHub Issue. */
export function resolveExportableSrc(src: string): string {
  if (src.startsWith('local:')) {
    return getLocalMedia(src) || src;
  }
  return src;
}

export function resolveVariantForItem(item: CatalogItem, variantId?: string): GraphicVariant {
  if (variantId) {
    const exact = item.variants.find((v) => v.id === variantId);
    if (exact) return exact;
  }
  const def = item.variants.find((v) => v.id === item.defaultVariantId);
  return def ?? item.variants[0] ?? FALLBACK_VARIANT;
}

export function describeGraphicSrc(src: string): string {
  const kind = getGraphicKind(src);
  if (kind === 'emoji') return `Emoji: ${getEmojiValue(src)}`;
  if (kind === 'svg') return `Wektor: ${getSvgKey(src)}`;
  if (kind === 'local') return 'Lokalny obrazek AI';
  return 'Ilustracja 2D';
}

export function normalizeVariants(
  rawVariants: unknown,
  rawDefaultVariantId?: unknown,
): { variants: GraphicVariant[]; defaultVariantId: string } {
  const result: GraphicVariant[] = [];
  const seenIds = new Set<string>();

  if (Array.isArray(rawVariants)) {
    rawVariants.forEach((entry, index) => {
      if (!entry || typeof entry !== 'object') return;
      const obj = entry as Partial<GraphicVariant>;
      if (!isValidGraphicSrc(obj.src)) return;

      let id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `v-${index + 1}`;
      if (seenIds.has(id)) id = `${id}-${index + 1}`;
      seenIds.add(id);

      const label = typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim() : undefined;
      result.push({
        id,
        ...(label ? { label } : {}),
        src: obj.src.trim(),
      });
    });
  }

  if (result.length === 0) {
    result.push({ ...FALLBACK_VARIANT });
  }

  const defaultVariantId =
    typeof rawDefaultVariantId === 'string' && result.some((v) => v.id === rawDefaultVariantId)
      ? rawDefaultVariantId
      : result[0].id;

  return { variants: result, defaultVariantId };
}
