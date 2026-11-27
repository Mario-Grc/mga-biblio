import { Component, inject, input, output } from '@angular/core';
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
}
