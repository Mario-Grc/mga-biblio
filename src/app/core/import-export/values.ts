const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATE_TIME_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?(?:Z|[+-]\d{2}:\d{2})?$/;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Accepts `YYYY-MM-DD` and complete ISO 8601 timestamps. */
export function isValidDateValue(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false;
  }

  const text = value.trim();
  const dateOnly = DATE_ONLY_PATTERN.exec(text);

  if (dateOnly) {
    const year = Number(dateOnly[1]);
    const month = Number(dateOnly[2]);
    const day = Number(dateOnly[3]);
    const date = new Date(Date.UTC(year, month - 1, day));

    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  }

  if (!ISO_DATE_TIME_PATTERN.test(text)) {
    return false;
  }

  return !Number.isNaN(new Date(text).getTime());
}

/** Trims a string value. Empty strings and other types become `undefined`. */
export function cleanOptionalText(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  const cleaned = value.trim();
  return cleaned ? cleaned : undefined;
}

export function parseInteger(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.trunc(value) : undefined;
  }

  if (typeof value !== 'string' || value.trim() === '') {
    return undefined;
  }

  const parsed = Number(value.trim());
  return Number.isFinite(parsed) && Number.isInteger(parsed) ? parsed : undefined;
}

export function parseIntegerInRange(
  value: unknown,
  minimum: number,
  maximum: number,
): number | undefined {
  const parsed = parseInteger(value);
  return parsed !== undefined && parsed >= minimum && parsed <= maximum ? parsed : undefined;
}

export function parsePositiveInteger(value: unknown): number | undefined {
  const parsed = parseInteger(value);
  return parsed !== undefined && parsed > 0 ? parsed : undefined;
}

/** Non-negative number with one decimal separator, comma or dot. */
export function parsePrice(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? value : undefined;
  }

  if (typeof value !== 'string') {
    return undefined;
  }

  const cleaned = value.trim().replace(/\s/g, '');

  if (!/^\d+(?:[.,]\d+)?$/.test(cleaned)) {
    return undefined;
  }

  const parsed = Number(cleaned.replace(',', '.'));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

export function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname !== '';
  } catch {
    return false;
  }
}

export function uniqueStrings(values: readonly string[]): string[] {
  return [...new Set(values)];
}
