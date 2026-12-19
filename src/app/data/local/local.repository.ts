import { signal } from '@angular/core';
import { dataUrlToBlob } from '../../core/covers/data-url';
import { detachShelfFromBooks } from '../../core/library/shelf-actions';
import { normalizeGenres } from '../../core/metadata/genres';
import type { Book, LibraryExport, Loan, Shelf, UserSettings } from '../../core/models';
import {
  LIBRARY_EXPORT_VERSION,
  createDefaultUserSettings,
  createFavoritesShelf,
  normalizeUserSettings,
} from '../../core/models';
import { LibraryRepository, type ImportMode } from '../../core/repositories/library.repository';
import { MgaBiblioDatabase } from './local-database';

/**
 * Cleans records read from IndexedDB, exported or imported. Older records may
 * still have a single `genre` field; it is removed and they simply end up
 * without genres.
 */
export function normalizeStoredBook(book: Book): Book {
  const normalized = { ...book } as Book & { genre?: unknown };
  delete normalized.genre;
  normalized.genres = normalizeGenres(normalized.genres);
  return normalized;
}

export class LocalRepository extends LibraryRepository {
  private readonly db: MgaBiblioDatabase;

  private readonly readyState = signal(false);
  private readonly initializationErrorState = signal<Error | null>(null);
  private readonly booksState = signal<readonly Book[]>([]);
  private readonly shelvesState = signal<readonly Shelf[]>([]);
  private readonly loansState = signal<readonly Loan[]>([]);
  private readonly settingsState = signal<UserSettings>(createDefaultUserSettings());

  readonly ready = this.readyState.asReadonly();
  readonly initializationError = this.initializationErrorState.asReadonly();
  readonly books = this.booksState.asReadonly();
  readonly shelves = this.shelvesState.asReadonly();
  readonly loans = this.loansState.asReadonly();
  readonly settings = this.settingsState.asReadonly();

  private initPromise: Promise<void> | null = null;

  constructor(databaseName?: string) {
    super();
    this.db = new MgaBiblioDatabase(databaseName);
    void this.init().catch(() => undefined);
  }

  init(): Promise<void> {
    if (!this.initPromise) {
      this.initializationErrorState.set(null);
      this.initPromise = this.initialize().catch((error: unknown) => {
        this.readyState.set(false);
        this.initializationErrorState.set(
          error instanceof Error ? error : new Error('The local library could not be opened.'),
        );
        this.initPromise = null;
        throw error;
      });
    }

    return this.initPromise;
  }

  private async initialize(): Promise<void> {
    await this.db.open();
    await this.ensureDefaults();
    await this.loadAll();
    this.readyState.set(true);
  }

  async createBook(book: Book): Promise<void> {
    await this.init();
    const previous = this.booksState();
    this.booksState.set([...previous, book]);

    try {
      await this.db.books.put(book);
    } catch (error) {
      this.booksState.set(previous);
      throw error;
    }
  }

  async patchBook(id: string, changes: Partial<Book>): Promise<void> {
    await this.init();
    const previous = this.booksState();
    const safeChanges = { ...changes };
    delete safeChanges.id;

    if (safeChanges.genres !== undefined) {
      safeChanges.genres = normalizeGenres(safeChanges.genres);
    }

    let updated: Book | undefined;
    const next = previous.map((book) => {
      if (book.id !== id) {
        return book;
      }

      updated = {
        ...book,
        ...safeChanges,
        updatedAt: safeChanges.updatedAt ?? new Date().toISOString(),
      };
      return updated;
    });

    if (!updated) {
      return;
    }

    this.booksState.set(next);

    try {
      await this.db.books.put(updated);
    } catch (error) {
      this.booksState.set(previous);
      throw error;
    }
  }

  async deleteBook(id: string): Promise<void> {
    await this.init();
    const previousBooks = this.booksState();
    const previousLoans = this.loansState();

    this.booksState.set(previousBooks.filter((book) => book.id !== id));
    this.loansState.set(previousLoans.filter((loan) => loan.bookId !== id));

    try {
      await this.db.transaction(
        'rw',
        this.db.books,
        this.db.loans,
        this.db.covers,
        this.db.cachedCovers,
        async () => {
          await this.db.books.delete(id);
          await this.db.loans.where('bookId').equals(id).delete();
          await this.db.covers.delete(id);
          await this.db.cachedCovers.where('bookId').equals(id).delete();
        },
      );
    } catch (error) {
      this.booksState.set(previousBooks);
      this.loansState.set(previousLoans);
      throw error;
    }
  }

  async saveShelf(shelf: Shelf): Promise<void> {
    await this.init();
    const previous = this.shelvesState();
    const exists = previous.some((item) => item.id === shelf.id);
    const next = exists
      ? previous.map((item) => (item.id === shelf.id ? shelf : item))
      : [...previous, shelf];

    this.shelvesState.set([...next].sort((a, b) => a.order - b.order));

    try {
      await this.db.shelves.put(shelf);
    } catch (error) {
      this.shelvesState.set(previous);
      throw error;
    }
  }

  async deleteShelf(id: string): Promise<void> {
    await this.init();
    const shelf = this.shelvesState().find((item) => item.id === id);
    if (shelf?.kind === 'favorites') {
      throw new Error('The favorites shelf cannot be deleted.');
    }

    const previousShelves = this.shelvesState();
    const previousBooks = this.booksState();
    const now = new Date().toISOString();
    const nextBooks = detachShelfFromBooks(previousBooks, id, now);

    this.shelvesState.set(previousShelves.filter((item) => item.id !== id));
    this.booksState.set(nextBooks);

    try {
      await this.db.transaction('rw', this.db.shelves, this.db.books, async () => {
        await this.db.shelves.delete(id);

        for (const [index, book] of nextBooks.entries()) {
          if (book !== previousBooks[index]) {
            await this.db.books.put(book);
          }
        }
      });
    } catch (error) {
      this.shelvesState.set(previousShelves);
      this.booksState.set(previousBooks);
      throw error;
    }
  }

  async saveLoan(loan: Loan): Promise<void> {
    await this.init();
    const previous = this.loansState();
    const exists = previous.some((item) => item.id === loan.id);
    const next = exists
      ? previous.map((item) => (item.id === loan.id ? loan : item))
      : [...previous, loan];

    this.loansState.set(next);

    try {
      await this.db.loans.put(loan);
    } catch (error) {
      this.loansState.set(previous);
      throw error;
    }
  }

  async deleteLoan(id: string): Promise<void> {
    await this.init();
    const previous = this.loansState();
    this.loansState.set(previous.filter((loan) => loan.id !== id));

    try {
      await this.db.loans.delete(id);
    } catch (error) {
      this.loansState.set(previous);
      throw error;
    }
  }

  async saveSettings(settings: UserSettings): Promise<void> {
    await this.init();
    const previous = this.settingsState();
    this.settingsState.set(settings);

    try {
      await this.db.meta.put({ key: 'settings', value: settings });
    } catch (error) {
      this.settingsState.set(previous);
      throw error;
    }
  }

  async getCover(bookId: string): Promise<Blob | string | null> {
    await this.init();
    const cover = await this.db.covers.get(bookId);
    return cover?.image ?? null;
  }

  async getCovers(bookIds: readonly string[]): Promise<Map<string, Blob | string | null>> {
    await this.init();
    const covers = new Map<string, Blob | string | null>();

    if (bookIds.length === 0) {
      return covers;
    }

    const records = await this.db.covers.bulkGet([...bookIds]);

    for (const [index, bookId] of bookIds.entries()) {
      covers.set(bookId, records[index]?.image ?? null);
    }

    return covers;
  }

  async getCachedCover(key: string): Promise<Blob | null> {
    await this.init();
    const cover = await this.db.cachedCovers.get(key);
    return cover?.image ?? null;
  }

  async saveCachedCover(key: string, bookId: string, url: string, image: Blob): Promise<void> {
    await this.init();
    await this.db.cachedCovers.put({
      key,
      bookId,
      url,
      image,
      storedAt: new Date().toISOString(),
    });
  }

  async deleteCachedCovers(bookId: string): Promise<void> {
    await this.init();
    await this.db.cachedCovers.where('bookId').equals(bookId).delete();
  }

  async saveCover(bookId: string, image: Blob): Promise<void> {
    await this.init();
    await this.db.covers.put({ bookId, image });
  }

  async deleteCover(bookId: string): Promise<void> {
    await this.init();
    await this.db.covers.delete(bookId);
  }

  async exportAll(): Promise<LibraryExport> {
    await this.init();
    const [books, shelves, loans, coverRecords] = await Promise.all([
      this.db.books.toArray(),
      this.db.shelves.toArray(),
      this.db.loans.toArray(),
      this.db.covers.toArray(),
    ]);

    const covers: Record<string, string> = {};
    for (const cover of coverRecords) {
      covers[cover.bookId] = await this.blobToDataUrl(cover.image);
    }

    return {
      version: LIBRARY_EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      books: books.map(normalizeStoredBook),
      shelves,
      loans,
      settings: this.settingsState(),
      covers,
    };
  }

  async importAll(data: LibraryExport, mode: ImportMode): Promise<void> {
    await this.init();
    await this.db.transaction(
      'rw',
      [
        this.db.books,
        this.db.shelves,
        this.db.loans,
        this.db.covers,
        this.db.cachedCovers,
        this.db.meta,
      ],
      async () => {
        if (mode === 'replace') {
          await Promise.all([
            this.db.books.clear(),
            this.db.shelves.clear(),
            this.db.loans.clear(),
            this.db.covers.clear(),
            this.db.cachedCovers.clear(),
          ]);
        }

        await this.db.books.bulkPut(data.books.map(normalizeStoredBook));
        await this.db.shelves.bulkPut(data.shelves);
        await this.db.loans.bulkPut(data.loans);
        await this.db.meta.put({ key: 'settings', value: data.settings });

        for (const [bookId, dataUrl] of Object.entries(data.covers)) {
          const image = dataUrlToBlob(dataUrl);
          await this.db.covers.put({ bookId, image });
        }
      },
    );

    await this.ensureDefaults();
    await this.loadAll();
  }

  async clearAll(): Promise<void> {
    await this.init();
    await this.db.transaction(
      'rw',
      [
        this.db.books,
        this.db.shelves,
        this.db.loans,
        this.db.covers,
        this.db.cachedCovers,
        this.db.meta,
      ],
      async () => {
        await Promise.all([
          this.db.books.clear(),
          this.db.shelves.clear(),
          this.db.loans.clear(),
          this.db.covers.clear(),
          this.db.cachedCovers.clear(),
          this.db.meta.clear(),
        ]);
      },
    );

    this.booksState.set([]);
    this.shelvesState.set([]);
    this.loansState.set([]);
    this.settingsState.set(createDefaultUserSettings());

    await this.ensureDefaults();
    await this.loadAll();
  }

  private async ensureDefaults(): Promise<void> {
    const [shelves, settings] = await Promise.all([
      this.db.shelves.toArray(),
      this.db.meta.get('settings'),
    ]);

    if (!shelves.some((shelf) => shelf.kind === 'favorites')) {
      await this.db.shelves.put(createFavoritesShelf(new Date().toISOString()));
    }

    if (!settings) {
      await this.db.meta.put({ key: 'settings', value: createDefaultUserSettings() });
    }
  }

  private async loadAll(): Promise<void> {
    const [books, shelves, loans, settings] = await Promise.all([
      this.db.books.toArray(),
      this.db.shelves.toArray(),
      this.db.loans.toArray(),
      this.db.meta.get('settings'),
    ]);

    this.booksState.set(books.map(normalizeStoredBook));
    this.shelvesState.set([...shelves].sort((a, b) => a.order - b.order));
    this.loansState.set(loans);
    this.settingsState.set(normalizeUserSettings(settings?.value));
  }

  private blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }
}
