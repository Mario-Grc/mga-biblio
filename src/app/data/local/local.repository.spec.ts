import 'fake-indexeddb/auto';
import {
  createDefaultUserSettings,
  type Book,
  type LibraryExport,
  type Loan,
  type Shelf,
} from '../../core/models';
import type { MgaBiblioDatabase } from './local-database';
import { normalizeStoredBook, LocalRepository } from './local.repository';

function book(overrides: Partial<Book> = {}): Book {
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
    source: 'import',
    addedAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function shelf(overrides: Partial<Shelf> = {}): Shelf {
  return {
    id: 'shelf-1',
    kind: 'custom',
    name: 'Clásicos',
    color: 'brown',
    order: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function loan(overrides: Partial<Loan> = {}): Loan {
  return {
    id: 'loan-1',
    bookId: 'book-1',
    direction: 'lent',
    person: 'Ana',
    since: '2026-05-01',
    ...overrides,
  };
}

function library(overrides: Partial<LibraryExport> = {}): LibraryExport {
  return {
    version: 1,
    exportedAt: '2026-06-01T00:00:00.000Z',
    books: [],
    shelves: [],
    loans: [],
    settings: createDefaultUserSettings(),
    covers: {},
    ...overrides,
  };
}

function databaseName(): string {
  return `mga-biblio-test-${crypto.randomUUID()}`;
}

/** Closes the underlying database so the next write fails, to exercise rollbacks. */
function closeDatabase(repository: LocalRepository): void {
  (repository as unknown as { db: MgaBiblioDatabase }).db.close();
}

describe('normalizeStoredBook', () => {
  it('keeps known genres and drops unknown values and duplicates', () => {
    const stored = book({ genres: ['classic', 'classic', 'unknown'] as never });

    expect(normalizeStoredBook(stored).genres).toEqual(['classic']);
  });

  it('adds an empty genre list to records saved before genres existed', () => {
    const legacy = {
      ...book(),
      genre: { kind: 'key', key: 'classic' },
      genres: undefined,
    } as unknown as Book;
    const normalized = normalizeStoredBook(legacy);

    expect(normalized.genres).toEqual([]);
    expect('genre' in normalized).toBe(false);
  });

  it('does not mutate the stored record', () => {
    const stored = book({ genres: ['mystery', 'unknown'] as never });

    normalizeStoredBook(stored);

    expect(stored.genres).toEqual(['mystery', 'unknown']);
  });
});

describe('LocalRepository.importAll', () => {
  it('merges books, shelves, loans, settings and covers', async () => {
    const repository = new LocalRepository(databaseName());
    await repository.init();
    await repository.createBook(book({ id: 'existing', title: 'Existing' }));

    const data = library({
      books: [book({ id: 'existing', title: 'Updated' }), book({ id: 'new', title: 'New' })],
      shelves: [
        {
          id: 'classics',
          kind: 'custom',
          name: 'Clásicos',
          color: 'brown',
          order: 1,
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      loans: [
        {
          id: 'loan-1',
          bookId: 'new',
          direction: 'lent',
          person: 'Ana',
          since: '2026-05-01',
        },
      ],
      settings: {
        readingGoals: [{ year: 2026, target: 12 }],
        metadataProviders: { openLibrary: false },
      },
      covers: { new: 'data:image/png;base64,aGVsbG8=' },
    });

    await repository.importAll(data, 'merge');

    expect(repository.books()).toHaveLength(2);
    expect(repository.books().find((entry) => entry.id === 'existing')?.title).toBe('Updated');
    expect(repository.shelves().some((shelf) => shelf.id === 'classics')).toBe(true);
    expect(repository.loans()).toHaveLength(1);
    expect(repository.settings().readingGoals).toEqual([{ year: 2026, target: 12 }]);
    expect(repository.settings().metadataProviders['openLibrary']).toBe(false);

    const cover = await repository.getCover('new');

    // fake-indexeddb does not clone jsdom's Blob, so only the stored record is
    // checked here; the bytes and MIME type are covered by data-url.spec.ts.
    expect(cover).not.toBeNull();
  });

  it('replaces the whole library in replace mode', async () => {
    const repository = new LocalRepository(databaseName());
    await repository.init();
    await repository.createBook(book({ id: 'old' }));
    await repository.saveShelf({
      id: 'old-shelf',
      kind: 'custom',
      name: 'Antigua',
      color: 'gray',
      order: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
    });

    await repository.importAll(
      library({
        books: [book({ id: 'fresh' })],
        shelves: [
          {
            id: 'fresh-shelf',
            kind: 'custom',
            name: 'Nueva',
            color: 'teal',
            order: 2,
            createdAt: '2026-02-01T00:00:00.000Z',
          },
        ],
      }),
      'replace',
    );

    expect(repository.books().map((entry) => entry.id)).toEqual(['fresh']);
    expect(
      repository
        .shelves()
        .map((shelf) => shelf.id)
        .sort(),
    ).toEqual(['favorites', 'fresh-shelf']);
    expect(repository.loans()).toEqual([]);
  });

  it('writes nothing when a cover is not a valid base64 data URL', async () => {
    const repository = new LocalRepository(databaseName());
    await repository.init();
    await repository.createBook(book({ id: 'existing', title: 'Existing' }));

    await expect(
      repository.importAll(
        library({
          books: [book({ id: 'new' })],
          covers: { new: 'https://example.com/cover.jpg' },
        }),
        'merge',
      ),
    ).rejects.toThrow();

    expect(repository.books().map((entry) => entry.id)).toEqual(['existing']);
    expect(repository.books()[0].title).toBe('Existing');
  });
});

describe('LocalRepository.clearAll', () => {
  it('removes books, shelves, loans, covers and settings, keeping only Favorites', async () => {
    const repository = new LocalRepository(databaseName());
    await repository.init();

    await repository.createBook(book({ id: 'book-1', shelfIds: ['classics'] }));
    await repository.saveShelf({
      id: 'classics',
      kind: 'custom',
      name: 'Clásicos',
      color: 'brown',
      order: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    await repository.saveLoan({
      id: 'loan-1',
      bookId: 'book-1',
      direction: 'lent',
      person: 'Ana',
      since: '2026-01-02',
    });
    await repository.saveCover('book-1', new Blob(['cover'], { type: 'image/jpeg' }));
    await repository.saveSettings({
      readingGoals: [{ year: 2026, target: 24 }],
      metadataProviders: { openLibrary: false },
    });

    expect(await repository.getCover('book-1')).not.toBeNull();

    await repository.clearAll();

    expect(repository.books()).toEqual([]);
    expect(repository.loans()).toEqual([]);
    expect(repository.shelves()).toHaveLength(1);
    expect(repository.shelves()[0].kind).toBe('favorites');
    expect(repository.shelves()[0].id).toBe('favorites');
    expect(await repository.getCover('book-1')).toBeNull();
    expect(repository.settings()).toEqual(createDefaultUserSettings());
  });

  it('stays empty and usable when clearing an already empty library', async () => {
    const repository = new LocalRepository(databaseName());
    await repository.init();

    await repository.clearAll();

    expect(repository.books()).toEqual([]);
    expect(repository.shelves()).toHaveLength(1);
    expect(repository.shelves()[0].kind).toBe('favorites');

    await repository.createBook(book({ id: 'after-clear' }));
    expect(repository.books().map((entry) => entry.id)).toEqual(['after-clear']);
  });
});

describe('LocalRepository cached remote covers', () => {
  it('stores, reads and deletes cached covers without exporting them', async () => {
    const repository = new LocalRepository(databaseName());
    await repository.init();
    await repository.createBook(
      book({
        id: 'book-1',
        cover: {
          kind: 'remote',
          url: 'https://covers.openlibrary.org/b/isbn/9788497592208-L.jpg?default=false',
        },
      }),
    );

    const key = 'book-1|https://covers.openlibrary.org/b/isbn/9788497592208-M.jpg?default=false';

    await repository.saveCachedCover(
      key,
      'book-1',
      'https://covers.openlibrary.org/b/isbn/9788497592208-M.jpg?default=false',
      new Blob(['cover'], { type: 'image/jpeg' }),
    );

    // fake-indexeddb does not clone jsdom's Blob, so only presence is checked.
    expect(await repository.getCachedCover(key)).not.toBeNull();
    expect((await repository.exportAll()).covers).toEqual({});

    await repository.deleteCachedCovers('book-1');
    expect(await repository.getCachedCover(key)).toBeNull();
  });

  it('removes cached covers when its book is deleted', async () => {
    const repository = new LocalRepository(databaseName());
    await repository.init();
    await repository.createBook(book({ id: 'book-1' }));
    await repository.saveCachedCover(
      'book-1|https://example.com/a-M.jpg',
      'book-1',
      'https://example.com/a-M.jpg',
      new Blob(['cover']),
    );

    await repository.deleteBook('book-1');

    expect(await repository.getCachedCover('book-1|https://example.com/a-M.jpg')).toBeNull();
  });

  it('removes cached covers when importing in replace mode', async () => {
    const repository = new LocalRepository(databaseName());
    await repository.init();
    await repository.createBook(book({ id: 'book-1' }));
    await repository.saveCachedCover(
      'book-1|https://example.com/a-M.jpg',
      'book-1',
      'https://example.com/a-M.jpg',
      new Blob(['cover']),
    );

    await repository.importAll(library({ books: [book({ id: 'fresh' })] }), 'replace');

    expect(await repository.getCachedCover('book-1|https://example.com/a-M.jpg')).toBeNull();
  });

  it('removes cached covers when the library is cleared', async () => {
    const repository = new LocalRepository(databaseName());
    await repository.init();
    await repository.createBook(book({ id: 'book-1' }));
    await repository.saveCachedCover(
      'book-1|https://example.com/a-M.jpg',
      'book-1',
      'https://example.com/a-M.jpg',
      new Blob(['cover']),
    );

    await repository.clearAll();

    expect(await repository.getCachedCover('book-1|https://example.com/a-M.jpg')).toBeNull();
  });
});

describe('LocalRepository.patchBook', () => {
  it('protects the id, normalizes genres and persists the patch', async () => {
    const name = databaseName();
    const repository = new LocalRepository(name);
    await repository.init();
    await repository.createBook(book({ id: 'book-1', genres: ['classic'] }));

    await repository.patchBook('book-1', {
      id: 'other',
      title: 'Nuevo título',
      genres: ['mystery', 'mystery', 'unknown'] as unknown as Book['genres'],
    });

    const patched = repository.books()[0];
    expect(patched.id).toBe('book-1');
    expect(patched.title).toBe('Nuevo título');
    expect(patched.genres).toEqual(['mystery']);
    expect(patched.updatedAt).not.toBe('2026-01-01T00:00:00.000Z');

    const reopened = new LocalRepository(name);
    await reopened.init();
    expect(reopened.books()[0]?.title).toBe('Nuevo título');
    expect(reopened.books()[0]?.genres).toEqual(['mystery']);
  });

  it('does nothing for an unknown book id', async () => {
    const repository = new LocalRepository(databaseName());
    await repository.init();
    await repository.createBook(book({ id: 'book-1' }));

    await repository.patchBook('missing', { title: 'Fantasma' });

    expect(repository.books()).toHaveLength(1);
    expect(repository.books()[0].title).toBe('Cien años de soledad');
  });

  it('rolls back the optimistic update when the write fails', async () => {
    const repository = new LocalRepository(databaseName());
    await repository.init();
    await repository.createBook(book({ id: 'book-1' }));

    closeDatabase(repository);

    await expect(repository.patchBook('book-1', { title: 'Nuevo título' })).rejects.toThrow();
    expect(repository.books()[0].title).toBe('Cien años de soledad');
  });
});

describe('LocalRepository.deleteShelf', () => {
  it('refuses to delete the favorites shelf', async () => {
    const repository = new LocalRepository(databaseName());
    await repository.init();
    const favorites = repository.shelves()[0];

    await repository.createBook(book({ id: 'book-1', shelfIds: [favorites.id] }));

    await expect(repository.deleteShelf(favorites.id)).rejects.toThrow('favorites');
    expect(repository.shelves().map((entry) => entry.id)).toContain(favorites.id);
    expect(repository.books()[0].shelfIds).toEqual([favorites.id]);
  });

  it('detaches the shelf from its books and removes it', async () => {
    const repository = new LocalRepository(databaseName());
    await repository.init();
    await repository.saveShelf(shelf({ id: 'shelf-1' }));
    await repository.createBook(book({ id: 'book-1', shelfIds: ['shelf-1'] }));

    await repository.deleteShelf('shelf-1');

    expect(repository.shelves().some((entry) => entry.id === 'shelf-1')).toBe(false);
    expect(repository.books()[0].shelfIds).toEqual([]);
  });

  it('rolls back shelves and books when the write fails', async () => {
    const repository = new LocalRepository(databaseName());
    await repository.init();
    await repository.saveShelf(shelf({ id: 'shelf-1' }));
    await repository.createBook(book({ id: 'book-1', shelfIds: ['shelf-1'] }));

    closeDatabase(repository);

    await expect(repository.deleteShelf('shelf-1')).rejects.toThrow();
    expect(repository.shelves().some((entry) => entry.id === 'shelf-1')).toBe(true);
    expect(repository.books()[0].shelfIds).toEqual(['shelf-1']);
  });
});

describe('LocalRepository.deleteLoan', () => {
  it('removes the loan', async () => {
    const repository = new LocalRepository(databaseName());
    await repository.init();
    await repository.createBook(book({ id: 'book-1' }));
    await repository.saveLoan(loan());

    await repository.deleteLoan('loan-1');

    expect(repository.loans()).toEqual([]);
  });

  it('rolls back when the write fails', async () => {
    const repository = new LocalRepository(databaseName());
    await repository.init();
    await repository.createBook(book({ id: 'book-1' }));
    await repository.saveLoan(loan());

    closeDatabase(repository);

    await expect(repository.deleteLoan('loan-1')).rejects.toThrow();
    expect(repository.loans().map((entry) => entry.id)).toEqual(['loan-1']);
  });
});

describe('LocalRepository covers', () => {
  it('getCovers returns stored covers by id and null for missing ones', async () => {
    const repository = new LocalRepository(databaseName());
    await repository.init();
    await repository.createBook(book({ id: 'book-1' }));
    await repository.saveCover('book-1', new Blob(['cover'], { type: 'image/jpeg' }));

    expect((await repository.getCovers([])).size).toBe(0);

    const covers = await repository.getCovers(['book-1', 'missing']);
    expect(covers.size).toBe(2);
    // fake-indexeddb does not clone jsdom's Blob, so only presence is checked.
    expect(covers.get('book-1')).not.toBeNull();
    expect(covers.get('missing')).toBeNull();
  });

  it('deleteCover removes the stored cover', async () => {
    const repository = new LocalRepository(databaseName());
    await repository.init();
    await repository.createBook(book({ id: 'book-1' }));
    await repository.saveCover('book-1', new Blob(['cover'], { type: 'image/jpeg' }));

    expect(await repository.getCover('book-1')).not.toBeNull();

    await repository.deleteCover('book-1');

    expect(await repository.getCover('book-1')).toBeNull();
    expect((await repository.getCovers(['book-1'])).get('book-1')).toBeNull();
  });
});
