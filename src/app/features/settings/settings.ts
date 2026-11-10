import { Component, computed, inject, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '../../core/i18n/language.service';
import type { Language } from '../../core/i18n/language';
import { isMetadataProviderEnabled } from '../../core/models';
import { MetadataService } from '../../core/metadata/metadata.service';
import { AppearanceService } from '../../core/preferences/appearance.service';
import {
  TEXT_SIZES,
  THEME_PREFERENCES,
  type TextSize,
  type ThemePreference,
} from '../../core/preferences/preferences';
import { LibraryRepository } from '../../core/repositories/library.repository';

@Component({
  imports: [TranslocoPipe],
  selector: 'app-settings',
  styleUrl: './settings.scss',
  templateUrl: './settings.html',
})
export class Settings {
  private readonly repository = inject(LibraryRepository);
  private readonly metadata = inject(MetadataService);

  readonly appearance = inject(AppearanceService);
  readonly language = inject(LanguageService);
  readonly providers = this.metadata.providers;
  readonly textSizes = TEXT_SIZES;
  readonly themes = THEME_PREFERENCES;
  readonly ready = this.repository.ready;
  readonly saving = signal<string | null>(null);
  readonly error = signal(false);
  readonly hasActiveSources = computed(() =>
    this.providers.some((provider) => this.isEnabled(provider.id)),
  );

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
}
