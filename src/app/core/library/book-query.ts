import type { Book, BookFormat, GenreRef, Loan, ReadingStatus } from '../models';

export type StatusFilter = ReadingStatus | 'all';
export type BookSort = 'recent' | 'title' | 'author' | 'rating' | 'publishedYear';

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
];

export const BOOK_FORMATS: readonly BookFormat[] = ['hardcover', 'paperback', 'pocket', 'ebook'];

export function isStatusFilter(value: string | null | undefined): value is StatusFilter {
  return STATUS_FILTERS.includes(value as StatusFilter);
}

export function isBookSort(value: string | null | undefined): value is BookSort {
  return BOOK_SORTS.includes(value as BookSort);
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

export function genreValue(genre: GenreRef | undefined): string {
  if (!genre) {
    return '';
  }

  return genre.kind === 'key' ? genre.key : `custom:${genre.text}`;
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

export function filterBooks(books: readonly Book[], filters: BookFilters): Book[] {
  const status = filters.status;
  const genres = new Set(filters.genres);
  const formats = new Set(filters.formats);
  const languages = new Set(filters.languages);

  return searchBooks(
    books.filter((book) => book.ownership === 'owned'),
    filters.query,
  ).filter((book) => {
    if (status !== 'all' && book.readingStatus !== status) {
      return false;
    }

    if (genres.size > 0 && !genres.has(genreValue(book.genre))) {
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

export function sortBooks(books: readonly Book[], sort: BookSort, locale: string): Book[] {
  const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true });
  const byTitle = (a: Book, b: Book): number => collator.compare(a.title, b.title);
  const sorted = [...books];

  switch (sort) {
    case 'title':
      return sorted.sort(byTitle);
    case 'author':
      return sorted.sort(
        (a, b) => collator.compare(a.authors[0] ?? '', b.authors[0] ?? '') || byTitle(a, b),
      );
    case 'rating':
      return sorted.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || byTitle(a, b));
    case 'publishedYear':
      return sorted.sort(
        (a, b) => (b.publishedYear ?? 0) - (a.publishedYear ?? 0) || byTitle(a, b),
      );
    case 'recent':
      return sorted.sort((a, b) => b.addedAt.localeCompare(a.addedAt) || byTitle(a, b));
  }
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

export function activeLoanFor(book: Book, loans: readonly Loan[]): Loan | undefined {
  return loans.find(
    (loan) => loan.bookId === book.id && loan.direction === 'lent' && !loan.returnedAt,
  );
}

export function isBookLent(book: Book, loans: readonly Loan[]): boolean {
  return activeLoanFor(book, loans) !== undefined;
}

export function isLoanOverdue(loan: Loan, today: string): boolean {
  return loan.direction === 'lent' && !loan.returnedAt && !!loan.due && loan.due < today;
}
