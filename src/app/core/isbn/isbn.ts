const ISBN10_PATTERN = /^\d{9}[\dX]$/;
const ISBN13_PATTERN = /^97[89]\d{10}$/;

/**
 * Removes separators and normalizes the check digit of an ISBN.
 * Keeps only digits and a trailing X from an ISBN-10.
 */
export function normalizeIsbn(value: string): string {
  return value.replace(/[\s-]/g, '').toUpperCase();
}

export function isValidIsbn10(value: string): boolean {
  const isbn = normalizeIsbn(value);

  if (!ISBN10_PATTERN.test(isbn)) {
    return false;
  }

  let sum = 0;

  for (let index = 0; index < 9; index += 1) {
    sum += (10 - index) * Number(isbn[index]);
  }

  sum += isbn[9] === 'X' ? 10 : Number(isbn[9]);

  return sum % 11 === 0;
}

export function isValidIsbn13(value: string): boolean {
  const isbn = normalizeIsbn(value);

  if (!ISBN13_PATTERN.test(isbn)) {
    return false;
  }

  let sum = 0;

  for (let index = 0; index < 12; index += 1) {
    sum += Number(isbn[index]) * (index % 2 === 0 ? 1 : 3);
  }

  return (10 - (sum % 10)) % 10 === Number(isbn[12]);
}

export function isValidIsbn(value: string): boolean {
  return isValidIsbn10(value) || isValidIsbn13(value);
}

/**
 * Converts a valid ISBN-10 to its 978-prefixed ISBN-13 equivalent.
 */
export function isbn10To13(value: string): string | undefined {
  const isbn = normalizeIsbn(value);

  if (!isValidIsbn10(isbn)) {
    return undefined;
  }

  const body = `978${isbn.slice(0, 9)}`;
  let sum = 0;

  for (let index = 0; index < 12; index += 1) {
    sum += Number(body[index]) * (index % 2 === 0 ? 1 : 3);
  }

  const checkDigit = (10 - (sum % 10)) % 10;
  return `${body}${checkDigit}`;
}

/**
 * Converts a 978-prefixed ISBN-13 to its ISBN-10 equivalent.
 * 979-prefixed ISBNs do not have an ISBN-10 representation.
 */
export function isbn13To10(value: string): string | undefined {
  const isbn = normalizeIsbn(value);

  if (!isValidIsbn13(isbn) || !isbn.startsWith('978')) {
    return undefined;
  }

  const body = isbn.slice(3, 12);
  let sum = 0;

  for (let index = 0; index < 9; index += 1) {
    sum += (10 - index) * Number(body[index]);
  }

  const checkDigit = (11 - (sum % 11)) % 11;
  return `${body}${checkDigit === 10 ? 'X' : checkDigit}`;
}
