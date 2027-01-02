import { inject, Service } from '@angular/core';
import { reviewClearPatch } from '../library/book-lookup';
import type { Book } from '../models';
import { LibraryRepository } from '../repositories/library.repository';
import { customCoverPatch, remoteCoverPatch, restoredCoverPatch } from './cover-actions';
import { CoverImageService } from './cover-image.service';

const MAX_REMOTE_DOWNLOADS = 3;
const MAX_DOWNLOAD_QUEUE = 100;
const MAX_CACHED_COVER_BYTES = 1024 * 1024;
const DOWNLOAD_TIMEOUT_MS = 15_000;

/**
 * Resolves custom covers stored outside the book document.
 * Object URLs are cached per book and revoked when the cover changes.
 *
 * Remote covers get the same treatment as a disposable cache: the first
 * time a thumbnail is shown its image is downloaded in the background and
 * stored in IndexedDB, so later visits load it locally. Failures are not
 * fatal — callers fall back to the remote URL.
 */
@Service()
export class CoverService {
  private readonly repository = inject(LibraryRepository);
  private readonly image = inject(CoverImageService);
  private readonly cache = new Map<string, string | null>();
  private readonly pending = new Map<string, Promise<string | null>>();
  private readonly remoteCache = new Map<string, string>();
  private readonly remotePending = new Map<string, Promise<string | null>>();
  private readonly failedRemoteKeys = new Set<string>();
  private readonly remoteGenerations = new Map<string, number>();
  private globalGeneration = 0;
  private readonly downloadQueue: Array<() => Promise<void>> = [];
  private activeDownloads = 0;

  async resolveCustom(bookId: string): Promise<string | null> {
    const cached = this.cache.get(bookId);

    if (cached !== undefined) {
      return cached;
    }

    const inFlight = this.pending.get(bookId);

    if (inFlight) {
      return inFlight;
    }

    return this.trackPending(this.pending, bookId, this.load(bookId));
  }

  /**
   * Loads a whole batch of custom covers in a single repository round trip
   * and warms the cache, so list views do not resolve them one by one.
   */
  async preload(bookIds: readonly string[]): Promise<void> {
    const missing = [...new Set(bookIds)].filter(
      (bookId) => bookId && !this.cache.has(bookId) && !this.pending.has(bookId),
    );

    if (missing.length === 0) {
      return;
    }

    const loadAll = this.loadMany(missing).catch(() => undefined);

    for (const bookId of missing) {
      this.trackPending(
        this.pending,
        bookId,
        loadAll.then(() => this.cache.get(bookId) ?? null),
      );
    }

    await loadAll;
  }

  /**
   * Returns a local object URL for a remote thumbnail. With `download`
   * false it only checks the local cache; with true a miss downloads the
   * image (usually already held by the service worker after the `<img>`
   * loaded) and stores it for the next visit. Resolves to null on a cache
   * miss or a failed download, so callers keep using the remote URL.
   */
  async resolveRemoteCached(bookId: string, url: string, download = false): Promise<string | null> {
    const key = this.remoteCacheKey(bookId, url);
    const cached = this.remoteCache.get(key);

    if (cached !== undefined) {
      return cached;
    }

    const inFlight = this.remotePending.get(key);

    if (inFlight) {
      // A lookup-only request may be running instead of a download; once it
      // settles without a hit, retry with the download enabled.
      return download
        ? inFlight.then((value) => value ?? this.resolveRemoteCached(bookId, url, true))
        : inFlight;
    }

    return this.trackPending(this.remotePending, key, this.loadRemote(key, bookId, url, download));
  }

  invalidate(bookId: string): void {
    const url = this.cache.get(bookId);

    if (url?.startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }

    this.cache.delete(bookId);
    this.pending.delete(bookId);
    this.remoteGenerations.set(bookId, (this.remoteGenerations.get(bookId) ?? 0) + 1);

    const prefix = `${bookId}|`;

    for (const [key, remoteUrl] of this.remoteCache) {
      if (key.startsWith(prefix)) {
        URL.revokeObjectURL(remoteUrl);
        this.remoteCache.delete(key);
      }
    }

    this.deleteByPrefix(this.remotePending, prefix);
    this.deleteByPrefix(this.failedRemoteKeys, prefix);

    void this.repository.deleteCachedCovers(bookId).catch(() => undefined);
  }

  /**
   * Stores an uploaded image as the book's own cover and points the book at
   * it (BOOK-17), clearing the review flag if the book becomes complete.
   * Shared by the detail page and the edit dialog so both behave the same.
   */
  async replaceCustomCover(book: Book, file: File): Promise<void> {
    const blob = await this.image.prepareCover(file);
    await this.repository.saveCover(book.id, blob);
    this.invalidate(book.id);

    const cover = customCoverPatch(book);
    await this.repository.patchBook(book.id, {
      ...cover,
      ...reviewClearPatch(book, cover),
    });
  }

  /** Removes the book's own cover and restores the source one (or none). */
  async restoreOriginalCover(book: Book): Promise<void> {
    await this.repository.deleteCover(book.id);
    this.invalidate(book.id);

    const cover = restoredCoverPatch(book);
    await this.repository.patchBook(book.id, {
      ...cover,
      ...reviewClearPatch(book, cover),
    });
  }

  /**
   * Sets a remote cover chosen from the metadata sources. The book is
   * patched first so a failed save leaves the previous cover intact; the
   * custom image is removed afterwards as best-effort cleanup and the
   * cached cover is always refreshed once the patch succeeds.
   */
  async chooseRemoteCover(book: Book, url: string): Promise<void> {
    const cover = remoteCoverPatch(url);
    await this.repository.patchBook(book.id, {
      ...cover,
      ...reviewClearPatch(book, cover),
    });

    try {
      if (book.cover.kind === 'custom') {
        await this.repository.deleteCover(book.id);
      }
    } catch {
      // The book no longer references the custom blob; leaving it stored is harmless.
    } finally {
      this.invalidate(book.id);
    }
  }

  invalidateAll(): void {
    this.globalGeneration++;

    for (const url of this.cache.values()) {
      if (url?.startsWith('blob:')) {
        URL.revokeObjectURL(url);
      }
    }

    for (const url of this.remoteCache.values()) {
      URL.revokeObjectURL(url);
    }

    this.cache.clear();
    this.pending.clear();
    this.remoteCache.clear();
    this.remotePending.clear();
    this.failedRemoteKeys.clear();
  }

  private remoteCacheKey(bookId: string, url: string): string {
    return `${bookId}|${url}`;
  }

  /**
   * Registers an in-flight request and removes it once settled — but only
   * if it is still the registered one (an `invalidate` may have replaced it).
   */
  private trackPending(
    pending: Map<string, Promise<string | null>>,
    key: string,
    request: Promise<string | null>,
  ): Promise<string | null> {
    pending.set(key, request);

    const cleanup = () => {
      if (pending.get(key) === request) {
        pending.delete(key);
      }
    };

    void request.then(cleanup, cleanup);
    return request;
  }

  private deleteByPrefix(
    container: { keys(): Iterable<string>; delete(key: string): boolean },
    prefix: string,
  ): void {
    for (const key of [...container.keys()]) {
      if (key.startsWith(prefix)) {
        container.delete(key);
      }
    }
  }

  private remoteGeneration(bookId: string): string {
    return `${this.globalGeneration}:${this.remoteGenerations.get(bookId) ?? 0}`;
  }

  private async load(bookId: string): Promise<string | null> {
    const cover = await this.repository.getCover(bookId);
    const url = this.toObjectUrl(cover);

    this.cache.set(bookId, url);
    return url;
  }

  private async loadMany(bookIds: readonly string[]): Promise<void> {
    const covers = await this.repository.getCovers(bookIds);

    for (const bookId of bookIds) {
      this.cache.set(bookId, this.toObjectUrl(covers.get(bookId) ?? null));
    }
  }

  private async loadRemote(
    key: string,
    bookId: string,
    url: string,
    download: boolean,
  ): Promise<string | null> {
    const generation = this.remoteGeneration(bookId);

    try {
      const stored = await this.repository.getCachedCover(key);

      if (stored) {
        return this.rememberRemote(key, bookId, generation, stored);
      }

      if (!download || this.failedRemoteKeys.has(key)) {
        return null;
      }

      const downloaded = await this.enqueueDownload(url);

      if (!downloaded) {
        this.failedRemoteKeys.add(key);
        return null;
      }

      if (this.remoteGeneration(bookId) !== generation) {
        return null;
      }

      await this.repository.saveCachedCover(key, bookId, url, downloaded).catch(() => undefined);

      if (this.remoteGeneration(bookId) !== generation) {
        return null;
      }

      return this.rememberRemote(key, bookId, generation, downloaded);
    } catch {
      if (download) {
        this.failedRemoteKeys.add(key);
      }
      return null;
    }
  }

  private rememberRemote(
    key: string,
    bookId: string,
    generation: string,
    image: Blob,
  ): string | null {
    if (this.remoteGeneration(bookId) !== generation) {
      return null;
    }

    const previous = this.remoteCache.get(key);

    if (previous) {
      URL.revokeObjectURL(previous);
    }

    const url = URL.createObjectURL(image);

    this.remoteCache.set(key, url);
    return url;
  }

  private enqueueDownload(url: string): Promise<Blob | null> {
    if (this.downloadQueue.length >= MAX_DOWNLOAD_QUEUE) {
      return Promise.resolve(null);
    }

    return new Promise((resolve) => {
      const run = async () => {
        this.activeDownloads++;

        try {
          resolve(await this.fetchImage(url));
        } catch {
          resolve(null);
        } finally {
          this.activeDownloads--;
          this.pumpDownloadQueue();
        }
      };

      this.downloadQueue.push(run);
      this.pumpDownloadQueue();
    });
  }

  private pumpDownloadQueue(): void {
    while (this.activeDownloads < MAX_REMOTE_DOWNLOADS && this.downloadQueue.length > 0) {
      void this.downloadQueue.shift()?.();
    }
  }

  private async fetchImage(url: string): Promise<Blob | null> {
    if (typeof fetch !== 'function') {
      return null;
    }

    const timeout =
      typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
        ? AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS)
        : undefined;
    const response = await fetch(url, timeout ? { signal: timeout } : undefined);

    if (!response.ok) {
      return null;
    }

    const contentLength = Number(response.headers.get('content-length'));

    if (Number.isFinite(contentLength) && contentLength > MAX_CACHED_COVER_BYTES) {
      return null;
    }

    const blob = await response.blob();

    if (blob.size === 0 || blob.size > MAX_CACHED_COVER_BYTES) {
      return null;
    }

    if (blob.type && !blob.type.startsWith('image/')) {
      return null;
    }

    return blob;
  }

  private toObjectUrl(cover: Blob | string | null): string | null {
    return typeof cover === 'string' ? cover : cover ? URL.createObjectURL(cover) : null;
  }
}
