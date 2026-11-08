import { Component, computed, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { Book } from '../../core/models';
import { StatusPill } from '../status-pill/status-pill';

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
          loading="lazy"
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
  readonly book = input.required<Book>();
  readonly lent = input(false);
  readonly failed = signal(false);

  readonly url = computed(() => {
    const cover = this.book().cover;
    return cover.kind === 'remote' && !this.failed() ? cover.url : null;
  });

  readonly authorLine = computed(() => this.book().authors.join(', '));
}
