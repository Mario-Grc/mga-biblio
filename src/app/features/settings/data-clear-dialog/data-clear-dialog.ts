import { Component, computed, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Dialog } from '../../../shared/dialog/dialog';

/** Trims and lowercases both sides so ` BORRAR `, `borrar` and `BORRAR` all match. */
export function matchesConfirmationWord(value: string, expected: string): boolean {
  return value.trim().toLowerCase() === expected.trim().toLowerCase();
}

/**
 * Extra confirmation for deleting every local datum: the user has to type the
 * word for the active language (see `settings.dataClear.confirmWord`) before the
 * confirm button enables. The parent owns the actual deletion; cancelling
 * simply closes the dialog, like `ConfirmDialog`.
 */
@Component({
  imports: [Dialog, TranslocoPipe],
  selector: 'app-data-clear-dialog',
  styleUrl: './data-clear-dialog.scss',
  templateUrl: './data-clear-dialog.html',
})
export class DataClearDialog {
  readonly expectedWord = input.required<string>();
  readonly confirmed = output<void>();

  private readonly dialog = viewChild.required(Dialog);
  private readonly wordInput = viewChild<ElementRef<HTMLInputElement>>('wordInput');

  readonly text = signal('');
  readonly canConfirm = computed(() => matchesConfirmationWord(this.text(), this.expectedWord()));

  open(): void {
    this.text.set('');
    this.dialog().open();
    this.wordInput()?.nativeElement.focus();
  }

  close(): void {
    this.dialog().close();
  }

  setText(event: Event): void {
    this.text.set((event.target as HTMLInputElement).value);
  }

  confirm(event?: Event): void {
    event?.preventDefault();

    if (!this.canConfirm()) {
      return;
    }

    this.confirmed.emit();
    this.dialog().close();
  }
}
