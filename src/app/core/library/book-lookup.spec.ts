import type { BookMetadata } from '../metadata/metadata';
import type { Book } from '../models';
import { lookupPatch, missingRequiredFields, reviewClearPatch } from './book-lookup';

function book(overrides: Partial<Book> = {}): Book {
  return {
    id: 'book-1',
    title: 'Título',
    authors: ['Autora'],
    isbn13: '9788497592208',
    genres: [],
    cover: { kind: 'none' },
    ownership: 'owned',
    readingStatus: 'pending',
    shelfIds: [],
    tags: [],
    source: 'manual',
    addedAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function metadata(overrides: Partial<BookMetadata> = {}): BookMetadata {
  return {
    title: 'Cien años de soledad',
    authors: ['Gabriel García Márquez'],
    isbn13: '9788497592208',
    publisher: 'Sudamericana',
    publishedYear: 1967,
    pages: 471,
    language: 'es',
    format: 'paperback',
    synopsis: 'La historia de la familia Buendía.',
    coverUrl: 'https://covers.example/cien.jpg',
    subjects: ['Magical realism'],
    ...overrides,
  };
}

describe('missingRequiredFields', () => {
  it('lists title, authors and cover in order when everything is missing', () => {
    expect(
      missingRequiredFields(book({ title: '', authors: [], cover: { kind: 'none' } })),
    ).toEqual(['title', 'authors', 'cover']);
  });

  it('returns only the missing fields and nothing when the book is complete', () => {
    expect(
      missingRequiredFields(
        book({ title: '  ', authors: ['Autora'], cover: { kind: 'remote', url: 'x' } }),
      ),
    ).toEqual(['title']);
    expect(
      missingRequiredFields(
        book({
          title: 'Título',
          authors: ['Autora'],
          cover: { kind: 'remote', url: 'x' },
        }),
      ),
    ).toEqual([]);
  });
});

describe('reviewClearPatch', () => {
  it('clears the review flag when the changes complete the book', () => {
    expect(
      reviewClearPatch(book({ title: '', authors: ['Autora'], review: 'incomplete' }), {
        title: 'Título',
      }),
    ).toEqual({ review: undefined });
  });

  it('keeps the review flag when something is still missing', () => {
    expect(
      reviewClearPatch(book({ authors: [], cover: { kind: 'none' }, review: 'not-found' }), {
        title: 'Título',
      }),
    ).toEqual({});
  });

  it('never marks a book that was not flagged for review', () => {
    expect(
      reviewClearPatch(book({ title: '', authors: [], cover: { kind: 'none' } }), {
        title: 'Título',
      }),
    ).toEqual({});
  });
});

describe('lookupPatch', () => {
  it('fills empty fields and keeps everything the user already wrote', () => {
    const target = book({
      title: '',
      authors: [],
      publisher: 'Mi editorial',
      publishedYear: 1999,
      genres: ['classic'],
      review: 'not-found',
      cover: { kind: 'none' },
    });

    const patch = lookupPatch(target, { outcome: 'complete', metadata: metadata() });

    expect(patch).toMatchObject({
      title: 'Cien años de soledad',
      authors: ['Gabriel García Márquez'],
      pages: 471,
      language: 'es',
      format: 'paperback',
      synopsis: 'La historia de la familia Buendía.',
      cover: { kind: 'remote', url: 'https://covers.example/cien.jpg' },
      review: undefined,
    });
    expect('publisher' in patch).toBe(false);
    expect('publishedYear' in patch).toBe(false);
    expect('genres' in patch).toBe(false);
  });

  it('only fills genres when the book has none', () => {
    expect(lookupPatch(book(), { outcome: 'complete', metadata: metadata() }).genres).toEqual([
      'magical-realism',
    ]);

    const withGenre = book({ genres: ['classic'] });
    expect('genres' in lookupPatch(withGenre, { outcome: 'complete', metadata: metadata() })).toBe(
      false,
    );
  });

  it('fills a missing isbn13 from the lookup without touching the isbn10', () => {
    const target = book({ isbn10: '8497592203', isbn13: undefined });

    const patch = lookupPatch(target, { outcome: 'complete', metadata: metadata() });

    expect(patch.isbn13).toBe('9788497592208');
    expect('isbn10' in patch).toBe(false);
  });

  it('never overwrites an existing isbn13 or isbn10', () => {
    const target = book({
      isbn10: '8497592203',
      isbn13: '9788497592208',
    });

    const patch = lookupPatch(target, {
      outcome: 'complete',
      metadata: metadata({ isbn10: '0000000000', isbn13: '9780000000000' }),
    });

    expect('isbn10' in patch).toBe(false);
    expect('isbn13' in patch).toBe(false);
  });

  it('treats whitespace-only text as empty and trims what it fills', () => {
    const target = book({
      title: '  ',
      authors: [],
      publisher: '   ',
      language: ' ',
      synopsis: '  ',
    });

    const patch = lookupPatch(target, {
      outcome: 'complete',
      metadata: metadata({
        title: '  Cien años de soledad  ',
        authors: ['  Gabriel García Márquez ', ' ', ''],
        publisher: '  Sudamericana  ',
        language: ' es ',
        synopsis: '  La historia de la familia Buendía.  ',
      }),
    });

    expect(patch.title).toBe('Cien años de soledad');
    expect(patch.authors).toEqual(['Gabriel García Márquez']);
    expect(patch.publisher).toBe('Sudamericana');
    expect(patch.language).toBe('es');
    expect(patch.synopsis).toBe('La historia de la familia Buendía.');
  });

  it('keeps an existing format and ignores a blank cover URL', () => {
    const target = book({
      format: 'hardcover',
      title: '',
      authors: [],
    });

    const patch = lookupPatch(target, {
      outcome: 'incomplete',
      metadata: metadata({ coverUrl: '   ', format: 'ebook' }),
    });

    expect('format' in patch).toBe(false);
    expect('cover' in patch).toBe(false);
  });

  it('never overwrites an existing cover', () => {
    const remote = book({ cover: { kind: 'remote', url: 'https://mine.example/cover.jpg' } });
    const patch = lookupPatch(remote, { outcome: 'complete', metadata: metadata() });

    expect('cover' in patch).toBe(false);

    const custom = book({ cover: { kind: 'custom' }, coverOriginal: { kind: 'none' } });
    expect('cover' in lookupPatch(custom, { outcome: 'complete', metadata: metadata() })).toBe(
      false,
    );
  });

  it('clears the review flag once the book becomes complete', () => {
    const target = book({
      title: 'Título',
      authors: ['Autora'],
      cover: { kind: 'none' },
      review: 'pending-lookup',
    });

    const patch = lookupPatch(target, { outcome: 'incomplete', metadata: metadata() });

    expect(patch.cover).toEqual({ kind: 'remote', url: 'https://covers.example/cien.jpg' });
    expect(patch.review).toBeUndefined();
    expect('review' in patch).toBe(true);
  });

  it('updates the review reason when the sources only return partial data', () => {
    const target = book({
      title: '',
      authors: [],
      cover: { kind: 'none' },
      review: 'pending-lookup',
    });
    const partial = metadata({ authors: [], coverUrl: undefined, subjects: [] });

    const patch = lookupPatch(target, { outcome: 'incomplete', metadata: partial });

    expect(patch.title).toBe('Cien años de soledad');
    expect(patch.review).toBe('incomplete');
  });

  it('does not flag a book that was not marked for review', () => {
    const target = book({ title: '', authors: [], cover: { kind: 'none' } });
    const partial = metadata({ authors: [], coverUrl: undefined, subjects: [] });

    const patch = lookupPatch(target, { outcome: 'incomplete', metadata: partial });

    expect('review' in patch).toBe(false);
  });

  it('returns no changes for missing metadata or failed outcomes', () => {
    expect(lookupPatch(book(), { outcome: 'not-found', metadata: null })).toEqual({});
    expect(lookupPatch(book(), { outcome: 'lookup-failed', metadata: null })).toEqual({});
    expect(lookupPatch(book(), { outcome: 'no-sources', metadata: null })).toEqual({});
    expect(lookupPatch(book(), { outcome: 'not-found', metadata: metadata() })).toEqual({});
  });
});
