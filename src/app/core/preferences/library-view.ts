export const GRID_SIZE_STORAGE_KEY = 'mga-biblio:grid-size';
export const COVER_ONLY_STORAGE_KEY = 'mga-biblio:cover-only';

export const GRID_SIZES = ['small', 'medium', 'large'] as const;
export type GridSize = (typeof GRID_SIZES)[number];

export const DEFAULT_GRID_SIZE: GridSize = 'medium';
export const DEFAULT_COVER_ONLY = false;

export function isGridSize(value: string | null | undefined): value is GridSize {
  return value === 'small' || value === 'medium' || value === 'large';
}

export function parseCoverOnly(value: string | null | undefined): boolean {
  return value === null || value === undefined ? DEFAULT_COVER_ONLY : value === 'true';
}
