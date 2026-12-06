import type { Book } from '../models';
import { sortWishlistBooks, wishlistToLibraryPatch } from './wishlist-actions';

function book(overrides: Partial<Book> = {}): Book {
  return {
    id: 'book',
    title: 'Book',
    authors: ['Author'],
    cover: { kind: 'none' },
    ownership: 'wishlist',
    readingStatus: 'pending',
    shelfIds: [],
    tags: [],
    genres: [],
    source: 'manual',
    addedAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('wishlist-actions', () => {
  describe('sortWishlistBooks', () => {
    it('drops the books that already belong to the library', () => {
      const result = sortWishlistBooks(
        [book({ id: 'wanted' }), book({ id: 'owned', ownership: 'owned' })],
        'es',
      );

      expect(result.map((item) => item.id)).toEqual(['wanted']);
    });

    it('orders by the most recently added first', () => {
      const result = sortWishlistBooks(
        [
          book({ id: 'old', addedAt: '2026-01-01T00:00:00.000Z' }),
          book({ id: 'new', addedAt: '2026-03-01T00:00:00.000Z' }),
          book({ id: 'middle', addedAt: '2026-02-01T00:00:00.000Z' }),
        ],
        'es',
      );

      expect(result.map((item) => item.id)).toEqual(['new', 'middle', 'old']);
    });

    it('breaks ties by title using the active language', () => {
      const result = sortWishlistBooks(
        [
          book({ id: 'zorro', title: 'Zorro', addedAt: '2026-01-01T00:00:00.000Z' }),
          book({ id: 'aguila', title: 'Águila', addedAt: '2026-01-01T00:00:00.000Z' }),
        ],
        'es',
      );

      expect(result.map((item) => item.id)).toEqual(['aguila', 'zorro']);
    });

    it('does not mutate the input array', () => {
      const input = [
        book({ id: 'old', addedAt: '2026-01-01T00:00:00.000Z' }),
        book({ id: 'new', addedAt: '2026-03-01T00:00:00.000Z' }),
      ];

      sortWishlistBooks(input, 'es');

      expect(input.map((item) => item.id)).toEqual(['old', 'new']);
    });
  });

  describe('wishlistToLibraryPatch', () => {
    it('only changes ownership and reading status', () => {
      expect(wishlistToLibraryPatch()).toEqual({
        ownership: 'owned',
        readingStatus: 'pending',
      });
    });

    it('keeps every other field when applied to a wished book', () => {
      const wished = book({
        title: 'Rayuela',
        authors: ['Julio Cortázar'],
        cover: { kind: 'remote', url: 'https://example.com/cover.jpg' },
        synopsis: 'Una novela que se puede leer en varios órdenes.',
        price: 21.9,
        isbn13: '9788432221552',
        notes: 'Lo quiero en papel.',
        genres: ['classic', 'contemporary'],
      });

      const moved = { ...wished, ...wishlistToLibraryPatch() };

      expect(moved).toMatchObject({
        title: 'Rayuela',
        authors: ['Julio Cortázar'],
        cover: { kind: 'remote', url: 'https://example.com/cover.jpg' },
        synopsis: 'Una novela que se puede leer en varios órdenes.',
        price: 21.9,
        isbn13: '9788432221552',
        notes: 'Lo quiero en papel.',
        genres: ['classic', 'contemporary'],
        ownership: 'owned',
        readingStatus: 'pending',
      });
    });
  });
});
