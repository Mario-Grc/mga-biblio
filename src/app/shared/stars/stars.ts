import { Component, computed, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Icon } from '../icon/icon';

@Component({
  imports: [Icon, TranslocoPipe],
  selector: 'app-stars',
  styleUrl: './stars.scss',
  template: `
    @if (interactive()) {
      <span
        class="stars stars--interactive"
        role="group"
        [attr.aria-label]="'stars.group' | transloco"
      >
        @for (star of stars(); track star.value) {
          <button
            class="stars__button"
            type="button"
            [class.stars__star--filled]="star.filled"
            [attr.aria-label]="
              (star.value === 1 ? 'stars.rateOne' : 'stars.rateMany')
                | transloco: { count: star.value }
            "
            [attr.aria-pressed]="star.value === rating()"
            (click)="select(star.value)"
          >
            <app-icon [name]="star.filled ? 'star-fill' : 'star'" />
          </button>
        }
      </span>
    } @else {
      <span class="stars">
        <span class="visually-hidden">
          {{ 'library.rating' | transloco: { rating: rating(), max: max() } }}
        </span>
        @for (star of stars(); track star.value) {
          <span class="stars__star" [class.stars__star--filled]="star.filled" aria-hidden="true">
            <app-icon [name]="star.filled ? 'star-fill' : 'star'" />
          </span>
        }
      </span>
    }
  `,
})
export class Stars {
  readonly rating = input.required<number>();
  readonly max = input(5);
  readonly interactive = input(false);
  readonly rated = output<number | null>();

  readonly stars = computed(() =>
    Array.from({ length: this.max() }, (_, index) => ({
      value: index + 1,
      filled: index < this.rating(),
    })),
  );

  select(value: number): void {
    this.rated.emit(this.rating() === value ? null : value);
  }
}
