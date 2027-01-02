import {
  isbn10To13,
  isbn13To10,
  isValidIsbn10,
  isValidIsbn13,
  normalizeIsbn,
} from '../../isbn/isbn';
import type { BookMetadata, CoverCandidate } from '../metadata';
import {
  cleanText,
  normalizeLanguageCode,
  parseBookFormat,
  parsePages,
  parsePublishedYear,
} from '../normalizers';
import { isRecord } from '../../record';
import { asArray, asNumber, asRecord, asString, httpsUrl, stringList } from './parse-utils';

const COVER_URL = (isbn13: string): string =>
  `https://covers.openlibrary.org/b/isbn/${isbn13}-L.jpg?default=false`;

const COVER_ID_URL = (id: number): string =>
  `https://covers.openlibrary.org/b/id/${id}-L.jpg?default=false`;

const WORK_KEY_PATTERN = /^\/works\/[A-Za-z0-9]+$/;

/** Returns the work key linked from an edition record, when it is safe to use. */
export function parseOpenLibraryWorkKey(edition: unknown): string | undefined {
  if (!isRecord(edition)) {
    return undefined;
  }

  for (const work of asArray(edition['works'])) {
    const key = isRecord(work) ? asString(work['key']) : undefined;

    if (key && WORK_KEY_PATTERN.test(key)) {
      return key;
    }
  }

  return undefined;
}

/**
 * Collects cover candidates from an edition and, optionally, from its work.
 * Covers of the edition come first and are marked as belonging to the
 * requested edition; then the covers of other editions of the same work,
 * without duplicates.
 */
export function parseOpenLibraryCovers(
  edition: unknown,
  work: unknown = null,
): CoverCandidate[] {
  const seen = new Set<number>();
  const covers: CoverCandidate[] = [];

  const add = (record: unknown, editionCover: boolean): void => {
    for (const id of openLibraryCoverIds(record)) {
      if (seen.has(id)) {
        continue;
      }

      seen.add(id);
      covers.push({
        url: COVER_ID_URL(id),
        ...(editionCover ? { edition: true } : {}),
      });
    }
  };

  add(edition, true);
  add(work, false);

  return covers;
}

function openLibraryCoverIds(record: unknown): number[] {
  if (!isRecord(record)) {
    return [];
  }

  return asArray(record['covers'])
    .map((value) => asNumber(value))
    .filter((value): value is number => value !== undefined && Number.isInteger(value) && value > 0);
}

export function parseOpenLibraryBook(
  data: unknown,
  isbnHint: string,
  edition: unknown = null,
): BookMetadata | null {
  if (!isRecord(data)) {
    return null;
  }

  const record = Object.values(data).find(isRecord);

  if (!record) {
    return null;
  }

  const editionRecord = isRecord(edition) ? edition : undefined;

  const title = cleanText(asString(record['title'])) ?? '';
  const authors = stringList(record['authors']);
  const subjects = stringList(record['subjects']);
  const publishers = stringList(record['publishers']);
  const languages = asArray(record['languages'])
    .map((language) => (isRecord(language) ? asString(language['key']) : asString(language)))
    .filter((language): language is string => language !== undefined);
  const language = normalizeLanguageCode(languages[0]);
  const publishedYear = parsePublishedYear(asString(record['publish_date']));
  const pages = parsePages(asNumber(record['number_of_pages']));
  const cover = asRecord(record['cover']);
  const coverUrl = httpsUrl(
    asString(cover?.['large']) ?? asString(cover?.['medium']) ?? asString(cover?.['small']),
  );
  const identifiers = asRecord(record['identifiers']);
  const isbn13 =
    findIsbn13(identifiers?.['isbn_13']) ??
    (isValidIsbn13(isbnHint) ? normalizeIsbn(isbnHint) : undefined);
  const isbn10 =
    findIsbn10(identifiers?.['isbn_10']) ??
    (isbn13 ? isbn13To10(isbn13) : undefined) ??
    (isValidIsbn10(isbnHint) ? normalizeIsbn(isbnHint) : undefined);

  if (!title && authors.length === 0) {
    return null;
  }

  return {
    title,
    authors,
    isbn13,
    isbn10,
    publisher: publishers[0],
    publishedYear,
    pages,
    language,
    format: parseBookFormat(
      asString(editionRecord?.['physical_format']) ?? asString(record['physical_format']),
    ),
    coverUrl: coverUrl ?? (isbn13 ? COVER_URL(isbn13) : undefined),
    subjects,
  };
}

export function parseOpenLibrarySearch(data: unknown): BookMetadata[] {
  if (!isRecord(data)) {
    return [];
  }

  return asArray(data['docs'])
    .map((doc) => parseOpenLibrarySearchDoc(doc))
    .filter((book): book is BookMetadata => book !== null);
}

function parseOpenLibrarySearchDoc(value: unknown): BookMetadata | null {
  if (!isRecord(value)) {
    return null;
  }

  const title = cleanText(asString(value['title'])) ?? '';
  const authors = asArray(value['author_name'])
    .map((author) => asString(author))
    .filter((author): author is string => author !== undefined);
  const isbn13 = findIsbn13(value['isbn']);
  const isbn10 = findIsbn10(value['isbn']) ?? (isbn13 ? isbn13To10(isbn13) : undefined);
  const coverId = asNumber(value['cover_i']);
  const languages = asArray(value['language'])
    .map((language) => asString(language))
    .filter((language): language is string => language !== undefined);
  const publishers = asArray(value['publisher'])
    .map((publisher) => asString(publisher))
    .filter((publisher): publisher is string => publisher !== undefined);
  const subjects = asArray(value['subject'])
    .map((subject) => asString(subject))
    .filter((subject): subject is string => subject !== undefined)
    .slice(0, 20);

  if (!title && authors.length === 0) {
    return null;
  }

  return {
    title,
    authors,
    isbn13,
    isbn10,
    publisher: publishers[0],
    publishedYear: parsePublishedYear(asNumber(value['first_publish_year'])),
    pages: parsePages(asNumber(value['number_of_pages_median'])),
    language: normalizeLanguageCode(languages[0]),
    coverUrl:
      coverId && coverId > 0
        ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg?default=false`
        : isbn13
          ? COVER_URL(isbn13)
          : undefined,
    subjects,
  };
}

function findIsbn13(value: unknown): string | undefined {
  const isbn = asArray(value)
    .map((item) => asString(item))
    .find((item): item is string => !!item && isValidIsbn13(item));

  return isbn ? normalizeIsbn(isbn) : undefined;
}

function findIsbn10(value: unknown): string | undefined {
  const isbn = asArray(value)
    .map((item) => asString(item))
    .find((item): item is string => !!item && isValidIsbn10(item));

  return isbn ? normalizeIsbn(isbn) : undefined;
}
