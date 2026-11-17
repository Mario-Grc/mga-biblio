import { signal } from '@angular/core';

/**
 * Holds the cover chosen in a form and keeps its preview URL in sync.
 * Only the latest selection can update the slot; older reads are discarded.
 */
export class CoverSlot {
  readonly preview = signal<string | null>(null);
  readonly blob = signal<Blob | null>(null);
  readonly loading = signal(false);
  readonly error = signal(false);
  private previewUrl: string | null = null;
  private generation = 0;

  begin(): number {
    this.generation += 1;
    this.loading.set(true);
    this.error.set(false);
    return this.generation;
  }

  isCurrent(token: number): boolean {
    return token === this.generation;
  }

  fail(token: number): void {
    if (this.isCurrent(token)) {
      this.error.set(true);
    }
  }

  settle(token: number): void {
    if (this.isCurrent(token)) {
      this.loading.set(false);
    }
  }

  setBlob(blob: Blob): void {
    this.release();
    this.blob.set(blob);
    this.previewUrl = URL.createObjectURL(blob);
    this.preview.set(this.previewUrl);
  }

  setRemote(url: string | null): void {
    this.invalidate();
    this.release();
    this.blob.set(null);
    this.preview.set(url);
  }

  clear(): void {
    this.invalidate();
    this.release();
    this.blob.set(null);
    this.preview.set(null);
  }

  dispose(): void {
    this.invalidate();
    this.release();
  }

  private invalidate(): void {
    this.generation += 1;
    this.loading.set(false);
    this.error.set(false);
  }

  private release(): void {
    if (this.previewUrl) {
      URL.revokeObjectURL(this.previewUrl);
      this.previewUrl = null;
    }
  }
}
