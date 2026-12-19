import Dexie, { type Table } from 'dexie';
import type { Book, Loan, Shelf } from '../../core/models';

export interface CoverRecord {
  bookId: string;
  image: Blob;
}

/**
 * Disposable copy of a remote cover image, cached locally so reopening the
 * library does not hit the network. Keyed by book, size and source URL; the
 * book's `cover.url` stays the reference, so this table is never exported.
 */
export interface CachedCoverRecord {
  key: string;
  bookId: string;
  url: string;
  image: Blob;
  storedAt: string;
}

export interface MetaRecord {
  key: string;
  value: unknown;
}

export class MgaBiblioDatabase extends Dexie {
  books!: Table<Book, string>;
  shelves!: Table<Shelf, string>;
  loans!: Table<Loan, string>;
  covers!: Table<CoverRecord, string>;
  cachedCovers!: Table<CachedCoverRecord, string>;
  meta!: Table<MetaRecord, string>;

  constructor(name = 'mga-biblio') {
    super(name);

    this.version(1).stores({
      books: 'id, isbn13, ownership, readingStatus, updatedAt',
      shelves: 'id, kind, order',
      loans: 'id, bookId, returnedAt, due',
      covers: 'bookId',
      meta: 'key',
    });

    this.version(2).stores({
      cachedCovers: 'key, bookId, storedAt',
    });
  }
}
