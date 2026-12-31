import { TestBed } from '@angular/core/testing';
import type { Book, Loan } from '../core/models';
import { LibraryRepository } from '../core/repositories/library.repository';
import { FakeLibraryRepository } from '../testing/fake-library.repository';
import { ShellStateService } from './shell-state.service';

function book(id: string, ownership: Book['ownership'] = 'owned'): Book {
  return {
    id,
    title: id,
    authors: ['Author'],
    cover: { kind: 'none' },
    ownership,
    readingStatus: 'pending',
    shelfIds: [],
    tags: [],
    genres: [],
    source: 'manual',
    addedAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
  };
}

function loan(overrides: Partial<Loan> = {}): Loan {
  return {
    id: 'loan-1',
    bookId: 'book-1',
    direction: 'lent',
    person: 'Marta',
    since: '2000-01-01',
    ...overrides,
  };
}

describe('ShellStateService', () => {
  let repository: FakeLibraryRepository;
  let state: ShellStateService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: LibraryRepository, useClass: FakeLibraryRepository }],
    });

    repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
    state = TestBed.inject(ShellStateService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('counts active loans of both directions and their overdue ones', () => {
    repository.books.set([
      book('book-1'),
      book('book-2'),
      book('book-3', 'wishlist'),
      book('book-4', 'borrowed'),
    ]);
    repository.loans.set([
      loan({ id: 'lent-overdue', due: '2000-02-01' }),
      loan({ id: 'borrowed-overdue', bookId: 'book-4', direction: 'borrowed', due: '2000-01-01' }),
      loan({ id: 'returned', returnedAt: '2000-02-01' }),
    ]);

    // The catalogue includes borrowed books; the wishlist stays out.
    expect(state.libraryCount()).toBe(3);
    expect(state.wishlistCount()).toBe(1);
    expect(state.loansCount()).toBe(2);
    expect(state.overdueCount()).toBe(2);
  });

  it('ignores loans whose book no longer exists', () => {
    repository.books.set([book('book-1')]);
    repository.loans.set([loan({ id: 'orphan', bookId: 'missing', due: '2000-02-01' })]);

    expect(state.loansCount()).toBe(0);
    expect(state.overdueCount()).toBe(0);

    repository.loans.set([
      loan({ id: 'orphan-borrowed', bookId: 'missing', direction: 'borrowed', due: '2000-02-01' }),
    ]);

    expect(state.loansCount()).toBe(0);
    expect(state.overdueCount()).toBe(0);
  });
});
