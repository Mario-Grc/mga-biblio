import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { OpenLibraryProvider } from './open-library.provider';

describe('OpenLibraryProvider', () => {
  let http: HttpTestingController;
  let provider: OpenLibraryProvider;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [OpenLibraryProvider, provideHttpClient(), provideHttpClientTesting()],
    });

    http = TestBed.inject(HttpTestingController);
    provider = TestBed.inject(OpenLibraryProvider);
  });

  afterEach(() => {
    http.verify();
  });

  it('reads the physical format from the edition record', async () => {
    const promise = provider.lookupByIsbn('9788408163367');

    http.expectOne((request) => request.url === 'https://openlibrary.org/api/books').flush({
      'ISBN:9788408163367': {
        title: 'El Juego del Ángel',
        authors: [{ name: 'Carlos Ruiz Zafón' }],
        publishers: [{ name: 'Editorial Planeta' }],
        publish_date: 'Oct 11, 2016',
        number_of_pages: 680,
        identifiers: { isbn_13: ['9788408163367'], isbn_10: ['8408163361'] },
        subjects: [{ name: 'Fiction' }],
      },
    });
    http.expectOne('https://openlibrary.org/isbn/9788408163367.json').flush({
      physical_format: 'hardcover',
    });

    const book = await promise;

    expect(book?.title).toBe('El Juego del Ángel');
    expect(book?.format).toBe('hardcover');
  });

  it('keeps the lookup when the edition request fails', async () => {
    const promise = provider.lookupByIsbn('9788408163367');

    http.expectOne((request) => request.url === 'https://openlibrary.org/api/books').flush({
      'ISBN:9788408163367': {
        title: 'El Juego del Ángel',
        authors: [{ name: 'Carlos Ruiz Zafón' }],
      },
    });
    http
      .expectOne('https://openlibrary.org/isbn/9788408163367.json')
      .error(new ProgressEvent('error'));

    const book = await promise;

    expect(book?.title).toBe('El Juego del Ángel');
    expect(book?.format).toBeUndefined();
  });
});
