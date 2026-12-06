import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormatService } from '../../core/i18n/format.service';
import { LanguageService } from '../../core/i18n/language.service';
import type { Language } from '../../core/i18n/language';
import { sortShelves } from '../../core/library/shelf-actions';
import { isMetadataProviderEnabled, type Shelf } from '../../core/models';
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
import { ConfirmDialog } from '../../shared/confirm-dialog/confirm-dialog';
import { ShelfDialog } from '../../shared/shelf-dialog/shelf-dialog';

@Component({
  imports: [ConfirmDialog, ShelfDialog, TranslocoPipe],
  selector: 'app-settings',
  styleUrl: './settings.scss',
  templateUrl: './settings.html',
})
export class Settings {
  private readonly repository = inject(LibraryRepository);
  private readonly metadata = inject(MetadataService);

  readonly appearance = inject(AppearanceService);
  readonly language = inject(LanguageService);
  readonly currency = inject(CurrencyService);
  private readonly format = inject(FormatService);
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
  readonly hasActiveSources = computed(() =>
    this.providers.some((provider) => this.isEnabled(provider.id)),
  );

  readonly shelfDialog = viewChild.required(ShelfDialog);
  readonly deleteDialog = viewChild.required(ConfirmDialog);
  readonly shelfToDelete = signal<Shelf | null>(null);
  readonly deleteError = signal(false);
  readonly deleting = signal(false);

  isEnabled(providerId: string): boolean {
    return isMetadataProviderEnabled(this.repository.settings(), providerId);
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
}
