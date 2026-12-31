import { readingDatesOrdered } from '../library/book-actions';
import { createId } from '../library/id';
import { isGenreKey, normalizeGenres } from '../metadata/genres';
import {
  FAVORITES_SHELF_ID,
  type Book,
  type BookFormat,
  type Ownership,
  type ReadingStatus,
  type Shelf,
} from '../models';
import {
  BOOK_FORMATS,
  READING_STATUSES,
  clampProgress,
  isOneOf,
  parseDate,
  parseIsbnFields,
  parseLanguage,
  parseRating,
} from './book-fields';
import { parseCsv, serializeCsv } from './csv';
import { createShelfResolver } from './import-shelves';
import {
  cleanOptionalText,
  isValidDateValue,
  isValidHttpUrl,
  parseIntegerInRange,
  parsePositiveInteger,
  parsePrice,
  uniqueStrings,
} from './values';

export const CSV_HEADERS = [
  'id',
  'title',
  'authors',
  'isbn13',
  'isbn10',
  'publisher',
  'published_year',
  'pages',
  'language',
  'format',
  'genres',
  'synopsis',
  'cover_url',
  'ownership',
  'reading_status',
  'rating',
  'progress_page',
  'started_at',
  'finished_at',
  'shelves',
  'tags',
  'location',
  'notes',
  'price',
  'added_at',
] as const;

export function booksToCsv(books: readonly Book[], shelves: readonly Shelf[]): string {
  const shelvesById = new Map(shelves.map((shelf) => [shelf.id, shelf]));
  const rows: string[][] = [CSV_HEADERS.map((header) => header)];

  for (const book of books) {
    if (book.review) {
      continue;
    }

    const shelfNames = book.shelfIds
      .map((shelfId) => {
        if (shelfId === FAVORITES_SHELF_ID) {
          return 'Favorites';
        }

        return shelvesById.get(shelfId)?.name;
      })
      .filter((name): name is string => !!name);

    rows.push([
      book.id,
      book.title,
      book.authors.join(' | '),
      book.isbn13 ?? '',
      book.isbn10 ?? '',
      book.publisher ?? '',
      book.publishedYear === undefined ? '' : String(book.publishedYear),
      book.pages === undefined ? '' : String(book.pages),
      book.language ?? '',
      book.format ?? '',
      book.genres.join(' | '),
      book.synopsis ?? '',
      book.cover.kind === 'remote' ? book.cover.url : '',
      book.ownership,
      book.readingStatus,
      book.rating === undefined ? '' : String(book.rating),
      book.progressPage === undefined ? '' : String(book.progressPage),
      book.startedAt ?? '',
      book.finishedAt ?? '',
      shelfNames.join(' | '),
      book.tags.join(' | '),
      book.location ?? '',
      book.notes ?? '',
      book.price === undefined ? '' : String(book.price).replace('.', ','),
      book.addedAt,
    ]);
  }

  return serializeCsv(rows);
}

export interface CsvImportOptions {
  existingShelves: readonly Shelf[];
  locale: string;
  now: string;
  createId?: () => string;
}

export interface CsvRowError {
  line: number;
  reason: 'missing-title' | 'missing-authors' | 'duplicate-id' | 'invalid-row';
}

export interface CsvImportData {
  books: Book[];
  shelves: Shelf[];
  errors: CsvRowError[];
  unknownGenreRows: number;
}

export type CsvImportResult =
  { ok: true; data: CsvImportData } | { ok: false; reason: 'not-a-backup-csv' | 'empty-file' };

export function booksFromCsv(text: string, options: CsvImportOptions): CsvImportResult {
  const parsed = parseCsv(text);

  if (parsed.rows.length === 0) {
    return { ok: false, reason: 'empty-file' };
  }

  const [headerRow, ...dataRows] = parsed.rows;
  const headers = headerRow.values.map((header) => header.trim().toLowerCase());
  const titleIndex = headers.indexOf('title');
  const authorsIndex = headers.indexOf('authors');

  if (titleIndex === -1 || authorsIndex === -1) {
    return { ok: false, reason: 'not-a-backup-csv' };
  }

  const resolver = createShelfResolver({
    existingShelves: options.existingShelves,
    locale: options.locale,
    now: options.now,
    createId: options.createId,
  });
  const fileIds = new Set<string>();
  const books: Book[] = [];
  const errors: CsvRowError[] = [];
  let unknownGenreRows = 0;
  const maximumYear = new Date(options.now).getFullYear() + 1;

  for (const row of dataRows) {
    if (row.values.every((value) => value.trim() === '')) {
      continue;
    }

    if (row.values.length !== headers.length) {
      errors.push({ line: row.line, reason: 'invalid-row' });
      continue;
    }

    const read = (column: string): string => {
      const index = headers.indexOf(column);
      return index === -1 ? '' : (row.values[index] ?? '');
    };

    const title = read('title').trim();

    if (!title) {
      errors.push({ line: row.line, reason: 'missing-title' });
      continue;
    }

    const authors = splitValues(read('authors'));

    if (authors.length === 0) {
      errors.push({ line: row.line, reason: 'missing-authors' });
      continue;
    }

    const rawId = read('id').trim();
    let id = rawId;

    if (!id) {
      do {
        id = (options.createId ?? createId)();
      } while (fileIds.has(id));
    } else if (fileIds.has(id)) {
      errors.push({ line: row.line, reason: 'duplicate-id' });
      continue;
    }

    fileIds.add(id);

    const isbn = parseIsbnFields(read('isbn13'), read('isbn10'));
    const ownership = parseOwnership(read('ownership'));
    const readingStatus =
      ownership === 'wishlist' ? 'pending' : parseReadingStatus(read('reading_status'));
    const pages = parsePositiveInteger(read('pages'));
    const progressPage =
      readingStatus === 'reading'
        ? clampProgress(parsePositiveInteger(read('progress_page')), pages)
        : undefined;
    const rawGenres = splitValues(read('genres'));
    const genres = normalizeGenres(rawGenres);

    if (rawGenres.some((genre) => !isGenreKey(genre))) {
      unknownGenreRows += 1;
    }

    const shelfIds =
      ownership === 'owned'
        ? uniqueStrings(
            splitValues(read('shelves'))
              .map((name) => resolver.resolveName(name))
              .filter((shelfId): shelfId is string => !!shelfId),
          )
        : [];
    const addedAt = read('added_at').trim();
    const parsedStartedAt = ownership === 'wishlist' ? undefined : parseDate(read('started_at'));
    const parsedFinishedAt = ownership === 'wishlist' ? undefined : parseDate(read('finished_at'));
    // A reading never starts after it finishes (BOOK-21): keep the finish.
    const startedAt = readingDatesOrdered(parsedStartedAt, parsedFinishedAt)
      ? parsedStartedAt
      : undefined;

    books.push({
      id,
      title,
      authors,
      isbn13: isbn.isbn13,
      isbn10: isbn.isbn10,
      publisher: cleanOptionalText(read('publisher')),
      publishedYear: parseIntegerInRange(read('published_year'), 1, maximumYear),
      pages,
      language: parseLanguage(read('language')),
      format: parseFormat(read('format')),
      genres,
      synopsis: cleanOptionalText(read('synopsis')),
      cover: parseCover(read('cover_url')),
      ownership,
      readingStatus,
      rating: parseRating(read('rating')),
      progressPage,
      startedAt,
      finishedAt: parsedFinishedAt,
      shelfIds,
      tags: uniqueStrings(splitValues(read('tags'))),
      location: cleanOptionalText(read('location')),
      notes: cleanOptionalText(read('notes')),
      price: parsePrice(read('price')),
      source: 'import',
      addedAt: isValidDateValue(addedAt) ? addedAt.trim() : options.now,
      updatedAt: options.now,
    });
  }

  return {
    ok: true,
    data: {
      books,
      shelves: [...resolver.created],
      errors,
      unknownGenreRows,
    },
  };
}

function splitValues(value: string): string[] {
  return value
    .split(/\s*\|\s*/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function parseOwnership(value: string): Ownership {
  const cleaned = value.trim();

  return cleaned === 'wishlist' || cleaned === 'borrowed' ? cleaned : 'owned';
}

function parseReadingStatus(value: string): ReadingStatus {
  const cleaned = value.trim();
  return isOneOf(cleaned, READING_STATUSES) ? cleaned : 'pending';
}

function parseFormat(value: string): BookFormat | undefined {
  const cleaned = value.trim();
  return isOneOf(cleaned, BOOK_FORMATS) ? cleaned : undefined;
}

function parseCover(value: string): Book['cover'] {
  const url = value.trim();
  return url && isValidHttpUrl(url) ? { kind: 'remote', url } : { kind: 'none' };
}
