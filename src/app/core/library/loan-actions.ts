import type { Book, Loan, LoanDirection } from '../models';
import { activeLoanFor } from './book-query';
import { createId } from './id';

export interface LoanDraft {
  person: string;
  since: string;
  due: string;
}

export function emptyLoanDraft(today: string): LoanDraft {
  return {
    person: '',
    since: today,
    due: '',
  };
}

/**
 * A loan is a separate entity, so it always starts as an active loan, `lent`
 * by default. The form validates the fields; this function only normalizes
 * them.
 */
export function createLoan(
  bookId: string,
  draft: LoanDraft,
  options: { id?: string; direction?: LoanDirection } = {},
): Loan {
  return {
    id: options.id ?? createId(),
    bookId,
    direction: options.direction ?? 'lent',
    person: draft.person.trim(),
    since: draft.since,
    due: draft.due || undefined,
  };
}

export function markLoanReturned(loan: Loan, today: string): Loan {
  return {
    ...loan,
    returnedAt: today,
  };
}

/**
 * Only owned books with no active loan can be lent (`LOAN-05`).
 * A loan in the `borrowed` direction does not block lending a copy you own.
 */
export function canLend(book: Book, loans: readonly Loan[]): boolean {
  return book.ownership === 'owned' && activeLoanFor(book, loans) === undefined;
}
