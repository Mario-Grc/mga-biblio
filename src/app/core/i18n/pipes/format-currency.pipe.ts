import { inject, Pipe, PipeTransform } from '@angular/core';
import { FormatService } from '../format.service';

@Pipe({ name: 'formatCurrency', pure: false })
export class FormatCurrencyPipe implements PipeTransform {
  private readonly format = inject(FormatService);

  transform(
    value: number | null | undefined,
    currency?: string,
    options?: Intl.NumberFormatOptions,
  ): string {
    return this.format.formatCurrency(value, currency, options);
  }
}
