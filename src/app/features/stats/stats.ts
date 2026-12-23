import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormatService } from '../../core/i18n/format.service';
import { LibraryRepository } from '../../core/repositories/library.repository';
import {
  averageRatingInYear,
  defaultYear,
  readingInYear,
  readingSummary,
  readsByMonth,
  yearOptions,
  type YearChoice,
} from '../../core/statistics/statistics';
import { EmptyState } from '../../shared/empty-state/empty-state';

interface MonthBar {
  label: string;
  count: number;
  /** Bar height as a percentage of the tallest month (0 when all are zero). */
  heightPercent: number;
}

@Component({
  imports: [EmptyState, RouterLink, TranslocoPipe],
  selector: 'app-stats',
  styleUrl: './stats.scss',
  templateUrl: './stats.html',
})
export class Stats {
  private readonly repository = inject(LibraryRepository);
  readonly format = inject(FormatService);

  readonly ready = this.repository.ready;
  readonly initializationError = this.repository.initializationError;

  readonly summary = computed(() => readingSummary(this.repository.books()));

  /** Period chosen in the selector; null means "the default year". */
  private readonly pickedYear = signal<YearChoice | null>(null);

  readonly years = computed(() => yearOptions(this.repository.books(), new Date().getFullYear()));

  readonly year = computed(() =>
    defaultYear(this.repository.books(), this.pickedYear(), new Date().getFullYear()),
  );

  /** The year without thousands grouping: "2026", never "2,026" (empty for "all years"). */
  readonly yearText = computed(() => {
    const year = this.year();

    return typeof year === 'number' ? this.format.formatNumber(year, { useGrouping: false }) : '';
  });

  readonly yearSummary = computed(() => readingInYear(this.repository.books(), this.year()));
  readonly periodRating = computed(() => averageRatingInYear(this.repository.books(), this.year()));

  readonly pagesText = computed(() => this.format.formatNumber(this.yearSummary().pagesRead));
  readonly averageText = computed(() => {
    const average = this.periodRating().averageRating;

    return average === null
      ? null
      : this.format.formatNumber(average, {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        });
  });

  readonly months = computed<MonthBar[]>(() => {
    const year = this.year();
    const counts =
      typeof year === 'number'
        ? readsByMonth(this.repository.books(), year)
        : Array.from({ length: 12 }, () => 0);
    const max = Math.max(...counts);

    return counts.map((count, month) => ({
      label: this.format
        .formatDate(new Date(2000, month, 1), { month: 'short' })
        .replace(/\.$/, '')
        .trim(),
      count,
      heightPercent: max > 0 ? (count / max) * 100 : 0,
    }));
  });

  onYearChange(event: Event): void {
    if (!(event.target instanceof HTMLSelectElement) || event.target.value === '') {
      return;
    }

    if (event.target.value === 'all') {
      this.pickedYear.set('all');
      return;
    }

    const value = Number(event.target.value);

    if (Number.isInteger(value)) {
      this.pickedYear.set(value);
    }
  }

  retryInitialization(): void {
    void this.repository.init().catch(() => undefined);
  }
}
