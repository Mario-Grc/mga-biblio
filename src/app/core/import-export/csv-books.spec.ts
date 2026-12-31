import { createFavoritesShelf, type Book, type Shelf } from '../models';
import { CSV_HEADERS, booksFromCsv, booksToCsv } from './csv-books';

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

function importCsv(text: string, extra: { shelves?: readonly Shelf[] } = {}) {
  let sequence = 0;

  return booksFromCsv(text, {
    existingShelves: [favorites, classics, ...(extra.shelves ?? [])],
    locale: 'es',
    now: NOW,
    createId: () => `generated-${sequence++}`,
  });
}

describe('booksToCsv', () => {
  it('writes the fixed English headers', () => {
    const text = booksToCsv([], [favorites]);

    expect(text).toBe(`\uFEFFsep=,\r\n${CSV_HEADERS.join(',')}\r\n`);
  });

  it('exports every book except the ones marked for review', () => {
    const text = booksToCsv(
      [
        book({ id: 'keep', title: 'Visible' }),
        book({ id: 'review', title: 'Pendiente', review: 'incomplete' }),
      ],
      [favorites],
    );

    expect(text).toContain('Visible');
    expect(text).not.toContain('Pendiente');
  });

  it('writes multiple values with ` | `, favorites as Favorites and prices with a comma', () => {
    const text = booksToCsv(
      [
        book({
          authors: ['Uno', 'Dos'],
          genres: ['classic', 'mystery'],
          tags: ['a', 'b'],
          shelfIds: [classics.id, favorites.id],
          price: 12.95,
        }),
      ],
      [favorites, classics],
    );

    expect(text).toContain('Uno | Dos');
    expect(text).toContain('classic | mystery');
    expect(text).toContain('Clásicos | Favorites');
    expect(text).toContain('a | b');
    expect(text).toContain('12,95');
  });

  it('writes empty cells instead of missing values', () => {
    const text = booksToCsv([book()], [favorites]);
    const row = text.split('\r\n')[2];

    expect(row.split(',').length).toBe(CSV_HEADERS.length);
  });
});

describe('booksFromCsv', () => {
  it('round-trips all the columns the CSV covers', () => {
    const original = book({
      title: 'El nombre del viento',
      authors: ['Patrick Rothfuss', 'Otro Autor'],
      isbn13: '9788401352836',
      isbn10: '8401352835',
      publisher: 'Plaza & Janés',
      publishedYear: 2007,
      pages: 880,
      language: 'es',
      format: 'hardcover',
      genres: ['fantasy', 'adventure'],
      synopsis: 'Una historia.',
      cover: { kind: 'remote', url: 'https://example.com/cover.jpg' },
      readingStatus: 'reading',
      rating: 5,
      progressPage: 120,
      startedAt: '2026-02-01',
      finishedAt: '2026-03-01T00:00:00.000Z',
      shelfIds: [classics.id, favorites.id],
      tags: ['favorito', 'releer'],
      location: 'Salón',
      notes: 'Buena edición.',
      price: 24.5,
      addedAt: '2026-01-02T03:04:05.000Z',
    });
    const result = importCsv(booksToCsv([original], [favorites, classics]));

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.books).toHaveLength(1);

    const imported = result.data.books[0];

    expect(imported.id).toBe(original.id);
    expect(imported.title).toBe(original.title);
    expect(imported.authors).toEqual(original.authors);
    expect(imported.isbn13).toBe(original.isbn13);
    expect(imported.isbn10).toBe(original.isbn10);
    expect(imported.publisher).toBe(original.publisher);
    expect(imported.publishedYear).toBe(original.publishedYear);
    expect(imported.pages).toBe(original.pages);
    expect(imported.language).toBe('es');
    expect(imported.format).toBe('hardcover');
    expect(imported.genres).toEqual(original.genres);
    expect(imported.synopsis).toBe(original.synopsis);
    expect(imported.cover).toEqual(original.cover);
    expect(imported.readingStatus).toBe('reading');
    expect(imported.rating).toBe(5);
    expect(imported.progressPage).toBe(120);
    expect(imported.startedAt).toBe(original.startedAt);
    expect(imported.finishedAt).toBe(original.finishedAt);
    expect(imported.shelfIds).toEqual([classics.id, favorites.id]);
    expect(imported.tags).toEqual(original.tags);
    expect(imported.location).toBe(original.location);
    expect(imported.notes).toBe(original.notes);
    expect(imported.price).toBe(24.5);
    expect(imported.addedAt).toBe(original.addedAt);
    expect(imported.source).toBe('import');
    expect(imported.updatedAt).toBe(NOW);
  });

  it('derives the missing ISBN from the other one', () => {
    const isbn13 = importCsv(
      `sep=,\r\ntitle,authors,isbn13\r\nBook,Author,9788401352836\r\n`,
    );

    expect(isbn13.ok && isbn13.data.books[0].isbn10).toBe('8401352835');

    const isbn10 = importCsv(`sep=,\r\ntitle,authors,isbn10\r\nBook,Author,8401352835\r\n`);

    expect(isbn10.ok && isbn10.data.books[0].isbn13).toBe('9788401352836');
  });

  it('discards invalid ISBNs', () => {
    const result = importCsv(
      `sep=,\r\ntitle,authors,isbn13,isbn10\r\nBook,Author,123,456\r\n`,
    );

    expect(result.ok && result.data.books[0].isbn13).toBeUndefined();
    expect(result.ok && result.data.books[0].isbn10).toBeUndefined();
  });

  it('ignores unknown genres and counts the rows', () => {
    const result = importCsv(
      `sep=,\r\ntitle,authors,genres\r\nBook,Author,classic | invented | fantasy\r\nOther,Author,classic\r\n`,
    );

    expect(result.ok && result.data.books[0].genres).toEqual(['classic', 'fantasy']);
    expect(result.ok && result.data.unknownGenreRows).toBe(1);
  });

  it('reports rows without a title or without authors', () => {
    const result = importCsv(
      `sep=,\r\ntitle,authors\r\n,Author\r\nBook,\r\nGood,Author\r\n`,
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.books).toHaveLength(1);
    expect(result.data.errors).toEqual([
      { line: 3, reason: 'missing-title' },
      { line: 4, reason: 'missing-authors' },
    ]);
  });

  it('reports duplicate ids and keeps the first row', () => {
    const result = importCsv(
      `sep=,\r\nid,title,authors\r\nsame,First,Author\r\nsame,Second,Author\r\n`,
    );

    expect(result.ok && result.data.books).toHaveLength(1);
    expect(result.ok && result.data.errors).toEqual([{ line: 4, reason: 'duplicate-id' }]);
  });

  it('generates an id when the column is missing', () => {
    const result = importCsv(`sep=,\r\ntitle,authors\r\nBook,Author\r\n`);

    expect(result.ok && result.data.books[0].id).toBe('generated-0');
  });

  it('reports rows that do not match the headers', () => {
    const result = importCsv(`sep=,\r\ntitle,authors\r\nBook,Author,Extra\r\n`);

    expect(result.ok && result.data.errors).toEqual([{ line: 3, reason: 'invalid-row' }]);
  });

  it('accepts prices with a comma or a dot and rejects ambiguous values', () => {
    const result = importCsv(
      `sep=,\r\ntitle,authors,price\r\nA,Author,"12,95"\r\nB,Author,12.95\r\nC,Author,"12,34.56"\r\nD,Author,"12.34.56"\r\nE,Author,-3\r\n`,
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.books.map((entry) => entry.price)).toEqual([12.95, 12.95, undefined, undefined, undefined]);
  });

  it('reads short and full dates and clears invalid ones', () => {
    const result = importCsv(
      `sep=,\r\ntitle,authors,started_at,finished_at,added_at\r\nA,Author,2026-01-02,2026-01-03T04:05:06.000Z,nope\r\nB,Author,2026-02-30,,2025-12-31\r\n`,
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.books[0].startedAt).toBe('2026-01-02');
    expect(result.data.books[0].finishedAt).toBe('2026-01-03T04:05:06.000Z');
    expect(result.data.books[0].addedAt).toBe(NOW);
    expect(result.data.books[1].startedAt).toBeUndefined();
    expect(result.data.books[1].addedAt).toBe('2025-12-31');
  });

  it('clears a year out of range and keeps a valid one', () => {
    const result = importCsv(
      `sep=,\r\ntitle,authors,published_year\r\nA,Author,2027\r\nB,Author,2028\r\nC,Author,0\r\n`,
    );

    expect(result.ok && result.data.books.map((entry) => entry.publishedYear)).toEqual([
      2027,
      undefined,
      undefined,
    ]);
  });

  it('clamps the reading progress to the known page count', () => {
    const result = importCsv(
      `sep=,\r\ntitle,authors,reading_status,pages,progress_page\r\nA,Author,reading,100,150\r\nB,Author,pending,100,50\r\n`,
    );

    expect(result.ok && result.data.books[0].progressPage).toBe(100);
    expect(result.ok && result.data.books[1].progressPage).toBeUndefined();
  });

  it('creates shelves by name and maps Favorites', () => {
    const result = importCsv(
      `sep=,\r\ntitle,authors,shelves\r\nBook,Author,Clásicos | Favorites | Nueva | Nueva\r\n`,
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.books[0].shelfIds).toEqual(['classics', 'favorites', 'generated-1']);
    expect(result.data.shelves.map((shelf) => shelf.name)).toEqual(['Nueva']);
  });

  it('accepts Favoritos as the favorites shelf', () => {
    const result = importCsv(`sep=,\r\ntitle,authors,shelves\r\nBook,Author,Favoritos\r\n`);

    expect(result.ok && result.data.books[0].shelfIds).toEqual(['favorites']);
  });

  it('keeps wishlist books out of shelves and pending', () => {
    const result = importCsv(
      `sep=,\r\ntitle,authors,ownership,shelves,reading_status,progress_page\r\nBook,Author,wishlist,Clásicos,read,10\r\n`,
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.books[0].ownership).toBe('wishlist');
    expect(result.data.books[0].shelfIds).toEqual([]);
    expect(result.data.books[0].readingStatus).toBe('pending');
    expect(result.data.books[0].progressPage).toBeUndefined();
    expect(result.data.shelves).toHaveLength(0);
  });

  it('keeps borrowed books out of shelves but with their reading state (LOAN-07)', () => {
    const result = importCsv(
      `sep=,\r\ntitle,authors,ownership,shelves,reading_status,progress_page,started_at\r\nBook,Author,borrowed,Clásicos,reading,10,2026-01-01\r\n`,
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.books[0].ownership).toBe('borrowed');
    expect(result.data.books[0].shelfIds).toEqual([]);
    expect(result.data.books[0].readingStatus).toBe('reading');
    expect(result.data.books[0].progressPage).toBe(10);
    expect(result.data.books[0].startedAt).toBe('2026-01-01');
    expect(result.data.shelves).toHaveLength(0);
  });

  it('keeps a remote cover only when the URL is http(s)', () => {
    const result = importCsv(
      `sep=,\r\ntitle,authors,cover_url\r\nA,Author,https://example.com/a.jpg\r\nB,Author,javascript:alert(1)\r\nC,Author,not a url\r\n`,
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.books[0].cover).toEqual({
      kind: 'remote',
      url: 'https://example.com/a.jpg',
    });
    expect(result.data.books[1].cover).toEqual({ kind: 'none' });
    expect(result.data.books[2].cover).toEqual({ kind: 'none' });
  });

  it('reads formats, ownership and statuses case-sensitively, falling back to defaults', () => {
    const result = importCsv(
      `sep=,\r\ntitle,authors,format,ownership,reading_status\r\nA,Author,ebook,owned,abandoned\r\nB,Author,PDF,other,unknown\r\n`,
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.books[0].format).toBe('ebook');
    expect(result.data.books[0].ownership).toBe('owned');
    expect(result.data.books[0].readingStatus).toBe('abandoned');
    expect(result.data.books[1].format).toBeUndefined();
    expect(result.data.books[1].ownership).toBe('owned');
    expect(result.data.books[1].readingStatus).toBe('pending');
  });

  it('returns an error for empty content or a file without the required columns', () => {
    expect(importCsv('')).toEqual({ ok: false, reason: 'empty-file' });
    expect(importCsv('sep=,\r\nname,year\r\nA,2020\r\n')).toEqual({
      ok: false,
      reason: 'not-a-backup-csv',
    });
  });

  it('accepts a file with headers and no rows', () => {
    const result = importCsv(`sep=,\r\ntitle,authors\r\n`);

    expect(result).toEqual({
      ok: true,
      data: { books: [], shelves: [], errors: [], unknownGenreRows: 0 },
    });
  });

  it('matches headers without caring about case and ignores unknown columns', () => {
    const result = importCsv(
      `sep=,\r\nTitle,AUTHORS,unknown\r\nBook,Author,ignored\r\n`,
    );

    expect(result.ok && result.data.books[0].title).toBe('Book');
    expect(result.ok && result.data.books[0].authors).toEqual(['Author']);
  });

  it('detects separators other than a comma through the first line', () => {
    const result = importCsv(`title;authors\r\nBook;Author\r\n`);

    expect(result.ok && result.data.books[0].title).toBe('Book');
  });
});
