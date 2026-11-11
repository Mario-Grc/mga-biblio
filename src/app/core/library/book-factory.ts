import { isbn10To13, isbn13To10, isValidIsbn10, isValidIsbn13, normalizeIsbn } from '../isbn/isbn';
import {
  type Book,
  type BookFormat,
  type BookSource,
  type CoverRef,
  type GenreRef,
  type Ownership,
  type ReadingStatus,
  type ReviewReason,
} from '../models';
import type { BookDraft } from './book-draft';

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
  genre?: GenreRef;
  synopsis?: string;
  cover: CoverRef;
  ownership: Ownership;
  readingStatus: ReadingStatus;
  shelfIds: readonly string[];
  location?: string;
  notes?: string;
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
    publisher: cleanOptional(input.publisher),
    publishedYear: input.publishedYear,
    pages: input.pages,
    language: cleanOptional(input.language),
    format: input.format,
    genre: input.genre,
    synopsis: cleanOptional(input.synopsis),
    cover: input.cover,
    ownership: input.ownership,
    readingStatus: input.readingStatus,
    shelfIds: input.ownership === 'owned' ? [...new Set(input.shelfIds)] : [],
    tags: [],
    location: cleanOptional(input.location),
    notes: cleanOptional(input.notes),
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
    genre: manualGenre(draft.genre, draft.genreCustom),
    synopsis: draft.synopsis,
    cover: draft.cover,
    ownership: draft.ownership,
    readingStatus: draft.ownership === 'owned' ? draft.readingStatus : 'pending',
    shelfIds: draft.ownership === 'owned' ? options.shelfIds : [],
    location: draft.location,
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

function manualGenre(key: string, custom: string): GenreRef | undefined {
  if (key === 'custom') {
    const text = cleanOptional(custom);
    return text ? { kind: 'custom', text } : undefined;
  }

  return key ? { kind: 'key', key } : undefined;
}

function cleanAuthors(authors: readonly string[]): string[] {
  return authors.map((author) => author.trim()).filter(Boolean);
}

function cleanOptional(value: string | undefined): string | undefined {
  const cleaned = value?.trim();
  return cleaned ? cleaned : undefined;
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}
