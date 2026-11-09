import { normalizeText } from '../library/book-query';

export const GENRE_KEYS = [
  'classic',
  'contemporary',
  'fantasy',
  'science-fiction',
  'mystery',
  'historical',
  'magical-realism',
  'essay',
  'memoir',
  'poetry',
  'romance',
  'horror',
  'other',
] as const;

export type KnownGenreKey = (typeof GENRE_KEYS)[number];

/**
 * Best-effort mapping from the free-text subjects returned by book sources
 * to the translated genre list. When nothing matches, the genre stays empty.
 */
const SUBJECT_KEYWORDS: Readonly<Record<KnownGenreKey, readonly string[]>> = {
  classic: ['classic', 'classics', 'clasico', 'clasicos', 'clasica', 'clasicas'],
  contemporary: ['contemporary', 'contemporaneo', 'contemporanea', 'actual'],
  fantasy: ['fantasy', 'fantasia', 'fantastico', 'fantastica'],
  'science-fiction': [
    'science fiction',
    'sci-fi',
    'science-fiction',
    'ciencia ficcion',
    'ciencia-ficcion',
  ],
  mystery: ['mystery', 'detective', 'crime', 'thriller', 'misterio', 'novela negra', 'policiaca'],
  historical: ['historical', 'historia', 'historico', 'historica'],
  'magical-realism': ['magical realism', 'realismo magico', 'realismo maravilloso'],
  essay: ['essay', 'essays', 'ensayo', 'ensayos', 'nonfiction', 'non-fiction'],
  memoir: ['memoir', 'memoirs', 'biography', 'autobiography', 'memorias', 'biografia'],
  poetry: ['poetry', 'poems', 'poesia', 'poemas'],
  romance: ['romance', 'romantic', 'romantica', 'romantico'],
  horror: ['horror', 'terror', 'gothic', 'gotico'],
  other: ['anthology', 'short stories', 'antologia', 'cuentos'],
};

export function genreFromSubjects(subjects: readonly string[]): KnownGenreKey | undefined {
  const normalized = subjects.map(normalizeText).filter(Boolean);

  for (const [genre, keywords] of Object.entries(SUBJECT_KEYWORDS) as [
    KnownGenreKey,
    readonly string[],
  ][]) {
    if (normalized.some((subject) => keywords.includes(subject))) {
      return genre;
    }
  }

  for (const [genre, keywords] of Object.entries(SUBJECT_KEYWORDS) as [
    KnownGenreKey,
    readonly string[],
  ][]) {
    if (normalized.some((subject) => keywords.some((keyword) => subject.includes(keyword)))) {
      return genre;
    }
  }

  return undefined;
}
