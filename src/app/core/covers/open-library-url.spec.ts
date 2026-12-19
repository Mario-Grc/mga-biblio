import { sizedOpenLibraryCoverUrl } from './open-library-url';

describe('sizedOpenLibraryCoverUrl', () => {
  it('rewrites the size of an ISBN cover URL', () => {
    expect(
      sizedOpenLibraryCoverUrl(
        'https://covers.openlibrary.org/b/isbn/9788497592208-L.jpg?default=false',
        'M',
      ),
    ).toBe('https://covers.openlibrary.org/b/isbn/9788497592208-M.jpg?default=false');
  });

  it('rewrites the size of a cover-id URL back to large', () => {
    expect(sizedOpenLibraryCoverUrl('https://covers.openlibrary.org/b/id/12345-M.jpg', 'L')).toBe(
      'https://covers.openlibrary.org/b/id/12345-L.jpg',
    );
  });

  it('leaves other hosts untouched', () => {
    expect(sizedOpenLibraryCoverUrl('https://books.google.com/books/content?id=x', 'M')).toBe(
      'https://books.google.com/books/content?id=x',
    );
    expect(sizedOpenLibraryCoverUrl('https://example.com/cover-L.jpg', 'M')).toBe(
      'https://example.com/cover-L.jpg',
    );
  });

  it('leaves Open Library URLs without a size suffix untouched', () => {
    expect(
      sizedOpenLibraryCoverUrl('https://covers.openlibrary.org/b/isbn/9788497592208.jpg', 'M'),
    ).toBe('https://covers.openlibrary.org/b/isbn/9788497592208.jpg');
  });
});
