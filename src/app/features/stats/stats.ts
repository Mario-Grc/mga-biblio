import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { FormatService } from '../../core/i18n/format.service';
import { normalizeReadingGoals, readingGoalForYear } from '../../core/models';
import { LibraryRepository } from '../../core/repositories/library.repository';
import {
  averageRatingInYear,
  bookCuriosities,
  decadeDistribution,
  defaultYear,
  formatDistribution,
  genreDistribution,
  languageDistribution,
  ratingDistribution,
  readingChallenge,
  readingInYear,
  readingSummary,
  readsByMonth,
  repeatedAuthors,
  yearOptions,
  type DistributionEntry,
  type ReadingChallenge,
  type YearChoice,
} from '../../core/statistics/statistics';
import { Cover } from '../../shared/cover/cover';
import { EmptyState } from '../../shared/empty-state/empty-state';
import { RepositoryState } from '../../shared/repository-state/repository-state';
import { ProgressBar } from '../../shared/progress-bar/progress-bar';

interface YearChallengeItem {
  year: number;
  challenge: ReadingChallenge;
}

interface DistributionBar {
  /** Stable row identity (the distribution key), unique even if two codes share a label. */
  key: string;
  label: string;
  count: number;
  /** Width as a percentage of the largest bar in the section. */
  percent: number;
}

interface DistributionSection {
  id: string;
  titleKey: string;
  noteKey?: string;
  bars: DistributionBar[];
}

interface MonthBar {
  label: string;
  /** Month of the year, 0 (January) to 11 (December). */
  month: number;
  /** Long period name for the link label ("January 2026"); empty for all years. */
  periodLabel: string;
  count: number;
  /** Bar height as a percentage of the tallest month (0 when all are zero). */
  heightPercent: number;
}

@Component({
  imports: [Cover, EmptyState, ProgressBar, RepositoryState, RouterLink, TranslocoPipe],
  selector: 'app-stats',
  styleUrl: './stats.scss',
  templateUrl: './stats.html',
})
export class Stats {
  private readonly repository = inject(LibraryRepository);
  private readonly transloco = inject(TranslocoService);
  readonly format = inject(FormatService);

  readonly ready = this.repository.ready;
  readonly initializationError = this.repository.initializationError;

  readonly summary = computed(() => readingSummary(this.repository.books()));

  /** Period chosen in the selector; null means "the default year". */
  private readonly pickedYear = signal<YearChoice | null>(null);

  /** Years that only have a saved goal still appear in the selector. */
  private readonly goalYears = computed(() =>
    (this.repository.settings().readingGoals ?? []).map((goal) => goal.year),
  );

  readonly years = computed(() =>
    yearOptions(this.repository.books(), new Date().getFullYear(), this.goalYears()),
  );

  readonly year = computed(() =>
    defaultYear(
      this.repository.books(),
      this.pickedYear(),
      new Date().getFullYear(),
      this.goalYears(),
    ),
  );

  /** The year without thousands grouping: "2026", never "2,026" (empty for "all years"). */
  readonly yearText = computed(() => {
    const year = this.year();

    return typeof year === 'number' ? this.format.formatNumber(year, { useGrouping: false }) : '';
  });

  readonly yearSummary = computed(() => readingInYear(this.repository.books(), this.year()));
  readonly periodRating = computed(() => averageRatingInYear(this.repository.books(), this.year()));

  /**
   * Annual challenge (STAT-03): each saved goal belongs to its own year, so
   * the detail only shows when exactly that year is chosen. For "all years"
   * yearChallenges lists every saved year instead.
   */
  readonly challenge = computed(() => {
    const year = this.year();

    if (typeof year !== 'number') {
      return null;
    }

    const goal = readingGoalForYear(this.repository.settings(), year);

    return goal && goal.target > 0
      ? readingChallenge(this.repository.books(), year, goal.target)
      : null;
  });

  readonly yearChallenges = computed<YearChallengeItem[]>(() => {
    if (this.year() !== 'all') {
      return [];
    }

    const books = this.repository.books();

    return normalizeReadingGoals(this.repository.settings().readingGoals).map((goal) => {
      const challenge = readingChallenge(books, goal.year, goal.target);

      return { year: goal.year, challenge };
    });
  });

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
    const counts = readsByMonth(this.repository.books(), this.year());
    const max = Math.max(...counts);
    const year = this.year();

    return counts.map((count, month) => ({
      label: this.format
        .formatDate(new Date(2000, month, 1), { month: 'short' })
        .replace(/\.$/, '')
        .trim(),
      month,
      // Not capitalized: it is used mid-sentence ("View books from January 2026"
      // / "Ver los libros de enero de 2026"), where Spanish keeps it lowercase.
      periodLabel:
        typeof year === 'number'
          ? this.format.formatDate(new Date(year, month, 1), {
              month: 'long',
              year: 'numeric',
            })
          : '',
      count,
      heightPercent: max > 0 ? (count / max) * 100 : 0,
    }));
  });

  /**
   * Link from the first summary card to the finished readings (STAT-09):
   * the chosen year, or every year grouped by year. Null when the period
   * has no finished readings to show.
   */
  readonly readingsLink = computed(() => {
    if (this.yearSummary().readCount === 0) {
      return null;
    }

    const year = this.year();

    return { year: year === 'all' ? 'all' : year };
  });

  /**
   * Distribution panels for the chosen period (STAT-05). Sections with no
   * books to count are omitted rather than drawn empty.
   */
  readonly distributionSections = computed<DistributionSection[]>(() => {
    this.format.language();
    const books = this.repository.books();
    const year = this.year();
    const barsOf = <K extends string | number>(
      entries: DistributionEntry<K>[],
      labelOf: (entry: DistributionEntry<K>) => string,
    ): DistributionBar[] => {
      const max = Math.max(0, ...entries.map((entry) => entry.count));

      return entries.map((entry) => ({
        key: String(entry.key),
        label: labelOf(entry),
        count: entry.count,
        percent: (entry.count / max) * 100,
      }));
    };
    const ratings = ratingDistribution(books, year);

    return [
      {
        id: 'genres',
        titleKey: 'stats.genresTitle',
        noteKey: 'stats.genresNote',
        bars: barsOf(genreDistribution(books, year), (entry) =>
          this.transloco.translate(`genre.${String(entry.key)}`),
        ),
      },
      {
        id: 'ratings',
        titleKey: 'stats.ratingsTitle',
        bars: ratings.some((entry) => entry.count > 0)
          ? barsOf(ratings, (entry) =>
              entry.key === 1
                ? this.transloco.translate('stats.ratingOne')
                : this.transloco.translate('stats.ratingMany', { count: entry.key }),
            )
          : [],
      },
      {
        id: 'decades',
        titleKey: 'stats.decadesTitle',
        bars: barsOf(decadeDistribution(books, year), (entry) =>
          this.transloco.translate('stats.decadeLabel', {
            decade: this.format.formatNumber(entry.key, { useGrouping: false }),
          }),
        ),
      },
      {
        id: 'languages',
        titleKey: 'stats.languagesTitle',
        bars: barsOf(languageDistribution(books, year), (entry) =>
          this.format.formatLanguageName(String(entry.key)),
        ),
      },
      {
        id: 'formats',
        titleKey: 'stats.formatsTitle',
        bars: barsOf(formatDistribution(books, year), (entry) =>
          this.transloco.translate(`format.${String(entry.key)}`),
        ),
      },
      {
        id: 'authors',
        titleKey: 'stats.authorsTitle',
        bars: barsOf(repeatedAuthors(books, year, this.format.language()), (entry) =>
          String(entry.key),
        ),
      },
    ].filter((section) => section.bars.length > 0);
  });

  /** Curiosities of the chosen period (STAT-06). */
  readonly curiosities = computed(() =>
    bookCuriosities(this.repository.books(), this.year(), this.format.language()),
  );
  readonly hasCuriosities = computed(() => {
    const curiosities = this.curiosities();

    return (
      curiosities.longest !== null ||
      curiosities.oldest !== null ||
      curiosities.stackHeightCm !== null ||
      curiosities.pricedCount > 0
    );
  });
  readonly stackText = computed(() => {
    const height = this.curiosities().stackHeightCm;

    return height === null
      ? ''
      : this.format.formatNumber(height, {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        });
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
}
