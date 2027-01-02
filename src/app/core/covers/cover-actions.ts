import type { Book, CoverRef } from '../models';

export type CoverSource = Pick<Book, 'cover' | 'coverOriginal'>;

/**
 * The cover to restore when the user removes a custom one. A custom cover
 * keeps the previous remote URL (or the absence of a cover) in `coverOriginal`.
 */
export function originalCoverFor(book: CoverSource): CoverRef {
  return book.cover.kind === 'custom' ? (book.coverOriginal ?? { kind: 'none' }) : book.cover;
}

export function customCoverPatch(book: CoverSource): CoverSource {
  return {
    cover: { kind: 'custom' },
    coverOriginal: originalCoverFor(book),
  };
}

export function restoredCoverPatch(book: CoverSource): CoverSource {
  return {
    cover: originalCoverFor(book),
    coverOriginal: undefined,
  };
}

/**
 * Chooses a remote cover offered by a metadata source. It replaces any
 * custom cover and clears the saved previous remote reference, so a later
 * restore returns to `coverOriginal` only while a custom cover exists.
 */
export function remoteCoverPatch(url: string): CoverSource {
  return {
    cover: { kind: 'remote', url },
    coverOriginal: undefined,
  };
}
