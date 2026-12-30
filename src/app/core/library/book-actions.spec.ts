import {
  applyReadingStatus,
  archivedReadingsOf,
  clampProgressPage,
  finishedReadingsOf,
  localToday,
  mergeFinishedReadings,
  normalizeNote,
  progressPatch,
  progressPercent,
  readingDatesOrdered,
  readingDurationDays,
  readingHistoryOf,
  removeArchivedReading,
  replaceArchivedReading,
  startNewReading,
  toggleRating,
  toggleShelf,
} from './book-actions';

describe('localToday', () => {
  it('formats a local date without shifting it to UTC', () => {
    expect(localToday(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });
});

describe('applyReadingStatus', () => {
  it('fills the start date when a book starts being read', () => {
    expect(
      applyReadingStatus(
        { readingStatus: 'pending', startedAt: undefined, finishedAt: undefined },
        'reading',
        '2026-11-26',
      ),
    ).toEqual({ readingStatus: 'reading', startedAt: '2026-11-26', finishedAt: undefined });
  });

  it('fills the finish date when a book is read', () => {
    expect(
      applyReadingStatus(
        { readingStatus: 'reading', startedAt: '2026-11-01', finishedAt: undefined },
        'read',
        '2026-11-26',
      ),
    ).toEqual({ readingStatus: 'read', startedAt: '2026-11-01', finishedAt: '2026-11-26' });
  });

  it('never overwrites existing dates', () => {
    expect(
      applyReadingStatus(
        { readingStatus: 'read', startedAt: '2026-10-01', finishedAt: '2026-10-20' },
        'reading',
        '2026-11-26',
      ),
    ).toEqual({ readingStatus: 'reading', startedAt: '2026-10-01', finishedAt: '2026-10-20' });
  });

  it('keeps dates when moving to pending or abandoned', () => {
    const book = {
      readingStatus: 'read' as const,
      startedAt: '2026-10-01',
      finishedAt: '2026-10-20',
    };

    expect(applyReadingStatus(book, 'pending', '2026-11-26')).toEqual({
      readingStatus: 'pending',
      startedAt: '2026-10-01',
      finishedAt: '2026-10-20',
    });
    expect(applyReadingStatus(book, 'abandoned', '2026-11-26')).toEqual({
      readingStatus: 'abandoned',
      startedAt: '2026-10-01',
      finishedAt: '2026-10-20',
    });
  });
});

describe('clampProgressPage', () => {
  it('keeps whole pages inside the known range', () => {
    expect(clampProgressPage(120, 320)).toBe(120);
    expect(clampProgressPage(0, 320)).toBe(0);
    expect(clampProgressPage(320, 320)).toBe(320);
  });

  it('rounds and clamps out-of-range values', () => {
    expect(clampProgressPage(120.6, 320)).toBe(121);
    expect(clampProgressPage(-5, 320)).toBe(0);
    expect(clampProgressPage(999, 320)).toBe(320);
  });

  it('only clamps below when the page count is unknown', () => {
    expect(clampProgressPage(999)).toBe(999);
    expect(clampProgressPage(-1)).toBe(0);
  });

  it('returns undefined for non-finite values', () => {
    expect(clampProgressPage(Number.NaN, 320)).toBeUndefined();
    expect(clampProgressPage(Number.POSITIVE_INFINITY, 320)).toBeUndefined();
  });
});

describe('progressPercent', () => {
  it('rounds to a whole percent and clamps at 100', () => {
    expect(progressPercent(160, 320)).toBe(50);
    expect(progressPercent(1, 3)).toBe(33);
    expect(progressPercent(400, 320)).toBe(100);
  });

  it('is 0 without a page or a page count', () => {
    expect(progressPercent(undefined, 320)).toBe(0);
    expect(progressPercent(0, 320)).toBe(0);
    expect(progressPercent(120, undefined)).toBe(0);
  });
});

describe('progressPatch', () => {
  const reading = {
    readingStatus: 'reading' as const,
    startedAt: '2026-11-01',
    finishedAt: undefined,
    pages: 320,
  };

  it('stores the clamped page without changing the status', () => {
    expect(progressPatch(reading, 999, false, '2026-11-26')).toEqual({ progressPage: 320 });
    expect(progressPatch(reading, 120, false, '2026-11-26')).toEqual({ progressPage: 120 });
  });

  it('marks the book as read when asked, moving to the last page', () => {
    const finished = {
      progressPage: 320,
      readingStatus: 'read' as const,
      startedAt: '2026-11-01',
      finishedAt: '2026-11-26',
    };

    expect(progressPatch(reading, 320, true, '2026-11-26')).toEqual(finished);
    expect(progressPatch(reading, 120, true, '2026-11-26')).toEqual(finished);
  });

  it('never overwrites an existing finish date', () => {
    const book = { ...reading, finishedAt: '2026-10-20' };

    expect(progressPatch(book, 320, true, '2026-11-26')?.finishedAt).toBe('2026-10-20');
  });

  it('marks as read keeping the typed page when the count is unknown', () => {
    const book = { ...reading, pages: undefined };

    expect(progressPatch(book, 999, true, '2026-11-26')).toEqual({
      progressPage: 999,
      readingStatus: 'read',
      startedAt: '2026-11-01',
      finishedAt: '2026-11-26',
    });
  });

  it('returns undefined for an invalid page', () => {
    expect(progressPatch(reading, Number.NaN, true, '2026-11-26')).toBeUndefined();
  });
});

describe('finishedReadingsOf', () => {
  it('includes the current finished reading after the archived ones', () => {
    expect(
      finishedReadingsOf({
        startedAt: '2025-01-01',
        finishedAt: '2025-02-01',
        finishedReadings: [{ startedAt: '2024-01-01', finishedAt: '2024-02-01' }],
      }),
    ).toEqual([
      { startedAt: '2024-01-01', finishedAt: '2024-02-01' },
      { startedAt: '2025-01-01', finishedAt: '2025-02-01' },
    ]);
  });

  it('orders unordered histories by finish date', () => {
    expect(
      finishedReadingsOf({
        startedAt: undefined,
        finishedAt: undefined,
        finishedReadings: [
          { startedAt: '2025-01-01', finishedAt: '2025-02-01' },
          { startedAt: '2024-01-01', finishedAt: '2024-02-01' },
        ],
      }),
    ).toEqual([
      { startedAt: '2024-01-01', finishedAt: '2024-02-01' },
      { startedAt: '2025-01-01', finishedAt: '2025-02-01' },
    ]);
  });

  it('ignores a reading in progress and duplicates of the current one', () => {
    expect(
      finishedReadingsOf({ startedAt: '2026-01-01', finishedAt: undefined, finishedReadings: [] }),
    ).toEqual([]);
    expect(
      finishedReadingsOf({
        startedAt: '2025-01-01',
        finishedAt: '2025-02-01',
        finishedReadings: [{ startedAt: '2025-01-01', finishedAt: '2025-02-01' }],
      }),
    ).toEqual([{ startedAt: '2025-01-01', finishedAt: '2025-02-01' }]);
  });
});

describe('startNewReading', () => {
  it('archives the finished reading and starts today without progress', () => {
    expect(
      startNewReading(
        {
          startedAt: '2025-01-01',
          finishedAt: '2025-02-01',
          finishedReadings: [{ startedAt: '2024-01-01', finishedAt: '2024-02-01' }],
        },
        '2026-11-26',
      ),
    ).toEqual({
      readingStatus: 'reading',
      startedAt: '2026-11-26',
      finishedAt: undefined,
      progressPage: undefined,
      finishedReadings: [
        { startedAt: '2024-01-01', finishedAt: '2024-02-01' },
        { startedAt: '2025-01-01', finishedAt: '2025-02-01' },
      ],
    });
  });
});

describe('mergeFinishedReadings', () => {
  it('unions histories without duplicating identical readings', () => {
    expect(
      mergeFinishedReadings(
        [{ startedAt: '2024-01-01', finishedAt: '2024-02-01' }],
        [
          { startedAt: '2024-01-01', finishedAt: '2024-02-01' },
          { startedAt: '2025-01-01', finishedAt: '2025-02-01' },
        ],
      ),
    ).toEqual([
      { startedAt: '2024-01-01', finishedAt: '2024-02-01' },
      { startedAt: '2025-01-01', finishedAt: '2025-02-01' },
    ]);
    expect(mergeFinishedReadings(undefined, undefined)).toBeUndefined();
  });
});

describe('readingHistoryOf and archivedReadingsOf', () => {
  const book = {
    startedAt: '2025-03-01',
    finishedAt: '2025-03-11',
    finishedReadings: [
      { startedAt: '2024-01-01', finishedAt: '2024-01-11' },
      { startedAt: '2024-06-01', finishedAt: '2024-06-11' },
    ],
    pages: 300,
  };

  it('marks the current reading with a null archived index and resolves the rest', () => {
    expect(readingHistoryOf(book)).toEqual([
      { startedAt: '2024-01-01', finishedAt: '2024-01-11', archivedIndex: 0, days: 11, pagesPerDay: 27 },
      { startedAt: '2024-06-01', finishedAt: '2024-06-11', archivedIndex: 1, days: 11, pagesPerDay: 27 },
      { startedAt: '2025-03-01', finishedAt: '2025-03-11', archivedIndex: null, days: 11, pagesPerDay: 27 },
    ]);
    expect(archivedReadingsOf(book)).toEqual(book.finishedReadings);
  });

  it('shifts archived indexes down when the current reading is the oldest', () => {
    const oldestCurrent = { ...book, startedAt: '2023-01-01', finishedAt: '2023-01-11' };

    expect(readingHistoryOf(oldestCurrent).map((entry) => entry.archivedIndex)).toEqual([
      null,
      0,
      1,
    ]);
    expect(archivedReadingsOf(oldestCurrent)).toEqual(book.finishedReadings);
  });

  it('indexes every entry while a reading is still in progress', () => {
    const inProgress = { ...book, startedAt: '2026-01-01', finishedAt: undefined };

    expect(readingHistoryOf(inProgress).map((entry) => entry.archivedIndex)).toEqual([0, 1]);
    expect(archivedReadingsOf(inProgress)).toEqual(book.finishedReadings);
  });

  it('leaves days and pages per day null without a start date', () => {
    expect(
      readingHistoryOf({
        startedAt: undefined,
        finishedAt: undefined,
        finishedReadings: [{ startedAt: undefined, finishedAt: '2024-02-01' }],
        pages: 300,
      }),
    ).toEqual([
      { startedAt: undefined, finishedAt: '2024-02-01', archivedIndex: 0, days: null, pagesPerDay: null },
    ]);
  });
});

describe('removeArchivedReading and replaceArchivedReading', () => {
  const book = {
    startedAt: '2025-03-01',
    finishedAt: '2025-03-11',
    finishedReadings: [
      { startedAt: '2024-01-01', finishedAt: '2024-01-11' },
      { startedAt: '2024-06-01', finishedAt: '2024-06-11' },
    ],
  };

  it('removes the archived reading at the given index', () => {
    expect(removeArchivedReading(book, 0)).toEqual([
      { startedAt: '2024-06-01', finishedAt: '2024-06-11' },
    ]);
    expect(removeArchivedReading(book, 1)).toEqual([
      { startedAt: '2024-01-01', finishedAt: '2024-01-11' },
    ]);
  });

  it('returns undefined when the last archived reading is removed', () => {
    const single = { ...book, finishedReadings: [book.finishedReadings[0]] };

    expect(removeArchivedReading(single, 0)).toBeUndefined();
  });

  it('replaces an archived reading and re-sorts the history', () => {
    expect(
      replaceArchivedReading(book, 0, { startedAt: '2024-07-01', finishedAt: '2024-07-11' }),
    ).toEqual([
      { startedAt: '2024-06-01', finishedAt: '2024-06-11' },
      { startedAt: '2024-07-01', finishedAt: '2024-07-11' },
    ]);
  });
});

describe('readingDatesOrdered and readingDurationDays', () => {
  it('rejects a start after the finish and allows missing dates', () => {
    expect(readingDatesOrdered('2026-01-10', '2026-01-09')).toBe(false);
    expect(readingDatesOrdered('2026-01-09', '2026-01-10')).toBe(true);
    expect(readingDatesOrdered(undefined, '2026-01-10')).toBe(true);
    expect(readingDatesOrdered('2026-01-10', undefined)).toBe(true);
    // ISO timestamps compare by day.
    expect(readingDatesOrdered('2026-01-10T08:00:00Z', '2026-01-10')).toBe(true);
    expect(readingDatesOrdered('2026-01-11T00:00:00Z', '2026-01-10')).toBe(false);
  });

  it('counts inclusive days', () => {
    expect(readingDurationDays('2026-01-01', '2026-01-01')).toBe(1);
    expect(readingDurationDays('2026-01-01', '2026-01-31')).toBe(31);
    expect(readingDurationDays(undefined, '2026-01-31')).toBeNull();
    expect(readingDurationDays('2026-01-01T10:00:00Z', '2026-01-01')).toBe(1);
  });
});

describe('toggleShelf', () => {
  it('adds a missing shelf at the end', () => {
    expect(toggleShelf(['a'], 'b')).toEqual(['a', 'b']);
  });

  it('removes an existing shelf and keeps the order of the rest', () => {
    expect(toggleShelf(['a', 'b', 'c'], 'b')).toEqual(['a', 'c']);
  });
});

describe('toggleRating', () => {
  it('sets a new rating', () => {
    expect(toggleRating(3, 5)).toBe(5);
    expect(toggleRating(undefined, 1)).toBe(1);
  });

  it('clears the rating when the same star is pressed again', () => {
    expect(toggleRating(4, 4)).toBeUndefined();
  });

  it('ignores values outside 1 to 5', () => {
    expect(toggleRating(2, 0)).toBe(2);
    expect(toggleRating(2, 6)).toBe(2);
    expect(toggleRating(2, 2.5)).toBe(2);
  });
});

describe('normalizeNote', () => {
  it('trims editable notes', () => {
    expect(normalizeNote('  Una nota  ')).toBe('Una nota');
  });

  it('returns undefined for an empty note', () => {
    expect(normalizeNote('   ')).toBeUndefined();
  });
});
