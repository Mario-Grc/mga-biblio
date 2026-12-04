export type ShelfKind = 'favorites' | 'custom';

export const SHELF_COLORS = [
  'moss',
  'teal',
  'blue',
  'violet',
  'rose',
  'red',
  'orange',
  'mustard',
  'brown',
  'gray',
] as const;

export type ShelfColor = (typeof SHELF_COLORS)[number];

export interface Shelf {
  id: string;
  kind: ShelfKind;
  name?: string;
  color: ShelfColor;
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
