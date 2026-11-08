import { TestBed } from '@angular/core/testing';
import { StoragePersistenceService } from './storage-persistence.service';

const storageDescriptor = Object.getOwnPropertyDescriptor(navigator, 'storage');

function setStorage(value: unknown): void {
  Object.defineProperty(navigator, 'storage', { configurable: true, value });
}

describe('StoragePersistenceService', () => {
  afterEach(() => {
    TestBed.resetTestingModule();

    if (storageDescriptor) {
      Object.defineProperty(navigator, 'storage', storageDescriptor);
    } else {
      Reflect.deleteProperty(navigator, 'storage');
    }
  });

  it('stores the granted result', async () => {
    const persist = vi.fn().mockResolvedValue(true);
    setStorage({ persist });

    const service = TestBed.inject(StoragePersistenceService);

    await expect(service.request()).resolves.toBe(true);
    expect(persist).toHaveBeenCalledOnce();
    expect(service.persisted()).toBe(true);
  });

  it('stores a denied result', async () => {
    const persist = vi.fn().mockResolvedValue(false);
    setStorage({ persist });

    const service = TestBed.inject(StoragePersistenceService);

    await expect(service.request()).resolves.toBe(false);
    expect(service.persisted()).toBe(false);
  });

  it('returns false when the browser does not support persistence', async () => {
    setStorage(undefined);

    const service = TestBed.inject(StoragePersistenceService);

    await expect(service.request()).resolves.toBe(false);
    expect(service.persisted()).toBe(false);
  });

  it('returns false when the request fails', async () => {
    const persist = vi.fn().mockRejectedValue(new Error('unavailable'));
    setStorage({ persist });

    const service = TestBed.inject(StoragePersistenceService);

    await expect(service.request()).resolves.toBe(false);
    expect(service.persisted()).toBe(false);
  });
});
