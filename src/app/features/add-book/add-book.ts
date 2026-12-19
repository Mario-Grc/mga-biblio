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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { CoverImageService } from '../../core/covers/cover-image.service';
import { CoverService } from '../../core/covers/cover.service';
import { isValidIsbn, normalizeIsbn } from '../../core/isbn/isbn';
import {
  bookDraftFromMetadata,
  emptyBookDraft,
  isBookDraftComplete,
  ownershipFromDestination,
  type BookDraft,
} from '../../core/library/book-draft';
import { createBook, newBookFromDraft, parseIsbn } from '../../core/library/book-factory';
import { findBooksByIsbn } from '../../core/library/book-query';
import type { GenreKey } from '../../core/metadata/genres';
import type { Book, BookSource, CoverRef } from '../../core/models';
import type { BookMetadata } from '../../core/metadata/metadata';
import { MetadataService } from '../../core/metadata/metadata.service';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { BookForm, createBookForm } from './book-form/book-form';
import { Cover, type CoverSubject } from '../../shared/cover/cover';
import { Icon } from '../../shared/icon/icon';
import { CoverSlot } from './cover-slot';
import { ScanPanel, type ScanManualRequest } from './scan-panel/scan-panel';
import type { ShelfToggle } from '../../shared/shelf-picker/shelf-picker';

type AddTab = 'scan' | 'search' | 'manual';
type FocusTarget = 'review' | 'search' | 'scan' | 'manual' | 'added';
type ManualLookupOutcome = 'not-found' | 'no-sources' | null;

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
  imports: [BookForm, Cover, Icon, RouterLink, ScanPanel, TranslocoPipe],
  selector: 'app-add-book',
  styleUrl: './add-book.scss',
  templateUrl: './add-book.html',
})
export class AddBook {
  private readonly repository = inject(LibraryRepository);
  private readonly metadata = inject(MetadataService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly covers = inject(CoverService);
  private readonly image = inject(CoverImageService);
  private readonly defaultOwnership = ownershipFromDestination(
    this.route.snapshot.queryParamMap.get('destination'),
  );
  private readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  private readonly panelRef = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly reviewTitleRef = viewChild<ElementRef<HTMLElement>>('reviewTitle');
  private readonly searchInputRef = viewChild<ElementRef<HTMLInputElement>>('searchInput');
  private readonly addedNoticeRef = viewChild<ElementRef<HTMLElement>>('addedNotice');
  private readonly scanTabRef = viewChild<ElementRef<HTMLButtonElement>>('scanTab');
  private readonly manualHeadingRef = viewChild<ElementRef<HTMLElement>>('manualHeading');
  private readonly focusTarget = signal<FocusTarget | null>(null);

  readonly tab = signal<AddTab>('search');
  readonly shelfOptions = this.repository.shelves;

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
  readonly reviewSource = signal<BookSource>('search');
  readonly reviewBackLabel = computed(() =>
    this.reviewSource() === 'scan' ? 'addBook.backToScan' : 'addBook.backToResults',
  );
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

  readonly manualModel = signal<BookDraft>({
    ...emptyBookDraft(),
    ownership: this.defaultOwnership,
  });
  readonly manualForm = createBookForm(this.manualModel, () => this.saveManual());
  readonly manualShelfIds = signal<readonly string[]>([]);
  readonly manualCover = new CoverSlot();
  readonly manualError = signal(false);
  readonly manualLookupOutcome = signal<ManualLookupOutcome>(null);
  readonly manualDuplicates = computed(() => this.duplicatesFor(this.manualModel().isbn));
  readonly manualNotice = computed(() => {
    const duplicate = this.duplicateLabel(this.manualDuplicates());

    if (duplicate) {
      return duplicate;
    }

    switch (this.manualLookupOutcome()) {
      case 'not-found':
        return 'addBook.noResults';
      case 'no-sources':
        return 'addBook.noSources';
      default:
        return null;
    }
  });
  private manualCoverTask: Promise<void> | null = null;
  private savingManual = false;

  readonly added = signal<Book | null>(null);
  readonly addedTarget = computed(() => {
    const book = this.added();

    if (!book) {
      return null;
    }

    const target = this.router.parseUrl(book.ownership === 'wishlist' ? '/wishlist' : '/library');
    target.queryParams = { q: book.isbn13 ?? book.title };
    return target;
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

  setSearchQuery(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement).value);
    this.selectedResult.set(null);
  }

  openReview(metadata: BookMetadata, source: BookSource = 'search'): void {
    const draft = { ...bookDraftFromMetadata(metadata), ownership: this.defaultOwnership };

    this.added.set(null);
    this.reviewSource.set(source);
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
    const fromScan = this.reviewSource() === 'scan';

    this.selectedResult.set(null);
    this.reviewSource.set('search');
    this.reviewModel.set({ ...emptyBookDraft(), ownership: this.defaultOwnership });
    this.reviewForm().reset();
    this.reviewShelfIds.set([]);
    this.reviewCoverTask = null;
    this.reviewCover.clear();
    this.reviewOriginalCover = { kind: 'none' };
    this.reviewError.set(false);
    this.focusTarget.set(fromScan ? 'scan' : 'search');
  }

  toggleReviewShelf({ id, checked }: ShelfToggle): void {
    this.reviewShelfIds.update((ids) => toggleValue(ids, id, checked));
  }

  toggleReviewGenre(key: GenreKey): void {
    this.reviewModel.update((draft) => ({ ...draft, genres: toggleGenre(draft.genres, key) }));
  }

  toggleManualShelf({ id, checked }: ShelfToggle): void {
    this.manualShelfIds.update((ids) => toggleValue(ids, id, checked));
  }

  toggleManualGenre(key: GenreKey): void {
    this.manualModel.update((draft) => ({ ...draft, genres: toggleGenre(draft.genres, key) }));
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

  openManual(): void {
    this.openManualWith(this.searchQuery(), null);
  }

  onScanManual({ isbn, outcome }: ScanManualRequest): void {
    this.openManualWith(isbn, outcome);
  }

  onScanSearch(): void {
    this.selectTab('search');
    this.focusTarget.set('search');
  }

  private openManualWith(value: string, outcome: ManualLookupOutcome): void {
    const isbn = normalizeIsbn(value);
    const prefill: Partial<BookDraft> = isValidIsbn(isbn)
      ? { isbn }
      : value.trim()
        ? { title: value.trim() }
        : {};

    this.added.set(null);
    this.manualLookupOutcome.set(outcome);
    this.manualModel.update((model) => ({ ...model, ...prefill }));
    this.tab.set('manual');
    this.focusTarget.set('manual');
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
        source: this.reviewSource(),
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
      this.covers.invalidate(book.id);
      throw error;
    }

    this.covers.invalidate(book.id);
    return this.repository.books().find((item) => item.id === book.id) ?? book;
  }

  private resetManual(): void {
    this.manualModel.set({ ...emptyBookDraft(), ownership: this.defaultOwnership });
    this.manualForm().reset();
    this.manualShelfIds.set([]);
    this.manualLookupOutcome.set(null);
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
      case 'scan':
        this.scanTabRef()?.nativeElement.focus();
        break;
      case 'manual':
        this.manualHeadingRef()?.nativeElement.focus();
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

function toggleValue(ids: readonly string[], value: string, checked: boolean): string[] {
  return checked ? [...new Set([...ids, value])] : ids.filter((id) => id !== value);
}

function toggleGenre(genres: readonly GenreKey[], key: GenreKey): GenreKey[] {
  return genres.includes(key) ? genres.filter((genre) => genre !== key) : [...genres, key];
}
