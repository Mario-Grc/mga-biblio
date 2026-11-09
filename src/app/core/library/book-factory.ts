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
import { genreFromSubjects } from '../metadata/genres';
import type { BookMetadata } from '../metadata/metadata';
import { classifyLookup } from '../metadata/metadata';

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

export interface BookSelection {
  ownership: Ownership;
  readingStatus: ReadingStatus;
  shelfIds: readonly string[];
}

export interface ManualBookInput extends BookSelection {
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

export function newBookFromMetadata(
  metadata: BookMetadata,
  selection: BookSelection,
): NewBookInput {
  const genre = genreFromSubjects(metadata.subjects ?? []);

  return {
    title: metadata.title,
    authors: metadata.authors,
    isbn13: metadata.isbn13,
    isbn10: metadata.isbn10,
    publisher: metadata.publisher,
    publishedYear: metadata.publishedYear,
    pages: metadata.pages,
    language: metadata.language,
    synopsis: metadata.synopsis,
    cover: metadata.coverUrl ? { kind: 'remote', url: metadata.coverUrl } : { kind: 'none' },
    genre: genre ? { kind: 'key', key: genre } : undefined,
    ownership: selection.ownership,
    readingStatus: selection.ownership === 'owned' ? selection.readingStatus : 'pending',
    shelfIds: selection.ownership === 'owned' ? selection.shelfIds : [],
    review: classifyLookup(metadata) === 'incomplete' ? 'incomplete' : undefined,
    source: 'search',
  };
}

export function newBookFromManual(input: ManualBookInput): NewBookInput {
  const isbn = parseIsbn(input.isbn);
  const genre = manualGenre(input.genre, input.genreCustom);

  return {
    title: input.title,
    authors: parseAuthors(input.authors),
    isbn13: isbn.isbn13,
    isbn10: isbn.isbn10,
    publisher: input.publisher,
    publishedYear: input.publishedYear ?? undefined,
    pages: input.pages ?? undefined,
    language: input.language || undefined,
    format: input.format || undefined,
    genre,
    synopsis: input.synopsis,
    cover: { kind: 'none' },
    ownership: input.ownership,
    readingStatus: input.ownership === 'owned' ? input.readingStatus : 'pending',
    shelfIds: input.ownership === 'owned' ? input.shelfIds : [],
    location: input.location,
    source: 'manual',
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
