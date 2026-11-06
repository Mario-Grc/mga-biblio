import { computed, DOCUMENT, inject, Service } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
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
    return this.set(resolveInitialLanguage(browserLanguage, this.readStoredLanguage()));
  }

  set(language: Language): Promise<void> {
    if (!isLanguage(language)) {
      return Promise.resolve();
    }

    this.transloco.setActiveLang(language);
    this.document.documentElement.lang = language;
    this.storeLanguage(language);

    return firstValueFrom(this.transloco.load(language)).then(
      () => undefined,
      () => undefined,
    );
  }

  private readStoredLanguage(): string | null {
    try {
      return this.document.defaultView?.localStorage.getItem(LANGUAGE_STORAGE_KEY) ?? null;
    } catch {
      return null;
    }
  }

  private storeLanguage(language: Language): void {
    try {
      this.document.defaultView?.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    } catch {
      return;
    }
  }
}
