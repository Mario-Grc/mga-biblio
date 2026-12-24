import type { Book } from '../models';

export interface ReadingSummary {
  /** Books in the library, excluding the wishlist. */
  ownedCount: number;
  /** Owned books marked as read. */
  readCount: number;
}

function hasPageCount(pages: number | undefined): pages is number {
  return typeof pages === 'number' && Number.isFinite(pages) && pages > 0;
}

function pageStats(read: readonly Book[]): { pagesRead: number; readWithPagesCount: number } {
  return {
    pagesRead: read.reduce((sum, book) => sum + (hasPageCount(book.pages) ? book.pages : 0), 0),
    readWithPagesCount: read.filter((book) => hasPageCount(book.pages)).length,
  };
}

/**
 * Library-level counts for the stats page (STAT-01). Only owned books
 * count; "read" means reading status read. Everything else — pages, the
 * average rating and the monthly chart — is per period: see readingInYear,
 * averageRatingInYear and readsByMonth below (STAT-02, STAT-04).
 */
export function readingSummary(books: readonly Book[]): ReadingSummary {
  const owned = books.filter((book) => book.ownership === 'owned');

  return {
    ownedCount: owned.length,
    readCount: owned.filter((book) => book.readingStatus === 'read').length,
  };
}

const DATE_PREFIX = /^(\d{4})-(\d{2})-(\d{2})/;

/**
 * When a read book finished, for year and month grouping: its finish date
 * if there is one, otherwise the day it was added (SPEC §11). The date is
 * read from the YYYY-MM-DD prefix, so the result does not depend on the
 * device timezone. Returns null for missing or malformed dates. Only the
 * year and month are used for grouping, so the day is only range-checked
 * (stored dates are fully validated when they are saved or imported).
 */
function finishedYearMonth(book: Book): { year: number; month: number } | null {
  const match = DATE_PREFIX.exec(book.finishedAt ?? book.addedAt);

  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  return month >= 1 && month <= 12 && day >= 1 && day <= 31 ? { year, month: month - 1 } : null;
}

function readBooks(books: readonly Book[]): Book[] {
  return books.filter((book) => book.ownership === 'owned' && book.readingStatus === 'read');
}

/** Period chosen in the year selector: one year, or every year together. */
export type YearChoice = number | 'all';

function inPeriod(book: Book, year: YearChoice): boolean {
  return year === 'all' || finishedYearMonth(book)?.year === year;
}

/** Distinct years with at least one finished book, most recent first. */
export function readYears(books: readonly Book[]): number[] {
  const years = new Set<number>();

  for (const book of readBooks(books)) {
    const finished = finishedYearMonth(book);

    if (finished) {
      years.add(finished.year);
    }
  }

  return [...years].sort((a, b) => b - a);
}

/**
 * "All years" first, then the current year, years with finished books and
 * any extra years (such as years that only have a reading goal), most
 * recent first.
 */
export function yearOptions(
  books: readonly Book[],
  currentYear: number,
  extraYears: readonly number[] = [],
): YearChoice[] {
  const years = [...new Set([currentYear, ...readYears(books), ...extraYears])].sort(
    (a, b) => b - a,
  );

  return ['all', ...years];
}

/**
 * Year to show (STAT-02): the picked one while it is still an option,
 * otherwise the current year if it has finished books, otherwise the most
 * recent year with finished books, otherwise the current year.
 */
export function defaultYear(
  books: readonly Book[],
  pickedYear: YearChoice | null,
  currentYear: number,
  extraYears: readonly number[] = [],
): YearChoice {
  if (pickedYear !== null && yearOptions(books, currentYear, extraYears).includes(pickedYear)) {
    return pickedYear;
  }

  const withReads = readYears(books);

  return withReads.includes(currentYear) ? currentYear : (withReads[0] ?? currentYear);
}

export interface YearReading {
  /** Books finished in the period. */
  readCount: number;
  /** Sum of the pages of those books that have a page count. */
  pagesRead: number;
  /** Books finished in the period with a known page count. */
  readWithPagesCount: number;
}

/** Reading figures for the chosen period (STAT-02). */
export function readingInYear(books: readonly Book[], year: YearChoice): YearReading {
  const finished = readBooks(books).filter((book) => inPeriod(book, year));

  return {
    readCount: finished.length,
    ...pageStats(finished),
  };
}

export interface PeriodRating {
  /** Read books in the period with a rating. */
  ratedCount: number;
  /** Mean of their ratings, or null when none of them has been rated. */
  averageRating: number | null;
}

/**
 * Average rating of the period (STAT-01 as filtered by STAT-02): only read
 * books finished in the period count, so an unstarted book's rating never
 * inflates a year it was not read in.
 */
export function averageRatingInYear(books: readonly Book[], year: YearChoice): PeriodRating {
  const rated = readBooks(books).filter(
    (book) => inPeriod(book, year) && book.rating !== undefined,
  );

  return {
    ratedCount: rated.length,
    averageRating:
      rated.length === 0
        ? null
        : rated.reduce((sum, book) => sum + (book.rating ?? 0), 0) / rated.length,
  };
}

/** Largest accepted annual reading goal (SET-04). */
export const MAX_READING_GOAL = 1000;

/**
 * Parses the goal typed in Ajustes (SET-04): an integer between 1 and
 * MAX_READING_GOAL, null for an empty field (no goal), or undefined when
 * the text is not a usable goal.
 */
export function parseReadingGoalTarget(draft: string): number | null | undefined {
  const text = draft.trim();

  if (text === '') {
    return null;
  }

  const value = /^\d+$/.test(text) ? Number(text) : Number.NaN;

  return Number.isInteger(value) && value >= 1 && value <= MAX_READING_GOAL ? value : undefined;
}

export interface ReadingChallenge {
  target: number;
  readCount: number;
}

/**
 * Annual reading challenge for one year (STAT-03). `target` must be a
 * positive goal (SET-04). The figures speak for themselves ("9 of 10"), so
 * no pace phrase is derived from the date.
 */
export function readingChallenge(
  books: readonly Book[],
  year: number,
  target: number,
): ReadingChallenge {
  const readCount = readingInYear(books, year).readCount;

  return { target, readCount };
}

/**
 * Books finished in each month, January first (STAT-04). For one year it
 * counts only that year; for "all years" it adds every year together by
 * calendar month.
 */
export function readsByMonth(books: readonly Book[], year: YearChoice): number[] {
  const months = Array.from({ length: 12 }, () => 0);

  for (const book of readBooks(books)) {
    const finished = finishedYearMonth(book);

    if (finished && (year === 'all' || finished.year === year)) {
      months[finished.month] += 1;
    }
  }

  return months;
}
