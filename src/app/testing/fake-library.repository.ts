import { signal } from '@angular/core';
import { detachShelfFromBooks } from '../core/library/shelf-actions';
import {
  createDefaultUserSettings,
  createFavoritesShelf,
  type Book,
  type LibraryExport,
  type Loan,
  type Shelf,
  type UserSettings,
} from '../core/models';
import { LibraryRepository, type ImportMode } from '../core/repositories/library.repository';

export class FakeLibraryRepository extends LibraryRepository {
  readonly ready = signal(true);
  readonly initializationError = signal<Error | null>(null);
  readonly books = signal<readonly Book[]>([]);
  readonly shelves = signal<readonly Shelf[]>([]);
  readonly loans = signal<readonly Loan[]>([]);
  readonly settings = signal<UserSettings>(createDefaultUserSettings());

  async init(): Promise<void> {
    this.ready.set(true);
  }

  async createBook(book: Book): Promise<void> {
    this.books.update((books) => [...books, book]);
  }

  async patchBook(id: string, changes: Partial<Book>): Promise<void> {
    this.books.update((books) =>
      books.map((book) => (book.id === id ? { ...book, ...changes } : book)),
    );
  }

  async deleteBook(id: string): Promise<void> {
    this.books.update((books) => books.filter((book) => book.id !== id));
    this.loans.update((loans) => loans.filter((loan) => loan.bookId !== id));
    await this.deleteCachedCovers(id);
  }

  async saveShelf(shelf: Shelf): Promise<void> {
    this.shelves.update((shelves) => {
      const exists = shelves.some((item) => item.id === shelf.id);

      return exists
        ? shelves.map((item) => (item.id === shelf.id ? shelf : item))
        : [...shelves, shelf];
    });
  }

  async deleteShelf(id: string): Promise<void> {
    const shelf = this.shelves().find((item) => item.id === id);

    if (shelf?.kind === 'favorites') {
      throw new Error('The favorites shelf cannot be deleted.');
    }

    const now = new Date().toISOString();

    this.shelves.update((shelves) => shelves.filter((item) => item.id !== id));
    this.books.update((books) => detachShelfFromBooks(books, id, now));
  }

  async saveLoan(loan: Loan): Promise<void> {
    this.loans.update((loans) => {
      const exists = loans.some((item) => item.id === loan.id);

      return exists ? loans.map((item) => (item.id === loan.id ? loan : item)) : [...loans, loan];
    });
  }

  async deleteLoan(id: string): Promise<void> {
    this.loans.update((loans) => loans.filter((loan) => loan.id !== id));
  }

  async saveSettings(settings: UserSettings): Promise<void> {
    this.settings.set(settings);
  }

  async getCover(_bookId: string): Promise<Blob | string | null> {
    return null;
  }

  async getCovers(bookIds: readonly string[]): Promise<Map<string, Blob | string | null>> {
    return new Map(bookIds.map((bookId) => [bookId, null]));
  }

  readonly cachedCovers = new Map<string, Blob>();

  async getCachedCover(key: string): Promise<Blob | null> {
    return this.cachedCovers.get(key) ?? null;
  }

  async saveCachedCover(key: string, _bookId: string, _url: string, image: Blob): Promise<void> {
    this.cachedCovers.set(key, image);
  }

  async deleteCachedCovers(bookId: string): Promise<void> {
    for (const key of [...this.cachedCovers.keys()]) {
      if (key.startsWith(`${bookId}|`)) {
        this.cachedCovers.delete(key);
      }
    }
  }

  async saveCover(_bookId: string, _image: Blob): Promise<void> {}

  async deleteCover(_bookId: string): Promise<void> {}

  async exportAll(): Promise<LibraryExport> {
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      books: [...this.books()],
      shelves: [...this.shelves()],
      loans: [...this.loans()],
      settings: this.settings(),
      covers: {},
    };
  }

  async importAll(_data: LibraryExport, mode: ImportMode): Promise<void> {
    if (mode === 'replace') {
      this.cachedCovers.clear();
    }
  }

  async clearAll(): Promise<void> {
    this.cachedCovers.clear();
    this.books.set([]);
    this.shelves.set([createFavoritesShelf(new Date().toISOString())]);
    this.loans.set([]);
    this.settings.set(createDefaultUserSettings());
  }
}
