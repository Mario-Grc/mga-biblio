import { computed, inject, Service } from '@angular/core';
import { localToday } from '../core/library/book-actions';
import { isCatalogBook, isLoanOverdue } from '../core/library/book-query';
import { sortShelves } from '../core/library/shelf-actions';
import { LibraryRepository } from '../core/repositories/library.repository';

@Service()
export class ShellStateService {
  private readonly repository = inject(LibraryRepository);
  private readonly today = localToday();

  // The catalogue counts owned books plus books lent to us (LOAN-07).
  readonly catalogBooks = computed(() => this.repository.books().filter(isCatalogBook));
  readonly libraryCount = computed(() => this.catalogBooks().length);
  readonly wishlistCount = computed(
    () => this.repository.books().filter((book) => book.ownership === 'wishlist').length,
  );
  readonly activeLoans = computed(() => {
    const bookIds = new Set(this.repository.books().map((book) => book.id));

    // Loans whose book no longer exists are ignored so the counter matches the page.
    // Both directions count: books out on loan and books lent to us (LOAN-07).
    return this.repository.loans().filter((loan) => !loan.returnedAt && bookIds.has(loan.bookId));
  });
  readonly loansCount = computed(() => this.activeLoans().length);
  readonly overdueCount = computed(
    () => this.activeLoans().filter((loan) => isLoanOverdue(loan, this.today)).length,
  );
  readonly shelves = computed(() => sortShelves(this.repository.shelves()));
  readonly shelfCounts = computed(() => {
    const counts = new Map<string, number>();

    for (const book of this.catalogBooks()) {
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
