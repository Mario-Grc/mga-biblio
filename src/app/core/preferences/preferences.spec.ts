import { isCurrency } from './currency';
import { isTextSize, isThemePreference, resolveTheme } from './preferences';

describe('preferences', () => {
  it('recognizes theme preferences', () => {
    expect(isThemePreference('light')).toBe(true);
    expect(isThemePreference('dark')).toBe(true);
    expect(isThemePreference('system')).toBe(true);
    expect(isThemePreference('sepia')).toBe(false);
    expect(isThemePreference(null)).toBe(false);
  });

  it('recognizes text sizes', () => {
    expect(isTextSize('normal')).toBe(true);
    expect(isTextSize('large')).toBe(true);
    expect(isTextSize('x-large')).toBe(true);
    expect(isTextSize('huge')).toBe(false);
    expect(isTextSize(undefined)).toBe(false);
  });

  it('recognizes currencies', () => {
    expect(isCurrency('EUR')).toBe(true);
    expect(isCurrency('USD')).toBe(true);
    expect(isCurrency('GBP')).toBe(true);
    expect(isCurrency('JPY')).toBe(false);
    expect(isCurrency(null)).toBe(false);
  });

  it('resolves the system theme', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
  });

  it('respects an explicit theme', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });
});
