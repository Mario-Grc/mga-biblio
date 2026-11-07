import type { Book } from './book';
import type { Loan } from './loan';
import type { Shelf } from './shelf';
import type { UserSettings } from './user-settings';

export const LIBRARY_EXPORT_VERSION = 1;

export interface LibraryExport {
  version: number;
  exportedAt: string;
  books: Book[];
  shelves: Shelf[];
  loans: Loan[];
  settings: UserSettings;
  covers: Record<string, string>;
}
