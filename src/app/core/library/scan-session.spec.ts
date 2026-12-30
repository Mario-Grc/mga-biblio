import type { IsbnLookup, BookMetadata } from '../metadata/metadata';
import {
  bookFromScanLookup,
  reviewForLookupOutcome,
  rowStatusForOutcome,
  scanSessionCounts,
} from './scan-session';

const ISBN = '9788497592208';

function metadata(overrides: Partial<BookMetadata> = {}): BookMetadata {
  return {
    title: 'Cien años de soledad',
    authors: ['Gabriel García Márquez'],
    isbn13: ISBN,
    coverUrl: 'https://example.org/cover.jpg',
    ...overrides,
  };
}

describe('reviewForLookupOutcome', () => {
  it('maps each outcome to its review reason', () => {
    expect(reviewForLookupOutcome('complete')).toBeUndefined();
    expect(reviewForLookupOutcome('incomplete')).toBe('incomplete');
    expect(reviewForLookupOutcome('not-found')).toBe('not-found');
    expect(reviewForLookupOutcome('lookup-failed')).toBe('pending-lookup');
    expect(reviewForLookupOutcome('no-sources')).toBe('pending-lookup');
  });
});

describe('rowStatusForOutcome', () => {
  it('maps each outcome to its session row status', () => {
    expect(rowStatusForOutcome('complete')).toBe('added');
    expect(rowStatusForOutcome('incomplete')).toBe('incomplete');
    expect(rowStatusForOutcome('not-found')).toBe('not-found');
    expect(rowStatusForOutcome('lookup-failed')).toBe('pending-lookup');
    expect(rowStatusForOutcome('no-sources')).toBe('pending-lookup');
  });
});

describe('bookFromScanLookup', () => {
  const now = new Date('2026-12-30T10:00:00.000Z');

  it('creates a normal owned book from complete metadata, with no shelves', () => {
    const lookup: IsbnLookup = { outcome: 'complete', metadata: metadata() };

    const book = bookFromScanLookup(ISBN, lookup, 'owned', { now, id: 'scan-1' });

    expect(book).toMatchObject({
      id: 'scan-1',
      title: 'Cien años de soledad',
      authors: ['Gabriel García Márquez'],
      isbn13: ISBN,
      cover: { kind: 'remote', url: 'https://example.org/cover.jpg' },
      ownership: 'owned',
      readingStatus: 'pending',
      shelfIds: [],
      review: undefined,
      source: 'scan',
      addedAt: '2026-12-30T10:00:00.000Z',
    });
  });

  it('keeps the partial metadata and flags incomplete books', () => {
    const lookup: IsbnLookup = {
      outcome: 'incomplete',
      metadata: metadata({ coverUrl: undefined }),
    };

    const book = bookFromScanLookup(ISBN, lookup, 'owned', { now });

    expect(book.title).toBe('Cien años de soledad');
    expect(book.cover).toEqual({ kind: 'none' });
    expect(book.review).toBe('incomplete');
  });

  it('falls back to the scanned ISBN when the metadata has none', () => {
    const lookup: IsbnLookup = {
      outcome: 'incomplete',
      metadata: metadata({ isbn13: undefined, isbn10: undefined }),
    };

    const book = bookFromScanLookup(ISBN, lookup, 'owned', { now });

    expect(book.isbn13).toBe(ISBN);
  });

  it.each(['not-found', 'lookup-failed', 'no-sources'] as const)(
    'creates an ISBN-only to-complete book for %s',
    (outcome) => {
      const book = bookFromScanLookup(ISBN, { outcome, metadata: null }, 'owned', { now });

      expect(book.title).toBe('');
      expect(book.authors).toEqual([]);
      expect(book.cover).toEqual({ kind: 'none' });
      expect(book.isbn13).toBe(ISBN);
      expect(book.isbn10).toBeDefined();
      expect(book.review).toBe(
        outcome === 'not-found' ? 'not-found' : 'pending-lookup',
      );
    },
  );

  it('creates wishlist books with the inherited destination and no shelves', () => {
    const lookup: IsbnLookup = { outcome: 'complete', metadata: metadata() };

    const book = bookFromScanLookup(ISBN, lookup, 'wishlist', { now });

    expect(book.ownership).toBe('wishlist');
    expect(book.shelfIds).toEqual([]);
    expect(book.review).toBeUndefined();
  });
});

describe('scanSessionCounts', () => {
  it('counts created books and how many are still to complete, excluding duplicates', () => {
    expect(
      scanSessionCounts(['added', 'added', 'incomplete', 'not-found', 'pending-lookup', 'duplicate']),
    ).toEqual({ created: 5, toComplete: 3 });
  });

  it('is zero for an empty or all-duplicate session', () => {
    expect(scanSessionCounts([])).toEqual({ created: 0, toComplete: 0 });
    expect(scanSessionCounts(['duplicate', 'duplicate'])).toEqual({ created: 0, toComplete: 0 });
  });
});
