import type { Book } from '../core/models';
import { createFavoritesShelf } from '../core/models';
import { createBook } from '../core/library/book-factory';
import { FakeLibraryRepository } from './fake-library.repository';

function book(id: string, shelfIds: string[]): Book {
  return createBook(
    {
      title: `Book ${id}`,
      authors: ['Author'],
      cover: { kind: 'none' },
      ownership: 'owned',
      readingStatus: 'pending',
      shelfIds,
      source: 'manual',
    },
    { id, now: new Date('2026-01-01T00:00:00.000Z') },
  );
}

describe('FakeLibraryRepository', () => {
  it('detaches the deleted shelf from the books and keeps them', async () => {
    const repository = new FakeLibraryRepository();
    const favorites = createFavoritesShelf('2026-01-01T00:00:00.000Z');
    repository.shelves.set([favorites]);
    repository.books.set([book('a', ['favorites', 'classics']), book('b', ['favorites'])]);

    await repository.deleteShelf('classics');

    expect(repository.shelves().some((shelf) => shelf.id === 'classics')).toBe(false);
    expect(repository.books()).toHaveLength(2);
    expect(repository.books()[0].shelfIds).toEqual(['favorites']);
    expect(repository.books()[1].shelfIds).toEqual(['favorites']);
  });

  it('refuses to delete the favorites shelf', async () => {
    const repository = new FakeLibraryRepository();
    const favorites = createFavoritesShelf('2026-01-01T00:00:00.000Z');
    repository.shelves.set([favorites]);

    await expect(repository.deleteShelf(favorites.id)).rejects.toThrow();
    expect(repository.shelves()).toEqual([favorites]);
  });
});
