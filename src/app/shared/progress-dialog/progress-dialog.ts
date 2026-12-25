import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { FormField, FormRoot, form as createForm, min, required } from '@angular/forms/signals';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { FormatService } from '../../core/i18n/format.service';
import {
  clampProgressPage,
  localToday,
  progressPatch,
  progressPercent,
} from '../../core/library/book-actions';
import type { Book } from '../../core/models';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { Dialog } from '../dialog/dialog';

interface ProgressDraft {
  page: number | null;
  markAsRead: boolean;
}

@Component({
  selector: 'app-progress-dialog',
  imports: [Dialog, FormField, FormRoot, TranslocoPipe],
  styleUrl: './progress-dialog.scss',
  templateUrl: './progress-dialog.html',
})
export class ProgressDialog {
  private readonly repository = inject(LibraryRepository);
  private readonly format = inject(FormatService);
  private readonly transloco = inject(TranslocoService);
  private readonly dialog = viewChild.required(Dialog);

  readonly targetBook = signal<Book | null>(null);
  readonly model = signal<ProgressDraft>({ page: null, markAsRead: false });
  readonly form = createForm(
    this.model,
    (path) => {
      required(path.page);
      min(path.page, 0);
    },
    {
      submission: {
        action: async () => {
          await this.save();
        },
        onInvalid: (field) => field().markAsTouched(),
      },
    },
  );

  readonly submitting = computed(() => this.form().submitting());
  readonly error = signal(false);

  readonly dialogTitle = computed(() =>
    this.transloco.translate('progress.title', { title: this.targetBook()?.title ?? '' }),
  );

  readonly pages = computed(() => this.targetBook()?.pages);

  readonly clampedPage = computed(() => {
    const page = this.model().page;
    return page === null ? undefined : clampProgressPage(page, this.pages());
  });

  readonly percentText = computed(() => {
    const pages = this.pages();
    const page = this.model().markAsRead && pages ? pages : this.clampedPage();

    if (page === undefined || !pages) {
      return null;
    }

    return this.format.formatPercent(progressPercent(page, pages) / 100);
  });

  readonly pageHint = computed(() => {
    const pages = this.pages();

    if (!pages) {
      return null;
    }

    return this.transloco.translate('progress.pageHint', {
      pages: this.format.formatNumber(pages),
    });
  });

  readonly pageError = computed(() => {
    const state = this.form.page();

    if (!state.touched()) {
      return null;
    }

    const error = state.errors()[0];

    if (!error) {
      return null;
    }

    return error.kind === 'min' ? 'progress.errors.min' : 'progress.errors.required';
  });

  open(book: Book): void {
    this.targetBook.set(book);
    this.model.set({ page: book.progressPage ?? null, markAsRead: false });
    this.form().reset();
    this.error.set(false);
    this.dialog().open();
  }

  private async save(): Promise<void> {
    const book = this.targetBook();
    const page = this.model().page;

    if (!book || page === null) {
      return;
    }

    this.error.set(false);

    const patch = progressPatch(book, page, this.model().markAsRead, localToday());

    if (!patch) {
      this.error.set(true);
      return;
    }

    try {
      await this.repository.patchBook(book.id, patch);
      this.dialog().close();
    } catch {
      this.error.set(true);
    }
  }
}
