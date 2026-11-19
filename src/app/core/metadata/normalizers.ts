import type { BookFormat } from '../models';

const LANGUAGE_CODES: Readonly<Record<string, string>> = {
  eng: 'en',
  spa: 'es',
  fre: 'fr',
  fra: 'fr',
  ger: 'de',
  deu: 'de',
  ita: 'it',
  por: 'pt',
  dut: 'nl',
  nld: 'nl',
  swe: 'sv',
  dan: 'da',
  nor: 'no',
  fin: 'fi',
  pol: 'pl',
  rus: 'ru',
  jpn: 'ja',
  chi: 'zh',
  zho: 'zh',
  kor: 'ko',
  ara: 'ar',
  heb: 'he',
  cat: 'ca',
  glg: 'gl',
  eus: 'eu',
  baq: 'eu',
};

/**
 * Normalizes the language values returned by sources (ISO 639-2/3,
 * locale tags or Open Library language keys) to an ISO 639-1 code.
 */
export function normalizeLanguageCode(value: string | undefined): string | undefined {
  const cleaned = value?.trim().toLowerCase();

  if (!cleaned) {
    return undefined;
  }

  const segment = cleaned.split('/').pop() ?? cleaned;
  const code = segment.split(/[-_]/)[0];

  if (!code) {
    return undefined;
  }

  if (code.length === 2) {
    return code;
  }

  return LANGUAGE_CODES[code] ?? LANGUAGE_CODES[code.slice(0, 3)];
}

export function parsePublishedYear(value: string | number | undefined): number | undefined {
  if (typeof value === 'number') {
    return isValidYear(value) ? Math.trunc(value) : undefined;
  }

  const match = value?.match(/\b(\d{1,4})\b/);
  const year = match ? Number(match[1]) : NaN;

  return isValidYear(year) ? year : undefined;
}

export function parsePages(value: string | number | undefined): number | undefined {
  const pages = typeof value === 'number' ? value : Number.parseInt(value ?? '', 10);

  if (!Number.isFinite(pages) || pages <= 0 || pages > 100_000) {
    return undefined;
  }

  return Math.trunc(pages);
}

export function cleanText(value: string | undefined): string | undefined {
  const cleaned = value?.replace(/\s+/g, ' ').trim();
  return cleaned ? cleaned : undefined;
}

const FORMAT_PATTERNS: readonly [RegExp, BookFormat][] = [
  [/\b(?:e-?books?|kindle|epub|electronic|digital)\b/i, 'ebook'],
  [/\b(?:pocket|mass\s*-?\s*market)\b/i, 'pocket'],
  [/\bhard\s*-?\s*(?:back|cover)\b/i, 'hardcover'],
  [/\b(?:paper|soft)\s*-?\s*(?:back|cover)\b/i, 'paperback'],
];

/**
 * Maps the free-text physical format returned by sources to the four formats
 * the app supports. Values outside the list stay empty instead of guessing.
 */
export function parseBookFormat(value: string | undefined): BookFormat | undefined {
  const cleaned = cleanText(value);

  if (!cleaned) {
    return undefined;
  }

  return FORMAT_PATTERNS.find(([pattern]) => pattern.test(cleaned))?.[1];
}

function isValidYear(year: number): boolean {
  if (!Number.isFinite(year)) {
    return false;
  }

  const currentYear = new Date().getFullYear() + 1;
  return year >= 1 && year <= currentYear;
}
