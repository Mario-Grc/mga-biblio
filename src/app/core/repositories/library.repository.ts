import type { Signal } from '@angular/core';
import type { Book, LibraryExport, Loan, Shelf, UserSettings } from '../models';

export type ImportMode = 'merge' | 'replace';

export abstract class LibraryRepository {
  abstract readonly ready: Signal<boolean>;
  abstract readonly initializationError: Signal<Error | null>;
  abstract readonly books: Signal<readonly Book[]>;
  abstract readonly shelves: Signal<readonly Shelf[]>;
  abstract readonly loans: Signal<readonly Loan[]>;
  abstract readonly settings: Signal<UserSettings>;

  abstract init(): Promise<void>;

  abstract createBook(book: Book): Promise<void>;
  abstract patchBook(id: string, changes: Partial<Book>): Promise<void>;
  abstract deleteBook(id: string): Promise<void>;

  abstract saveShelf(shelf: Shelf): Promise<void>;
  abstract deleteShelf(id: string): Promise<void>;

  abstract saveLoan(loan: Loan): Promise<void>;
  abstract deleteLoan(id: string): Promise<void>;

  abstract saveSettings(settings: UserSettings): Promise<void>;

  abstract getCover(bookId: string): Promise<Blob | string | null>;
  abstract getCovers(bookIds: readonly string[]): Promise<Map<string, Blob | string | null>>;
  abstract getCachedCover(key: string): Promise<Blob | null>;
  abstract saveCachedCover(key: string, bookId: string, url: string, image: Blob): Promise<void>;
  abstract deleteCachedCovers(bookId: string): Promise<void>;
  abstract saveCover(bookId: string, image: Blob): Promise<void>;
  abstract deleteCover(bookId: string): Promise<void>;

  abstract exportAll(): Promise<LibraryExport>;
  abstract importAll(data: LibraryExport, mode: ImportMode): Promise<void>;
  abstract clearAll(): Promise<void>;
}
