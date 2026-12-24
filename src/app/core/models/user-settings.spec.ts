import {
  DEFAULT_METADATA_PROVIDERS,
  createDefaultUserSettings,
  isMetadataProviderEnabled,
  normalizeUserSettings,
  readingGoalForYear,
  upsertReadingGoal,
  withoutReadingGoal,
} from './user-settings';

describe('user settings', () => {
  it('starts with Open Library enabled and Google Books disabled', () => {
    expect(createDefaultUserSettings().metadataProviders).toEqual({
      openLibrary: true,
      googleBooks: false,
    });
  });

  it('keeps known choices and fills in sources added later', () => {
    const settings = normalizeUserSettings({
      readingGoals: [
        { year: 2025, target: 12 },
        { year: 2026, target: 14 },
      ],
      metadataProviders: { openLibrary: false, futureSource: true },
    });

    expect(settings.metadataProviders).toEqual({
      ...DEFAULT_METADATA_PROVIDERS,
      openLibrary: false,
      futureSource: true,
    });
    expect(settings.readingGoals).toEqual([
      { year: 2026, target: 14 },
      { year: 2025, target: 12 },
    ]);
  });

  it('migrates the legacy single goal and drops invalid or duplicate years', () => {
    const settings = normalizeUserSettings({
      readingGoal: { year: 2024, target: 10 },
      readingGoals: [
        { year: 2026, target: 14 },
        { year: 2026, target: 15 },
        { year: 2025, target: 0 },
        { year: 'bad', target: 3 },
      ],
      metadataProviders: {},
    });

    expect(settings.readingGoals).toEqual([
      { year: 2026, target: 15 },
      { year: 2024, target: 10 },
    ]);
    expect('readingGoal' in settings).toBe(false);
  });

  it('finds, replaces and removes a goal by year without touching the others', () => {
    const goals = [
      { year: 2026, target: 14 },
      { year: 2025, target: 12 },
    ];

    expect(readingGoalForYear({ metadataProviders: {}, readingGoals: goals }, 2025)).toEqual({
      year: 2025,
      target: 12,
    });
    expect(
      readingGoalForYear({ metadataProviders: {}, readingGoals: goals }, 2024),
    ).toBeUndefined();
    expect(upsertReadingGoal(goals, { year: 2026, target: 16 })).toEqual([
      { year: 2026, target: 16 },
      { year: 2025, target: 12 },
    ]);
    expect(upsertReadingGoal(goals, { year: 2027, target: 18 })[0]).toEqual({
      year: 2027,
      target: 18,
    });
    expect(withoutReadingGoal(goals, 2025)).toEqual([{ year: 2026, target: 14 }]);
  });

  it('normalizes missing or invalid stored settings', () => {
    expect(normalizeUserSettings(undefined).metadataProviders).toEqual(DEFAULT_METADATA_PROVIDERS);
    expect(normalizeUserSettings('invalid').metadataProviders).toEqual(DEFAULT_METADATA_PROVIDERS);
  });

  it('reads a provider flag with a default for unknown sources', () => {
    const settings = createDefaultUserSettings();

    expect(isMetadataProviderEnabled(settings, 'openLibrary')).toBe(true);
    expect(isMetadataProviderEnabled(settings, 'googleBooks')).toBe(false);
    expect(
      isMetadataProviderEnabled({ metadataProviders: { openLibrary: false } }, 'openLibrary'),
    ).toBe(false);
    expect(isMetadataProviderEnabled(settings, 'futureSource')).toBe(true);
  });

  it('keeps temporarily disabled providers off even if they were saved as enabled', () => {
    expect(
      isMetadataProviderEnabled({ metadataProviders: { googleBooks: true } }, 'googleBooks'),
    ).toBe(false);
  });
});
