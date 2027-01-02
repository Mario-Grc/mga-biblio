import {
  parseGoogleBooksCoverUrls,
  parseGoogleBooksResponse,
  parseGoogleBooksVolume,
} from './google-books.parser';

describe('Google Books parser', () => {
  it('parses a volume', () => {
    const book = parseGoogleBooksVolume({
      volumeInfo: {
        title: 'Cien años de soledad',
        authors: ['Gabriel García Márquez'],
        publisher: 'Sudamericana',
        publishedDate: '1967-05-30',
        pageCount: 471,
        language: 'es',
        description: '  Una  saga familiar. ',
        categories: ['Fiction', 'Magical realism'],
        imageLinks: { thumbnail: 'http://books.google.com/cover.jpg' },
        industryIdentifiers: [
          { type: 'ISBN_10', identifier: '8497592204' },
          { type: 'ISBN_13', identifier: '9788497592208' },
        ],
      },
    });

    expect(book).toMatchObject({
      title: 'Cien años de soledad',
      authors: ['Gabriel García Márquez'],
      isbn13: '9788497592208',
      isbn10: '8497592204',
      publisher: 'Sudamericana',
      publishedYear: 1967,
      pages: 471,
      language: 'es',
      synopsis: 'Una saga familiar.',
      coverUrl: 'https://books.google.com/cover.jpg',
      subjects: ['Fiction', 'Magical realism'],
    });
  });

  it('ignores volumes without data', () => {
    expect(parseGoogleBooksVolume({ volumeInfo: {} })).toBeNull();
    expect(parseGoogleBooksVolume({})).toBeNull();
  });

  it('parses the search response items', () => {
    const results = parseGoogleBooksResponse({
      items: [
        { volumeInfo: { title: 'Uno', industryIdentifiers: [] } },
        { volumeInfo: { title: 'Dos', industryIdentifiers: [] } },
      ],
    });

    expect(results.map((book) => book.title)).toEqual(['Uno', 'Dos']);
  });

  it('collects the best cover URL of volumes with the requested ISBN only', () => {
    const urls = parseGoogleBooksCoverUrls(
      {
        items: [
          {
            volumeInfo: {
              title: 'Mismo ISBN',
              industryIdentifiers: [{ type: 'ISBN_13', identifier: '9788497592208' }],
              imageLinks: {
                smallThumbnail: 'http://books.google.com/small.jpg',
                thumbnail: 'http://books.google.com/thumb.jpg',
                large: 'http://books.google.com/large.jpg',
              },
            },
          },
          {
            volumeInfo: {
              title: 'Otro ISBN',
              industryIdentifiers: [{ type: 'ISBN_13', identifier: '9780306406157' }],
              imageLinks: { extraLarge: 'https://books.google.com/extra.jpg' },
            },
          },
          {
            volumeInfo: {
              title: 'Duplicado',
              industryIdentifiers: [{ type: 'ISBN_13', identifier: '9788497592208' }],
              imageLinks: { large: 'http://books.google.com/large.jpg' },
            },
          },
          {
            volumeInfo: {
              title: 'Sin imagen',
              industryIdentifiers: [{ type: 'ISBN_13', identifier: '9788497592208' }],
            },
          },
        ],
      },
      '9788497592208',
    );

    expect(urls).toEqual([{ url: 'https://books.google.com/large.jpg' }]);
  });

  it('uses the next valid image link and ignores invalid payloads', () => {
    const urls = parseGoogleBooksCoverUrls(
      {
        items: [
          {
            volumeInfo: {
              title: 'Con extraLarge',
              industryIdentifiers: [{ type: 'ISBN_13', identifier: '9788497592208' }],
              imageLinks: {
                extraLarge: 'https://books.google.com/extra.jpg',
                thumbnail: 'https://books.google.com/thumb.jpg',
              },
            },
          },
          {
            volumeInfo: {
              title: 'Con smallThumbnail',
              industryIdentifiers: [{ type: 'ISBN_13', identifier: '9788497592208' }],
              imageLinks: { smallThumbnail: 'https://books.google.com/small.jpg' },
            },
          },
          {
            volumeInfo: {
              title: 'Con enlaces raros',
              industryIdentifiers: [{ type: 'ISBN_13', identifier: '9788497592208' }],
              imageLinks: {
                extraLarge: '/relative/extra.jpg',
                large: 'ftp://books.google.com/large.jpg',
                medium: 'http://books.google.com/medium.jpg',
              },
            },
          },
        ],
      },
      '9788497592208',
    );

    expect(urls).toEqual([
      { url: 'https://books.google.com/extra.jpg' },
      { url: 'https://books.google.com/small.jpg' },
      { url: 'https://books.google.com/medium.jpg' },
    ]);
    expect(parseGoogleBooksCoverUrls(null, '9788497592208')).toEqual([]);
    expect(parseGoogleBooksCoverUrls({}, '9788497592208')).toEqual([]);
  });
});
