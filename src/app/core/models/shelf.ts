export type ShelfKind = 'favorites' | 'custom';

export interface Shelf {
  id: string;
  kind: ShelfKind;
  name?: string;
  color: string;
  order: number;
  createdAt: string;
}

export const FAVORITES_SHELF_ID = 'favorites';

export function createFavoritesShelf(createdAt: string): Shelf {
  return {
    id: FAVORITES_SHELF_ID,
    kind: 'favorites',
    color: 'rose',
    order: 0,
    createdAt,
  };
}
