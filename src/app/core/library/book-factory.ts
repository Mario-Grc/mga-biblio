import { isbn10To13, isbn13To10, isValidIsbn10, isValidIsbn13, normalizeIsbn } from '../isbn/isbn';
import { normalizeGenres, type GenreKey } from '../metadata/genres';
import {
  type Book,
  type BookFormat,
  type BookSource,
  type CoverRef,
  type Ownership,
  type ReadingStatus,
  type ReviewReason,
} from '../models';
import type { BookDraft } from './book-draft';
import { cleanOptionalText } from './clean-text';
import { createId } from './id';

export interface NewBookInput {
  title: string;
  authors: readonly string[];
  isbn13?: string;
  isbn10?: string;
  publisher?: string;
  publishedYear?: number;
  pages?: number;
  language?: string;
  format?: BookFormat;
  genres?: readonly GenreKey[];
  synopsis?: string;
  cover: CoverRef;
  ownership: Ownership;
  readingStatus: ReadingStatus;
  shelfIds: readonly string[];
  location?: string;
  notes?: string;
  price?: number;
  review?: ReviewReason;
  source: BookSource;
}

export interface NewBookOptions {
  id?: string;
  now?: Date;
}

export interface DraftBookOptions {
  shelfIds: readonly string[];
  source: BookSource;
  review?: ReviewReason;
}

export function createBook(input: NewBookInput, options: NewBookOptions = {}): Book {
  const now = (options.now ?? new Date()).toISOString();

  return {
    id: options.id ?? createId(),
    title: input.title.trim(),
    authors: cleanAuthors(input.authors),
    isbn13: input.isbn13,
    isbn10: input.isbn10,
    publisher: cleanOptionalText(input.publisher),
    publishedYear: input.publishedYear,
    pages: input.pages,
    language: cleanOptionalText(input.language),
    format: input.format,
    genres: normalizeGenres(input.genres),
    synopsis: cleanOptionalText(input.synopsis),
    cover: input.cover,
    ownership: input.ownership,
    readingStatus: input.readingStatus,
    shelfIds: input.ownership === 'owned' ? [...new Set(input.shelfIds)] : [],
    tags: [],
    location: cleanOptionalText(input.location),
    notes: cleanOptionalText(input.notes),
    price: input.price,
    review: input.review,
    source: input.source,
    addedAt: now,
    updatedAt: now,
  };
}

export function newBookFromDraft(draft: BookDraft, options: DraftBookOptions): NewBookInput {
  const isbn = parseIsbn(draft.isbn);

  return {
    title: draft.title,
    authors: parseAuthors(draft.authors),
    isbn13: isbn.isbn13,
    isbn10: isbn.isbn10,
    publisher: draft.publisher,
    publishedYear: draft.publishedYear ?? undefined,
    pages: draft.pages ?? undefined,
    language: draft.language || undefined,
    format: draft.format || undefined,
    genres: draft.genres,
    synopsis: draft.synopsis,
    cover: draft.cover,
    ownership: draft.ownership,
    readingStatus: draft.ownership === 'owned' ? draft.readingStatus : 'pending',
    shelfIds: draft.ownership === 'owned' ? options.shelfIds : [],
    location: draft.location,
    price: draft.price ?? undefined,
    review: options.review,
    source: options.source,
  };
}

export function parseAuthors(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((author) => author.trim())
    .filter(Boolean);
}

export function parseIsbn(value: string): { isbn13?: string; isbn10?: string } {
  const isbn = normalizeIsbn(value);

  if (isValidIsbn13(isbn)) {
    return { isbn13: isbn, isbn10: isbn13To10(isbn) };
  }

  if (isValidIsbn10(isbn)) {
    return { isbn10: isbn, isbn13: isbn10To13(isbn) };
  }

  return {};
}

function cleanAuthors(authors: readonly string[]): string[] {
  return authors.map((author) => author.trim()).filter(Boolean);
}

/**
 * Cleans records read from IndexedDB, exported or imported. Older records may
 * still have a single `genre` field; it is removed and they simply end up
 * without genres.
 */
export function normalizeStoredBook(book: Book): Book {
  const normalized = { ...book } as Book & { genre?: unknown };
  delete normalized.genre;
  normalized.genres = normalizeGenres(normalized.genres);
  // Only owned books sit on shelves (LOAN-07): a received book keeps its
  // reading state and dates, but never its shelves.
  if (normalized.ownership !== 'owned') {
    normalized.shelfIds = [];
  }
  return normalized;
}
