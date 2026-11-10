import type { Shelf } from '../../core/models';
import { sectionTitleFor } from './section-title';

describe('sectionTitleFor', () => {
  const shelves: Shelf[] = [
    {
      id: 'favorites',
      kind: 'favorites',
      color: 'rose',
      order: 0,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'travel',
      kind: 'custom',
      name: 'Viajes',
      color: 'teal',
      order: 1,
      createdAt: '2026-01-02T00:00:00.000Z',
    },
  ];

  it('names the tab sections', () => {
    expect(sectionTitleFor('/library', shelves)).toEqual({ kind: 'key', key: 'nav.library' });
    expect(sectionTitleFor('/library?status=read', shelves)).toEqual({
      kind: 'key',
      key: 'nav.library',
    });
    expect(sectionTitleFor('/wishlist', shelves)).toEqual({
      kind: 'key',
      key: 'nav.wishlist',
    });
    expect(sectionTitleFor('/loans', shelves)).toEqual({ kind: 'key', key: 'nav.loans' });
    expect(sectionTitleFor('/stats', shelves)).toEqual({ kind: 'key', key: 'nav.stats' });
    expect(sectionTitleFor('/settings', shelves)).toEqual({
      kind: 'key',
      key: 'nav.settings',
    });
    expect(sectionTitleFor('/add', shelves)).toEqual({ kind: 'key', key: 'nav.addBook' });
    expect(sectionTitleFor('/book/one', shelves)).toEqual({
      kind: 'key',
      key: 'nav.bookDetail',
    });
  });

  it('shows the name of the current shelf', () => {
    expect(sectionTitleFor('/shelf/favorites', shelves)).toEqual({
      kind: 'key',
      key: 'shelf.favorites',
    });
    expect(sectionTitleFor('/shelf/travel', shelves)).toEqual({
      kind: 'text',
      text: 'Viajes',
    });
    expect(sectionTitleFor('/shelf/missing', shelves)).toEqual({
      kind: 'key',
      key: 'library.shelfNotFound',
    });
  });

  it('returns nothing for unknown routes', () => {
    expect(sectionTitleFor('/unknown', shelves)).toBeNull();
    expect(sectionTitleFor('/', shelves)).toBeNull();
  });
});
