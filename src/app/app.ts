import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AppModeService } from './core/mode/app-mode.service';
import { DesktopShell } from './layout/desktop-shell/desktop-shell';
import { LayoutService } from './layout/layout.service';
import { MobileShell } from './layout/mobile-shell/mobile-shell';
import { IconSprite } from './shared/icon/icon-sprite';
import { UpdateBanner } from './shared/update-banner/update-banner';

@Component({
  imports: [DesktopShell, IconSprite, MobileShell, RouterOutlet, UpdateBanner],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  readonly layout = inject(LayoutService);
  readonly appMode = inject(AppModeService);
}
