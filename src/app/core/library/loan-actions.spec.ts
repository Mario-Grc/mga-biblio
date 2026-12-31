import type { Book, Loan } from '../models';
import { canLend, createLoan, emptyLoanDraft, markLoanReturned } from './loan-actions';

function book(overrides: Partial<Book> = {}): Book {
  return {
    id: 'book-1',
    title: 'Cien años de soledad',
    authors: ['Gabriel García Márquez'],
    cover: { kind: 'none' },
    ownership: 'owned',
    readingStatus: 'pending',
    shelfIds: [],
    tags: [],
    genres: [],
    source: 'manual',
    addedAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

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

describe('loan-actions', () => {
  it('starts an empty draft with today as the start date', () => {
    expect(emptyLoanDraft('2026-03-01')).toEqual({
      person: '',
      since: '2026-03-01',
      due: '',
    });
  });

  it('creates an active loan and trims the person name', () => {
    expect(
      createLoan(
        'book-1',
        { person: '  Marta  ', since: '2026-03-01', due: '2026-04-01' },
        { id: 'loan-1' },
      ),
    ).toEqual({
      id: 'loan-1',
      bookId: 'book-1',
      direction: 'lent',
      person: 'Marta',
      since: '2026-03-01',
      due: '2026-04-01',
    });
  });

  it('leaves the due date out when it is empty', () => {
    const created = createLoan(
      'book-1',
      { person: 'Marta', since: '2026-03-01', due: '' },
      { id: 'loan-1' },
    );

    expect(created.due).toBeUndefined();
  });

  it('creates a received loan when the direction is borrowed (LOAN-07)', () => {
    expect(
      createLoan(
        'book-1',
        { person: '  Diego  ', since: '2026-03-01', due: '2026-04-01' },
        { id: 'loan-1', direction: 'borrowed' },
      ),
    ).toEqual({
      id: 'loan-1',
      bookId: 'book-1',
      direction: 'borrowed',
      person: 'Diego',
      since: '2026-03-01',
      due: '2026-04-01',
    });
  });

  it('marks a loan as returned without changing the rest', () => {
    expect(markLoanReturned(loan({ due: '2026-02-01' }), '2026-02-10')).toEqual({
      id: 'loan-1',
      bookId: 'book-1',
      direction: 'lent',
      person: 'Marta',
      since: '2026-01-10',
      due: '2026-02-01',
      returnedAt: '2026-02-10',
    });
  });

  it('only lends owned books with no active lent loan', () => {
    expect(canLend(book(), [])).toBe(true);
    expect(canLend(book({ ownership: 'wishlist' }), [])).toBe(false);
    expect(canLend(book(), [loan()])).toBe(false);
    expect(canLend(book(), [loan({ returnedAt: '2026-02-01' })])).toBe(true);
    expect(canLend(book(), [loan({ direction: 'borrowed' })])).toBe(true);
  });
});
