export const SUPPORTED_LANGUAGES = ['es', 'en'] as const;

export type Language = (typeof SUPPORTED_LANGUAGES)[number];

export const DEFAULT_LANGUAGE: Language = 'en';
export const LANGUAGE_STORAGE_KEY = 'mga-biblio:lang';

export function isLanguage(value: string | null | undefined): value is Language {
  return value === 'es' || value === 'en';
}

export function resolveLanguage(tag: string | null | undefined): Language {
  if (!tag) {
    return DEFAULT_LANGUAGE;
  }

  return tag.toLowerCase().startsWith('es') ? 'es' : 'en';
}

export function resolveInitialLanguage(
  browserLanguage: string | null | undefined,
  storedLanguage: string | null | undefined,
): Language {
  return isLanguage(storedLanguage) ? storedLanguage : resolveLanguage(browserLanguage);
}
