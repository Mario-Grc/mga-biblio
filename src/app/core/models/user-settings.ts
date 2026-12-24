export interface ReadingGoal {
  year: number;
  target: number;
}

export interface UserSettings {
  /** Annual reading goals, at most one per year. Older single-goal settings are migrated on load. */
  readingGoals?: ReadingGoal[];
  metadataProviders: Record<string, boolean>;
}

export const DEFAULT_METADATA_PROVIDERS: Readonly<Record<string, boolean>> = {
  openLibrary: true,
  googleBooks: false,
};

/** Providers temporarily unavailable regardless of the saved switches. */
export const DISABLED_METADATA_PROVIDERS: readonly string[] = ['googleBooks'];

export function createDefaultUserSettings(): UserSettings {
  return { readingGoals: [], metadataProviders: { ...DEFAULT_METADATA_PROVIDERS } };
}

function toReadingGoal(value: unknown): ReadingGoal | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const { year, target } = value as { year?: unknown; target?: unknown };

  return typeof year === 'number' &&
    Number.isInteger(year) &&
    year >= 1900 &&
    year <= 9999 &&
    typeof target === 'number' &&
    Number.isInteger(target) &&
    target > 0
    ? { year, target }
    : null;
}

/**
 * Valid goal entries from a stored value plus the legacy single goal:
 * newer entries win, duplicates keep the last one, and the result is
 * sorted most recent year first.
 */
export function normalizeReadingGoals(value: unknown, legacyGoal?: unknown): ReadingGoal[] {
  const byYear = new Map<number, ReadingGoal>();

  for (const entry of Array.isArray(value) ? value : []) {
    const goal = toReadingGoal(entry);

    if (goal) {
      byYear.set(goal.year, goal);
    }
  }

  const legacy = toReadingGoal(legacyGoal);

  if (legacy && !byYear.has(legacy.year)) {
    byYear.set(legacy.year, legacy);
  }

  return [...byYear.values()].sort((a, b) => b.year - a.year);
}

/** The goal saved for a year, if any. */
export function readingGoalForYear(settings: UserSettings, year: number): ReadingGoal | undefined {
  return settings.readingGoals?.find((goal) => goal.year === year);
}

/** A copy of the goals with one year's target set or replaced, most recent year first. */
export function upsertReadingGoal(goals: readonly ReadingGoal[], goal: ReadingGoal): ReadingGoal[] {
  return normalizeReadingGoals([...goals.filter((entry) => entry.year !== goal.year), goal]);
}

/** A copy of the goals without one year. */
export function withoutReadingGoal(goals: readonly ReadingGoal[], year: number): ReadingGoal[] {
  return normalizeReadingGoals(goals.filter((goal) => goal.year !== year));
}

/**
 * Fills in settings saved by older versions, which did not know about
 * every provider yet. Unknown provider flags are kept. The legacy single
 * reading goal migrates into readingGoals.
 */
export function normalizeUserSettings(value: unknown): UserSettings {
  const stored =
    typeof value === 'object' && value !== null
      ? (value as Partial<UserSettings> & { readingGoal?: unknown })
      : {};
  const { readingGoal: legacyGoal, ...rest } = stored;

  return {
    ...rest,
    readingGoals: normalizeReadingGoals(stored.readingGoals, legacyGoal),
    metadataProviders: {
      ...DEFAULT_METADATA_PROVIDERS,
      ...(stored.metadataProviders ?? {}),
    },
  };
}

export function isMetadataProviderDisabled(providerId: string): boolean {
  return DISABLED_METADATA_PROVIDERS.includes(providerId);
}

export function isMetadataProviderEnabled(settings: UserSettings, providerId: string): boolean {
  if (isMetadataProviderDisabled(providerId)) {
    return false;
  }

  return settings.metadataProviders[providerId] ?? DEFAULT_METADATA_PROVIDERS[providerId] ?? true;
}
