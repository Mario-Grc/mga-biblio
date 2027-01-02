import { REQUIRED_FIELDS, type BookFormat, type RequiredField } from '../models';

export interface BookMetadata {
  title: string;
  authors: string[];
  isbn13?: string;
  isbn10?: string;
  publisher?: string;
  publishedYear?: number;
  pages?: number;
  language?: string;
  format?: BookFormat;
  synopsis?: string;
  coverUrl?: string;
  subjects?: string[];
}

export type LookupClassification = 'complete' | 'incomplete' | 'not-found' | 'lookup-failed';
export type LookupOutcome = LookupClassification | 'no-sources';

export interface IsbnLookup {
  outcome: LookupOutcome;
  metadata: BookMetadata | null;
}

export interface MetadataSearch {
  results: BookMetadata[];
  failed: boolean;
  hasSources: boolean;
}

export interface MetadataProviderInfo {
  id: string;
  labelKey: string;
  descriptionKey: string;
  proprietary: boolean;
}

export interface CoverCandidate {
  url: string;
  /** True when the cover belongs to the requested ISBN's own edition. */
  edition?: boolean;
}

export interface CoverOption extends CoverCandidate {
  providerId: string;
}

export interface CoverOptionsResult {
  covers: CoverOption[];
  failed: boolean;
  hasSources: boolean;
}

export abstract class MetadataProvider {
  abstract readonly id: string;
  abstract readonly labelKey: string;
  abstract readonly descriptionKey: string;
  abstract readonly proprietary: boolean;

  abstract lookupByIsbn(isbn: string): Promise<BookMetadata | null>;
  abstract search(query: string): Promise<BookMetadata[]>;
  /** Alternative covers (large size) for an ISBN-13. */
  abstract lookupCoversByIsbn(isbn: string): Promise<CoverCandidate[]>;
}

export function metadataHasField(metadata: BookMetadata, field: RequiredField): boolean {
  switch (field) {
    case 'title':
      return metadata.title.trim() !== '';
    case 'authors':
      return metadata.authors.some((author) => author.trim() !== '');
    case 'cover':
      return !!metadata.coverUrl;
  }
}

/**
 * Decides whether a source result is safe to store as a normal book
 * or needs to be marked as "por completar".
 */
export function classifyLookup(
  metadata: BookMetadata | null,
  failed = false,
): LookupClassification {
  if (failed) {
    return 'lookup-failed';
  }

  if (!metadata) {
    return 'not-found';
  }

  return REQUIRED_FIELDS.every((field) => metadataHasField(metadata, field))
    ? 'complete'
    : 'incomplete';
}

/**
 * Combines the same book returned by several providers.
 * The first non-empty value wins, so the provider order is the priority order.
 */
export function mergeMetadata(results: readonly BookMetadata[]): BookMetadata | null {
  if (results.length === 0) {
    return null;
  }

  const merged: BookMetadata = { title: '', authors: [], subjects: [] };

  for (const result of results) {
    if (!merged.title) {
      merged.title = result.title;
    }

    if (merged.authors.length === 0 && result.authors.length > 0) {
      merged.authors = [...result.authors];
    }

    merged.isbn13 ??= result.isbn13;
    merged.isbn10 ??= result.isbn10;
    merged.publisher ??= result.publisher;
    merged.publishedYear ??= result.publishedYear;
    merged.pages ??= result.pages;
    merged.language ??= result.language;
    merged.format ??= result.format;
    merged.synopsis ??= result.synopsis;
    merged.coverUrl ??= result.coverUrl;

    if (result.subjects && result.subjects.length > 0) {
      merged.subjects = [...new Set([...(merged.subjects ?? []), ...result.subjects])];
    }
  }

  return merged;
}

/**
 * Merges search results across providers. Only results with the same ISBN-13
 * are considered the same edition; results without an ISBN stay separate.
 */
export function mergeSearchResults(groups: readonly (readonly BookMetadata[])[]): BookMetadata[] {
  const output: BookMetadata[] = [];
  const byIsbn = new Map<string, BookMetadata>();

  for (const group of groups) {
    for (const result of group) {
      if (!result.isbn13) {
        output.push(result);
        continue;
      }

      const existing = byIsbn.get(result.isbn13);

      if (!existing) {
        byIsbn.set(result.isbn13, result);
        output.push(result);
        continue;
      }

      const merged = mergeMetadata([existing, result]);

      if (merged) {
        const index = output.indexOf(existing);

        if (index >= 0) {
          output[index] = merged;
        }

        byIsbn.set(result.isbn13, merged);
      }
    }
  }

  return output;
}
