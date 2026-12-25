import type { Book, Loan } from '../models';
import {
  activeLoanFor,
  booksCurrentlyReading,
  booksForReview,
  booksInShelf,
  type BookFilters,
  countByStatus,
  filterBooks,
  findBooksByIsbn,
  isBookFormat,
  isBookLent,
  isBookSort,
  isLoanOverdue,
  isStatusFilter,
  normalizeText,
  searchBooks,
  sortBooks,
} from './book-query';

function createBook(overrides: Partial<Book> = {}): Book {
  return {
    id: 'book-1',
    title: 'Cien años de soledad',
    authors: ['Gabriel García Márquez'],
    isbn13: '9788497592208',
    cover: { kind: 'none' },
    ownership: 'owned',
    readingStatus: 'read',
    shelfIds: ['favorites'],
    tags: [],
    genres: [],
    source: 'manual',
    addedAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function emptyFilters(): BookFilters {
  return {
    status: 'all',
    query: '',
    genres: [],
    formats: [],
    languages: [],
  };
}

describe('book-query', () => {
  it('normalizes accents, case and extra spaces', () => {
    expect(normalizeText('  García  Márquez ')).toBe('garcia marquez');
  });

  it('searches by title and author without accents or case', () => {
    const books = [createBook()];

    expect(searchBooks(books, 'cien anos')).toHaveLength(1);
    expect(searchBooks(books, 'GARCIA')).toHaveLength(1);
    expect(searchBooks(books, 'borges')).toHaveLength(0);
  });

  it('searches by ISBN ignoring hyphens', () => {
    const books = [createBook()];

    expect(searchBooks(books, '978-84-9759-220-8')).toHaveLength(1);
    expect(searchBooks(books, '9788497592208')).toHaveLength(1);
  });

  it('finds books by normalized ISBN-13', () => {
    const books = [
      createBook({ id: 'first' }),
      createBook({ id: 'second', isbn13: '9780306406157' }),
      createBook({ id: 'no-isbn', isbn13: undefined }),
    ];

    expect(findBooksByIsbn(books, '9788497592208').map((book) => book.id)).toEqual(['first']);
    expect(findBooksByIsbn(books, '9780000000000')).toEqual([]);
  });

  it('collects the books that are pending completion', () => {
    const books = [
      createBook({ id: 'complete' }),
      createBook({ id: 'incomplete', review: 'incomplete' }),
      createBook({ id: 'pending', review: 'pending-lookup' }),
    ];

    expect(booksForReview(books).map((book) => book.id)).toEqual(['incomplete', 'pending']);
  });

  it('filters by reading status', () => {
    const books = [
      createBook({ id: 'read', readingStatus: 'read' }),
      createBook({ id: 'reading', readingStatus: 'reading' }),
    ];

    const result = filterBooks(books, { ...emptyFilters(), status: 'reading' });

    expect(result.map((book) => book.id)).toEqual(['reading']);
  });

  it('filters by genre, format and language', () => {
    const books = [
      createBook({
        id: 'match',
        genres: ['classic'],
        format: 'paperback',
        language: 'es',
      }),
      createBook({
        id: 'other',
        genres: ['history'],
        format: 'ebook',
        language: 'en',
      }),
    ];

    const result = filterBooks(books, {
      ...emptyFilters(),
      genres: ['classic'],
      formats: ['paperback'],
      languages: ['es'],
    });

    expect(result.map((book) => book.id)).toEqual(['match']);
  });

  it('matches a book when it has any of the selected genres', () => {
    const books = [
      createBook({ id: 'both', genres: ['mystery', 'historical'] }),
      createBook({ id: 'one', genres: ['mystery'] }),
      createBook({ id: 'none', genres: ['poetry'] }),
    ];

    const result = filterBooks(books, {
      ...emptyFilters(),
      genres: ['historical', 'classic'],
    });

    expect(result.map((book) => book.id)).toEqual(['both']);
  });

  it('only includes owned books', () => {
    const books = [
      createBook({ id: 'owned' }),
      createBook({ id: 'wishlist', ownership: 'wishlist' }),
    ];

    expect(filterBooks(books, emptyFilters()).map((book) => book.id)).toEqual(['owned']);
  });

  it('sorts by recent, title, author, rating and year', () => {
    const books = [
      createBook({
        id: 'old',
        title: 'Zorro',
        authors: ['Ana'],
        rating: 3,
        publishedYear: 1990,
        addedAt: '2023-01-01T00:00:00.000Z',
      }),
      createBook({
        id: 'new',
        title: 'Árbol',
        authors: ['Zoe'],
        rating: 5,
        publishedYear: 2020,
        addedAt: '2024-01-01T00:00:00.000Z',
      }),
    ];

    expect(sortBooks(books, 'recent', 'es').map((book) => book.id)).toEqual(['new', 'old']);
    expect(sortBooks(books, 'title', 'es').map((book) => book.id)).toEqual(['new', 'old']);
    expect(sortBooks(books, 'author', 'es').map((book) => book.id)).toEqual(['old', 'new']);
    expect(sortBooks(books, 'rating', 'es').map((book) => book.id)).toEqual(['new', 'old']);
    expect(sortBooks(books, 'publishedYear', 'es').map((book) => book.id)).toEqual(['new', 'old']);
  });

  it('sorts by pages with the longest first by default', () => {
    const books = [
      createBook({ id: 'short', pages: 120 }),
      createBook({ id: 'long', pages: 880 }),
      createBook({ id: 'mid', pages: 400 }),
    ];

    expect(sortBooks(books, 'pages', 'es').map((book) => book.id)).toEqual([
      'long',
      'mid',
      'short',
    ]);
  });

  it('inverts the direction of every criterion when asked', () => {
    const books = [
      createBook({
        id: 'old',
        title: 'Zorro',
        authors: ['Ana'],
        rating: 3,
        publishedYear: 1990,
        pages: 100,
        addedAt: '2023-01-01T00:00:00.000Z',
      }),
      createBook({
        id: 'new',
        title: 'Árbol',
        authors: ['Zoe'],
        rating: 5,
        publishedYear: 2020,
        pages: 900,
        addedAt: '2024-01-01T00:00:00.000Z',
      }),
    ];

    expect(sortBooks(books, 'recent', 'es', 'asc').map((book) => book.id)).toEqual(['old', 'new']);
    expect(sortBooks(books, 'title', 'es', 'desc').map((book) => book.id)).toEqual(['old', 'new']);
    expect(sortBooks(books, 'author', 'es', 'desc').map((book) => book.id)).toEqual(['new', 'old']);
    expect(sortBooks(books, 'rating', 'es', 'asc').map((book) => book.id)).toEqual(['old', 'new']);
    expect(sortBooks(books, 'publishedYear', 'es', 'asc').map((book) => book.id)).toEqual([
      'old',
      'new',
    ]);
    expect(sortBooks(books, 'pages', 'es', 'asc').map((book) => book.id)).toEqual(['old', 'new']);
  });

  it('keeps books without pages last when sorting by pages in both directions', () => {
    const books = [
      createBook({ id: 'unknown', title: 'Aaa' }),
      createBook({ id: 'zero', title: 'Aab', pages: 0 }),
      createBook({ id: 'short', title: 'Bbb', pages: 120 }),
      createBook({ id: 'long', title: 'Ccc', pages: 880 }),
    ];

    expect(sortBooks(books, 'pages', 'es', 'desc').map((book) => book.id)).toEqual([
      'long',
      'short',
      'unknown',
      'zero',
    ]);
    expect(sortBooks(books, 'pages', 'es', 'asc').map((book) => book.id)).toEqual([
      'short',
      'long',
      'unknown',
      'zero',
    ]);
  });

  it('keeps the title tiebreak A-Z when the direction is inverted', () => {
    const books = [
      createBook({ id: 'z', title: 'Zorro', rating: 5 }),
      createBook({ id: 'a', title: 'Árbol', rating: 5 }),
    ];

    expect(sortBooks(books, 'rating', 'es', 'asc').map((book) => book.id)).toEqual(['a', 'z']);
    expect(sortBooks(books, 'rating', 'es', 'desc').map((book) => book.id)).toEqual(['a', 'z']);
  });

  it('counts books by status', () => {
    const books = [
      createBook({ readingStatus: 'read' }),
      createBook({ readingStatus: 'read' }),
      createBook({ readingStatus: 'reading' }),
      createBook({ readingStatus: 'pending' }),
      createBook({ readingStatus: 'abandoned' }),
    ];

    expect(countByStatus(books)).toEqual({
      all: 5,
      read: 2,
      reading: 1,
      pending: 1,
      abandoned: 1,
    });
  });

  it('filters books in a shelf', () => {
    const books = [
      createBook({ id: 'in', shelfIds: ['favorites', 'classics'] }),
      createBook({ id: 'out', shelfIds: ['classics'] }),
    ];

    expect(booksInShelf(books, 'favorites').map((book) => book.id)).toEqual(['in']);
  });

  it('detects active lent loans only', () => {
    const book = createBook();
    const loans: Loan[] = [
      {
        id: 'returned',
        bookId: book.id,
        direction: 'lent',
        person: 'Marta',
        since: '2024-01-01',
        returnedAt: '2024-02-01',
      },
      {
        id: 'borrowed',
        bookId: book.id,
        direction: 'borrowed',
        person: 'Diego',
        since: '2024-03-01',
      },
      {
        id: 'active',
        bookId: book.id,
        direction: 'lent',
        person: 'Lucía',
        since: '2024-04-01',
        due: '2024-05-01',
      },
    ];

    expect(activeLoanFor(book, loans)?.id).toBe('active');
    expect(isBookLent(book, loans)).toBe(true);
    expect(isBookLent(book, loans.slice(0, 2))).toBe(false);
  });

  it('marks a lent loan as overdue after its due date', () => {
    const loan: Loan = {
      id: 'loan',
      bookId: 'book-1',
      direction: 'lent',
      person: 'Marta',
      since: '2024-01-01',
      due: '2024-02-01',
    };

    expect(isLoanOverdue(loan, '2024-02-02')).toBe(true);
    expect(isLoanOverdue(loan, '2024-02-01')).toBe(false);
    expect(isLoanOverdue({ ...loan, returnedAt: '2024-02-02' }, '2024-03-01')).toBe(false);
  });

  it('lists only owned books being read, most recently touched first', () => {
    const older = createBook({
      id: 'older',
      readingStatus: 'reading',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    const newer = createBook({
      id: 'newer',
      readingStatus: 'reading',
      updatedAt: '2026-06-01T00:00:00.000Z',
    });
    const read = createBook({ id: 'read', readingStatus: 'read' });
    const wished = createBook({
      id: 'wished',
      readingStatus: 'reading',
      ownership: 'wishlist',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });

    expect(booksCurrentlyReading([older, read, wished, newer]).map((book) => book.id)).toEqual([
      'newer',
      'older',
    ]);
  });

  it('validates query values', () => {
    expect(isStatusFilter('reading')).toBe(true);
    expect(isStatusFilter('unknown')).toBe(false);
    expect(isBookSort('title')).toBe(true);
    expect(isBookSort('unknown')).toBe(false);
    expect(isBookFormat('paperback')).toBe(true);
    expect(isBookFormat('unknown')).toBe(false);
  });
});
