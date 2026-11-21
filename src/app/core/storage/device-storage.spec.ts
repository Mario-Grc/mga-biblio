import { readDeviceValue, removeDeviceValue, writeDeviceValue } from './device-storage';

describe('device storage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('reads, writes and removes values', () => {
    expect(readDeviceValue('mga-biblio:test')).toBeNull();

    writeDeviceValue('mga-biblio:test', 'value');

    expect(readDeviceValue('mga-biblio:test')).toBe('value');

    removeDeviceValue('mga-biblio:test');

    expect(readDeviceValue('mga-biblio:test')).toBeNull();
  });

  it('returns null when reading fails', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('unavailable');
    });

    expect(readDeviceValue('mga-biblio:test')).toBeNull();

    spy.mockRestore();
  });

  it('does not throw when writing fails', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('unavailable');
    });

    expect(() => writeDeviceValue('mga-biblio:test', 'value')).not.toThrow();

    spy.mockRestore();
  });

  it('does not throw when removing fails', () => {
    const spy = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('unavailable');
    });

    expect(() => removeDeviceValue('mga-biblio:test')).not.toThrow();

    spy.mockRestore();
  });
});
