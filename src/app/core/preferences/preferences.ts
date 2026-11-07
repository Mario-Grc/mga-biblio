export const THEME_STORAGE_KEY = 'mga-biblio:theme';
export const TEXT_SIZE_STORAGE_KEY = 'mga-biblio:text-size';

export const THEME_PREFERENCES = ['light', 'dark', 'system'] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export const TEXT_SIZES = ['normal', 'large', 'x-large'] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

export const DEFAULT_THEME: ThemePreference = 'system';
export const DEFAULT_TEXT_SIZE: TextSize = 'normal';

export function isThemePreference(value: string | null | undefined): value is ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system';
}

export function isTextSize(value: string | null | undefined): value is TextSize {
  return value === 'normal' || value === 'large' || value === 'x-large';
}

export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): 'light' | 'dark' {
  if (preference === 'system') {
    return systemPrefersDark ? 'dark' : 'light';
  }

  return preference;
}
