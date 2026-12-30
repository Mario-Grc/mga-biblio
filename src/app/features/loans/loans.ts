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
import { activeLentLoans, daysSince, loanHistory } from '../../core/library/loan-query';
import type { Book, Loan } from '../../core/models';
import { LibraryRepository } from '../../core/repositories/library.repository';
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
  imports: [Cover, EmptyState, RepositoryState, RouterLink, TranslocoPipe],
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

  readonly ready = this.repository.ready;
  readonly initializationError = this.repository.initializationError;

  readonly active = computed<ActiveLoanItem[]>(() => {
    const books = new Map(this.repository.books().map((book) => [book.id, book]));

    return activeLentLoans(this.repository.loans(), this.today).flatMap((loan) => {
      const book = books.get(loan.bookId);

      if (!book) {
        return [];
      }

      const days = daysSince(loan.since, this.today);

      return [
        {
          loan,
          book,
          held: this.heldNotice(loan.person, days),
          due: loan.due ? this.format.formatDate(loan.due) : null,
          overdue: isLoanOverdue(loan, this.today),
        },
      ];
    });
  });

  readonly history = computed<HistoryLoanItem[]>(() => {
    const books = new Map(this.repository.books().map((book) => [book.id, book]));

    return loanHistory(this.repository.loans()).flatMap((loan) => {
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
        description: this.transloco.translate('loans.calendarDescription', {
          title: book.title,
          person: loan.person,
          date: this.format.formatDate(loan.due),
        }),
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

  private heldNotice(person: string, days: number): LoanNotice {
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
