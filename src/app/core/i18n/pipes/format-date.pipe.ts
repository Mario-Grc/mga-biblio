import { inject, Pipe, PipeTransform } from '@angular/core';
import { DateValue, FormatService } from '../format.service';

@Pipe({ name: 'formatDate', pure: false })
export class FormatDatePipe implements PipeTransform {
  private readonly format = inject(FormatService);

  transform(value: DateValue, options?: Intl.DateTimeFormatOptions): string {
    return this.format.formatDate(value, options);
  }
}
