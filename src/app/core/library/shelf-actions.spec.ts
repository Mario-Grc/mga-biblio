import type { Book, Shelf } from '../models';
import { createFavoritesShelf, SHELF_COLORS } from '../models';
import { createBook } from './book-factory';
import {
  createCustomShelf,
  detachShelfFromBooks,
  nextShelfColor,
  nextShelfOrder,
  normalizeShelfName,
  SHELF_NAME_MAX_LENGTH,
  shelfNameError,
  sortShelves,
  updateCustomShelf,
} from './shelf-actions';

function shelf(overrides: Partial<Shelf> = {}): Shelf {
  return {
    id: 'classics',
    kind: 'custom',
    name: 'Clásicos',
    color: 'brown',
    order: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function book(id: string, shelfIds: string[], updatedAt = '2026-01-01T00:00:00.000Z'): Book {
  return createBook(
    {
      title: `Book ${id}`,
      authors: ['Author'],
      cover: { kind: 'none' },
      ownership: 'owned',
      readingStatus: 'pending',
      shelfIds,
      source: 'manual',
    },
    { id, now: new Date(updatedAt) },
  );
}

function nameError(
  name: string,
  shelves: readonly Shelf[] = [],
  excludeId?: string,
): string | null {
  return shelfNameError(name, { shelves, locale: 'es', excludeId });
}

describe('shelf-actions', () => {
  describe('normalizeShelfName', () => {
    it('trims the ends and collapses inner whitespace', () => {
      expect(normalizeShelfName('  Club   de   lectura  ')).toBe('Club de lectura');
    });

    it('keeps the case and the accents of the visible name', () => {
      expect(normalizeShelfName('  Poesía   Clásica ')).toBe('Poesía Clásica');
    });
  });

  describe('shelfNameError', () => {
    it('requires a name that is not empty or whitespace only', () => {
      expect(nameError('')).toBe('required');
      expect(nameError('   ')).toBe('required');
    });

    it('measures the limit on the normalized name', () => {
      expect(nameError('a'.repeat(SHELF_NAME_MAX_LENGTH))).toBeNull();
      expect(nameError('a'.repeat(SHELF_NAME_MAX_LENGTH + 1))).toBe('tooLong');
      expect(nameError(`  ${'a'.repeat(SHELF_NAME_MAX_LENGTH)}  `)).toBeNull();
    });

    it('rejects an exact duplicate', () => {
      expect(nameError('Clásicos', [shelf()])).toBe('duplicate');
    });

    it('rejects a duplicate with different capitalization', () => {
      expect(nameError('clásicos', [shelf()])).toBe('duplicate');
    });

    it('rejects a duplicate with a different vowel accent', () => {
      expect(nameError('Clasicos', [shelf()])).toBe('duplicate');
      expect(nameError('cafe', [shelf({ name: 'café' })])).toBe('duplicate');
    });

    it('treats eñe as a distinct letter', () => {
      expect(nameError('Pequeno', [shelf({ name: 'Pequeño' })])).toBeNull();
    });

    it('normalizes the existing names before comparing', () => {
      expect(nameError('Club de lectura', [shelf({ name: '  Club   de lectura ' })])).toBe(
        'duplicate',
      );
    });

    it('ignores the shelf being edited', () => {
      expect(nameError('Clásicos', [shelf()], 'classics')).toBeNull();
    });

    it('rejects the reserved favorites names', () => {
      expect(nameError('Favoritos')).toBe('duplicate');
      expect(nameError('favoritos')).toBe('duplicate');
      expect(nameError('Favorites')).toBe('duplicate');
    });

    it('does not compare against the favorites shelf as a custom shelf', () => {
      const favorites = createFavoritesShelf('2026-01-01T00:00:00.000Z');

      expect(nameError('Favoritos', [favorites])).toBe('duplicate');
    });
  });

  describe('nextShelfOrder', () => {
    it('returns the highest order plus one', () => {
      expect(nextShelfOrder([])).toBe(1);
      expect(nextShelfOrder([shelf({ order: 4 }), shelf({ id: 'other', order: 2 })])).toBe(5);
    });
  });

  describe('nextShelfColor', () => {
    it('returns the first free color', () => {
      expect(nextShelfColor([])).toBe('moss');
      expect(nextShelfColor([shelf({ color: 'moss' })])).toBe('teal');
    });

    it('keeps rose for the favorites shelf', () => {
      const shelves = [
        createFavoritesShelf('2026-01-01T00:00:00.000Z'),
        shelf({ color: 'moss' }),
        shelf({ id: 'two', color: 'teal' }),
        shelf({ id: 'three', color: 'blue' }),
        shelf({ id: 'four', color: 'violet' }),
      ];

      expect(nextShelfColor(shelves)).toBe('red');
    });

    it('falls back to the first color when the palette is full', () => {
      const shelves = SHELF_COLORS.map((color, index) => shelf({ id: `shelf-${index}`, color }));

      expect(nextShelfColor(shelves)).toBe('moss');
    });
  });

  describe('sortShelves', () => {
    it('sorts by order and then by creation date without mutating the input', () => {
      const input = [
        shelf({ id: 'b', order: 2, createdAt: '2026-01-02T00:00:00.000Z' }),
        shelf({ id: 'a', order: 1, createdAt: '2026-01-01T00:00:00.000Z' }),
        shelf({ id: 'c', order: 1, createdAt: '2026-01-03T00:00:00.000Z' }),
      ];

      expect(sortShelves(input).map((item) => item.id)).toEqual(['a', 'c', 'b']);
      expect(input.map((item) => item.id)).toEqual(['b', 'a', 'c']);
    });
  });

  describe('createCustomShelf', () => {
    it('builds a custom shelf with the next order and the given date', () => {
      const created = createCustomShelf({
        id: 'new',
        name: '  Club   de lectura ',
        color: 'teal',
        now: '2026-02-01T00:00:00.000Z',
        shelves: [shelf({ order: 3 })],
      });

      expect(created).toEqual({
        id: 'new',
        kind: 'custom',
        name: 'Club de lectura',
        color: 'teal',
        order: 4,
        createdAt: '2026-02-01T00:00:00.000Z',
      });
    });
  });

  describe('updateCustomShelf', () => {
    it('keeps the id, order and date and normalizes the name', () => {
      const original = shelf();

      expect(updateCustomShelf(original, { name: '  Otros   libros ', color: 'teal' })).toEqual({
        ...original,
        name: 'Otros libros',
        color: 'teal',
      });
    });

    it('does not change the favorites shelf', () => {
      const favorites = createFavoritesShelf('2026-01-01T00:00:00.000Z');

      expect(updateCustomShelf(favorites, { name: 'Otros', color: 'teal' })).toBe(favorites);
    });
  });

  describe('detachShelfFromBooks', () => {
    it('removes the shelf only from the affected books and updates their date', () => {
      const withShelf = book('a', ['classics', 'favorites']);
      const withoutShelf = book('b', ['favorites']);
      const result = detachShelfFromBooks(
        [withShelf, withoutShelf],
        'classics',
        '2026-03-01T00:00:00.000Z',
      );

      expect(result[0].shelfIds).toEqual(['favorites']);
      expect(result[0].updatedAt).toBe('2026-03-01T00:00:00.000Z');
      expect(result[1]).toBe(withoutShelf);
      expect(withShelf.shelfIds).toEqual(['classics', 'favorites']);
    });
  });
});
