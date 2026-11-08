import { Service, signal } from '@angular/core';

@Service()
export class StoragePersistenceService {
  private readonly persistedState = signal<boolean | null>(null);

  readonly persisted = this.persistedState.asReadonly();

  async request(): Promise<boolean> {
    const storage = globalThis.navigator?.storage;

    if (!storage?.persist) {
      this.persistedState.set(false);
      return false;
    }

    try {
      const persisted = await storage.persist();
      this.persistedState.set(persisted);
      return persisted;
    } catch {
      this.persistedState.set(false);
      return false;
    }
  }
}
