import { Component, computed, ElementRef, inject, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { filter, map } from 'rxjs';
import { APP_NAME } from '../../core/app.config';
import { AppearanceService } from '../../core/preferences/appearance.service';
import { Icon } from '../../shared/icon/icon';
import { ShellStateService } from '../shell-state.service';
import { sectionTitleFor } from './section-title';

@Component({
  imports: [Icon, RouterLink, RouterLinkActive, RouterOutlet, TranslocoPipe],
  selector: 'app-mobile-shell',
  styleUrl: './mobile-shell.scss',
  templateUrl: './mobile-shell.html',
})
export class MobileShell {
  readonly appName = APP_NAME;
  readonly state = inject(ShellStateService);

  private readonly appearance = inject(AppearanceService);
  private readonly router = inject(Router);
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
  readonly sectionTitle = computed(() => sectionTitleFor(this.url(), this.state.shelves()));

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
      this.router.isActive('/shelf', this.activeOptions)
    );
  }

  closeMenu(): void {
    const menu = this.menu()?.nativeElement;
    if (menu) {
      menu.open = false;
    }
  }
}
