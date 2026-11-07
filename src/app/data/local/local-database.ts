import Dexie, { type Table } from 'dexie';
import type { Book, Loan, Shelf } from '../../core/models';

export interface CoverRecord {
  bookId: string;
  image: Blob;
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
  }
}
