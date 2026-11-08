import { Routes } from '@angular/router';
import { appModeGuard, homeRedirect } from './core/mode/app-mode.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: homeRedirect,
  },
  {
    path: 'welcome',
    loadComponent: () =>
      import('./features/welcome/welcome').then((component) => component.Welcome),
  },
  {
    path: '',
    canActivate: [appModeGuard],
    children: [
      {
        path: 'library',
        loadComponent: () =>
          import('./features/library/library').then((component) => component.Library),
      },
      {
        path: 'shelf/:id',
        loadComponent: () =>
          import('./features/library/library').then((component) => component.Library),
      },
      {
        path: 'add',
        data: { titleKey: 'nav.addBook' },
        loadComponent: () =>
          import('./features/placeholder/placeholder').then((component) => component.Placeholder),
      },
      {
        path: 'wishlist',
        data: { titleKey: 'nav.wishlist' },
        loadComponent: () =>
          import('./features/placeholder/placeholder').then((component) => component.Placeholder),
      },
      {
        path: 'loans',
        data: { titleKey: 'nav.loans' },
        loadComponent: () =>
          import('./features/placeholder/placeholder').then((component) => component.Placeholder),
      },
      {
        path: 'stats',
        data: { titleKey: 'nav.stats' },
        loadComponent: () =>
          import('./features/placeholder/placeholder').then((component) => component.Placeholder),
      },
      {
        path: 'settings',
        data: { titleKey: 'nav.settings' },
        loadComponent: () =>
          import('./features/placeholder/placeholder').then((component) => component.Placeholder),
      },
      {
        path: 'book/:id',
        data: { titleKey: 'nav.bookDetail' },
        loadComponent: () =>
          import('./features/placeholder/placeholder').then((component) => component.Placeholder),
      },
      {
        path: '**',
        redirectTo: 'library',
      },
    ],
  },
  {
    path: '**',
    redirectTo: '',
  },
];
