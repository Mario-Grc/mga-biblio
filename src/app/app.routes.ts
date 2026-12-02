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
        outlet: 'modal',
        loadComponent: () =>
          import('./features/add-book/add-book').then((component) => component.AddBook),
      },
      {
        path: 'edit/:id',
        outlet: 'modal',
        loadComponent: () =>
          import('./features/book-edit/book-edit').then((component) => component.BookEdit),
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
        loadComponent: () =>
          import('./features/settings/settings').then((component) => component.Settings),
      },
      {
        path: 'book/:id',
        loadComponent: () =>
          import('./features/book-detail/book-detail').then((component) => component.BookDetail),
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
