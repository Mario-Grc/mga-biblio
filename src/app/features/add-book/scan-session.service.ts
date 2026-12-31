import { computed, DestroyRef, inject, Service, signal } from '@angular/core';
import { findBooksByIsbn } from '../../core/library/book-query';
import {
  bookFromScanLookup,
  rowStatusForOutcome,
  scanSessionCounts,
  type ScanSessionRowStatus,
} from '../../core/library/scan-session';
import type { IsbnLookup } from '../../core/metadata/metadata';
import { MetadataService } from '../../core/metadata/metadata.service';
import type { Book, Ownership } from '../../core/models';
import { LibraryRepository } from '../../core/repositories/library.repository';

export interface ScanSessionRow {
  key: string;
  isbn: string;
  status: ScanSessionRowStatus;
  book: Book;
}

/**
 * Continuous scanning session (ADD-07 to ADD-09), owned by the add-book modal
 * rather than the scan panel so the session survives tab switches and the
 * review step. Provided per AddBook instance; the scan panel drives it while
 * it is mounted and pauses the queue when it is not.
 */
@Service({ autoProvided: false })
export class ScanSessionService {
  private readonly repository = inject(LibraryRepository);
  private readonly metadata = inject(MetadataService);

  readonly continuous = signal(false);
  readonly rows = signal<readonly ScanSessionRow[]>([]);
  readonly counts = computed(() => scanSessionCounts(this.rows().map((row) => row.status)));
  readonly canUndo = computed(() => this.rows().some((row) => row.status !== 'duplicate'));
  readonly sessionErrorKey = signal<string | null>(null);
  readonly addingCopyKeys = signal<readonly string[]>([]);

  constructor() {
    // The service is scoped to the add-book modal: closing it cancels queued
    // and in-flight work so nothing is created after the modal is gone.
    inject(DestroyRef).onDestroy(() => {
      this.sessionGeneration += 1;
      this.scanQueue.length = 0;
      this.panelActive = false;
    });
  }

  private readonly scanQueue: { isbn: string; ownership: Ownership }[] = [];
  private processingQueue = false;
  private panelActive = false;
  private sessionGeneration = 0;
  private rowSequence = 0;

  setContinuous(enabled: boolean): void {
    this.continuous.set(enabled);

    if (!enabled) {
      // Discard queued ISBNs and any lookup still in flight: bumping the
      // generation makes processContinuous drop its result before creating.
      this.sessionGeneration += 1;
      this.scanQueue.length = 0;
    }
  }

  setPanelActive(active: boolean): void {
    this.panelActive = active;

    if (active) {
      void this.processQueue();
    }
  }

  enqueue(isbn: string, ownership: Ownership): void {
    this.scanQueue.push({ isbn, ownership });
    void this.processQueue();
  }

  /** Refreshes the row snapshot after the book was edited (session edit form). */
  updateRowBook(book: Book): void {
    this.rows.update((rows) =>
      rows.map((row) => {
        if (row.book.id !== book.id) {
          return row;
        }

        return { ...row, book, status: row.status === 'duplicate' ? row.status : statusForBook(book) };
      }),
    );
  }

  /**
   * Re-reads every row book from the repository. Needed after the cover
   * editor changed a book without going through the session form, so rows,
   * counts and summary never show a stale status.
   */
  refreshRows(): void {
    const books = this.repository.books();
    this.rows.update((rows) =>
      rows.map((row) => {
        const book = books.find((item) => item.id === row.book.id);
        return book
          ? { ...row, book, status: row.status === 'duplicate' ? row.status : statusForBook(book) }
          : row;
      }),
    );
  }

  isAddingCopy(key: string): boolean {
    return this.addingCopyKeys().includes(key);
  }

  /** Creates another copy of a duplicate row, replacing it with the real outcome. */
  async addAnotherCopy(row: ScanSessionRow, ownership: Ownership): Promise<void> {
    if (row.status !== 'duplicate' || this.isAddingCopy(row.key)) {
      return;
    }

    const generation = this.sessionGeneration;
    this.addingCopyKeys.update((keys) => [...keys, row.key]);

    try {
      let lookup: IsbnLookup;

      try {
        lookup = await this.metadata.lookupByIsbn(row.isbn);
      } catch {
        lookup = { outcome: 'lookup-failed', metadata: null };
      }

      if (generation !== this.sessionGeneration) {
        return;
      }

      const book = bookFromScanLookup(row.isbn, lookup, ownership);

      try {
        await this.repository.createBook(book);
      } catch {
        this.sessionErrorKey.set('addBook.scanSaveFailed');
        return;
      }

      if (generation !== this.sessionGeneration) {
        await this.repository.deleteBook(book.id).catch(() => undefined);
        return;
      }

      this.sessionErrorKey.set(null);
      this.rows.update((rows) =>
        rows.map((current) =>
          current.key === row.key
            ? { ...current, book, status: rowStatusForOutcome(lookup.outcome) }
            : current,
        ),
      );
    } finally {
      this.addingCopyKeys.update((keys) => keys.filter((key) => key !== row.key));
    }
  }

  async undoLast(): Promise<void> {
    const rows = this.rows();
    let index = -1;

    for (let candidate = rows.length - 1; candidate >= 0; candidate -= 1) {
      if (rows[candidate].status !== 'duplicate') {
        index = candidate;
        break;
      }
    }

    if (index < 0) {
      return;
    }

    const target = rows[index];

    try {
      await this.repository.deleteBook(target.book.id);
      this.sessionErrorKey.set(null);
      this.rows.update((current) =>
        current.filter(
          (row) =>
            row.key !== target.key &&
            !(row.status === 'duplicate' && row.book.id === target.book.id),
        ),
      );
    } catch {
      // Keep the row: the book is unchanged and the session stays honest.
      this.sessionErrorKey.set('addBook.scanUndoFailed');
    }
  }

  private async processQueue(): Promise<void> {
    if (this.processingQueue) {
      return;
    }

    this.processingQueue = true;

    try {
      while (this.scanQueue.length > 0 && this.panelActive) {
        const next = this.scanQueue.shift();

        if (next) {
          await this.processContinuous(next.isbn, next.ownership, this.sessionGeneration);
        }
      }
    } finally {
      this.processingQueue = false;
    }
  }

  private async processContinuous(isbn: string, ownership: Ownership, generation: number): Promise<void> {
    const existing = findBooksByIsbn(this.repository.books(), isbn)[0];

    if (existing) {
      this.appendRow(isbn, 'duplicate', existing);
      return;
    }

    let lookup: IsbnLookup;

    try {
      lookup = await this.metadata.lookupByIsbn(isbn);
    } catch {
      lookup = { outcome: 'lookup-failed', metadata: null };
    }

    if (generation !== this.sessionGeneration) {
      return;
    }

    const book = bookFromScanLookup(isbn, lookup, ownership);

    try {
      await this.repository.createBook(book);
    } catch {
      this.sessionErrorKey.set('addBook.scanSaveFailed');
      return;
    }

    if (generation !== this.sessionGeneration) {
      await this.repository.deleteBook(book.id).catch(() => undefined);
      return;
    }

    this.sessionErrorKey.set(null);
    this.appendRow(isbn, rowStatusForOutcome(lookup.outcome), book);
  }

  private appendRow(isbn: string, status: ScanSessionRowStatus, book: Book): void {
    this.rowSequence += 1;
    const row: ScanSessionRow = { key: `${isbn}-${this.rowSequence}`, isbn, status, book };
    this.rows.update((rows) => [...rows, row]);
  }
}

function statusForBook(book: Book): ScanSessionRowStatus {
  switch (book.review) {
    case undefined:
      return 'added';
    case 'incomplete':
      return 'incomplete';
    case 'not-found':
      return 'not-found';
    case 'pending-lookup':
      return 'pending-lookup';
  }
}
