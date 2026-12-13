import { createId } from '../library/id';
import {
  FAVORITES_SHELF_NAMES,
  normalizeShelfName,
  nextShelfColor,
  nextShelfOrder,
  shelfNamesEqual,
} from '../library/shelf-actions';
import {
  FAVORITES_SHELF_ID,
  SHELF_COLORS,
  type Shelf,
  type ShelfColor,
} from '../models';
import { isValidDateValue } from './values';

export interface ShelfImportInput {
  id?: string;
  name: string;
  color?: ShelfColor;
  order?: number;
  createdAt?: string;
}

export interface ShelfResolver {
  /** New shelves that have to be created; existing ones are not included. */
  readonly created: readonly Shelf[];
  resolveId(id: string): string | undefined;
  resolveName(name: string, source?: ShelfImportInput): string | undefined;
  isKnown(id: string): boolean;
}

export interface ShelfResolverOptions {
  existingShelves: readonly Shelf[];
  locale: string;
  now: string;
  createId?: () => string;
}

export function createShelfResolver(options: ShelfResolverOptions): ShelfResolver {
  const existing = [...options.existingShelves];
  const created: Shelf[] = [];
  const mappedIds = new Map<string, string>();
  const createShelfId = options.createId ?? createId;

  const all = (): readonly Shelf[] => [...existing, ...created];

  const findById = (id: string): Shelf | undefined =>
    existing.find((shelf) => shelf.id === id) ?? created.find((shelf) => shelf.id === id);

  const findByNormalizedName = (name: string): Shelf | undefined => {
    const normalized = normalizeShelfName(name);

    return all().find(
      (shelf) =>
        shelf.kind === 'custom' &&
        !!shelf.name &&
        shelfNamesEqual(shelf.name, normalized, options.locale),
    );
  };

  const isFavoritesName = (name: string): boolean =>
    FAVORITES_SHELF_NAMES.some((favorite) =>
      shelfNamesEqual(favorite, name, options.locale),
    );

  const remember = (sourceId: string | undefined, localId: string): void => {
    if (sourceId) {
      mappedIds.set(sourceId, localId);
    }
  };

  const nextId = (): string => {
    const used = new Set([...all().map((shelf) => shelf.id), FAVORITES_SHELF_ID]);

    for (;;) {
      const id = createShelfId();

      if (!used.has(id) && !mappedIds.has(id)) {
        return id;
      }
    }
  };

  return {
    created,

    resolveId(id: string): string | undefined {
      if (id === FAVORITES_SHELF_ID) {
        return FAVORITES_SHELF_ID;
      }

      const mapped = mappedIds.get(id);

      if (mapped) {
        return mapped;
      }

      return findById(id)?.id;
    },

    resolveName(name: string, source?: ShelfImportInput): string | undefined {
      const normalized = normalizeShelfName(name);

      if (!normalized) {
        return undefined;
      }

      if (source?.id === FAVORITES_SHELF_ID || isFavoritesName(normalized)) {
        remember(source?.id, FAVORITES_SHELF_ID);
        return FAVORITES_SHELF_ID;
      }

      if (source?.id) {
        const known = findById(source.id);

        if (known) {
          remember(source.id, known.id);
          return known.id;
        }
      }

      const byName = findByNormalizedName(normalized);

      if (byName) {
        remember(source?.id, byName.id);
        return byName.id;
      }

      const shelves = all();
      const usedOrders = new Set(shelves.map((shelf) => shelf.order));
      const order =
        source?.order !== undefined && Number.isFinite(source.order) && !usedOrders.has(source.order)
          ? source.order
          : nextShelfOrder(shelves);
      const color =
        source?.color !== undefined && SHELF_COLORS.includes(source.color)
          ? source.color
          : nextShelfColor(shelves);
      const shelf: Shelf = {
        id: nextId(),
        kind: 'custom',
        name: normalized,
        color,
        order,
        createdAt:
          source?.createdAt !== undefined && isValidDateValue(source.createdAt)
            ? source.createdAt.trim()
            : options.now,
      };

      created.push(shelf);
      remember(source?.id, shelf.id);
      return shelf.id;
    },

    isKnown(id: string): boolean {
      return id === FAVORITES_SHELF_ID || findById(id) !== undefined || mappedIds.has(id);
    },
  };
}
