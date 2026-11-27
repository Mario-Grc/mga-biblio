import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { APP_NAME } from '../../core/app.config';
import { Icon } from '../../shared/icon/icon';
import { ShellStateService } from '../shell-state.service';

@Component({
  imports: [Icon, RouterLink, RouterLinkActive, RouterOutlet, TranslocoPipe],
  selector: 'app-desktop-shell',
  styleUrl: './desktop-shell.scss',
  templateUrl: './desktop-shell.html',
})
export class DesktopShell {
  readonly appName = APP_NAME;
  readonly state = inject(ShellStateService);

  private readonly router = inject(Router);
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
}
