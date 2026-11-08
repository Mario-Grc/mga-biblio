import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { AppModeService } from './app-mode.service';

export const appModeGuard: CanActivateFn = () => {
  if (inject(AppModeService).mode() !== 'guest') {
    return inject(Router).createUrlTree(['/welcome']);
  }

  return true;
};

export const homeRedirect = (): string =>
  inject(AppModeService).mode() === 'guest' ? '/library' : '/welcome';
