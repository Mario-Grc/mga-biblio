import type { Shelf } from '../../core/models';

export type SectionTitle = { kind: 'key'; key: string } | { kind: 'text'; text: string };

/**
 * Names the section that the mobile header is showing. The shelf name is data,
 * so it travels as text; the rest are translation keys.
 */
export function sectionTitleFor(url: string, shelves: readonly Shelf[]): SectionTitle | null {
  const path = url.split(/[?#]/)[0];
  const [, section, id] = path.split('/');

  switch (section) {
    case 'library':
      return { kind: 'key', key: 'nav.library' };
    case 'shelf': {
      if (!id) {
        return null;
      }

      const shelf = shelves.find((item) => item.id === decodeURIComponent(id));

      if (!shelf) {
        return { kind: 'key', key: 'library.shelfNotFound' };
      }

      return shelf.kind === 'favorites'
        ? { kind: 'key', key: 'shelf.favorites' }
        : shelf.name
          ? { kind: 'text', text: shelf.name }
          : null;
    }
    case 'wishlist':
      return { kind: 'key', key: 'nav.wishlist' };
    case 'loans':
      return { kind: 'key', key: 'nav.loans' };
    case 'stats':
      return { kind: 'key', key: 'nav.stats' };
    case 'settings':
      return { kind: 'key', key: 'nav.settings' };
    case 'add':
      return { kind: 'key', key: 'nav.addBook' };
    case 'book':
      return { kind: 'key', key: 'nav.bookDetail' };
    default:
      return null;
  }
}
