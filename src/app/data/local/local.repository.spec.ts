import type { Book, GenreKey } from '../../core/models';
import { normalizeStoredBook } from './local.repository';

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

describe('normalizeStoredBook', () => {
  it('keeps known genres and drops unknown values and duplicates', () => {
    const stored = book({
      genres: ['classic', 'classic', 'unknown'] as GenreKey[],
    });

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
    const stored = book({ genres: ['mystery', 'unknown'] as GenreKey[] });

    normalizeStoredBook(stored);

    expect(stored.genres).toEqual(['mystery', 'unknown']);
  });
});
