import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { CoverService } from '../../core/covers/cover.service';
import { FileService } from '../../core/files/file.service';
import { FormatService } from '../../core/i18n/format.service';
import { LanguageService } from '../../core/i18n/language.service';
import type { Language } from '../../core/i18n/language';
import { booksToCsv } from '../../core/import-export/csv-books';
import { localToday } from '../../core/library/book-actions';
import { sortShelves } from '../../core/library/shelf-actions';
import {
  isMetadataProviderDisabled,
  isMetadataProviderEnabled,
  normalizeReadingGoals,
  readingGoalForYear,
  upsertReadingGoal,
  withoutReadingGoal,
  type Shelf,
} from '../../core/models';
import { MetadataService } from '../../core/metadata/metadata.service';
import { AppearanceService } from '../../core/preferences/appearance.service';
import { CURRENCIES, type Currency } from '../../core/preferences/currency';
import { CurrencyService } from '../../core/preferences/currency.service';
import {
  TEXT_SIZES,
  THEME_PREFERENCES,
  type TextSize,
  type ThemePreference,
} from '../../core/preferences/preferences';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { MAX_READING_GOAL, parseReadingGoalTarget } from '../../core/statistics/statistics';
import { ConfirmDialog } from '../../shared/confirm-dialog/confirm-dialog';
import { RepositoryState } from '../../shared/repository-state/repository-state';
import { ShelfDialog } from '../../shared/shelf-dialog/shelf-dialog';
import { DataClearDialog } from './data-clear-dialog/data-clear-dialog';
import { ImportDialog } from './import-dialog/import-dialog';

@Component({
  imports: [ConfirmDialog, DataClearDialog, ImportDialog, RepositoryState, ShelfDialog, TranslocoPipe],
  selector: 'app-settings',
  styleUrl: './settings.scss',
  templateUrl: './settings.html',
})
export class Settings {
  private readonly repository = inject(LibraryRepository);
  private readonly covers = inject(CoverService);
  private readonly metadata = inject(MetadataService);
  private readonly files = inject(FileService);

  readonly appearance = inject(AppearanceService);
  readonly language = inject(LanguageService);
  readonly currency = inject(CurrencyService);
  readonly format = inject(FormatService);
  readonly providers = this.metadata.providers;
  readonly textSizes = TEXT_SIZES;
  readonly themes = THEME_PREFERENCES;
  readonly currencies = CURRENCIES;
  readonly currencyExample = computed(() => this.format.formatCurrency(12.5));
  readonly ready = this.repository.ready;
  readonly shelves = computed(() => sortShelves(this.repository.shelves()));
  readonly shelvesError = this.repository.initializationError;
  readonly saving = signal<string | null>(null);
  readonly error = signal(false);

  readonly goalMax = MAX_READING_GOAL;
  /** The form edits this year's goal; other years keep their saved goals. */
  readonly goalYear = Number(localToday().slice(0, 4));
  /** Typed-but-unsaved goal text; saving or clearing the field drops the override. */
  private readonly goalDraftOverride = signal<string | null>(null);
  /** Draft of this year's goal (SET-04): what the user typed, else the saved goal. */
  readonly goalDraft = computed(() => {
    const override = this.goalDraftOverride();

    if (override !== null) {
      return override;
    }

    const target = readingGoalForYear(this.repository.settings(), this.goalYear)?.target;

    return target === undefined ? '' : String(target);
  });
  readonly savedGoals = computed(() =>
    normalizeReadingGoals(this.repository.settings().readingGoals),
  );
  readonly goalSaving = signal(false);
  readonly goalInvalid = signal(false);
  readonly goalSaveError = signal(false);
  readonly goalSaved = signal(false);
  readonly goalRemoved = signal(false);
  readonly hasActiveSources = computed(() =>
    this.providers.some((provider) => this.isEnabled(provider.id)),
  );

  readonly shelfDialog = viewChild.required(ShelfDialog);
  readonly deleteDialog = viewChild.required(ConfirmDialog);
  readonly importDialog = viewChild.required(ImportDialog);
  readonly dataClearDialog = viewChild.required(DataClearDialog);
  readonly shelfToDelete = signal<Shelf | null>(null);
  readonly deleteError = signal(false);
  readonly deleting = signal(false);

  readonly backupExporting = signal<'json' | 'csv' | null>(null);
  readonly backupStatus = signal<'success' | 'error' | null>(null);

  readonly clearingData = signal(false);
  readonly clearStatus = signal<'success' | 'error' | null>(null);
  private readonly clearNoticeElement = viewChild<ElementRef<HTMLElement>>('clearNotice');
  private readonly focusClearNotice = signal(false);

  constructor() {
    // Bring the success notice into view: it sits at the end of a long page,
    // below the fold. Same pattern as the loans notice.
    afterRenderEffect({
      write: () => {
        if (!this.focusClearNotice()) {
          return;
        }

        const notice = this.clearNoticeElement();

        if (!notice) {
          return;
        }

        this.focusClearNotice.set(false);
        notice.nativeElement.scrollIntoView?.({ block: 'center' });
        notice.nativeElement.focus();
      },
    });
  }

  isEnabled(providerId: string): boolean {
    return isMetadataProviderEnabled(this.repository.settings(), providerId);
  }

  isProviderDisabled(providerId: string): boolean {
    return isMetadataProviderDisabled(providerId);
  }

  setTheme(theme: ThemePreference): void {
    this.appearance.setTheme(theme);
  }

  setTextSize(size: TextSize): void {
    this.appearance.setTextSize(size);
  }

  setLanguage(language: Language): void {
    void this.language.set(language);
  }

  setCurrency(currency: Currency): void {
    this.currency.setCurrency(currency);
  }

  async toggle(providerId: string, event: Event): Promise<void> {
    if (isMetadataProviderDisabled(providerId)) {
      return;
    }

    const enabled = (event.target as HTMLInputElement).checked;
    const current = this.repository.settings();

    this.saving.set(providerId);
    this.error.set(false);

    try {
      await this.repository.saveSettings({
        ...current,
        metadataProviders: {
          ...current.metadataProviders,
          [providerId]: enabled,
        },
      });
    } catch {
      this.error.set(true);
    } finally {
      this.saving.set(null);
    }
  }

  onGoalInput(event: Event): void {
    this.goalDraftOverride.set((event.target as HTMLInputElement).value);
    this.goalInvalid.set(false);
    this.goalSaved.set(false);
    this.goalRemoved.set(false);
  }

  async saveGoal(event: Event): Promise<void> {
    event.preventDefault();

    if (this.goalSaving()) {
      return;
    }

    const target = parseReadingGoalTarget(this.goalDraft());

    if (target === undefined) {
      this.goalInvalid.set(true);
      this.goalSaved.set(false);
      this.goalRemoved.set(false);
      return;
    }

    this.goalSaving.set(true);
    this.goalInvalid.set(false);
    this.goalSaveError.set(false);
    this.goalSaved.set(false);
    this.goalRemoved.set(false);

    try {
      const current = this.repository.settings();
      const goals = current.readingGoals ?? [];

      await this.repository.saveSettings({
        ...current,
        readingGoals:
          target === null
            ? withoutReadingGoal(goals, this.goalYear)
            : upsertReadingGoal(goals, { year: this.goalYear, target }),
      });
      this.goalDraftOverride.set(null);
      this.goalSaved.set(true);
    } catch {
      this.goalSaveError.set(true);
    } finally {
      this.goalSaving.set(false);
    }
  }

  async removeGoal(year: number): Promise<void> {
    if (this.goalSaving()) {
      return;
    }

    this.goalSaving.set(true);
    this.goalSaveError.set(false);
    this.goalSaved.set(false);
    this.goalRemoved.set(false);

    try {
      const current = this.repository.settings();

      await this.repository.saveSettings({
        ...current,
        readingGoals: withoutReadingGoal(current.readingGoals ?? [], year),
      });
      this.goalDraftOverride.set(null);
      this.goalRemoved.set(true);
    } catch {
      this.goalSaveError.set(true);
    } finally {
      this.goalSaving.set(false);
    }
  }

  openCreateShelf(): void {
    this.shelfDialog().open();
  }

  openEditShelf(shelf: Shelf): void {
    this.shelfDialog().open(shelf);
  }

  openDeleteShelf(shelf: Shelf): void {
    this.shelfToDelete.set(shelf);
    this.deleteError.set(false);
    this.deleteDialog().open();
  }

  async confirmDeleteShelf(): Promise<void> {
    const shelf = this.shelfToDelete();

    if (!shelf) {
      return;
    }

    this.deleting.set(true);
    this.deleteError.set(false);

    try {
      await this.repository.deleteShelf(shelf.id);
      this.shelfToDelete.set(null);
    } catch {
      this.deleteError.set(true);
    } finally {
      this.deleting.set(false);
    }
  }

  openImport(): void {
    this.importDialog().open();
  }

  openClearData(): void {
    this.clearStatus.set(null);
    this.focusClearNotice.set(false);
    this.dataClearDialog().open();
  }

  async confirmClearData(): Promise<void> {
    if (this.clearingData()) {
      return;
    }

    this.clearingData.set(true);
    this.clearStatus.set(null);

    try {
      await this.repository.clearAll();
      this.covers.invalidateAll();
      this.clearStatus.set('success');
      this.focusClearNotice.set(true);
    } catch {
      this.clearStatus.set('error');
    } finally {
      this.clearingData.set(false);
    }
  }

  exportJson(): Promise<void> {
    return this.exportBackup('json');
  }

  exportCsv(): Promise<void> {
    return this.exportBackup('csv');
  }

  private async exportBackup(kind: 'json' | 'csv'): Promise<void> {
    if (this.backupExporting()) {
      return;
    }

    this.backupExporting.set(kind);
    this.backupStatus.set(null);

    try {
      const content =
        kind === 'json'
          ? JSON.stringify(await this.repository.exportAll(), null, 2)
          : booksToCsv(this.repository.books(), this.repository.shelves());

      this.files.save({
        name: `mga-biblio-${localToday()}.${kind}`,
        type: kind === 'json' ? 'application/json;charset=utf-8' : 'text/csv;charset=utf-8',
        content,
      });
      this.backupStatus.set('success');
    } catch {
      this.backupStatus.set('error');
    } finally {
      this.backupExporting.set(null);
    }
  }
}
