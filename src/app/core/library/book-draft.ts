import type { BookMetadata } from '../metadata/metadata';
import { genreFromSubjects } from '../metadata/genres';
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
  genre: string;
  genreCustom: string;
  location: string;
  synopsis: string;
  ownership: Ownership;
  readingStatus: ReadingStatus;
  cover: CoverRef;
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
    genre: '',
    genreCustom: '',
    location: '',
    synopsis: '',
    ownership: 'owned',
    readingStatus: 'pending',
    cover: { kind: 'none' },
  };
}

export function bookDraftFromMetadata(metadata: BookMetadata): BookDraft {
  const genre = genreFromSubjects(metadata.subjects ?? []);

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
    genre: genre ?? '',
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
