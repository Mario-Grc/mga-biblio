import { Component, ElementRef, inject, input, output, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import type { Shelf } from '../../../core/models';
import { DetailsDismiss } from '../../../shared/details-dismiss/details-dismiss';
import { Icon } from '../../../shared/icon/icon';
import { ShellStateService } from '../../shell-state.service';

@Component({
  imports: [DetailsDismiss, Icon, RouterLink, TranslocoPipe],
  selector: 'app-mobile-menu',
  styleUrl: './mobile-menu.scss',
  templateUrl: './mobile-menu.html',
})
export class MobileMenu {
  readonly currentShelf = input<Shelf | null>(null);
  readonly newShelfRequested = output<void>();

  readonly state = inject(ShellStateService);

  private readonly menu = viewChild<ElementRef<HTMLDetailsElement>>('mobileMenu');

  closeMenu(): void {
    const menu = this.menu()?.nativeElement;
    if (menu) {
      menu.open = false;
    }
  }

  createShelf(): void {
    this.closeMenu();
    this.newShelfRequested.emit();
  }
}
