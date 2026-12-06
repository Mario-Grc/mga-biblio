import type { BookMetadata } from '../metadata/metadata';
import {
  bookDraftFromMetadata,
  emptyBookDraft,
  isBookDraftComplete,
  ownershipFromDestination,
} from './book-draft';

function metadata(overrides: Partial<BookMetadata> = {}): BookMetadata {
  return {
    title: 'Cien años de soledad',
    authors: ['Gabriel García Márquez', 'Isabel Allende'],
    isbn13: '9788497592208',
    isbn10: '8497592204',
    publisher: 'Sudamericana',
    publishedYear: 1967,
    pages: 471,
    language: 'es',
    synopsis: 'La historia de la familia Buendía.',
    coverUrl: 'https://example.com/cover.jpg',
    subjects: ['Magical realism'],
    ...overrides,
  };
}

describe('book-draft', () => {
  it('fills the editable draft from metadata', () => {
    expect(bookDraftFromMetadata(metadata())).toMatchObject({
      title: 'Cien años de soledad',
      authors: 'Gabriel García Márquez\nIsabel Allende',
      isbn: '9788497592208',
      publisher: 'Sudamericana',
      publishedYear: 1967,
      pages: 471,
      language: 'es',
      format: '',
      genres: ['magical-realism'],
      location: '',
      synopsis: 'La historia de la familia Buendía.',
      ownership: 'owned',
      readingStatus: 'pending',
      cover: { kind: 'remote', url: 'https://example.com/cover.jpg' },
    });
  });

  it('leaves optional fields empty when the source does not provide them', () => {
    const draft = bookDraftFromMetadata(
      metadata({
        publisher: undefined,
        publishedYear: undefined,
        pages: undefined,
        language: undefined,
        synopsis: undefined,
        coverUrl: undefined,
        subjects: undefined,
      }),
    );

    expect(draft).toMatchObject({
      publisher: '',
      publishedYear: null,
      pages: null,
      language: '',
      synopsis: '',
      genres: [],
      cover: { kind: 'none' },
    });
  });

  it('suggests up to three genres from the source subjects', () => {
    const draft = bookDraftFromMetadata(
      metadata({
        subjects: ['Science fiction', 'Dystopian', 'Classics', 'Adventure stories', 'Fantasy'],
      }),
    );

    expect(draft.genres).toEqual(['science-fiction', 'dystopia', 'classic']);
  });

  it('keeps an ISBN-10 when there is no ISBN-13', () => {
    const draft = bookDraftFromMetadata(metadata({ isbn13: undefined }));

    expect(draft.isbn).toBe('8497592204');
  });

  it('fills the format returned by the source', () => {
    expect(bookDraftFromMetadata(metadata({ format: 'paperback' })).format).toBe('paperback');
  });

  it('considers a draft complete only with title, authors and cover', () => {
    const complete = bookDraftFromMetadata(metadata());

    expect(isBookDraftComplete(complete)).toBe(true);
    expect(isBookDraftComplete({ ...complete, title: '  ' })).toBe(false);
    expect(isBookDraftComplete({ ...complete, authors: '\n' })).toBe(false);
    expect(isBookDraftComplete({ ...complete, cover: { kind: 'none' } })).toBe(false);
  });

  it('starts empty with the default destination and status', () => {
    expect(emptyBookDraft()).toMatchObject({
      title: '',
      authors: '',
      ownership: 'owned',
      readingStatus: 'pending',
      cover: { kind: 'none' },
    });
  });

  describe('ownershipFromDestination', () => {
    it('opens the wishlist when the query asks for it', () => {
      expect(ownershipFromDestination('wishlist')).toBe('wishlist');
    });

    it('falls back to the library for any other value', () => {
      expect(ownershipFromDestination('owned')).toBe('owned');
      expect(ownershipFromDestination(null)).toBe('owned');
      expect(ownershipFromDestination(undefined)).toBe('owned');
      expect(ownershipFromDestination('something-else')).toBe('owned');
    });
  });
});
