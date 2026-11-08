import { Component, input } from '@angular/core';

@Component({
  selector: 'app-empty-state',
  styleUrl: './empty-state.scss',
  template: `
    <section class="empty">
      <h2>{{ title() }}</h2>
      <p>{{ description() }}</p>
      <ng-content />
    </section>
  `,
})
export class EmptyState {
  readonly title = input.required<string>();
  readonly description = input.required<string>();
}
