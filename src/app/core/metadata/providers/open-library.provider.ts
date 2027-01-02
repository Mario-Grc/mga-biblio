import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { timeout } from 'rxjs/operators';
import type { BookMetadata, CoverCandidate, MetadataProvider } from '../metadata';
import {
  parseOpenLibraryBook,
  parseOpenLibraryCovers,
  parseOpenLibrarySearch,
  parseOpenLibraryWorkKey,
} from './open-library.parser';

const REQUEST_TIMEOUT_MS = 8000;

// The format lives in the edition record, not in the books API response.
// It is optional: if this extra request fails, the lookup still succeeds.
const EDITION_TIMEOUT_MS = 4000;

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
    const editionRequest = this.http.get<unknown>(`https://openlibrary.org/isbn/${isbn}.json`);

    return Promise.all([
      firstValueFrom(request.pipe(timeout(REQUEST_TIMEOUT_MS))),
      firstValueFrom(editionRequest.pipe(timeout(EDITION_TIMEOUT_MS))).catch(() => null),
    ]).then(([data, edition]) => parseOpenLibraryBook(data, isbn, edition));
  }

  lookupCoversByIsbn(isbn: string): Promise<CoverCandidate[]> {
    const editionRequest = this.http.get<unknown>(`https://openlibrary.org/isbn/${isbn}.json`);

    return firstValueFrom(editionRequest.pipe(timeout(REQUEST_TIMEOUT_MS))).then(async (edition) => {
      const workKey = parseOpenLibraryWorkKey(edition);
      let work: unknown = null;
      let workError: unknown = null;

      if (workKey) {
        try {
          work = await firstValueFrom(
            this.http
              .get<unknown>(`https://openlibrary.org${workKey}.json`)
              .pipe(timeout(REQUEST_TIMEOUT_MS)),
          );
        } catch (error) {
          workError = error;
        }
      }

      const covers = parseOpenLibraryCovers(edition, work);

      // Keep edition covers when only the work request fails, but do not
      // report an empty success when the failure left us with nothing.
      if (workError !== null && covers.length === 0) {
        throw workError;
      }

      return covers;
    });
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
