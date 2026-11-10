import type { Shelf } from '../../core/models';
import { currentShelfFor } from './current-shelf';

describe('currentShelfFor', () => {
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

  it('returns the shelf of the current route', () => {
    expect(currentShelfFor('/shelf/favorites', shelves)?.id).toBe('favorites');
    expect(currentShelfFor('/shelf/travel', shelves)?.id).toBe('travel');
    expect(currentShelfFor('/shelf/travel?sort=title#top', shelves)?.id).toBe('travel');
  });

  it('returns nothing outside a shelf or when it does not exist', () => {
    expect(currentShelfFor('/library', shelves)).toBeNull();
    expect(currentShelfFor('/book/one', shelves)).toBeNull();
    expect(currentShelfFor('/shelf', shelves)).toBeNull();
    expect(currentShelfFor('/shelf/unknown', shelves)).toBeNull();
  });
});
