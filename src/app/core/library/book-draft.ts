import type { BookMetadata } from '../metadata/metadata';
import { genresFromSubjects, type GenreKey } from '../metadata/genres';
import type { BookFormat, CoverRef, Ownership, ReadingStatus } from '../models';

/**
 * Editable state shared by the manual form and the review step shown after
 * choosing a search result. It is not the stored book: `newBookFromDraft`
 * converts it into the input accepted by `createBook`.
 */
export interface BookDraft {
  title: string;
  authors: string;
  isbn: string;
  publisher: string;
  publishedYear: number | null;
  pages: number | null;
  language: string;
  format: BookFormat | '';
  genres: GenreKey[];
  location: string;
  synopsis: string;
  price: number | null;
  ownership: Ownership;
  readingStatus: ReadingStatus;
  cover: CoverRef;
}

/**
 * Reads the destination chosen in the add modal (`destination=wishlist`).
 * Anything else, including a missing value, falls back to the library.
 */
export function ownershipFromDestination(value: string | null | undefined): Ownership {
  return value === 'wishlist' ? 'wishlist' : 'owned';
}

export function emptyBookDraft(): BookDraft {
  return {
    title: '',
    authors: '',
    isbn: '',
    publisher: '',
    publishedYear: null,
    pages: null,
    language: '',
    format: '',
    genres: [],
    location: '',
    synopsis: '',
    price: null,
    ownership: 'owned',
    readingStatus: 'pending',
    cover: { kind: 'none' },
  };
}

export function bookDraftFromMetadata(metadata: BookMetadata): BookDraft {
  return {
    ...emptyBookDraft(),
    title: metadata.title,
    authors: metadata.authors.join('\n'),
    isbn: metadata.isbn13 ?? metadata.isbn10 ?? '',
    publisher: metadata.publisher ?? '',
    publishedYear: metadata.publishedYear ?? null,
    pages: metadata.pages ?? null,
    language: metadata.language ?? '',
    format: metadata.format ?? '',
    genres: genresFromSubjects(metadata.subjects ?? []),
    synopsis: metadata.synopsis ?? '',
    cover: metadata.coverUrl ? { kind: 'remote', url: metadata.coverUrl } : { kind: 'none' },
  };
}

/**
 * The three fields a book needs to be identifiable and visible in the library.
 * The form already requires title and authors, so in practice this only flags
 * books without a cover as "por completar".
 */
export function isBookDraftComplete(draft: BookDraft): boolean {
  return draft.title.trim() !== '' && draft.authors.trim() !== '' && draft.cover.kind !== 'none';
}
