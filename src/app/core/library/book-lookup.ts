import { genresFromSubjects } from '../metadata/genres';
import type { BookMetadata, IsbnLookup } from '../metadata/metadata';
import { REQUIRED_FIELDS, type Book, type RequiredField } from '../models';
import { isBookComplete } from './book-actions';

/** Required bibliographic fields the book is still missing, in canonical order. */
export function missingRequiredFields(
  book: Pick<Book, 'title' | 'authors' | 'cover'>,
): RequiredField[] {
  return REQUIRED_FIELDS.filter((field) => {
    switch (field) {
      case 'title':
        return book.title.trim() === '';
      case 'authors':
        return book.authors.length === 0;
      case 'cover':
        return book.cover.kind === 'none';
    }
  });
}

/**
 * Clears the review flag once the given changes leave title, authors and
 * cover complete. It never sets the flag on a book that did not have it.
 */
export function reviewClearPatch(
  book: Pick<Book, 'title' | 'authors' | 'cover' | 'review'>,
  changes: Partial<Book>,
): Partial<Book> {
  if (book.review === undefined || !isBookCompleteAfter(book, changes)) {
    return {};
  }

  return { review: undefined };
}

/**
 * Changes to apply after retrying a book lookup (BOOK-14 / BOOK-19).
 * Only empty fields are filled, genres only when the book has none, and the
 * review flag is cleared once title, authors and cover are all present.
 */
export function lookupPatch(book: Book, lookup: IsbnLookup): Partial<Book> {
  if (!lookup.metadata || (lookup.outcome !== 'complete' && lookup.outcome !== 'incomplete')) {
    return {};
  }

  const metadata: BookMetadata = lookup.metadata;
  const patch: Partial<Book> = {};

  if (!book.title.trim()) {
    const title = cleanText(metadata.title);
    if (title) {
      patch.title = title;
    }
  }

  if (book.authors.length === 0) {
    const authors = metadata.authors.map((author) => author.trim()).filter(Boolean);
    if (authors.length > 0) {
      patch.authors = authors;
    }
  }

  if (!book.isbn13 && metadata.isbn13) {
    patch.isbn13 = metadata.isbn13;
  }

  if (!book.isbn10 && metadata.isbn10) {
    patch.isbn10 = metadata.isbn10;
  }

  if (!cleanText(book.publisher)) {
    const publisher = cleanText(metadata.publisher);
    if (publisher) {
      patch.publisher = publisher;
    }
  }

  if (book.publishedYear === undefined && metadata.publishedYear && metadata.publishedYear > 0) {
    patch.publishedYear = metadata.publishedYear;
  }

  if (book.pages === undefined && metadata.pages && metadata.pages > 0) {
    patch.pages = metadata.pages;
  }

  if (!cleanText(book.language)) {
    const language = cleanText(metadata.language);
    if (language) {
      patch.language = language;
    }
  }

  if (!book.format && metadata.format) {
    patch.format = metadata.format;
  }

  if (!cleanText(book.synopsis)) {
    const synopsis = cleanText(metadata.synopsis);
    if (synopsis) {
      patch.synopsis = synopsis;
    }
  }

  if (book.genres.length === 0) {
    const genres = genresFromSubjects(metadata.subjects ?? []);
    if (genres.length > 0) {
      patch.genres = genres;
    }
  }

  if (book.cover.kind === 'none') {
    const coverUrl = cleanText(metadata.coverUrl);
    if (coverUrl) {
      patch.cover = { kind: 'remote', url: coverUrl };
    }
  }

  if (isBookCompleteAfter(book, patch)) {
    if (book.review !== undefined) {
      patch.review = undefined;
    }
  } else if (
    lookup.outcome === 'incomplete' &&
    book.review !== undefined &&
    book.review !== 'incomplete'
  ) {
    patch.review = 'incomplete';
  }

  return patch;
}

function isBookCompleteAfter(
  book: Pick<Book, 'title' | 'authors' | 'cover'>,
  changes: Partial<Book>,
): boolean {
  return isBookComplete({
    title: changes.title ?? book.title,
    authors: changes.authors ?? book.authors,
    cover: changes.cover ?? book.cover,
  });
}

function cleanText(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}
