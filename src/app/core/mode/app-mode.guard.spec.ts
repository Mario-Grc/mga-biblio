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

  it.each([null, 'account'] as const)(
    'redirects to the welcome screen without a guest mode (%s)',
    (mode) => {
      if (mode) {
        TestBed.inject(AppModeService).setMode(mode);
      }

      const result = runGuard();

      expect(result instanceof UrlTree).toBe(true);
      expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/welcome');
    },
  );

  it('allows the guest mode', () => {
    TestBed.inject(AppModeService).setMode('guest');

    expect(runGuard()).toBe(true);
  });

  it.each([null, 'account'] as const)(
    'redirects home to welcome without a guest mode (%s)',
    (mode) => {
      if (mode) {
        TestBed.inject(AppModeService).setMode(mode);
      }

      expect(TestBed.runInInjectionContext(homeRedirect)).toBe('/welcome');
    },
  );

  it('redirects home to the library with a mode', () => {
    TestBed.inject(AppModeService).setMode('guest');

    expect(TestBed.runInInjectionContext(homeRedirect)).toBe('/library');
  });
});
