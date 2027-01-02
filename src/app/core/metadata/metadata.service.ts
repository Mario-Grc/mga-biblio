import { inject, Service } from '@angular/core';
import { isbn10To13, isValidIsbn10, isValidIsbn13, normalizeIsbn } from '../isbn/isbn';
import { isMetadataProviderEnabled } from '../models';
import { LibraryRepository } from '../repositories/library.repository';
import {
  type BookMetadata,
  type CoverOption,
  type CoverOptionsResult,
  type IsbnLookup,
  type MetadataProvider,
  type MetadataProviderInfo,
  type MetadataSearch,
  classifyLookup,
  mergeMetadata,
  mergeSearchResults,
} from './metadata';
import { METADATA_PROVIDERS } from './metadata.providers';

/**
 * Reads the enabled sources from the user settings and queries them.
 * Network failures never escape: they are reported in the outcome.
 */
@Service()
export class MetadataService {
  private readonly repository = inject(LibraryRepository);
  private readonly allProviders = inject(METADATA_PROVIDERS);

  readonly providers: readonly MetadataProviderInfo[] = this.allProviders.map((provider) => ({
    id: provider.id,
    labelKey: provider.labelKey,
    descriptionKey: provider.descriptionKey,
    proprietary: provider.proprietary,
  }));

  hasActiveSources(): boolean {
    return this.activeProviders().length > 0;
  }

  async lookupByIsbn(value: string): Promise<IsbnLookup> {
    await this.repository.init();
    const isbn13 = toIsbn13(value);

    if (!isbn13) {
      return { outcome: 'not-found', metadata: null };
    }

    const providers = this.activeProviders();

    if (providers.length === 0) {
      return { outcome: 'no-sources', metadata: null };
    }

    const settled = await Promise.allSettled(
      providers.map((provider) => provider.lookupByIsbn(isbn13)),
    );
    const results = fulfilledResults(settled);
    const metadata = mergeMetadata(results);

    if (metadata) {
      return { outcome: classifyLookup(metadata), metadata };
    }

    return {
      outcome: settled.some((result) => result.status === 'rejected')
        ? 'lookup-failed'
        : 'not-found',
      metadata: null,
    };
  }

  async lookupCoversByIsbn(value: string): Promise<CoverOptionsResult> {
    await this.repository.init();
    const providers = this.activeProviders();

    if (providers.length === 0) {
      return { covers: [], failed: false, hasSources: false };
    }

    const isbn13 = toIsbn13(value);

    if (!isbn13) {
      return { covers: [], failed: false, hasSources: true };
    }

    const settled = await Promise.allSettled(
      providers.map((provider) => provider.lookupCoversByIsbn(isbn13)),
    );
    const covers: CoverOption[] = [];
    const seen = new Set<string>();

    settled.forEach((result, index) => {
      if (result.status !== 'fulfilled') {
        return;
      }

      const providerId = providers[index].id;

      for (const candidate of result.value) {
        if (seen.has(candidate.url) || !candidate.url.startsWith('https://')) {
          continue;
        }

        seen.add(candidate.url);
        covers.push({
          url: candidate.url,
          providerId,
          ...(candidate.edition ? { edition: true } : {}),
        });
      }
    });

    return {
      covers,
      failed: settled.some((result) => result.status === 'rejected'),
      hasSources: true,
    };
  }

  async search(query: string): Promise<MetadataSearch> {
    await this.repository.init();
    const providers = this.activeProviders();
    const normalizedQuery = query.trim();

    if (providers.length === 0) {
      return { results: [], failed: false, hasSources: false };
    }

    if (normalizedQuery.length < 2) {
      return { results: [], failed: false, hasSources: true };
    }

    const settled = await Promise.allSettled(
      providers.map((provider) => provider.search(normalizedQuery)),
    );
    const groups = settled
      .filter(
        (result): result is PromiseFulfilledResult<BookMetadata[]> => result.status === 'fulfilled',
      )
      .map((result) => result.value);

    return {
      results: mergeSearchResults(groups),
      failed: settled.some((result) => result.status === 'rejected'),
      hasSources: true,
    };
  }

  private activeProviders(): readonly MetadataProvider[] {
    const settings = this.repository.settings();

    return this.allProviders.filter((provider) => isMetadataProviderEnabled(settings, provider.id));
  }
}

function toIsbn13(value: string): string | undefined {
  const isbn = normalizeIsbn(value);

  if (isValidIsbn13(isbn)) {
    return isbn;
  }

  if (isValidIsbn10(isbn)) {
    return isbn10To13(isbn);
  }

  return undefined;
}

function fulfilledResults(
  settled: readonly PromiseSettledResult<BookMetadata | null>[],
): BookMetadata[] {
  return settled
    .filter(
      (result): result is PromiseFulfilledResult<BookMetadata | null> =>
        result.status === 'fulfilled',
    )
    .map((result) => result.value)
    .filter((metadata): metadata is BookMetadata => metadata !== null);
}
