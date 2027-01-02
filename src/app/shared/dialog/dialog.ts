import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { Icon } from '../icon/icon';

let openDialogs = 0;

function lockPageScroll(): void {
  if (openDialogs++ === 0) {
    document.documentElement.classList.add('dialog-open');
  }
}

function unlockPageScroll(): void {
  if (openDialogs === 0) {
    return;
  }

  if (--openDialogs === 0) {
    document.documentElement.classList.remove('dialog-open');
  }
}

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
  /** Blocks closing the dialog from the UI while a save is in progress. */
  readonly busy = input(false);
  /** Lets the slotted content fill the panel and manage its own scrolling. */
  readonly fill = input(false);
  readonly closed = output<void>();

  private readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  private scrollLocked = false;
  private swallowNextClose = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.unlockScroll());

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

    this.lockScroll();
  }

  close(): void {
    const dialog = this.dialogRef()?.nativeElement;

    if (!dialog) {
      this.unlockScroll();
      this.closed.emit();
      return;
    }

    if (dialog.open && typeof dialog.close === 'function') {
      // Report the close now; swallow the native close event queued by close().
      this.swallowNextClose = true;
      dialog.close();
      this.unlockScroll();
      this.closed.emit();
      return;
    }

    dialog.removeAttribute('open');
    this.unlockScroll();
    this.closed.emit();
  }

  onClose(): void {
    if (this.swallowNextClose) {
      this.swallowNextClose = false;
      return;
    }

    this.unlockScroll();
    this.closed.emit();
  }

  private lockScroll(): void {
    if (this.scrollLocked) {
      return;
    }

    this.scrollLocked = true;
    lockPageScroll();
  }

  private unlockScroll(): void {
    if (!this.scrollLocked) {
      return;
    }

    this.scrollLocked = false;
    unlockPageScroll();
  }

  onCancel(event: Event): void {
    if (this.busy()) {
      event.preventDefault();
    }
  }

  onBackdrop(event: MouseEvent): void {
    if (this.busy()) {
      return;
    }

    const dialog = this.dialogRef()?.nativeElement;

    if (dialog && event.target === dialog) {
      this.close();
    }
  }
}
