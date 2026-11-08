import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { APP_NAME } from '../../core/app.config';
import { isLanguage } from '../../core/i18n/language';
import { LanguageService } from '../../core/i18n/language.service';
import { AppModeService } from '../../core/mode/app-mode.service';
import { AppearanceService } from '../../core/preferences/appearance.service';
import { isTextSize } from '../../core/preferences/preferences';
import { ShellStateService } from '../shell-state.service';

@Component({
  imports: [RouterLink, RouterLinkActive, RouterOutlet, TranslocoPipe],
  selector: 'app-desktop-shell',
  styleUrl: './desktop-shell.scss',
  templateUrl: './desktop-shell.html',
})
export class DesktopShell {
  readonly appName = APP_NAME;
  readonly state = inject(ShellStateService);
  readonly language = inject(LanguageService);
  readonly appearance = inject(AppearanceService);

  private readonly appMode = inject(AppModeService);
  private readonly router = inject(Router);
  private readonly activeOptions = {
    paths: 'subset' as const,
    queryParams: 'ignored' as const,
    fragment: 'ignored' as const,
    matrixParams: 'ignored' as const,
  };

  readonly localMode = computed(() => this.appMode.mode() === 'guest');

  isLibraryActive(): boolean {
    return (
      this.router.isActive('/library', this.activeOptions) ||
      this.router.isActive('/shelf', this.activeOptions)
    );
  }

  setLanguage(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (isLanguage(value)) {
      void this.language.set(value);
    }
  }

  setTextSize(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (isTextSize(value)) {
      this.appearance.setTextSize(value);
    }
  }
}
