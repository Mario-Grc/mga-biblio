import { Component, inject, input, output, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import type { Shelf } from '../../core/models';
import { DetailsDismiss } from '../details-dismiss/details-dismiss';
import { Icon } from '../icon/icon';

export interface ShelfToggle {
  id: string;
  checked: boolean;
}

@Component({
  selector: 'app-shelf-picker',
  imports: [DetailsDismiss, Icon],
  styleUrl: './shelf-picker.scss',
  templateUrl: './shelf-picker.html',
})
export class ShelfPicker {
  readonly shelves = input.required<readonly Shelf[]>();
  readonly selectedIds = input.required<readonly string[]>();
  readonly toggled = output<ShelfToggle>();

  /** True when the panel opened upwards because there was no room below. */
  protected readonly panelUp = signal(false);

  private readonly transloco = inject(TranslocoService);

  summary(): string {
    const selectedIds = this.selectedIds();

    if (selectedIds.length === 0) {
      return this.transloco.translate('shelf.none');
    }

    return this.shelves()
      .filter((shelf) => selectedIds.includes(shelf.id))
      .map((shelf) => this.shelfName(shelf))
      .filter(Boolean)
      .join(', ');
  }

  shelfName(shelf: Shelf): string {
    return shelf.kind === 'favorites'
      ? this.transloco.translate('shelf.favorites')
      : (shelf.name ?? '');
  }

  toggle(id: string, event: Event): void {
    this.toggled.emit({ id, checked: (event.target as HTMLInputElement).checked });
  }

  /**
   * The panel opens downwards by default. When the summary sits close to the
   * bottom of the viewport (and there is more room above), open upwards so the
   * panel is not cut off by the viewport edge or the mobile tab bar.
   */
  onToggle(event: Event): void {
    const details = event.currentTarget as HTMLDetailsElement;

    if (!details.open) {
      this.panelUp.set(false);
      return;
    }

    const summary = details.querySelector('summary');
    const panel = details.querySelector('.shelf-picker__panel');

    if (!summary || !panel) {
      return;
    }

    const summaryRect = summary.getBoundingClientRect();
    const panelHeight = panel.getBoundingClientRect().height;
    const spaceBelow = window.innerHeight - summaryRect.bottom;
    const spaceAbove = summaryRect.top;

    this.panelUp.set(spaceBelow < panelHeight && spaceAbove > spaceBelow);
  }
}
