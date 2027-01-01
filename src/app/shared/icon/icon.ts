import { Component, input } from '@angular/core';

export const ICON_NAMES = [
  'books',
  'heart',
  'heart-fill',
  'map-pin',
  'star',
  'star-fill',
  'plus',
  'arrows-left-right',
  'chart-bar',
  'gear-six',
  'caret-down',
  'x',
  'sort-ascending',
  'sort-descending',
  'funnel',
  'squares-four',
] as const;

export type IconName = (typeof ICON_NAMES)[number];

@Component({
  selector: 'app-icon',
  styleUrl: './icon.scss',
  templateUrl: './icon.html',
})
export class Icon {
  readonly name = input.required<IconName>();
}
