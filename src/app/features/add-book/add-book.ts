import {
  afterNextRender,
  Component,
  computed,
  debounced,
  DestroyRef,
  ElementRef,
  inject,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import {
  FormField,
  form,
  FormRoot,
  min,
  required,
  validate,
  type ReadonlyFieldState,
} from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { CoverImageService } from '../../core/covers/cover-image.service';
import { CoverService } from '../../core/covers/cover.service';
import { isValidIsbn, normalizeIsbn } from '../../core/isbn/isbn';
import {
  createBook,
  newBookFromManual,
  newBookFromMetadata,
  parseIsbn,
} from '../../core/library/book-factory';
import { BOOK_FORMATS, findBooksByIsbn } from '../../core/library/book-query';
import { GENRE_KEYS } from '../../core/metadata/genres';
import type { Book, BookFormat, Ownership, ReadingStatus } from '../../core/models';
import type { BookMetadata } from '../../core/metadata/metadata';
import { MetadataService } from '../../core/metadata/metadata.service';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { Cover, type CoverSubject } from '../../shared/cover/cover';
import { Icon } from '../../shared/icon/icon';
import { ShelfPicker, type ShelfToggle } from './shelf-picker/shelf-picker';

type AddTab = 'scan' | 'search' | 'manual';

interface ManualBookModel {
  title: string;
  authors: string;
  isbn: string;
  publisher: string;
  publishedYear: number | null;
  pages: number | null;
  language: string;
  format: BookFormat | '';
  genre: string;
  genreCustom: string;
  location: string;
  synopsis: string;
  ownership: Ownership;
  readingStatus: ReadingStatus;
}

interface SearchResultView {
  key: string;
  metadata: BookMetadata;
  coverBook: CoverSubject;
  duplicates: Book[];
}

const READING_STATUSES: readonly ReadingStatus[] = ['pending', 'reading', 'read', 'abandoned'];

@Component({
  imports: [Cover, FormField, FormRoot, Icon, RouterLink, ShelfPicker, TranslocoPipe],
  selector: 'app-add-book',
  styleUrl: './add-book.scss',
  templateUrl: './add-book.html',
})
export class AddBook {
  private readonly repository = inject(LibraryRepository);
  private readonly metadata = inject(MetadataService);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly covers = inject(CoverService);
  private readonly image = inject(CoverImageService);
  private readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('dialog');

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
  readonly selectedCoverBook = computed(() => {
    const metadata = this.selectedResult();
    return metadata ? this.previewOf(metadata) : null;
  });
  readonly selectedDuplicates = computed(() => {
    const isbn = this.selectedResult()?.isbn13;
    return isbn ? findBooksByIsbn(this.repository.books(), isbn) : [];
  });
  readonly addOwnership = signal<Ownership>('owned');
  readonly addStatus = signal<ReadingStatus>('pending');
  readonly addShelfIds = signal<readonly string[]>([]);
  readonly adding = signal(false);
  readonly addError = signal(false);

  readonly manualModel = signal<ManualBookModel>(emptyManualModel());
  readonly manualForm = form(
    this.manualModel,
    (path) => {
      required(path.title);
      required(path.authors);
      min(path.publishedYear, 1);
      min(path.pages, 1);
      validate(path.authors, ({ value }) => (value().trim() ? undefined : { kind: 'required' }));
      validate(path.isbn, ({ value }) => {
        const isbn = value().trim();
        return isbn && !isValidIsbn(isbn) ? { kind: 'isbn' } : undefined;
      });
    },
    {
      submission: {
        action: async () => {
          await this.saveManualBook();
          return undefined;
        },
        onInvalid: () => {
          this.manualForm().markAsTouched();
        },
      },
    },
  );
  readonly titleError = computed(() =>
    this.manualForm.title().touched() ? this.fieldError(this.manualForm.title()) : null,
  );
  readonly authorsError = computed(() =>
    this.manualForm.authors().touched() ? this.fieldError(this.manualForm.authors()) : null,
  );
  readonly isbnError = computed(() =>
    this.manualForm.isbn().touched() ? this.fieldError(this.manualForm.isbn()) : null,
  );
  readonly yearError = computed(() =>
    this.manualForm.publishedYear().touched()
      ? this.fieldError(this.manualForm.publishedYear())
      : null,
  );
  readonly pagesError = computed(() =>
    this.manualForm.pages().touched() ? this.fieldError(this.manualForm.pages()) : null,
  );
  readonly manualShelfIds = signal<readonly string[]>([]);
  readonly manualDuplicate = computed(() => {
    const isbn = parseIsbn(this.manualModel().isbn).isbn13;
    return isbn ? findBooksByIsbn(this.repository.books(), isbn) : [];
  });
  readonly savingManual = signal(false);
  readonly manualError = signal(false);

  readonly coverPreview = signal<string | null>(null);
  readonly coverLoading = signal(false);
  readonly coverError = signal(false);
  private readonly coverBlob = signal<Blob | null>(null);
  private coverPreviewUrl: string | null = null;

  readonly added = signal<Book | null>(null);
  readonly addedQuery = computed(() => {
    const book = this.added();
    return book ? { q: book.isbn13 ?? book.title } : {};
  });

  readonly genreKeys = GENRE_KEYS;
  readonly formats = BOOK_FORMATS;
  readonly statuses = READING_STATUSES;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.coverPreviewUrl) {
        URL.revokeObjectURL(this.coverPreviewUrl);
      }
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
    this.addError.set(false);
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

  selectResult(metadata: BookMetadata): void {
    this.selectedResult.set(metadata);
    this.addError.set(false);
  }

  cancelSelection(): void {
    this.selectedResult.set(null);
  }

  toggleAddShelf({ id, checked }: ShelfToggle): void {
    this.addShelfIds.update((ids) => toggleValue(ids, id, checked));
  }

  setAddOwnership(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;

    if (value === 'owned' || value === 'wishlist') {
      this.addOwnership.set(value);
    }
  }

  setAddStatus(event: Event): void {
    const value = (event.target as HTMLSelectElement).value as ReadingStatus;

    if (READING_STATUSES.includes(value)) {
      this.addStatus.set(value);
    }
  }

  toggleManualShelf({ id, checked }: ShelfToggle): void {
    this.manualShelfIds.update((ids) => toggleValue(ids, id, checked));
  }

  async addSelected(): Promise<void> {
    const metadata = this.selectedResult();

    if (!metadata || this.adding()) {
      return;
    }

    this.adding.set(true);
    this.addError.set(false);

    try {
      const book = createBook(
        newBookFromMetadata(metadata, {
          ownership: this.addOwnership(),
          readingStatus: this.addStatus(),
          shelfIds: this.addShelfIds(),
        }),
      );
      await this.repository.createBook(book);
      this.selectedResult.set(null);
      this.added.set(book);
    } catch {
      this.addError.set(true);
    } finally {
      this.adding.set(false);
    }
  }

  openManual(source: 'scan' | 'search' = 'search'): void {
    const value = source === 'scan' ? this.scanIsbn() : this.searchQuery();
    const isbn = normalizeIsbn(value);
    const prefill: Partial<ManualBookModel> = isValidIsbn(isbn)
      ? { isbn }
      : value.trim()
        ? { title: value.trim() }
        : {};

    this.manualModel.update((model) => ({ ...model, ...prefill }));
    this.tab.set('manual');
    this.addError.set(false);
  }

  async onCoverSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) {
      return;
    }

    this.coverLoading.set(true);
    this.coverError.set(false);

    try {
      this.setCover(await this.image.prepareCover(file));
    } catch {
      this.coverError.set(true);
    } finally {
      this.coverLoading.set(false);
      input.value = '';
    }
  }

  clearCover(): void {
    this.setCover(null);
  }

  continueAdding(): void {
    this.added.set(null);
    this.addError.set(false);
  }

  fieldError(state: ReadonlyFieldState<unknown>): string | null {
    const error = state.errors()[0];

    if (!error) {
      return null;
    }

    switch (error.kind) {
      case 'required':
        return 'addBook.errors.required';
      case 'isbn':
        return 'addBook.errors.isbn';
      case 'min':
      case 'max':
        return 'addBook.errors.number';
      default:
        return 'addBook.errors.invalid';
    }
  }

  duplicateLabel(duplicates: readonly Book[]): string | null {
    if (duplicates.some((book) => book.ownership === 'owned')) {
      return 'addBook.alreadyOwned';
    }

    return duplicates.length > 0 ? 'addBook.alreadyWishlist' : null;
  }

  genreLabel(key: string): string {
    return this.transloco.translate(`genre.${key}`);
  }

  private async saveManualBook(): Promise<void> {
    if (this.savingManual()) {
      return;
    }

    this.savingManual.set(true);
    this.manualError.set(false);

    try {
      const book = createBook(
        newBookFromManual({
          ...this.manualModel(),
          shelfIds: this.manualShelfIds(),
        }),
      );
      await this.repository.createBook(book);
      const cover = this.coverBlob();

      if (cover) {
        await this.repository.saveCover(book.id, cover);
        await this.repository.patchBook(book.id, {
          cover: { kind: 'custom' },
          coverOriginal: { kind: 'none' },
        });
        this.covers.invalidate(book.id);
      }

      this.added.set(book);
      this.manualModel.set(emptyManualModel());
      this.manualShelfIds.set([]);
      this.clearCover();
    } catch {
      this.manualError.set(true);
    } finally {
      this.savingManual.set(false);
    }
  }

  private setCover(blob: Blob | null): void {
    if (this.coverPreviewUrl) {
      URL.revokeObjectURL(this.coverPreviewUrl);
      this.coverPreviewUrl = null;
    }

    this.coverBlob.set(blob);
    this.coverPreview.set(blob ? URL.createObjectURL(blob) : null);
    this.coverPreviewUrl = this.coverPreview();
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

function emptyManualModel(): ManualBookModel {
  return {
    title: '',
    authors: '',
    isbn: '',
    publisher: '',
    publishedYear: null,
    pages: null,
    language: '',
    format: '',
    genre: '',
    genreCustom: '',
    location: '',
    synopsis: '',
    ownership: 'owned',
    readingStatus: 'pending',
  };
}

function toggleValue(ids: readonly string[], value: string, checked: boolean): string[] {
  return checked ? [...new Set([...ids, value])] : ids.filter((id) => id !== value);
}
