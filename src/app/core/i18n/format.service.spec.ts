import { TestBed } from '@angular/core/testing';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import en from '../../../assets/i18n/en.json';
import es from '../../../assets/i18n/es.json';
import { CurrencyService } from '../preferences/currency.service';
import { FormatService, toDate } from './format.service';

describe('toDate', () => {
  it('parses date-only values in local time', () => {
    const date = toDate('2023-03-24');

    expect(date?.getFullYear()).toBe(2023);
    expect(date?.getMonth()).toBe(2);
    expect(date?.getDate()).toBe(24);
  });

  it('rejects impossible dates', () => {
    expect(toDate('2023-02-31')).toBeNull();
  });

  it('rejects empty and invalid values', () => {
    expect(toDate('')).toBeNull();
    expect(toDate(null)).toBeNull();
    expect(toDate(undefined)).toBeNull();
    expect(toDate('not a date')).toBeNull();
    expect(toDate(Number.NaN)).toBeNull();
  });
});

describe('FormatService', () => {
  let format: FormatService;
  let transloco: TranslocoService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { es, en },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'es' },
        }),
      ],
    });

    format = TestBed.inject(FormatService);
    transloco = TestBed.inject(TranslocoService);
  });

  it('formats dates in the active language', () => {
    expect(format.formatDate('2023-03-24')).toBe('24 de marzo de 2023');

    transloco.setActiveLang('en');

    expect(format.formatDate('2023-03-24')).toBe('March 24, 2023');
  });

  it('formats numbers, currency and percentages in the active language', () => {
    const currencyOptions: Intl.NumberFormatOptions = { style: 'currency', currency: 'EUR' };
    const percentOptions: Intl.NumberFormatOptions = { style: 'percent' };

    expect(format.formatNumber(1234.5)).toBe(new Intl.NumberFormat('es').format(1234.5));
    expect(format.formatCurrency(1234.5)).toBe(
      new Intl.NumberFormat('es', currencyOptions).format(1234.5),
    );
    expect(format.formatPercent(0.42)).toBe(
      new Intl.NumberFormat('es', percentOptions).format(0.42),
    );

    transloco.setActiveLang('en');

    expect(format.formatNumber(1234.5)).toBe(new Intl.NumberFormat('en').format(1234.5));
    expect(format.formatCurrency(1234.5)).toBe(
      new Intl.NumberFormat('en', currencyOptions).format(1234.5),
    );
    expect(format.formatPercent(0.42)).toBe(
      new Intl.NumberFormat('en', percentOptions).format(0.42),
    );
  });

  it('uses the chosen currency by default', () => {
    const currency = TestBed.inject(CurrencyService);
    currency.setCurrency('USD');

    expect(format.currency()).toBe('USD');
    expect(format.formatCurrency(12.5)).toBe(
      new Intl.NumberFormat('es', {
        style: 'currency',
        currency: 'USD',
        currencyDisplay: 'narrowSymbol',
      }).format(12.5),
    );
    expect(format.formatCurrency(12.5, 'EUR')).toBe(
      new Intl.NumberFormat('es', { style: 'currency', currency: 'EUR' }).format(12.5),
    );
  });

  it('returns an empty string for missing or invalid numbers', () => {
    expect(format.formatNumber(null)).toBe('');
    expect(format.formatNumber(undefined)).toBe('');
    expect(format.formatNumber(Number.NaN)).toBe('');
    expect(format.formatCurrency(null)).toBe('');
  });

  it('names book languages in the active language, keeping unknown codes', () => {
    // Known app languages come from the translations, others from Intl.
    expect(format.formatLanguageName('es')).toBe('Español');
    expect(format.formatLanguageName('ES')).toBe('Español');
    expect(format.formatLanguageName('fr')).toBe('Francés');
    expect(format.formatLanguageName('pt-BR')).toBe('Portugués de Brasil');
    expect(format.formatLanguageName('xx-unknown')).toBe('xx-unknown');

    transloco.setActiveLang('en');

    expect(format.formatLanguageName('es')).toBe('Español');
    expect(format.formatLanguageName('fr')).toBe('French');
  });

  it('compares text with the active language collation', () => {
    expect(format.compareText('Árbol', 'arbol')).toBe(0);
    expect(format.compareText('ábaco', 'Zebra')).toBeLessThan(0);
  });
});
