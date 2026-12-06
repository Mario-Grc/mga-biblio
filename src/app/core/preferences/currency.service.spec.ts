import { TestBed } from '@angular/core/testing';
import { CURRENCY_STORAGE_KEY } from './currency';
import { CurrencyService } from './currency.service';

describe('CurrencyService', () => {
  let service: CurrencyService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(CurrencyService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('starts in euros', () => {
    expect(service.currency()).toBe('EUR');
  });

  it('applies and stores another currency', () => {
    service.setCurrency('USD');

    expect(service.currency()).toBe('USD');
    expect(localStorage.getItem(CURRENCY_STORAGE_KEY)).toBe('USD');
  });

  it('ignores unsupported currencies', () => {
    service.setCurrency('JPY' as never);

    expect(service.currency()).toBe('EUR');
    expect(localStorage.getItem(CURRENCY_STORAGE_KEY)).toBeNull();
  });

  it('reads the stored currency on startup', () => {
    localStorage.setItem(CURRENCY_STORAGE_KEY, 'GBP');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const stored = TestBed.inject(CurrencyService);

    expect(stored.currency()).toBe('GBP');
  });
});
