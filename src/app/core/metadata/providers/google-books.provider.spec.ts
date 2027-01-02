import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { GoogleBooksProvider } from './google-books.provider';

const GOOGLE_BOOKS_URL = 'https://www.googleapis.com/books/v1/volumes';

function volume(title: string): unknown {
  return { volumeInfo: { title, industryIdentifiers: [] } };
}

describe('GoogleBooksProvider', () => {
  let http: HttpTestingController;
  let provider: GoogleBooksProvider;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [GoogleBooksProvider, provideHttpClient(), provideHttpClientTesting()],
    });

    http = TestBed.inject(HttpTestingController);
    provider = TestBed.inject(GoogleBooksProvider);
  });

  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
  });

  it('looks up by ISBN and returns the first result', async () => {
    const promise = provider.lookupByIsbn('9788497592208');

    const request = http.expectOne((request) => request.url === GOOGLE_BOOKS_URL);
    expect(request.request.params.get('q')).toBe('isbn:9788497592208');
    expect(request.request.params.get('maxResults')).toBe('1');
    expect(request.request.params.get('printType')).toBe('books');
    request.flush({ items: [volume('Uno'), volume('Dos')] });

    expect((await promise)?.title).toBe('Uno');
  });

  it('returns null when the lookup has no results', async () => {
    const promise = provider.lookupByIsbn('9788497592208');

    http.expectOne((request) => request.url === GOOGLE_BOOKS_URL).flush({ items: [] });

    await expect(promise).resolves.toBeNull();
  });

  it('searches with the query and returns every parsed result', async () => {
    const promise = provider.search('cien años');

    const request = http.expectOne((request) => request.url === GOOGLE_BOOKS_URL);
    expect(request.request.params.get('q')).toBe('cien años');
    expect(request.request.params.get('maxResults')).toBe('20');
    request.flush({ items: [volume('Uno'), volume('Dos')] });

    expect((await promise).map((book) => book.title)).toEqual(['Uno', 'Dos']);
  });

  it('looks up alternative covers by ISBN', async () => {
    const promise = provider.lookupCoversByIsbn('9788497592208');

    const request = http.expectOne((request) => request.url === GOOGLE_BOOKS_URL);
    expect(request.request.params.get('q')).toBe('isbn:9788497592208');
    expect(request.request.params.get('maxResults')).toBe('40');
    expect(request.request.params.get('printType')).toBe('books');
    request.flush({
      items: [
        {
          volumeInfo: {
            title: 'Cien años de soledad',
            industryIdentifiers: [{ type: 'ISBN_13', identifier: '9788497592208' }],
            imageLinks: { large: 'https://books.google.com/cover.jpg' },
          },
        },
      ],
    });

    expect(await promise).toEqual([{ url: 'https://books.google.com/cover.jpg' }]);
  });
});
