import { Component, input, output, viewChild } from '@angular/core';
import { Dialog } from '../dialog/dialog';

/**
 * Short confirmation prompt inside the shared dialog. The parent opens it and
 * reacts to `confirmed`; cancelling simply closes it.
 */
@Component({
  selector: 'app-confirm-dialog',
  imports: [Dialog],
  styleUrl: './confirm-dialog.scss',
  templateUrl: './confirm-dialog.html',
})
export class ConfirmDialog {
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly hint = input<string | null>(null);
  readonly confirmLabel = input.required<string>();
  readonly cancelLabel = input.required<string>();
  readonly closeLabel = input.required<string>();
  readonly confirmed = output<void>();

  private readonly dialog = viewChild.required(Dialog);

  open(): void {
    this.dialog().open();
  }

  confirm(): void {
    this.confirmed.emit();
    this.dialog().close();
  }
}
