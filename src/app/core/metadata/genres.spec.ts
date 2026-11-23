import english from '../../../assets/i18n/en.json';
import spanish from '../../../assets/i18n/es.json';
import { GENRE_KEYS, genresFromSubjects, isGenreKey, normalizeGenres } from './genres';

describe('genres', () => {
  it('has a unique, non-empty list of genre keys', () => {
    expect(GENRE_KEYS.length).toBeGreaterThan(0);
    expect(new Set(GENRE_KEYS).size).toBe(GENRE_KEYS.length);
  });

  it('has a translated label and the shared picker texts in both languages', () => {
    const spanishGenres = spanish.genre as Record<string, string>;
    const englishGenres = english.genre as Record<string, string>;
    const sharedKeys = ['legend', 'none', 'countOne', 'countOther'];

    for (const key of [...GENRE_KEYS, ...sharedKeys]) {
      expect(spanishGenres[key]?.trim()).toBeTruthy();
      expect(englishGenres[key]?.trim()).toBeTruthy();
    }
  });

  it('recognizes only the predefined keys', () => {
    expect(isGenreKey('classic')).toBe(true);
    expect(isGenreKey('unknown')).toBe(false);
    expect(isGenreKey(undefined)).toBe(false);
    expect(isGenreKey(42)).toBe(false);
  });

  it('normalizes stored genres, dropping unknown values and duplicates', () => {
    expect(normalizeGenres(['classic', 'classic', 'unknown', 42, 'mystery'])).toEqual([
      'classic',
      'mystery',
    ]);
    expect(normalizeGenres(null)).toEqual([]);
    expect(normalizeGenres('classic')).toEqual([]);
    expect(normalizeGenres(undefined)).toEqual([]);
  });

  it('maps exact subjects, ignoring accents, case and punctuation', () => {
    expect(genresFromSubjects(['Poesía'])).toEqual(['poetry']);
    expect(genresFromSubjects(['Ciencia ficción'])).toEqual(['science-fiction']);
    expect(genresFromSubjects(['Magical realism'])).toEqual(['magical-realism']);
    expect(genresFromSubjects(['Children’s fiction'])).toEqual(['children']);
  });

  it('matches whole phrases but not substrings', () => {
    expect(genresFromSubjects(['Historical fiction'])).toEqual(['historical']);
    expect(genresFromSubjects(['Classicism'])).toEqual([]);
    expect(genresFromSubjects(['Mysterious'])).toEqual([]);
    expect(genresFromSubjects(['Fiction'])).toEqual([]);
  });

  it('prefers specific genres when a subject matches several rules', () => {
    expect(genresFromSubjects(['Dystopian science fiction'])).toEqual(['dystopia']);
    expect(genresFromSubjects(['True crime'])).toEqual(['true-crime']);
    expect(genresFromSubjects(['Crime thriller'])).toEqual(['thriller']);
    expect(genresFromSubjects(['Historical fiction'])).toEqual(['historical']);
  });

  it('maps the common English and Spanish variants', () => {
    expect(genresFromSubjects(['Historical'])).toEqual(['historical']);
    expect(genresFromSubjects(['Comedy'])).toEqual(['humor']);
    expect(genresFromSubjects(['Romantic'])).toEqual(['romance']);
    expect(genresFromSubjects(['Fantastic fiction'])).toEqual(['fantasy']);
    expect(genresFromSubjects(['Policial'])).toEqual(['mystery']);
    expect(genresFromSubjects(['Novela negra'])).toEqual(['mystery']);
    expect(genresFromSubjects(['Comic book'])).toEqual(['graphic-novel']);
    expect(genresFromSubjects(['Young adults'])).toEqual(['young-adult']);
    expect(genresFromSubjects(['Realismo maravilloso'])).toEqual(['magical-realism']);
  });

  it('splits combined subjects into separate genres', () => {
    expect(genresFromSubjects(['Historical fiction / Mystery'])).toEqual(['historical', 'mystery']);
    expect(genresFromSubjects(['Poetry -- Classics'])).toEqual(['poetry', 'classic']);
  });

  it('deduplicates matches and returns at most three genres', () => {
    expect(genresFromSubjects(['Classics', 'Classic literature'])).toEqual(['classic']);
    expect(
      genresFromSubjects([
        'Science fiction',
        'Dystopian',
        'Classics',
        'Adventure stories',
        'Fantasy',
      ]),
    ).toEqual(['science-fiction', 'dystopia', 'classic']);
  });

  it('prioritizes the most repeated genre when there are more than three', () => {
    expect(
      genresFromSubjects(['Mystery', 'Classics', 'Classic literature', 'Poetry', 'Fantasy']),
    ).toEqual(['classic', 'mystery', 'poetry']);
  });
});
