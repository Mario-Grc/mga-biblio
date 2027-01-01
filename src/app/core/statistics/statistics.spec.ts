import type { Book } from '../models';
import {
  averageRatingInYear,
  bookCuriosities,
  decadeDistribution,
  defaultYear,
  finishedReadingsInPeriod,
  formatDistribution,
  genreDistribution,
  languageDistribution,
  parseReadingGoalTarget,
  ratingDistribution,
  readingChallenge,
  readingInYear,
  readingSummary,
  readsByMonth,
  readYears,
  repeatedAuthors,
  yearOptions,
} from './statistics';

function createBook(overrides: Partial<Book> = {}): Book {
  return {
    id: 'book-1',
    title: 'Cien años de soledad',
    authors: ['Gabriel García Márquez'],
    cover: { kind: 'none' },
    ownership: 'owned',
    readingStatus: 'read',
    shelfIds: [],
    tags: [],
    genres: [],
    source: 'manual',
    addedAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('statistics', () => {
  it('returns zeroes for an empty library', () => {
    expect(readingSummary([])).toEqual({ ownedCount: 0, readCount: 0 });
  });

  it('counts catalogue books (owned and borrowed, LOAN-07)', () => {
    const summary = readingSummary([
      createBook({ id: 'read' }),
      createBook({ id: 'reading', readingStatus: 'reading' }),
      createBook({ id: 'pending', readingStatus: 'pending' }),
      createBook({ id: 'abandoned', readingStatus: 'abandoned' }),
      createBook({ id: 'received', ownership: 'borrowed', readingStatus: 'read' }),
      createBook({ id: 'wished', ownership: 'wishlist' }),
    ]);

    expect(summary.ownedCount).toBe(5);
    expect(summary.readCount).toBe(2);
  });

  it('counts finished readings even when the book is being re-read', () => {
    const summary = readingSummary([
      createBook({
        id: 'rereading',
        readingStatus: 'reading',
        startedAt: '2026-01-01',
        finishedAt: '2026-02-01',
        finishedReadings: [{ startedAt: '2024-01-01', finishedAt: '2024-03-01' }],
      }),
      createBook({ id: 'pending', readingStatus: 'pending' }),
    ]);

    expect(summary.readCount).toBe(2);
  });

  it('averages only the ratings of read books finished in the period', () => {
    const books = [
      createBook({ id: 'a', rating: 5, finishedAt: '2026-01-01' }),
      createBook({ id: 'b', rating: 4, finishedAt: '2026-06-01' }),
      createBook({ id: 'c', rating: 1, finishedAt: '2025-01-01' }),
      createBook({ id: 'unrated', finishedAt: '2026-03-01' }),
      // Finished in 2026, now being re-read: its finished reading still counts (SPEC §11).
      createBook({
        id: 'rereading',
        rating: 2,
        readingStatus: 'reading',
        finishedAt: '2026-02-01',
      }),
      createBook({ id: 'wished', rating: 3, ownership: 'wishlist', finishedAt: '2026-04-01' }),
    ];

    expect(averageRatingInYear(books, 2026)).toEqual({ ratedCount: 3, averageRating: 11 / 3 });
    expect(averageRatingInYear(books, 'all')).toEqual({
      ratedCount: 4,
      averageRating: 3,
    });
    expect(averageRatingInYear(books, 2030)).toEqual({ ratedCount: 0, averageRating: null });
  });

  it('lists the years with finished books, most recent first', () => {
    const books = [
      createBook({ id: 'a', finishedAt: '2024-03-02' }),
      createBook({ id: 'b', finishedAt: '2026-01-15' }),
      createBook({ id: 'c', addedAt: '2025-06-01T10:00:00.000Z' }),
      createBook({ id: 'd', finishedAt: '2026-12-01' }),
      // Finished in 2023 and later set back to pending: the reading still counts (SPEC §11).
      createBook({ id: 'reset', readingStatus: 'pending', finishedAt: '2023-01-01' }),
      createBook({ id: 'bad-date', finishedAt: 'not-a-date' }),
    ];

    expect(readYears(books)).toEqual([2026, 2025, 2024, 2023]);
    expect(yearOptions(books, 2026)).toEqual(['all', 2026, 2025, 2024, 2023]);
    expect(yearOptions(books, 2027)).toEqual(['all', 2027, 2026, 2025, 2024, 2023]);
    expect(yearOptions([], 2026)).toEqual(['all', 2026]);
    expect(yearOptions([], 2026, [2024])).toEqual(['all', 2026, 2024]);
  });

  it('resolves the year to show: picked, current with reads, latest with reads, current', () => {
    const books = [
      createBook({ id: 'a', finishedAt: '2024-03-02' }),
      createBook({ id: 'b', finishedAt: '2026-01-15' }),
    ];

    expect(defaultYear(books, null, 2026)).toBe(2026);
    expect(defaultYear(books, 'all', 2026)).toBe('all');
    expect(defaultYear(books, 2024, 2026)).toBe(2024);
    expect(defaultYear(books, 2027, 2026)).toBe(2026);
    expect(defaultYear(books, null, 2027)).toBe(2026);
    expect(defaultYear(books, 2027, 2027)).toBe(2027);
    expect(defaultYear([], null, 2026)).toBe(2026);
    expect(defaultYear([], 2030, 2026)).toBe(2026);
  });

  it('summarizes reading in one year, using addedAt when finishedAt is missing', () => {
    const books = [
      createBook({ id: 'a', finishedAt: '2026-02-01', pages: 300 }),
      createBook({ id: 'b', addedAt: '2026-05-01T10:00:00.000Z', pages: 200 }),
      createBook({ id: 'c', finishedAt: '2026-07-01' }),
      createBook({ id: 'other-year', finishedAt: '2025-01-01', pages: 999 }),
      createBook({
        id: 'rereading',
        readingStatus: 'reading',
        finishedAt: '2026-03-01',
        pages: 50,
      }),
    ];

    expect(readingInYear(books, 2026)).toEqual({
      readCount: 4,
      pagesRead: 550,
      readWithPagesCount: 3,
    });
    expect(readingInYear(books, 2030)).toEqual({
      readCount: 0,
      pagesRead: 0,
      readWithPagesCount: 0,
    });
    expect(readingInYear(books, 'all')).toEqual({
      readCount: 5,
      pagesRead: 1549,
      readWithPagesCount: 4,
    });
  });

  it('counts each finished reading of a re-read book in its own year', () => {
    const books = [
      createBook({
        id: 'reread',
        readingStatus: 'reading',
        pages: 100,
        rating: 4,
        startedAt: '2026-01-01',
        finishedAt: '2026-02-01',
        finishedReadings: [{ startedAt: '2024-01-01', finishedAt: '2024-03-01' }],
      }),
    ];

    expect(readYears(books)).toEqual([2026, 2024]);
    expect(readingInYear(books, 2024)).toEqual({
      readCount: 1,
      pagesRead: 100,
      readWithPagesCount: 1,
    });
    expect(readingInYear(books, 'all').readCount).toBe(2);
    expect(readsByMonth(books, 'all')[1]).toBe(1);
    expect(readsByMonth(books, 'all')[2]).toBe(1);
  });

  it('lists finished readings in chronological order, one entry per reading (STAT-09)', () => {
    const books = [
      createBook({ id: 'b', title: 'Beta', finishedAt: '2026-03-10' }),
      createBook({ id: 'a', title: 'Alfa', finishedAt: '2026-01-05' }),
      createBook({ id: 'c', title: 'Gamma', addedAt: '2026-02-01T09:00:00.000Z' }),
      createBook({ id: 'other', title: 'Otra', finishedAt: '2025-06-01' }),
      // A finished reading counts even if the book was later set back to pending (SPEC §11).
      createBook({
        id: 'pending',
        title: 'Pendiente',
        readingStatus: 'pending',
        finishedAt: '2026-04-01',
      }),
      createBook({
        id: 'reread',
        title: 'Releído',
        readingStatus: 'reading',
        finishedAt: '2026-05-20',
        finishedReadings: [{ startedAt: '2026-01-01', finishedAt: '2026-01-20' }],
      }),
    ];

    const entries = finishedReadingsInPeriod(books, 2026, 'es');

    expect(entries.map((entry) => [entry.book.id, entry.finishedAt])).toEqual([
      ['a', '2026-01-05'],
      ['reread', '2026-01-20'],
      ['c', '2026-02-01'],
      ['b', '2026-03-10'],
      ['pending', '2026-04-01'],
      ['reread', '2026-05-20'],
    ]);
    // A month narrows the year; the fallback date is the added date.
    expect(finishedReadingsInPeriod(books, 2026, 'es', { month: 2 }).map((e) => e.book.id)).toEqual(
      ['c'],
    );
    expect(finishedReadingsInPeriod(books, 'all', 'es').map((e) => e.book.id)).toEqual([
      'other',
      'a',
      'reread',
      'c',
      'b',
      'pending',
      'reread',
    ]);
    // Out-of-range months are ignored rather than filtering everything out.
    expect(finishedReadingsInPeriod(books, 2026, 'es', { month: 13 }).length).toBe(6);
  });

  it('breaks same-day ties by title then id, and skips malformed and wishlist dates (STAT-09)', () => {
    const books = [
      createBook({ id: 'b2', title: 'Beta', finishedAt: '2026-01-10' }),
      createBook({ id: 'a1', title: 'Alfa', finishedAt: '2026-01-10' }),
      createBook({ id: 'a0', title: 'Alfa', finishedAt: '2026-01-10' }),
      createBook({ id: 'bad', title: 'Bad Date', finishedAt: '2026-13-40' }),
      createBook({ id: 'wish', title: 'Wish', ownership: 'wishlist', finishedAt: '2026-01-01' }),
    ];

    expect(finishedReadingsInPeriod(books, 'all', 'es').map((e) => e.book.id)).toEqual([
      'a0',
      'a1',
      'b2',
    ]);
  });

  it('distributes the period read books by first genre, decade, language and format', () => {
    const books = [
      createBook({
        id: 'a',
        finishedAt: '2026-01-10',
        genres: ['mystery', 'historical'],
        publishedYear: 2001,
        language: 'es',
        format: 'paperback',
        rating: 5,
      }),
      createBook({
        id: 'b',
        finishedAt: '2026-02-10',
        genres: ['mystery'],
        publishedYear: 2008,
        language: 'en',
        format: 'paperback',
        rating: 5,
      }),
      createBook({
        id: 'c',
        finishedAt: '2026-03-10',
        genres: ['classic'],
        publishedYear: 1967,
        language: 'es',
        format: 'hardcover',
        rating: 3,
      }),
      createBook({
        id: 'no-genre',
        finishedAt: '2026-04-10',
        genres: [],
        language: ' ES ',
      }),
      createBook({
        id: 'old',
        finishedAt: '2025-01-10',
        genres: ['classic'],
        publishedYear: 1949,
        language: 'es',
        format: 'pocket',
        rating: 1,
      }),
      createBook({
        id: 'unread',
        readingStatus: 'pending',
        finishedAt: '2026-05-10',
        genres: ['mystery'],
        publishedYear: 2020,
        language: 'fr',
        format: 'ebook',
        rating: 2,
      }),
      createBook({
        id: 'wished',
        ownership: 'wishlist',
        finishedAt: '2026-06-10',
        genres: ['fantasy'],
        publishedYear: 2020,
        language: 'fr',
        format: 'ebook',
        rating: 5,
      }),
      createBook({ id: 'ancient', finishedAt: '2026-06-10', publishedYear: -51, language: '   ' }),
      createBook({
        id: 'nan-year',
        finishedAt: '2026-07-10',
        publishedYear: Number.NaN,
        language: '',
      }),
      createBook({
        id: 'infinite-year',
        finishedAt: '2026-08-10',
        publishedYear: Number.POSITIVE_INFINITY,
        language: '',
      }),
    ];

    // The pending book finished in 2026 still counts (SPEC §11).
    expect(genreDistribution(books, 2026)).toEqual([
      { key: 'mystery', count: 3 },
      { key: 'classic', count: 1 },
    ]);
    expect(genreDistribution(books, 'all')).toEqual([
      { key: 'mystery', count: 3 },
      { key: 'classic', count: 2 },
    ]);
    expect(decadeDistribution(books, 2026)).toEqual([
      { key: -60, count: 1 },
      { key: 1960, count: 1 },
      { key: 2000, count: 2 },
      { key: 2020, count: 1 },
    ]);
    expect(decadeDistribution(books, 'all')).toEqual([
      { key: -60, count: 1 },
      { key: 1940, count: 1 },
      { key: 1960, count: 1 },
      { key: 2000, count: 2 },
      { key: 2020, count: 1 },
    ]);
    expect(languageDistribution(books, 2026)).toEqual([
      { key: 'es', count: 3 },
      { key: 'en', count: 1 },
      { key: 'fr', count: 1 },
    ]);
    expect(formatDistribution(books, 2026)).toEqual([
      { key: 'paperback', count: 2 },
      { key: 'ebook', count: 1 },
      { key: 'hardcover', count: 1 },
    ]);
    expect(ratingDistribution(books, 2026)).toEqual([
      { key: 5, count: 2 },
      { key: 4, count: 0 },
      { key: 3, count: 1 },
      { key: 2, count: 1 },
      { key: 1, count: 0 },
    ]);
    expect(ratingDistribution(books, 'all')).toEqual([
      { key: 5, count: 2 },
      { key: 4, count: 0 },
      { key: 3, count: 1 },
      { key: 2, count: 1 },
      { key: 1, count: 1 },
    ]);
  });

  it('keeps a malformed finish date out of a concrete year but inside all years', () => {
    const books = [
      createBook({
        finishedAt: 'not-a-date',
        genres: ['mystery'],
        publishedYear: 2001,
        language: 'en',
        format: 'ebook',
        rating: 4,
      }),
    ];

    expect(genreDistribution(books, 2026)).toEqual([]);
    expect(genreDistribution(books, 'all')).toEqual([{ key: 'mystery', count: 1 }]);
    expect(ratingDistribution(books, 'all')[1]).toEqual({ key: 4, count: 1 });
    expect(decadeDistribution(books, 'all')).toEqual([{ key: 2000, count: 1 }]);
    expect(languageDistribution(books, 'all')).toEqual([{ key: 'en', count: 1 }]);
    expect(formatDistribution(books, 'all')).toEqual([{ key: 'ebook', count: 1 }]);
  });

  it('counts finished books per month of the year', () => {
    const books = [
      createBook({ id: 'a', finishedAt: '2026-01-31' }),
      createBook({ id: 'b', finishedAt: '2026-01-01' }),
      createBook({ id: 'c', finishedAt: '2026-12-24' }),
      createBook({ id: 'd', addedAt: '2026-12-25T23:00:00.000Z' }),
      createBook({ id: 'other-year', finishedAt: '2025-01-01' }),
    ];

    expect(readsByMonth(books, 2026)).toEqual([2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2]);
    // All years together add up by calendar month.
    expect(readsByMonth(books, 'all')).toEqual([3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2]);
  });

  it('parses the goal typed in Ajustes', () => {
    expect(parseReadingGoalTarget('')).toBeNull();
    expect(parseReadingGoalTarget('  ')).toBeNull();
    expect(parseReadingGoalTarget('12')).toBe(12);
    expect(parseReadingGoalTarget(' 24 ')).toBe(24);
    expect(parseReadingGoalTarget('0')).toBeUndefined();
    expect(parseReadingGoalTarget('-3')).toBeUndefined();
    expect(parseReadingGoalTarget('2.5')).toBeUndefined();
    expect(parseReadingGoalTarget('mil')).toBeUndefined();
    expect(parseReadingGoalTarget('1001')).toBeUndefined();
    expect(parseReadingGoalTarget('1e2')).toBeUndefined();
    expect(parseReadingGoalTarget('0x10')).toBeUndefined();
  });

  it('counts finished books towards the target of one year', () => {
    const finished = (id: string, finishedAt: string) => createBook({ id, finishedAt });
    const books = [
      finished('a', '2026-01-10'),
      finished('b', '2026-02-10'),
      finished('c', '2026-03-10'),
      finished('old', '2025-06-10'),
    ];

    expect(readingChallenge(books, 2026, 10)).toEqual({ target: 10, readCount: 3 });
    expect(readingChallenge(books, 2026, 2)).toEqual({ target: 2, readCount: 3 });
    expect(readingChallenge(books, 2025, 2)).toMatchObject({ readCount: 1 });
    expect(readingChallenge(books, 2027, 10)).toMatchObject({ readCount: 0 });
  });

  it('finds the longest and oldest book and sums pages and prices of the period', () => {
    const books = [
      createBook({
        id: 'long',
        title: 'Zulu',
        finishedAt: '2026-01-10',
        pages: 800,
        publishedYear: 1990,
        price: 10.125,
      }),
      createBook({
        id: 'also-long',
        title: 'Alpha',
        finishedAt: '2026-02-10',
        pages: 800,
        publishedYear: 1970,
        price: 5,
      }),
      createBook({
        id: 'old',
        title: 'Middle',
        finishedAt: '2026-03-10',
        pages: 100,
        publishedYear: 1970,
        price: 2.5,
      }),
      createBook({ id: 'no-data', finishedAt: '2026-04-10' }),
      createBook({
        id: 'ancient',
        title: 'Ancient',
        finishedAt: '2026-05-10',
        pages: 0,
        publishedYear: -3000,
        price: -1,
      }),
      createBook({
        id: 'nan-price',
        title: 'Bad Price',
        finishedAt: '2026-06-10',
        pages: 0,
        publishedYear: 2000,
        price: Number.NaN,
      }),
      createBook({
        id: 'infinite-price',
        title: 'Infinite Price',
        finishedAt: '2026-07-10',
        pages: 0,
        publishedYear: 2000,
        price: Number.POSITIVE_INFINITY,
      }),
      createBook({
        id: 'other-year',
        finishedAt: '2025-01-10',
        pages: 5000,
        publishedYear: 1800,
        price: 99,
      }),
      createBook({
        id: 'unread',
        readingStatus: 'pending',
        finishedAt: '2026-05-10',
        pages: 9000,
        publishedYear: 1700,
        price: 99,
      }),
    ];

    const curiosities = bookCuriosities(books, 2026, 'en');

    // The pending book finished in 2026 and counts here too (SPEC §11).
    // Longest ties break by title. The negative year is finite, so it is the oldest;
    // negative and non-finite prices never reach the total.
    expect(curiosities.longest?.id).toBe('unread');
    expect(curiosities.oldest?.id).toBe('ancient');
    expect(curiosities.totalPages).toBe(10700);
    expect(curiosities.stackHeightCm).toBeCloseTo(53.5);
    expect(curiosities.totalPrice).toBe(116.63);
    expect(curiosities.pricedCount).toBe(4);
    expect(bookCuriosities(books, 2030, 'en')).toEqual({
      longest: null,
      oldest: null,
      totalPages: 0,
      stackHeightCm: null,
      totalPrice: 0,
      pricedCount: 0,
    });
  });

  it('lists authors with at least two read books in the period', () => {
    const books = [
      createBook({
        id: 'a',
        finishedAt: '2026-01-10',
        authors: ['Gabriel García Márquez', 'Gabriel García Márquez'],
      }),
      createBook({
        id: 'b',
        finishedAt: '2026-02-10',
        authors: ['Gabriel García Márquez', 'Jorge Luis Borges'],
      }),
      createBook({ id: 'c', finishedAt: '2026-03-10', authors: ['Jorge Luis Borges'] }),
      createBook({ id: 'blank', finishedAt: '2026-03-20', authors: ['   '] }),
      createBook({
        id: 'd',
        finishedAt: '2025-01-10',
        authors: ['Jorge Luis Borges', 'Julio Cortázar'],
      }),
      createBook({
        id: 'e',
        finishedAt: '2025-02-10',
        authors: ['Julio Cortázar'],
      }),
      createBook({
        id: 'unread',
        readingStatus: 'pending',
        finishedAt: '2026-04-10',
        authors: ['Gabriel García Márquez'],
      }),
    ];

    // The pending book finished in 2026 and counts here too (SPEC §11).
    expect(repeatedAuthors(books, 2026, 'en')).toEqual([
      { key: 'Gabriel García Márquez', count: 3 },
      { key: 'Jorge Luis Borges', count: 2 },
    ]);
    expect(repeatedAuthors(books, 'all', 'en')).toEqual([
      { key: 'Gabriel García Márquez', count: 3 },
      { key: 'Jorge Luis Borges', count: 3 },
      { key: 'Julio Cortázar', count: 2 },
    ]);
  });
});
