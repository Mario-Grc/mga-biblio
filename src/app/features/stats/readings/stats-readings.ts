import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { FormatService } from '../../../core/i18n/format.service';
import { LibraryRepository } from '../../../core/repositories/library.repository';
import {
  finishedReadingsInPeriod,
  type FinishedReadingEntry,
  type YearChoice,
} from '../../../core/statistics/statistics';
import { Cover } from '../../../shared/cover/cover';
import { EmptyState } from '../../../shared/empty-state/empty-state';
import { RepositoryState } from '../../../shared/repository-state/repository-state';

type ReadingsPeriod =
  | { kind: 'all' }
  | { kind: 'year'; year: number }
  | { kind: 'month'; year: number; month: number }
  | { kind: 'invalid' };

interface ReadingsGroup {
  key: string;
  /** Heading shown on the timeline dot; null when the page title already says it. */
  title: string | null;
  entries: FinishedReadingEntry[];
}

/**
 * Finished readings of a period in chronological order (STAT-09): one cover
 * per finished reading under a timeline of month headings (a single year),
 * one month heading (a single month), or year headings ("all years").
 */
@Component({
  imports: [Cover, EmptyState, RepositoryState, RouterLink, TranslocoPipe],
  selector: 'app-stats-readings',
  styleUrl: './stats-readings.scss',
  templateUrl: './stats-readings.html',
})
export class StatsReadings {
  private readonly repository = inject(LibraryRepository);
  private readonly route = inject(ActivatedRoute);
  private readonly transloco = inject(TranslocoService);
  readonly format = inject(FormatService);

  private readonly queryParams = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });

  readonly ready = this.repository.ready;
  readonly initializationError = this.repository.initializationError;

  readonly period = computed<ReadingsPeriod>(() => this.parsePeriod());

  private readonly yearChoice = computed<YearChoice>(() => {
    const period = this.period();
    return period.kind === 'year' || period.kind === 'month' ? period.year : 'all';
  });

  readonly entries = computed<FinishedReadingEntry[]>(() => {
    const period = this.period();

    if (period.kind === 'invalid') {
      return [];
    }

    return finishedReadingsInPeriod(
      this.repository.books(),
      this.yearChoice(),
      this.format.language(),
      {
        month: period.kind === 'month' ? period.month : undefined,
      },
    );
  });

  readonly groups = computed<ReadingsGroup[]>(() => {
    const period = this.period();
    const entries = this.entries();

    if (period.kind === 'month') {
      return entries.length > 0 ? [{ key: 'month', title: null, entries }] : [];
    }

    if (period.kind === 'year') {
      return this.groupBy(
        entries,
        (entry) => entry.finishedAt.slice(5, 7),
        (key) =>
          this.capitalize(
            this.format.formatDate(new Date(period.year, Number(key) - 1, 1), { month: 'long' }),
          ),
      );
    }

    if (period.kind === 'all') {
      const byYear = this.groupBy(
        entries,
        (entry) => entry.finishedAt.slice(0, 4),
        (key) => this.format.formatNumber(Number(key), { useGrouping: false }),
      );

      // Most recent year first; inside each year the entries stay chronological.
      return byYear.reverse();
    }

    return [];
  });

  readonly title = computed(() => {
    // translate() does not read the language signal itself, so depend on it
    // explicitly or the "all years" heading would not react to a language change.
    this.format.language();
    const period = this.period();

    if (period.kind === 'month') {
      return this.capitalize(
        this.format.formatDate(new Date(period.year, period.month - 1, 1), {
          month: 'long',
          year: 'numeric',
        }),
      );
    }

    if (period.kind === 'year') {
      return this.transloco.translate('stats.readingsYearTitle', {
        year: this.format.formatNumber(period.year, { useGrouping: false }),
      });
    }

    return period.kind === 'all' ? this.transloco.translate('stats.readingsAllTitle') : '';
  });

  bookLabel(entry: FinishedReadingEntry): string {
    return this.transloco.translate('stats.readingsBookLabel', {
      title: entry.book.title,
      authors: entry.book.authors.join(', '),
      date: this.format.formatDate(entry.finishedAt),
    });
  }

  shortDate(entry: FinishedReadingEntry): string {
    return this.format
      .formatDate(entry.finishedAt, { day: 'numeric', month: 'short' })
      .replace(/\.$/, '')
      .trim();
  }

  private groupBy(
    entries: readonly FinishedReadingEntry[],
    keyOf: (entry: FinishedReadingEntry) => string,
    titleOf: (key: string) => string,
  ): ReadingsGroup[] {
    const groups = new Map<string, FinishedReadingEntry[]>();

    for (const entry of entries) {
      const key = keyOf(entry);
      const group = groups.get(key);

      if (group) {
        group.push(entry);
      } else {
        groups.set(key, [entry]);
      }
    }

    return [...groups.entries()].map(([key, groupEntries]) => ({
      key,
      title: titleOf(key),
      entries: groupEntries,
    }));
  }

  private capitalize(text: string): string {
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  private parsePeriod(): ReadingsPeriod {
    const params = this.queryParams();
    const rawYear = params.get('year');
    const rawMonth = params.get('month');

    if (rawYear === 'all') {
      return rawMonth === null ? { kind: 'all' } : { kind: 'invalid' };
    }

    if (rawYear === null || !/^\d{1,4}$/.test(rawYear)) {
      return { kind: 'invalid' };
    }

    const year = Number(rawYear);

    if (rawMonth === null) {
      return { kind: 'year', year };
    }

    if (!/^\d{1,2}$/.test(rawMonth)) {
      return { kind: 'invalid' };
    }

    const month = Number(rawMonth);

    return month >= 1 && month <= 12 ? { kind: 'month', year, month } : { kind: 'invalid' };
  }
}
