import {
  DEFAULT_METADATA_PROVIDERS,
  createDefaultUserSettings,
  isMetadataProviderEnabled,
  normalizeUserSettings,
} from './user-settings';

describe('user settings', () => {
  it('starts with every known source enabled', () => {
    expect(createDefaultUserSettings().metadataProviders).toEqual(DEFAULT_METADATA_PROVIDERS);
  });

  it('keeps known choices and fills in sources added later', () => {
    const settings = normalizeUserSettings({
      readingGoal: { year: 2026, target: 24 },
      metadataProviders: { openLibrary: false, futureSource: true },
    });

    expect(settings.metadataProviders).toEqual({
      ...DEFAULT_METADATA_PROVIDERS,
      openLibrary: false,
      futureSource: true,
    });
    expect(settings.readingGoal).toEqual({ year: 2026, target: 24 });
  });

  it('normalizes missing or invalid stored settings', () => {
    expect(normalizeUserSettings(undefined).metadataProviders).toEqual(DEFAULT_METADATA_PROVIDERS);
    expect(normalizeUserSettings('invalid').metadataProviders).toEqual(DEFAULT_METADATA_PROVIDERS);
  });

  it('reads a provider flag with a default for unknown sources', () => {
    const settings = createDefaultUserSettings();

    expect(isMetadataProviderEnabled(settings, 'openLibrary')).toBe(true);
    expect(
      isMetadataProviderEnabled({ metadataProviders: { openLibrary: false } }, 'openLibrary'),
    ).toBe(false);
    expect(isMetadataProviderEnabled(settings, 'futureSource')).toBe(true);
  });
});
