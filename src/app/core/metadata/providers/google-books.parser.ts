import { isbn13To10, isValidIsbn10, isValidIsbn13, normalizeIsbn } from '../../isbn/isbn';
import type { BookMetadata } from '../metadata';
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
    coverUrl: httpsUrl(
      asString(imageLinks?.['thumbnail']) ?? asString(imageLinks?.['smallThumbnail']),
    ),
    subjects: categories,
  };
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
