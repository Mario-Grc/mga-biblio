import type { Loan } from '../models';
import {
  activeLentLoans,
  activeLoansForDirection,
  daysSince,
  loanHistory,
  loanHistoryForDirection,
} from './loan-query';

function loan(overrides: Partial<Loan> = {}): Loan {
  return {
    id: 'loan-1',
    bookId: 'book-1',
    direction: 'lent',
    person: 'Marta',
    since: '2026-01-10',
    ...overrides,
  };
}

describe('loan-query', () => {
  it('counts whole calendar days and clamps future or invalid dates to zero', () => {
    expect(daysSince('2026-03-01', '2026-03-01')).toBe(0);
    expect(daysSince('2026-03-01', '2026-03-02')).toBe(1);
    expect(daysSince('2026-02-28', '2026-03-01')).toBe(1);
    expect(daysSince('2025-12-31', '2026-01-01')).toBe(1);
    expect(daysSince('2026-03-02', '2026-03-01')).toBe(0);
    expect(daysSince('not-a-date', '2026-03-01')).toBe(0);
  });

  it('lists active lent loans with overdue ones first and due dates in order', () => {
    const loans: Loan[] = [
      loan({ id: 'no-due' }),
      loan({ id: 'later', due: '2026-03-20' }),
      loan({ id: 'overdue', due: '2026-02-01' }),
      loan({ id: 'returned', due: '2026-02-01', returnedAt: '2026-02-10' }),
      loan({ id: 'borrowed', direction: 'borrowed', due: '2026-02-01' }),
    ];

    expect(activeLentLoans(loans, '2026-03-01').map((item) => item.id)).toEqual([
      'overdue',
      'later',
      'no-due',
    ]);
  });

  it('lists active received loans with the same ordering (LOAN-07)', () => {
    const loans: Loan[] = [
      loan({ id: 'no-due', direction: 'borrowed' }),
      loan({ id: 'later', direction: 'borrowed', due: '2026-03-20' }),
      loan({ id: 'overdue', direction: 'borrowed', due: '2026-02-01' }),
      loan({ id: 'returned', direction: 'borrowed', due: '2026-02-01', returnedAt: '2026-02-10' }),
      loan({ id: 'lent', direction: 'lent', due: '2026-02-01' }),
    ];

    expect(activeLoansForDirection(loans, 'borrowed', '2026-03-01').map((item) => item.id)).toEqual(
      ['overdue', 'later', 'no-due'],
    );
  });

  it('lists returned loans newest first', () => {
    const loans: Loan[] = [
      loan({ id: 'old', since: '2025-01-01', returnedAt: '2025-01-20' }),
      loan({ id: 'recent', since: '2026-01-01', returnedAt: '2026-02-01' }),
      loan({ id: 'active' }),
      loan({ id: 'borrowed', direction: 'borrowed', returnedAt: '2026-03-01' }),
    ];

    expect(loanHistory(loans).map((item) => item.id)).toEqual(['recent', 'old']);
  });

  it('lists returned received loans newest first (LOAN-07)', () => {
    const loans: Loan[] = [
      loan({ id: 'old', direction: 'borrowed', since: '2025-01-01', returnedAt: '2025-01-20' }),
      loan({ id: 'recent', direction: 'borrowed', since: '2026-01-01', returnedAt: '2026-02-01' }),
      loan({ id: 'active', direction: 'borrowed' }),
      loan({ id: 'lent', direction: 'lent', returnedAt: '2026-03-01' }),
    ];

    expect(loanHistoryForDirection(loans, 'borrowed').map((item) => item.id)).toEqual([
      'recent',
      'old',
    ]);
  });

  it('treats an empty return date as still active', () => {
    const open = loan({ id: 'open', returnedAt: '' });

    expect(activeLentLoans([open], '2026-03-01').map((item) => item.id)).toEqual(['open']);
    expect(loanHistory([open])).toEqual([]);
  });
});
