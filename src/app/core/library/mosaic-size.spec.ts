import {
  MOSAIC_BASE_SPAN,
  MOSAIC_MAX_SPAN,
  MOSAIC_MIN_SPAN,
  hasPageCount,
  mosaicSpan,
} from './mosaic-size';

describe('mosaic-size', () => {
  it('uses the base span when the page count is missing or invalid', () => {
    expect(mosaicSpan(undefined)).toBe(MOSAIC_BASE_SPAN);
    expect(mosaicSpan(null)).toBe(MOSAIC_BASE_SPAN);
    expect(mosaicSpan(0)).toBe(MOSAIC_BASE_SPAN);
    expect(mosaicSpan(-120)).toBe(MOSAIC_BASE_SPAN);
    expect(mosaicSpan(Number.NaN)).toBe(MOSAIC_BASE_SPAN);
    expect(mosaicSpan(Number.POSITIVE_INFINITY)).toBe(MOSAIC_BASE_SPAN);
  });

  it('maps reference page counts to the expected spans', () => {
    expect(mosaicSpan(130)).toBe(3);
    expect(mosaicSpan(140)).toBe(3);
    expect(mosaicSpan(245)).toBe(4);
    expect(mosaicSpan(300)).toBe(4);
    expect(mosaicSpan(400)).toBe(4);
    expect(mosaicSpan(405)).toBe(5);
    expect(mosaicSpan(500)).toBe(5);
    expect(mosaicSpan(605)).toBe(6);
    expect(mosaicSpan(845)).toBe(7);
    expect(mosaicSpan(1_000)).toBe(7);
    expect(mosaicSpan(1_125)).toBe(8);
    expect(mosaicSpan(1_445)).toBe(9);
    expect(mosaicSpan(1_568)).toBe(9);
  });

  it('keeps the area of 1,000 pages at about twice the area of 500 pages', () => {
    const small = mosaicSpan(500);
    const large = mosaicSpan(1_000);
    const ratio = (large * large) / (small * small);

    expect(ratio).toBeGreaterThanOrEqual(1.8);
    expect(ratio).toBeLessThanOrEqual(2.2);
  });

  it('clamps outliers to the minimum and maximum spans', () => {
    expect(mosaicSpan(1)).toBe(MOSAIC_MIN_SPAN);
    expect(mosaicSpan(50)).toBe(MOSAIC_MIN_SPAN);
    expect(mosaicSpan(10_000)).toBe(MOSAIC_MAX_SPAN);
  });

  it('never decreases as the page count grows', () => {
    const pageCounts = [1, 50, 130, 245, 300, 405, 500, 605, 845, 1_125, 1_445, 2_000];
    const spans = pageCounts.map((pages) => mosaicSpan(pages));

    for (let index = 1; index < spans.length; index += 1) {
      expect(spans[index]).toBeGreaterThanOrEqual(spans[index - 1]);
    }
  });

  it('distinguishes valid page counts from missing ones', () => {
    expect(hasPageCount(1)).toBe(true);
    expect(hasPageCount(0)).toBe(false);
    expect(hasPageCount(-1)).toBe(false);
    expect(hasPageCount(Number.NaN)).toBe(false);
    expect(hasPageCount(undefined)).toBe(false);
    expect(hasPageCount(null)).toBe(false);
  });
});
