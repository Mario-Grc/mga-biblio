import { createSampleLibrary } from './sample-library';

describe('createSampleLibrary', () => {
  const library = createSampleLibrary(new Date('2026-01-01T00:00:00.000Z'));

  it('creates a versioned export with books', () => {
    expect(library.version).toBe(1);
    expect(library.exportedAt).toBe('2026-01-01T00:00:00.000Z');
    expect(library.books.length).toBeGreaterThan(0);
  });

  it('uses unique book ids and ISBNs', () => {
    expect(new Set(library.books.map((book) => book.id)).size).toBe(library.books.length);
    expect(new Set(library.books.map((book) => book.isbn13)).size).toBe(library.books.length);
  });

  it('gives every book a title, authors, genres and cover', () => {
    for (const book of library.books) {
      expect(book.title.trim()).not.toBe('');
      expect(book.authors.length).toBeGreaterThan(0);
      expect(book.genres.length).toBeGreaterThan(0);
      expect(book.cover.kind).not.toBe('none');
    }
  });

  it('includes books with several genres', () => {
    expect(library.books.filter((book) => book.genres.length > 1).length).toBeGreaterThanOrEqual(2);
  });

  it('keeps update dates after creation dates', () => {
    for (const book of library.books) {
      expect(new Date(book.updatedAt).getTime()).toBeGreaterThanOrEqual(
        new Date(book.addedAt).getTime(),
      );
    }
  });

  it('references existing shelves from every book', () => {
    const shelfIds = new Set(library.shelves.map((shelf) => shelf.id));

    for (const book of library.books) {
      for (const shelfId of book.shelfIds) {
        expect(shelfIds.has(shelfId)).toBe(true);
      }
    }
  });

  it('includes the favorites shelf and custom shelves', () => {
    expect(library.shelves.some((shelf) => shelf.kind === 'favorites')).toBe(true);
    expect(library.shelves.filter((shelf) => shelf.kind === 'custom').length).toBeGreaterThan(0);
  });

  it('references existing books from every loan', () => {
    const bookIds = new Set(library.books.map((book) => book.id));

    for (const loan of library.loans) {
      expect(bookIds.has(loan.bookId)).toBe(true);
    }
  });

  it('includes books with synopsis, notes and price, and one without notes', () => {
    expect(library.books.some((book) => !!book.synopsis)).toBe(true);
    expect(library.books.some((book) => !!book.notes)).toBe(true);
    expect(library.books.some((book) => book.price !== undefined)).toBe(true);
    expect(library.books.some((book) => !book.notes)).toBe(true);
  });
});
