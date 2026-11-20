import { parseOpenLibraryBook, parseOpenLibrarySearch } from './open-library.parser';

describe('Open Library parser', () => {
  it('parses a book lookup response', () => {
    const book = parseOpenLibraryBook(
      {
        'ISBN:9788497592208': {
          title: 'Cien años de soledad',
          authors: [{ name: 'Gabriel García Márquez' }],
          publishers: [{ name: 'Sudamericana' }],
          publish_date: '1967',
          number_of_pages: 471,
          languages: [{ key: '/languages/spa' }],
          subjects: [{ name: 'Magical realism' }],
          cover: { large: 'https://covers.openlibrary.org/b/id/1-L.jpg' },
          identifiers: { isbn_10: ['8497592204'] },
        },
      },
      '9788497592208',
      { physical_format: 'Paperback' },
    );

    expect(book).not.toBeNull();
    expect(book).toMatchObject({
      title: 'Cien años de soledad',
      authors: ['Gabriel García Márquez'],
      isbn13: '9788497592208',
      isbn10: '8497592204',
      publisher: 'Sudamericana',
      publishedYear: 1967,
      pages: 471,
      language: 'es',
      format: 'paperback',
      subjects: ['Magical realism'],
    });
  });

  it('falls back to the ISBN cover and returns null for empty records', () => {
    const book = parseOpenLibraryBook(
      { 'ISBN:9788497592208': { title: 'Cien años de soledad' } },
      '9788497592208',
    );

    expect(book?.coverUrl).toBe(
      'https://covers.openlibrary.org/b/isbn/9788497592208-L.jpg?default=false',
    );
    expect(parseOpenLibraryBook({ 'ISBN:000': {} }, '9788497592208')).toBeNull();
  });

  it('leaves the format empty when the edition does not provide a known one', () => {
    const book = parseOpenLibraryBook(
      { 'ISBN:9788497592208': { title: 'Cien años de soledad' } },
      '9788497592208',
      { physical_format: 'Spiral-bound' },
    );

    expect(book?.format).toBeUndefined();
  });

  it('upgrades HTTP cover URLs to HTTPS', () => {
    const book = parseOpenLibraryBook(
      {
        'ISBN:9788497592208': {
          title: 'Cien años de soledad',
          cover: { large: 'http://covers.openlibrary.org/b/id/1-L.jpg' },
        },
      },
      '9788497592208',
    );

    expect(book?.coverUrl).toBe('https://covers.openlibrary.org/b/id/1-L.jpg');
  });

  it('parses search results, normalizing ISBNs and covers', () => {
    const results = parseOpenLibrarySearch({
      docs: [
        {
          title: 'Cien años de soledad',
          author_name: ['Gabriel García Márquez'],
          first_publish_year: 1967,
          isbn: ['84-9759-220-4', '978-84-9759-220-8'],
          cover_i: 12345,
          number_of_pages_median: 471,
          language: ['spa'],
          publisher: ['Sudamericana'],
          subject: ['Magical realism', 'Fiction'],
        },
        { title: 'Sin datos' },
        { not: 'a book' },
      ],
    });

    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({
      title: 'Cien años de soledad',
      isbn13: '9788497592208',
      isbn10: '8497592204',
      publishedYear: 1967,
      pages: 471,
      language: 'es',
      publisher: 'Sudamericana',
    });
    expect(results[0].coverUrl).toBe(
      'https://covers.openlibrary.org/b/id/12345-L.jpg?default=false',
    );
    expect(results[1].title).toBe('Sin datos');
  });

  it('falls back to the ISBN cover when a search result has no cover id', () => {
    const results = parseOpenLibrarySearch({
      docs: [{ title: 'Cien años de soledad', isbn: ['9788497592208'], cover_i: 0 }],
    });

    expect(results[0].coverUrl).toBe(
      'https://covers.openlibrary.org/b/isbn/9788497592208-L.jpg?default=false',
    );
  });
});
