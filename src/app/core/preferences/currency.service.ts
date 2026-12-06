import { Service, signal } from '@angular/core';
import { readDeviceValue, writeDeviceValue } from '../storage/device-storage';
import { CURRENCY_STORAGE_KEY, DEFAULT_CURRENCY, isCurrency, type Currency } from './currency';

@Service()
export class CurrencyService {
  private readonly currencyState = signal<Currency>(this.readCurrency());

  readonly currency = this.currencyState.asReadonly();

  setCurrency(currency: Currency): void {
    if (!isCurrency(currency)) {
      return;
    }

    this.currencyState.set(currency);
    writeDeviceValue(CURRENCY_STORAGE_KEY, currency);
  }

  private readCurrency(): Currency {
    const stored = readDeviceValue(CURRENCY_STORAGE_KEY);
    return isCurrency(stored) ? stored : DEFAULT_CURRENCY;
  }
}
