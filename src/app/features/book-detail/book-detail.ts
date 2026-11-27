import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { FormatService } from '../../core/i18n/format.service';
import {
  applyReadingStatus,
  localToday,
  normalizeNote,
  toggleRating,
  toggleShelf as toggleShelfId,
} from '../../core/library/book-actions';
import type { Book, ReadingStatus, Shelf } from '../../core/models';
import { FAVORITES_SHELF_ID } from '../../core/models';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { Cover } from '../../shared/cover/cover';
import { EmptyState } from '../../shared/empty-state/empty-state';
import { Icon } from '../../shared/icon/icon';
import { ShelfPicker, type ShelfToggle } from '../../shared/shelf-picker/shelf-picker';
import { Stars } from '../../shared/stars/stars';
import { coverCollapseProgress } from './cover-collapse';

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
  imports: [Cover, EmptyState, Icon, RouterLink, ShelfPicker, Stars, TranslocoPipe],
  selector: 'app-book-detail',
  styleUrl: './book-detail.scss',
  templateUrl: './book-detail.html',
})
export class BookDetail {
  readonly id = input.required<string>();

  private readonly repository = inject(LibraryRepository);
  private readonly format = inject(FormatService);
  private readonly transloco = inject(TranslocoService);
  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);

  private frame: number | null = null;

  readonly ready = this.repository.ready;
  readonly initializationError = this.repository.initializationError;
  readonly shelves = this.repository.shelves;
  readonly statusOptions: readonly ReadingStatus[] = ['pending', 'reading', 'read', 'abandoned'];

  readonly book = computed(() => this.repository.books().find((book) => book.id === this.id()));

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
        value:
          book.language === 'es' || book.language === 'en'
            ? this.label(`language.${book.language}`)
            : book.language,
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
        value: this.format.formatCurrency(book.price, 'EUR'),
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

  constructor() {
    afterNextRender(() => this.trackCoverCollapse());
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

  private trackCoverCollapse(): void {
    const win = this.document.defaultView;

    if (!win) {
      return;
    }

    if (win.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
      return;
    }

    const update = (): void => {
      const progress = coverCollapseProgress(win.scrollY);
      this.host.nativeElement.style.setProperty('--cover-progress', String(progress));
    };

    const onScroll = (): void => {
      if (this.frame !== null) {
        return;
      }

      if (typeof win.requestAnimationFrame !== 'function') {
        update();
        return;
      }

      this.frame = win.requestAnimationFrame(() => {
        this.frame = null;
        update();
      });
    };

    win.addEventListener('scroll', onScroll, { passive: true });
    update();

    this.destroyRef.onDestroy(() => {
      win.removeEventListener('scroll', onScroll);

      if (this.frame !== null) {
        win.cancelAnimationFrame?.(this.frame);
      }
    });
  }
}
