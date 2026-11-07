export type ReadingStatus = 'pending' | 'reading' | 'read' | 'abandoned';
export type Ownership = 'owned' | 'wishlist';
export type BookFormat = 'hardcover' | 'paperback' | 'pocket' | 'ebook';
export type BookSource = 'scan' | 'search' | 'manual' | 'import';
export type ReviewReason = 'pending-lookup' | 'not-found' | 'incomplete';

export type GenreKey = string;

export type GenreRef = { kind: 'key'; key: GenreKey } | { kind: 'custom'; text: string };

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
  genre?: GenreRef;
  synopsis?: string;

  cover: CoverRef;
  coverOriginal?: CoverRef;

  ownership: Ownership;
  readingStatus: ReadingStatus;
  rating?: 1 | 2 | 3 | 4 | 5;
  progressPage?: number;
  startedAt?: string;
  finishedAt?: string;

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
