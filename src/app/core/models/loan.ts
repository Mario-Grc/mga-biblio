export type LoanDirection = 'lent' | 'borrowed';

export interface Loan {
  id: string;
  bookId: string;
  direction: LoanDirection;
  person: string;
  since: string;
  due?: string;
  returnedAt?: string;
  note?: string;
}
