import type { Book } from '../models';
import { bookDetailsPatch, bookToDraft } from './book-edit';

function book(overrides: Partial<Book> = {}): Book {
  return {
    id: 'book-1',
    title: 'Cien años de soledad',
    authors: ['Gabriel García Márquez', 'Isabel Allende'],
    isbn13: '9788497592208',
    isbn10: '8497592204',
    publisher: 'Sudamericana',
    publishedYear: 1967,
    pages: 471,
    language: 'es',
    format: 'paperback',
    genres: ['magical-realism'],
    synopsis: 'La historia de la familia Buendía.',
    cover: { kind: 'remote', url: 'https://example.com/cover.jpg' },
    ownership: 'owned',
    readingStatus: 'read',
    rating: 4,
    startedAt: '2024-01-01',
    finishedAt: '2024-02-01',
    shelfIds: ['favorites'],
    tags: [],
    location: 'Salón',
    notes: 'Una nota',
    price: 24.9,
    source: 'search',
    addedAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('book-edit', () => {
  it('fills the draft with the stored book and keeps the values edited elsewhere', () => {
    const stored = book();

    expect(bookToDraft(stored)).toEqual({
      title: stored.title,
      authors: 'Gabriel García Márquez\nIsabel Allende',
      isbn: '9788497592208',
      publisher: 'Sudamericana',
      publishedYear: 1967,
      pages: 471,
      language: 'es',
      format: 'paperback',
      genres: ['magical-realism'],
      location: 'Salón',
      synopsis: 'La historia de la familia Buendía.',
      price: 24.9,
      ownership: 'owned',
      readingStatus: 'read',
      cover: { kind: 'remote', url: 'https://example.com/cover.jpg' },
    });
  });

  it('falls back to the ISBN-10 and to empty values when the book lacks data', () => {
    const draft = bookToDraft(
      book({
        isbn13: undefined,
        publisher: undefined,
        publishedYear: undefined,
        pages: undefined,
        language: undefined,
        format: undefined,
        location: undefined,
        synopsis: undefined,
        price: undefined,
        cover: { kind: 'none' },
      }),
    );

    expect(draft.isbn).toBe('8497592204');
    expect(draft.publisher).toBe('');
    expect(draft.publishedYear).toBeNull();
    expect(draft.pages).toBeNull();
    expect(draft.format).toBe('');
    expect(draft.price).toBeNull();
    expect(draft.cover).toEqual({ kind: 'none' });
  });

  it('turns the draft back into the bibliographic fields only', () => {
    const draft = {
      ...bookToDraft(book()),
      title: '  Cien años de soledad  ',
      authors: 'Gabriel García Márquez\n\nIsabel Allende ',
      publisher: '  Sudamericana ',
      price: 0,
      genres: ['magical-realism', 'classic'] as const,
    };

    expect(bookDetailsPatch({ ...draft, genres: [...draft.genres] })).toEqual({
      title: 'Cien años de soledad',
      authors: ['Gabriel García Márquez', 'Isabel Allende'],
      isbn13: '9788497592208',
      isbn10: '8497592204',
      publisher: 'Sudamericana',
      publishedYear: 1967,
      pages: 471,
      language: 'es',
      format: 'paperback',
      genres: ['magical-realism', 'classic'],
      synopsis: 'La historia de la familia Buendía.',
      location: 'Salón',
      price: 0,
    });
  });

  it('clears optional fields that are emptied in the form', () => {
    const patch = bookDetailsPatch({
      ...bookToDraft(book()),
      isbn: '',
      publisher: '   ',
      publishedYear: null,
      pages: null,
      language: '',
      format: '',
      synopsis: '',
      location: '',
      price: null,
    });

    expect(patch).toMatchObject({
      isbn13: undefined,
      isbn10: undefined,
      publisher: undefined,
      publishedYear: undefined,
      pages: undefined,
      language: undefined,
      format: undefined,
      synopsis: undefined,
      location: undefined,
      price: undefined,
    });
  });

  it('does not touch the fields that the detail page owns', () => {
    const patch = bookDetailsPatch(bookToDraft(book()));

    expect(patch).not.toHaveProperty('readingStatus');
    expect(patch).not.toHaveProperty('rating');
    expect(patch).not.toHaveProperty('shelfIds');
    expect(patch).not.toHaveProperty('notes');
    expect(patch).not.toHaveProperty('cover');
    expect(patch).not.toHaveProperty('ownership');
  });
});
