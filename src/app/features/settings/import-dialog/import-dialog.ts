import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { CoverService } from '../../../core/covers/cover.service';
import { FileService } from '../../../core/files/file.service';
import { FormatService } from '../../../core/i18n/format.service';
import { LanguageService } from '../../../core/i18n/language.service';
import { booksFromCsv, type CsvRowError } from '../../../core/import-export/csv-books';
import {
  detectImportKind,
  previewImport,
  prepareCsvImport,
  prepareLibraryImport,
  resolveImport,
  type ImportConflictMode,
  type ImportPreparation,
  type ImportSummary,
} from '../../../core/import-export/import-plan';
import { parseLibraryJson } from '../../../core/import-export/library-json';
import { LibraryRepository } from '../../../core/repositories/library.repository';
import { Dialog } from '../../../shared/dialog/dialog';

const MAX_FILE_SIZE = 50 * 1024 * 1024;
const SHOWN_ERROR_LINES = 5;

/** Row-error reasons are kebab-case in code; the translation keys are camelCase. */
const ROW_ERROR_KEYS: Record<CsvRowError['reason'], string> = {
  'missing-title': 'importDialog.preview.errorReason.missingTitle',
  'missing-authors': 'importDialog.preview.errorReason.missingAuthors',
  'duplicate-id': 'importDialog.preview.errorReason.duplicateId',
  'invalid-row': 'importDialog.preview.errorReason.invalidRow',
};

type DialogState = 'choose' | 'reading' | 'preview' | 'importing' | 'result' | 'error';
type ErrorReason =
  | 'file'
  | 'fileKind'
  | 'tooLarge'
  | 'json'
  | 'version'
  | 'csv'
  | 'read'
  | 'import'
  | 'quota';

@Component({
  selector: 'app-import-dialog',
  imports: [Dialog, TranslocoPipe],
  styleUrl: './import-dialog.scss',
  templateUrl: './import-dialog.html',
})
export class ImportDialog {
  private readonly repository = inject(LibraryRepository);
  private readonly covers = inject(CoverService);
  private readonly files = inject(FileService);
  private readonly language = inject(LanguageService);
  private readonly format = inject(FormatService);
  private readonly injector = inject(Injector);

  private readonly dialog = viewChild.required(Dialog);
  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');
  private readonly previewTitle = viewChild<ElementRef<HTMLElement>>('previewTitle');
  private readonly resultClose = viewChild<ElementRef<HTMLButtonElement>>('resultClose');

  readonly conflictModes: readonly ImportConflictMode[] = ['skip', 'combine', 'replace'];
  readonly state = signal<DialogState>('choose');
  readonly fileName = signal('');
  readonly fileKind = signal<'json' | 'csv' | null>(null);
  readonly preparation = signal<ImportPreparation | null>(null);
  readonly summary = signal<ImportSummary | null>(null);
  readonly errorReason = signal<ErrorReason | null>(null);
  readonly mode = signal<ImportConflictMode>('combine');

  private readonly selectedFile = signal<File | null>(null);

  readonly preview = computed(() => {
    const preparation = this.preparation();

    if (!preparation) {
      return null;
    }

    return previewImport(
      preparation,
      { books: this.repository.books(), loans: this.repository.loans() },
      this.mode(),
      { now: new Date().toISOString() },
    );
  });

  readonly hasConflicts = computed(() => (this.preview()?.conflicts ?? 0) > 0);
  readonly shownErrors = computed(() =>
    (this.preparation()?.errors ?? []).slice(0, SHOWN_ERROR_LINES),
  );
  readonly errorMessageKey = computed(() => {
    const reason = this.errorReason();
    return reason ? `importDialog.error.${reason}` : null;
  });
  readonly canRetry = computed(() => {
    const reason = this.errorReason();

    return (
      reason === 'import' ||
      reason === 'quota' ||
      (this.selectedFile() !== null &&
        (reason === 'read' || reason === 'json' || reason === 'version' || reason === 'csv' || reason === 'fileKind'))
    );
  });

  open(): void {
    this.reset();
    this.dialog().open();
  }

  close(): void {
    this.dialog().close();
  }

  onClosed(): void {
    this.reset();
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;

    this.selectedFile.set(file);

    if (file) {
      void this.processFile(file);
    }
  }

  changeFile(): void {
    this.preparation.set(null);
    this.summary.set(null);
    this.errorReason.set(null);
    this.selectedFile.set(null);
    this.fileName.set('');
    this.fileKind.set(null);
    this.state.set('choose');

    const input = this.fileInput()?.nativeElement;

    if (input) {
      input.value = '';
    }

    this.focusLater(() => this.fileInput()?.nativeElement.focus());
  }

  setMode(mode: ImportConflictMode): void {
    this.mode.set(mode);
  }

  async runImport(): Promise<void> {
    const preparation = this.preparation();

    if (!preparation) {
      return;
    }

    this.state.set('importing');
    this.errorReason.set(null);

    try {
      const { data, summary } = resolveImport(
        preparation,
        {
          books: this.repository.books(),
          shelves: this.repository.shelves(),
          loans: this.repository.loans(),
          settings: this.repository.settings(),
        },
        this.mode(),
        { now: new Date().toISOString() },
      );

      await this.repository.importAll(data, 'merge');
      this.covers.invalidateAll();
      this.summary.set(summary);
      this.state.set('result');
      this.focusLater(() => this.resultClose()?.nativeElement.focus());
    } catch (error) {
      this.errorReason.set(isQuotaError(error) ? 'quota' : 'import');
      this.state.set('error');
    }
  }

  retry(): void {
    const reason = this.errorReason();

    if (reason === 'import' || reason === 'quota') {
      void this.runImport();
      return;
    }

    const file = this.selectedFile();

    if (file) {
      void this.processFile(file);
    }
  }

  formatCount(value: number): string {
    return this.format.formatNumber(value);
  }

  rowErrorKey(reason: CsvRowError['reason']): string {
    return ROW_ERROR_KEYS[reason];
  }

  private async processFile(file: File): Promise<void> {
    this.errorReason.set(null);
    this.summary.set(null);
    this.preparation.set(null);

    if (file.size > MAX_FILE_SIZE) {
      this.errorReason.set('tooLarge');
      this.state.set('error');
      return;
    }

    this.state.set('reading');
    this.fileName.set(file.name);

    try {
      const text = await this.files.readText(file);
      const kind = detectImportKind(file.name, text);
      const now = new Date().toISOString();

      if (kind === 'json') {
        const parsed = parseLibraryJson(text, { now });

        if (!parsed.ok) {
          this.errorReason.set(
            parsed.reason === 'invalid-json'
              ? 'json'
              : parsed.reason === 'unsupported-version'
                ? 'version'
                : 'fileKind',
          );
          this.state.set('error');
          return;
        }

        this.fileKind.set('json');
        this.preparation.set(
          prepareLibraryImport(parsed.data, {
            fileName: file.name,
            existingShelves: this.repository.shelves(),
            locale: this.language.language(),
            now,
          }),
        );
      } else {
        const parsed = booksFromCsv(text, {
          existingShelves: this.repository.shelves(),
          locale: this.language.language(),
          now,
        });

        if (!parsed.ok) {
          this.errorReason.set(parsed.reason === 'not-a-backup-csv' ? 'csv' : 'fileKind');
          this.state.set('error');
          return;
        }

        this.fileKind.set('csv');
        this.preparation.set(prepareCsvImport(parsed.data, { fileName: file.name }));
      }

      this.mode.set('combine');
      this.state.set('preview');
      this.focusLater(() => this.previewTitle()?.nativeElement.focus());
    } catch {
      this.errorReason.set('read');
      this.state.set('error');
    }
  }

  private reset(): void {
    this.state.set('choose');
    this.fileName.set('');
    this.fileKind.set(null);
    this.preparation.set(null);
    this.summary.set(null);
    this.errorReason.set(null);
    this.mode.set('combine');
    this.selectedFile.set(null);

    const input = this.fileInput()?.nativeElement;

    if (input) {
      input.value = '';
    }
  }

  private focusLater(callback: () => void): void {
    afterNextRender(callback, { injector: this.injector });
  }
}

function isQuotaError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'QuotaExceededError'
  );
}
