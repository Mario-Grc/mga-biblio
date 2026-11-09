import {
  isbn10To13,
  isbn13To10,
  isValidIsbn,
  isValidIsbn10,
  isValidIsbn13,
  normalizeIsbn,
} from './isbn';

describe('isbn', () => {
  it('normalizes hyphens, spaces and a lowercase check digit', () => {
    expect(normalizeIsbn(' 84-9759-220-4 ')).toBe('8497592204');
    expect(normalizeIsbn('0-306-40615-x')).toBe('030640615X');
    expect(normalizeIsbn('978-84-9759-220-8')).toBe('9788497592208');
  });

  it('validates ISBN-10 check digits', () => {
    expect(isValidIsbn10('84-9759-220-4')).toBe(true);
    expect(isValidIsbn10('8497592201')).toBe(false);
    expect(isValidIsbn10('849759220')).toBe(false);
  });

  it('validates ISBN-13 prefixes and check digits', () => {
    expect(isValidIsbn13('978-84-9759-220-8')).toBe(true);
    expect(isValidIsbn13('979-10-90636-07-1')).toBe(true);
    expect(isValidIsbn13('9788497592207')).toBe(false);
    expect(isValidIsbn13('9778497592208')).toBe(false);
  });

  it('accepts either ISBN length as a valid ISBN', () => {
    expect(isValidIsbn('84-9759-220-4')).toBe(true);
    expect(isValidIsbn('978-84-9759-220-8')).toBe(true);
    expect(isValidIsbn('not an isbn')).toBe(false);
  });

  it('converts ISBN-10 to ISBN-13', () => {
    expect(isbn10To13('84-9759-220-4')).toBe('9788497592208');
    expect(isbn10To13('0-306-40615-2')).toBe('9780306406157');
    expect(isbn10To13('8497592201')).toBeUndefined();
  });

  it('converts ISBN-13 to ISBN-10 only for the 978 prefix', () => {
    expect(isbn13To10('978-84-9759-220-8')).toBe('8497592204');
    expect(isbn13To10('9780306406157')).toBe('0306406152');
    expect(isbn13To10('9791090636071')).toBeUndefined();
  });

  it('round-trips between both formats', () => {
    const isbn13 = '9780306406157';
    const isbn10 = isbn13To10(isbn13);

    expect(isbn10).toBe('0306406152');
    expect(isbn10To13(isbn10!)).toBe(isbn13);
  });
});
