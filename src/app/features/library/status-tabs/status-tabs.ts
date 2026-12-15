import { Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { StatusFilter } from '../../../core/library/book-query';

export interface StatusTab {
  readonly value: StatusFilter;
  readonly labelKey: string;
}

@Component({
  imports: [TranslocoPipe],
  selector: 'app-status-tabs',
  styleUrl: './status-tabs.scss',
  templateUrl: './status-tabs.html',
})
export class StatusTabs {
  readonly tabs = input.required<readonly StatusTab[]>();
  readonly value = input.required<StatusFilter>();
  readonly counts = input.required<Record<StatusFilter, number>>();
  readonly selected = output<StatusFilter>();

  select(tab: StatusTab): void {
    this.selected.emit(tab.value);
  }
}
