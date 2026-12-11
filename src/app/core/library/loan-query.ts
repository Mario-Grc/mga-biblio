import type { Loan } from '../models';
import { isLoanOverdue } from './book-query';

const DAY_MS = 86_400_000;
const NO_DUE_DATE = '9999-12-31';

/**
 * Active loans the user made. Borrowed books get their own list in a later
 * change, so they are ignored here for now.
 */
export function activeLentLoans(loans: readonly Loan[], today: string): Loan[] {
  return loans
    .filter((loan) => loan.direction === 'lent' && !loan.returnedAt)
    .sort((a, b) => {
      const aOverdue = isLoanOverdue(a, today);
      const bOverdue = isLoanOverdue(b, today);

      if (aOverdue !== bOverdue) {
        return aOverdue ? -1 : 1;
      }

      return (
        (a.due ?? NO_DUE_DATE).localeCompare(b.due ?? NO_DUE_DATE) || a.since.localeCompare(b.since)
      );
    });
}

/**
 * Returned loans, most recently returned first. Borrowed books will get their
 * own UI later, so they are ignored here for now.
 */
export function loanHistory(loans: readonly Loan[]): Loan[] {
  // `!!` keeps this complementary to `!loan.returnedAt` above: an empty or
  // null value from imported data must not appear in both lists.
  return loans
    .filter((loan) => loan.direction === 'lent' && !!loan.returnedAt)
    .sort(
      (a, b) =>
        (b.returnedAt ?? '').localeCompare(a.returnedAt ?? '') || b.since.localeCompare(a.since),
    );
}

/**
 * Whole calendar days between two YYYY-MM-DD dates. Future or invalid dates
 * count as zero so the UI can say "since today" instead of a negative number.
 */
export function daysSince(since: string, today: string): number {
  const from = toUtcDay(since);
  const to = toUtcDay(today);

  if (from === null || to === null || to <= from) {
    return 0;
  }

  return Math.round((to - from) / DAY_MS);
}

function toUtcDay(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const [year, month, day] = value.split('-').map(Number);
  const time = Date.UTC(year, month - 1, day);
  const date = new Date(time);
  const isValid =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;

  return isValid ? time : null;
}
