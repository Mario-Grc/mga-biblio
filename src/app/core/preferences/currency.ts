export const CURRENCY_STORAGE_KEY = 'mga-biblio:currency';

export const CURRENCIES = ['EUR', 'USD', 'GBP'] as const;
export type Currency = (typeof CURRENCIES)[number];

export const DEFAULT_CURRENCY: Currency = 'EUR';

export function isCurrency(value: string | null | undefined): value is Currency {
  return CURRENCIES.includes(value as Currency);
}
