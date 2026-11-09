import { inject, InjectionToken, type Provider } from '@angular/core';
import type { MetadataProvider } from './metadata';
import { GoogleBooksProvider } from './providers/google-books.provider';
import { OpenLibraryProvider } from './providers/open-library.provider';

export const METADATA_PROVIDERS = new InjectionToken<readonly MetadataProvider[]>(
  'METADATA_PROVIDERS',
);

/**
 * Registers the book metadata sources. Adding a source is a matter of
 * creating a provider and adding it to this list; screens never change.
 */
export function provideMetadataProviders(): Provider {
  return {
    provide: METADATA_PROVIDERS,
    useFactory: (): readonly MetadataProvider[] => [
      inject(OpenLibraryProvider),
      inject(GoogleBooksProvider),
    ],
  };
}
