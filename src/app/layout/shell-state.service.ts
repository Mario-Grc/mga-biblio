import { computed, inject, Service } from '@angular/core';
import { localToday } from '../core/library/book-actions';
import { isLoanOverdue } from '../core/library/book-query';
import { sortShelves } from '../core/library/shelf-actions';
import { LibraryRepository } from '../core/repositories/library.repository';

@Service()
export class ShellStateService {
  private readonly repository = inject(LibraryRepository);
  private readonly today = localToday();

  readonly ownedBooks = computed(() =>
    this.repository.books().filter((book) => book.ownership === 'owned'),
  );
  readonly libraryCount = computed(() => this.ownedBooks().length);
  readonly wishlistCount = computed(
    () => this.repository.books().filter((book) => book.ownership === 'wishlist').length,
  );
  readonly activeLoans = computed(() => {
    const bookIds = new Set(this.repository.books().map((book) => book.id));

    // Loans whose book no longer exists are ignored so the counter matches the page.
    return this.repository
      .loans()
      .filter((loan) => loan.direction === 'lent' && !loan.returnedAt && bookIds.has(loan.bookId));
  });
  readonly loansCount = computed(() => this.activeLoans().length);
  readonly overdueCount = computed(
    () => this.activeLoans().filter((loan) => isLoanOverdue(loan, this.today)).length,
  );
  readonly shelves = computed(() => sortShelves(this.repository.shelves()));
  readonly shelfCounts = computed(() => {
    const counts = new Map<string, number>();

    for (const book of this.ownedBooks()) {
      for (const shelfId of book.shelfIds) {
        counts.set(shelfId, (counts.get(shelfId) ?? 0) + 1);
      }
    }

    return counts;
  });

  shelfCount(shelfId: string): number {
    return this.shelfCounts().get(shelfId) ?? 0;
  }
}
