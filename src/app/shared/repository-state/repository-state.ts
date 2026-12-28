import { Component, inject, input } from '@angular/core';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { EmptyState } from '../empty-state/empty-state';

/**
 * Shown when the local library could not be opened. The retry action simply
 * re-runs repository initialization, which is a no-op while it is in flight.
 */
@Component({
  imports: [EmptyState],
  selector: 'app-repository-state',
  template: `
    <app-empty-state [title]="errorTitle()" [description]="errorDescription()">
      <button class="button button--primary" type="button" (click)="retry()">
        {{ retryLabel() }}
      </button>
    </app-empty-state>
  `,
})
export class RepositoryState {
  readonly errorTitle = input.required<string>();
  readonly errorDescription = input.required<string>();
  readonly retryLabel = input.required<string>();

  private readonly repository = inject(LibraryRepository);

  retry(): void {
    void this.repository.init().catch(() => undefined);
  }
}
