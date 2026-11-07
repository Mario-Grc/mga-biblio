import { computed, DestroyRef, DOCUMENT, effect, inject, Service, signal } from '@angular/core';
import { readDeviceValue, writeDeviceValue } from '../storage/device-storage';
import {
  DEFAULT_TEXT_SIZE,
  DEFAULT_THEME,
  isTextSize,
  isThemePreference,
  resolveTheme,
  TEXT_SIZE_STORAGE_KEY,
  TextSize,
  THEME_STORAGE_KEY,
  ThemePreference,
} from './preferences';

@Service()
export class AppearanceService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly mediaQuery = this.createMediaQuery();
  private readonly systemPrefersDark = signal(this.mediaQuery?.matches ?? false);
  private readonly themePreferenceState = signal<ThemePreference>(this.readThemePreference());
  private readonly textSizeState = signal<TextSize>(this.readTextSizePreference());

  readonly themePreference = this.themePreferenceState.asReadonly();
  readonly textSize = this.textSizeState.asReadonly();
  readonly theme = computed(() =>
    resolveTheme(this.themePreferenceState(), this.systemPrefersDark()),
  );

  private readonly handleSystemThemeChange = (event: MediaQueryListEvent): void => {
    this.systemPrefersDark.set(event.matches);
  };

  constructor() {
    if (this.mediaQuery) {
      this.mediaQuery.addEventListener('change', this.handleSystemThemeChange);
      this.destroyRef.onDestroy(() =>
        this.mediaQuery?.removeEventListener('change', this.handleSystemThemeChange),
      );
    }

    this.applyTheme();
    this.applyTextSize();

    effect(() => this.applyTheme());
    effect(() => this.applyTextSize());
  }

  setTheme(preference: ThemePreference): void {
    if (!isThemePreference(preference)) {
      return;
    }

    this.themePreferenceState.set(preference);
    writeDeviceValue(THEME_STORAGE_KEY, preference);
  }

  setTextSize(size: TextSize): void {
    if (!isTextSize(size)) {
      return;
    }

    this.textSizeState.set(size);
    writeDeviceValue(TEXT_SIZE_STORAGE_KEY, size);
  }

  private readThemePreference(): ThemePreference {
    const stored = readDeviceValue(THEME_STORAGE_KEY);
    return isThemePreference(stored) ? stored : DEFAULT_THEME;
  }

  private readTextSizePreference(): TextSize {
    const stored = readDeviceValue(TEXT_SIZE_STORAGE_KEY);
    return isTextSize(stored) ? stored : DEFAULT_TEXT_SIZE;
  }

  private applyTheme(): void {
    const preference = this.themePreferenceState();
    const root = this.document.documentElement;

    if (preference === 'system') {
      root.removeAttribute('data-theme');
      return;
    }

    root.setAttribute('data-theme', this.theme());
  }

  private applyTextSize(): void {
    const size = this.textSizeState();
    const root = this.document.documentElement;

    if (size === 'normal') {
      root.removeAttribute('data-text-size');
      return;
    }

    root.setAttribute('data-text-size', size);
  }

  private createMediaQuery(): MediaQueryList | null {
    const view = this.document.defaultView;
    return view?.matchMedia?.('(prefers-color-scheme: dark)') ?? null;
  }
}
