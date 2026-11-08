import { Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-progress-bar',
  styleUrl: './progress-bar.scss',
  template: `
    <div
      class="progress"
      role="progressbar"
      [attr.aria-valuemin]="0"
      [attr.aria-valuemax]="max()"
      [attr.aria-valuenow]="value()"
      [attr.aria-label]="label()"
    >
      <span class="progress__fill" [style.width.%]="percent()"></span>
    </div>
  `,
})
export class ProgressBar {
  readonly value = input.required<number>();
  readonly max = input.required<number>();
  readonly label = input('');

  readonly percent = computed(() => {
    const max = this.max();

    if (max <= 0) {
      return 0;
    }

    return Math.min(100, Math.max(0, (this.value() / max) * 100));
  });
}
