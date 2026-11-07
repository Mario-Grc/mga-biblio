import { computed, DOCUMENT, inject, Service } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { readDeviceValue, writeDeviceValue } from '../storage/device-storage';
import {
  isLanguage,
  Language,
  LANGUAGE_STORAGE_KEY,
  resolveInitialLanguage,
  resolveLanguage,
  SUPPORTED_LANGUAGES,
} from './language';

@Service()
export class LanguageService {
  private readonly transloco = inject(TranslocoService);
  private readonly document = inject(DOCUMENT);

  readonly language = computed<Language>(() => {
    const active = this.transloco.activeLang();
    return isLanguage(active) ? active : resolveLanguage(active);
  });

  readonly availableLanguages: readonly Language[] = SUPPORTED_LANGUAGES;

  init(): Promise<void> {
    const browserLanguage = this.document.defaultView?.navigator.language ?? null;
    return this.set(resolveInitialLanguage(browserLanguage, readDeviceValue(LANGUAGE_STORAGE_KEY)));
  }

  set(language: Language): Promise<void> {
    if (!isLanguage(language)) {
      return Promise.resolve();
    }

    this.transloco.setActiveLang(language);
    this.document.documentElement.lang = language;
    writeDeviceValue(LANGUAGE_STORAGE_KEY, language);

    return firstValueFrom(this.transloco.load(language)).then(
      () => undefined,
      () => undefined,
    );
  }
}
