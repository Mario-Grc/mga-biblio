import {
  Component,
  computed,
  effect,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
  type WritableSignal,
} from '@angular/core';
import {
  FormField,
  FormRoot,
  min,
  required,
  validate,
  form,
  type FieldTree,
  type ReadonlyFieldState,
} from '@angular/forms/signals';
import { TranslocoPipe } from '@jsverse/transloco';
import { isValidIsbn } from '../../../core/isbn/isbn';
import { BOOK_FORMATS } from '../../../core/library/book-query';
import type { BookDraft } from '../../../core/library/book-draft';
import type { GenreKey } from '../../../core/metadata/genres';
import type { BookFormat, ReadingStatus, Shelf } from '../../../core/models';
import { GenrePicker } from '../../../shared/genre-picker/genre-picker';
import { ShelfPicker, type ShelfToggle } from '../../../shared/shelf-picker/shelf-picker';

const READING_STATUSES: readonly ReadingStatus[] = ['pending', 'reading', 'read', 'abandoned'];

/**
 * Full book form shared by the "A mano" tab and the review step shown after
 * choosing a search result. The parent owns the model and the submission.
 */
@Component({
  selector: 'app-book-form',
  imports: [FormField, FormRoot, GenrePicker, ShelfPicker, TranslocoPipe],
  styleUrl: './book-form.scss',
  templateUrl: './book-form.html',
})
export class BookForm {
  readonly form = input.required<FieldTree<BookDraft>>();
  readonly shelves = input.required<readonly Shelf[]>();
  readonly shelfIds = input.required<readonly string[]>();
  readonly coverPreview = input<string | null>(null);
  readonly coverLoading = input(false);
  readonly coverError = input(false);
  readonly noticeKey = input<string | null>(null);
  readonly error = input(false);
  readonly submitLabelKey = input.required<string>();
  readonly savingLabelKey = input('addBook.saving');
  readonly showCover = input(true);
  readonly showDestination = input(true);
  readonly showReadingState = input(true);

  readonly shelfToggled = output<ShelfToggle>();
  readonly genreToggled = output<GenreKey>();
  readonly coverSelected = output<File>();
  readonly coverCleared = output<void>();

  readonly formats: readonly BookFormat[] = BOOK_FORMATS;
  readonly statuses = READING_STATUSES;

  readonly titleError = computed(() => this.fieldError(this.form().title()));
  readonly authorsError = computed(() => this.fieldError(this.form().authors()));
  readonly isbnError = computed(() => this.fieldError(this.form().isbn()));
  readonly yearError = computed(() => this.fieldError(this.form().publishedYear()));
  readonly pagesError = computed(() => this.fieldError(this.form().pages()));
  readonly priceError = computed(() => this.fieldError(this.form().price()));

  readonly isOwned = computed(() => this.form().ownership().value() === 'owned');
  readonly submitting = computed(() => this.form()().submitting());
  readonly extraLanguage = computed(() => {
    const code = this.form().language().value();
    return code && code !== 'es' && code !== 'en' ? code : null;
  });

  readonly coverFailed = signal(false);

  private readonly coverInput = viewChild<ElementRef<HTMLInputElement>>('coverInput');

  constructor() {
    effect(() => {
      this.coverPreview();
      this.coverFailed.set(false);
    });
  }

  chooseCover(): void {
    this.coverInput()?.nativeElement.click();
  }

  onCoverSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (file) {
      this.coverSelected.emit(file);
    }

    input.value = '';
  }

  private fieldError(state: ReadonlyFieldState<unknown>): string | null {
    if (!state.touched()) {
      return null;
    }

    const error = state.errors()[0];

    if (!error) {
      return null;
    }

    switch (error.kind) {
      case 'required':
        return 'addBook.errors.required';
      case 'isbn':
        return 'addBook.errors.isbn';
      case 'min':
      case 'max':
        return 'addBook.errors.number';
      default:
        return 'addBook.errors.invalid';
    }
  }
}

export function createBookForm(
  model: WritableSignal<BookDraft>,
  save: () => Promise<void>,
): FieldTree<BookDraft> {
  return form(
    model,
    (path) => {
      required(path.title);
      required(path.authors);
      min(path.publishedYear, 1);
      min(path.pages, 1);
      min(path.price, 0);
      validate(path.title, ({ value }) => (value().trim() ? undefined : { kind: 'required' }));
      validate(path.authors, ({ value }) => (value().trim() ? undefined : { kind: 'required' }));
      validate(path.isbn, ({ value }) => {
        const isbn = value().trim();
        return isbn && !isValidIsbn(isbn) ? { kind: 'isbn' } : undefined;
      });
    },
    {
      submission: {
        action: async () => {
          await save();
          return undefined;
        },
        onInvalid: (field) => field().markAsTouched(),
      },
    },
  );
}
