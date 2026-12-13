import { SHELF_COLORS, createFavoritesShelf, type Shelf } from '../models';
import { createShelfResolver } from './import-shelves';

const NOW = '2026-06-01T10:00:00.000Z';

const classics: Shelf = {
  id: 'classics',
  kind: 'custom',
  name: 'Clásicos',
  color: 'brown',
  order: 3,
  createdAt: '2026-01-01T00:00:00.000Z',
};

function setup(ids: string[] = []) {
  let index = 0;
  const resolver = createShelfResolver({
    existingShelves: [createFavoritesShelf('2026-01-01T00:00:00.000Z'), classics],
    locale: 'es',
    now: NOW,
    createId: () => ids[index++] ?? `generated-${index}`,
  });

  return resolver;
}

describe('createShelfResolver', () => {
  it('reuses a known shelf by id', () => {
    const resolver = setup();

    expect(resolver.resolveId('classics')).toBe('classics');
    expect(resolver.resolveId('unknown')).toBeUndefined();
    expect(resolver.isKnown('classics')).toBe(true);
    expect(resolver.isKnown('unknown')).toBe(false);
  });

  it('maps favorites by id and by both names', () => {
    const resolver = setup();

    expect(resolver.resolveId('favorites')).toBe('favorites');
    expect(resolver.resolveName('Favoritos')).toBe('favorites');
    expect(resolver.resolveName('Favorites')).toBe('favorites');
    expect(resolver.created).toHaveLength(0);
  });

  it('reuses a shelf by name ignoring case and accents', () => {
    const resolver = setup();

    expect(resolver.resolveName('clasicos')).toBe('classics');
    expect(resolver.resolveName('  CLÁSICOS  ')).toBe('classics');
    expect(resolver.created).toHaveLength(0);
  });

  it('keeps `ñ` distinct from `n`', () => {
    const resolver = setup();

    const id = resolver.resolveName('Clasicos');

    expect(id).toBe('classics');

    const other = resolver.resolveName('Peña');

    expect(other).not.toBe('classics');
    expect(resolver.resolveName('Pena')).not.toBe(other);
  });

  it('creates a shelf with the source color, order and date', () => {
    const resolver = setup(['new-id']);

    const id = resolver.resolveName('Ciencia ficción', {
      id: 'file-shelf',
      name: 'Ciencia ficción',
      color: 'teal',
      order: 7,
      createdAt: '2025-12-01T00:00:00.000Z',
    });

    expect(id).toBe('new-id');
    expect(resolver.created).toEqual([
      {
        id: 'new-id',
        kind: 'custom',
        name: 'Ciencia ficción',
        color: 'teal',
        order: 7,
        createdAt: '2025-12-01T00:00:00.000Z',
      },
    ]);
    expect(resolver.resolveId('file-shelf')).toBe('new-id');
    expect(resolver.resolveName('ciencia ficcion')).toBe('new-id');
  });

  it('replaces invalid colors and orders with the next free values', () => {
    const resolver = setup(['new-id']);

    resolver.resolveName('Nueva', {
      name: 'Nueva',
      color: 'pink' as never,
      order: Number.NaN,
      createdAt: 'not-a-date',
    });

    expect(resolver.created[0].color).toBe(SHELF_COLORS[0]);
    expect(resolver.created[0].order).toBe(4);
    expect(resolver.created[0].createdAt).toBe(NOW);
  });

  it('does not repeat a color or order between shelves from the same file', () => {
    const resolver = setup(['first', 'second']);

    resolver.resolveName('Primera', { name: 'Primera' });
    resolver.resolveName('Segunda', { name: 'Segunda' });

    expect(resolver.created.map((shelf) => shelf.color)).toEqual(['moss', 'teal']);
    expect(resolver.created.map((shelf) => shelf.order)).toEqual([4, 5]);
  });

  it('uses the file order unless it collides with a local shelf', () => {
    const resolver = setup(['new-id']);

    resolver.resolveName('Nueva', { name: 'Nueva', order: 3 });

    expect(resolver.created[0].order).toBe(4);
  });

  it('accepts names longer than the UI limit', () => {
    const resolver = setup(['new-id']);
    const longName = 'Una estantería con un nombre larguísimo';

    resolver.resolveName(longName);

    expect(resolver.created[0].name).toBe(longName);
  });

  it('maps duplicate names in the file to the first one', () => {
    const resolver = setup(['first']);

    const first = resolver.resolveName('Duplicada', { id: 'a', name: 'Duplicada' });
    const second = resolver.resolveName('duplicada', { id: 'b', name: 'duplicada' });

    expect(first).toBe('first');
    expect(second).toBe('first');
    expect(resolver.created).toHaveLength(1);
    expect(resolver.resolveId('a')).toBe('first');
    expect(resolver.resolveId('b')).toBe('first');
  });

  it('generates ids that do not collide with local or mapped ones', () => {
    const resolver = setup(['classics', 'classics', 'fresh']);

    const first = resolver.resolveName('Otra');

    expect(first).toBe('fresh');
    expect(resolver.created).toHaveLength(1);
  });

  it('ignores blank names', () => {
    const resolver = setup();

    expect(resolver.resolveName('   ')).toBeUndefined();
    expect(resolver.created).toHaveLength(0);
  });
});
