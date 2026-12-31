import { isValidIsbn10, isValidIsbn13, normalizeIsbn } from '../isbn/isbn';
import { parseIsbn } from '../library/book-factory';
import { normalizeLanguageCode } from '../metadata/normalizers';
import type {
  Book,
  BookFormat,
  BookSource,
  Ownership,
  ReadingStatus,
  ReviewReason,
} from '../models';
import { isValidDateValue, parseIntegerInRange } from './values';

export const REVIEW_REASONS: readonly ReviewReason[] = ['pending-lookup', 'not-found', 'incomplete'];
export const BOOK_SOURCES: readonly BookSource[] = ['scan', 'search', 'manual', 'import'];
export const BOOK_FORMATS: readonly BookFormat[] = ['hardcover', 'paperback', 'pocket', 'ebook'];
export const OWNERSHIPS: readonly Ownership[] = ['owned', 'wishlist', 'borrowed'];
export const READING_STATUSES: readonly ReadingStatus[] = ['pending', 'reading', 'read', 'abandoned'];

export function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && allowed.includes(value as T);
}

/**
 * Parses the ISBN columns of an imported book. Whichever format a lone value
 * is written in, it is expanded to the ISBN-13/ISBN-10 pair; in particular a
 * valid ISBN-10 written in the ISBN-13 column is recovered, not dropped.
 */
export function parseIsbnFields(
  isbn13Value: unknown,
  isbn10Value: unknown,
): { isbn13?: string; isbn10?: string } {
  const raw13 = typeof isbn13Value === 'string' ? normalizeIsbn(isbn13Value) : '';
  const raw10 = typeof isbn10Value === 'string' ? normalizeIsbn(isbn10Value) : '';
  let isbn13 = raw13 && isValidIsbn13(raw13) ? raw13 : undefined;
  let isbn10 = raw10 && isValidIsbn10(raw10) ? raw10 : undefined;

  if (!isbn13 && !isbn10) {
    const source = raw13 || raw10;

    return source ? parseIsbn(source) : {};
  }

  if (isbn13 && !isbn10) {
    isbn10 = parseIsbn(isbn13).isbn10;
  }

  if (isbn10 && !isbn13) {
    isbn13 = parseIsbn(isbn10).isbn13;
  }

  return { isbn13, isbn10 };
}

export function parseLanguage(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  const language = normalizeLanguageCode(value);

  return language && /^[a-z]{2}$/.test(language) ? language : undefined;
}

export function parseRating(value: unknown): Book['rating'] {
  const rating = parseIntegerInRange(value, 1, 5);

  return rating === undefined ? undefined : (rating as NonNullable<Book['rating']>);
}

export function parseDate(value: unknown): string | undefined {
  return isValidDateValue(value) ? value.trim() : undefined;
}

export function clampProgress(
  progress: number | undefined,
  pages: number | undefined,
): number | undefined {
  if (progress === undefined) {
    return undefined;
  }

  return pages !== undefined ? Math.min(progress, pages) : progress;
}

/** A book in the wishlist never carries shelves, reading progress or dates. */
export function asWishlistBook(book: Book): Book {
  return {
    ...book,
    shelfIds: [],
    readingStatus: 'pending',
    progressPage: undefined,
    finishedReadings: undefined,
    startedAt: undefined,
    finishedAt: undefined,
  };
}

/**
 * A book someone lent to us stays in the catalogue with its reading state
 * and dates, but never carries shelves.
 */
export function asBorrowedBook(book: Book): Book {
  return {
    ...book,
    shelfIds: [],
  };
}
