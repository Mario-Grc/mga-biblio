import {
  Component,
  computed,
  ElementRef,
  inject,
  viewChild,
  ViewContainerRef,
  type ComponentRef,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { filter, map } from 'rxjs';
import { APP_NAME } from '../../core/app.config';
import { AppearanceService } from '../../core/preferences/appearance.service';
import { DetailsDismiss } from '../../shared/details-dismiss/details-dismiss';
import { Icon } from '../../shared/icon/icon';
import type { ShelfDialog } from '../../shared/shelf-dialog/shelf-dialog';
import { ShellStateService } from '../shell-state.service';
import { currentShelfFor } from './current-shelf';

@Component({
  imports: [DetailsDismiss, Icon, RouterLink, RouterLinkActive, RouterOutlet, TranslocoPipe],
  selector: 'app-mobile-shell',
  styleUrl: './mobile-shell.scss',
  templateUrl: './mobile-shell.html',
})
export class MobileShell {
  readonly appName = APP_NAME;
  readonly state = inject(ShellStateService);

  private readonly appearance = inject(AppearanceService);
  private readonly router = inject(Router);
  private readonly dialogHost = viewChild.required('dialogHost', { read: ViewContainerRef });
  private shelfDialog: ComponentRef<ShelfDialog> | null = null;
  readonly hideTabLabels = computed(() => {
    const size = this.appearance.textSize();
    return size === 'large' || size === 'x-large';
  });
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  readonly currentShelf = computed(() => currentShelfFor(this.url(), this.state.shelves()));

  private readonly menu = viewChild<ElementRef<HTMLDetailsElement>>('mobileMenu');
  private readonly activeOptions = {
    paths: 'subset' as const,
    queryParams: 'ignored' as const,
    fragment: 'ignored' as const,
    matrixParams: 'ignored' as const,
  };

  isLibraryActive(): boolean {
    return (
      this.router.isActive('/library', this.activeOptions) ||
      this.router.isActive('/shelf', this.activeOptions) ||
      this.router.isActive('/book', this.activeOptions)
    );
  }

  closeMenu(): void {
    const menu = this.menu()?.nativeElement;
    if (menu) {
      menu.open = false;
    }
  }

  openShelfDialog(): void {
    this.closeMenu();
    void this.showShelfDialog();
  }

  private async showShelfDialog(): Promise<void> {
    if (!this.shelfDialog) {
      const { ShelfDialog: ShelfDialogComponent } =
        await import('../../shared/shelf-dialog/shelf-dialog');
      this.shelfDialog = this.dialogHost().createComponent(ShelfDialogComponent);
      this.shelfDialog.changeDetectorRef.detectChanges();
    }

    this.shelfDialog.instance.open();
  }
}
