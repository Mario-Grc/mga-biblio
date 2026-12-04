import type { Book, Shelf } from '../models';
import { SHELF_COLORS, type ShelfColor } from '../models/shelf';

export const SHELF_NAME_MAX_LENGTH = 20;
export const FAVORITES_SHELF_NAMES = ['Favoritos', 'Favorites'] as const;

export type ShelfNameError = 'required' | 'tooLong' | 'duplicate';

export interface ShelfNameContext {
  shelves: readonly Shelf[];
  locale: string;
  excludeId?: string;
  reservedNames?: readonly string[];
}

/**
 * Collapses the surrounding and inner whitespace. Case and accents are kept
 * because the visible name must stay exactly as the user wrote it.
 */
export function normalizeShelfName(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

/**
 * Single source of truth for the shelf name rules. Comparison ignores case
 * and vowel accents (via `Intl.Collator`); the letter `ñ` remains distinct,
 * which is the expected behaviour in Spanish.
 */
export function shelfNameError(name: string, context: ShelfNameContext): ShelfNameError | null {
  const normalized = normalizeShelfName(name);

  if (!normalized) {
    return 'required';
  }

  if (normalized.length > SHELF_NAME_MAX_LENGTH) {
    return 'tooLong';
  }

  const collator = new Intl.Collator(context.locale, { sensitivity: 'base' });
  const reserved = context.reservedNames ?? FAVORITES_SHELF_NAMES;
  const existingNames = context.shelves
    .filter((shelf) => shelf.kind === 'custom' && shelf.id !== context.excludeId)
    .map((shelf) => normalizeShelfName(shelf.name ?? ''))
    .concat(reserved);

  const duplicate = existingNames.some(
    (existing) => existing !== '' && collator.compare(existing, normalized) === 0,
  );

  return duplicate ? 'duplicate' : null;
}

export function nextShelfOrder(shelves: readonly Shelf[]): number {
  return shelves.reduce((highest, shelf) => Math.max(highest, shelf.order), 0) + 1;
}

export function nextShelfColor(shelves: readonly Shelf[]): ShelfColor {
  const used = new Set(shelves.map((shelf) => shelf.color));
  return SHELF_COLORS.find((color) => !used.has(color)) ?? SHELF_COLORS[0];
}

export function sortShelves(shelves: readonly Shelf[]): Shelf[] {
  return [...shelves].sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt));
}

export interface CreateCustomShelfInput {
  id: string;
  name: string;
  color: ShelfColor;
  now: string;
  shelves: readonly Shelf[];
}

export function createCustomShelf(input: CreateCustomShelfInput): Shelf {
  return {
    id: input.id,
    kind: 'custom',
    name: normalizeShelfName(input.name),
    color: input.color,
    order: nextShelfOrder(input.shelves),
    createdAt: input.now,
  };
}

export function updateCustomShelf(
  shelf: Shelf,
  changes: { name: string; color: ShelfColor },
): Shelf {
  if (shelf.kind !== 'custom') {
    return shelf;
  }

  return {
    ...shelf,
    name: normalizeShelfName(changes.name),
    color: changes.color,
  };
}

export function detachShelfFromBooks(
  books: readonly Book[],
  shelfId: string,
  now: string,
): readonly Book[] {
  return books.map((book) =>
    book.shelfIds.includes(shelfId)
      ? {
          ...book,
          shelfIds: book.shelfIds.filter((id) => id !== shelfId),
          updatedAt: now,
        }
      : book,
  );
}
