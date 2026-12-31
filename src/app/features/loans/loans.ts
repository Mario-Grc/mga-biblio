import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { FileService } from '../../core/files/file.service';
import { FormatService } from '../../core/i18n/format.service';
import { localToday } from '../../core/library/book-actions';
import { isLoanOverdue } from '../../core/library/book-query';
import { createLoanCalendarIcs, loanCalendarFileName } from '../../core/library/loan-calendar';
import { markLoanReturned } from '../../core/library/loan-actions';
import {
  activeLoansForDirection,
  daysSince,
  loanHistoryForDirection,
} from '../../core/library/loan-query';
import type { Book, Loan, LoanDirection } from '../../core/models';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { BorrowedLoanDialog } from '../../shared/borrowed-loan-dialog/borrowed-loan-dialog';
import { Cover } from '../../shared/cover/cover';
import { EmptyState } from '../../shared/empty-state/empty-state';
import { RepositoryState } from '../../shared/repository-state/repository-state';

interface LoanNotice {
  key: string;
  params: Record<string, string | number>;
}

interface ActiveLoanItem {
  loan: Loan;
  book: Book;
  held: LoanNotice;
  due: string | null;
  overdue: boolean;
}

interface HistoryLoanItem {
  loan: Loan;
  book: Book;
  from: string;
  to: string;
}

@Component({
  imports: [BorrowedLoanDialog, Cover, EmptyState, RepositoryState, RouterLink, TranslocoPipe],
  selector: 'app-loans',
  styleUrl: './loans.scss',
  templateUrl: './loans.html',
})
export class Loans {
  private readonly repository = inject(LibraryRepository);
  private readonly files = inject(FileService);
  private readonly transloco = inject(TranslocoService);
  readonly format = inject(FormatService);
  private readonly today = localToday();
  private readonly noticeElement = viewChild<ElementRef<HTMLElement>>('notice');
  private readonly focusNotice = signal(false);
  private readonly borrowedDialog = viewChild.required(BorrowedLoanDialog);

  readonly ready = this.repository.ready;
  readonly initializationError = this.repository.initializationError;

  /** Which side of the relationship the page shows (`LOAN-07`). */
  readonly direction = signal<LoanDirection>('lent');

  readonly active = computed<ActiveLoanItem[]>(() => {
    const books = new Map(this.repository.books().map((book) => [book.id, book]));

    return activeLoansForDirection(this.repository.loans(), this.direction(), this.today).flatMap(
      (loan) => {
        const book = books.get(loan.bookId);

        if (!book) {
          return [];
        }

        const days = daysSince(loan.since, this.today);

        return [
          {
            loan,
            book,
            held: this.heldNotice(this.direction(), loan.person, days),
            due: loan.due ? this.format.formatDate(loan.due) : null,
            overdue: isLoanOverdue(loan, this.today),
          },
        ];
      },
    );
  });

  readonly history = computed<HistoryLoanItem[]>(() => {
    const books = new Map(this.repository.books().map((book) => [book.id, book]));

    return loanHistoryForDirection(this.repository.loans(), this.direction()).flatMap((loan) => {
      const book = books.get(loan.bookId);

      if (!book) {
        return [];
      }

      return [
        {
          loan,
          book,
          from: this.format.formatDate(loan.since),
          to: this.format.formatDate(loan.returnedAt),
        },
      ];
    });
  });

  /**
   * True when neither direction has any loan, active or returned. Only then
   * the page shows its global empty state; a direction with nothing of its
   * own keeps its own empty text.
   */
  readonly hasNoLoans = computed(() => {
    const loans = this.repository.loans();

    return (
      activeLoansForDirection(loans, 'lent', this.today).length === 0 &&
      activeLoansForDirection(loans, 'borrowed', this.today).length === 0 &&
      loanHistoryForDirection(loans, 'lent').length === 0 &&
      loanHistoryForDirection(loans, 'borrowed').length === 0
    );
  });

  readonly returningId = signal<string | null>(null);
  readonly returnError = signal(false);
  readonly detailError = signal<string | null>(null);
  readonly notice = signal<LoanNotice | null>(null);

  readonly activeCount = computed(() => this.active().length);
  readonly overdueCount = computed(() => this.active().filter((item) => item.overdue).length);

  constructor() {
    afterRenderEffect({
      write: () => {
        if (!this.focusNotice()) {
          return;
        }

        const notice = this.noticeElement();

        if (notice) {
          this.focusNotice.set(false);
          notice.nativeElement.focus();
        }
      },
    });
  }

  setDirection(direction: LoanDirection): void {
    this.direction.set(direction);
  }

  openBorrowedDialog(): void {
    this.borrowedDialog().open();
  }

  onBorrowedAdded(book: Book): void {
    this.returnError.set(false);
    this.detailError.set(null);
    this.notice.set({ key: 'loans.borrowedAdded', params: { title: book.title } });
    this.focusNotice.set(true);
  }

  async returnLoan(item: ActiveLoanItem): Promise<void> {
    if (this.returningId() !== null) {
      return;
    }

    this.returningId.set(item.loan.id);
    this.returnError.set(false);
    this.detailError.set(null);
    this.notice.set(null);

    try {
      await this.repository.saveLoan(markLoanReturned(item.loan, localToday()));
      this.notice.set({ key: 'loans.returned', params: { title: item.book.title } });
      this.focusNotice.set(true);
    } catch {
      this.returnError.set(true);
    } finally {
      this.returningId.set(null);
    }
  }

  downloadReminder(item: ActiveLoanItem): void {
    const { loan, book } = item;

    if (!loan.due) {
      return;
    }

    this.detailError.set(null);
    this.notice.set(null);

    const content = createLoanCalendarIcs(
      {
        loanId: loan.id,
        due: loan.due,
        summary: this.transloco.translate('loans.calendarTitle', { title: book.title }),
        description: this.transloco.translate(
          loan.direction === 'borrowed'
            ? 'loans.calendarDescriptionBorrowed'
            : 'loans.calendarDescription',
          {
            title: book.title,
            person: loan.person,
            date: this.format.formatDate(loan.due),
          },
        ),
      },
      new Date(),
    );

    if (!content) {
      this.detailError.set('loans.calendarError');
      return;
    }

    try {
      this.files.save({
        name: loanCalendarFileName(
          book.title,
          this.transloco.translate('loans.calendarFilePrefix'),
        ),
        type: 'text/calendar;charset=utf-8',
        content,
      });
    } catch {
      this.detailError.set('loans.calendarError');
      return;
    }

    this.notice.set({ key: 'loans.calendarSaved', params: { title: book.title } });
    this.focusNotice.set(true);
  }

  private heldNotice(direction: LoanDirection, person: string, days: number): LoanNotice {
    if (direction === 'borrowed') {
      if (days === 0) {
        return { key: 'loans.borrowedToday', params: { person } };
      }

      if (days === 1) {
        return { key: 'loans.borrowedOne', params: { person } };
      }

      return {
        key: 'loans.borrowedMany',
        params: { person, count: this.format.formatNumber(days) },
      };
    }

    if (days === 0) {
      return { key: 'loans.heldToday', params: { person } };
    }

    if (days === 1) {
      return { key: 'loans.heldOne', params: { person } };
    }

    return {
      key: 'loans.heldMany',
      params: { person, count: this.format.formatNumber(days) },
    };
  }
}
