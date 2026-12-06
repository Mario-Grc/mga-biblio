import type { Book } from '../models';

/**
 * Wishlist books ordered by the most recently added first. Ties are broken by
 * title using the active language, so the list reads naturally in both
 * languages. The repository array is never mutated.
 */
export function sortWishlistBooks(books: readonly Book[], locale: string): Book[] {
  const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true });

  return books
    .filter((book) => book.ownership === 'wishlist')
    .sort((a, b) => b.addedAt.localeCompare(a.addedAt) || collator.compare(a.title, b.title));
}

/**
 * The only fields that change when a wished book becomes part of the library.
 * Everything else (cover, synopsis, price, ISBN, notes...) is preserved by the
 * repository patch.
 */
export function wishlistToLibraryPatch(): Pick<Book, 'ownership' | 'readingStatus'> {
  return { ownership: 'owned', readingStatus: 'pending' };
}
