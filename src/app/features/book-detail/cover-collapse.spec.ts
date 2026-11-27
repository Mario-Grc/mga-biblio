import { COVER_COLLAPSE_RANGE, coverCollapseProgress } from './cover-collapse';

describe('coverCollapseProgress', () => {
  it('is zero at the top and before scrolling', () => {
    expect(coverCollapseProgress(0)).toBe(0);
    expect(coverCollapseProgress(-20)).toBe(0);
  });

  it('grows proportionally through the range', () => {
    expect(coverCollapseProgress(COVER_COLLAPSE_RANGE / 2)).toBe(0.5);
    expect(coverCollapseProgress(70, 280)).toBe(0.25);
  });

  it('stops at one once the range is complete', () => {
    expect(coverCollapseProgress(COVER_COLLAPSE_RANGE)).toBe(1);
    expect(coverCollapseProgress(COVER_COLLAPSE_RANGE + 200)).toBe(1);
  });

  it('falls back to zero for invalid values', () => {
    expect(coverCollapseProgress(Number.NaN)).toBe(0);
    expect(coverCollapseProgress(100, 0)).toBe(0);
    expect(coverCollapseProgress(100, Number.POSITIVE_INFINITY)).toBe(0);
  });
});
