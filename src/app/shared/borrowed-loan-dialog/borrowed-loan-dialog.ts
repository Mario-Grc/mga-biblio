import { Component, computed, inject, output, signal, viewChild } from '@angular/core';
import {
  FormField,
  FormRoot,
  form as createForm,
  required,
  validate,
  type ReadonlyFieldState,
} from '@angular/forms/signals';
import { TranslocoPipe } from '@jsverse/transloco';
import { localToday } from '../../core/library/book-actions';
import { createBook, parseAuthors } from '../../core/library/book-factory';
import { createLoan } from '../../core/library/loan-actions';
import type { Book } from '../../core/models';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { Dialog } from '../dialog/dialog';

/**
 * Form model for a received book. Authors stay as raw text (one per line)
 * and are parsed into a list only when the book is created.
 */
export interface BorrowedLoanDraft {
  title: string;
  authors: string;
  person: string;
  since: string;
  due: string;
}

export function emptyBorrowedLoanDraft(today: string): BorrowedLoanDraft {
  return {
    title: '',
    authors: '',
    person: '',
    since: today,
    due: '',
  };
}

/**
 * Registers a book lent to the user (`LOAN-07`). It creates the book first
 * (`borrowed`, no shelf) and then the loan; if the loan cannot be saved the
 * book stays in the catalogue and the dialog shows the error instead of
 * closing.
 */
@Component({
  selector: 'app-borrowed-loan-dialog',
  imports: [Dialog, FormField, FormRoot, TranslocoPipe],
  styleUrl: './borrowed-loan-dialog.scss',
  templateUrl: './borrowed-loan-dialog.html',
})
export class BorrowedLoanDialog {
  readonly saved = output<Book>();

  private readonly repository = inject(LibraryRepository);
  private readonly dialog = viewChild.required(Dialog);

  readonly model = signal<BorrowedLoanDraft>(emptyBorrowedLoanDraft(localToday()));
  readonly form = createForm(
    this.model,
    (path) => {
      required(path.title);
      validate(path.title, ({ value }) => (value().trim() ? undefined : { kind: 'title' }));
      required(path.authors);
      validate(path.authors, ({ value }) => (value().trim() ? undefined : { kind: 'authors' }));
      required(path.person);
      validate(path.person, ({ value }) => (value().trim() ? undefined : { kind: 'person' }));
      required(path.since);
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

  readonly titleError = computed(() => this.fieldError(this.form.title()));
  readonly authorsError = computed(() => this.fieldError(this.form.authors()));
  readonly personError = computed(() => this.fieldError(this.form.person()));
  readonly sinceError = computed(() => this.fieldError(this.form.since()));
  readonly submitting = computed(() => this.form().submitting());
  readonly error = signal(false);

  open(): void {
    this.model.set(emptyBorrowedLoanDraft(localToday()));
    this.form().reset();
    this.error.set(false);
    this.dialog().open();
  }

  private async save(): Promise<void> {
    this.error.set(false);

    try {
      const draft = this.model();
      const book = createBook({
        title: draft.title,
        authors: parseAuthors(draft.authors),
        cover: { kind: 'none' },
        ownership: 'borrowed',
        readingStatus: 'pending',
        shelfIds: [],
        source: 'manual',
      });
      await this.repository.createBook(book);

      const loan = createLoan(
        book.id,
        { person: draft.person, since: draft.since, due: draft.due },
        { direction: 'borrowed' },
      );
      await this.repository.saveLoan(loan);

      this.saved.emit(book);
      this.dialog().close();
    } catch {
      this.error.set(true);
    }
  }

  private fieldError(state: ReadonlyFieldState<unknown>): string | null {
    if (!state.touched()) {
      return null;
    }

    const error = state.errors()[0];

    if (!error) {
      return null;
    }

    return error.kind === 'person' ? 'borrowedLoan.errors.person' : 'borrowedLoan.errors.required';
  }
}
