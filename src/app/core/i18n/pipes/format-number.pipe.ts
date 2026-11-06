import { inject, Pipe, PipeTransform } from '@angular/core';
import { FormatService } from '../format.service';

@Pipe({ name: 'formatNumber', pure: false })
export class FormatNumberPipe implements PipeTransform {
  private readonly format = inject(FormatService);

  transform(value: number | null | undefined, options?: Intl.NumberFormatOptions): string {
    return this.format.formatNumber(value, options);
  }
}
