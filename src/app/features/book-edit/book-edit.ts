import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { CoverService } from '../../core/covers/cover.service';
import { bookDetailsPatch, bookToDraft } from '../../core/library/book-edit';
import { emptyBookDraft, type BookDraft } from '../../core/library/book-draft';
import { reviewClearPatch } from '../../core/library/book-lookup';
import type { GenreKey } from '../../core/metadata/genres';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { ConfirmDialog } from '../../shared/confirm-dialog/confirm-dialog';
import { Cover } from '../../shared/cover/cover';
import { Dialog } from '../../shared/dialog/dialog';
import { EmptyState } from '../../shared/empty-state/empty-state';
import { BookForm, createBookForm } from '../add-book/book-form/book-form';

@Component({
  imports: [BookForm, ConfirmDialog, Cover, Dialog, EmptyState, TranslocoPipe],
  selector: 'app-book-edit',
  styleUrl: './book-edit.scss',
  templateUrl: './book-edit.html',
})
export class BookEdit {
  readonly id = input.required<string>();

  private readonly repository = inject(LibraryRepository);
  private readonly covers = inject(CoverService);
  private readonly router = inject(Router);
  private readonly dialog = viewChild.required(Dialog);
  private readonly confirmDialog = viewChild.required(ConfirmDialog);
  private readonly coverInput = viewChild<ElementRef<HTMLInputElement>>('coverInput');
  private initializedFor: string | null = null;
  private closeAfterDelete = false;

  readonly ready = this.repository.ready;
  readonly shelves = this.repository.shelves;
  readonly book = computed(() => this.repository.books().find((book) => book.id === this.id()));

  readonly model = signal<BookDraft>(emptyBookDraft());
  readonly form = createBookForm(this.model, () => this.save());

  readonly error = signal(false);
  readonly coverSaving = signal(false);
  readonly coverError = signal(false);
  readonly coverSaved = signal(false);
  readonly deleteError = signal(false);
  readonly deleting = signal(false);
  readonly hasLoans = computed(() => {
    const book = this.book();
    return book ? this.repository.loans().some((loan) => loan.bookId === book.id) : false;
  });

  constructor() {
    effect(() => {
      const book = this.book();

      if (!book || this.initializedFor === book.id) {
        return;
      }

      this.initializedFor = book.id;
      untracked(() => {
        this.model.set(bookToDraft(book));
        this.form().reset();
      });
    });
  }

  close(): void {
    this.dialog().close();
  }

  toggleGenre(key: GenreKey): void {
    this.model.update((draft) => ({
      ...draft,
      genres: draft.genres.includes(key)
        ? draft.genres.filter((genre) => genre !== key)
        : [...draft.genres, key],
    }));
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
    const book = this.book();

    if (!book || this.coverSaving() || this.form().submitting()) {
      return;
    }

    this.coverSaving.set(true);
    this.coverError.set(false);
    this.coverSaved.set(false);

    try {
      await this.covers.restoreOriginalCover(book);
      this.coverSaved.set(true);
    } catch {
      this.coverError.set(true);
    } finally {
      this.coverSaving.set(false);
    }
  }

  onDialogClosed(): void {
    if (this.closeAfterDelete) {
      void this.router.navigateByUrl('/library');
      return;
    }

    void this.router.navigate([{ outlets: { modal: null } }]);
  }

  openDelete(): void {
    this.deleteError.set(false);
    this.confirmDialog().open();
  }

  async deleteBook(): Promise<void> {
    const book = this.book();

    if (!book || this.deleting()) {
      return;
    }

    this.deleting.set(true);
    this.deleteError.set(false);

    try {
      await this.repository.deleteBook(book.id);
      this.covers.invalidate(book.id);
      this.closeAfterDelete = true;
      this.close();
    } catch {
      this.deleteError.set(true);
    } finally {
      this.deleting.set(false);
    }
  }

  private async saveCover(file: File): Promise<void> {
    const book = this.book();

    if (!book || this.coverSaving() || this.form().submitting()) {
      return;
    }

    this.coverSaving.set(true);
    this.coverError.set(false);
    this.coverSaved.set(false);

    try {
      await this.covers.replaceCustomCover(book, file);
      this.coverSaved.set(true);
    } catch {
      this.coverError.set(true);
    } finally {
      this.coverSaving.set(false);
    }
  }

  private async save(): Promise<void> {
    const book = this.book();

    // A cover change in flight snapshots the book too; let it finish first
    // so neither save computes its patch from stale data.
    if (!book || this.coverSaving()) {
      return;
    }

    this.error.set(false);

    try {
      const changes = bookDetailsPatch(this.model());
      await this.repository.patchBook(book.id, {
        ...changes,
        ...reviewClearPatch(book, changes),
      });
      this.close();
    } catch {
      this.error.set(true);
    }
  }
}
