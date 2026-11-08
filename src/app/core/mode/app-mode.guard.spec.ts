import { TestBed } from '@angular/core/testing';
import {
  type ActivatedRouteSnapshot,
  provideRouter,
  Router,
  type RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { AppModeService } from './app-mode.service';
import { appModeGuard, homeRedirect } from './app-mode.guard';

function runGuard() {
  return TestBed.runInInjectionContext(() =>
    appModeGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
  );
}

describe('appModeGuard', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('redirects to the welcome screen without a mode', () => {
    const result = runGuard();

    expect(result instanceof UrlTree).toBe(true);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/welcome');
  });

  it('allows the guest mode', () => {
    TestBed.inject(AppModeService).setMode('guest');

    expect(runGuard()).toBe(true);
  });

  it('redirects the unavailable account mode to the welcome screen', () => {
    TestBed.inject(AppModeService).setMode('account');

    const result = runGuard();

    expect(result instanceof UrlTree).toBe(true);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/welcome');
  });

  it('redirects home to welcome without a mode', () => {
    expect(TestBed.runInInjectionContext(homeRedirect)).toBe('/welcome');
  });

  it('redirects home to the library with a mode', () => {
    TestBed.inject(AppModeService).setMode('guest');

    expect(TestBed.runInInjectionContext(homeRedirect)).toBe('/library');
  });

  it('redirects home to welcome in the unavailable account mode', () => {
    TestBed.inject(AppModeService).setMode('account');

    expect(TestBed.runInInjectionContext(homeRedirect)).toBe('/welcome');
  });
});
