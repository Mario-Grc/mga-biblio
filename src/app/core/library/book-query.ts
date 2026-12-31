import type { GenreKey } from '../metadata/genres';
import type { Book, BookFormat, Loan, ReadingStatus } from '../models';
import { hasPageCount } from './mosaic-size';

export type StatusFilter = ReadingStatus | 'all';
export type BookSort = 'recent' | 'title' | 'author' | 'rating' | 'publishedYear' | 'pages';
export type SortDirection = 'asc' | 'desc';

export interface BookFilters {
  status: StatusFilter;
  query: string;
  genres: readonly string[];
  formats: readonly BookFormat[];
  languages: readonly string[];
}

export const STATUS_FILTERS: readonly StatusFilter[] = [
  'all',
  'read',
  'reading',
  'pending',
  'abandoned',
];

export const BOOK_SORTS: readonly BookSort[] = [
  'recent',
  'title',
  'author',
  'rating',
  'publishedYear',
  'pages',
];

export const SORT_DIRECTIONS: readonly SortDirection[] = ['asc', 'desc'];

// Direction each criterion uses when the user has not chosen one. This is
// the historical behaviour, so URLs without `dir` sort exactly as before.
export const DEFAULT_SORT_DIRECTION: Record<BookSort, SortDirection> = {
  recent: 'desc',
  title: 'asc',
  author: 'asc',
  rating: 'desc',
  publishedYear: 'desc',
  pages: 'desc',
};

export const BOOK_FORMATS: readonly BookFormat[] = ['hardcover', 'paperback', 'pocket', 'ebook'];

export function isStatusFilter(value: string | null | undefined): value is StatusFilter {
  return STATUS_FILTERS.includes(value as StatusFilter);
}

export function isBookSort(value: string | null | undefined): value is BookSort {
  return BOOK_SORTS.includes(value as BookSort);
}

export function isSortDirection(value: string | null | undefined): value is SortDirection {
  return SORT_DIRECTIONS.includes(value as SortDirection);
}

export function isBookFormat(value: string | null | undefined): value is BookFormat {
  return BOOK_FORMATS.includes(value as BookFormat);
}

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

export function searchBooks(books: readonly Book[], query: string): Book[] {
  const normalizedQuery = normalizeText(query);

  if (!normalizedQuery) {
    return [...books];
  }

  const terms = normalizedQuery.split(/\s+/).filter(Boolean);
  const queryDigits = query.replace(/\D/g, '');

  return books.filter((book) => {
    const haystack = normalizeText(
      [book.title, ...book.authors, book.isbn13 ?? '', book.isbn10 ?? ''].join(' '),
    );
    const textMatch = terms.every((term) => haystack.includes(term));
    const isbnMatch =
      queryDigits.length >= 3 &&
      [book.isbn13, book.isbn10].some((isbn) => isbn?.replace(/\D/g, '').includes(queryDigits));

    return textMatch || isbnMatch;
  });
}

/**
 * Books that are part of the catalogue: owned ones and the ones someone
 * lent to us (LOAN-07). The wishlist is wishful thinking, not the library.
 */
export function isCatalogBook(book: Book): boolean {
  return book.ownership === 'owned' || book.ownership === 'borrowed';
}

export function filterBooks(books: readonly Book[], filters: BookFilters): Book[] {
  const status = filters.status;
  const genres = new Set(filters.genres);
  const formats = new Set(filters.formats);
  const languages = new Set(filters.languages);

  return searchBooks(
    books.filter(isCatalogBook),
    filters.query,
  ).filter((book) => {
    if (status !== 'all' && book.readingStatus !== status) {
      return false;
    }

    if (genres.size > 0 && !book.genres.some((genre) => genres.has(genre))) {
      return false;
    }

    if (formats.size > 0 && (!book.format || !formats.has(book.format))) {
      return false;
    }

    if (languages.size > 0 && (!book.language || !languages.has(book.language))) {
      return false;
    }

    return true;
  });
}

export function sortBooks(
  books: readonly Book[],
  sort: BookSort,
  locale: string,
  direction: SortDirection = DEFAULT_SORT_DIRECTION[sort],
): Book[] {
  const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true });
  const byTitle = (a: Book, b: Book): number => collator.compare(a.title, b.title);
  const sign = direction === 'desc' ? -1 : 1;

  // Every comparator is written ascending; `direction` only flips its sign.
  // The title tiebreak stays A-Z in both directions so equal books never swap.
  const ascending = (a: Book, b: Book): number => {
    switch (sort) {
      case 'title':
        return byTitle(a, b);
      case 'author':
        return collator.compare(a.authors[0] ?? '', b.authors[0] ?? '');
      case 'rating':
        return (a.rating ?? 0) - (b.rating ?? 0);
      case 'publishedYear':
        return (a.publishedYear ?? 0) - (b.publishedYear ?? 0);
      case 'pages':
        return (a.pages ?? 0) - (b.pages ?? 0);
      case 'recent':
        return a.addedAt.localeCompare(b.addedAt);
    }
  };

  return [...books].sort((a, b) => {
    // Books without a page count always go last, whichever the direction:
    // treating them as 0 would put them first when ascending by pages.
    // `hasPageCount` matches the mosaic: 0 or non-finite counts as missing.
    if (sort === 'pages') {
      const aHas = hasPageCount(a.pages);
      const bHas = hasPageCount(b.pages);
      if (!aHas && !bHas) {
        return byTitle(a, b);
      }
      if (!aHas) {
        return 1;
      }
      if (!bHas) {
        return -1;
      }
    }
    return sign * ascending(a, b) || byTitle(a, b);
  });
}

export function countByStatus(books: readonly Book[]): Record<StatusFilter, number> {
  const counts: Record<StatusFilter, number> = {
    all: books.length,
    read: 0,
    reading: 0,
    pending: 0,
    abandoned: 0,
  };

  for (const book of books) {
    counts[book.readingStatus] += 1;
  }

  return counts;
}

export function booksInShelf(books: readonly Book[], shelfId: string): Book[] {
  return books.filter((book) => book.shelfIds.includes(shelfId));
}

export function booksForReview(books: readonly Book[]): Book[] {
  return books.filter((book) => book.review !== undefined);
}

export function findBooksByIsbn(books: readonly Book[], isbn13: string): Book[] {
  return books.filter((book) => book.isbn13 === isbn13);
}

export function activeLoanForDirection(
  book: Book,
  loans: readonly Loan[],
  direction: Loan['direction'],
): Loan | undefined {
  return loans.find(
    (loan) => loan.bookId === book.id && loan.direction === direction && !loan.returnedAt,
  );
}

export function activeLoanFor(book: Book, loans: readonly Loan[]): Loan | undefined {
  return activeLoanForDirection(book, loans, 'lent');
}

export function isLoanOverdue(loan: Loan, today: string): boolean {
  return !loan.returnedAt && !!loan.due && loan.due < today;
}

/** Genre keys present in the books, deduplicated, in first-appearance order. */
export function presentGenres(books: readonly Book[]): GenreKey[] {
  const present = new Set<GenreKey>();

  for (const book of books) {
    for (const genre of book.genres) {
      present.add(genre);
    }
  }

  return [...present];
}

/** Formats present in the books, in canonical `BOOK_FORMATS` order. */
export function presentFormats(books: readonly Book[]): BookFormat[] {
  const present = new Set(books.map((book) => book.format).filter(isBookFormat));

  return BOOK_FORMATS.filter((format) => present.has(format));
}

/** Language codes present in the books, deduplicated, in first-appearance order. */
export function presentLanguages(books: readonly Book[]): string[] {
  const codes = new Set<string>();

  for (const book of books) {
    if (book.language) {
      codes.add(book.language);
    }
  }

  return [...codes];
}

/** Ids of the books with an active lent loan. */
export function lentBookIds(loans: readonly Loan[]): Set<string> {
  const ids = new Set<string>();

  for (const loan of loans) {
    if (loan.direction === 'lent' && !loan.returnedAt) {
      ids.add(loan.bookId);
    }
  }

  return ids;
}

/** Ids of the books with an active borrowed loan (LOAN-07). */
export function borrowedBookIds(loans: readonly Loan[]): Set<string> {
  const ids = new Set<string>();

  for (const loan of loans) {
    if (loan.direction === 'borrowed' && !loan.returnedAt) {
      ids.add(loan.bookId);
    }
  }

  return ids;
}

/** Multi-value filter selection: appends the value, or removes every occurrence of it. */
export function toggleFilterValue<T>(
  values: readonly T[],
  value: T,
  included: boolean,
): T[] {
  return included ? [...values, value] : values.filter((entry) => entry !== value);
}
