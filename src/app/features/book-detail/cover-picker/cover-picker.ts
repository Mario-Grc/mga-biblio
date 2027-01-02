import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { CoverService } from '../../../core/covers/cover.service';
import { coverIdentity } from '../../../core/covers/cover-url';
import type { CoverOption, CoverOptionsResult } from '../../../core/metadata/metadata';
import { MetadataService } from '../../../core/metadata/metadata.service';
import type { Book } from '../../../core/models';
import { Dialog } from '../../../shared/dialog/dialog';

type PickerState = 'loading' | 'no-sources' | 'error' | 'empty' | 'results';

/**
 * Lets the user choose another cover from the active metadata sources
 * (BOOK-20). The lookup runs when the dialog opens, not when the page loads.
 */
@Component({
  selector: 'app-cover-picker',
  imports: [Dialog, RouterLink, TranslocoPipe],
  styleUrl: './cover-picker.scss',
  templateUrl: './cover-picker.html',
})
export class CoverPicker {
  readonly book = input.required<Book>();
  readonly updated = output<void>();

  private readonly metadata = inject(MetadataService);
  private readonly covers = inject(CoverService);
  private readonly transloco = inject(TranslocoService);
  private readonly dialog = viewChild.required(Dialog);

  readonly loading = signal(false);
  readonly hasSources = signal(true);
  readonly lookFailed = signal(false);
  readonly options = signal<readonly CoverOption[]>([]);
  readonly failedImages = signal<ReadonlySet<string>>(new Set());
  readonly selection = signal<string | null>(null);
  readonly saving = signal(false);
  readonly saveError = signal(false);

  private request = 0;
  private saveRequest = 0;
  private dialogOpen = false;
  private lastBookId: string | null = null;

  constructor() {
    effect(() => {
      const bookId = this.book().id;

      if (this.lastBookId === null) {
        this.lastBookId = bookId;
        return;
      }

      if (this.lastBookId === bookId) {
        return;
      }

      this.lastBookId = bookId;
      untracked(() => this.reset());
    });
  }

  readonly visibleOptions = computed(() =>
    this.options().filter((option) => !this.failedImages().has(option.url)),
  );

  readonly currentUrl = computed<string | null>(() => {
    const cover = this.book().cover;

    if (cover.kind !== 'remote') {
      return null;
    }

    const options = this.options();
    const identity = coverIdentity(cover.url);
    const match = options.find((option) => coverIdentity(option.url) === identity);

    if (match) {
      return match.url;
    }

    if (identity.startsWith('openlibrary:isbn:')) {
      return (
        options.find(
          (option) => option.providerId === 'openLibrary' && option.edition === true,
        )?.url ?? null
      );
    }

    return null;
  });

  readonly state = computed<PickerState>(() => {
    if (this.loading()) {
      return 'loading';
    }

    if (!this.hasSources()) {
      return 'no-sources';
    }

    if (this.lookFailed() && this.options().length === 0) {
      return 'error';
    }

    if (this.visibleOptions().length === 0) {
      return 'empty';
    }

    return 'results';
  });

  readonly canConfirm = computed(() => {
    const selected = this.selection();

    return (
      !this.saving() &&
      selected !== null &&
      selected !== this.currentUrl() &&
      this.visibleOptions().some((option) => option.url === selected)
    );
  });

  open(): void {
    if (!this.isbn() || this.saving()) {
      return;
    }

    this.startSearch();
    this.dialog().open();
    this.dialogOpen = true;
  }

  retry(): void {
    if (this.loading() || this.saving()) {
      return;
    }

    this.startSearch();
  }

  onClosed(): void {
    this.dialogOpen = false;
    this.request++;
  }

  select(url: string): void {
    if (this.saving()) {
      return;
    }

    this.selection.set(url);
  }

  onImageError(url: string): void {
    const failed = new Set(this.failedImages());
    failed.add(url);
    this.failedImages.set(failed);

    if (this.selection() === url) {
      this.selection.set(null);
    }
  }

  sourceLabel(providerId: string): string {
    const provider = this.metadata.providers.find((candidate) => candidate.id === providerId);
    return this.transloco.translate(provider?.labelKey ?? providerId);
  }

  optionAlt(option: CoverOption): string {
    const title = this.book().title.trim();
    const source = this.sourceLabel(option.providerId);

    return title
      ? this.transloco.translate('book.coverAlt', { title, source })
      : this.transloco.translate('book.coverAltUntitled', { source });
  }

  optionLabel(option: CoverOption, index: number): string {
    const key =
      option.url === this.currentUrl() ? 'book.coverOptionCurrent' : 'book.coverOption';

    return this.transloco.translate(key, {
      position: String(index + 1),
      total: String(this.visibleOptions().length),
      source: this.sourceLabel(option.providerId),
    });
  }

  async confirm(): Promise<void> {
    const url = this.selection();

    if (!this.canConfirm() || url === null) {
      return;
    }

    const book = this.book();
    const bookId = book.id;
    const saveRequest = ++this.saveRequest;
    this.saving.set(true);
    this.saveError.set(false);

    try {
      await this.covers.chooseRemoteCover(book, url);

      if (saveRequest !== this.saveRequest || this.book().id !== bookId) {
        return;
      }

      this.saving.set(false);
      this.dialog().close();
      this.updated.emit();
    } catch {
      if (saveRequest !== this.saveRequest || this.book().id !== bookId) {
        return;
      }

      this.saveError.set(true);
      this.saving.set(false);
    }
  }

  private isbn(): string | undefined {
    const book = this.book();
    return book.isbn13?.trim() || book.isbn10?.trim() || undefined;
  }

  private startSearch(): void {
    const isbn = this.isbn();

    if (!isbn) {
      return;
    }

    const bookId = this.book().id;
    this.loading.set(true);
    this.hasSources.set(true);
    this.lookFailed.set(false);
    this.options.set([]);
    this.failedImages.set(new Set());
    this.selection.set(null);
    this.saveError.set(false);

    const request = ++this.request;
    void this.search(bookId, isbn, request);
  }

  private async search(bookId: string, isbn: string, request: number): Promise<void> {
    let result: CoverOptionsResult;

    try {
      result = await this.metadata.lookupCoversByIsbn(isbn);
    } catch {
      result = { covers: [], failed: true, hasSources: true };
    }

    if (request !== this.request || this.book().id !== bookId) {
      return;
    }

    this.options.set(result.covers);
    this.hasSources.set(result.hasSources);
    this.lookFailed.set(result.failed);
    this.loading.set(false);
    this.selection.set(this.currentUrl());
  }

  private reset(): void {
    this.request++;
    this.saveRequest++;
    this.loading.set(false);
    this.hasSources.set(true);
    this.lookFailed.set(false);
    this.options.set([]);
    this.failedImages.set(new Set());
    this.selection.set(null);
    this.saving.set(false);
    this.saveError.set(false);

    if (this.dialogOpen) {
      this.dialog().close();
    }
  }
}
