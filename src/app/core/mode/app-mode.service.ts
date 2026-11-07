import { Service, signal } from '@angular/core';
import { readDeviceValue, removeDeviceValue, writeDeviceValue } from '../storage/device-storage';
import { APP_MODE_STORAGE_KEY, type AppMode, resolveAppMode } from './app-mode';

@Service()
export class AppModeService {
  private readonly modeState = signal<AppMode | null>(
    resolveAppMode(readDeviceValue(APP_MODE_STORAGE_KEY)),
  );

  readonly mode = this.modeState.asReadonly();

  setMode(mode: AppMode): void {
    this.modeState.set(mode);
    writeDeviceValue(APP_MODE_STORAGE_KEY, mode);
  }

  clearMode(): void {
    this.modeState.set(null);
    removeDeviceValue(APP_MODE_STORAGE_KEY);
  }
}
