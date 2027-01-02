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

  it('collects covers from the edition and from its work', async () => {
    const promise = provider.lookupCoversByIsbn('9788408163367');

    http.expectOne('https://openlibrary.org/isbn/9788408163367.json').flush({
      covers: [10329465],
      works: [{ key: '/works/OL15165640W' }],
    });
    await Promise.resolve();

    const workRequest = http.expectOne('https://openlibrary.org/works/OL15165640W.json');
    workRequest.flush({ covers: [9274818, 10329465, -1] });

    expect(await promise).toEqual([
      {
        url: 'https://covers.openlibrary.org/b/id/10329465-L.jpg?default=false',
        edition: true,
      },
      { url: 'https://covers.openlibrary.org/b/id/9274818-L.jpg?default=false' },
    ]);
  });

  it('keeps edition covers when the work request fails', async () => {
    const promise = provider.lookupCoversByIsbn('9788408163367');

    http.expectOne('https://openlibrary.org/isbn/9788408163367.json').flush({
      covers: [10329465],
      works: [{ key: '/works/OL15165640W' }],
    });
    await Promise.resolve();

    http
      .expectOne('https://openlibrary.org/works/OL15165640W.json')
      .error(new ProgressEvent('error'));

    expect(await promise).toEqual([
      {
        url: 'https://covers.openlibrary.org/b/id/10329465-L.jpg?default=false',
        edition: true,
      },
    ]);
  });

  it('rejects when the work request fails and the edition has no covers', async () => {
    const promise = provider.lookupCoversByIsbn('9788408163367');

    http.expectOne('https://openlibrary.org/isbn/9788408163367.json').flush({
      works: [{ key: '/works/OL15165640W' }],
    });
    await Promise.resolve();

    http
      .expectOne('https://openlibrary.org/works/OL15165640W.json')
      .error(new ProgressEvent('error'));

    await expect(promise).rejects.toBeDefined();
  });

  it('returns edition covers without requesting a work when there is none', async () => {
    const promise = provider.lookupCoversByIsbn('9788408163367');

    http.expectOne('https://openlibrary.org/isbn/9788408163367.json').flush({
      covers: [10329465],
    });

    expect(await promise).toEqual([
      {
        url: 'https://covers.openlibrary.org/b/id/10329465-L.jpg?default=false',
        edition: true,
      },
    ]);
  });
});
