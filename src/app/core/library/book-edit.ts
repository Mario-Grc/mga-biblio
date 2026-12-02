import type { Book } from '../models';
import type { BookDraft } from './book-draft';
import { parseAuthors, parseIsbn } from './book-factory';

/**
 * Fills the editable draft from a stored book so the same form can edit it.
 * Fields edited elsewhere on the detail page (status, dates, rating, shelves,
 * notes and cover) are carried along but not written back by `bookDetailsPatch`.
 */
export function bookToDraft(book: Book): BookDraft {
  return {
    title: book.title,
    authors: book.authors.join('\n'),
    isbn: book.isbn13 ?? book.isbn10 ?? '',
    publisher: book.publisher ?? '',
    publishedYear: book.publishedYear ?? null,
    pages: book.pages ?? null,
    language: book.language ?? '',
    format: book.format ?? '',
    genres: [...book.genres],
    location: book.location ?? '',
    synopsis: book.synopsis ?? '',
    ownership: book.ownership,
    readingStatus: book.readingStatus,
    cover: book.cover,
    price: book.price ?? null,
  };
}

/**
 * Bibliographic fields edited by the book form. Empty optional values are
 * written as `undefined` so the repository actually clears them.
 */
export function bookDetailsPatch(draft: BookDraft): Partial<Book> {
  const isbn = parseIsbn(draft.isbn);

  return {
    title: draft.title.trim(),
    authors: parseAuthors(draft.authors),
    isbn13: isbn.isbn13,
    isbn10: isbn.isbn10,
    publisher: cleanOptional(draft.publisher),
    publishedYear: draft.publishedYear ?? undefined,
    pages: draft.pages ?? undefined,
    language: cleanOptional(draft.language),
    format: draft.format || undefined,
    genres: [...draft.genres],
    synopsis: cleanOptional(draft.synopsis),
    location: cleanOptional(draft.location),
    price: draft.price ?? undefined,
  };
}

function cleanOptional(value: string): string | undefined {
  const cleaned = value.trim();
  return cleaned ? cleaned : undefined;
}
