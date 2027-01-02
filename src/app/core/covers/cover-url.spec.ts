import { coverIdentity, googleBooksCoverIdentity, openLibraryCoverIdentity } from './cover-url';

describe('cover URLs', () => {
  it('identifies Open Library covers regardless of size and default=false', () => {
    expect(openLibraryCoverIdentity('https://covers.openlibrary.org/b/id/12345-L.jpg')).toBe(
      'openlibrary:id:12345',
    );
    expect(openLibraryCoverIdentity('https://covers.openlibrary.org/b/id/12345-M.jpg?default=false')).toBe(
      'openlibrary:id:12345',
    );
    expect(
      openLibraryCoverIdentity('https://covers.openlibrary.org/b/isbn/9788497592208-L.jpg?default=false'),
    ).toBe('openlibrary:isbn:9788497592208');
  });

  it('ignores non Open Library hosts and unrelated paths', () => {
    expect(openLibraryCoverIdentity('https://example.com/b/id/12345-L.jpg')).toBeNull();
    expect(openLibraryCoverIdentity('https://covers.openlibrary.org/books/12345-L.jpg')).toBeNull();
    expect(openLibraryCoverIdentity('not a url')).toBeNull();
  });

  it('identifies Google Books covers by their volume id regardless of image size', () => {
    const thumbnail =
      'https://books.google.com/books/content?id=abc123&printsec=frontcover&img=1&zoom=1';
    const extraLarge =
      'https://books.google.com/books/content?id=abc123&printsec=frontcover&img=1&zoom=3';

    expect(googleBooksCoverIdentity(thumbnail)).toBe('google:abc123');
    expect(googleBooksCoverIdentity(extraLarge)).toBe('google:abc123');
    expect(coverIdentity(thumbnail)).toBe(coverIdentity(extraLarge));
  });

  it('leaves unknown hosts as the exact URL', () => {
    expect(coverIdentity('https://covers.example/a-L.jpg')).toBe('https://covers.example/a-L.jpg');
    expect(coverIdentity('https://covers.example/a-M.jpg')).toBe('https://covers.example/a-M.jpg');
    expect(googleBooksCoverIdentity('https://example.com/books/content?id=abc')).toBeNull();
  });
});
