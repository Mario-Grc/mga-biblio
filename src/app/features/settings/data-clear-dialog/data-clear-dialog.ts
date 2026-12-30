import { Component, computed, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { FormField, FormRoot, form, validate } from '@angular/forms/signals';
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
  imports: [Dialog, FormField, FormRoot, TranslocoPipe],
  selector: 'app-data-clear-dialog',
  styleUrl: './data-clear-dialog.scss',
  templateUrl: './data-clear-dialog.html',
})
export class DataClearDialog {
  readonly expectedWord = input.required<string>();
  readonly confirmed = output<void>();

  private readonly dialog = viewChild.required(Dialog);
  private readonly wordInput = viewChild<ElementRef<HTMLInputElement>>('wordInput');

  readonly wordModel = signal<{ word: string }>({ word: '' });
  readonly wordForm = form(
    this.wordModel,
    (path) => {
      validate(path.word, ({ value }) =>
        matchesConfirmationWord(value(), this.expectedWord())
          ? undefined
          : { kind: 'confirmation' },
      );
    },
    {
      submission: {
        action: async () => {
          this.confirmed.emit();
          this.dialog().close();
          return undefined;
        },
        onInvalid: (field) => field().markAsTouched(),
      },
    },
  );
  readonly canConfirm = computed(() =>
    matchesConfirmationWord(this.wordModel().word, this.expectedWord()),
  );

  open(): void {
    this.wordModel.set({ word: '' });
    this.wordForm().reset();
    this.dialog().open();
    this.wordInput()?.nativeElement.focus();
  }

  close(): void {
    this.dialog().close();
  }
}
