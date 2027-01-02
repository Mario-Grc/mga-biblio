import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { timeout } from 'rxjs/operators';
import type { BookMetadata, CoverCandidate, MetadataProvider } from '../metadata';
import { parseGoogleBooksCoverUrls, parseGoogleBooksResponse } from './google-books.parser';

const REQUEST_TIMEOUT_MS = 8000;
const GOOGLE_BOOKS_URL = 'https://www.googleapis.com/books/v1/volumes';

@Service()
export class GoogleBooksProvider implements MetadataProvider {
  readonly id = 'googleBooks';
  readonly labelKey = 'settings.sources.googleBooks';
  readonly descriptionKey = 'settings.sources.googleBooksDescription';
  readonly proprietary = true;

  private readonly http = inject(HttpClient);

  lookupByIsbn(isbn: string): Promise<BookMetadata | null> {
    const request = this.http.get<unknown>(GOOGLE_BOOKS_URL, {
      params: {
        q: `isbn:${isbn}`,
        maxResults: '1',
        printType: 'books',
      },
    });

    return firstValueFrom(request.pipe(timeout(REQUEST_TIMEOUT_MS))).then((data) => {
      const [book] = parseGoogleBooksResponse(data);
      return book ?? null;
    });
  }

  lookupCoversByIsbn(isbn: string): Promise<CoverCandidate[]> {
    const request = this.http.get<unknown>(GOOGLE_BOOKS_URL, {
      params: {
        q: `isbn:${isbn}`,
        maxResults: '40',
        printType: 'books',
      },
    });

    return firstValueFrom(request.pipe(timeout(REQUEST_TIMEOUT_MS))).then((data) =>
      parseGoogleBooksCoverUrls(data, isbn),
    );
  }

  search(query: string): Promise<BookMetadata[]> {
    const request = this.http.get<unknown>(GOOGLE_BOOKS_URL, {
      params: {
        q: query,
        maxResults: '20',
        printType: 'books',
      },
    });

    return firstValueFrom(request.pipe(timeout(REQUEST_TIMEOUT_MS))).then((data) =>
      parseGoogleBooksResponse(data),
    );
  }
}
