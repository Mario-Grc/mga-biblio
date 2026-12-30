import { Component, inject, viewChild, ViewContainerRef } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { APP_NAME } from '../../core/app.config';
import { Icon } from '../../shared/icon/icon';
import { ShellNavigation } from '../shell-navigation.service';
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
  readonly navigation = inject(ShellNavigation);

  private readonly dialogHost = viewChild.required('dialogHost', { read: ViewContainerRef });

  openShelfDialog(): void {
    void this.navigation.openShelfDialog(this.dialogHost());
  }
}
