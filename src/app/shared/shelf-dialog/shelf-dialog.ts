import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormField, FormRoot, form, validate } from '@angular/forms/signals';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '../../core/i18n/language.service';
import { createId } from '../../core/library/id';
import {
  createCustomShelf,
  nextShelfColor,
  SHELF_NAME_MAX_LENGTH,
  shelfNameError,
  updateCustomShelf,
} from '../../core/library/shelf-actions';
import { SHELF_COLORS, type Shelf, type ShelfColor } from '../../core/models';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { Dialog } from '../dialog/dialog';

interface ShelfDraft {
  name: string;
  color: ShelfColor;
}

const ERROR_KEYS: Record<string, string> = {
  required: 'shelf.errors.nameRequired',
  tooLong: 'shelf.errors.nameTooLong',
  duplicate: 'shelf.errors.duplicate',
};

let nextDialogId = 0;

/**
 * Creates a shelf or edits an existing custom one. Shared by the navigation
 * shells (create only) and the settings screen (create and edit).
 */
@Component({
  selector: 'app-shelf-dialog',
  imports: [Dialog, FormField, FormRoot, TranslocoPipe],
  styleUrl: './shelf-dialog.scss',
  templateUrl: './shelf-dialog.html',
})
export class ShelfDialog {
  readonly colors = SHELF_COLORS;
  readonly nameErrorId = `shelf-name-error-${nextDialogId++}`;

  private readonly repository = inject(LibraryRepository);
  private readonly language = inject(LanguageService);
  private readonly dialog = viewChild.required(Dialog);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  readonly editing = signal<Shelf | null>(null);
  readonly error = signal(false);
  readonly model = signal<ShelfDraft>({ name: '', color: SHELF_COLORS[0] });
  readonly form = form(
    this.model,
    (path) => {
      validate(path.name, ({ value }) => {
        const error = shelfNameError(value(), {
          shelves: this.repository.shelves(),
          excludeId: this.editing()?.id,
          locale: this.language.language(),
        });

        return error ? { kind: error } : undefined;
      });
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

  readonly nameError = computed(() => {
    const state = this.form.name();

    if (!state.touched()) {
      return null;
    }

    const error = state.errors()[0];
    return error ? (ERROR_KEYS[error.kind] ?? null) : null;
  });
  readonly nameErrorParams = { max: SHELF_NAME_MAX_LENGTH };
  readonly submitting = computed(() => this.form().submitting());

  open(shelf?: Shelf | null): void {
    this.editing.set(shelf ?? null);
    this.error.set(false);
    this.model.set({
      name: shelf ? (shelf.name ?? '') : '',
      color: shelf ? shelf.color : nextShelfColor(this.repository.shelves()),
    });
    this.form().reset();
    this.dialog().open();
    this.nameInput()?.nativeElement.focus();
  }

  private async save(): Promise<void> {
    const draft = this.model();
    const shelf = this.editing();

    this.error.set(false);

    try {
      if (shelf) {
        await this.repository.saveShelf(
          updateCustomShelf(shelf, { name: draft.name, color: draft.color }),
        );
      } else {
        await this.repository.saveShelf(
          createCustomShelf({
            id: createId(),
            name: draft.name,
            color: draft.color,
            now: new Date().toISOString(),
            shelves: this.repository.shelves(),
          }),
        );
      }

      this.dialog().close();
    } catch {
      this.error.set(true);
    }
  }
}
