import {
  afterNextRender,
  afterRenderEffect,
  Component,
  computed,
  debounced,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  resource,
  signal,
  viewChild,
  type WritableSignal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { CoverImageService } from '../../core/covers/cover-image.service';
import { CoverService } from '../../core/covers/cover.service';
import { isValidIsbn, normalizeIsbn } from '../../core/isbn/isbn';
import {
  bookDraftFromMetadata,
  emptyBookDraft,
  isBookDraftComplete,
  type BookDraft,
} from '../../core/library/book-draft';
import { createBook, newBookFromDraft, parseIsbn } from '../../core/library/book-factory';
import { findBooksByIsbn } from '../../core/library/book-query';
import type { Book, BookSource, CoverRef } from '../../core/models';
import type { BookMetadata } from '../../core/metadata/metadata';
import { MetadataService } from '../../core/metadata/metadata.service';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { BookForm, createBookForm } from './book-form/book-form';
import { Cover, type CoverSubject } from '../../shared/cover/cover';
import { Icon } from '../../shared/icon/icon';
import type { ShelfToggle } from './shelf-picker/shelf-picker';

type AddTab = 'scan' | 'search' | 'manual';
type FocusTarget = 'review' | 'search' | 'added';

interface SearchResultView {
  key: string;
  metadata: BookMetadata;
  coverBook: CoverSubject;
  duplicates: Book[];
}

interface PersistOptions {
  shelfIds: readonly string[];
  source: BookSource;
  review?: 'incomplete';
  coverBlob: Blob | null;
  coverOriginal?: CoverRef;
}

@Component({
  imports: [BookForm, Cover, Icon, RouterLink, TranslocoPipe],
  selector: 'app-add-book',
  styleUrl: './add-book.scss',
  templateUrl: './add-book.html',
})
export class AddBook {
  private readonly repository = inject(LibraryRepository);
  private readonly metadata = inject(MetadataService);
  private readonly router = inject(Router);
  private readonly covers = inject(CoverService);
  private readonly image = inject(CoverImageService);
  private readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  private readonly panelRef = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly reviewTitleRef = viewChild<ElementRef<HTMLElement>>('reviewTitle');
  private readonly searchInputRef = viewChild<ElementRef<HTMLInputElement>>('searchInput');
  private readonly addedNoticeRef = viewChild<ElementRef<HTMLElement>>('addedNotice');
  private readonly focusTarget = signal<FocusTarget | null>(null);

  readonly tab = signal<AddTab>('search');
  readonly shelfOptions = this.repository.shelves;

  readonly scanIsbn = signal('');
  readonly scanError = signal(false);

  readonly searchQuery = signal('');
  private readonly debouncedQuery = debounced(() => this.searchQuery(), 350);
  readonly searchResource = resource({
    params: () => ({ query: this.debouncedQuery.value() ?? '' }),
    loader: ({ params }) => this.metadata.search(params.query),
  });
  readonly sourcesEnabled = computed(() => this.metadata.hasActiveSources());
  readonly isSearching = computed(() => this.searchResource.isLoading());
  readonly searchFailed = computed(() => this.searchResource.value()?.failed ?? false);
  readonly results = computed<SearchResultView[]>(() => {
    const books = this.repository.books();
    const results = this.searchResource.value()?.results ?? [];

    return results.map((metadata, index) => ({
      key: metadata.isbn13 ?? `result-${index}`,
      metadata,
      coverBook: this.previewOf(metadata),
      duplicates: metadata.isbn13 ? findBooksByIsbn(books, metadata.isbn13) : [],
    }));
  });
  readonly noResults = computed(
    () =>
      this.sourcesEnabled() &&
      !this.isSearching() &&
      this.searchQuery().trim().length >= 2 &&
      this.results().length === 0,
  );

  readonly selectedResult = signal<BookMetadata | null>(null);
  readonly reviewing = computed(() => this.selectedResult() !== null);
  readonly reviewModel = signal<BookDraft>(emptyBookDraft());
  readonly reviewForm = createBookForm(this.reviewModel, () => this.saveReview());
  readonly reviewShelfIds = signal<readonly string[]>([]);
  readonly reviewCover = new CoverSlot();
  readonly reviewError = signal(false);
  readonly reviewDuplicates = computed(() => this.duplicatesFor(this.reviewModel().isbn));
  readonly reviewNotice = computed(() => this.duplicateLabel(this.reviewDuplicates()));
  readonly reviewSubmitLabel = computed(() =>
    this.reviewNotice() ? 'addBook.addAnotherCopy' : 'addBook.add',
  );
  readonly reviewSubmitting = computed(() => this.reviewForm().submitting());
  private reviewOriginalCover: CoverRef = { kind: 'none' };
  private reviewCoverTask: Promise<void> | null = null;
  private savingReview = false;

  readonly manualModel = signal<BookDraft>(emptyBookDraft());
  readonly manualForm = createBookForm(this.manualModel, () => this.saveManual());
  readonly manualShelfIds = signal<readonly string[]>([]);
  readonly manualCover = new CoverSlot();
  readonly manualError = signal(false);
  readonly manualDuplicates = computed(() => this.duplicatesFor(this.manualModel().isbn));
  readonly manualNotice = computed(() => this.duplicateLabel(this.manualDuplicates()));
  private manualCoverTask: Promise<void> | null = null;
  private savingManual = false;

  readonly added = signal<Book | null>(null);
  readonly addedQuery = computed(() => {
    const book = this.added();
    return book ? { q: book.isbn13 ?? book.title } : {};
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.manualCover.dispose();
      this.reviewCover.dispose();
    });

    effect(() => {
      this.reviewing();
      const panel = this.panelRef()?.nativeElement;

      if (panel) {
        panel.scrollTop = 0;
      }
    });

    afterRenderEffect({
      write: () => {
        const target = this.focusTarget();

        if (!target) {
          return;
        }

        this.focusTarget.set(null);
        this.focusElement(target);
      },
    });

    afterNextRender(() => {
      const dialog = this.dialogRef()?.nativeElement;

      if (!dialog) {
        return;
      }

      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    });
  }

  selectTab(tab: AddTab): void {
    this.tab.set(tab);
    this.scanError.set(false);
  }

  close(): void {
    const dialog = this.dialogRef()?.nativeElement;

    if (dialog?.open) {
      dialog.close();
      return;
    }

    void this.router.navigate([{ outlets: { modal: null } }]);
  }

  onDialogClosed(): void {
    this.close();
  }

  onBackdrop(event: MouseEvent): void {
    const dialog = this.dialogRef()?.nativeElement;

    if (dialog && event.target === dialog) {
      dialog.close();
    }
  }

  setScanIsbn(event: Event): void {
    this.scanIsbn.set((event.target as HTMLInputElement).value);
    this.scanError.set(false);
  }

  submitScanIsbn(): void {
    const isbn = normalizeIsbn(this.scanIsbn());

    if (!isValidIsbn(isbn)) {
      this.scanError.set(true);
      return;
    }

    if (!this.sourcesEnabled()) {
      this.manualModel.update((model) => ({ ...model, isbn }));
      this.tab.set('manual');
      return;
    }

    this.searchQuery.set(isbn);
    this.tab.set('search');
  }

  setSearchQuery(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement).value);
    this.selectedResult.set(null);
  }

  openReview(metadata: BookMetadata): void {
    const draft = bookDraftFromMetadata(metadata);

    this.added.set(null);
    this.selectedResult.set(metadata);
    this.reviewModel.set(draft);
    this.reviewForm().reset();
    this.reviewShelfIds.set([]);
    this.reviewOriginalCover = draft.cover;
    this.reviewCoverTask = null;
    this.reviewCover.setRemote(draft.cover.kind === 'remote' ? draft.cover.url : null);
    this.reviewError.set(false);
    this.focusTarget.set('review');
  }

  backToResults(): void {
    this.selectedResult.set(null);
    this.reviewModel.set(emptyBookDraft());
    this.reviewForm().reset();
    this.reviewShelfIds.set([]);
    this.reviewCoverTask = null;
    this.reviewCover.clear();
    this.reviewOriginalCover = { kind: 'none' };
    this.reviewError.set(false);
    this.focusTarget.set('search');
  }

  toggleReviewShelf({ id, checked }: ShelfToggle): void {
    this.reviewShelfIds.update((ids) => toggleValue(ids, id, checked));
  }

  toggleManualShelf({ id, checked }: ShelfToggle): void {
    this.manualShelfIds.update((ids) => toggleValue(ids, id, checked));
  }

  onReviewCoverSelected(file: File): void {
    this.reviewCoverTask = this.prepareCover(file, this.reviewCover, this.reviewModel);
  }

  clearReviewCover(): void {
    this.reviewCoverTask = null;
    this.reviewCover.clear();
    this.reviewOriginalCover = { kind: 'none' };
    this.reviewModel.update((draft) => ({ ...draft, cover: { kind: 'none' } }));
  }

  onManualCoverSelected(file: File): void {
    this.manualCoverTask = this.prepareCover(file, this.manualCover, this.manualModel);
  }

  clearManualCover(): void {
    this.manualCoverTask = null;
    this.manualCover.clear();
    this.manualModel.update((draft) => ({ ...draft, cover: { kind: 'none' } }));
  }

  openManual(source: 'scan' | 'search' = 'search'): void {
    const value = source === 'scan' ? this.scanIsbn() : this.searchQuery();
    const isbn = normalizeIsbn(value);
    const prefill: Partial<BookDraft> = isValidIsbn(isbn)
      ? { isbn }
      : value.trim()
        ? { title: value.trim() }
        : {};

    this.added.set(null);
    this.manualModel.update((model) => ({ ...model, ...prefill }));
    this.tab.set('manual');
  }

  continueAdding(): void {
    this.added.set(null);
    this.manualError.set(false);
    this.reviewError.set(false);
  }

  duplicateLabel(duplicates: readonly Book[]): string | null {
    if (duplicates.some((book) => book.ownership === 'owned')) {
      return 'addBook.alreadyOwned';
    }

    return duplicates.length > 0 ? 'addBook.alreadyWishlist' : null;
  }

  private async saveReview(): Promise<void> {
    if (this.savingReview) {
      return;
    }

    this.savingReview = true;
    this.reviewError.set(false);

    try {
      await this.reviewCoverTask;

      const book = await this.persistDraft(this.reviewModel(), {
        shelfIds: this.reviewShelfIds(),
        source: 'search',
        review: isBookDraftComplete(this.reviewModel()) ? undefined : 'incomplete',
        coverBlob: this.reviewCover.blob(),
        coverOriginal: this.reviewOriginalCover,
      });

      this.added.set(book);
      this.backToResults();
      this.focusTarget.set('added');
    } catch {
      this.reviewError.set(true);
    } finally {
      this.savingReview = false;
    }
  }

  private async saveManual(): Promise<void> {
    if (this.savingManual) {
      return;
    }

    this.savingManual = true;
    this.manualError.set(false);

    try {
      await this.manualCoverTask;

      const book = await this.persistDraft(this.manualModel(), {
        shelfIds: this.manualShelfIds(),
        source: 'manual',
        coverBlob: this.manualCover.blob(),
        coverOriginal: { kind: 'none' },
      });

      this.added.set(book);
      this.resetManual();
    } catch {
      this.manualError.set(true);
    } finally {
      this.savingManual = false;
    }
  }

  private async persistDraft(draft: BookDraft, options: PersistOptions): Promise<Book> {
    const book = createBook(
      newBookFromDraft(draft, {
        shelfIds: options.shelfIds,
        source: options.source,
        review: options.review,
      }),
    );
    await this.repository.createBook(book);

    if (!options.coverBlob) {
      return book;
    }

    try {
      await this.repository.saveCover(book.id, options.coverBlob);
      await this.repository.patchBook(book.id, {
        cover: { kind: 'custom' },
        coverOriginal: options.coverOriginal ?? { kind: 'none' },
      });
    } catch (error) {
      await this.repository.deleteBook(book.id).catch(() => undefined);
      throw error;
    }

    this.covers.invalidate(book.id);
    return this.repository.books().find((item) => item.id === book.id) ?? book;
  }

  private resetManual(): void {
    this.manualModel.set(emptyBookDraft());
    this.manualForm().reset();
    this.manualShelfIds.set([]);
    this.manualCoverTask = null;
    this.manualCover.clear();
  }

  private async prepareCover(
    file: File,
    slot: CoverSlot,
    model: WritableSignal<BookDraft>,
  ): Promise<void> {
    const token = slot.begin();

    try {
      const blob = await this.image.prepareCover(file);

      if (!slot.isCurrent(token)) {
        return;
      }

      slot.setBlob(blob);
      model.update((draft) => ({ ...draft, cover: { kind: 'custom' } }));
    } catch {
      slot.fail(token);
    } finally {
      slot.settle(token);
    }
  }

  private focusElement(target: FocusTarget): void {
    switch (target) {
      case 'review':
        this.reviewTitleRef()?.nativeElement.focus();
        break;
      case 'search':
        this.searchInputRef()?.nativeElement.focus();
        break;
      case 'added':
        this.addedNoticeRef()?.nativeElement.focus();
        break;
    }
  }

  private duplicatesFor(value: string): Book[] {
    const isbn = parseIsbn(value).isbn13;
    return isbn ? findBooksByIsbn(this.repository.books(), isbn) : [];
  }

  private previewOf(metadata: BookMetadata): CoverSubject {
    return {
      id: '',
      title: metadata.title,
      authors: metadata.authors,
      cover: metadata.coverUrl ? { kind: 'remote', url: metadata.coverUrl } : { kind: 'none' },
    };
  }
}

class CoverSlot {
  readonly preview = signal<string | null>(null);
  readonly blob = signal<Blob | null>(null);
  readonly loading = signal(false);
  readonly error = signal(false);
  private previewUrl: string | null = null;
  private generation = 0;

  begin(): number {
    this.generation += 1;
    this.loading.set(true);
    this.error.set(false);
    return this.generation;
  }

  isCurrent(token: number): boolean {
    return token === this.generation;
  }

  fail(token: number): void {
    if (this.isCurrent(token)) {
      this.error.set(true);
    }
  }

  settle(token: number): void {
    if (this.isCurrent(token)) {
      this.loading.set(false);
    }
  }

  setBlob(blob: Blob): void {
    this.release();
    this.blob.set(blob);
    this.previewUrl = URL.createObjectURL(blob);
    this.preview.set(this.previewUrl);
  }

  setRemote(url: string | null): void {
    this.invalidate();
    this.release();
    this.blob.set(null);
    this.preview.set(url);
  }

  clear(): void {
    this.invalidate();
    this.release();
    this.blob.set(null);
    this.preview.set(null);
  }

  dispose(): void {
    this.invalidate();
    this.release();
  }

  private invalidate(): void {
    this.generation += 1;
    this.loading.set(false);
    this.error.set(false);
  }

  private release(): void {
    if (this.previewUrl) {
      URL.revokeObjectURL(this.previewUrl);
      this.previewUrl = null;
    }
  }
}

function toggleValue(ids: readonly string[], value: string, checked: boolean): string[] {
  return checked ? [...new Set([...ids, value])] : ids.filter((id) => id !== value);
}
