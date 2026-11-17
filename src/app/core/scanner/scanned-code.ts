import { isValidIsbn13, normalizeIsbn } from '../isbn/isbn';

const DEFAULT_DUPLICATE_WINDOW_MS = 2000;

/**
 * Returns the ISBN-13 contained in a scanned value, or `null` when the code is
 * not a valid EAN-13 with a 978/979 prefix.
 */
export function isbnFromScannedValue(value: string): string | null {
  const normalized = normalizeIsbn(value);

  return isValidIsbn13(normalized) ? normalized : null;
}

/**
 * Keeps the same barcode from being handled repeatedly while it stays in front
 * of the camera. Different codes are always accepted.
 */
export function createScannedCodeFilter(
  windowMs = DEFAULT_DUPLICATE_WINDOW_MS,
  now: () => number = Date.now,
): (code: string) => boolean {
  let lastCode: string | null = null;
  let lastAt = Number.NEGATIVE_INFINITY;

  return (code) => {
    const at = now();

    if (code === lastCode && at - lastAt < windowMs) {
      return false;
    }

    lastCode = code;
    lastAt = at;
    return true;
  };
}
