import { Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  imports: [TranslocoPipe],
  selector: 'app-stars',
  styleUrl: './stars.scss',
  template: `
    <span class="stars">
      <span class="visually-hidden">
        {{ 'library.rating' | transloco: { rating: rating(), max: max() } }}
      </span>
      @for (filled of stars(); track $index) {
        <span class="stars__star" [class.stars__star--filled]="filled" aria-hidden="true">★</span>
      }
    </span>
  `,
})
export class Stars {
  readonly rating = input.required<number>();
  readonly max = input(5);
  readonly stars = computed(() =>
    Array.from({ length: this.max() }, (_, index) => index < this.rating()),
  );
}
