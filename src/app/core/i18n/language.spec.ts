import { isLanguage, resolveInitialLanguage, resolveLanguage } from './language';

describe('language', () => {
  it('detects Spanish browser languages', () => {
    expect(resolveLanguage('es')).toBe('es');
    expect(resolveLanguage('es-ES')).toBe('es');
    expect(resolveLanguage('es-MX')).toBe('es');
  });

  it('falls back to English for any other browser language', () => {
    expect(resolveLanguage('en-US')).toBe('en');
    expect(resolveLanguage('fr-FR')).toBe('en');
    expect(resolveLanguage(null)).toBe('en');
  });

  it('prefers a stored supported language', () => {
    expect(resolveInitialLanguage('es-ES', 'en')).toBe('en');
    expect(resolveInitialLanguage('en-US', 'es')).toBe('es');
  });

  it('ignores an invalid stored language', () => {
    expect(resolveInitialLanguage('es-ES', 'fr')).toBe('es');
    expect(resolveInitialLanguage('en-US', null)).toBe('en');
  });

  it('recognizes supported language codes', () => {
    expect(isLanguage('es')).toBe(true);
    expect(isLanguage('en')).toBe(true);
    expect(isLanguage('fr')).toBe(false);
    expect(isLanguage(null)).toBe(false);
  });
});
