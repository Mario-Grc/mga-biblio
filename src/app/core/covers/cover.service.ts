import { inject, Service } from '@angular/core';
import { LibraryRepository } from '../repositories/library.repository';

/**
 * Resolves custom covers stored outside the book document.
 * Object URLs are cached per book and revoked when the cover changes.
 */
@Service()
export class CoverService {
  private readonly repository = inject(LibraryRepository);
  private readonly cache = new Map<string, string | null>();
  private readonly pending = new Map<string, Promise<string | null>>();

  async resolveCustom(bookId: string): Promise<string | null> {
    const cached = this.cache.get(bookId);

    if (cached !== undefined) {
      return cached;
    }

    const inFlight = this.pending.get(bookId);

    if (inFlight) {
      return inFlight;
    }

    const request = this.load(bookId).finally(() => this.pending.delete(bookId));
    this.pending.set(bookId, request);
    return request;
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
      const request = loadAll
        .then(() => this.cache.get(bookId) ?? null)
        .finally(() => this.pending.delete(bookId));
      this.pending.set(bookId, request);
    }

    await loadAll;
  }

  invalidate(bookId: string): void {
    const url = this.cache.get(bookId);

    if (url?.startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }

    this.cache.delete(bookId);
    this.pending.delete(bookId);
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

  private toObjectUrl(cover: Blob | string | null): string | null {
    return typeof cover === 'string' ? cover : cover ? URL.createObjectURL(cover) : null;
  }
}
