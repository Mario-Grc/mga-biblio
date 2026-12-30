import type { Book, FinishedReading, ReadingStatus } from '../models';

export type BookRating = NonNullable<Book['rating']>;

/** Today's date as YYYY-MM-DD in the user's local time zone. */
export function localToday(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

/**
 * Applies a reading status and fills the matching date only when it was
 * missing. Existing dates are never overwritten.
 */
export function applyReadingStatus(
  book: Pick<Book, 'readingStatus' | 'startedAt' | 'finishedAt'>,
  status: ReadingStatus,
  today: string,
): Pick<Book, 'readingStatus' | 'startedAt' | 'finishedAt'> {
  return {
    readingStatus: status,
    startedAt: status === 'reading' && !book.startedAt ? today : book.startedAt,
    finishedAt: status === 'read' && !book.finishedAt ? today : book.finishedAt,
  };
}

/**
 * Page to store for a reading update: a whole number between 0 and the page
 * count (when known). Returns undefined when the value is not a number.
 */
export function clampProgressPage(value: number, pages?: number): number | undefined {
  if (!Number.isFinite(value)) {
    return undefined;
  }

  const page = Math.max(0, Math.round(value));
  return pages && pages > 0 ? Math.min(page, pages) : page;
}

/** Whole percent read (0 to 100); 0 when the page count is unknown. */
export function progressPercent(page: number | undefined, pages: number | undefined): number {
  if (!page || !pages || pages <= 0) {
    return 0;
  }

  return Math.min(100, Math.round((page / pages) * 100));
}

/**
 * Changes for saving a progress update. When the reader asks to mark the book
 * as read, the status changes through `applyReadingStatus` (so a missing
 * finish date is filled, never overwritten) and the stored page moves to the
 * last one when the page count is known.
 */
export function progressPatch(
  book: Pick<Book, 'readingStatus' | 'startedAt' | 'finishedAt' | 'pages'>,
  value: number,
  markAsRead: boolean,
  today: string,
): Partial<Book> | undefined {
  const page = clampProgressPage(value, book.pages);

  if (page === undefined) {
    return undefined;
  }

  if (!markAsRead) {
    return { progressPage: page };
  }

  return {
    progressPage: book.pages && book.pages > 0 ? book.pages : page,
    ...applyReadingStatus(book, 'read', today),
  };
}

/**
 * Canonical finished-reading list: exact duplicates (same start and finish)
 * removed and ordered by finish date (then start), oldest first. Stored
 * histories may be unordered or duplicated after edits and imports.
 */
export function sortFinishedReadings(readings: readonly FinishedReading[]): FinishedReading[] {
  const seen = new Set<string>();
  const unique = readings.filter((reading) => {
    const key = `${reading.startedAt ?? ''}|${reading.finishedAt}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });

  return unique.sort(
    (a, b) =>
      a.finishedAt.localeCompare(b.finishedAt) ||
      (a.startedAt ?? '').localeCompare(b.startedAt ?? ''),
  );
}

/**
 * Every finished reading of a book (BOOK-21): the archived ones plus the
 * current dates when they describe a finished reading, in canonical order.
 */
export function finishedReadingsOf(
  book: Pick<Book, 'startedAt' | 'finishedAt' | 'finishedReadings'>,
): FinishedReading[] {
  const readings = [...(book.finishedReadings ?? [])];

  if (book.finishedAt) {
    readings.push({ startedAt: book.startedAt, finishedAt: book.finishedAt });
  }

  return sortFinishedReadings(readings);
}

/** Index of the current finished reading within the derived list, or -1 when there is none. */
function currentFinishedIndex(
  book: Pick<Book, 'startedAt' | 'finishedAt'>,
  derived: readonly FinishedReading[],
): number {
  return book.finishedAt
    ? derived.findIndex(
        (reading) => reading.finishedAt === book.finishedAt && reading.startedAt === book.startedAt,
      )
    : -1;
}

/** Archived readings only (canonical order), without the current finished reading. */
export function archivedReadingsOf(
  book: Pick<Book, 'startedAt' | 'finishedAt' | 'finishedReadings'>,
): FinishedReading[] {
  const derived = finishedReadingsOf(book);
  const currentIndex = currentFinishedIndex(book, derived);

  return currentIndex === -1 ? derived : derived.filter((_, index) => index !== currentIndex);
}

export interface ReadingHistoryEntry {
  startedAt: string | undefined;
  finishedAt: string;
  /**
   * Index into `archivedReadingsOf(book)` for archived entries, or null for
   * the current finished reading, which has no archived slot.
   */
  archivedIndex: number | null;
  /** Inclusive days between start and finish; null without a start date. */
  days: number | null;
  /** Pages per day from the book's page count; null when days or pages are unknown. */
  pagesPerDay: number | null;
}

/** Every finished reading of a book in canonical order, with archived slots resolved. */
export function readingHistoryOf(
  book: Pick<Book, 'startedAt' | 'finishedAt' | 'finishedReadings' | 'pages'>,
): ReadingHistoryEntry[] {
  const derived = finishedReadingsOf(book);
  const currentIndex = currentFinishedIndex(book, derived);

  return derived.map((reading, index) => {
    const days = readingDurationDays(reading.startedAt, reading.finishedAt);

    return {
      startedAt: reading.startedAt,
      finishedAt: reading.finishedAt,
      archivedIndex:
        index === currentIndex
          ? null
          : index < currentIndex || currentIndex === -1
            ? index
            : index - 1,
      days,
      pagesPerDay: days && book.pages ? Math.max(1, Math.round(book.pages / days)) : null,
    };
  });
}

/** Archived history without the reading at `index`; undefined when none remain. */
export function removeArchivedReading(
  book: Pick<Book, 'startedAt' | 'finishedAt' | 'finishedReadings'>,
  index: number,
): FinishedReading[] | undefined {
  return mergeFinishedReadings(
    undefined,
    archivedReadingsOf(book).filter((_, i) => i !== index),
  );
}

/** Archived history with the reading at `index` replaced, re-sorted canonically. */
export function replaceArchivedReading(
  book: Pick<Book, 'startedAt' | 'finishedAt' | 'finishedReadings'>,
  index: number,
  reading: FinishedReading,
): FinishedReading[] | undefined {
  return mergeFinishedReadings(
    undefined,
    archivedReadingsOf(book).map((entry, i) => (i === index ? reading : entry)),
  );
}

/**
 * Changes for starting a new reading after a finished one (BOOK-21): the
 * finished reading is archived in the history and the new reading starts
 * today with no finish date and no progress carried over.
 */
export function startNewReading(
  book: Pick<Book, 'startedAt' | 'finishedAt' | 'finishedReadings'>,
  today: string,
): Partial<Book> {
  return {
    readingStatus: 'reading',
    startedAt: today,
    finishedAt: undefined,
    progressPage: undefined,
    finishedReadings: finishedReadingsOf(book),
  };
}

/** Unions two histories without duplicating identical readings (used when combining imports). */
export function mergeFinishedReadings(
  local: readonly FinishedReading[] | undefined,
  imported: readonly FinishedReading[] | undefined,
): FinishedReading[] | undefined {
  const merged = sortFinishedReadings([...(local ?? []), ...(imported ?? [])]);

  return merged.length > 0 ? merged : undefined;
}

/** The YYYY-MM-DD day of a date or ISO timestamp, or undefined when it has none. */
function dateDay(value: string | undefined): string | undefined {
  return value && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : undefined;
}

/** A reading never starts after it finishes; either date may be missing. Compared by day. */
export function readingDatesOrdered(
  startedAt: string | undefined,
  finishedAt: string | undefined,
): boolean {
  const start = dateDay(startedAt);
  const finish = dateDay(finishedAt);

  return !start || !finish || start <= finish;
}

/** Inclusive days between the start and finish of a reading; null without a start date. */
export function readingDurationDays(
  startedAt: string | undefined,
  finishedAt: string,
): number | null {
  const start = dateDay(startedAt);
  const finish = dateDay(finishedAt);

  if (!start || !finish) {
    return null;
  }

  const startMs = Date.parse(`${start}T00:00:00Z`);
  const finishMs = Date.parse(`${finish}T00:00:00Z`);

  if (Number.isNaN(startMs) || Number.isNaN(finishMs)) {
    return null;
  }

  return Math.max(1, Math.round((finishMs - startMs) / 86_400_000) + 1);
}

export function toggleShelf(shelfIds: readonly string[], shelfId: string): string[] {
  return shelfIds.includes(shelfId)
    ? shelfIds.filter((id) => id !== shelfId)
    : [...shelfIds, shelfId];
}

export function toggleRating(
  current: BookRating | undefined,
  clicked: number,
): BookRating | undefined {
  if (!Number.isInteger(clicked) || clicked < 1 || clicked > 5) {
    return current;
  }

  const value = clicked as BookRating;
  return current === value ? undefined : value;
}

export function normalizeNote(text: string): string | undefined {
  const trimmed = text.trim();
  return trimmed ? trimmed : undefined;
}

/** Title, authors and cover: the same idea as `isBookDraftComplete`. */
export function isBookComplete(book: Pick<Book, 'title' | 'authors' | 'cover'>): boolean {
  return book.title.trim() !== '' && book.authors.length > 0 && book.cover.kind !== 'none';
}
