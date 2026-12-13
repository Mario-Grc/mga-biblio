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
