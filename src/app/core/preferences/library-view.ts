export const GRID_SIZE_STORAGE_KEY = 'mga-biblio:grid-size';
export const COVER_ONLY_STORAGE_KEY = 'mga-biblio:cover-only';
export const LIBRARY_VIEW_STORAGE_KEY = 'mga-biblio:library-view';
export const MOSAIC_HIDE_UNKNOWN_STORAGE_KEY = 'mga-biblio:mosaic-hide-unknown';
export const HIDE_BORROWED_STORAGE_KEY = 'mga-biblio:hide-borrowed';

export const GRID_SIZES = ['small', 'medium', 'large'] as const;
export type GridSize = (typeof GRID_SIZES)[number];

export const LIBRARY_VIEW_MODES = ['grid', 'mosaic'] as const;
export type LibraryViewMode = (typeof LIBRARY_VIEW_MODES)[number];

export const DEFAULT_GRID_SIZE: GridSize = 'medium';
export const DEFAULT_COVER_ONLY = false;
export const DEFAULT_LIBRARY_VIEW: LibraryViewMode = 'grid';
export const DEFAULT_MOSAIC_HIDE_UNKNOWN = false;
export const DEFAULT_HIDE_BORROWED = false;

export function isGridSize(value: string | null | undefined): value is GridSize {
  return value === 'small' || value === 'medium' || value === 'large';
}

export function isLibraryViewMode(value: string | null | undefined): value is LibraryViewMode {
  return value === 'grid' || value === 'mosaic';
}

export function parseCoverOnly(value: string | null | undefined): boolean {
  return value === null || value === undefined ? DEFAULT_COVER_ONLY : value === 'true';
}

export function parseMosaicHideUnknown(value: string | null | undefined): boolean {
  return value === null || value === undefined ? DEFAULT_MOSAIC_HIDE_UNKNOWN : value === 'true';
}

export function parseHideBorrowed(value: string | null | undefined): boolean {
  return value === null || value === undefined ? DEFAULT_HIDE_BORROWED : value === 'true';
}
