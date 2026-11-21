import { resolveAppMode } from './app-mode';

describe('app mode', () => {
  it('resolves stored values to a mode or null', () => {
    expect(resolveAppMode('guest')).toBe('guest');
    expect(resolveAppMode('account')).toBe('account');
    expect(resolveAppMode('admin')).toBeNull();
    expect(resolveAppMode(null)).toBeNull();
  });
});
