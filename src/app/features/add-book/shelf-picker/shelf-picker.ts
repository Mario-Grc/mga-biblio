import { Component, inject, input, output } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { Shelf } from '../../../core/models';
import { Icon } from '../../../shared/icon/icon';

export interface ShelfToggle {
  id: string;
  checked: boolean;
}

@Component({
  selector: 'app-shelf-picker',
  imports: [Icon, TranslocoPipe],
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
      return this.transloco.translate('addBook.noShelves');
    }

    return this.shelves()
      .filter((shelf) => selectedIds.includes(shelf.id))
      .map((shelf) =>
        shelf.kind === 'favorites'
          ? this.transloco.translate('shelf.favorites')
          : (shelf.name ?? ''),
      )
      .filter(Boolean)
      .join(', ');
  }

  toggle(id: string, event: Event): void {
    this.toggled.emit({ id, checked: (event.target as HTMLInputElement).checked });
  }
}
