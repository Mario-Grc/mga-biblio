import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import type { Subscription } from 'rxjs';
import type { ScanSessionRowStatus } from '../../../core/library/scan-session';
import type { BookMetadata } from '../../../core/metadata/metadata';
import { MetadataService } from '../../../core/metadata/metadata.service';
import type { Book, Ownership } from '../../../core/models';
import { ScanError, ScannerService, type ScanErrorReason } from '../../../core/scanner/scanner';
import { Cover } from '../../../shared/cover/cover';
import { ScanSessionService } from '../scan-session.service';

type ScanState = 'idle' | 'starting' | 'running' | 'searching' | 'lookup-failed' | 'error';
type ScanManualOutcome = 'not-found' | 'no-sources' | null;

export interface ScanManualRequest {
  isbn: string;
  outcome: ScanManualOutcome;
}

const SCAN_ROW_STATUS_KEYS: Record<ScanSessionRowStatus, string> = {
  added: 'addBook.scanStatusAdded',
  incomplete: 'addBook.scanStatusIncomplete',
  'not-found': 'addBook.scanStatusNotFound',
  'pending-lookup': 'addBook.scanStatusPendingLookup',
  duplicate: 'addBook.scanStatusDuplicate',
};

const SCAN_ERROR_KEYS: Record<ScanErrorReason, string> = {
  'insecure-context': 'addBook.scanInsecure',
  unsupported: 'addBook.scanUnsupported',
  'permission-denied': 'addBook.scanPermissionDenied',
  'no-camera': 'addBook.scanNoCamera',
  'camera-busy': 'addBook.scanCameraBusy',
  failed: 'addBook.scanFailed',
};

@Component({
  imports: [Cover, RouterLink, TranslocoPipe],
  selector: 'app-scan-panel',
  styleUrl: './scan-panel.scss',
  templateUrl: './scan-panel.html',
})
export class ScanPanel {
  private readonly scanner = inject(ScannerService);
  private readonly metadata = inject(MetadataService);
  private readonly router = inject(Router);
  readonly session = inject(ScanSessionService);
  private readonly scanVideoRef = viewChild<ElementRef<HTMLVideoElement>>('scanVideo');

  /** Destination inherited from where the add modal was opened (ADD-30). */
  readonly ownership = input<Ownership>('owned');

  // A UrlTree replaces the whole URL, so following it also closes the modal.
  readonly reviewTarget = this.router.parseUrl('/library?review=1');
  readonly wishlistTarget = this.router.parseUrl('/wishlist');

  readonly review = output<BookMetadata>();
  readonly editRow = output<Book>();
  readonly manual = output<ScanManualRequest>();
  readonly search = output<void>();

  readonly supported = this.scanner.isSupported();
  readonly sourcesEnabled = computed(() => this.metadata.hasActiveSources());
  readonly state = signal<ScanState>('idle');
  readonly isbn = signal('');
  private readonly reason = signal<ScanErrorReason | null>(null);
  readonly errorKey = computed(() => SCAN_ERROR_KEYS[this.reason() ?? 'failed']);
  readonly flashActive = signal(false);

  private subscription: Subscription | null = null;
  private video: HTMLVideoElement | null = null;
  private lookupGeneration = 0;
  private flashTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.lookupGeneration += 1;
      this.session.setPanelActive(false);
      this.clearFlashTimer();
      this.releaseCamera();
    });

    this.session.setPanelActive(true);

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

  statusKey(status: ScanSessionRowStatus): string {
    return SCAN_ROW_STATUS_KEYS[status];
  }

  onContinuousToggle(event: Event): void {
    this.session.setContinuous((event.target as HTMLInputElement).checked);
  }

  retryLookup(): void {
    if (this.isbn()) {
      void this.lookupIsbn(this.isbn());
    }
  }

  retryScan(): void {
    this.lookupGeneration += 1;
    this.reason.set(null);
    this.state.set('starting');
  }

  requestSearch(): void {
    this.releaseCamera();
    this.search.emit();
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

    if (this.session.continuous()) {
      this.feedback();
      this.session.enqueue(isbn, this.ownership());
      return;
    }

    void this.lookupIsbn(isbn);
  }

  private feedback(): void {
    this.scanner.vibrate();
    this.flashActive.set(true);
    this.clearFlashTimer();
    this.flashTimer = setTimeout(() => {
      this.flashTimer = null;
      this.flashActive.set(false);
    }, 180);
  }

  private clearFlashTimer(): void {
    if (this.flashTimer !== null) {
      clearTimeout(this.flashTimer);
      this.flashTimer = null;
    }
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
