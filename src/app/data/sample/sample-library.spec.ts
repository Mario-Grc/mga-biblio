import { createSampleLibrary } from './sample-library';

describe('createSampleLibrary', () => {
  const library = createSampleLibrary(new Date('2026-01-01T00:00:00.000Z'));

  it('creates a versioned export with books and shelves', () => {
    expect(library.version).toBe(1);
    expect(library.exportedAt).toBe('2026-01-01T00:00:00.000Z');
    expect(library.books.length).toBeGreaterThan(0);
    expect(library.shelves.some((shelf) => shelf.kind === 'favorites')).toBe(true);
    expect(library.shelves.filter((shelf) => shelf.kind === 'custom').length).toBeGreaterThan(0);
  });

  it('uses unique book ids and ISBNs', () => {
    expect(new Set(library.books.map((book) => book.id)).size).toBe(library.books.length);
    expect(new Set(library.books.map((book) => book.isbn13)).size).toBe(library.books.length);
  });

  it('gives every book the required data and coherent dates', () => {
    for (const book of library.books) {
      expect(book.title.trim()).not.toBe('');
      expect(book.authors.length).toBeGreaterThan(0);
      expect(book.genres.length).toBeGreaterThan(0);
      expect(book.cover.kind).not.toBe('none');
      expect(new Date(book.updatedAt).getTime()).toBeGreaterThanOrEqual(
        new Date(book.addedAt).getTime(),
      );
    }
  });

  it('includes wishlist books ready to show in the demo', () => {
    const wishlist = library.books.filter((book) => book.ownership === 'wishlist');

    expect(wishlist.length).toBeGreaterThan(0);

    for (const book of wishlist) {
      expect(book.shelfIds).toEqual([]);
      expect(book.readingStatus).toBe('pending');
      expect(book.price).toBeDefined();
      expect(book.genres.length).toBeGreaterThan(0);
    }
  });

  it('includes a borrowed book on loan without shelves', () => {
    const borrowed = library.books.filter((book) => book.ownership === 'borrowed');

    expect(borrowed.length).toBeGreaterThan(0);

    for (const book of borrowed) {
      expect(book.shelfIds).toEqual([]);
    }

    const loan = library.loans.find((entry) => entry.direction === 'borrowed');

    expect(loan).toBeDefined();
    expect(borrowed.some((book) => book.id === loan!.bookId)).toBe(true);
  });

  it('includes annual goals over years with finished books', () => {
    expect(library.settings.readingGoals).toEqual([
      { year: 2026, target: 4 },
      { year: 2025, target: 2 },
      { year: 2024, target: 4 },
    ]);

    const finishedByYear = library.books
      .filter(
        (book) => book.ownership === 'owned' && book.readingStatus === 'read' && book.finishedAt,
      )
      .reduce<Record<string, number>>((counts, book) => {
        const year = book.finishedAt!.slice(0, 4);

        return { ...counts, [year]: (counts[year] ?? 0) + 1 };
      }, {});

    expect(finishedByYear).toEqual({ '2024': 4, '2025': 1, '2026': 1 });
  });

  it('references existing shelves and books from every record', () => {
    const shelfIds = new Set(library.shelves.map((shelf) => shelf.id));
    const bookIds = new Set(library.books.map((book) => book.id));

    for (const book of library.books) {
      for (const shelfId of book.shelfIds) {
        expect(shelfIds.has(shelfId)).toBe(true);
      }
    }

    for (const loan of library.loans) {
      expect(bookIds.has(loan.bookId)).toBe(true);
    }
  });
});
