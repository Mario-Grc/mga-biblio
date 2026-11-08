import { Component, input } from '@angular/core';

@Component({
  selector: 'app-status-pill',
  styleUrl: './status-pill.scss',
  template: `<span class="pill">{{ label() }}</span>`,
})
export class StatusPill {
  readonly label = input.required<string>();
}
