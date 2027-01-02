import { isbn13To10, isValidIsbn10, isValidIsbn13, normalizeIsbn } from '../../isbn/isbn';
import type { BookMetadata, CoverCandidate } from '../metadata';
import { cleanText, normalizeLanguageCode, parsePages, parsePublishedYear } from '../normalizers';
import { isRecord } from '../../record';
import { asArray, asNumber, asRecord, asString, httpsUrl } from './parse-utils';

export function parseGoogleBooksResponse(data: unknown): BookMetadata[] {
  if (!isRecord(data)) {
    return [];
  }

  return asArray(data['items'])
    .map((item) => parseGoogleBooksVolume(item))
    .filter((book): book is BookMetadata => book !== null);
}

const COVER_IMAGE_KEYS = ['extraLarge', 'large', 'medium', 'thumbnail', 'smallThumbnail'] as const;

/**
 * Returns the best cover URL of every volume that matches the given ISBN-13,
 * without duplicates.
 */
export function parseGoogleBooksCoverUrls(
  data: unknown,
  isbn13: string,
): CoverCandidate[] {
  if (!isRecord(data)) {
    return [];
  }

  const covers: CoverCandidate[] = [];
  const seen = new Set<string>();

  for (const item of asArray(data['items'])) {
    const volume = parseGoogleBooksVolume(item);

    if (!volume || volume.isbn13 !== isbn13) {
      continue;
    }

    const info = isRecord(item) ? asRecord(item['volumeInfo']) : undefined;
    const url = bestCoverUrl(asRecord(info?.['imageLinks']), COVER_IMAGE_KEYS);

    if (url && !seen.has(url)) {
      seen.add(url);
      covers.push({ url });
    }
  }

  return covers;
}

export function parseGoogleBooksVolume(value: unknown): BookMetadata | null {
  if (!isRecord(value)) {
    return null;
  }

  const info = asRecord(value['volumeInfo']);

  if (!info) {
    return null;
  }

  const title = cleanText(asString(info['title'])) ?? '';
  const authors = asArray(info['authors'])
    .map((author) => asString(author))
    .filter((author): author is string => author !== undefined);
  const identifiers = asArray(info['industryIdentifiers']).map((identifier) =>
    asRecord(identifier),
  );
  const isbn13 = findIdentifier(identifiers, 'ISBN_13', isValidIsbn13);
  const isbn10 =
    findIdentifier(identifiers, 'ISBN_10', isValidIsbn10) ??
    (isbn13 ? isbn13To10(isbn13) : undefined);
  const imageLinks = asRecord(info['imageLinks']);
  const categories = asArray(info['categories'])
    .map((category) => asString(category))
    .filter((category): category is string => category !== undefined);

  if (!title && authors.length === 0) {
    return null;
  }

  return {
    title,
    authors,
    isbn13,
    isbn10,
    publisher: cleanText(asString(info['publisher'])),
    publishedYear: parsePublishedYear(asString(info['publishedDate'])),
    pages: parsePages(asNumber(info['pageCount'])),
    language: normalizeLanguageCode(asString(info['language'])),
    synopsis: cleanText(asString(info['description'])),
    coverUrl: bestCoverUrl(imageLinks, ['thumbnail', 'smallThumbnail']),
    subjects: categories,
  };
}

function bestCoverUrl(
  imageLinks: Record<string, unknown> | undefined,
  keys: readonly string[],
): string | undefined {
  for (const key of keys) {
    const url = httpsUrl(asString(imageLinks?.[key]));

    if (url?.startsWith('https://')) {
      return url;
    }
  }

  return undefined;
}

function findIdentifier(
  identifiers: readonly (Record<string, unknown> | undefined)[],
  type: string,
  isValid: (value: string) => boolean,
): string | undefined {
  const identifier = identifiers.find(
    (item) => item?.['type'] === type && typeof item['identifier'] === 'string',
  )?.['identifier'];

  if (typeof identifier !== 'string' || !isValid(identifier)) {
    return undefined;
  }

  return normalizeIsbn(identifier);
}
