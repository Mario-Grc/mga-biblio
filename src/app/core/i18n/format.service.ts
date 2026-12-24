import { computed, inject, Service } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { CurrencyService } from '../preferences/currency.service';

export type DateValue = string | number | Date | null | undefined;

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const DEFAULT_DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
};

export function toDate(value: DateValue): Date | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  if (typeof value === 'number') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  if (DATE_ONLY_PATTERN.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    const isValid =
      date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
    return isValid ? date : null;
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

@Service()
export class FormatService {
  private readonly transloco = inject(TranslocoService);
  private readonly currencyService = inject(CurrencyService);
  private readonly dateFormatters = new Map<string, Intl.DateTimeFormat>();
  private readonly numberFormatters = new Map<string, Intl.NumberFormat>();
  private readonly collators = new Map<string, Intl.Collator>();
  private readonly languageFormatters = new Map<string, Intl.DisplayNames>();

  readonly language = computed(() => this.transloco.activeLang());
  readonly currency = this.currencyService.currency;

  formatDate(value: DateValue, options: Intl.DateTimeFormatOptions = DEFAULT_DATE_OPTIONS): string {
    const date = toDate(value);
    if (!date) {
      return '';
    }

    return this.dateFormatter(options).format(date);
  }

  formatNumber(value: number | null | undefined, options: Intl.NumberFormatOptions = {}): string {
    if (value === null || value === undefined || !Number.isFinite(value)) {
      return '';
    }

    return this.numberFormatter(options).format(value);
  }

  formatCurrency(
    value: number | null | undefined,
    currency?: string,
    options: Intl.NumberFormatOptions = {},
  ): string {
    return this.formatNumber(value, {
      style: 'currency',
      currency: currency ?? this.currency(),
      // CLDR gives GBP the ISO code as its regular symbol in Spanish; the
      // narrow form is the glyph (€, $, £) in every language.
      currencyDisplay: 'narrowSymbol',
      ...options,
    });
  }

  formatPercent(value: number | null | undefined, options: Intl.NumberFormatOptions = {}): string {
    return this.formatNumber(value, { style: 'percent', ...options });
  }

  /**
   * Name of a book language in the active language: the app's own label for
   * languages it knows, the localized name for others, and the raw code
   * when it is not a valid language tag.
   */
  formatLanguageName(code: string): string {
    const languageKey = `language.${code}`;
    const translated = this.transloco.translate(languageKey);

    if (translated !== languageKey) {
      return translated;
    }

    try {
      const name = this.languageFormatter().of(code);

      // Intl invents labels like "xx (UNKNOWN)" for codes it does not know;
      // keep the raw code for those instead. Known names come back lowercase
      // in Spanish ("francés"); match the capitalized labels used elsewhere.
      return name && !name.includes('(UNKNOWN)')
        ? name.charAt(0).toUpperCase() + name.slice(1)
        : code;
    } catch {
      return code;
    }
  }

  compareText(a: string, b: string): number {
    return this.collator().compare(a, b);
  }

  private dateFormatter(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
    const key = `${this.language()}:${JSON.stringify(options)}`;
    const cached = this.dateFormatters.get(key);
    if (cached) {
      return cached;
    }

    const formatter = new Intl.DateTimeFormat(this.language(), options);
    this.dateFormatters.set(key, formatter);
    return formatter;
  }

  private numberFormatter(options: Intl.NumberFormatOptions): Intl.NumberFormat {
    const key = `${this.language()}:${JSON.stringify(options)}`;
    const cached = this.numberFormatters.get(key);
    if (cached) {
      return cached;
    }

    const formatter = new Intl.NumberFormat(this.language(), options);
    this.numberFormatters.set(key, formatter);
    return formatter;
  }

  private languageFormatter(): Intl.DisplayNames {
    const language = this.language();
    let formatter = this.languageFormatters.get(language);

    if (!formatter) {
      formatter = new Intl.DisplayNames([language], { type: 'language' });
      this.languageFormatters.set(language, formatter);
    }

    return formatter;
  }

  private collator(): Intl.Collator {
    const language = this.language();
    const cached = this.collators.get(language);
    if (cached) {
      return cached;
    }

    const collator = new Intl.Collator(language, { sensitivity: 'base', numeric: true });
    this.collators.set(language, collator);
    return collator;
  }
}
