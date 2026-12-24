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
      [attr.aria-valuenow]="clampedValue()"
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

  /** Value kept inside 0..max for both the fill width and aria-valuenow. */
  readonly clampedValue = computed(() => {
    const max = this.max();

    return max <= 0 ? 0 : Math.min(max, Math.max(0, this.value()));
  });

  readonly percent = computed(() => {
    const max = this.max();

    return max <= 0 ? 0 : (this.clampedValue() / max) * 100;
  });
}
