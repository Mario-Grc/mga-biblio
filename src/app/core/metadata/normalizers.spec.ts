import {
  cleanText,
  normalizeLanguageCode,
  parseBookFormat,
  parsePages,
  parsePublishedYear,
} from './normalizers';

describe('metadata normalizers', () => {
  it('normalizes ISO 639-2, ISO 639-3 and Open Library language keys', () => {
    expect(normalizeLanguageCode('spa')).toBe('es');
    expect(normalizeLanguageCode('/languages/eng')).toBe('en');
    expect(normalizeLanguageCode('EN-us')).toBe('en');
    expect(normalizeLanguageCode('fre')).toBe('fr');
    expect(normalizeLanguageCode('')).toBeUndefined();
  });

  it('extracts a valid publication year', () => {
    expect(parsePublishedYear('2005')).toBe(2005);
    expect(parsePublishedYear('March 2005')).toBe(2005);
    expect(parsePublishedYear(1605)).toBe(1605);
    expect(parsePublishedYear('not a year')).toBeUndefined();
    expect(parsePublishedYear(0)).toBeUndefined();
  });

  it('discards impossible page counts', () => {
    expect(parsePages(320)).toBe(320);
    expect(parsePages('320')).toBe(320);
    expect(parsePages(0)).toBeUndefined();
    expect(parsePages(-10)).toBeUndefined();
  });

  it('collapses whitespace and discards empty text', () => {
    expect(cleanText('  Una   sinopsis  ')).toBe('Una sinopsis');
    expect(cleanText('   ')).toBeUndefined();
  });

  it('maps the physical format returned by sources to the supported formats', () => {
    expect(parseBookFormat('Hardcover')).toBe('hardcover');
    expect(parseBookFormat('Hard cover')).toBe('hardcover');
    expect(parseBookFormat('Paperback')).toBe('paperback');
    expect(parseBookFormat('Trade paperback')).toBe('paperback');
    expect(parseBookFormat('Mass Market Paperback')).toBe('pocket');
    expect(parseBookFormat('Pocket Book')).toBe('pocket');
    expect(parseBookFormat('Kindle Edition')).toBe('ebook');
    expect(parseBookFormat('Spiral-bound')).toBeUndefined();
    expect(parseBookFormat('  ')).toBeUndefined();
  });
});
