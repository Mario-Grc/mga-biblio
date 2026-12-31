import { Component, computed, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { CoverService } from '../../core/covers/cover.service';
import { sizedOpenLibraryCoverUrl } from '../../core/covers/open-library-url';
import type { Book } from '../../core/models';
import { StatusPill } from '../status-pill/status-pill';

export type CoverSubject = Pick<Book, 'id' | 'title' | 'authors' | 'cover'>;
export type CoverSize = 'thumb' | 'detail';

const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 1000;

@Component({
  imports: [StatusPill, TranslocoPipe],
  selector: 'app-cover',
  styleUrl: './cover.scss',
  template: `
    <div class="cover">
      @if (url(); as src) {
        <img
          [src]="src"
          [alt]="book().title"
          [loading]="priority() ? 'eager' : 'lazy'"
          [attr.fetchpriority]="priority() ? 'high' : null"
          decoding="async"
          (load)="onLoad()"
          (error)="onError()"
        />
      } @else {
        <span class="cover__fallback">
          <span class="cover__fallback-title">{{ book().title }}</span>
          @if (authorLine()) {
            <span class="cover__fallback-authors">{{ authorLine() }}</span>
          }
        </span>
      }

      @if (borrowed()) {
        <app-status-pill class="cover__badge" [label]="'library.borrowed' | transloco" />
      } @else if (lent()) {
        <app-status-pill class="cover__badge" [label]="'library.lent' | transloco" />
      }
    </div>
  `,
})
export class Cover {
  readonly book = input.required<CoverSubject>();
  readonly lent = input(false);
  /** A book someone lent to us (LOAN-07); the borrowed badge replaces the lent one. */
  readonly borrowed = input(false);
  // The first cover of a list is usually the LCP image, so it must not be lazy (NG0913).
  readonly priority = input(false);
  /** Thumbnails download the medium Open Library cover; the detail page keeps the large one. */
  readonly size = input<CoverSize>('thumb');
  readonly failed = signal(false);

  private readonly covers = inject(CoverService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly customUrl = signal<string | null>(null);
  private readonly remoteCachedUrl = signal<string | null>(null);
  private readonly attempts = signal(0);
  private request = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;

  readonly url = computed(() => {
    const cover = this.book().cover;

    if (cover.kind === 'remote') {
      if (this.failed()) {
        return null;
      }

      const cached = this.size() === 'thumb' ? this.remoteCachedUrl() : null;

      if (cached) {
        return cached;
      }

      const sized = sizedOpenLibraryCoverUrl(cover.url, this.size() === 'detail' ? 'L' : 'M');
      const attempt = this.attempts();

      if (attempt === 0) {
        return sized;
      }

      return sized.includes('?') ? `${sized}&r=${attempt}` : `${sized}?r=${attempt}`;
    }

    if (cover.kind === 'custom') {
      return this.customUrl();
    }

    return null;
  });

  readonly authorLine = computed(() => this.book().authors.join(', '));

  constructor() {
    this.destroyRef.onDestroy(() => this.clearRetryTimer());

    effect(() => {
      const book = this.book();
      const cover = book.cover;
      const request = ++this.request;

      this.clearRetryTimer();
      this.failed.set(false);
      this.attempts.set(0);
      this.customUrl.set(null);
      this.remoteCachedUrl.set(null);

      if (cover.kind === 'remote' && this.size() === 'thumb' && book.id) {
        const sized = sizedOpenLibraryCoverUrl(cover.url, 'M');

        void this.covers
          .resolveRemoteCached(book.id, sized, false)
          .then((url) => {
            if (request === this.request && url) {
              this.remoteCachedUrl.set(url);
            }
          })
          .catch(() => undefined);
        return;
      }

      if (cover.kind !== 'custom' || !book.id) {
        return;
      }

      void this.covers
        .resolveCustom(book.id)
        .then((url) => {
          if (request === this.request) {
            this.customUrl.set(url);
          }
        })
        .catch(() => {
          if (request === this.request) {
            this.customUrl.set(null);
          }
        });
    });
  }

  protected onLoad(): void {
    const book = this.book();
    const cover = book.cover;

    if (cover.kind !== 'remote' || this.size() !== 'thumb' || !book.id || this.remoteCachedUrl()) {
      return;
    }

    const sized = sizedOpenLibraryCoverUrl(cover.url, 'M');

    // The image is already on screen (and usually in the service-worker
    // cache); store a local copy so the next visit needs no network.
    void this.covers.resolveRemoteCached(book.id, sized, true).catch(() => undefined);
  }

  protected onError(): void {
    const attempt = this.attempts();

    this.failed.set(true);

    if (attempt >= MAX_RETRIES) {
      return;
    }

    this.clearRetryTimer();
    this.retryTimer = setTimeout(
      () => {
        this.retryTimer = null;
        this.attempts.update((value) => value + 1);
        this.failed.set(false);
      },
      RETRY_DELAY_MS * (attempt + 1),
    );
  }

  private clearRetryTimer(): void {
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }
}
