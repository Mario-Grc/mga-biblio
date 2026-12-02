import { Component, computed, inject, input, output, signal, viewChild } from '@angular/core';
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
import { activeLoanFor } from '../../core/library/book-query';
import { createLoan, emptyLoanDraft, type LoanDraft } from '../../core/library/loan-actions';
import type { Book, Loan } from '../../core/models';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { Dialog } from '../dialog/dialog';

@Component({
  selector: 'app-loan-dialog',
  imports: [Dialog, FormField, FormRoot, TranslocoPipe],
  styleUrl: './loan-dialog.scss',
  templateUrl: './loan-dialog.html',
})
export class LoanDialog {
  readonly book = input.required<Book>();
  readonly saved = output<Loan>();

  private readonly repository = inject(LibraryRepository);
  private readonly dialog = viewChild.required(Dialog);

  readonly model = signal<LoanDraft>(emptyLoanDraft(localToday()));
  readonly form = createForm(
    this.model,
    (path) => {
      required(path.person);
      required(path.since);
      validate(path.person, ({ value }) => (value().trim() ? undefined : { kind: 'person' }));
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

  readonly personError = computed(() => this.fieldError(this.form.person()));
  readonly sinceError = computed(() => this.fieldError(this.form.since()));
  readonly submitting = computed(() => this.form().submitting());
  readonly error = signal(false);
  readonly alreadyLent = signal(false);

  open(): void {
    this.model.set(emptyLoanDraft(localToday()));
    this.form().reset();
    this.error.set(false);
    this.alreadyLent.set(false);
    this.dialog().open();
  }

  private async save(): Promise<void> {
    const book = this.book();
    this.error.set(false);
    this.alreadyLent.set(false);

    if (activeLoanFor(book, this.repository.loans())) {
      this.alreadyLent.set(true);
      return;
    }

    try {
      const loan = createLoan(book.id, this.model());
      await this.repository.saveLoan(loan);
      this.saved.emit(loan);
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

    return error.kind === 'person' ? 'loan.errors.person' : 'loan.errors.required';
  }
}
