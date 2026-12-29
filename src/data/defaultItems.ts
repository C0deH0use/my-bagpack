import type { CatalogItem } from '../domain/entities';
import itemsRaw from './items.json';
import { normalizeCatalogItems } from '../domain/services/catalogService';

export const DEFAULT_ITEMS: CatalogItem[] = normalizeCatalogItems(itemsRaw);

export const REPO_ALL_ITEM_IDS = new Set(DEFAULT_ITEMS.map((i) => i.id));
