import { inject, Service, type ComponentRef, type ViewContainerRef } from '@angular/core';
import { Router } from '@angular/router';
import type { ShelfDialog } from '../shared/shelf-dialog/shelf-dialog';

const LIBRARY_ACTIVE_OPTIONS = {
  paths: 'subset' as const,
  queryParams: 'ignored' as const,
  fragment: 'ignored' as const,
  matrixParams: 'ignored' as const,
};

/** Navigation behaviour shared by the desktop and mobile shells. */
@Service()
export class ShellNavigation {
  private readonly router = inject(Router);
  private readonly shelfDialogs = new WeakMap<
    ViewContainerRef,
    Promise<ComponentRef<ShelfDialog>>
  >();

  isLibraryActive(): boolean {
    return (
      this.router.isActive('/library', LIBRARY_ACTIVE_OPTIONS) ||
      this.router.isActive('/shelf', LIBRARY_ACTIVE_OPTIONS) ||
      this.router.isActive('/book', LIBRARY_ACTIVE_OPTIONS)
    );
  }

  async openShelfDialog(host: ViewContainerRef): Promise<void> {
    let pending = this.shelfDialogs.get(host);

    if (!pending) {
      // Cache the promise before awaiting so concurrent opens share one dialog.
      pending = this.createShelfDialog(host);
      this.shelfDialogs.set(host, pending);
    }

    (await pending).instance.open();
  }

  private async createShelfDialog(
    host: ViewContainerRef,
  ): Promise<ComponentRef<ShelfDialog>> {
    const { ShelfDialog: ShelfDialogComponent } =
      await import('../shared/shelf-dialog/shelf-dialog');
    const dialog = host.createComponent(ShelfDialogComponent);
    dialog.changeDetectorRef.detectChanges();

    return dialog;
  }
}
