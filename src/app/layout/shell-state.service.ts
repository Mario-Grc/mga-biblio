import { computed, inject, Service } from '@angular/core';
import { isLoanOverdue } from '../core/library/book-query';
import { LibraryRepository } from '../core/repositories/library.repository';

@Service()
export class ShellStateService {
  private readonly repository = inject(LibraryRepository);
  private readonly today = new Date().toISOString().slice(0, 10);

  readonly ownedBooks = computed(() =>
    this.repository.books().filter((book) => book.ownership === 'owned'),
  );
  readonly libraryCount = computed(() => this.ownedBooks().length);
  readonly wishlistCount = computed(
    () => this.repository.books().filter((book) => book.ownership === 'wishlist').length,
  );
  readonly activeLoans = computed(() => this.repository.loans().filter((loan) => !loan.returnedAt));
  readonly loansCount = computed(() => this.activeLoans().length);
  readonly overdueCount = computed(
    () => this.activeLoans().filter((loan) => isLoanOverdue(loan, this.today)).length,
  );
  readonly shelves = computed(() =>
    [...this.repository.shelves()].sort(
      (a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt),
    ),
  );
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
