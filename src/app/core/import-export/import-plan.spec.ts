import {
  createFavoritesShelf,
  createDefaultUserSettings,
  type Book,
  type Loan,
  type Shelf,
} from '../models';
import {
  prepareCsvImport,
  prepareLibraryImport,
  previewImport,
  resolveImport,
  combineBooks,
  detectImportKind,
} from './import-plan';
import type { ParsedLibrary } from './library-json';

const NOW = '2026-06-01T10:00:00.000Z';

const favorites = createFavoritesShelf('2026-01-01T00:00:00.000Z');
const classics: Shelf = {
  id: 'classics',
  kind: 'custom',
  name: 'Clásicos',
  color: 'brown',
  order: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
};

function book(overrides: Partial<Book> = {}): Book {
  return {
    id: 'local-1',
    title: 'Local',
    authors: ['Local Author'],
    cover: { kind: 'none' },
    genres: ['classic'],
    ownership: 'owned',
    readingStatus: 'pending',
    shelfIds: [],
    tags: ['local'],
    source: 'scan',
    addedAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function parsed(overrides: Partial<ParsedLibrary> = {}): ParsedLibrary {
  return {
    books: [],
    shelves: [],
    loans: [],
    covers: {},
    droppedBooks: 0,
    unknownGenreRows: 0,
    ...overrides,
  };
}

function jsonPreparation(overrides: Partial<ParsedLibrary> = {}) {
  return prepareLibraryImport(parsed(overrides), {
    fileName: 'backup.json',
    existingShelves: [favorites, classics],
    locale: 'es',
    now: NOW,
    createId: () => 'generated-shelf',
  });
}

describe('detectImportKind', () => {
  it('uses the extension first', () => {
    expect(detectImportKind('a.JSON', 'not json')).toBe('json');
    expect(detectImportKind('a.csv', '{"version":1}')).toBe('csv');
  });

  it('falls back to the content without a known extension', () => {
    expect(detectImportKind('backup', '\uFEFF  {"version":1}')).toBe('json');
    expect(detectImportKind('backup', 'title,authors')).toBe('csv');
  });
});

describe('prepareLibraryImport', () => {
  it('reuses shelves by id and name and maps favorites', () => {
    const preparation = jsonPreparation({
      shelves: [
        {
          id: 'file-classics',
          kind: 'custom',
          name: 'clasicos',
          color: 'blue',
          order: 5,
          createdAt: NOW,
        },
        {
          id: 'file-favorites',
          kind: 'custom',
          name: 'Favoritos',
          color: 'rose',
          order: 6,
          createdAt: NOW,
        },
        {
          id: 'file-new',
          kind: 'custom',
          name: 'Nueva',
          color: 'teal',
          order: 8,
          createdAt: NOW,
        },
      ],
      books: [
        book({
          id: 'file-book',
          shelfIds: ['file-classics', 'file-favorites', 'file-new', 'unknown'],
        }),
      ],
    });

    expect(preparation.shelves).toHaveLength(1);
    expect(preparation.shelves[0].id).toBe('generated-shelf');
    expect(preparation.books[0].shelfIds).toEqual(['classics', 'favorites', 'generated-shelf']);
  });

  it('maps duplicate shelf names to a single new shelf', () => {
    const preparation = jsonPreparation({
      shelves: [
        { id: 'a', kind: 'custom', name: 'Duplicada', color: 'teal', order: 4, createdAt: NOW },
        { id: 'b', kind: 'custom', name: 'duplicada', color: 'teal', order: 5, createdAt: NOW },
      ],
      books: [book({ shelfIds: ['a', 'b'] })],
    });

    expect(preparation.shelves).toHaveLength(1);
    expect(preparation.books[0].shelfIds).toEqual(['generated-shelf']);
  });

  it('strips shelves from wishlist books', () => {
    const preparation = jsonPreparation({
      books: [book({ ownership: 'wishlist', shelfIds: ['file-new'] })],
    });

    expect(preparation.books[0].shelfIds).toEqual([]);
    expect(preparation.shelves).toHaveLength(0);
  });
});

describe('prepareCsvImport', () => {
  it('wraps the CSV data without loans, covers or settings', () => {
    const preparation = prepareCsvImport(
      {
        books: [book()],
        shelves: [classics],
        errors: [{ line: 3, reason: 'missing-title' }],
        unknownGenreRows: 2,
      },
      { fileName: 'books.csv' },
    );

    expect(preparation).toEqual({
      kind: 'csv',
      fileName: 'books.csv',
      books: [book()],
      shelves: [classics],
      loans: [],
      covers: {},
      settings: undefined,
      errors: [{ line: 3, reason: 'missing-title' }],
      droppedBooks: 0,
      unknownGenreRows: 2,
    });
  });
});

describe('preview and resolve', () => {
  it('matches by id and by ISBN', () => {
    const preparation = jsonPreparation({
      books: [
        book({ id: 'same-id', title: 'By id' }),
        book({ id: 'other-id', isbn13: '9788401352836', title: 'By isbn' }),
      ],
    });
    const current = {
      books: [
        book({ id: 'same-id', title: 'Local' }),
        book({ id: 'local-isbn', isbn13: '9788401352836', title: 'Local ISBN' }),
      ],
      loans: [] as Loan[],
    };

    const preview = previewImport(preparation, current, 'combine', { now: NOW });

    expect(preview.newBooks).toBe(0);
    expect(preview.conflicts).toBe(2);

    const { data, summary } = resolveImport(
      preparation,
      { ...current, shelves: [], settings: createDefaultUserSettings() },
      'combine',
      { now: NOW },
    );

    expect(summary).toEqual({ added: 0, updated: 2, skipped: 0 });
    expect(data.books.map((entry) => entry.id)).toEqual(['same-id', 'local-isbn']);
  });

  it('adds books without a match and counts every row in the preview', () => {
    const preparation = jsonPreparation({
      books: [book({ id: 'new-1' }), book({ id: 'conflict' })],
      droppedBooks: 2,
      unknownGenreRows: 1,
    });
    const current = { books: [book({ id: 'conflict' })], loans: [] as Loan[] };

    const preview = previewImport(preparation, current, 'combine', { now: NOW });

    expect(preview.totalBooks).toBe(4);
    expect(preview.newBooks).toBe(1);
    expect(preview.conflicts).toBe(1);
    expect(preview.droppedBooks).toBe(2);
    expect(preview.unknownGenreRows).toBe(1);
  });

  it('applies the three modes', () => {
    const preparation = jsonPreparation({
      books: [
        book({
          id: 'local',
          title: 'From file',
          readingStatus: 'read',
          updatedAt: '2026-05-05T00:00:00.000Z',
        }),
      ],
    });
    const local = book({ id: 'local', title: 'Local', readingStatus: 'pending' });
    const current = {
      books: [local],
      shelves: [] as Shelf[],
      loans: [] as Loan[],
      settings: createDefaultUserSettings(),
    };

    const skipped = resolveImport(preparation, current, 'skip', { now: NOW });
    expect(skipped.data.books).toEqual([]);
    expect(skipped.summary).toEqual({ added: 0, updated: 0, skipped: 1 });

    const combined = resolveImport(preparation, current, 'combine', { now: NOW });
    expect(combined.data.books[0].title).toBe('Local');
    expect(combined.data.books[0].readingStatus).toBe('pending');

    const replaced = resolveImport(preparation, current, 'replace', { now: NOW });
    expect(replaced.data.books[0].id).toBe('local');
    expect(replaced.data.books[0].title).toBe('From file');
    expect(replaced.data.books[0].readingStatus).toBe('read');
    expect(replaced.data.books[0].addedAt).toBe(local.addedAt);
    expect(replaced.data.books[0].updatedAt).toBe('2026-05-05T00:00:00.000Z');
  });

  it('keeps every local book and only writes the plan', () => {
    const preparation = jsonPreparation({
      books: [book({ id: 'local' }), book({ id: 'new' })],
    });
    const current = {
      books: [book({ id: 'local' }), book({ id: 'untouched' })],
      shelves: [] as Shelf[],
      loans: [] as Loan[],
      settings: createDefaultUserSettings(),
    };

    const { data } = resolveImport(preparation, current, 'combine', { now: NOW });

    expect(data.books.map((entry) => entry.id)).toEqual(['local', 'new']);
  });

  it('uses the first local book when several share an ISBN', () => {
    const preparation = jsonPreparation({
      books: [book({ id: 'file', isbn13: '9788401352836', title: 'File' })],
    });
    const current = {
      books: [
        book({ id: 'first', isbn13: '9788401352836', title: 'First' }),
        book({ id: 'second', isbn13: '9788401352836', title: 'Second' }),
      ],
      shelves: [] as Shelf[],
      loans: [] as Loan[],
      settings: createDefaultUserSettings(),
    };

    const { data } = resolveImport(preparation, current, 'combine', { now: NOW });

    expect(data.books.map((entry) => entry.id)).toEqual(['first']);
    expect(data.books[0].title).toBe('First');
  });

  it('treats repeated file ISBNs as new books after the first match', () => {
    const preparation = jsonPreparation({
      books: [
        book({ id: 'file-1', isbn13: '9788401352836', title: 'One' }),
        book({ id: 'file-2', isbn13: '9788401352836', title: 'Two' }),
      ],
    });
    const current = {
      books: [book({ id: 'local', isbn13: '9788401352836', title: 'Local' })],
      shelves: [] as Shelf[],
      loans: [] as Loan[],
      settings: createDefaultUserSettings(),
    };

    const { data, summary } = resolveImport(preparation, current, 'combine', { now: NOW });

    expect(summary).toEqual({ added: 1, updated: 1, skipped: 0 });
    expect(data.books.map((entry) => entry.id)).toEqual(['local', 'file-2']);
  });

  it('restores settings only from JSON', () => {
    const settings = {
      readingGoals: [{ year: 2026, target: 10 }],
      metadataProviders: { openLibrary: true },
    };
    const preparation = jsonPreparation({ settings });
    const current = {
      books: [] as Book[],
      shelves: [] as Shelf[],
      loans: [] as Loan[],
      settings: createDefaultUserSettings(),
    };

    const { data } = resolveImport(preparation, current, 'combine', { now: NOW });

    expect(data.settings).toEqual(settings);

    const csvPreparation = prepareCsvImport(
      { books: [], shelves: [], errors: [], unknownGenreRows: 0 },
      { fileName: 'books.csv' },
    );
    const csv = resolveImport(csvPreparation, current, 'combine', { now: NOW });

    expect(csv.data.settings).toEqual(current.settings);
  });

  it('previews settings only when the JSON carries them', () => {
    const current = { books: [] as Book[], loans: [] as Loan[] };

    expect(
      previewImport(jsonPreparation({ settings: undefined }), current, 'combine', { now: NOW })
        .restoresSettings,
    ).toBe(false);
    expect(
      previewImport(
        jsonPreparation({ settings: createDefaultUserSettings() }),
        current,
        'combine',
        { now: NOW },
      ).restoresSettings,
    ).toBe(true);
  });
});

describe('shelves, covers and loans in the plan', () => {
  it('creates only the shelves used by written books', () => {
    const shelves: Shelf[] = [
      { id: 'used-shelf', kind: 'custom', name: 'Usada', color: 'teal', order: 4, createdAt: NOW },
      {
        id: 'unused-shelf',
        kind: 'custom',
        name: 'Sin uso',
        color: 'blue',
        order: 5,
        createdAt: NOW,
      },
    ];
    const preparation = prepareLibraryImport(
      parsed({ books: [book({ shelfIds: ['used-shelf'] })], shelves }),
      {
        fileName: 'backup.json',
        existingShelves: [favorites],
        locale: 'es',
        now: NOW,
        createId: (() => {
          let index = 0;
          return () => `new-${index++}`;
        })(),
      },
    );
    const current = {
      books: [] as Book[],
      shelves: [favorites],
      loans: [] as Loan[],
      settings: createDefaultUserSettings(),
    };

    expect(preparation.shelves).toHaveLength(2);

    const preview = previewImport(preparation, current, 'combine', { now: NOW });
    expect(preview.newShelves).toBe(1);

    const { data } = resolveImport(preparation, current, 'combine', { now: NOW });

    expect(data.shelves.map((shelf) => shelf.name)).toEqual(['Usada']);
  });

  it('writes no shelves when every book is skipped', () => {
    const preparation = jsonPreparation({
      books: [book({ id: 'local', shelfIds: ['new-shelf'] })],
      shelves: [
        { id: 'new-shelf', kind: 'custom', name: 'Nueva', color: 'teal', order: 4, createdAt: NOW },
      ],
    });
    const current = {
      books: [book({ id: 'local' })],
      shelves: [] as Shelf[],
      loans: [] as Loan[],
      settings: createDefaultUserSettings(),
    };

    expect(resolveImport(preparation, current, 'skip', { now: NOW }).data.shelves).toEqual([]);
  });

  it('imports a custom cover only when it fills a gap or replaces', () => {
    const preparation = jsonPreparation({
      books: [
        book({ id: 'local-none', cover: { kind: 'custom' } }),
        book({ id: 'local-custom', cover: { kind: 'custom' } }),
      ],
      covers: {
        'local-none': 'data:image/png;base64,aaa',
        'local-custom': 'data:image/png;base64,bbb',
      },
    });
    const current = {
      books: [
        book({ id: 'local-none', cover: { kind: 'none' } }),
        book({ id: 'local-custom', cover: { kind: 'custom' } }),
      ],
      shelves: [] as Shelf[],
      loans: [] as Loan[],
      settings: createDefaultUserSettings(),
    };

    const combined = resolveImport(preparation, current, 'combine', { now: NOW });
    expect(combined.data.covers).toEqual({ 'local-none': 'data:image/png;base64,aaa' });

    const replaced = resolveImport(preparation, current, 'replace', { now: NOW });
    expect(Object.keys(replaced.data.covers).sort()).toEqual(['local-custom', 'local-none']);
  });

  it('imports loans only in replace mode and remaps the book id', () => {
    const loan: Loan = {
      id: 'loan-1',
      bookId: 'file-book',
      direction: 'lent',
      person: 'Ana',
      since: '2026-01-01',
    };
    const preparation = jsonPreparation({
      books: [book({ id: 'file-book', isbn13: '9788401352836' })],
      loans: [loan],
    });
    const current = {
      books: [book({ id: 'local-book', isbn13: '9788401352836' })],
      shelves: [] as Shelf[],
      loans: [] as Loan[],
      settings: createDefaultUserSettings(),
    };

    expect(resolveImport(preparation, current, 'combine', { now: NOW }).data.loans).toEqual([]);

    const { data } = resolveImport(preparation, current, 'replace', { now: NOW });

    expect(data.loans).toEqual([{ ...loan, bookId: 'local-book' }]);
  });

  it('does not add a second active lent loan for the same book', () => {
    const preparation = jsonPreparation({
      books: [book({ id: 'local-book' })],
      loans: [
        {
          id: 'file-loan',
          bookId: 'local-book',
          direction: 'lent',
          person: 'File',
          since: '2026-01-01',
        },
      ],
    });
    const current = {
      books: [book({ id: 'local-book' })],
      shelves: [] as Shelf[],
      loans: [
        {
          id: 'local-loan',
          bookId: 'local-book',
          direction: 'lent',
          person: 'Local',
          since: '2025-01-01',
        },
      ] as Loan[],
      settings: createDefaultUserSettings(),
    };

    expect(resolveImport(preparation, current, 'replace', { now: NOW }).data.loans).toEqual([]);
  });

  it('keeps the first active loan of the file and drops the second', () => {
    const preparation = jsonPreparation({
      books: [book({ id: 'local-book' })],
      loans: [
        { id: 'loan-a', bookId: 'local-book', direction: 'lent', person: 'A', since: '2026-01-01' },
        { id: 'loan-b', bookId: 'local-book', direction: 'lent', person: 'B', since: '2026-02-01' },
      ],
    });
    const current = {
      books: [book({ id: 'local-book' })],
      shelves: [] as Shelf[],
      loans: [] as Loan[],
      settings: createDefaultUserSettings(),
    };

    const { data } = resolveImport(preparation, current, 'replace', { now: NOW });

    expect(data.loans.map((loan) => loan.id)).toEqual(['loan-a']);
  });

  it('imports a borrowed loan in replace mode and clears the shelves of its book', () => {
    const loan: Loan = {
      id: 'loan-b',
      bookId: 'file-book',
      direction: 'borrowed',
      person: 'Diego',
      since: '2026-01-01',
      due: '2026-02-01',
    };
    const preparation = jsonPreparation({
      books: [
        book({
          id: 'file-book',
          ownership: 'borrowed',
          shelfIds: ['classics'],
          isbn13: '9788401352836',
        }),
      ],
      loans: [loan],
    });
    const current = {
      books: [book({ id: 'local-book', ownership: 'borrowed' as const, isbn13: '9788401352836' })],
      shelves: [] as Shelf[],
      loans: [] as Loan[],
      settings: createDefaultUserSettings(),
    };

    const { data } = resolveImport(preparation, current, 'replace', { now: NOW });

    expect(data.loans).toEqual([{ ...loan, bookId: 'local-book' }]);
    expect(data.books[0].ownership).toBe('borrowed');
    expect(data.books[0].shelfIds).toEqual([]);
  });

  it('does not add a second active borrowed loan for the same book', () => {
    const preparation = jsonPreparation({
      books: [book({ id: 'local-book', ownership: 'borrowed' })],
      loans: [
        {
          id: 'file-loan',
          bookId: 'local-book',
          direction: 'borrowed',
          person: 'File',
          since: '2026-01-01',
        },
      ],
    });
    const current = {
      books: [book({ id: 'local-book', ownership: 'borrowed' as const })],
      shelves: [] as Shelf[],
      loans: [
        {
          id: 'local-loan',
          bookId: 'local-book',
          direction: 'borrowed',
          person: 'Local',
          since: '2025-01-01',
        },
      ] as Loan[],
      settings: createDefaultUserSettings(),
    };

    expect(resolveImport(preparation, current, 'replace', { now: NOW }).data.loans).toEqual([]);
  });

  it('never merges shelves into a borrowed book when combining', () => {
    const combined = combineBooks(
      book({ ownership: 'borrowed' }),
      book({ shelfIds: ['classics'] }),
      NOW,
    );

    expect(combined.ownership).toBe('borrowed');
    expect(combined.shelfIds).toEqual([]);
  });

  it('keeps the local loan when the file reuses its id', () => {
    const preparation = jsonPreparation({
      books: [book({ id: 'local-book' })],
      loans: [
        {
          id: 'same',
          bookId: 'local-book',
          direction: 'lent',
          person: 'File',
          since: '2026-01-01',
          returnedAt: '2026-02-01',
        },
      ],
    });
    const current = {
      books: [book({ id: 'local-book' })],
      shelves: [] as Shelf[],
      loans: [
        {
          id: 'same',
          bookId: 'local-book',
          direction: 'lent',
          person: 'Local',
          since: '2025-01-01',
          returnedAt: '2025-02-01',
        },
      ] as Loan[],
      settings: createDefaultUserSettings(),
    };

    expect(resolveImport(preparation, current, 'replace', { now: NOW }).data.loans).toEqual([]);
  });

  it('drops loans of books that are not written', () => {
    const preparation = jsonPreparation({
      books: [book({ id: 'local-book' })],
      loans: [
        { id: 'loan', bookId: 'other-book', direction: 'lent', person: 'Ana', since: '2026-01-01' },
      ],
    });
    const current = {
      books: [book({ id: 'local-book' })],
      shelves: [] as Shelf[],
      loans: [] as Loan[],
      settings: createDefaultUserSettings(),
    };

    expect(resolveImport(preparation, current, 'replace', { now: NOW }).data.loans).toEqual([]);
  });
});

describe('combineBooks', () => {
  it('keeps local values and fills only the missing ones', () => {
    const local = book({
      title: 'Local',
      authors: ['Local Author'],
      publisher: 'Local publisher',
      publishedYear: 2000,
      pages: 100,
      language: 'es',
      format: 'paperback',
      synopsis: 'Local synopsis',
      location: 'Local shelf',
      notes: 'Local note',
      price: 10,
      rating: 4,
      progressPage: 20,
      readingStatus: 'reading',
      startedAt: '2026-01-01',
      finishedAt: '2026-02-01',
      source: 'manual',
      tags: ['a'],
      shelfIds: ['classics'],
    });
    const imported = book({
      id: 'file',
      title: 'Imported',
      authors: ['Imported Author'],
      publisher: 'Imported publisher',
      publishedYear: 1999,
      pages: 200,
      language: 'en',
      format: 'ebook',
      synopsis: 'Imported synopsis',
      location: 'Imported shelf',
      notes: 'Imported note',
      price: 5,
      rating: 2,
      progressPage: 100,
      readingStatus: 'read',
      startedAt: '2025-01-01',
      finishedAt: '2025-02-01',
      source: 'import',
      tags: ['a', 'b'],
      shelfIds: ['classics', 'favorites'],
    });

    const result = combineBooks(local, imported, NOW);

    expect(result.title).toBe('Local');
    expect(result.authors).toEqual(['Local Author']);
    expect(result.publisher).toBe('Local publisher');
    expect(result.publishedYear).toBe(2000);
    expect(result.pages).toBe(100);
    expect(result.language).toBe('es');
    expect(result.format).toBe('paperback');
    expect(result.synopsis).toBe('Local synopsis');
    expect(result.location).toBe('Local shelf');
    expect(result.notes).toBe('Local note');
    expect(result.price).toBe(10);
    expect(result.rating).toBe(4);
    expect(result.progressPage).toBe(20);
    expect(result.readingStatus).toBe('reading');
    expect(result.startedAt).toBe('2026-01-01');
    expect(result.finishedAt).toBe('2026-02-01');
    expect(result.source).toBe('manual');
    expect(result.tags).toEqual(['a', 'b']);
    expect(result.shelfIds).toEqual(['classics', 'favorites']);
    expect(result.updatedAt).toBe(NOW);
  });

  it('takes imported values when the local field is missing', () => {
    const local = book({ title: '  ', authors: [], tags: [] });
    const imported = book({
      title: 'Imported',
      authors: ['Imported Author'],
      publisher: 'Publisher',
      publishedYear: 1999,
      pages: 200,
      language: 'en',
      format: 'ebook',
      synopsis: 'Synopsis',
      location: 'Shelf',
      tags: ['tag'],
    });

    const result = combineBooks(local, imported, NOW);

    expect(result.title).toBe('Imported');
    expect(result.authors).toEqual(['Imported Author']);
    expect(result.publisher).toBe('Publisher');
    expect(result.publishedYear).toBe(1999);
    expect(result.pages).toBe(200);
    expect(result.language).toBe('en');
    expect(result.format).toBe('ebook');
    expect(result.synopsis).toBe('Synopsis');
    expect(result.location).toBe('Shelf');
    expect(result.tags).toEqual(['tag']);
  });

  it('never takes the imported ownership or reading status', () => {
    const local = book({ ownership: 'wishlist', readingStatus: 'pending', shelfIds: [] });
    const imported = book({ ownership: 'owned', readingStatus: 'read', shelfIds: ['classics'] });

    const result = combineBooks(local, imported, NOW);

    expect(result.ownership).toBe('wishlist');
    expect(result.readingStatus).toBe('pending');
    expect(result.shelfIds).toEqual([]);
  });

  it('prefers a local custom cover, then an imported custom cover', () => {
    expect(
      combineBooks(book({ cover: { kind: 'custom' } }), book({ cover: { kind: 'custom' } }), NOW)
        .cover,
    ).toEqual({ kind: 'custom' });
    expect(
      combineBooks(
        book({ cover: { kind: 'remote', url: 'https://example.com/a.jpg' } }),
        book({ cover: { kind: 'custom' } }),
        NOW,
      ).cover,
    ).toEqual({ kind: 'custom' });
    expect(
      combineBooks(
        book({ cover: { kind: 'none' } }),
        book({ cover: { kind: 'remote', url: 'https://example.com/a.jpg' } }),
        NOW,
      ).cover,
    ).toEqual({ kind: 'remote', url: 'https://example.com/a.jpg' });
  });

  it('recalculates the review flag', () => {
    const incomplete = book({ review: 'incomplete' });

    expect(
      combineBooks(
        incomplete,
        book({ cover: { kind: 'remote', url: 'https://example.com/a.jpg' } }),
        NOW,
      ).review,
    ).toBeUndefined();
    expect(
      combineBooks(book({ review: 'not-found' }), book({ cover: { kind: 'none' } }), NOW).review,
    ).toBe('not-found');
    expect(
      combineBooks(
        book({ title: '', authors: [], cover: { kind: 'none' }, review: undefined }),
        book({ title: '', authors: [], cover: { kind: 'none' } }),
        NOW,
      ).review,
    ).toBe('incomplete');
  });

  it('unions finished reading histories without duplicates', () => {
    const first = { startedAt: '2024-01-01', finishedAt: '2024-02-01' };
    const second = { startedAt: '2025-01-01', finishedAt: '2025-02-01' };
    const result = combineBooks(
      book({ finishedReadings: [first] }),
      book({ finishedReadings: [first, second] }),
      NOW,
    );

    expect(result.finishedReadings).toEqual([first, second]);
  });

  it('unions the current finished readings from both copies', () => {
    const result = combineBooks(
      book({ startedAt: '2025-01-01', finishedAt: '2025-02-01' }),
      book({ startedAt: '2024-01-01', finishedAt: '2024-02-01' }),
      NOW,
    );

    expect(result.finishedAt).toBe('2025-02-01');
    expect(result.finishedReadings).toEqual([
      { startedAt: '2024-01-01', finishedAt: '2024-02-01' },
      { startedAt: '2025-01-01', finishedAt: '2025-02-01' },
    ]);
  });
});
