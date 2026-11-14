import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { CoverService } from '../../core/covers/cover.service';
import type { Book } from '../../core/models';
import { StatusPill } from '../status-pill/status-pill';

export type CoverSubject = Pick<Book, 'id' | 'title' | 'authors' | 'cover'>;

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
          (error)="failed.set(true)"
        />
      } @else {
        <span class="cover__fallback">
          <span class="cover__fallback-title">{{ book().title }}</span>
          @if (authorLine()) {
            <span class="cover__fallback-authors">{{ authorLine() }}</span>
          }
        </span>
      }

      @if (lent()) {
        <app-status-pill class="cover__badge" [label]="'library.lent' | transloco" />
      }
    </div>
  `,
})
export class Cover {
  readonly book = input.required<CoverSubject>();
  readonly lent = input(false);
  // The first cover of a list is usually the LCP image, so it must not be lazy (NG0913).
  readonly priority = input(false);
  readonly failed = signal(false);

  private readonly covers = inject(CoverService);
  private readonly customUrl = signal<string | null>(null);
  private request = 0;

  readonly url = computed(() => {
    const cover = this.book().cover;

    if (cover.kind === 'remote') {
      return this.failed() ? null : cover.url;
    }

    if (cover.kind === 'custom') {
      return this.customUrl();
    }

    return null;
  });

  readonly authorLine = computed(() => this.book().authors.join(', '));

  constructor() {
    effect(() => {
      const book = this.book();
      const cover = book.cover;
      const request = ++this.request;

      this.failed.set(false);

      if (cover.kind !== 'custom' || !book.id) {
        this.customUrl.set(null);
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
}
