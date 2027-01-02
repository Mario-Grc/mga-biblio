import { finishedReadingsOf } from '../library/book-actions';
import { isCatalogBook } from '../library/book-query';
import type { Book, BookFormat, FinishedReading, GenreKey } from '../models';

export interface ReadingSummary {
  /** Catalogue books (owned and borrowed, LOAN-07), excluding the wishlist. */
  ownedCount: number;
  /** Finished readings across all years (SPEC §11), whatever the books' current status. */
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
 * Library-level counts for the stats page (STAT-01). Catalogue books count
 * (owned and borrowed, LOAN-07), and `readCount` is every finished reading
 * (see finishedEvents): a book re-read today still contributes the reading
 * it finished before. Everything else — pages, the average rating and the
 * monthly chart — is per period: see readingInYear, averageRatingInYear and
 * readsByMonth below.
 */
export function readingSummary(books: readonly Book[]): ReadingSummary {
  return {
    ownedCount: books.filter(isCatalogBook).length,
    readCount: finishedEvents(books).length,
  };
}

const DATE_PREFIX = /^(\d{4})-(\d{2})-(\d{2})/;

/**
 * One finished reading (SPEC §11, BOOK-21): counts in the year of its finish
 * date even if the book has changed status since, and a re-read book counts
 * once per finished reading. `reading` is null only for a book marked as
 * read with no dates and no history, which falls back to its added date.
 */
interface FinishedReadingEvent {
  book: Book;
  reading: FinishedReading | null;
}

function finishedEvents(books: readonly Book[]): FinishedReadingEvent[] {
  const events: FinishedReadingEvent[] = [];

  for (const book of books) {
    if (!isCatalogBook(book)) {
      continue;
    }

    const readings = finishedReadingsOf(book);

    if (readings.length > 0) {
      for (const reading of readings) {
        events.push({ book, reading });
      }
    } else if (book.readingStatus === 'read') {
      events.push({ book, reading: null });
    }
  }

  return events;
}

/**
 * The calendar date a reading finished on (STAT-09), as YYYY-MM-DD: its finish
 * date if there is one, otherwise the day the book was added (SPEC §11). The
 * date is read from the YYYY-MM-DD prefix, so the result does not depend on
 * the device timezone. Returns null for missing or malformed dates; the day
 * is only range-checked (stored dates are fully validated when saved or
 * imported).
 */
function finishedDate(event: FinishedReadingEvent): string | null {
  const match = DATE_PREFIX.exec(event.reading?.finishedAt ?? event.book.addedAt);

  if (!match) {
    return null;
  }

  const month = Number(match[2]);
  const day = Number(match[3]);

  return month >= 1 && month <= 12 && day >= 1 && day <= 31 ? match[0] : null;
}

function finishedYearMonth(event: FinishedReadingEvent): { year: number; month: number } | null {
  const date = finishedDate(event);

  if (!date) {
    return null;
  }

  return { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) - 1 };
}

/** Period chosen in the year selector: one year, or every year together. */
export type YearChoice = number | 'all';

function eventsInPeriod(books: readonly Book[], year: YearChoice): FinishedReadingEvent[] {
  return finishedEvents(books).filter(
    (event) => year === 'all' || finishedYearMonth(event)?.year === year,
  );
}

/** Distinct owned books with at least one finished reading in the period. */
function booksInPeriod(books: readonly Book[], year: YearChoice): Book[] {
  return [
    ...new Map(eventsInPeriod(books, year).map((event) => [event.book.id, event.book])).values(),
  ];
}

/** Distinct years with at least one finished reading, most recent first. */
export function readYears(books: readonly Book[]): number[] {
  const years = new Set<number>();

  for (const event of finishedEvents(books)) {
    const finished = finishedYearMonth(event);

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

/** Reading figures for the chosen period (STAT-02): finished readings, so a re-read book counts again. */
export function readingInYear(books: readonly Book[], year: YearChoice): YearReading {
  const events = eventsInPeriod(books, year);
  const perEvent = events.map((event) => event.book);

  return {
    readCount: events.length,
    ...pageStats(perEvent),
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
  const rated = eventsInPeriod(books, year).filter((event) => event.book.rating !== undefined);

  return {
    ratedCount: rated.length,
    averageRating:
      rated.length === 0
        ? null
        : rated.reduce((sum, event) => sum + (event.book.rating ?? 0), 0) / rated.length,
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

export interface DistributionEntry<K extends string | number = string> {
  key: K;
  count: number;
}

function countedBy<K extends string | number>(
  books: readonly Book[],
  year: YearChoice,
  keyOf: (book: Book) => K | undefined,
): DistributionEntry<K>[] {
  const counts = new Map<K, number>();

  for (const event of eventsInPeriod(books, year)) {
    const key = keyOf(event.book);

    if (key !== undefined) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }

  return [...counts].map(([key, count]) => ({ key, count }));
}

function byCountThenKey<K extends string | number>(
  a: DistributionEntry<K>,
  b: DistributionEntry<K>,
): number {
  return b.count - a.count || String(a.key).localeCompare(String(b.key));
}

/**
 * Books per first genre in the period (STAT-05): a book counts only in the
 * first genre of its list, so the counts add up to the period's books with
 * genres. Sorted by count descending, then genre key.
 */
export function genreDistribution(
  books: readonly Book[],
  year: YearChoice,
): DistributionEntry<GenreKey>[] {
  return countedBy(books, year, (book) => book.genres[0]).sort(byCountThenKey);
}

/** Read-and-rated books per star rating in the period (STAT-05), 5 first, zeros included. */
export function ratingDistribution(
  books: readonly Book[],
  year: YearChoice,
): DistributionEntry<number>[] {
  const counts = new Map<number, number>();

  for (const rating of [5, 4, 3, 2, 1]) {
    counts.set(
      rating,
      eventsInPeriod(books, year).filter((event) => event.book.rating === rating).length,
    );
  }

  return [...counts].map(([key, count]) => ({ key, count }));
}

/**
 * Books per publication decade in the period (STAT-05), oldest first. The
 * key is the first year of the decade; books without a year are left out.
 */
export function decadeDistribution(
  books: readonly Book[],
  year: YearChoice,
): DistributionEntry<number>[] {
  return countedBy(books, year, (book) =>
    typeof book.publishedYear === 'number' && Number.isFinite(book.publishedYear)
      ? Math.floor(book.publishedYear / 10) * 10
      : undefined,
  ).sort((a, b) => a.key - b.key);
}

/** Books per language in the period (STAT-05), most frequent first. Books without a language are left out. */
export function languageDistribution(
  books: readonly Book[],
  year: YearChoice,
): DistributionEntry<string>[] {
  return countedBy(books, year, (book) => book.language?.trim().toLowerCase() || undefined).sort(
    byCountThenKey,
  );
}

/** Books per format in the period (STAT-05), most frequent first. Books without a format are left out. */
export function formatDistribution(
  books: readonly Book[],
  year: YearChoice,
): DistributionEntry<BookFormat>[] {
  return countedBy(books, year, (book) => book.format).sort(byCountThenKey);
}

/**
 * Books finished in each month, January first (STAT-04). For one year it
 * counts only that year; for "all years" it adds every year together by
 * calendar month.
 */
export function readsByMonth(books: readonly Book[], year: YearChoice): number[] {
  const months = Array.from({ length: 12 }, () => 0);

  for (const event of eventsInPeriod(books, year)) {
    const finished = finishedYearMonth(event);

    if (finished) {
      months[finished.month] += 1;
    }
  }

  return months;
}

export interface FinishedReadingEntry {
  book: Book;
  /** Calendar date the reading finished on, as YYYY-MM-DD (see finishedDate). */
  finishedAt: string;
}

/**
 * Finished readings of a period in chronological order (STAT-09): one entry
 * per finished reading, so a book re-read in the period appears once per
 * reading, each on its own finish date. `options.month` (1-12) narrows a
 * single year to one month and is ignored for "all years". Ties break by
 * title in the given locale, then by book id.
 */
export function finishedReadingsInPeriod(
  books: readonly Book[],
  year: YearChoice,
  locale: string,
  options: { month?: number } = {},
): FinishedReadingEntry[] {
  const month =
    typeof year === 'number' &&
    options.month !== undefined &&
    options.month >= 1 &&
    options.month <= 12
      ? options.month - 1
      : undefined;
  const entries: FinishedReadingEntry[] = [];

  for (const event of eventsInPeriod(books, year)) {
    const finished = finishedDate(event);

    if (!finished) {
      continue;
    }

    if (month !== undefined && Number(finished.slice(5, 7)) - 1 !== month) {
      continue;
    }

    entries.push({ book: event.book, finishedAt: finished });
  }

  const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true });

  return entries.sort(
    (a, b) =>
      compareCodePoints(a.finishedAt, b.finishedAt) ||
      collator.compare(a.book.title, b.book.title) ||
      compareCodePoints(a.book.id, b.book.id),
  );
}

export interface BookCuriosities {
  /** Read book with the most pages in the period, if any has a page count. */
  longest: Book | null;
  /** Read book with the earliest publication year in the period, if any has one. */
  oldest: Book | null;
  /** Sum of the known page counts of the period's books. */
  totalPages: number;
  /** Estimated height of the period's books stacked, in centimetres (0.05 mm per page). */
  stackHeightCm: number | null;
  /** Sum of the known prices of the period's books, rounded to cents. */
  totalPrice: number;
  /** Period books with a known price. */
  pricedCount: number;
}

/** Deterministic fallback ordering, independent of the runtime locale. */
function compareCodePoints(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Curiosities over the period's read books (STAT-06). Ties break by title in the active language. */
export function bookCuriosities(
  books: readonly Book[],
  year: YearChoice,
  locale: string,
): BookCuriosities {
  const period = booksInPeriod(books, year);
  const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true });
  const byTitle = (a: Book, b: Book) =>
    collator.compare(a.title, b.title) || compareCodePoints(a.id, b.id);
  const longest =
    period
      .filter((book) => hasPageCount(book.pages))
      .sort((a, b) => (b.pages ?? 0) - (a.pages ?? 0) || byTitle(a, b))[0] ?? null;
  const oldest =
    period
      .filter(
        (book) => typeof book.publishedYear === 'number' && Number.isFinite(book.publishedYear),
      )
      .sort((a, b) => (a.publishedYear ?? 0) - (b.publishedYear ?? 0) || byTitle(a, b))[0] ?? null;
  const totalPages = period.reduce(
    (sum, book) => sum + (hasPageCount(book.pages) ? book.pages : 0),
    0,
  );
  const priced = period.filter(
    (book) => typeof book.price === 'number' && Number.isFinite(book.price) && book.price >= 0,
  );

  return {
    longest,
    oldest,
    totalPages,
    stackHeightCm: totalPages > 0 ? (totalPages * 0.05) / 10 : null,
    totalPrice: Math.round(priced.reduce((sum, book) => sum + (book.price ?? 0), 0) * 100) / 100,
    pricedCount: priced.length,
  };
}

/**
 * Authors of at least two read books in the period (STAT-07), most books
 * first. A book counts once per author even if the name is listed twice.
 */
export function repeatedAuthors(
  books: readonly Book[],
  year: YearChoice,
  locale: string,
): DistributionEntry<string>[] {
  const counts = new Map<string, number>();

  for (const book of booksInPeriod(books, year)) {
    for (const author of new Set(book.authors.map((name) => name.trim()).filter(Boolean))) {
      counts.set(author, (counts.get(author) ?? 0) + 1);
    }
  }

  const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true });

  return [...counts]
    .filter(([, count]) => count >= 2)
    .map(([key, count]) => ({ key, count }))
    .sort(
      (a, b) =>
        b.count - a.count || collator.compare(a.key, b.key) || compareCodePoints(a.key, b.key),
    );
}
