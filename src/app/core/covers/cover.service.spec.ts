import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { LibraryRepository } from '../repositories/library.repository';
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
      providers: [{ provide: LibraryRepository, useValue: repository }],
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
});
