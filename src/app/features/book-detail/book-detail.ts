import { Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { CoverImageService } from '../../core/covers/cover-image.service';
import { CoverService } from '../../core/covers/cover.service';
import { customCoverPatch, restoredCoverPatch } from '../../core/covers/cover-actions';
import { FormatService } from '../../core/i18n/format.service';
import {
  applyReadingStatus,
  localToday,
  normalizeNote,
  progressPercent,
  toggleRating,
  toggleShelf as toggleShelfId,
} from '../../core/library/book-actions';
import { activeLoanFor, isLoanOverdue } from '../../core/library/book-query';
import { canLend, markLoanReturned } from '../../core/library/loan-actions';
import type { Book, ReadingStatus, Shelf } from '../../core/models';
import { FAVORITES_SHELF_ID } from '../../core/models';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { Cover } from '../../shared/cover/cover';
import { EmptyState } from '../../shared/empty-state/empty-state';
import { Icon } from '../../shared/icon/icon';
import { LoanDialog } from '../../shared/loan-dialog/loan-dialog';
import { ProgressBar } from '../../shared/progress-bar/progress-bar';
import { ProgressDialog } from '../../shared/progress-dialog/progress-dialog';
import { ShelfPicker, type ShelfToggle } from '../../shared/shelf-picker/shelf-picker';
import { Stars } from '../../shared/stars/stars';

interface BookFact {
  label: string;
  value: string;
}

interface ShelfLink {
  id: string;
  name: string;
  color: string;
}

@Component({
  imports: [
    Cover,
    EmptyState,
    Icon,
    LoanDialog,
    ProgressBar,
    ProgressDialog,
    RouterLink,
    ShelfPicker,
    Stars,
    TranslocoPipe,
  ],
  selector: 'app-book-detail',
  styleUrl: './book-detail.scss',
  templateUrl: './book-detail.html',
})
export class BookDetail {
  readonly id = input.required<string>();

  private readonly repository = inject(LibraryRepository);
  private readonly format = inject(FormatService);
  private readonly transloco = inject(TranslocoService);
  private readonly covers = inject(CoverService);
  private readonly image = inject(CoverImageService);
  private readonly coverInput = viewChild<ElementRef<HTMLInputElement>>('coverInput');
  private readonly loanDialog = viewChild.required(LoanDialog);
  private readonly progressDialog = viewChild.required(ProgressDialog);

  readonly ready = this.repository.ready;
  readonly initializationError = this.repository.initializationError;
  readonly shelves = this.repository.shelves;
  readonly statusOptions: readonly ReadingStatus[] = ['pending', 'reading', 'read', 'abandoned'];

  readonly book = computed(() => this.repository.books().find((book) => book.id === this.id()));
  readonly activeLoan = computed(() => {
    const book = this.book();
    return book ? activeLoanFor(book, this.repository.loans()) : undefined;
  });
  readonly canLendBook = computed(() => {
    const book = this.book();
    return book ? canLend(book, this.repository.loans()) : false;
  });
  readonly isOverdue = computed(() => {
    const loan = this.activeLoan();
    return loan ? isLoanOverdue(loan, localToday()) : false;
  });
  readonly loanDates = computed(() => {
    const loan = this.activeLoan();

    if (!loan) {
      return null;
    }

    return {
      since: this.format.formatDate(loan.since),
      due: loan.due ? this.format.formatDate(loan.due) : null,
    };
  });

  readonly isReadingProgress = computed(() => this.book()?.readingStatus === 'reading');

  readonly progressLine = computed(() => {
    const book = this.book();

    if (!book || book.readingStatus !== 'reading') {
      return null;
    }

    if (book.progressPage === undefined) {
      return this.label('book.progressNone');
    }

    const page = this.format.formatNumber(book.progressPage);

    return book.pages
      ? this.transloco.translate('book.progressLine', {
          page,
          pages: this.format.formatNumber(book.pages),
        })
      : this.transloco.translate('book.progressLineNoPages', { page });
  });

  readonly progressPercentText = computed(() => {
    const book = this.book();

    if (
      !book ||
      book.readingStatus !== 'reading' ||
      !book.pages ||
      book.progressPage === undefined
    ) {
      return null;
    }

    return this.format.formatPercent(progressPercent(book.progressPage, book.pages) / 100);
  });

  readonly progressStartedText = computed(() => {
    const book = this.book();

    if (!book || book.readingStatus !== 'reading' || !book.startedAt) {
      return null;
    }

    return this.transloco.translate('book.progressStarted', {
      date: this.format.formatDate(book.startedAt),
    });
  });

  readonly bookShelves = computed<ShelfLink[]>(() => {
    const book = this.book();

    if (!book) {
      return [];
    }

    // Tracks the active language so translated shelf names stay in sync.
    this.format.language();

    const selected = new Set(book.shelfIds);

    return this.repository
      .shelves()
      .filter((shelf) => selected.has(shelf.id))
      .sort((a, b) => a.order - b.order)
      .map((shelf) => ({
        id: shelf.id,
        name: this.shelfName(shelf),
        color: shelf.color,
      }));
  });

  readonly isFavorite = computed(() => {
    const book = this.book();
    return book ? book.shelfIds.includes(FAVORITES_SHELF_ID) : false;
  });

  readonly showStartedAt = computed(() => {
    const book = this.book();
    return !!book?.startedAt || book?.readingStatus === 'reading' || book?.readingStatus === 'read';
  });

  readonly showFinishedAt = computed(() => {
    const book = this.book();
    return !!book?.finishedAt || book?.readingStatus === 'read';
  });

  readonly facts = computed<BookFact[]>(() => {
    const book = this.book();

    if (!book) {
      return [];
    }

    // Tracks the active language so translated values stay in sync.
    this.format.language();

    const facts: BookFact[] = [];

    if (book.publisher) {
      facts.push({ label: this.label('book.publisher'), value: book.publisher });
    }

    if (book.publishedYear) {
      facts.push({
        label: this.label('book.year'),
        value: this.format.formatNumber(book.publishedYear, { useGrouping: false }),
      });
    }

    if (book.pages) {
      facts.push({ label: this.label('book.pages'), value: this.format.formatNumber(book.pages) });
    }

    if (book.language) {
      facts.push({
        label: this.label('book.language'),
        value: this.format.formatLanguageName(book.language),
      });
    }

    if (book.format) {
      facts.push({
        label: this.label('book.format'),
        value: this.label(`format.${book.format}`),
      });
    }

    const isbn = book.isbn13 ?? book.isbn10;

    if (isbn) {
      facts.push({ label: this.label('book.isbn'), value: isbn });
    }

    if (book.genres.length > 0) {
      const genres = book.genres
        .map((genre) => this.label(`genre.${genre}`))
        .sort((a, b) => this.format.compareText(a, b));

      facts.push({ label: this.label('book.genres'), value: genres.join(', ') });
    }

    if (book.price !== undefined) {
      facts.push({
        label: this.label('book.price'),
        value: this.format.formatCurrency(book.price),
      });
    }

    return facts;
  });

  readonly editingNotes = signal(false);
  readonly notesDraft = signal('');
  readonly noteSaving = signal(false);
  readonly noteSaved = signal(false);
  readonly noteError = signal(false);
  readonly actionError = signal(false);
  readonly coverSaving = signal(false);
  readonly coverSaved = signal(false);
  readonly coverError = signal(false);
  readonly loanSaving = signal(false);
  readonly loanError = signal(false);

  chooseCover(): void {
    this.coverInput()?.nativeElement.click();
  }

  onCoverSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';

    if (file) {
      void this.saveCover(file);
    }
  }

  async restoreCover(): Promise<void> {
    const book = this.book();

    if (!book || this.coverSaving()) {
      return;
    }

    this.coverSaving.set(true);
    this.coverError.set(false);
    this.coverSaved.set(false);

    try {
      await this.repository.deleteCover(book.id);
      this.covers.invalidate(book.id);
      await this.repository.patchBook(book.id, restoredCoverPatch(book));
      this.coverSaved.set(true);
    } catch {
      this.coverError.set(true);
    } finally {
      this.coverSaving.set(false);
    }
  }

  openLoan(): void {
    this.loanError.set(false);
    this.loanDialog().open();
  }

  openProgress(): void {
    const book = this.book();

    if (book) {
      this.progressDialog().open(book);
    }
  }

  async returnLoan(): Promise<void> {
    const loan = this.activeLoan();

    if (!loan || this.loanSaving()) {
      return;
    }

    this.loanSaving.set(true);
    this.loanError.set(false);

    try {
      await this.repository.saveLoan(markLoanReturned(loan, localToday()));
    } catch {
      this.loanError.set(true);
    } finally {
      this.loanSaving.set(false);
    }
  }

  setStatus(event: Event): void {
    const book = this.book();
    const status = (event.target as HTMLSelectElement).value as ReadingStatus;

    if (!book || !this.statusOptions.includes(status)) {
      return;
    }

    void this.patch(applyReadingStatus(book, status, localToday()));
  }

  setDate(field: 'startedAt' | 'finishedAt', event: Event): void {
    const value = (event.target as HTMLInputElement).value;

    void this.patch(
      field === 'startedAt'
        ? { startedAt: value || undefined }
        : { finishedAt: value || undefined },
    );
  }

  setRating(value: number | null): void {
    const book = this.book();

    if (!book) {
      return;
    }

    const rating = value === null ? undefined : toggleRating(book.rating, value);
    void this.patch({ rating });
  }

  toggleFavorite(): void {
    const book = this.book();

    if (!book) {
      return;
    }

    void this.patch({ shelfIds: toggleShelfId(book.shelfIds, FAVORITES_SHELF_ID) });
  }

  toggleShelf({ id, checked }: ShelfToggle): void {
    const book = this.book();

    if (!book) {
      return;
    }

    const isOnShelf = book.shelfIds.includes(id);

    if (isOnShelf === checked) {
      return;
    }

    void this.patch({ shelfIds: toggleShelfId(book.shelfIds, id) });
  }

  startNotes(): void {
    this.notesDraft.set(this.book()?.notes ?? '');
    this.editingNotes.set(true);
    this.noteSaved.set(false);
    this.noteError.set(false);
  }

  setNotesDraft(event: Event): void {
    this.notesDraft.set((event.target as HTMLTextAreaElement).value);
  }

  cancelNotes(): void {
    this.editingNotes.set(false);
    this.noteError.set(false);
  }

  async saveNote(): Promise<void> {
    const book = this.book();

    if (!book || this.noteSaving()) {
      return;
    }

    this.noteSaving.set(true);
    this.noteError.set(false);
    this.actionError.set(false);

    try {
      await this.repository.patchBook(book.id, { notes: normalizeNote(this.notesDraft()) });
      this.editingNotes.set(false);
      this.noteSaved.set(true);
    } catch {
      this.noteError.set(true);
    } finally {
      this.noteSaving.set(false);
    }
  }

  retryInitialization(): void {
    void this.repository.init().catch(() => undefined);
  }

  private label(key: string): string {
    return this.transloco.translate(key);
  }

  private shelfName(shelf: Shelf): string {
    return shelf.kind === 'favorites' ? this.label('shelf.favorites') : (shelf.name ?? '');
  }

  private async saveCover(file: File): Promise<void> {
    const book = this.book();

    if (!book || this.coverSaving()) {
      return;
    }

    this.coverSaving.set(true);
    this.coverError.set(false);
    this.coverSaved.set(false);

    try {
      const blob = await this.image.prepareCover(file);
      await this.repository.saveCover(book.id, blob);
      this.covers.invalidate(book.id);
      await this.repository.patchBook(book.id, customCoverPatch(book));
      this.coverSaved.set(true);
    } catch {
      this.coverError.set(true);
    } finally {
      this.coverSaving.set(false);
    }
  }

  private async patch(changes: Partial<Book>): Promise<void> {
    const book = this.book();

    if (!book) {
      return;
    }

    this.actionError.set(false);

    try {
      await this.repository.patchBook(book.id, changes);
    } catch {
      this.actionError.set(true);
    }
  }
}
