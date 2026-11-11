import type { BookDraft } from './book-draft';
import { bookDraftFromMetadata, emptyBookDraft, isBookDraftComplete } from './book-draft';
import type { BookMetadata } from '../metadata/metadata';
import { createBook, newBookFromDraft, parseAuthors, parseIsbn } from './book-factory';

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
    genre: 'magical-realism',
    location: 'Salón',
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
      genre: { kind: 'key', key: 'magical-realism' },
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
    const metadataDraft = bookDraftFromMetadata(metadata({ coverUrl: undefined }));

    expect(isBookDraftComplete(metadataDraft)).toBe(false);
    expect(
      newBookFromDraft(metadataDraft, {
        shelfIds: [],
        source: 'search',
        review: isBookDraftComplete(metadataDraft) ? undefined : 'incomplete',
      }).review,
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
      genre: { kind: 'key', key: 'magical-realism' },
      location: 'Salón',
      cover: { kind: 'none' },
      ownership: 'owned',
      readingStatus: 'pending',
      shelfIds: ['favorites'],
      source: 'manual',
    });
    expect(book.review).toBeUndefined();
  });

  it('uses a custom genre only when text is provided', () => {
    const withText = newBookFromDraft(draft({ genre: 'custom', genreCustom: 'Novela rusa' }), {
      shelfIds: [],
      source: 'manual',
    });
    const withoutText = newBookFromDraft(draft({ genre: 'custom', genreCustom: '  ' }), {
      shelfIds: [],
      source: 'manual',
    });

    expect(withText.genre).toEqual({ kind: 'custom', text: 'Novela rusa' });
    expect(withoutText.genre).toBeUndefined();
  });
});
