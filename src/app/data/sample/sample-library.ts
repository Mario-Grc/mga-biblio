import type { Book, LibraryExport, Loan, ReadingStatus, Shelf } from '../../core/models';
import {
  FAVORITES_SHELF_ID,
  LIBRARY_EXPORT_VERSION,
  createDefaultUserSettings,
  createFavoritesShelf,
} from '../../core/models';

const SAMPLE_DATE = '2024-01-05T10:00:00.000Z';
const CLASSICS = 'sample-shelf-classics';
const SUMMER = 'sample-shelf-summer';
const BOOK_CLUB = 'sample-shelf-book-club';
const SCIFI = 'sample-shelf-scifi';
const ESSAY = 'sample-shelf-essay';

const shelves: Shelf[] = [
  createFavoritesShelf(SAMPLE_DATE),
  {
    id: CLASSICS,
    kind: 'custom',
    name: 'Clásicos',
    color: 'brown',
    order: 1,
    createdAt: SAMPLE_DATE,
  },
  {
    id: SUMMER,
    kind: 'custom',
    name: 'Para el verano',
    color: 'orange',
    order: 2,
    createdAt: SAMPLE_DATE,
  },
  {
    id: BOOK_CLUB,
    kind: 'custom',
    name: 'Club de lectura',
    color: 'violet',
    order: 3,
    createdAt: SAMPLE_DATE,
  },
  {
    id: SCIFI,
    kind: 'custom',
    name: 'Ciencia ficción',
    color: 'blue',
    order: 4,
    createdAt: SAMPLE_DATE,
  },
  {
    id: ESSAY,
    kind: 'custom',
    name: 'Ensayo',
    color: 'teal',
    order: 5,
    createdAt: SAMPLE_DATE,
  },
];

function sampleBook(
  id: string,
  title: string,
  authors: string[],
  isbn13: string,
  readingStatus: ReadingStatus,
  shelfIds: string[],
  details: Partial<Book> = {},
): Book {
  const addedAt = details.addedAt ?? SAMPLE_DATE;
  const updatedAt = details.updatedAt ?? details.finishedAt ?? details.startedAt ?? addedAt;

  return {
    id,
    title,
    authors,
    isbn13,
    cover: {
      kind: 'remote',
      url: `https://covers.openlibrary.org/b/isbn/${isbn13}-L.jpg?default=false`,
    },
    ownership: 'owned',
    readingStatus,
    shelfIds,
    tags: [],
    genres: [],
    source: 'import',
    addedAt,
    updatedAt,
    language: 'es',
    ...details,
  };
}

const books: Book[] = [
  sampleBook(
    'sample-book-01',
    'Don Quijote de la Mancha',
    ['Miguel de Cervantes'],
    '9788467044812',
    'read',
    [CLASSICS, FAVORITES_SHELF_ID],
    {
      publisher: 'Austral',
      publishedYear: 1605,
      pages: 1568,
      format: 'hardcover',
      genres: ['classic'],
      rating: 5,
      finishedAt: '2024-12-30',
      location: 'Salón',
      synopsis:
        'Alonso Quijano, un hidalgo manchego enloquecido por los libros de caballerías, recorre España como caballero andante junto a su escudero Sancho Panza.',
      notes:
        'La segunda parte me pareció aún mejor que la primera. Sancho crece como personaje y el juego con los libros dentro del libro sigue funcionando.',
      price: 24.9,
    },
  ),
  sampleBook(
    'sample-book-02',
    'La sombra del viento',
    ['Carlos Ruiz Zafón'],
    '9788408163381',
    'read',
    [SUMMER, FAVORITES_SHELF_ID],
    {
      publisher: 'Planeta',
      publishedYear: 2001,
      pages: 576,
      format: 'paperback',
      genres: ['mystery', 'historical'],
      rating: 4,
      finishedAt: '2025-01-18',
      location: 'Salón',
      synopsis:
        'En la Barcelona de 1945, un niño descubre un libro maldito en el Cementerio de los Libros Olvidados y decide averiguar quién lo escribió.',
      notes:
        'Me enganchó la atmósfera de la Barcelona de posguerra. El misterio se estira más de la cuenta hacia el final.',
      price: 12.95,
    },
  ),
  sampleBook(
    'sample-book-03',
    'Los renglones torcidos de Dios',
    ['Torcuato Luca de Tena'],
    '9788408081357',
    'read',
    [SUMMER, FAVORITES_SHELF_ID],
    {
      publisher: 'Planeta',
      publishedYear: 2008,
      pages: 439,
      format: 'paperback',
      genres: ['mystery'],
      rating: 4,
      startedAt: '2026-01-08',
      finishedAt: '2026-04-18',
      location: 'Dormitorio',
      notes:
        'El internado psiquiátrico funciona como un laberinto. La protagonista duda de todo, y el lector con ella.',
      price: 10.95,
    },
  ),
  sampleBook(
    'sample-book-04',
    'Patria',
    ['Fernando Aramburu'],
    '9788490666128',
    'read',
    [BOOK_CLUB],
    {
      publisher: 'Tusquets',
      publishedYear: 2016,
      pages: 696,
      format: 'hardcover',
      genres: ['contemporary'],
      rating: 4,
      finishedAt: '2024-11-20',
      location: 'Salón',
    },
  ),
  sampleBook(
    'sample-book-05',
    'Cien años de soledad',
    ['Gabriel García Márquez'],
    '9788497592208',
    'read',
    [CLASSICS, FAVORITES_SHELF_ID],
    {
      publisher: 'Debolsillo',
      publishedYear: 1967,
      pages: 471,
      format: 'paperback',
      genres: ['magical-realism', 'classic'],
      rating: 5,
      finishedAt: '2024-09-15',
      location: 'Salón',
      synopsis:
        'La historia de la familia Buendía a lo largo de siete generaciones en el pueblo imaginario de Macondo.',
      price: 11.95,
    },
  ),
  sampleBook(
    'sample-book-06',
    'La casa de los espíritus',
    ['Isabel Allende'],
    '9788401371783',
    'pending',
    [BOOK_CLUB],
    {
      publisher: 'Plaza & Janés',
      publishedYear: 1982,
      pages: 380,
      format: 'paperback',
      genres: ['magical-realism'],
      location: 'Dormitorio',
    },
  ),
  sampleBook(
    'sample-book-07',
    'Reina roja',
    ['Juan Gómez-Jurado'],
    '9788466664417',
    'pending',
    [SUMMER],
    {
      publisher: 'Ediciones B',
      publishedYear: 2018,
      pages: 568,
      format: 'hardcover',
      genres: ['mystery'],
      location: 'Salón',
    },
  ),
  sampleBook(
    'sample-book-08',
    'Los detectives salvajes',
    ['Roberto Bolaño'],
    '9788433966636',
    'abandoned',
    [CLASSICS],
    {
      publisher: 'Anagrama',
      publishedYear: 1998,
      pages: 609,
      format: 'paperback',
      genres: ['contemporary'],
      startedAt: '2024-08-01',
      location: 'Estudio',
    },
  ),
  sampleBook(
    'sample-book-09',
    'La invención de Morel',
    ['Adolfo Bioy Casares'],
    '9788420638393',
    'pending',
    [SCIFI, SUMMER],
    {
      publisher: 'Alianza',
      publishedYear: 1940,
      pages: 130,
      format: 'paperback',
      genres: ['science-fiction'],
      location: 'Estudio',
    },
  ),
  sampleBook(
    'sample-book-10',
    'El infinito en un junco',
    ['Irene Vallejo'],
    '9788417860790',
    'reading',
    [ESSAY, FAVORITES_SHELF_ID],
    {
      publisher: 'Siruela',
      publishedYear: 2019,
      pages: 452,
      format: 'paperback',
      genres: ['essay'],
      progressPage: 180,
      startedAt: '2026-11-03',
      location: 'Estudio',
      synopsis:
        'Un recorrido personal por la historia del libro, desde los papiros y las bibliotecas de la Antigüedad hasta las librerías de hoy.',
      notes:
        'Lo leo a ratos, subrayando casi todo. El capítulo sobre la biblioteca de Alejandría es mi favorito.',
    },
  ),
  sampleBook(
    'sample-book-11',
    'Sapiens',
    ['Yuval Noah Harari'],
    '9788499926223',
    'reading',
    [ESSAY],
    {
      publisher: 'Debate',
      publishedYear: 2011,
      pages: 496,
      format: 'hardcover',
      genres: ['essay', 'history'],
      progressPage: 210,
      startedAt: '2026-10-19',
      location: 'Estudio',
    },
  ),
  sampleBook(
    'sample-book-12',
    '1984',
    ['George Orwell'],
    '9788499890944',
    'read',
    [CLASSICS, SCIFI],
    {
      publisher: 'Debolsillo',
      publishedYear: 1949,
      pages: 352,
      format: 'paperback',
      genres: ['science-fiction', 'dystopia', 'classic'],
      rating: 4,
      finishedAt: '2024-06-10',
      location: 'Salón',
      synopsis:
        'Winston Smith vive bajo la vigilancia de un Estado que controla el lenguaje, la memoria y hasta los pensamientos de sus ciudadanos.',
      price: 9.95,
    },
  ),
  sampleBook('sample-book-13', 'Rayuela', ['Julio Cortázar'], '9788432221552', 'pending', [], {
    ownership: 'wishlist',
    publisher: 'Seix Barral',
    publishedYear: 1984,
    pages: 633,
    format: 'paperback',
    genres: ['classic', 'contemporary'],
    synopsis:
      'Un escritor argentino y una mujer uruguaya se buscan entre París y Buenos Aires en una novela que se puede leer en orden o saltando por sus capítulos.',
    price: 21.9,
    addedAt: '2026-03-02T10:00:00.000Z',
  }),
  sampleBook('sample-book-14', 'Ficciones', ['Jorge Luis Borges'], '9788432204814', 'pending', [], {
    ownership: 'wishlist',
    publisher: 'Seix Barral',
    publishedYear: 1983,
    pages: 182,
    format: 'paperback',
    genres: ['short-stories', 'classic'],
    synopsis:
      'Relatos sobre laberintos, espejos, bibliotecas infinitas y libros imposibles que cambiaron la literatura del siglo XX.',
    price: 18.5,
    addedAt: '2026-03-12T10:00:00.000Z',
  }),
  sampleBook('sample-book-15', 'Tokio blues', ['Haruki Murakami'], '9788490667071', 'pending', [], {
    ownership: 'wishlist',
    publisher: 'Maxi-Tusquets',
    publishedYear: 2019,
    pages: 384,
    format: 'paperback',
    genres: ['contemporary', 'romance'],
    synopsis:
      'Watanabe recuerda su juventud en Tokio, la amistad con Kizuki y el vínculo con dos mujeres mientras intenta encontrar su lugar en el mundo.',
    price: 20.95,
    addedAt: '2026-03-21T10:00:00.000Z',
  }),
  sampleBook(
    'sample-book-16',
    'El nombre de la rosa',
    ['Umberto Eco'],
    '9788433212573',
    'reading',
    [],
    {
      ownership: 'borrowed',
      publisher: 'Debolsillo',
      publishedYear: 1980,
      pages: 672,
      format: 'paperback',
      genres: ['mystery', 'classic', 'history'],
      progressPage: 84,
      startedAt: '2026-11-20',
      synopsis:
        'Un fraile franciscano investiga una serie de crímenes en una abadía italiana del siglo XIV, entre manuscritos, herejías y bibliotecas prohibidas.',
      addedAt: '2026-11-19T10:00:00.000Z',
    },
  ),
];

const loans: Loan[] = [
  {
    id: 'sample-loan-01',
    bookId: 'sample-book-02',
    direction: 'lent',
    person: 'Marta',
    since: '2025-01-10',
    due: '2025-02-10',
  },
  {
    id: 'sample-loan-02',
    bookId: 'sample-book-16',
    direction: 'borrowed',
    person: 'Diego',
    since: '2026-11-19',
    due: '2026-12-20',
  },
  {
    id: 'sample-loan-03',
    bookId: 'sample-book-04',
    direction: 'lent',
    person: 'Lucía',
    since: '2024-11-01',
    returnedAt: '2024-12-01',
  },
];

export function createSampleLibrary(now = new Date()): LibraryExport {
  return {
    version: LIBRARY_EXPORT_VERSION,
    exportedAt: now.toISOString(),
    books: books.map((book) => ({
      ...book,
      authors: [...book.authors],
      shelfIds: [...book.shelfIds],
      tags: [...book.tags],
      genres: [...book.genres],
    })),
    shelves: shelves.map((shelf) => ({ ...shelf })),
    loans: loans.map((loan) => ({ ...loan })),
    settings: {
      ...createDefaultUserSettings(),
      // Matches the finished books below: 2024 met (4/4), 2025 missed by one (1/2),
      // 2026 in progress (1/4 so far).
      readingGoals: [
        { year: 2026, target: 4 },
        { year: 2025, target: 2 },
        { year: 2024, target: 4 },
      ],
    },
    covers: {},
  };
}
