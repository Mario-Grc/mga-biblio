import type { GenreKey } from '../metadata/genres';

export type { GenreKey } from '../metadata/genres';

export type ReadingStatus = 'pending' | 'reading' | 'read' | 'abandoned';
export type Ownership = 'owned' | 'wishlist' | 'borrowed';
export type BookFormat = 'hardcover' | 'paperback' | 'pocket' | 'ebook';
export type BookSource = 'scan' | 'search' | 'manual' | 'import';
export type ReviewReason = 'pending-lookup' | 'not-found' | 'incomplete';

/** A finished reading kept in the history (BOOK-21), besides the current dates. */
export interface FinishedReading {
  startedAt?: string;
  finishedAt: string;
}

export type CoverRef = { kind: 'remote'; url: string } | { kind: 'custom' } | { kind: 'none' };

export interface Book {
  id: string;
  title: string;
  authors: string[];
  isbn13?: string;
  isbn10?: string;
  publisher?: string;
  publishedYear?: number;
  pages?: number;
  language?: string;
  format?: BookFormat;
  genres: GenreKey[];
  synopsis?: string;

  cover: CoverRef;
  coverOriginal?: CoverRef;

  ownership: Ownership;
  readingStatus: ReadingStatus;
  rating?: 1 | 2 | 3 | 4 | 5;
  progressPage?: number;
  startedAt?: string;
  finishedAt?: string;
  /** Earlier finished readings (re-reads), oldest first. */
  finishedReadings?: FinishedReading[];

  shelfIds: string[];
  tags: string[];
  location?: string;
  notes?: string;
  price?: number;

  review?: ReviewReason;

  source: BookSource;
  addedAt: string;
  updatedAt: string;
}

export const REQUIRED_FIELDS = ['title', 'authors', 'cover'] as const;

export type RequiredField = (typeof REQUIRED_FIELDS)[number];
