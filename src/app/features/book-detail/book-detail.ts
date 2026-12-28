import { Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { CoverService } from '../../core/covers/cover.service';
import { FormatService } from '../../core/i18n/format.service';
import {
  applyReadingStatus,
  finishedReadingsOf,
  localToday,
  mergeFinishedReadings,
  normalizeNote,
  progressPercent,
  readingDatesOrdered,
  readingDurationDays,
  startNewReading,
  toggleRating,
  toggleShelf as toggleShelfId,
} from '../../core/library/book-actions';
import { lookupPatch, missingRequiredFields } from '../../core/library/book-lookup';
import { activeLoanFor, isLoanOverdue } from '../../core/library/book-query';
import { canLend, markLoanReturned } from '../../core/library/loan-actions';
import { sortShelves } from '../../core/library/shelf-actions';
import type { IsbnLookup } from '../../core/metadata/metadata';
import { MetadataService } from '../../core/metadata/metadata.service';
import type { Book, FinishedReading, ReadingStatus, RequiredField, Shelf } from '../../core/models';
import { FAVORITES_SHELF_ID } from '../../core/models';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { ConfirmDialog } from '../../shared/confirm-dialog/confirm-dialog';
import { DetailsDismiss } from '../../shared/details-dismiss/details-dismiss';
import { Cover } from '../../shared/cover/cover';
import { EmptyState } from '../../shared/empty-state/empty-state';
import { RepositoryState } from '../../shared/repository-state/repository-state';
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

interface ReadingEntryItem {
  key: string;
  startedAt?: string;
  finishedAt: string;
  /** Index into the derived archived readings, or null for the current reading. */
  archivedIndex: number | null;
  startedText: string | null;
  finishedText: string;
  durationText: string | null;
}

type ConfirmKind = 'reread' | 'delete-reading';

const MISSING_FIELD_KEYS: Record<RequiredField, string> = {
  title: 'book.missingFieldTitle',
  authors: 'book.missingFieldAuthors',
  cover: 'book.missingFieldCover',
};

const LOOKUP_MESSAGE_KEYS = {
  updated: 'book.lookupUpdated',
  noNew: 'book.lookupNoNew',
  notFound: 'book.lookupNotFound',
  failed: 'book.lookupFailed',
  noSources: 'book.lookupNoSources',
  saveError: 'book.saveError',
} as const;

type LookupMessage = keyof typeof LOOKUP_MESSAGE_KEYS;

interface ShelfLink {
  id: string;
  name: string;
  color: string;
}

@Component({
  imports: [
    ConfirmDialog,
    Cover,
    DetailsDismiss,
    EmptyState,
    Icon,
    LoanDialog,
    ProgressBar,
    ProgressDialog,
    RepositoryState,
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
  private readonly metadata = inject(MetadataService);
  private readonly format = inject(FormatService);
  private readonly transloco = inject(TranslocoService);
  private readonly covers = inject(CoverService);
  private readonly coverInput = viewChild<ElementRef<HTMLInputElement>>('coverInput');
  private readonly loanDialog = viewChild.required(LoanDialog);
  private readonly progressDialog = viewChild.required(ProgressDialog);
  private readonly confirmDialog = viewChild.required(ConfirmDialog);
  private readonly actionsMenu = viewChild<ElementRef<HTMLDetailsElement>>('actionsMenu');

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

  readonly showReviewBanner = computed(() => this.book()?.review !== undefined);
  readonly missingFields = computed<RequiredField[]>(() => {
    const book = this.book();
    return book ? missingRequiredFields(book) : [];
  });
  readonly missingFieldsText = computed(() => {
    const fields = this.missingFields();

    if (fields.length === 0) {
      return null;
    }

    this.format.language();
    return fields.map((field) => this.label(MISSING_FIELD_KEYS[field])).join(', ');
  });
  readonly hasIsbn = computed(() => this.isbnOf(this.book()) !== undefined);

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

  readonly readingEntries = computed<ReadingEntryItem[]>(() => {
    const book = this.book();

    if (!book) {
      return [];
    }

    const derived = finishedReadingsOf(book);
    const currentIndex = book.finishedAt
      ? derived.findIndex(
          (reading) =>
            reading.finishedAt === book.finishedAt && reading.startedAt === book.startedAt,
        )
      : -1;

    return derived
      .map((reading, index) => {
        const days = readingDurationDays(reading.startedAt, reading.finishedAt);
        const perDay = days && book.pages ? Math.max(1, Math.round(book.pages / days)) : null;

        return {
          key: `${reading.startedAt ?? ''}|${reading.finishedAt}|${index}`,
          startedAt: reading.startedAt,
          finishedAt: reading.finishedAt,
          archivedIndex:
            index === currentIndex
              ? null
              : index < currentIndex || currentIndex === -1
                ? index
                : index - 1,
          startedText: reading.startedAt
            ? this.transloco.translate('book.readingStarted', {
                date: this.format.formatDate(reading.startedAt),
              })
            : null,
          finishedText: this.transloco.translate('book.readingFinished', {
            date: this.format.formatDate(reading.finishedAt),
          }),
          durationText: days === null ? null : this.durationText(days, perDay),
        };
      })
      .reverse();
  });

  readonly showReadingHistory = computed(() => this.readingEntries().length > 0);

  readonly confirmTitle = computed(() => {
    this.format.language();
    return this.confirmKind() === 'delete-reading'
      ? this.label('book.readingDeleteTitle')
      : this.label('book.rereadTitle');
  });

  readonly confirmMessage = computed(() => {
    this.format.language();
    const book = this.book();

    if (!book) {
      return '';
    }

    if (this.confirmKind() === 'delete-reading') {
      return this.transloco.translate('book.readingDeleteMessage', { title: book.title });
    }

    return this.transloco.translate('book.rereadMessage', {
      title: book.title,
      year: this.format.formatNumber(Number(book.finishedAt?.slice(0, 4) ?? ''), {
        useGrouping: false,
      }),
    });
  });

  readonly confirmLabel = computed(() => {
    this.format.language();
    return this.confirmKind() === 'delete-reading'
      ? this.label('book.readingDeleteConfirm')
      : this.label('book.rereadConfirm');
  });

  readonly bookShelves = computed<ShelfLink[]>(() => {
    const book = this.book();

    if (!book) {
      return [];
    }

    // Tracks the active language so translated shelf names stay in sync.
    this.format.language();

    const selected = new Set(book.shelfIds);

    return sortShelves(this.repository.shelves().filter((shelf) => selected.has(shelf.id))).map(
      (shelf) => ({
        id: shelf.id,
        name: this.shelfName(shelf),
        color: shelf.color,
      }),
    );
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

  readonly datesError = signal(false);
  readonly readingError = signal(false);
  readonly confirmKind = signal<ConfirmKind>('reread');
  readonly deleteReadingIndex = signal<number | null>(null);
  readonly editingReadingIndex = signal<number | null>(null);
  readonly readingDraftStarted = signal('');
  readonly readingDraftFinished = signal('');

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
  readonly lookupSaving = signal(false);
  private readonly lookupResult = signal<{ bookId: string; message: LookupMessage } | null>(null);
  readonly lookupMessage = computed<LookupMessage | null>(() => {
    const result = this.lookupResult();
    return result && result.bookId === this.id() ? result.message : null;
  });
  readonly lookupMessageKey = computed(() => {
    const message = this.lookupMessage();
    return message ? LOOKUP_MESSAGE_KEYS[message] : null;
  });
  readonly lookupMessageIsError = computed(
    () => this.lookupMessage() === 'failed' || this.lookupMessage() === 'saveError',
  );

  async searchMetadata(): Promise<void> {
    const initial = this.book();
    const isbn = this.isbnOf(initial);

    if (!initial || !isbn || this.lookupSaving()) {
      return;
    }

    const bookId = initial.id;
    const report = (message: LookupMessage): void => this.lookupResult.set({ bookId, message });

    this.lookupSaving.set(true);
    this.lookupResult.set(null);

    try {
      let lookup: IsbnLookup;

      try {
        lookup = await this.metadata.lookupByIsbn(isbn);
      } catch {
        report('failed');
        return;
      }

      switch (lookup.outcome) {
        case 'complete':
        case 'incomplete': {
          if (!lookup.metadata) {
            report('notFound');
            return;
          }

          const current = this.book();

          if (!current || current.id !== bookId) {
            return;
          }

          const patch = lookupPatch(current, lookup);

          if (Object.keys(patch).length > 0) {
            try {
              await this.repository.patchBook(current.id, patch);
            } catch {
              report('saveError');
              return;
            }
          }

          report(Object.keys(patch).length > 0 ? 'updated' : 'noNew');
          return;
        }
        case 'not-found':
          report('notFound');
          return;
        case 'no-sources':
          report('noSources');
          return;
        case 'lookup-failed':
          report('failed');
          return;
      }
    } finally {
      this.lookupSaving.set(false);
    }
  }

  closeActionsMenu(): void {
    const menu = this.actionsMenu()?.nativeElement;

    if (!menu) {
      return;
    }

    const hadFocusInside = menu.contains(menu.ownerDocument.activeElement);

    menu.open = false;

    if (hadFocusInside) {
      menu.querySelector('summary')?.focus();
    }
  }

  runLookupFromMenu(): void {
    this.closeActionsMenu();
    void this.searchMetadata();
  }

  runChangeCoverFromMenu(): void {
    this.closeActionsMenu();
    this.chooseCover();
  }

  runRestoreCoverFromMenu(): void {
    this.closeActionsMenu();
    void this.restoreCover();
  }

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
      await this.covers.restoreOriginalCover(book);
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

    this.datesError.set(false);

    // Starting again after a finished reading archives it first (BOOK-21).
    if (status === 'reading' && book.finishedAt) {
      (event.target as HTMLSelectElement).value = book.readingStatus;
      this.confirmKind.set('reread');
      this.confirmDialog().open();
      return;
    }

    void this.patch(applyReadingStatus(book, status, localToday()));
  }

  setDate(field: 'startedAt' | 'finishedAt', event: Event): void {
    const book = this.book();
    const value = (event.target as HTMLInputElement).value || undefined;

    if (!book) {
      return;
    }

    const startedAt = field === 'startedAt' ? value : book.startedAt;
    const finishedAt = field === 'finishedAt' ? value : book.finishedAt;

    if (!readingDatesOrdered(startedAt, finishedAt)) {
      this.datesError.set(true);
      (event.target as HTMLInputElement).value =
        (field === 'startedAt' ? book.startedAt : book.finishedAt) ?? '';
      return;
    }

    this.datesError.set(false);
    void this.patch(field === 'startedAt' ? { startedAt: value } : { finishedAt: value });
  }

  confirmAction(): void {
    const book = this.book();

    if (!book) {
      return;
    }

    if (this.confirmKind() === 'reread') {
      void this.patch(startNewReading(book, localToday()));
      return;
    }

    const index = this.deleteReadingIndex();

    if (index === null) {
      return;
    }

    void this.patch({
      finishedReadings: mergeFinishedReadings(
        undefined,
        this.archivedReadings(book).filter((_, i) => i !== index),
      ),
    });
    this.deleteReadingIndex.set(null);
  }

  startEditReading(entry: ReadingEntryItem): void {
    if (entry.archivedIndex === null) {
      return;
    }

    this.editingReadingIndex.set(entry.archivedIndex);
    this.readingDraftStarted.set(entry.startedAt ?? '');
    this.readingDraftFinished.set(entry.finishedAt);
    this.readingError.set(false);
  }

  cancelEditReading(): void {
    this.editingReadingIndex.set(null);
    this.readingError.set(false);
  }

  setReadingDraft(field: 'startedAt' | 'finishedAt', event: Event): void {
    const value = (event.target as HTMLInputElement).value;

    if (field === 'startedAt') {
      this.readingDraftStarted.set(value);
    } else {
      this.readingDraftFinished.set(value);
    }
  }

  async saveEditReading(): Promise<void> {
    const book = this.book();
    const index = this.editingReadingIndex();
    const startedAt = this.readingDraftStarted() || undefined;
    const finishedAt = this.readingDraftFinished() || undefined;

    if (!book || index === null || !finishedAt) {
      this.readingError.set(true);
      return;
    }

    if (!readingDatesOrdered(startedAt, finishedAt)) {
      this.readingError.set(true);
      return;
    }

    this.readingError.set(false);
    await this.patch({
      finishedReadings: mergeFinishedReadings(
        undefined,
        this.archivedReadings(book).map((reading, i) =>
          i === index ? { startedAt, finishedAt } : reading,
        ),
      ),
    });

    if (!this.actionError()) {
      this.editingReadingIndex.set(null);
    }
  }

  askDeleteReading(index: number): void {
    this.deleteReadingIndex.set(index);
    this.confirmKind.set('delete-reading');
    this.confirmDialog().open();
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

  private label(key: string): string {
    return this.transloco.translate(key);
  }

  /** Archived readings in canonical order, without the current finished reading. */
  private archivedReadings(book: Book): FinishedReading[] {
    const derived = finishedReadingsOf(book);

    if (!book.finishedAt) {
      return derived;
    }

    const currentIndex = derived.findIndex(
      (reading) => reading.finishedAt === book.finishedAt && reading.startedAt === book.startedAt,
    );

    return currentIndex === -1 ? derived : derived.filter((_, i) => i !== currentIndex);
  }

  private durationText(days: number, perDay: number | null): string {
    const dayCount = this.format.formatNumber(days);
    const oneDay = days === 1;
    const dayPages = perDay === null ? null : this.format.formatNumber(perDay);

    if (perDay === null) {
      return this.transloco.translate(
        oneDay ? 'book.readingDurationOne' : 'book.readingDurationMany',
        {
          count: dayCount,
        },
      );
    }

    const key = oneDay
      ? perDay === 1
        ? 'book.readingDurationOneOne'
        : 'book.readingDurationOneMany'
      : perDay === 1
        ? 'book.readingDurationManyOne'
        : 'book.readingDurationManyMany';

    return this.transloco.translate(key, { count: dayCount, perDay: dayPages });
  }

  private isbnOf(book: Book | undefined): string | undefined {
    return book?.isbn13?.trim() || book?.isbn10?.trim() || undefined;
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
      await this.covers.replaceCustomCover(book, file);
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
