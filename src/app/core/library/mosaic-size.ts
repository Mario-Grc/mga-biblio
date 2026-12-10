export const MOSAIC_REFERENCE_PAGES = 500;
export const MOSAIC_BASE_SPAN = 5;
export const MOSAIC_MIN_SPAN = 3;
export const MOSAIC_MAX_SPAN = 9;

export function hasPageCount(pages: number | null | undefined): pages is number {
  return typeof pages === 'number' && Number.isFinite(pages) && pages > 0;
}

/**
 * Maps a page count to a grid span. The span is the side of the square in
 * grid cells, so the cover area grows with the page count. The result is
 * clamped to keep outliers from breaking the mosaic.
 */
export function mosaicSpan(pages: number | null | undefined): number {
  if (!hasPageCount(pages)) {
    return MOSAIC_BASE_SPAN;
  }

  const scale = MOSAIC_BASE_SPAN * Math.sqrt(pages / MOSAIC_REFERENCE_PAGES);
  return Math.min(MOSAIC_MAX_SPAN, Math.max(MOSAIC_MIN_SPAN, Math.round(scale)));
}
