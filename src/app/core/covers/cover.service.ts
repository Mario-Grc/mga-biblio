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
    const url = typeof cover === 'string' ? cover : cover ? URL.createObjectURL(cover) : null;

    this.cache.set(bookId, url);
    return url;
  }
}
