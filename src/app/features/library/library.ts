import {
  Component,
  computed,
  debounced,
  effect,
  inject,
  input,
  linkedSignal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { FormatService } from '../../core/i18n/format.service';
import { LanguageService } from '../../core/i18n/language.service';
import {
  BOOK_FORMATS,
  type BookSort,
  type StatusFilter,
  booksForReview,
  booksInShelf,
  countByStatus,
  filterBooks,
  isBookFormat,
  isBookSort,
  isStatusFilter,
  sortBooks,
} from '../../core/library/book-query';
import { hasPageCount, mosaicSpan } from '../../core/library/mosaic-size';
import { FormatNumberPipe } from '../../core/i18n/pipes/format-number.pipe';
import { isGenreKey, type GenreKey } from '../../core/metadata/genres';
import type { Book, BookFormat } from '../../core/models';
import {
  GRID_SIZES,
  type GridSize,
  type LibraryViewMode,
} from '../../core/preferences/library-view';
import { LibraryViewService } from '../../core/preferences/library-view.service';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { Cover } from '../../shared/cover/cover';
import { DetailsDismiss } from '../../shared/details-dismiss/details-dismiss';
import { EmptyState } from '../../shared/empty-state/empty-state';
import { Icon } from '../../shared/icon/icon';
import { ProgressBar } from '../../shared/progress-bar/progress-bar';
import { Stars } from '../../shared/stars/stars';

type QueryChanges = {
  q?: string | null;
  status?: StatusFilter | null;
  sort?: BookSort | null;
  genre?: string[] | null;
  format?: BookFormat[] | null;
  language?: string[] | null;
  review?: string | null;
};

const GRID_SIZE_LABEL_KEYS: Record<GridSize, string> = {
  small: 'library.coverSizeSmall',
  medium: 'library.coverSizeMedium',
  large: 'library.coverSizeLarge',
};

@Component({
  imports: [
    Cover,
    DetailsDismiss,
    EmptyState,
    FormatNumberPipe,
    Icon,
    ProgressBar,
    RouterLink,
    Stars,
    TranslocoPipe,
  ],
  selector: 'app-library',
  styleUrl: './library.scss',
  templateUrl: './library.html',
})
export class Library {
  readonly id = input<string>();

  private readonly repository = inject(LibraryRepository);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly languageService = inject(LanguageService);
  private readonly formatService = inject(FormatService);
  private readonly transloco = inject(TranslocoService);
  readonly view = inject(LibraryViewService);
  private readonly queryParams = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });

  readonly ready = this.repository.ready;
  readonly initializationError = this.repository.initializationError;
  readonly ownedBooks = computed(() =>
    this.repository.books().filter((book) => book.ownership === 'owned'),
  );
  readonly shelf = computed(() => {
    const id = this.id();
    return id ? this.repository.shelves().find((shelf) => shelf.id === id) : undefined;
  });
  readonly shelfBooks = computed(() => {
    const id = this.id();
    return id ? booksInShelf(this.ownedBooks(), id) : this.ownedBooks();
  });
  readonly reviewOnly = computed(() => this.queryParams().get('review') === '1');
  readonly reviewBooks = computed(() => booksForReview(this.ownedBooks()));
  private readonly visibleBooks = computed(() =>
    this.reviewOnly() ? booksForReview(this.shelfBooks()) : this.shelfBooks(),
  );
  readonly query = linkedSignal(() => this.queryParams().get('q') ?? '');
  private readonly debouncedQuery = debounced(() => this.query(), 250);
  readonly status = computed<StatusFilter>(() => {
    const value = this.queryParams().get('status');
    return isStatusFilter(value) ? value : 'all';
  });
  readonly genres = computed(() => this.queryParams().getAll('genre').filter(isGenreKey));
  readonly formats = computed(() => this.queryParams().getAll('format').filter(isBookFormat));
  readonly languages = computed(() => this.queryParams().getAll('language'));
  readonly sort = computed<BookSort>(() => {
    const value = this.queryParams().get('sort');
    return isBookSort(value) ? value : 'recent';
  });
  readonly filters = computed(() => ({
    status: this.status(),
    query: this.debouncedQuery.value() ?? '',
    genres: this.genres(),
    formats: this.formats(),
    languages: this.languages(),
  }));
  readonly filteredBooks = computed(() =>
    sortBooks(
      filterBooks(this.visibleBooks(), this.filters()),
      this.sort(),
      this.languageService.language(),
    ),
  );
  readonly displayedBooks = computed(() => {
    const books = this.filteredBooks();

    if (this.view.mode() !== 'mosaic' || !this.view.hideUnknownPages()) {
      return books;
    }

    return books.filter((book) => hasPageCount(book.pages));
  });
  readonly mosaicItems = computed(() =>
    this.displayedBooks().map((book) => ({
      book,
      span: mosaicSpan(book.pages),
    })),
  );
  readonly hiddenUnknownCount = computed(() => {
    if (this.view.mode() !== 'mosaic') {
      return 0;
    }

    return this.filteredBooks().length - this.displayedBooks().length;
  });
  readonly firstCoverId = computed(
    () => this.displayedBooks().find((book) => book.cover.kind !== 'none')?.id ?? null,
  );
  readonly statusCounts = computed(() =>
    countByStatus(filterBooks(this.visibleBooks(), { ...this.filters(), status: 'all' })),
  );
  readonly activeFilterCount = computed(
    () => this.genres().length + this.formats().length + this.languages().length,
  );
  readonly genreOptions = computed(() => {
    this.formatService.language();
    const present = new Set<GenreKey>();

    for (const book of this.visibleBooks()) {
      for (const genre of book.genres) {
        present.add(genre);
      }
    }

    return [...present]
      .map((genre) => ({ value: genre, label: this.genreLabel(genre) }))
      .sort((a, b) => this.formatService.compareText(a.label, b.label));
  });
  readonly formatOptions = computed(() => {
    const present = new Set(
      this.visibleBooks()
        .map((book) => book.format)
        .filter(isBookFormat),
    );

    return BOOK_FORMATS.filter((format) => present.has(format));
  });
  readonly languageOptions = computed(() => {
    const codes = new Set<string>();

    for (const book of this.visibleBooks()) {
      if (book.language) {
        codes.add(book.language);
      }
    }

    return [...codes]
      .map((value) => ({ value, label: this.languageLabel(value) }))
      .sort((a, b) => this.formatService.compareText(a.label, b.label));
  });
  readonly statusTabs = [
    { value: 'all', labelKey: 'status.all' },
    { value: 'read', labelKey: 'status.read' },
    { value: 'reading', labelKey: 'status.reading' },
    { value: 'pending', labelKey: 'status.pending' },
    { value: 'abandoned', labelKey: 'status.abandoned' },
  ] as const;
  readonly sortOptions = [
    { value: 'recent', labelKey: 'library.sortRecent' },
    { value: 'title', labelKey: 'library.sortTitle' },
    { value: 'author', labelKey: 'library.sortAuthor' },
    { value: 'rating', labelKey: 'library.sortRating' },
    { value: 'publishedYear', labelKey: 'library.sortPublishedYear' },
  ] as const;
  readonly gridSizeOptions = GRID_SIZES.map((value) => ({
    value,
    labelKey: GRID_SIZE_LABEL_KEYS[value],
  }));
  readonly viewModeOptions = [
    { value: 'grid', labelKey: 'library.viewGrid' },
    { value: 'mosaic', labelKey: 'library.viewMosaic' },
  ] as const;
  readonly shelfTitleKey = computed(() => {
    const id = this.id();
    const shelf = this.shelf();

    if (!id) {
      return 'library.title';
    }

    if (!shelf) {
      return 'library.shelfNotFound';
    }

    return shelf.kind === 'favorites' ? 'shelf.favorites' : null;
  });
  readonly shelfTitleText = computed(() => {
    const shelf = this.shelf();
    return shelf && shelf.kind === 'custom' ? (shelf.name ?? '') : '';
  });
  private readonly lentBookIds = computed(() => {
    const ids = new Set<string>();

    for (const loan of this.repository.loans()) {
      if (loan.direction === 'lent' && !loan.returnedAt) {
        ids.add(loan.bookId);
      }
    }

    return ids;
  });

  constructor() {
    effect(() => {
      const debouncedQuery = this.debouncedQuery.value();
      const query = this.query();

      if (debouncedQuery === undefined || debouncedQuery !== query) {
        return;
      }

      const current = this.queryParams().get('q') ?? '';

      if (debouncedQuery !== current) {
        untracked(() => this.updateQuery({ q: debouncedQuery || null }));
      }
    });
  }

  isLent(book: Book): boolean {
    return this.lentBookIds().has(book.id);
  }

  mosaicLabel(book: Book): string {
    const parts = [book.title, book.authors.join(', ')];

    if (hasPageCount(book.pages)) {
      parts.push(this.pageCountLabel(book.pages));
    }

    return parts.join(', ');
  }

  setQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  selectStatus(status: StatusFilter): void {
    this.updateQuery({ status: status === 'all' ? null : status });
  }

  setSort(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (isBookSort(value)) {
      this.updateQuery({ sort: value === 'recent' ? null : value });
    }
  }

  setGridSize(size: GridSize): void {
    this.view.setGridSize(size);
  }

  setCoverOnly(event: Event): void {
    this.view.setCoverOnly((event.target as HTMLInputElement).checked);
  }

  setViewMode(mode: LibraryViewMode): void {
    this.view.setMode(mode);
  }

  setHideUnknownPages(event: Event): void {
    this.view.setHideUnknownPages((event.target as HTMLInputElement).checked);
  }

  showAllMosaicBooks(): void {
    this.view.setHideUnknownPages(false);
  }

  toggleGenre(value: GenreKey, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const next = checked
      ? [...this.genres(), value]
      : this.genres().filter((genre) => genre !== value);

    this.updateQuery({ genre: next.length > 0 ? next : null });
  }

  toggleFormat(value: BookFormat, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const next = checked
      ? [...this.formats(), value]
      : this.formats().filter((format) => format !== value);

    this.updateQuery({ format: next.length > 0 ? next : null });
  }

  toggleLanguage(value: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const next = checked
      ? [...this.languages(), value]
      : this.languages().filter((language) => language !== value);

    this.updateQuery({ language: next.length > 0 ? next : null });
  }

  clearFilters(): void {
    this.updateQuery({ genre: null, format: null, language: null });
  }

  clearAll(): void {
    this.query.set('');
    this.updateQuery({
      q: null,
      status: null,
      genre: null,
      format: null,
      language: null,
      review: null,
    });
  }

  showOnlyReview(): void {
    this.query.set('');
    this.updateQuery({
      q: null,
      status: null,
      genre: null,
      format: null,
      language: null,
      review: '1',
    });
  }

  clearReview(): void {
    this.updateQuery({ review: null });
  }

  retryInitialization(): void {
    void this.repository.init().catch(() => undefined);
  }

  closePanel(details: HTMLDetailsElement): void {
    details.open = false;
  }

  private genreLabel(genre: GenreKey): string {
    return this.transloco.translate(`genre.${genre}`);
  }

  private languageLabel(code: string): string {
    return code === 'es' || code === 'en' ? this.transloco.translate(`language.${code}`) : code;
  }

  private pageCountLabel(pages: number): string {
    return this.transloco.translate(
      pages === 1 ? 'library.mosaicPageOne' : 'library.mosaicPageMany',
      { count: this.formatService.formatNumber(pages) },
    );
  }

  private updateQuery(changes: QueryChanges): void {
    const q = changes.q !== undefined ? changes.q : this.query();
    const status = changes.status !== undefined ? changes.status : this.status();
    const sort = changes.sort !== undefined ? changes.sort : this.sort();
    const genres = changes.genre !== undefined ? changes.genre : this.genres();
    const formats = changes.format !== undefined ? changes.format : this.formats();
    const languages = changes.language !== undefined ? changes.language : this.languages();
    const review = changes.review !== undefined ? changes.review : this.reviewOnly() ? '1' : null;

    void this.router.navigate([], {
      relativeTo: this.route,
      replaceUrl: true,
      queryParams: {
        q: q || null,
        status: status === 'all' ? null : status,
        sort: sort === 'recent' ? null : sort,
        genre: genres && genres.length > 0 ? genres : null,
        format: formats && formats.length > 0 ? formats : null,
        language: languages && languages.length > 0 ? languages : null,
        review,
      },
    });
  }
}
