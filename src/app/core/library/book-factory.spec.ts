import type { BookDraft } from './book-draft';
import { bookDraftFromMetadata, emptyBookDraft } from './book-draft';
import type { GenreKey } from '../metadata/genres';
import type { BookMetadata } from '../metadata/metadata';
import type { Book } from '../models';
import {
  createBook,
  newBookFromDraft,
  normalizeStoredBook,
  parseAuthors,
  parseIsbn,
} from './book-factory';

function metadata(overrides: Partial<BookMetadata> = {}): BookMetadata {
  return {
    title: 'Cien años de soledad',
    authors: ['Gabriel García Márquez'],
    isbn13: '9788497592208',
    isbn10: '8497592204',
    publisher: 'Sudamericana',
    publishedYear: 1967,
    pages: 471,
    language: 'es',
    coverUrl: 'https://example.com/cover.jpg',
    subjects: ['Magical realism'],
    ...overrides,
  };
}

function draft(overrides: Partial<BookDraft> = {}): BookDraft {
  return {
    ...emptyBookDraft(),
    title: 'Cien años de soledad',
    authors: 'Gabriel García Márquez\n',
    isbn: '84-9759-220-4',
    publisher: 'Sudamericana',
    publishedYear: 1967,
    pages: 471,
    language: 'es',
    format: 'paperback',
    genres: ['magical-realism'],
    location: 'Salón',
    ...overrides,
  };
}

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

describe('book-factory', () => {
  it('parses one author per line and ignores empty lines', () => {
    expect(parseAuthors(' Gabriel García Márquez \n\n Isabel Allende ')).toEqual([
      'Gabriel García Márquez',
      'Isabel Allende',
    ]);
  });

  it('parses ISBN-10 and ISBN-13 into both formats', () => {
    expect(parseIsbn('84-9759-220-4')).toEqual({
      isbn10: '8497592204',
      isbn13: '9788497592208',
    });
    expect(parseIsbn('9788497592208')).toEqual({
      isbn13: '9788497592208',
      isbn10: '8497592204',
    });
    expect(parseIsbn('123')).toEqual({});
  });

  it('creates a complete book from a metadata draft', () => {
    const book = createBook(
      newBookFromDraft(bookDraftFromMetadata(metadata()), {
        shelfIds: ['favorites', 'favorites'],
        source: 'search',
      }),
      {
        id: 'book-1',
        now: new Date('2026-01-01T00:00:00.000Z'),
      },
    );

    expect(book).toMatchObject({
      id: 'book-1',
      title: 'Cien años de soledad',
      authors: ['Gabriel García Márquez'],
      isbn13: '9788497592208',
      isbn10: '8497592204',
      cover: { kind: 'remote', url: 'https://example.com/cover.jpg' },
      genres: ['magical-realism'],
      ownership: 'owned',
      readingStatus: 'pending',
      shelfIds: ['favorites'],
      source: 'search',
      addedAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    expect(book.review).toBeUndefined();
  });

  it('passes the incomplete review flag to the stored book', () => {
    expect(
      newBookFromDraft(draft(), { shelfIds: [], source: 'search', review: 'incomplete' }).review,
    ).toBe('incomplete');
  });

  it('clears shelves and status for wishlist books', () => {
    const input = newBookFromDraft(draft({ ownership: 'wishlist', readingStatus: 'reading' }), {
      shelfIds: ['favorites'],
      source: 'manual',
    });

    expect(input.ownership).toBe('wishlist');
    expect(input.readingStatus).toBe('pending');
    expect(input.shelfIds).toEqual([]);
  });

  it('creates a manual book with parsed data and no cover', () => {
    const book = createBook(
      newBookFromDraft(draft(), { shelfIds: ['favorites'], source: 'manual' }),
      {
        id: 'book-2',
        now: new Date('2026-01-01T00:00:00.000Z'),
      },
    );

    expect(book).toMatchObject({
      id: 'book-2',
      title: 'Cien años de soledad',
      authors: ['Gabriel García Márquez'],
      isbn13: '9788497592208',
      isbn10: '8497592204',
      publisher: 'Sudamericana',
      publishedYear: 1967,
      pages: 471,
      language: 'es',
      format: 'paperback',
      genres: ['magical-realism'],
      location: 'Salón',
      cover: { kind: 'none' },
      ownership: 'owned',
      readingStatus: 'pending',
      shelfIds: ['favorites'],
      source: 'manual',
    });
    expect(book.review).toBeUndefined();
  });

  it('keeps only known genres and removes duplicates', () => {
    const input = newBookFromDraft(
      draft({ genres: ['classic', 'classic', 'unknown' as GenreKey] }),
      {
        shelfIds: [],
        source: 'manual',
      },
    );
    const book = createBook(input, {
      id: 'book-3',
      now: new Date('2026-01-01T00:00:00.000Z'),
    });

    expect(book.genres).toEqual(['classic']);
  });
});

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

  it('drops the shelves of every non-owned book (LOAN-07)', () => {
    const stored = book({
      ownership: 'borrowed',
      readingStatus: 'reading',
      shelfIds: ['favorites', 'classics'],
    });

    const normalized = normalizeStoredBook(stored);

    expect(normalized.shelfIds).toEqual([]);
    expect(normalized.readingStatus).toBe('reading');
    expect(normalizeStoredBook(book({ shelfIds: ['classics'] })).shelfIds).toEqual(['classics']);
  });
});
