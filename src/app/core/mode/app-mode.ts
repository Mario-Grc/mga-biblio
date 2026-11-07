export const APP_MODE_STORAGE_KEY = 'mga-biblio:mode';

export const APP_MODES = ['guest', 'account'] as const;
export type AppMode = (typeof APP_MODES)[number];

export function isAppMode(value: string | null | undefined): value is AppMode {
  return value === 'guest' || value === 'account';
}

export function resolveAppMode(value: string | null | undefined): AppMode | null {
  return isAppMode(value) ? value : null;
}
