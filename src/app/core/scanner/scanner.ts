import type { Observable } from 'rxjs';

/** Reasons why the camera or the decoder could not start. */
export type ScanErrorReason =
  'insecure-context' | 'unsupported' | 'permission-denied' | 'no-camera' | 'camera-busy' | 'failed';

export class ScanError extends Error {
  constructor(
    readonly reason: ScanErrorReason,
    options?: { cause?: unknown },
  ) {
    super(reason, options);
    this.name = 'ScanError';
  }
}

/**
 * Reads barcodes from the camera. `start` emits normalized ISBN-13 values and
 * `stop` releases the camera; the implementation is replaceable (web, native).
 */
export abstract class ScannerService {
  abstract isSupported(): boolean;
  abstract start(video: HTMLVideoElement): Observable<string>;
  abstract stop(): void;

  /** Short haptic feedback on a successful read, where the platform allows it. */
  vibrate(): void {
    globalThis.navigator?.vibrate?.(30);
  }
}
