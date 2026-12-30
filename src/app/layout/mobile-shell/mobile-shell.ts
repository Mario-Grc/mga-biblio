import { Component, computed, inject, viewChild, ViewContainerRef } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { filter, map } from 'rxjs';
import { APP_NAME } from '../../core/app.config';
import { AppearanceService } from '../../core/preferences/appearance.service';
import { Icon } from '../../shared/icon/icon';
import { ShellNavigation } from '../shell-navigation.service';
import { ShellStateService } from '../shell-state.service';
import { currentShelfFor } from './current-shelf';
import { MobileMenu } from './mobile-menu/mobile-menu';

@Component({
  imports: [Icon, MobileMenu, RouterLink, RouterLinkActive, RouterOutlet, TranslocoPipe],
  selector: 'app-mobile-shell',
  styleUrl: './mobile-shell.scss',
  templateUrl: './mobile-shell.html',
})
export class MobileShell {
  readonly appName = APP_NAME;
  readonly state = inject(ShellStateService);
  readonly navigation = inject(ShellNavigation);

  private readonly appearance = inject(AppearanceService);
  private readonly router = inject(Router);
  private readonly dialogHost = viewChild.required('dialogHost', { read: ViewContainerRef });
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

  openShelfDialog(): void {
    void this.navigation.openShelfDialog(this.dialogHost());
  }
}
