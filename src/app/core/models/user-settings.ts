export interface ReadingGoal {
  year: number;
  target: number;
}

export interface UserSettings {
  readingGoal?: ReadingGoal;
  metadataProviders: Record<string, boolean>;
}

export const DEFAULT_METADATA_PROVIDERS: Readonly<Record<string, boolean>> = {
  openLibrary: true,
  googleBooks: false,
};

export function createDefaultUserSettings(): UserSettings {
  return { metadataProviders: { ...DEFAULT_METADATA_PROVIDERS } };
}

/**
 * Fills in settings saved by older versions, which did not know about
 * every provider yet. Unknown provider flags are kept.
 */
export function normalizeUserSettings(value: unknown): UserSettings {
  const stored =
    typeof value === 'object' && value !== null ? (value as Partial<UserSettings>) : {};

  return {
    ...stored,
    metadataProviders: {
      ...DEFAULT_METADATA_PROVIDERS,
      ...(stored.metadataProviders ?? {}),
    },
  };
}

export function isMetadataProviderEnabled(settings: UserSettings, providerId: string): boolean {
  return settings.metadataProviders[providerId] ?? DEFAULT_METADATA_PROVIDERS[providerId] ?? true;
}
