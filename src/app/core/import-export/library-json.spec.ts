import { LIBRARY_EXPORT_VERSION, createFavoritesShelf } from '../models';
import { parseLibraryJson } from './library-json';

const NOW = '2026-06-01T10:00:00.000Z';

function rawBook(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'book-1',
    title: 'Cien años de soledad',
    authors: ['Gabriel García Márquez'],
    cover: { kind: 'none' },
    genres: [],
    ownership: 'owned',
    readingStatus: 'pending',
    shelfIds: [],
    tags: [],
    source: 'scan',
    addedAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function rawLibrary(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    version: LIBRARY_EXPORT_VERSION,
    exportedAt: NOW,
    books: [],
    shelves: [],
    loans: [],
    settings: { metadataProviders: {} },
    covers: {},
    ...overrides,
  };
}

function parse(value: unknown) {
  return parseLibraryJson(JSON.stringify(value), { now: NOW });
}

describe('parseLibraryJson', () => {
  it('rejects invalid JSON and values that are not a backup', () => {
    expect(parseLibraryJson('{oops', { now: NOW })).toEqual({
      ok: false,
      reason: 'invalid-json',
    });
    expect(parse('[]')).toEqual({ ok: false, reason: 'not-a-backup' });
    expect(parse({ books: [], shelves: [], loans: [] })).toEqual({
      ok: false,
      reason: 'not-a-backup',
    });
    expect(parse(rawLibrary({ books: 'no' }))).toEqual({ ok: false, reason: 'not-a-backup' });
  });

  it('rejects a newer version and accepts the current one', () => {
    expect(parse(rawLibrary({ version: LIBRARY_EXPORT_VERSION + 1 }))).toEqual({
      ok: false,
      reason: 'unsupported-version',
    });
    expect(parse(rawLibrary()).ok).toBe(true);
  });

  it('removes a leading BOM', () => {
    const result = parseLibraryJson(`\uFEFF${JSON.stringify(rawLibrary())}`, { now: NOW });

    expect(result.ok).toBe(true);
  });

  it('drops books only for structural problems', () => {
    const result = parse(
      rawLibrary({
        books: [
          rawBook({ id: '' }),
          rawBook({ id: 7 }),
          rawBook({ title: 7 }),
          rawBook({ title: '   ' }),
          rawBook({ authors: 'Gabriel' }),
          rawBook({ authors: ['   '] }),
          rawBook({ id: 'good' }),
        ],
      }),
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.books).toHaveLength(1);
    expect(result.data.books[0].id).toBe('good');
    expect(result.data.droppedBooks).toBe(6);
  });

  it('keeps books with review when the title or authors are incomplete', () => {
    const result = parse(
      rawLibrary({
        books: [
          rawBook({ id: 'pending', title: '', review: 'pending-lookup' }),
          rawBook({ id: 'not-found', authors: [], review: 'not-found' }),
          rawBook({ id: 'invalid', title: '', review: 'unknown' }),
        ],
      }),
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.books).toHaveLength(2);
    expect(result.data.books.map((book) => book.review)).toEqual(['pending-lookup', 'not-found']);
    expect(result.data.droppedBooks).toBe(1);
  });

  it('cleans optional fields without losing the book', () => {
    const result = parse(
      rawLibrary({
        books: [
          rawBook({
            rating: 9,
            progressPage: 12,
            publishedYear: 3000,
            pages: 0,
            price: -1,
            language: 'klingon',
            startedAt: 'bad',
            finishedAt: '2026-02-30',
            format: 'pdf',
            ownership: 'mine',
            readingStatus: 'done',
            source: 'somewhere',
            publisher: '  ',
            synopsis: 7,
            location: '',
            notes: '  note  ',
          }),
        ],
      }),
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    const book = result.data.books[0];

    expect(book.rating).toBeUndefined();
    expect(book.progressPage).toBeUndefined();
    expect(book.publishedYear).toBeUndefined();
    expect(book.pages).toBeUndefined();
    expect(book.price).toBeUndefined();
    expect(book.language).toBeUndefined();
    expect(book.startedAt).toBeUndefined();
    expect(book.finishedAt).toBeUndefined();
    expect(book.format).toBeUndefined();
    expect(book.ownership).toBe('owned');
    expect(book.readingStatus).toBe('pending');
    expect(book.source).toBe('import');
    expect(book.publisher).toBeUndefined();
    expect(book.synopsis).toBeUndefined();
    expect(book.location).toBeUndefined();
    expect(book.notes).toBe('note');
  });

  it('normalizes genres and counts rows with unknown values', () => {
    const result = parse(
      rawLibrary({
        books: [
          rawBook({ genres: ['classic', 'unknown', 'classic'] }),
          rawBook({ id: 'b', genres: 'classic' }),
          rawBook({ id: 'c', genres: ['fantasy'] }),
        ],
      }),
    );

    expect(result.ok).toBe(true);
    expect(result.ok && result.data.books[0].genres).toEqual(['classic']);
    expect(result.ok && result.data.books[1].genres).toEqual([]);
    expect(result.ok && result.data.unknownGenreRows).toBe(1);
  });

  it('keeps only valid ISBNs and derives the missing one', () => {
    const result = parse(
      rawLibrary({
        books: [
          rawBook({ isbn13: '9788401352836' }),
          rawBook({ id: 'b', isbn10: '8401352835' }),
          rawBook({ id: 'c', isbn13: '123', isbn10: '456' }),
          rawBook({ id: 'd', isbn13: '8401352835' }),
        ],
      }),
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.books[0].isbn10).toBe('8401352835');
    expect(result.data.books[1].isbn13).toBe('9788401352836');
    expect(result.data.books[2].isbn13).toBeUndefined();
    expect(result.data.books[2].isbn10).toBeUndefined();
    // A valid ISBN-10 written in the ISBN-13 column is recovered, not dropped.
    expect(result.data.books[3].isbn13).toBe('9788401352836');
    expect(result.data.books[3].isbn10).toBe('8401352835');
  });

  it('forces wishlist books to pending and no shelves', () => {
    const result = parse(
      rawLibrary({
        books: [
          rawBook({
            ownership: 'wishlist',
            readingStatus: 'read',
            progressPage: 10,
            shelfIds: ['favorites'],
          }),
        ],
      }),
    );

    expect(result.ok).toBe(true);
    expect(result.ok && result.data.books[0].shelfIds).toEqual([]);
    expect(result.ok && result.data.books[0].readingStatus).toBe('pending');
    expect(result.ok && result.data.books[0].progressPage).toBeUndefined();
  });

  it('keeps borrowed books in the catalogue without shelves (LOAN-07)', () => {
    const result = parse(
      rawLibrary({
        books: [
          rawBook({
            ownership: 'borrowed',
            readingStatus: 'reading',
            progressPage: 10,
            shelfIds: ['favorites'],
            startedAt: '2026-01-01',
          }),
        ],
      }),
    );

    expect(result.ok).toBe(true);
    expect(result.ok && result.data.books[0].ownership).toBe('borrowed');
    expect(result.ok && result.data.books[0].shelfIds).toEqual([]);
    // A received book can still be read: its state and dates are kept.
    expect(result.ok && result.data.books[0].readingStatus).toBe('reading');
    expect(result.ok && result.data.books[0].progressPage).toBe(10);
    expect(result.ok && result.data.books[0].startedAt).toBe('2026-01-01');
  });

  it('fills invalid dates with `now` and keeps valid ones', () => {
    const result = parse(
      rawLibrary({
        books: [
          rawBook({ addedAt: 'bad', updatedAt: '', startedAt: '2026-01-02' }),
          rawBook({ id: 'b', addedAt: '2026-01-01', updatedAt: '2026-02-03T04:05:06.000Z' }),
        ],
      }),
    );

    expect(result.ok).toBe(true);
    expect(result.ok && result.data.books[0].addedAt).toBe(NOW);
    expect(result.ok && result.data.books[0].updatedAt).toBe(NOW);
    expect(result.ok && result.data.books[0].startedAt).toBe('2026-01-02');
    expect(result.ok && result.data.books[1].addedAt).toBe('2026-01-01');
  });

  it('ignores invalid arrays without dropping the book', () => {
    const result = parse(
      rawLibrary({
        books: [rawBook({ shelfIds: 'favorites', tags: [1, 'ok', '  '] })],
      }),
    );

    expect(result.ok).toBe(true);
    expect(result.ok && result.data.books[0].shelfIds).toEqual([]);
    expect(result.ok && result.data.books[0].tags).toEqual(['ok']);
  });

  it('keeps only the first book with a repeated id', () => {
    const result = parse(
      rawLibrary({
        books: [rawBook({ title: 'First' }), rawBook({ title: 'Second' })],
      }),
    );

    expect(result.ok && result.data.books.map((book) => book.title)).toEqual(['First']);
    expect(result.ok && result.data.droppedBooks).toBe(1);
  });

  it('keeps custom shelves and ignores favorites and invalid ones', () => {
    const result = parse(
      rawLibrary({
        shelves: [
          createFavoritesShelf(NOW),
          {
            id: 'classics',
            kind: 'custom',
            name: 'Clásicos',
            color: 'brown',
            order: 3,
            createdAt: '2026-01-01T00:00:00.000Z',
          },
          { id: '', kind: 'custom', name: 'No id' },
          { id: 'x', kind: 'custom', name: '' },
          {
            id: 'bad-color',
            kind: 'custom',
            name: 'Otro',
            color: 'pink',
            order: 'first',
            createdAt: 'bad',
          },
        ],
      }),
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.shelves.map((shelf) => shelf.id)).toEqual(['classics', 'bad-color']);
    expect(result.data.shelves[1].color).toBe('moss');
    expect(result.data.shelves[1].order).toBe(4);
    expect(result.data.shelves[1].createdAt).toBe(NOW);
  });

  it('parses valid loans and discards invalid ones', () => {
    const result = parse(
      rawLibrary({
        loans: [
          {
            id: 'loan-1',
            bookId: 'book-1',
            direction: 'lent',
            person: 'Ana',
            since: '2026-01-01',
            due: '2026-02-01',
            note: '  ',
          },
          { id: 'loan-2', bookId: 'book-1', direction: 'lost', person: 'Ana', since: '2026-01-01' },
          { id: 'loan-3', bookId: 'book-1', direction: 'lent', person: '', since: '2026-01-01' },
          { id: 'loan-4', bookId: 'book-1', direction: 'lent', person: 'Ana', since: 'bad' },
          {
            id: 'loan-5',
            bookId: 'book-1',
            direction: 'borrowed',
            person: 'Luis',
            since: '2026-01-01',
            returnedAt: 'nope',
          },
        ],
      }),
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.loans).toHaveLength(1);
    expect(result.data.loans[0]).toEqual({
      id: 'loan-1',
      bookId: 'book-1',
      direction: 'lent',
      person: 'Ana',
      since: '2026-01-01',
      due: '2026-02-01',
      returnedAt: undefined,
      note: undefined,
    });
  });

  it('normalizes settings and discards unknown keys', () => {
    const result = parse(
      rawLibrary({
        settings: {
          readingGoal: { year: 2026, target: 24 },
          metadataProviders: { openLibrary: true, googleBooks: false, other: 'yes' },
          theme: 'dark',
        },
      }),
    );

    // The legacy single goal migrates into the per-year list.
    expect(result.ok && result.data.settings).toEqual({
      readingGoals: [{ year: 2026, target: 24 }],
      metadataProviders: { openLibrary: true, googleBooks: false },
    });
  });

  it('prefers the per-year goals over the legacy goal for the same year', () => {
    const result = parse(
      rawLibrary({
        settings: {
          readingGoals: [{ year: 2026, target: 10 }],
          readingGoal: { year: 2026, target: 24 },
          metadataProviders: {},
        },
      }),
    );

    expect(result.ok && result.data.settings?.readingGoals).toEqual([{ year: 2026, target: 10 }]);
  });

  it('ignores invalid settings and invalid goals', () => {
    const missing = parse(rawLibrary({ settings: 'no' }));

    expect(missing.ok && missing.data.settings).toBeUndefined();

    const result = parse(
      rawLibrary({
        settings: {
          readingGoal: { year: 2026, target: 0 },
          metadataProviders: { openLibrary: 'yes' },
        },
      }),
    );

    expect(result.ok && result.data.settings).toEqual({
      readingGoals: [],
      metadataProviders: { openLibrary: true, googleBooks: false },
    });
  });

  it('keeps valid base64 covers and discards the rest', () => {
    const result = parse(
      rawLibrary({
        covers: {
          'book-1': 'data:image/jpeg;base64,abc',
          bad: 'https://example.com/a.jpg',
          other: 'data:text/plain;base64,abc',
          broken: 'data:image/png;base64,%%%',
          impossible: 'data:image/png;base64,abcde',
        },
      }),
    );

    expect(result.ok && result.data.covers).toEqual({
      'book-1': 'data:image/jpeg;base64,abc',
    });
  });

  it('replaces a custom cover without data with a remote original, or none', () => {
    const result = parse(
      rawLibrary({
        books: [
          rawBook({
            id: 'a',
            cover: { kind: 'custom' },
            coverOriginal: { kind: 'remote', url: 'https://example.com/a.jpg' },
          }),
          rawBook({ id: 'b', cover: { kind: 'custom' } }),
          rawBook({ id: 'c', cover: { kind: 'remote', url: 'ftp://example.com/a.jpg' } }),
          rawBook({ id: 'd', cover: { kind: 'custom' }, coverOriginal: { kind: 'custom' } }),
        ],
        covers: { c: 'data:image/png;base64,abc' },
      }),
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.books[0].cover).toEqual({
      kind: 'remote',
      url: 'https://example.com/a.jpg',
    });
    expect('coverOriginal' in result.data.books[0]).toBe(false);
    expect(result.data.books[1].cover).toEqual({ kind: 'none' });
    expect(result.data.books[2].cover).toEqual({ kind: 'none' });
    expect(result.data.books[3].cover).toEqual({ kind: 'none' });
  });

  it('keeps the custom cover when the data URL exists', () => {
    const result = parse(
      rawLibrary({
        books: [rawBook({ cover: { kind: 'custom' } })],
        covers: { 'book-1': 'data:image/jpeg;base64,abc' },
      }),
    );

    expect(result.ok && result.data.books[0].cover).toEqual({ kind: 'custom' });
  });

  it('keeps the finished reading history and drops unordered starts', () => {
    const result = parse(
      rawLibrary({
        books: [
          rawBook({
            readingStatus: 'reading',
            startedAt: '2026-03-01',
            finishedAt: '2026-01-01',
            finishedReadings: [
              { startedAt: '2024-01-01', finishedAt: '2024-02-01' },
              { startedAt: '2025-03-01', finishedAt: '2025-02-01' },
              { startedAt: '2025-01-01' },
              'junk',
              { startedAt: '2024-01-01', finishedAt: '2024-02-01' },
            ],
          }),
        ],
      }),
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    const book = result.data.books[0];
    expect(book.startedAt).toBeUndefined();
    expect(book.finishedAt).toBe('2026-01-01');
    expect(book.finishedReadings).toEqual([
      { startedAt: '2024-01-01', finishedAt: '2024-02-01' },
      { startedAt: undefined, finishedAt: '2025-02-01' },
    ]);
  });
});
