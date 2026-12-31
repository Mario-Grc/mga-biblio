import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormField, FormRoot, form, min } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { CoverService } from '../../core/covers/cover.service';
import { FormatService } from '../../core/i18n/format.service';
import {
  sortWishlistBooks,
  wishlistSummary,
  wishlistToLibraryPatch,
} from '../../core/library/wishlist-actions';
import type { Book } from '../../core/models';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { ConfirmDialog } from '../../shared/confirm-dialog/confirm-dialog';
import { Cover, type CoverSubject } from '../../shared/cover/cover';
import { EmptyState } from '../../shared/empty-state/empty-state';
import { RepositoryState } from '../../shared/repository-state/repository-state';
import { Icon } from '../../shared/icon/icon';

interface WishlistItem {
  book: Book;
  /** Title shown on the card: the ISBN for books still to complete. */
  title: string;
  coverBook: CoverSubject;
  addedOn: string;
  price: string | null;
}

/** Display title for a wishlist book, falling back to its ISBN. */
function displayTitle(book: Book): string {
  return book.title.trim() || book.isbn13 || book.isbn10 || '';
}

interface WishlistNotice {
  key: string;
  params: Record<string, string | number>;
}

@Component({
  imports: [
    ConfirmDialog,
    Cover,
    EmptyState,
    FormField,
    FormRoot,
    Icon,
    RepositoryState,
    RouterLink,
    TranslocoPipe,
  ],
  selector: 'app-wishlist',
  styleUrl: './wishlist.scss',
  templateUrl: './wishlist.html',
})
export class Wishlist {
  private readonly repository = inject(LibraryRepository);
  private readonly covers = inject(CoverService);
  private readonly format = inject(FormatService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly priceInput = viewChild<ElementRef<HTMLInputElement>>('priceInput');
  private readonly focusPriceInput = signal(false);
  private readonly focusPriceButtonId = signal<string | null>(null);
  private readonly confirmDialog = viewChild.required(ConfirmDialog);

  readonly ready = this.repository.ready;
  readonly initializationError = this.repository.initializationError;
  readonly items = computed<WishlistItem[]>(() => {
    const locale = this.format.language();

    return sortWishlistBooks(this.repository.books(), locale).map((book) => {
      const title = displayTitle(book);

      return {
        book,
        title,
        coverBook: { id: book.id, title, authors: book.authors, cover: book.cover },
        addedOn: this.format.formatDate(book.addedAt),
        price: book.price !== undefined ? this.format.formatCurrency(book.price) : null,
      };
    });
  });

  readonly summaryText = computed(() => this.buildSummaryText());

  readonly editingPriceId = signal<string | null>(null);
  readonly priceModel = signal<{ price: number | null }>({ price: null });
  readonly priceForm = form(
    this.priceModel,
    (path) => {
      min(path.price, 0);
    },
    {
      submission: {
        action: async () => {
          await this.savePrice();
          return undefined;
        },
        onInvalid: (field) => field().markAsTouched(),
      },
    },
  );
  readonly priceSubmitting = computed(() => this.priceForm().submitting());
  readonly priceInvalid = computed(() => {
    const state = this.priceForm.price();
    return state.touched() && state.errors().length > 0;
  });
  readonly priceError = signal(false);
  readonly movingId = signal<string | null>(null);
  readonly removingId = signal<string | null>(null);
  readonly removeBook = signal<Book | null>(null);
  readonly removeTitle = computed(() => {
    const book = this.removeBook();
    return book ? displayTitle(book) : '';
  });
  readonly actionError = signal(false);
  readonly notice = signal<WishlistNotice | null>(null);

  constructor() {
    afterRenderEffect({
      write: () => {
        if (this.focusPriceInput()) {
          this.focusPriceInput.set(false);
          this.priceInput()?.nativeElement.focus();
          return;
        }

        const buttonId = this.focusPriceButtonId();

        if (buttonId) {
          this.focusPriceButtonId.set(null);
          this.focusPriceButton(buttonId)?.focus();
        }
      },
    });
  }

  startPriceEdit(book: Book): void {
    this.editingPriceId.set(book.id);
    this.priceModel.set({ price: book.price ?? null });
    this.priceForm().reset();
    this.priceError.set(false);
    this.focusPriceInput.set(true);
  }

  cancelPriceEdit(): void {
    const id = this.editingPriceId();

    this.editingPriceId.set(null);
    this.priceError.set(false);
    this.focusPriceButtonId.set(id);
  }

  async haveIt(book: Book): Promise<void> {
    if (this.movingId() !== null) {
      return;
    }

    this.movingId.set(book.id);
    this.actionError.set(false);
    this.notice.set(null);

    try {
      await this.repository.patchBook(book.id, wishlistToLibraryPatch());
      this.notice.set({ key: 'wishlist.moved', params: { title: book.title } });
    } catch {
      this.actionError.set(true);
    } finally {
      this.movingId.set(null);
    }
  }

  openRemove(book: Book): void {
    this.removeBook.set(book);
    this.actionError.set(false);
    this.confirmDialog().open();
  }

  async removeBookConfirmed(): Promise<void> {
    const book = this.removeBook();

    if (!book || this.removingId() !== null) {
      return;
    }

    this.removingId.set(book.id);
    this.actionError.set(false);
    this.notice.set(null);

    try {
      await this.repository.deleteBook(book.id);
      this.covers.invalidate(book.id);
      this.notice.set({ key: 'wishlist.removed', params: { title: book.title } });
      this.removeBook.set(null);
    } catch {
      this.actionError.set(true);
    } finally {
      this.removingId.set(null);
    }
  }

  private buildSummaryText(): WishlistNotice {
    const { count, pricedCount, total } = wishlistSummary(this.repository.books());

    if (pricedCount === 0) {
      return {
        key: count === 1 ? 'wishlist.summaryOneNoPrice' : 'wishlist.summaryManyNoPrice',
        params: { count },
      };
    }

    return {
      key: count === 1 ? 'wishlist.summaryOne' : 'wishlist.summaryMany',
      params: { count, total: this.format.formatCurrency(total) },
    };
  }

  private focusPriceButton(id: string): HTMLButtonElement | undefined {
    const buttons =
      this.host.nativeElement.querySelectorAll<HTMLButtonElement>('[data-price-edit]');

    return Array.from(buttons).find((button) => button.dataset['priceEdit'] === id);
  }

  private async savePrice(): Promise<void> {
    const id = this.editingPriceId();

    if (!id) {
      return;
    }

    this.priceError.set(false);

    try {
      await this.repository.patchBook(id, { price: this.priceModel().price ?? undefined });
      this.editingPriceId.set(null);
      this.focusPriceButtonId.set(id);
    } catch {
      this.priceError.set(true);
    }
  }
}
