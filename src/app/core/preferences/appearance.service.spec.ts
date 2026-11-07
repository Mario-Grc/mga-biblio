import { TestBed } from '@angular/core/testing';
import { AppearanceService } from './appearance.service';
import { TEXT_SIZE_STORAGE_KEY, THEME_STORAGE_KEY } from './preferences';

describe('AppearanceService', () => {
  let service: AppearanceService;
  let root: HTMLElement;

  beforeEach(() => {
    localStorage.clear();
    root = document.documentElement;
    root.removeAttribute('data-theme');
    root.removeAttribute('data-text-size');

    TestBed.configureTestingModule({});
    service = TestBed.inject(AppearanceService);
    TestBed.flushEffects();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('applies the defaults', () => {
    expect(service.themePreference()).toBe('system');
    expect(service.theme()).toBe('light');
    expect(service.textSize()).toBe('normal');
    expect(root.getAttribute('data-theme')).toBeNull();
    expect(root.getAttribute('data-text-size')).toBeNull();
  });

  it('applies and stores an explicit theme', () => {
    service.setTheme('dark');
    TestBed.flushEffects();

    expect(service.theme()).toBe('dark');
    expect(root.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    service.setTheme('system');
    TestBed.flushEffects();

    expect(root.getAttribute('data-theme')).toBeNull();
  });

  it('applies and stores the text size', () => {
    service.setTextSize('x-large');
    TestBed.flushEffects();

    expect(root.getAttribute('data-text-size')).toBe('x-large');
    expect(localStorage.getItem(TEXT_SIZE_STORAGE_KEY)).toBe('x-large');

    service.setTextSize('normal');
    TestBed.flushEffects();

    expect(root.getAttribute('data-text-size')).toBeNull();
  });

  it('reads stored preferences on startup', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light');
    localStorage.setItem(TEXT_SIZE_STORAGE_KEY, 'large');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const stored = TestBed.inject(AppearanceService);
    TestBed.flushEffects();

    expect(stored.themePreference()).toBe('light');
    expect(stored.textSize()).toBe('large');
    expect(root.getAttribute('data-theme')).toBe('light');
    expect(root.getAttribute('data-text-size')).toBe('large');
  });
});
