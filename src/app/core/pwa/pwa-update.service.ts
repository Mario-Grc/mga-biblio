import { DOCUMENT, inject, Service, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { filter } from 'rxjs';

/**
 * Detects when a new service-worker version is ready and applies it only
 * when the user asks (see the update banner), never silently mid-task.
 */
@Service()
export class PwaUpdateService {
  private readonly document = inject(DOCUMENT);
  private readonly swUpdate = inject(SwUpdate, { optional: true });
  private readonly updateAvailableState = signal(false);

  readonly updateAvailable = this.updateAvailableState.asReadonly();

  constructor() {
    if (!this.swUpdate?.isEnabled) {
      return;
    }

    this.swUpdate.versionUpdates
      .pipe(
        filter((event): event is VersionReadyEvent => event.type === 'VERSION_READY'),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.updateAvailableState.set(true));
  }

  async applyUpdate(): Promise<void> {
    if (!this.swUpdate?.isEnabled) {
      return;
    }

    const updated = await this.swUpdate.activateUpdate();
    if (updated) {
      this.document.location.reload();
    }
  }
}
