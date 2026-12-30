import {
  cleanOptionalText,
  isValidDateValue,
  isValidHttpUrl,
  parseInteger,
  parseIntegerInRange,
  parsePositiveInteger,
  parsePrice,
  uniqueStrings,
} from './values';

describe('isValidDateValue', () => {
  it('accepts real calendar dates and rejects impossible ones', () => {
    expect(isValidDateValue('2026-01-15')).toBe(true);
    expect(isValidDateValue('2026-02-30')).toBe(false);
    expect(isValidDateValue('2026-13-01')).toBe(false);
    expect(isValidDateValue('2024-02-29')).toBe(true);
    expect(isValidDateValue('2026-02-29')).toBe(false);
  });

  it('accepts complete ISO timestamps and trims surrounding whitespace', () => {
    expect(isValidDateValue('2026-01-15T10:30:00Z')).toBe(true);
    expect(isValidDateValue(' 2026-01-15 ')).toBe(true);
  });

  it('rejects other formats and non-strings', () => {
    expect(isValidDateValue('15/01/2026')).toBe(false);
    expect(isValidDateValue('')).toBe(false);
    expect(isValidDateValue(42)).toBe(false);
    expect(isValidDateValue(null)).toBe(false);
    expect(isValidDateValue(undefined)).toBe(false);
  });
});

describe('cleanOptionalText', () => {
  it('trims text and turns blank or non-string values into undefined', () => {
    expect(cleanOptionalText('  Dune  ')).toBe('Dune');
    expect(cleanOptionalText('   ')).toBeUndefined();
    expect(cleanOptionalText('')).toBeUndefined();
    expect(cleanOptionalText(42)).toBeUndefined();
    expect(cleanOptionalText(null)).toBeUndefined();
  });
});

describe('parseInteger', () => {
  it('parses numbers and integer strings', () => {
    expect(parseInteger(42)).toBe(42);
    expect(parseInteger(4.9)).toBe(4);
    expect(parseInteger('42')).toBe(42);
    expect(parseInteger(' 7 ')).toBe(7);
    expect(parseInteger(-3)).toBe(-3);
  });

  it('rejects decimals written as strings and non-numeric values', () => {
    expect(parseInteger('4.5')).toBeUndefined();
    expect(parseInteger('abc')).toBeUndefined();
    expect(parseInteger('')).toBeUndefined();
    expect(parseInteger(Number.NaN)).toBeUndefined();
    expect(parseInteger(Number.POSITIVE_INFINITY)).toBeUndefined();
    expect(parseInteger(null)).toBeUndefined();
  });
});

describe('parseIntegerInRange', () => {
  it('keeps values inside the inclusive range only', () => {
    expect(parseIntegerInRange('1', 1, 5)).toBe(1);
    expect(parseIntegerInRange('5', 1, 5)).toBe(5);
    expect(parseIntegerInRange('0', 1, 5)).toBeUndefined();
    expect(parseIntegerInRange('6', 1, 5)).toBeUndefined();
    expect(parseIntegerInRange('x', 1, 5)).toBeUndefined();
  });
});

describe('parsePositiveInteger', () => {
  it('accepts only integers above zero', () => {
    expect(parsePositiveInteger('5')).toBe(5);
    expect(parsePositiveInteger(3)).toBe(3);
    expect(parsePositiveInteger(0)).toBeUndefined();
    expect(parsePositiveInteger(-1)).toBeUndefined();
  });
});

describe('parsePrice', () => {
  it('parses prices with comma or dot decimals and thousands separators', () => {
    expect(parsePrice('12,50')).toBe(12.5);
    expect(parsePrice('12.5')).toBe(12.5);
    expect(parsePrice(' 12 ')).toBe(12);
    expect(parsePrice('1 234,56')).toBe(1234.56);
    expect(parsePrice(7.25)).toBe(7.25);
  });

  it('rejects negative, malformed and non-numeric prices', () => {
    expect(parsePrice('-3')).toBeUndefined();
    expect(parsePrice(-3)).toBeUndefined();
    expect(parsePrice('12,34,56')).toBeUndefined();
    expect(parsePrice('abc')).toBeUndefined();
    expect(parsePrice('')).toBeUndefined();
    expect(parsePrice(null)).toBeUndefined();
  });
});

describe('isValidHttpUrl', () => {
  it('accepts only http and https URLs with a host', () => {
    expect(isValidHttpUrl('https://covers.example.com/a.jpg')).toBe(true);
    expect(isValidHttpUrl('http://covers.example.com/a.jpg')).toBe(true);
    expect(isValidHttpUrl('ftp://covers.example.com/a.jpg')).toBe(false);
    expect(isValidHttpUrl('notaurl')).toBe(false);
    expect(isValidHttpUrl('')).toBe(false);
  });
});

describe('uniqueStrings', () => {
  it('deduplicates keeping the first occurrence order', () => {
    expect(uniqueStrings(['a', 'b', 'a', 'c', 'b'])).toEqual(['a', 'b', 'c']);
    expect(uniqueStrings([])).toEqual([]);
  });
});
