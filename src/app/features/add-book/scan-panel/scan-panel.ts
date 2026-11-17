import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { Subscription } from 'rxjs';
import { isValidIsbn, normalizeIsbn } from '../../../core/isbn/isbn';
import type { BookMetadata } from '../../../core/metadata/metadata';
import { MetadataService } from '../../../core/metadata/metadata.service';
import { ScanError, ScannerService, type ScanErrorReason } from '../../../core/scanner/scanner';

type ScanState = 'idle' | 'starting' | 'running' | 'searching' | 'lookup-failed' | 'error';
type ScanManualOutcome = 'not-found' | 'no-sources' | null;

export interface ScanManualRequest {
  isbn: string;
  outcome: ScanManualOutcome;
}

const SCAN_ERROR_KEYS: Record<ScanErrorReason, string> = {
  'insecure-context': 'addBook.scanInsecure',
  unsupported: 'addBook.scanUnsupported',
  'permission-denied': 'addBook.scanPermissionDenied',
  'no-camera': 'addBook.scanNoCamera',
  'camera-busy': 'addBook.scanCameraBusy',
  failed: 'addBook.scanFailed',
};

@Component({
  imports: [TranslocoPipe],
  selector: 'app-scan-panel',
  styleUrl: './scan-panel.scss',
  templateUrl: './scan-panel.html',
})
export class ScanPanel {
  private readonly scanner = inject(ScannerService);
  private readonly metadata = inject(MetadataService);
  private readonly scanVideoRef = viewChild<ElementRef<HTMLVideoElement>>('scanVideo');

  readonly review = output<BookMetadata>();
  readonly manual = output<ScanManualRequest>();

  readonly supported = this.scanner.isSupported();
  readonly sourcesEnabled = computed(() => this.metadata.hasActiveSources());
  readonly state = signal<ScanState>('idle');
  readonly isbn = signal('');
  readonly invalidIsbn = signal(false);
  private readonly reason = signal<ScanErrorReason | null>(null);
  readonly errorKey = computed(() => SCAN_ERROR_KEYS[this.reason() ?? 'failed']);
  private subscription: Subscription | null = null;
  private video: HTMLVideoElement | null = null;
  private lookupGeneration = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.lookupGeneration += 1;
      this.releaseCamera();
    });

    effect(() => {
      const video = this.scanVideoRef()?.nativeElement ?? null;

      if (video) {
        this.startScan(video);
      }
    });
  }

  onPlaying(): void {
    if (this.state() === 'starting') {
      this.state.set('running');
    }
  }

  setIsbn(event: Event): void {
    this.isbn.set((event.target as HTMLInputElement).value);
    this.invalidIsbn.set(false);
  }

  submitIsbn(): void {
    const isbn = normalizeIsbn(this.isbn());

    if (!isValidIsbn(isbn)) {
      this.invalidIsbn.set(true);
      return;
    }

    void this.lookupIsbn(isbn);
  }

  retryLookup(): void {
    const isbn = normalizeIsbn(this.isbn());

    if (isValidIsbn(isbn)) {
      void this.lookupIsbn(isbn);
    }
  }

  retryScan(): void {
    this.lookupGeneration += 1;
    this.reason.set(null);
    this.state.set('starting');
  }

  requestManual(): void {
    this.releaseCamera();
    this.manual.emit({ isbn: this.isbn(), outcome: null });
  }

  private startScan(video: HTMLVideoElement): void {
    if (this.video === video && this.subscription) {
      return;
    }

    this.releaseCamera();

    this.video = video;
    this.reason.set(null);
    this.state.set('starting');
    this.subscription = this.scanner.start(video).subscribe({
      next: (isbn) => this.handleScanned(isbn),
      error: (error: unknown) => this.handleScanError(error),
    });
  }

  private handleScanned(isbn: string): void {
    this.isbn.set(isbn);
    this.invalidIsbn.set(false);
    void this.lookupIsbn(isbn);
  }

  private async lookupIsbn(isbn: string): Promise<void> {
    const token = ++this.lookupGeneration;

    this.releaseCamera();
    this.reason.set(null);
    this.state.set('searching');

    try {
      const lookup = await this.metadata.lookupByIsbn(isbn);

      if (token !== this.lookupGeneration) {
        return;
      }

      switch (lookup.outcome) {
        case 'complete':
        case 'incomplete':
          if (lookup.metadata) {
            this.review.emit(lookup.metadata);
            return;
          }
          this.state.set('lookup-failed');
          return;
        case 'not-found':
          this.manual.emit({ isbn, outcome: 'not-found' });
          return;
        case 'no-sources':
          this.manual.emit({ isbn, outcome: 'no-sources' });
          return;
        case 'lookup-failed':
          this.state.set('lookup-failed');
          return;
      }
    } catch {
      if (token === this.lookupGeneration) {
        this.state.set('lookup-failed');
      }
    }
  }

  private handleScanError(error: unknown): void {
    this.releaseCamera();
    this.reason.set(error instanceof ScanError ? error.reason : 'failed');
    this.state.set('error');
  }

  private releaseCamera(): void {
    this.scanner.stop();
    this.subscription?.unsubscribe();
    this.subscription = null;
    this.video = null;
  }
}
