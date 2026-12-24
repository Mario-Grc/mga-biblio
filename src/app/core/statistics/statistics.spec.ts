import type { Book } from '../models';
import {
  averageRatingInYear,
  defaultYear,
  parseReadingGoalTarget,
  readingChallenge,
  readingInYear,
  readingSummary,
  readsByMonth,
  readYears,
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

  it('counts only owned books marked as read', () => {
    const summary = readingSummary([
      createBook({ id: 'read' }),
      createBook({ id: 'reading', readingStatus: 'reading' }),
      createBook({ id: 'pending', readingStatus: 'pending' }),
      createBook({ id: 'abandoned', readingStatus: 'abandoned' }),
      createBook({ id: 'wished', ownership: 'wishlist' }),
    ]);

    expect(summary.ownedCount).toBe(4);
    expect(summary.readCount).toBe(1);
  });

  it('averages only the ratings of read books finished in the period', () => {
    const books = [
      createBook({ id: 'a', rating: 5, finishedAt: '2026-01-01' }),
      createBook({ id: 'b', rating: 4, finishedAt: '2026-06-01' }),
      createBook({ id: 'c', rating: 1, finishedAt: '2025-01-01' }),
      createBook({ id: 'unrated', finishedAt: '2026-03-01' }),
      createBook({ id: 'unread', rating: 2, readingStatus: 'reading', finishedAt: '2026-02-01' }),
      createBook({ id: 'wished', rating: 3, ownership: 'wishlist', finishedAt: '2026-04-01' }),
    ];

    expect(averageRatingInYear(books, 2026)).toEqual({ ratedCount: 2, averageRating: 4.5 });
    expect(averageRatingInYear(books, 'all')).toEqual({
      ratedCount: 3,
      averageRating: 10 / 3,
    });
    expect(averageRatingInYear(books, 2030)).toEqual({ ratedCount: 0, averageRating: null });
  });

  it('lists the years with finished books, most recent first', () => {
    const books = [
      createBook({ id: 'a', finishedAt: '2024-03-02' }),
      createBook({ id: 'b', finishedAt: '2026-01-15' }),
      createBook({ id: 'c', addedAt: '2025-06-01T10:00:00.000Z' }),
      createBook({ id: 'd', finishedAt: '2026-12-01' }),
      createBook({ id: 'unread', readingStatus: 'pending', finishedAt: '2023-01-01' }),
      createBook({ id: 'bad-date', finishedAt: 'not-a-date' }),
    ];

    expect(readYears(books)).toEqual([2026, 2025, 2024]);
    expect(yearOptions(books, 2026)).toEqual(['all', 2026, 2025, 2024]);
    expect(yearOptions(books, 2027)).toEqual(['all', 2027, 2026, 2025, 2024]);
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
      createBook({ id: 'unread', readingStatus: 'reading', finishedAt: '2026-03-01', pages: 50 }),
    ];

    expect(readingInYear(books, 2026)).toEqual({
      readCount: 3,
      pagesRead: 500,
      readWithPagesCount: 2,
    });
    expect(readingInYear(books, 2030)).toEqual({
      readCount: 0,
      pagesRead: 0,
      readWithPagesCount: 0,
    });
    expect(readingInYear(books, 'all')).toEqual({
      readCount: 4,
      pagesRead: 1499,
      readWithPagesCount: 3,
    });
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
});
