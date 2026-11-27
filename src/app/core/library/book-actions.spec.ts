import {
  applyReadingStatus,
  localToday,
  normalizeNote,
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
