import { afterNextRender, Component, ElementRef, input, output, viewChild } from '@angular/core';
import { Icon } from '../icon/icon';

/**
 * Native modal dialog shared by the book editor, the loan form and the
 * confirmation prompts. It keeps the accessibility and focus behaviour of
 * `<dialog>` without adding a dependency.
 */
@Component({
  selector: 'app-dialog',
  imports: [Icon],
  styleUrl: './dialog.scss',
  templateUrl: './dialog.html',
})
export class Dialog {
  readonly title = input.required<string>();
  readonly closeLabel = input.required<string>();
  readonly wide = input(false);
  readonly openOnInit = input(false);
  readonly closed = output<void>();

  private readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    afterNextRender(() => {
      if (this.openOnInit()) {
        this.open();
      }
    });
  }

  open(): void {
    const dialog = this.dialogRef()?.nativeElement;

    if (!dialog || dialog.open) {
      return;
    }

    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  close(): void {
    const dialog = this.dialogRef()?.nativeElement;

    if (!dialog) {
      this.closed.emit();
      return;
    }

    if (dialog.open && typeof dialog.close === 'function') {
      dialog.close();
      return;
    }

    dialog.removeAttribute('open');
    this.closed.emit();
  }

  onClose(): void {
    this.closed.emit();
  }

  onBackdrop(event: MouseEvent): void {
    const dialog = this.dialogRef()?.nativeElement;

    if (dialog && event.target === dialog) {
      this.close();
    }
  }
}
