import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { LibraryRepository } from '../repositories/library.repository';
import type { Book } from '../models';
import { CoverImageService } from './cover-image.service';
import { CoverService } from './cover.service';

const BOOK_ID = 'book-1';
const URL_ = 'https://covers.openlibrary.org/b/isbn/9788497592208-M.jpg?default=false';
const KEY = `${BOOK_ID}|${URL_}`;

class StubRepository {
  readonly stored = new Map<string, Blob>();
  readonly getCachedCover = vi.fn(async (key: string) => this.stored.get(key) ?? null);
  readonly saveCachedCover = vi.fn(
    async (key: string, _bookId: string, _url: string, image: Blob) => {
      this.stored.set(key, image);
    },
  );
  readonly deleteCachedCovers = vi.fn(async (bookId: string) => {
    for (const key of [...this.stored.keys()]) {
      if (key.startsWith(`${bookId}|`)) {
        this.stored.delete(key);
      }
    }
  });
  readonly getCover = vi.fn(async () => null);
  readonly getCovers = vi.fn(async () => new Map<string, Blob | string | null>());
  readonly saveCover = vi.fn(async () => undefined);
  readonly deleteCover = vi.fn(async () => undefined);
  readonly patchBook = vi.fn(async () => undefined);
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function imageResponse(blob: Blob) {
  return {
    ok: true,
    headers: { get: () => null },
    blob: async () => blob,
  } as unknown as Response;
}

describe('CoverService remote cache', () => {
  let repository: StubRepository;
  let service: CoverService;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    repository = new StubRepository();
    fetchMock = vi.fn();

    let counter = 0;
    Object.defineProperty(URL, 'createObjectURL', {
      value: vi.fn(() => `blob:cover-${++counter}`),
      configurable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
    vi.stubGlobal('fetch', fetchMock);

    TestBed.configureTestingModule({
      providers: [
        { provide: LibraryRepository, useValue: repository },
        {
          provide: CoverImageService,
          useValue: { prepareCover: vi.fn(async () => new Blob(['img'], { type: 'image/jpeg' })) },
        },
      ],
    });
    service = TestBed.inject(CoverService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
  });

  it('serves a stored cover without fetching', async () => {
    repository.stored.set(KEY, new Blob(['img'], { type: 'image/jpeg' }));

    await expect(service.resolveRemoteCached(BOOK_ID, URL_, false)).resolves.toBe('blob:cover-1');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('downloads after a lookup-only request misses instead of dropping the download', async () => {
    const lookup = deferred<Blob | null>();
    repository.getCachedCover.mockImplementationOnce(() => lookup.promise);
    fetchMock.mockResolvedValue(imageResponse(new Blob(['img'], { type: 'image/jpeg' })));

    const lookupResult = service.resolveRemoteCached(BOOK_ID, URL_, false);
    const downloadResult = service.resolveRemoteCached(BOOK_ID, URL_, true);

    lookup.resolve(null);

    await expect(lookupResult).resolves.toBeNull();
    await expect(downloadResult).resolves.toBe('blob:cover-1');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(repository.saveCachedCover).toHaveBeenCalledTimes(1);
  });

  it('does not store or remember a download that finishes after invalidate', async () => {
    const pendingFetch = deferred<Response>();
    fetchMock.mockReturnValue(pendingFetch.promise);

    const result = service.resolveRemoteCached(BOOK_ID, URL_, true);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    service.invalidate(BOOK_ID);
    pendingFetch.resolve(imageResponse(new Blob(['img'], { type: 'image/jpeg' })));

    await expect(result).resolves.toBeNull();
    expect(repository.saveCachedCover).not.toHaveBeenCalled();
  });

  it('does not retry a failed download again within the session', async () => {
    fetchMock.mockResolvedValue({ ok: false, headers: { get: () => null } } as unknown as Response);

    await expect(service.resolveRemoteCached(BOOK_ID, URL_, true)).resolves.toBeNull();
    await expect(service.resolveRemoteCached(BOOK_ID, URL_, true)).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  function book(overrides: Partial<Book> = {}): Book {
    return {
      id: BOOK_ID,
      title: 'Cien años de soledad',
      authors: ['Gabriel García Márquez'],
      cover: { kind: 'none' },
      genres: [],
      ownership: 'owned',
      readingStatus: 'pending',
      shelfIds: [],
      tags: [],
      source: 'manual',
      addedAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      review: 'incomplete',
      ...overrides,
    };
  }

  it('replaceCustomCover saves the blob, then patches the cover and clears review', async () => {
    const order: string[] = [];
    repository.saveCover.mockImplementation(async () => {
      order.push('save');
    });
    repository.patchBook.mockImplementation(async () => {
      order.push('patch');
    });

    await service.replaceCustomCover(book(), new File(['x'], 'c.jpg', { type: 'image/jpeg' }));

    expect(order).toEqual(['save', 'patch']);
    expect(repository.patchBook).toHaveBeenCalledWith(BOOK_ID, {
      cover: { kind: 'custom' },
      coverOriginal: { kind: 'none' },
      review: undefined,
    });
  });

  it('restoreOriginalCover deletes the blob, then patches the original cover', async () => {
    const order: string[] = [];
    repository.deleteCover.mockImplementation(async () => {
      order.push('delete');
    });
    repository.patchBook.mockImplementation(async () => {
      order.push('patch');
    });

    await service.restoreOriginalCover(
      book({
        cover: { kind: 'custom' },
        coverOriginal: { kind: 'remote', url: URL_ },
        review: undefined,
      }),
    );

    expect(order).toEqual(['delete', 'patch']);
    expect(repository.patchBook).toHaveBeenCalledWith(BOOK_ID, {
      cover: { kind: 'remote', url: URL_ },
      coverOriginal: undefined,
    });
  });

  it('chooseRemoteCover patches the remote cover and clears review', async () => {
    const chosen = 'https://covers.openlibrary.org/b/id/10329465-L.jpg?default=false';

    await service.chooseRemoteCover(book({ cover: { kind: 'none' } }), chosen);

    expect(repository.patchBook).toHaveBeenCalledWith(BOOK_ID, {
      cover: { kind: 'remote', url: chosen },
      coverOriginal: undefined,
      review: undefined,
    });
    expect(repository.deleteCover).not.toHaveBeenCalled();
    expect(repository.deleteCachedCovers).toHaveBeenCalledWith(BOOK_ID);
  });

  it('chooseRemoteCover deletes a custom cover after patching the remote one', async () => {
    const order: string[] = [];
    repository.patchBook.mockImplementation(async () => {
      order.push('patch');
    });
    repository.deleteCover.mockImplementation(async () => {
      order.push('delete');
    });
    const chosen = 'https://covers.openlibrary.org/b/id/10329465-L.jpg?default=false';

    await service.chooseRemoteCover(
      book({
        cover: { kind: 'custom' },
        coverOriginal: { kind: 'remote', url: URL_ },
        review: undefined,
      }),
      chosen,
    );

    expect(order).toEqual(['patch', 'delete']);
    expect(repository.patchBook).toHaveBeenCalledWith(BOOK_ID, {
      cover: { kind: 'remote', url: chosen },
      coverOriginal: undefined,
    });
    expect(repository.deleteCover).toHaveBeenCalledWith(BOOK_ID);
  });

  it('chooseRemoteCover tolerates a failed cleanup of the custom cover', async () => {
    repository.deleteCover.mockRejectedValueOnce(new Error('offline'));
    const chosen = 'https://covers.openlibrary.org/b/id/10329465-L.jpg?default=false';

    await expect(
      service.chooseRemoteCover(
        book({
          cover: { kind: 'custom' },
          coverOriginal: { kind: 'remote', url: URL_ },
          review: undefined,
        }),
        chosen,
      ),
    ).resolves.toBeUndefined();
    expect(repository.patchBook).toHaveBeenCalledWith(BOOK_ID, {
      cover: { kind: 'remote', url: chosen },
      coverOriginal: undefined,
    });
    expect(repository.deleteCachedCovers).toHaveBeenCalledWith(BOOK_ID);
  });

  it('chooseRemoteCover propagates a save failure and keeps the custom cover intact', async () => {
    const failure = new Error('quota');
    repository.patchBook.mockRejectedValueOnce(failure);
    const chosen = 'https://covers.openlibrary.org/b/id/10329465-L.jpg?default=false';

    await expect(
      service.chooseRemoteCover(
        book({
          cover: { kind: 'custom' },
          coverOriginal: { kind: 'remote', url: URL_ },
        }),
        chosen,
      ),
    ).rejects.toBe(failure);
    expect(repository.deleteCover).not.toHaveBeenCalled();
  });

  it('chooseRemoteCover keeps the review flag when the book is still incomplete', async () => {
    const chosen = 'https://covers.openlibrary.org/b/id/10329465-L.jpg?default=false';

    await service.chooseRemoteCover(book({ title: '', authors: [] }), chosen);

    expect(repository.patchBook).toHaveBeenCalledWith(BOOK_ID, {
      cover: { kind: 'remote', url: chosen },
      coverOriginal: undefined,
    });
  });
});
