import { isValidIsbn10, isValidIsbn13, normalizeIsbn } from '../isbn/isbn';
import { mergeFinishedReadings, readingDatesOrdered } from '../library/book-actions';
import { parseIsbn } from '../library/book-factory';
import { nextShelfColor, nextShelfOrder } from '../library/shelf-actions';
import { isGenreKey, normalizeGenres } from '../metadata/genres';
import { normalizeLanguageCode } from '../metadata/normalizers';
import {
  LIBRARY_EXPORT_VERSION,
  SHELF_COLORS,
  normalizeUserSettings,
  type Book,
  type BookFormat,
  type BookSource,
  type CoverRef,
  type FinishedReading,
  type Loan,
  type LoanDirection,
  type Ownership,
  type ReadingStatus,
  type ReviewReason,
  type Shelf,
  type ShelfColor,
  type UserSettings,
} from '../models';
import {
  cleanOptionalText,
  isRecord,
  isValidDateValue,
  isValidHttpUrl,
  parseInteger,
  uniqueStrings,
} from './values';

export type LibraryJsonResult =
  | { ok: true; data: ParsedLibrary }
  | { ok: false; reason: 'invalid-json' | 'not-a-backup' | 'unsupported-version' };

export interface ParsedLibrary {
  books: Book[];
  shelves: Shelf[];
  loans: Loan[];
  settings?: UserSettings;
  covers: Record<string, string>;
  droppedBooks: number;
  unknownGenreRows: number;
}

export interface LibraryJsonOptions {
  /** Used for invalid dates and for the `publishedYear` range. */
  now: string;
}

const REVIEW_REASONS: readonly ReviewReason[] = ['pending-lookup', 'not-found', 'incomplete'];
const BOOK_SOURCES: readonly BookSource[] = ['scan', 'search', 'manual', 'import'];
const BOOK_FORMATS: readonly BookFormat[] = ['hardcover', 'paperback', 'pocket', 'ebook'];
const OWNERSHIPS: readonly Ownership[] = ['owned', 'wishlist'];
const READING_STATUSES: readonly ReadingStatus[] = ['pending', 'reading', 'read', 'abandoned'];
const LOAN_DIRECTIONS: readonly LoanDirection[] = ['lent', 'borrowed'];

export function parseLibraryJson(text: string, options: LibraryJsonOptions): LibraryJsonResult {
  const content = text.startsWith('\uFEFF') ? text.slice(1) : text;
  let parsed: unknown;

  try {
    parsed = JSON.parse(content);
  } catch {
    return { ok: false, reason: 'invalid-json' };
  }

  if (!isRecord(parsed)) {
    return { ok: false, reason: 'not-a-backup' };
  }

  const version = parsed['version'];

  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { ok: false, reason: 'not-a-backup' };
  }

  if (version > LIBRARY_EXPORT_VERSION) {
    return { ok: false, reason: 'unsupported-version' };
  }

  const rawBooks = parsed['books'];
  const rawShelves = parsed['shelves'];
  const rawLoans = parsed['loans'];

  if (!Array.isArray(rawBooks) || !Array.isArray(rawShelves) || !Array.isArray(rawLoans)) {
    return { ok: false, reason: 'not-a-backup' };
  }

  const covers = parseCovers(parsed['covers']);
  const settings = parseSettings(parsed['settings']);
  const shelves = parseShelves(rawShelves, options.now);
  const books: Book[] = [];
  const seenIds = new Set<string>();
  let droppedBooks = 0;
  let unknownGenreRows = 0;

  for (const rawBook of rawBooks) {
    const parsedBook = parseBook(rawBook, options.now);

    if (!parsedBook) {
      droppedBooks += 1;
      continue;
    }

    if (seenIds.has(parsedBook.book.id)) {
      droppedBooks += 1;
      continue;
    }

    seenIds.add(parsedBook.book.id);
    unknownGenreRows += parsedBook.unknownGenres ? 1 : 0;
    books.push(parsedBook.book);
  }

  for (const book of books) {
    if (book.cover.kind === 'custom' && !covers[book.id]) {
      book.cover = book.coverOriginal?.kind === 'remote' ? book.coverOriginal : { kind: 'none' };
    }

    if (book.cover.kind !== 'custom') {
      delete book.coverOriginal;
    }
  }

  return {
    ok: true,
    data: {
      books,
      shelves,
      loans: parseLoans(rawLoans),
      settings,
      covers,
      droppedBooks,
      unknownGenreRows,
    },
  };
}

function parseBook(value: unknown, now: string): { book: Book; unknownGenres: boolean } | null {
  if (!isRecord(value)) {
    return null;
  }

  const rawId = value['id'];

  if (typeof rawId !== 'string' || !rawId.trim()) {
    return null;
  }

  const rawTitle = value['title'];

  if (typeof rawTitle !== 'string') {
    return null;
  }

  const authors = parseStringArray(value['authors']);

  if (authors === null) {
    return null;
  }

  const review = isReviewReason(value['review']) ? value['review'] : undefined;
  const title = rawTitle.trim();

  if (!title && !review) {
    return null;
  }

  if (authors.length === 0 && !review) {
    return null;
  }

  const ownership = isOwnership(value['ownership']) ? value['ownership'] : 'owned';
  const readingStatus = isReadingStatus(value['readingStatus'])
    ? value['readingStatus']
    : 'pending';
  const genres = normalizeGenres(value['genres']);
  const unknownGenres = Array.isArray(value['genres'])
    ? (value['genres'] as readonly unknown[]).some(
        (entry) => typeof entry === 'string' && !isGenreKey(entry),
      )
    : false;
  const isbn = parseIsbnFields(value['isbn13'], value['isbn10']);
  const pages = parsePositiveNumber(value['pages']);
  const progressPage =
    readingStatus === 'reading' ? parsePositiveNumber(value['progressPage']) : undefined;
  const language = parseLanguage(value['language']);
  const maximumYear = new Date(now).getFullYear() + 1;
  const parsedStartedAt = parseDate(value['startedAt']);
  const parsedFinishedAt = parseDate(value['finishedAt']);
  // A reading never starts after it finishes (BOOK-21): keep the finish.
  const startedAt = readingDatesOrdered(parsedStartedAt, parsedFinishedAt)
    ? parsedStartedAt
    : undefined;

  const book: Book = {
    id: rawId.trim(),
    title,
    authors,
    isbn13: isbn.isbn13,
    isbn10: isbn.isbn10,
    publisher: cleanOptionalText(value['publisher']),
    publishedYear: parseIntegerInRange(value['publishedYear'], 1, maximumYear),
    pages,
    language,
    format: isBookFormat(value['format']) ? value['format'] : undefined,
    genres,
    synopsis: cleanOptionalText(value['synopsis']),
    cover: parseCover(value['cover']),
    coverOriginal: parseOptionalCover(value['coverOriginal']),
    ownership,
    readingStatus,
    rating: parseRating(value['rating']),
    progressPage: clampProgress(progressPage, pages),
    startedAt,
    finishedAt: parsedFinishedAt,
    finishedReadings: parseFinishedReadings(value['finishedReadings']),
    shelfIds: parseLooseStringArray(value['shelfIds']),
    tags: uniqueStrings(parseLooseStringArray(value['tags'])),
    location: cleanOptionalText(value['location']),
    notes: cleanOptionalText(value['notes']),
    price: parseNonNegativeNumber(value['price']),
    review,
    source: isBookSource(value['source']) ? value['source'] : 'import',
    addedAt: validDateOr(value['addedAt'], now),
    updatedAt: validDateOr(value['updatedAt'], now),
  };

  if (ownership === 'wishlist') {
    book.shelfIds = [];
    book.readingStatus = 'pending';
    book.progressPage = undefined;
    book.finishedReadings = undefined;
    book.startedAt = undefined;
    book.finishedAt = undefined;
  }

  if (book.coverOriginal?.kind === 'none') {
    delete book.coverOriginal;
  }

  return { book, unknownGenres };
}

function parseShelves(values: readonly unknown[], now: string): Shelf[] {
  const shelves: Shelf[] = [];

  for (const value of values) {
    if (!isRecord(value) || value['kind'] !== 'custom') {
      continue;
    }

    const id = cleanOptionalText(value['id']);
    const name = cleanOptionalText(value['name']);

    if (!id || !name) {
      continue;
    }

    const color = isShelfColor(value['color']) ? value['color'] : nextShelfColor(shelves);
    const orderValue = value['order'];
    const order =
      typeof orderValue === 'number' && Number.isFinite(orderValue)
        ? orderValue
        : nextShelfOrder(shelves);

    shelves.push({
      id,
      kind: 'custom',
      name,
      color,
      order,
      createdAt: validDateOr(value['createdAt'], now),
    });
  }

  return shelves;
}

function parseLoans(values: readonly unknown[]): Loan[] {
  const loans: Loan[] = [];

  for (const value of values) {
    if (!isRecord(value)) {
      continue;
    }

    const id = cleanOptionalText(value['id']);
    const bookId = cleanOptionalText(value['bookId']);
    const person = cleanOptionalText(value['person']);
    const direction = value['direction'];
    const since = value['since'];

    if (!id || !bookId || !person) {
      continue;
    }

    if (direction !== 'lent' && direction !== 'borrowed') {
      continue;
    }

    if (!isValidDateValue(since)) {
      continue;
    }

    const due = optionalDate(value['due']);
    const returnedAt = optionalDate(value['returnedAt']);

    if (due === null || returnedAt === null) {
      continue;
    }

    loans.push({
      id,
      bookId,
      direction,
      person,
      since: since.trim(),
      due,
      returnedAt,
      note: cleanOptionalText(value['note']),
    });
  }

  return loans;
}

function parseSettings(value: unknown): UserSettings | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  const clean: UserSettings = { metadataProviders: {} };
  const goals = value['readingGoals'];

  if (Array.isArray(goals)) {
    clean.readingGoals = goals.flatMap((entry) => {
      if (!isRecord(entry)) {
        return [];
      }

      const year = parseInteger(entry['year']);
      const target = parseInteger(entry['target']);

      return year !== undefined && target !== undefined && target > 0 ? [{ year, target }] : [];
    });
  }

  // Backups saved before goals came per year carry one legacy goal; it is
  // passed through so normalizeUserSettings applies the same precedence
  // (the per-year list wins) as when loading stored settings.
  const legacyGoal = value['readingGoal'];

  const providers = value['metadataProviders'];

  if (isRecord(providers)) {
    for (const [providerId, enabled] of Object.entries(providers)) {
      if (typeof enabled === 'boolean') {
        clean.metadataProviders[providerId] = enabled;
      }
    }
  }

  return normalizeUserSettings({ ...clean, readingGoal: legacyGoal });
}

function parseCovers(value: unknown): Record<string, string> {
  if (!isRecord(value)) {
    return {};
  }

  const covers: Record<string, string> = {};

  for (const [bookId, dataUrl] of Object.entries(value)) {
    if (typeof dataUrl === 'string' && isBase64ImageDataUrl(dataUrl)) {
      covers[bookId] = dataUrl;
    }
  }

  return covers;
}

/**
 * Stricter than a prefix check: `importAll` decodes with `atob`, which throws
 * on payloads outside the base64 alphabet. Such covers are ignored here (and
 * replaced by the remote original or `none`) instead of failing the import.
 */
function isBase64ImageDataUrl(value: string): boolean {
  const match = /^data:image\/[\w.+-]+;base64,([\sA-Za-z0-9+/]*={0,2})$/.exec(value);

  if (!match) {
    return false;
  }

  return match[1].replace(/\s/g, '').length % 4 !== 1;
}

function parseCover(value: unknown): CoverRef {
  if (!isRecord(value)) {
    return { kind: 'none' };
  }

  if (value['kind'] === 'custom') {
    return { kind: 'custom' };
  }

  if (value['kind'] === 'remote') {
    const url = value['url'];

    if (typeof url === 'string' && isValidHttpUrl(url)) {
      return { kind: 'remote', url };
    }
  }

  return { kind: 'none' };
}

function parseOptionalCover(value: unknown): CoverRef | undefined {
  const cover = parseCover(value);
  return cover.kind === 'none' ? undefined : cover;
}

function parseIsbnFields(
  isbn13Value: unknown,
  isbn10Value: unknown,
): { isbn13?: string; isbn10?: string } {
  const raw13 = typeof isbn13Value === 'string' ? normalizeIsbn(isbn13Value) : '';
  const raw10 = typeof isbn10Value === 'string' ? normalizeIsbn(isbn10Value) : '';
  let isbn13 = raw13 && isValidIsbn13(raw13) ? raw13 : undefined;
  let isbn10 = raw10 && isValidIsbn10(raw10) ? raw10 : undefined;

  if (isbn13 && !isbn10) {
    isbn10 = parseIsbn(isbn13).isbn10;
  }

  if (isbn10 && !isbn13) {
    isbn13 = parseIsbn(isbn10).isbn13;
  }

  return { isbn13, isbn10 };
}

function parseStringArray(value: unknown): string[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const result: string[] = [];

  for (const entry of value) {
    if (typeof entry !== 'string') {
      return null;
    }

    const cleaned = entry.trim();

    if (cleaned) {
      result.push(cleaned);
    }
  }

  return result;
}

/** Unlike `parseStringArray`, invalid entries are discarded one by one. */
function parseLooseStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const result: string[] = [];

  for (const entry of value) {
    if (typeof entry !== 'string') {
      continue;
    }

    const cleaned = entry.trim();

    if (cleaned) {
      result.push(cleaned);
    }
  }

  return result;
}

function parseLanguage(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  const language = normalizeLanguageCode(value);
  return language && /^[a-z]{2}$/.test(language) ? language : undefined;
}

function parseRating(value: unknown): Book['rating'] {
  const rating = parseIntegerInRange(value, 1, 5);
  return rating === undefined ? undefined : (rating as NonNullable<Book['rating']>);
}

function parseDate(value: unknown): string | undefined {
  return isValidDateValue(value) ? value.trim() : undefined;
}

/** History entries (BOOK-21): valid finish date required; an unordered start is dropped. */
function parseFinishedReadings(value: unknown): FinishedReading[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const entries: FinishedReading[] = [];

  for (const entry of value) {
    if (!isRecord(entry)) {
      continue;
    }

    const finishedAt = parseDate(entry['finishedAt']);

    if (!finishedAt) {
      continue;
    }

    const startedAt = parseDate(entry['startedAt']);

    entries.push({
      startedAt: readingDatesOrdered(startedAt, finishedAt) ? startedAt : undefined,
      finishedAt,
    });
  }

  return mergeFinishedReadings(undefined, entries);
}

function optionalDate(value: unknown): string | undefined | null {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value === 'string' && value.trim() === '') {
    return undefined;
  }

  return isValidDateValue(value) ? value.trim() : null;
}

function validDateOr(value: unknown, fallback: string): string {
  return isValidDateValue(value) ? value.trim() : fallback;
}

function parsePositiveNumber(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return undefined;
  }

  return Math.trunc(value);
}

function parseNonNegativeNumber(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return undefined;
  }

  return value;
}

function clampProgress(
  progress: number | undefined,
  pages: number | undefined,
): number | undefined {
  if (progress === undefined) {
    return undefined;
  }

  return pages !== undefined ? Math.min(progress, pages) : progress;
}

function isReviewReason(value: unknown): value is ReviewReason {
  return typeof value === 'string' && REVIEW_REASONS.includes(value as ReviewReason);
}

function isOwnership(value: unknown): value is Ownership {
  return typeof value === 'string' && OWNERSHIPS.includes(value as Ownership);
}

function isReadingStatus(value: unknown): value is ReadingStatus {
  return typeof value === 'string' && READING_STATUSES.includes(value as ReadingStatus);
}

function isBookSource(value: unknown): value is BookSource {
  return typeof value === 'string' && BOOK_SOURCES.includes(value as BookSource);
}

function isBookFormat(value: unknown): value is BookFormat {
  return typeof value === 'string' && BOOK_FORMATS.includes(value as BookFormat);
}

function isShelfColor(value: unknown): value is ShelfColor {
  return typeof value === 'string' && SHELF_COLORS.includes(value as ShelfColor);
}

function parseIntegerInRange(value: unknown, minimum: number, maximum: number): number | undefined {
  const parsed = parseInteger(value);
  return parsed !== undefined && parsed >= minimum && parsed <= maximum ? parsed : undefined;
}
