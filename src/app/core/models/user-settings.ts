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
  googleBooks: true,
};

export function createDefaultUserSettings(): UserSettings {
  return { metadataProviders: { ...DEFAULT_METADATA_PROVIDERS } };
}
