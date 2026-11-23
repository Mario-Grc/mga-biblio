/**
 * Predefined genres, shared by the form, the library filter and the sources.
 * Order is for code readability only: the UI sorts translated labels.
 */
export const GENRE_KEYS = [
  'classic',
  'contemporary',
  'fantasy',
  'science-fiction',
  'dystopia',
  'mystery',
  'thriller',
  'horror',
  'romance',
  'adventure',
  'historical',
  'magical-realism',
  'humor',
  'short-stories',
  'poetry',
  'graphic-novel',
  'manga',
  'young-adult',
  'children',
  'essay',
  'autobiography',
  'biography',
  'history',
  'philosophy',
  'popular-science',
  'self-help',
  'true-crime',
] as const;

export type GenreKey = (typeof GENRE_KEYS)[number];

interface GenreRule {
  readonly genre: GenreKey;
  readonly phrases: readonly string[];
}

/**
 * Rules are ordered by collision priority: the first matching rule wins for a
 * segment. Specific genres come before the broad ones they overlap with
 * (dystopia before science fiction, true crime before mystery).
 * Phrases are already normalized (lowercase, no accents, no apostrophes).
 */
const GENRE_RULES: readonly GenreRule[] = [
  {
    genre: 'true-crime',
    phrases: ['true crime', 'crimen real', 'crimenes reales'],
  },
  {
    genre: 'dystopia',
    phrases: ['dystopia', 'dystopian', 'distopia', 'distopico', 'distopica'],
  },
  {
    genre: 'science-fiction',
    phrases: ['science fiction', 'sci fi', 'ciencia ficcion', 'ficcion cientifica'],
  },
  {
    genre: 'magical-realism',
    phrases: ['magical realism', 'realismo magico', 'realismo maravilloso'],
  },
  {
    genre: 'graphic-novel',
    phrases: [
      'graphic novel',
      'graphic novels',
      'novela grafica',
      'comics',
      'comic book',
      'comic books',
    ],
  },
  {
    genre: 'manga',
    phrases: ['manga'],
  },
  {
    genre: 'young-adult',
    phrases: [
      'young adult',
      'young adults',
      'young adult fiction',
      'teen fiction',
      'ficcion juvenil',
      'juvenil',
    ],
  },
  {
    genre: 'children',
    phrases: [
      'children',
      'childrens',
      'childrens fiction',
      'childrens literature',
      'juvenile',
      'juvenile fiction',
      'juvenile literature',
      'picture books',
      'infantil',
      'literatura infantil',
      'cuentos infantiles',
    ],
  },
  {
    genre: 'historical',
    phrases: [
      'historical fiction',
      'historical novel',
      'novela historica',
      'ficcion historica',
      'historical',
      'historic',
      'historica',
      'historico',
    ],
  },
  {
    genre: 'history',
    phrases: ['history', 'historia'],
  },
  {
    genre: 'thriller',
    phrases: [
      'thriller',
      'thrillers',
      'suspense',
      'espionage',
      'spy',
      'intriga',
      'espionaje',
      'crime thriller',
    ],
  },
  {
    genre: 'mystery',
    phrases: [
      'mystery',
      'mysteries',
      'detective',
      'crime fiction',
      'crime',
      'novela negra',
      'policiaca',
      'policiaco',
      'policiacas',
      'policiacos',
      'policial',
      'misterio',
      'misterios',
    ],
  },
  {
    genre: 'horror',
    phrases: ['horror', 'terror', 'ghost stories', 'gothic', 'gotico', 'gotica'],
  },
  {
    genre: 'fantasy',
    phrases: [
      'fantasy',
      'fantastic fiction',
      'fantasia',
      'fantasias',
      'fantastic',
      'fantastica',
      'fantastico',
    ],
  },
  {
    genre: 'romance',
    phrases: [
      'romance',
      'romances',
      'love stories',
      'novela romantica',
      'romantic',
      'romantica',
      'romantico',
    ],
  },
  {
    genre: 'adventure',
    phrases: ['adventure', 'adventures', 'adventure stories', 'aventura', 'aventuras'],
  },
  {
    genre: 'humor',
    phrases: [
      'humor',
      'humour',
      'humorous',
      'comic fiction',
      'comedia',
      'comedies',
      'comedy',
      'comica',
      'comico',
    ],
  },
  {
    genre: 'short-stories',
    phrases: ['short stories', 'short story', 'relatos', 'relato corto', 'cuentos', 'cuento'],
  },
  {
    genre: 'poetry',
    phrases: ['poetry', 'poems', 'poem', 'poesia', 'poemas', 'poema'],
  },
  {
    genre: 'essay',
    phrases: ['essay', 'essays', 'ensayo', 'ensayos'],
  },
  {
    genre: 'biography',
    phrases: [
      'biography',
      'biographies',
      'biografia',
      'biografias',
      'biography autobiography',
      'biography and autobiography',
    ],
  },
  {
    genre: 'autobiography',
    phrases: [
      'autobiography',
      'autobiographies',
      'memoir',
      'memoirs',
      'autobiografia',
      'autobiografias',
      'memorias',
    ],
  },
  {
    genre: 'philosophy',
    phrases: ['philosophy', 'filosofia', 'filosofias'],
  },
  {
    genre: 'popular-science',
    phrases: ['popular science', 'divulgacion cientifica'],
  },
  {
    genre: 'self-help',
    phrases: [
      'self help',
      'self improvement',
      'autoayuda',
      'superacion personal',
      'desarrollo personal',
    ],
  },
  {
    genre: 'classic',
    phrases: [
      'classic',
      'classics',
      'classic literature',
      'clasico',
      'clasicos',
      'clasica',
      'clasicas',
    ],
  },
  {
    genre: 'contemporary',
    phrases: [
      'contemporary fiction',
      'contemporary',
      'ficcion contemporanea',
      'contemporaneo',
      'contemporanea',
    ],
  },
];

interface GenreMatch {
  readonly genre: GenreKey;
  exact: boolean;
  support: number;
  readonly firstIndex: number;
}

export function isGenreKey(value: unknown): value is GenreKey {
  return typeof value === 'string' && (GENRE_KEYS as readonly string[]).includes(value);
}

/**
 * The only sanitizer for genre data coming from outside the app: storage,
 * imports and source suggestions. Unknown keys and duplicates are dropped.
 */
export function normalizeGenres(value: unknown): GenreKey[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const genres: GenreKey[] = [];

  for (const entry of value as readonly unknown[]) {
    if (isGenreKey(entry) && !genres.includes(entry)) {
      genres.push(entry);
    }
  }

  return genres;
}

/**
 * Suggests up to three genres from the free-text subjects returned by book
 * sources. Matching is by whole word or phrase, never by substring.
 */
export function genresFromSubjects(subjects: readonly string[]): GenreKey[] {
  const matches = new Map<GenreKey, GenreMatch>();
  let index = 0;

  for (const subject of subjects) {
    for (const segment of subject.split(/\s*(?:\/|--|;)\s*/)) {
      const normalized = normalizeSubject(segment);
      const match = normalized ? matchGenre(normalized) : undefined;

      if (match) {
        const existing = matches.get(match.genre);

        if (existing) {
          existing.support += 1;
          existing.exact = existing.exact || match.exact;
        } else {
          matches.set(match.genre, {
            ...match,
            support: 1,
            firstIndex: index,
          });
        }
      }

      index += 1;
    }
  }

  return [...matches.values()]
    .sort((a, b) => {
      if (a.exact !== b.exact) {
        return a.exact ? -1 : 1;
      }

      if (a.support !== b.support) {
        return b.support - a.support;
      }

      if (a.firstIndex !== b.firstIndex) {
        return a.firstIndex - b.firstIndex;
      }

      return GENRE_KEYS.indexOf(a.genre) - GENRE_KEYS.indexOf(b.genre);
    })
    .slice(0, 3)
    .map((match) => match.genre);
}

function normalizeSubject(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['\u2019]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function matchGenre(segment: string): { genre: GenreKey; exact: boolean } | undefined {
  const padded = ` ${segment} `;

  for (const rule of GENRE_RULES) {
    const exact = rule.phrases.includes(segment);
    const containsPhrase = rule.phrases.some((phrase) => padded.includes(` ${phrase} `));

    if (exact || containsPhrase) {
      return { genre: rule.genre, exact };
    }
  }

  return undefined;
}
