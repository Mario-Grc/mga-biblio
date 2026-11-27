export const COVER_COLLAPSE_RANGE = 280;

/** Scroll progress from 0 (cover at its initial size) to 1 (minimum size). */
export function coverCollapseProgress(scrollY: number, range = COVER_COLLAPSE_RANGE): number {
  if (!Number.isFinite(scrollY) || !Number.isFinite(range) || range <= 0) {
    return 0;
  }

  return Math.min(1, Math.max(0, scrollY / range));
}
