import type { IsbnLookup, LookupOutcome } from '../metadata/metadata';
import type { Book, Ownership, ReviewReason } from '../models';
import { bookDraftFromMetadata, emptyBookDraft } from './book-draft';
import { createBook, newBookFromDraft, type NewBookOptions } from './book-factory';

/**
 * Result shown for one scanned ISBN in a continuous scanning session (ADD-08).
 * `duplicate` creates nothing; the other four always create a book.
 */
export type ScanSessionRowStatus =
  | 'added'
  | 'incomplete'
  | 'not-found'
  | 'pending-lookup'
  | 'duplicate';

/** The `review` flag a book created from a lookup carries, if any (ADD-09). */
export function reviewForLookupOutcome(outcome: LookupOutcome): ReviewReason | undefined {
  switch (outcome) {
    case 'complete':
      return undefined;
    case 'incomplete':
      return 'incomplete';
    case 'not-found':
      return 'not-found';
    case 'lookup-failed':
    case 'no-sources':
      return 'pending-lookup';
  }
}

/** The session row status for a lookup outcome; duplicates are detected before looking up. */
export function rowStatusForOutcome(outcome: LookupOutcome): Exclude<ScanSessionRowStatus, 'duplicate'> {
  switch (outcome) {
    case 'complete':
      return 'added';
    case 'incomplete':
      return 'incomplete';
    case 'not-found':
      return 'not-found';
    case 'lookup-failed':
    case 'no-sources':
      return 'pending-lookup';
  }
}

/**
 * Builds the book a continuous scan creates immediately (ADD-07): metadata when
 * there is any, otherwise an ISBN-only book to complete later. Never carries
 * shelves: they are assigned from the session row or the book detail afterwards.
 */
export function bookFromScanLookup(
  isbn: string,
  lookup: IsbnLookup,
  ownership: Ownership,
  options?: NewBookOptions,
): Book {
  const draft = lookup.metadata ? bookDraftFromMetadata(lookup.metadata) : emptyBookDraft();

  return createBook(
    newBookFromDraft(
      { ...draft, isbn: draft.isbn || isbn, ownership },
      { shelfIds: [], source: 'scan', review: reviewForLookupOutcome(lookup.outcome) },
    ),
    options,
  );
}

export interface ScanSessionCounts {
  /** Books actually created in the session, including those to complete. */
  created: number;
  /** Created books still marked to complete (incomplete, not found or pending lookup). */
  toComplete: number;
}

/** Session totals for the closing summary (ADD-09); duplicates count for neither. */
export function scanSessionCounts(
  statuses: readonly ScanSessionRowStatus[],
): ScanSessionCounts {
  let created = 0;
  let toComplete = 0;

  for (const status of statuses) {
    switch (status) {
      case 'added':
        created += 1;
        break;
      case 'incomplete':
      case 'not-found':
      case 'pending-lookup':
        created += 1;
        toComplete += 1;
        break;
      case 'duplicate':
        break;
    }
  }

  return { created, toComplete };
}
