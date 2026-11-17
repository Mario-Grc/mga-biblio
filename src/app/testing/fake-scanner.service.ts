import { signal } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { ScanError, ScannerService, type ScanErrorReason } from '../core/scanner/scanner';

export class FakeScannerService extends ScannerService {
  readonly supported = signal(true);
  readonly started = signal(false);
  readonly video = signal<HTMLVideoElement | null>(null);

  private subject: Subject<string> | null = null;

  isSupported(): boolean {
    return this.supported();
  }

  start(video: HTMLVideoElement): Observable<string> {
    this.started.set(true);
    this.video.set(video);
    this.subject = new Subject<string>();

    return this.subject.asObservable();
  }

  stop(): void {
    this.started.set(false);
    this.subject?.complete();
    this.subject = null;
  }

  emit(isbn: string): void {
    this.subject?.next(isbn);
  }

  fail(reason: ScanErrorReason): void {
    this.subject?.error(new ScanError(reason));
  }
}
