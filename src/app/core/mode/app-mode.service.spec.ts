import { TestBed } from '@angular/core/testing';
import { APP_MODE_STORAGE_KEY } from './app-mode';
import { AppModeService } from './app-mode.service';

function createService(): AppModeService {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({});
  return TestBed.inject(AppModeService);
}

describe('AppModeService', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('starts without a mode', () => {
    const service = createService();

    expect(service.mode()).toBeNull();
  });

  it('reads a stored mode on startup', () => {
    localStorage.setItem(APP_MODE_STORAGE_KEY, 'guest');

    const service = createService();

    expect(service.mode()).toBe('guest');
  });

  it('ignores invalid stored values', () => {
    localStorage.setItem(APP_MODE_STORAGE_KEY, 'admin');

    const service = createService();

    expect(service.mode()).toBeNull();
  });

  it('stores and clears the selected mode', () => {
    const service = createService();

    service.setMode('account');

    expect(service.mode()).toBe('account');
    expect(localStorage.getItem(APP_MODE_STORAGE_KEY)).toBe('account');

    service.clearMode();

    expect(service.mode()).toBeNull();
    expect(localStorage.getItem(APP_MODE_STORAGE_KEY)).toBeNull();
  });
});
