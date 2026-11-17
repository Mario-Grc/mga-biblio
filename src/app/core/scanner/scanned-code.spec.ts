import { createScannedCodeFilter, isbnFromScannedValue } from './scanned-code';

describe('isbnFromScannedValue', () => {
  it('accepts a valid EAN-13 ISBN', () => {
    expect(isbnFromScannedValue('9788497592208')).toBe('9788497592208');
  });

  it('normalizes separators and whitespace', () => {
    expect(isbnFromScannedValue(' 978-84-9759-220-8 ')).toBe('9788497592208');
  });

  it('rejects an EAN-13 that is not a book', () => {
    expect(isbnFromScannedValue('5901234123457')).toBeNull();
  });

  it('rejects a 978 code with a wrong check digit', () => {
    expect(isbnFromScannedValue('9788497592209')).toBeNull();
  });

  it('rejects an ISBN-10 typed by hand', () => {
    expect(isbnFromScannedValue('8497592202')).toBeNull();
  });
});

describe('createScannedCodeFilter', () => {
  it('ignores the same code while it stays in front of the camera', () => {
    let now = 0;
    const accept = createScannedCodeFilter(2000, () => now);

    expect(accept('9788497592208')).toBe(true);
    now = 1000;
    expect(accept('9788497592208')).toBe(false);
    now = 2001;
    expect(accept('9788497592208')).toBe(true);
  });

  it('accepts a different code immediately', () => {
    let now = 0;
    const accept = createScannedCodeFilter(2000, () => now);

    expect(accept('9788497592208')).toBe(true);
    now = 100;
    expect(accept('9780306406157')).toBe(true);
  });
});
