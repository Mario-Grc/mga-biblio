import {
  Component,
  computed,
  debounced,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { CoverService } from '../../core/covers/cover.service';
import { FormatService } from '../../core/i18n/format.service';
import { LanguageService } from '../../core/i18n/language.service';
import {
  BOOK_FORMATS,
  type BookSort,
  DEFAULT_SORT_DIRECTION,
  type SortDirection,
  type StatusFilter,
  booksCurrentlyReading,
  booksForReview,
  booksInShelf,
  countByStatus,
  filterBooks,
  isBookFormat,
  isBookSort,
  isSortDirection,
  isStatusFilter,
  sortBooks,
} from '../../core/library/book-query';
import { progressPercent } from '../../core/library/book-actions';
import { hasPageCount, mosaicSpan } from '../../core/library/mosaic-size';
import { FormatNumberPipe } from '../../core/i18n/pipes/format-number.pipe';
import { isGenreKey, type GenreKey } from '../../core/metadata/genres';
import type { Book, BookFormat } from '../../core/models';
import { LibraryViewService } from '../../core/preferences/library-view.service';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { Cover } from '../../shared/cover/cover';
import { EmptyState } from '../../shared/empty-state/empty-state';
import { Icon } from '../../shared/icon/icon';
import { ProgressBar } from '../../shared/progress-bar/progress-bar';
import { ProgressDialog } from '../../shared/progress-dialog/progress-dialog';
import { Stars } from '../../shared/stars/stars';
import { LibraryToolbar } from './library-toolbar/library-toolbar';
import { StatusTabs } from './status-tabs/status-tabs';

const PAGE_SIZE = 48;

type QueryChanges = {
  q?: string | null;
  status?: StatusFilter | null;
  sort?: BookSort | null;
  dir?: SortDirection;
  genre?: string[] | null;
  format?: BookFormat[] | null;
  language?: string[] | null;
  review?: string | null;
};

@Component({
  imports: [
    Cover,
    EmptyState,
    FormatNumberPipe,
    Icon,
    LibraryToolbar,
    ProgressBar,
    ProgressDialog,
    RouterLink,
    Stars,
    StatusTabs,
    TranslocoPipe,
  ],
  selector: 'app-library',
  styleUrl: './library.scss',
  templateUrl: './library.html',
})
export class Library {
  readonly id = input<string>();

  private readonly repository = inject(LibraryRepository);
  private readonly covers = inject(CoverService);
  private readonly loadMoreSentinel = viewChild<ElementRef<HTMLElement>>('loadMoreSentinel');
  private readonly progressDialog = viewChild(ProgressDialog);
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
  // No `dir` in the URL means the criterion's natural direction.
  readonly sortDirection = computed<SortDirection>(() => {
    const value = this.queryParams().get('dir');
    return isSortDirection(value) ? value : DEFAULT_SORT_DIRECTION[this.sort()];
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
      this.sortDirection(),
    ),
  );
  readonly displayedBooks = computed(() => {
    const books = this.filteredBooks();

    if (this.view.mode() !== 'mosaic' || !this.view.hideUnknownPages()) {
      return books;
    }

    return books.filter((book) => hasPageCount(book.pages));
  });
  private readonly filterKey = computed(() =>
    [
      this.id() ?? '',
      this.status(),
      this.debouncedQuery.value() ?? '',
      this.genres().join(','),
      this.formats().join(','),
      this.languages().join(','),
      this.sort(),
      this.sortDirection(),
      this.reviewOnly() ? 'review' : '',
      this.view.mode(),
      this.view.hideUnknownPages() ? 'hide-unknown' : '',
    ].join('|'),
  );
  // Rendered in batches so a long library does not mount (and fetch) every
  // cover at once; the batch resets only when the filters change.
  readonly visibleCount = linkedSignal(() => {
    this.filterKey();
    return PAGE_SIZE;
  });
  readonly renderedBooks = computed(() => this.displayedBooks().slice(0, this.visibleCount()));
  readonly hasMore = computed(() => this.visibleCount() < this.displayedBooks().length);
  readonly mosaicItems = computed(() =>
    this.renderedBooks().map((book) => ({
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
  readonly readingNowItems = computed(() => {
    // Tracks the active language so the progress labels stay in sync.
    this.formatService.language();

    return booksCurrentlyReading(this.ownedBooks()).map((book) => ({
      book,
      progressLabel: this.readingProgressLabel(book),
      percentText:
        book.pages && book.progressPage !== undefined
          ? this.formatService.formatPercent(progressPercent(book.progressPage, book.pages) / 100)
          : null,
    }));
  });
  // "Leyendo ahora" only leads the plain library: no shelf, search, filters,
  // review view or status tab (where the grid already shows the progress).
  readonly showReadingNow = computed(
    () =>
      !this.id() &&
      !this.reviewOnly() &&
      !this.query() &&
      this.activeFilterCount() === 0 &&
      this.status() === 'all' &&
      this.readingNowItems().length > 0,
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
      .map((value) => ({ value, label: this.formatService.formatLanguageName(value) }))
      .sort((a, b) => this.formatService.compareText(a.label, b.label));
  });
  readonly statusTabs = [
    { value: 'all', labelKey: 'status.all' },
    { value: 'read', labelKey: 'status.read' },
    { value: 'reading', labelKey: 'status.reading' },
    { value: 'pending', labelKey: 'status.pending' },
    { value: 'abandoned', labelKey: 'status.abandoned' },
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

    effect(() => {
      const ids = this.renderedBooks()
        .filter((book) => book.cover.kind === 'custom')
        .map((book) => book.id);

      if (ids.length > 0) {
        void this.covers.preload(ids);
      }
    });

    effect(() => {
      const element = this.loadMoreSentinel()?.nativeElement;

      if (!element || typeof IntersectionObserver === 'undefined') {
        return;
      }

      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            this.loadMore();
          }
        },
        { rootMargin: '800px' },
      );

      observer.observe(element);
      return () => observer.disconnect();
    });
  }

  openProgress(book: Book): void {
    this.progressDialog()?.open(book);
  }

  loadMore(): void {
    if (this.hasMore()) {
      this.visibleCount.update((count) => count + PAGE_SIZE);
    }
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

  selectStatus(status: StatusFilter): void {
    this.updateQuery({ status: status === 'all' ? null : status });
  }

  setSort(value: BookSort): void {
    // Changing criterion resets the direction to that criterion's natural one.
    this.updateQuery({
      sort: value === 'recent' ? null : value,
      dir: DEFAULT_SORT_DIRECTION[value],
    });
  }

  toggleSortDirection(): void {
    this.updateQuery({ dir: this.sortDirection() === 'asc' ? 'desc' : 'asc' });
  }

  showAllMosaicBooks(): void {
    this.view.setHideUnknownPages(false);
  }

  toggleGenre(value: GenreKey, checked: boolean): void {
    const next = checked
      ? [...this.genres(), value]
      : this.genres().filter((genre) => genre !== value);

    this.updateQuery({ genre: next.length > 0 ? next : null });
  }

  toggleFormat(value: BookFormat, checked: boolean): void {
    const next = checked
      ? [...this.formats(), value]
      : this.formats().filter((format) => format !== value);

    this.updateQuery({ format: next.length > 0 ? next : null });
  }

  toggleLanguage(value: string, checked: boolean): void {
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

  private readingProgressLabel(book: Book): string {
    if (book.progressPage === undefined) {
      return this.transloco.translate('library.progressNone');
    }

    const page = this.formatService.formatNumber(book.progressPage);

    return book.pages
      ? this.transloco.translate('library.progress', {
          page,
          pages: this.formatService.formatNumber(book.pages),
        })
      : this.transloco.translate('library.progressPageOnly', { page });
  }

  private genreLabel(genre: GenreKey): string {
    return this.transloco.translate(`genre.${genre}`);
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
    const dir = changes.dir !== undefined ? changes.dir : this.sortDirection();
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
        // The natural direction stays out of the URL for cleaner links.
        dir: dir === DEFAULT_SORT_DIRECTION[sort ?? 'recent'] ? null : dir,
        genre: genres && genres.length > 0 ? genres : null,
        format: formats && formats.length > 0 ? formats : null,
        language: languages && languages.length > 0 ? languages : null,
        review,
      },
    });
  }
}
