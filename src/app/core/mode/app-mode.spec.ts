import { APP_MODES, isAppMode, resolveAppMode } from './app-mode';

describe('app mode', () => {
  it('lists the supported modes', () => {
    expect(APP_MODES).toEqual(['guest', 'account']);
  });

  it('accepts supported modes', () => {
    expect(isAppMode('guest')).toBe(true);
    expect(isAppMode('account')).toBe(true);
  });

  it('rejects unknown modes', () => {
    expect(isAppMode('')).toBe(false);
    expect(isAppMode('admin')).toBe(false);
    expect(isAppMode(null)).toBe(false);
    expect(isAppMode(undefined)).toBe(false);
  });

  it('resolves stored values to a mode or null', () => {
    expect(resolveAppMode('guest')).toBe('guest');
    expect(resolveAppMode('account')).toBe('account');
    expect(resolveAppMode('admin')).toBeNull();
    expect(resolveAppMode(null)).toBeNull();
  });
});
