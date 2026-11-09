import { parseGoogleBooksResponse, parseGoogleBooksVolume } from './google-books.parser';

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
});
