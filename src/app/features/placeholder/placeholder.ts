import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  imports: [RouterLink, TranslocoPipe],
  selector: 'app-placeholder',
  styleUrl: './placeholder.scss',
  templateUrl: './placeholder.html',
})
export class Placeholder {
  readonly titleKey = input.required<string>();
}
