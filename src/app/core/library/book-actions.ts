import type { Book, ReadingStatus } from '../models';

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
