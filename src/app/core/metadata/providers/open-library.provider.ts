import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { timeout } from 'rxjs/operators';
import type { BookMetadata, MetadataProvider } from '../metadata';
import { parseOpenLibraryBook, parseOpenLibrarySearch } from './open-library.parser';

const REQUEST_TIMEOUT_MS = 8000;

@Service()
export class OpenLibraryProvider implements MetadataProvider {
  readonly id = 'openLibrary';
  readonly labelKey = 'settings.sources.openLibrary';
  readonly descriptionKey = 'settings.sources.openLibraryDescription';
  readonly proprietary = false;

  private readonly http = inject(HttpClient);

  lookupByIsbn(isbn: string): Promise<BookMetadata | null> {
    const request = this.http.get<unknown>('https://openlibrary.org/api/books', {
      params: {
        bibkeys: `ISBN:${isbn}`,
        format: 'json',
        jscmd: 'data',
      },
    });

    return firstValueFrom(request.pipe(timeout(REQUEST_TIMEOUT_MS))).then((data) =>
      parseOpenLibraryBook(data, isbn),
    );
  }

  search(query: string): Promise<BookMetadata[]> {
    const request = this.http.get<unknown>('https://openlibrary.org/search.json', {
      params: {
        q: query,
        limit: '20',
        fields:
          'key,title,author_name,first_publish_year,isbn,cover_i,number_of_pages_median,language,publisher,subject',
      },
    });

    return firstValueFrom(request.pipe(timeout(REQUEST_TIMEOUT_MS))).then((data) =>
      parseOpenLibrarySearch(data),
    );
  }
}
