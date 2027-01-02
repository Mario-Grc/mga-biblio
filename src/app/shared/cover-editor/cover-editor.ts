import { Component, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { CoverService } from '../../core/covers/cover.service';
import type { Book } from '../../core/models';

/**
 * Cover controls for a saved book: pick a new cover or restore the original
 * one, with the processing/error/saved feedback. The buttons can be hidden
 * when the host screen triggers the same actions from elsewhere (for
 * example, the book-detail actions menu) through `chooseCover`/`restoreCover`.
 */
@Component({
  imports: [TranslocoPipe],
  selector: 'app-cover-editor',
  styleUrl: './cover-editor.scss',
  templateUrl: './cover-editor.html',
})
export class CoverEditor {
  readonly book = input.required<Book>();
  /** Extra busy state owned by the host screen (for example, a form submit). */
  readonly disabled = input(false);
  readonly showButtons = input(true);
  /** Some hosts render their own live region for the saved message. */
  readonly announceSaved = input(true);
  readonly coverUpdated = output<void>();

  private readonly covers = inject(CoverService);
  private readonly coverInput = viewChild<ElementRef<HTMLInputElement>>('coverInput');

  readonly saving = signal(false);
  readonly error = signal(false);
  readonly saved = signal(false);

  private savePromise: Promise<void> | null = null;

  /** Resolves when no cover save is in flight (immediately if idle). */
  whenIdle(): Promise<void> {
    return this.savePromise ?? Promise.resolve();
  }

  chooseCover(): void {
    this.coverInput()?.nativeElement.click();
  }

  onCoverSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';

    if (file) {
      void this.saveCover(file);
    }
  }

  async restoreCover(): Promise<void> {
    if (this.saving() || this.disabled()) {
      return;
    }

    await this.runSave(() => this.covers.restoreOriginalCover(this.book()));
  }

  private async saveCover(file: File): Promise<void> {
    if (this.saving() || this.disabled()) {
      return;
    }

    await this.runSave(() => this.covers.replaceCustomCover(this.book(), file));
  }

  private async runSave(operation: () => Promise<void>): Promise<void> {
    this.saving.set(true);
    this.error.set(false);
    this.saved.set(false);

    const promise = (async () => {
      try {
        await operation();
        this.saved.set(true);
        this.coverUpdated.emit();
      } catch {
        this.error.set(true);
      } finally {
        this.saving.set(false);
      }
    })();
    this.savePromise = promise;

    try {
      await promise;
    } finally {
      if (this.savePromise === promise) {
        this.savePromise = null;
      }
    }
  }
}
