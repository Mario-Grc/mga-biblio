import { createId } from '../library/id';
import { isBookComplete, mergeFinishedReadings } from '../library/book-actions';
import { normalizeGenres } from '../metadata/genres';
import {
  LIBRARY_EXPORT_VERSION,
  type Book,
  type FinishedReading,
  type LibraryExport,
  type Loan,
  type Shelf,
  type UserSettings,
} from '../models';
import { asBorrowedBook, asWishlistBook, parseIsbnFields } from './book-fields';
import type { CsvImportData, CsvRowError } from './csv-books';
import { createShelfResolver, type ShelfImportInput } from './import-shelves';
import type { ParsedLibrary } from './library-json';
import { uniqueStrings } from './values';

export type ImportConflictMode = 'skip' | 'combine' | 'replace';
export type ImportRowError = CsvRowError;

export interface ImportPreparation {
  kind: 'json' | 'csv';
  fileName: string;
  books: readonly Book[];
  shelves: readonly Shelf[];
  loans: readonly Loan[];
  covers: Record<string, string>;
  settings?: UserSettings;
  errors: readonly ImportRowError[];
  droppedBooks: number;
  unknownGenreRows: number;
}

export interface ImportPreview {
  totalBooks: number;
  newBooks: number;
  conflicts: number;
  errors: number;
  droppedBooks: number;
  unknownGenreRows: number;
  newShelves: number;
  loans: number;
  covers: number;
  restoresSettings: boolean;
}

export interface ImportSummary {
  added: number;
  updated: number;
  skipped: number;
}

export interface ImportCurrentData {
  books: readonly Book[];
  shelves: readonly Shelf[];
  loans: readonly Loan[];
  settings: UserSettings;
}

interface PlannedBook {
  written: Book;
  imported: Book;
  local?: Book;
}

interface PlannedBooks {
  planned: PlannedBook[];
  added: number;
  updated: number;
  skipped: number;
  conflicts: number;
  finalIdByImportedId: Map<string, string>;
  writtenIds: Set<string>;
}

export function detectImportKind(fileName: string, text: string): 'json' | 'csv' {
  const lower = fileName.toLowerCase();

  if (lower.endsWith('.json')) {
    return 'json';
  }

  if (lower.endsWith('.csv')) {
    return 'csv';
  }

  const content = text.startsWith('\uFEFF') ? text.slice(1) : text;
  return content.trimStart().startsWith('{') ? 'json' : 'csv';
}

export function prepareLibraryImport(
  parsed: ParsedLibrary,
  options: {
    fileName: string;
    existingShelves: readonly Shelf[];
    locale: string;
    now: string;
    createId?: () => string;
  },
): ImportPreparation {
  const resolver = createShelfResolver({
    existingShelves: options.existingShelves,
    locale: options.locale,
    now: options.now,
    createId: options.createId,
  });

  for (const shelf of parsed.shelves) {
    if (shelf.name) {
      const source: ShelfImportInput = {
        id: shelf.id,
        name: shelf.name,
        color: shelf.color,
        order: shelf.order,
        createdAt: shelf.createdAt,
      };

      resolver.resolveName(shelf.name, source);
    }
  }

  const books = parsed.books.map((book) => {
    if (book.ownership === 'wishlist') {
      return asWishlistBook(book);
    }

    if (book.ownership === 'borrowed') {
      return asBorrowedBook(book);
    }

    return {
      ...book,
      shelfIds: uniqueStrings(
        book.shelfIds
          .map((shelfId) => resolver.resolveId(shelfId))
          .filter((shelfId): shelfId is string => !!shelfId),
      ),
    };
  });

  return {
    kind: 'json',
    fileName: options.fileName,
    books,
    shelves: [...resolver.created],
    loans: parsed.loans,
    covers: parsed.covers,
    settings: parsed.settings,
    errors: [],
    droppedBooks: parsed.droppedBooks,
    unknownGenreRows: parsed.unknownGenreRows,
  };
}

export function prepareCsvImport(
  data: CsvImportData,
  options: { fileName: string },
): ImportPreparation {
  return {
    kind: 'csv',
    fileName: options.fileName,
    books: data.books,
    shelves: data.shelves,
    loans: [],
    covers: {},
    settings: undefined,
    errors: data.errors,
    droppedBooks: 0,
    unknownGenreRows: data.unknownGenreRows,
  };
}

/** Runs the planning steps shared by the preview and the final resolve. */
function planImport(
  preparation: ImportPreparation,
  current: Pick<ImportCurrentData, 'books' | 'loans'>,
  mode: ImportConflictMode,
  now: string,
  loanOptions?: { createId?: () => string },
): {
  plan: PlannedBooks;
  usedShelves: Set<string>;
  loans: Loan[];
  covers: Record<string, string>;
} {
  const plan = planBooks(preparation, current, mode, now);

  return {
    plan,
    usedShelves: shelvesUsedBy(preparation, plan.planned),
    loans: planLoans(preparation, current, plan, mode, loanOptions),
    covers: planCovers(preparation, plan, mode),
  };
}

export function previewImport(
  preparation: ImportPreparation,
  current: Pick<ImportCurrentData, 'books' | 'loans'>,
  mode: ImportConflictMode,
  options: { now: string },
): ImportPreview {
  const { plan, usedShelves, loans, covers } = planImport(preparation, current, mode, options.now);

  return {
    totalBooks: preparation.books.length + preparation.errors.length + preparation.droppedBooks,
    newBooks: plan.added,
    conflicts: plan.conflicts,
    errors: preparation.errors.length,
    droppedBooks: preparation.droppedBooks,
    unknownGenreRows: preparation.unknownGenreRows,
    newShelves: preparation.shelves.filter((shelf) => usedShelves.has(shelf.id)).length,
    loans: loans.length,
    covers: Object.keys(covers).length,
    restoresSettings: preparation.kind === 'json' && preparation.settings !== undefined,
  };
}

export function resolveImport(
  preparation: ImportPreparation,
  current: ImportCurrentData,
  mode: ImportConflictMode,
  options: { now: string; createId?: () => string },
): { data: LibraryExport; summary: ImportSummary } {
  const { plan, usedShelves, loans, covers } = planImport(
    preparation,
    current,
    mode,
    options.now,
    options,
  );
  const settings =
    preparation.kind === 'json' && preparation.settings ? preparation.settings : current.settings;

  return {
    data: {
      version: LIBRARY_EXPORT_VERSION,
      exportedAt: options.now,
      books: plan.planned.map(({ written }) => written),
      shelves: preparation.shelves.filter((shelf) => usedShelves.has(shelf.id)),
      loans,
      settings,
      covers,
    },
    summary: {
      added: plan.added,
      updated: plan.updated,
      skipped: plan.skipped,
    },
  };
}

/** The book's current dates as a finished reading, when they describe one. */
function currentFinished(book: Book): FinishedReading[] {
  return book.finishedAt ? [{ startedAt: book.startedAt, finishedAt: book.finishedAt }] : [];
}

export function combineBooks(local: Book, imported: Book, now: string): Book {
  const title = local.title.trim() ? local.title : imported.title;
  const authors = local.authors.length > 0 ? local.authors : imported.authors;
  const isbn = combineIsbn(local, imported);
  // Only owned books sit on shelves: wishlist and borrowed stay empty.
  const shelfIds =
    local.ownership === 'owned' ? uniqueStrings([...local.shelfIds, ...imported.shelfIds]) : [];
  const cover =
    local.cover.kind === 'custom'
      ? local.cover
      : imported.cover.kind === 'custom'
        ? imported.cover
        : local.cover.kind !== 'none'
          ? local.cover
          : imported.cover;
  const readingStatus = local.ownership === 'wishlist' ? 'pending' : local.readingStatus;
  const result: Book = {
    id: local.id,
    title,
    authors,
    isbn13: isbn.isbn13,
    isbn10: isbn.isbn10,
    publisher: local.publisher ?? imported.publisher,
    publishedYear: local.publishedYear ?? imported.publishedYear,
    pages: local.pages ?? imported.pages,
    language: local.language ?? imported.language,
    format: local.format ?? imported.format,
    genres: normalizeGenres([...local.genres, ...imported.genres]),
    synopsis: local.synopsis ?? imported.synopsis,
    cover,
    coverOriginal: local.coverOriginal ?? imported.coverOriginal,
    ownership: local.ownership,
    readingStatus,
    rating: local.rating,
    progressPage: local.ownership === 'wishlist' ? undefined : local.progressPage,
    startedAt: local.startedAt,
    finishedAt: local.finishedAt,
    // Finished readings union (SET-06): archived ones plus each side's current
    // finished reading; the derived list dedupes against the kept current dates.
    finishedReadings: mergeFinishedReadings(
      [...(local.finishedReadings ?? []), ...currentFinished(local)],
      [...(imported.finishedReadings ?? []), ...currentFinished(imported)],
    ),
    shelfIds,
    tags: uniqueStrings([...local.tags, ...imported.tags]),
    location: local.location ?? imported.location,
    notes: local.notes,
    price: local.price,
    review: undefined,
    source: local.source,
    addedAt: local.addedAt,
    updatedAt: now,
  };

  const normalized = normalizeByOwnership(result);

  if (!isBookComplete(normalized)) {
    normalized.review = local.review ?? 'incomplete';
  }

  return normalized;
}

function planBooks(
  preparation: ImportPreparation,
  current: Pick<ImportCurrentData, 'books' | 'loans'>,
  mode: ImportConflictMode,
  now: string,
): PlannedBooks {
  const localById = new Map(current.books.map((book) => [book.id, book]));
  const byIsbn = new Map<string, Book[]>();

  for (const book of current.books) {
    if (!book.isbn13) {
      continue;
    }

    const existing = byIsbn.get(book.isbn13);

    if (existing) {
      existing.push(book);
    } else {
      byIsbn.set(book.isbn13, [book]);
    }
  }

  const usedLocalIds = new Set<string>();
  const planned: PlannedBook[] = [];
  const finalIdByImportedId = new Map<string, string>();
  let added = 0;
  let updated = 0;
  let skipped = 0;
  let conflicts = 0;

  for (const imported of preparation.books) {
    const byId = localById.get(imported.id);
    let local = byId && !usedLocalIds.has(byId.id) ? byId : undefined;

    if (!local && imported.isbn13) {
      local = byIsbn.get(imported.isbn13)?.find((book) => !usedLocalIds.has(book.id));
    }

    if (!local) {
      const candidate = { ...imported, shelfIds: uniqueStrings(imported.shelfIds) };
      const written = normalizeByOwnership(candidate);
      planned.push({ written, imported });
      finalIdByImportedId.set(imported.id, written.id);
      added += 1;
      continue;
    }

    usedLocalIds.add(local.id);
    conflicts += 1;

    if (mode === 'skip') {
      skipped += 1;
      continue;
    }

    const written =
      mode === 'combine' ? combineBooks(local, imported, now) : replaceBook(local, imported);
    planned.push({ written, imported, local });
    finalIdByImportedId.set(imported.id, written.id);
    updated += 1;
  }

  return {
    planned,
    added,
    updated,
    skipped,
    conflicts,
    finalIdByImportedId,
    writtenIds: new Set(planned.map(({ written }) => written.id)),
  };
}

function replaceBook(local: Book, imported: Book): Book {
  const written: Book = {
    ...imported,
    id: local.id,
    addedAt: local.addedAt,
    review: imported.review ?? (isBookComplete(imported) ? undefined : 'incomplete'),
  };

  return normalizeByOwnership(written);
}

/** Wishlist and borrowed books never carry shelves (LOAN-07 for borrowed). */
function normalizeByOwnership(book: Book): Book {
  if (book.ownership === 'wishlist') {
    return asWishlistBook(book);
  }

  return book.ownership === 'borrowed' ? asBorrowedBook(book) : book;
}

function planCovers(
  preparation: ImportPreparation,
  plan: PlannedBooks,
  mode: ImportConflictMode,
): Record<string, string> {
  const covers: Record<string, string> = {};

  for (const { written, imported, local } of plan.planned) {
    if (written.cover.kind !== 'custom') {
      continue;
    }

    if (mode === 'combine' && local?.cover.kind === 'custom') {
      continue;
    }

    const dataUrl = preparation.covers[imported.id];

    if (dataUrl) {
      covers[written.id] = dataUrl;
    }
  }

  return covers;
}

function planLoans(
  preparation: ImportPreparation,
  current: Pick<ImportCurrentData, 'loans'>,
  plan: PlannedBooks,
  mode: ImportConflictMode,
  options?: { createId?: () => string },
): Loan[] {
  if (preparation.kind !== 'json' || mode !== 'replace') {
    return [];
  }

  const localIds = new Set(current.loans.map((loan) => loan.id));
  const usedIds = new Set(localIds);
  const localActiveLent = new Set(
    current.loans
      .filter((loan) => loan.direction === 'lent' && !loan.returnedAt)
      .map((loan) => loan.bookId),
  );
  const localActiveBorrowed = new Set(
    current.loans
      .filter((loan) => loan.direction === 'borrowed' && !loan.returnedAt)
      .map((loan) => loan.bookId),
  );
  const importedActive = new Set<string>();
  const seenFileIds = new Set<string>();
  const loans: Loan[] = [];
  const createLoanId = options?.createId ?? createId;

  for (const loan of preparation.loans) {
    const finalBookId = plan.finalIdByImportedId.get(loan.bookId);

    if (!finalBookId || !plan.writtenIds.has(finalBookId)) {
      continue;
    }

    const duplicateInFile = seenFileIds.has(loan.id);
    seenFileIds.add(loan.id);

    const isActive = !loan.returnedAt;

    if (
      isActive &&
      ((loan.direction === 'lent' && localActiveLent.has(finalBookId)) ||
        (loan.direction === 'borrowed' && localActiveBorrowed.has(finalBookId)) ||
        importedActive.has(finalBookId))
    ) {
      continue;
    }

    let id = loan.id;

    if (duplicateInFile) {
      id = uniqueLoanId(createLoanId, usedIds);
    } else if (localIds.has(id)) {
      continue;
    }

    if (usedIds.has(id)) {
      id = uniqueLoanId(createLoanId, usedIds);
    }

    const next: Loan = {
      id,
      bookId: finalBookId,
      direction: loan.direction,
      person: loan.person,
      since: loan.since,
      due: loan.due,
      returnedAt: loan.returnedAt,
      note: loan.note,
    };

    loans.push(next);
    usedIds.add(id);

    if (isActive) {
      importedActive.add(finalBookId);
    }
  }

  return loans;
}

function shelvesUsedBy(
  preparation: ImportPreparation,
  planned: readonly PlannedBook[],
): Set<string> {
  const known = new Set(preparation.shelves.map((shelf) => shelf.id));
  const used = new Set<string>();

  for (const { written } of planned) {
    for (const shelfId of written.shelfIds) {
      if (known.has(shelfId)) {
        used.add(shelfId);
      }
    }
  }

  return used;
}

function combineIsbn(local: Book, imported: Book): { isbn13?: string; isbn10?: string } {
  const localPair = parseIsbnFields(local.isbn13, local.isbn10);

  if (!localPair.isbn13 && !localPair.isbn10) {
    return { isbn13: imported.isbn13, isbn10: imported.isbn10 };
  }

  return {
    isbn13: localPair.isbn13 ?? imported.isbn13,
    isbn10: localPair.isbn10 ?? imported.isbn10,
  };
}

function uniqueLoanId(createLoanId: () => string, usedIds: ReadonlySet<string>): string {
  for (;;) {
    const id = createLoanId();

    if (!usedIds.has(id)) {
      return id;
    }
  }
}
