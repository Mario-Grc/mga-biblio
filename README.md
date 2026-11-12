# mgaBiblio

A personal library PWA. Scan a book's ISBN, fill in its details, and organize your shelves, reading progress, loans and stats. It works without an account, your data stays in the browser, and the interface is available in Spanish and English.

The project is still in development.

## Current state

The app works in local mode without an account.

- Welcome screen where you choose the language and start with a sample library or an empty one.
- Library with grid view, search, status tabs, filters, sorting and shelf view.
- Add books by ISBN or title, edit the fetched data before saving, or enter a book manually with your own cover.
- Duplicate warnings and books marked as incomplete when some data is missing.
- Metadata from Open Library and Google Books. You can enable or disable each source in Settings.
- Shelves.
- Light and dark theme.
- Text size setting.
- Data saved in IndexedDB, so it survives a reload.

## Planned features

- Barcode scanner for ISBNs, with a manual field as fallback.
- Book detail page and shelf management.
- Wishlist.
- Loans with return dates and overdue highlighting.
- Export and import of the library in JSON and CSV.
- Reading statistics.
- Optional account with Google or email and password, cloud sync, and migration from local mode.
- Installable PWA that works offline.

## Stack

The app is built with Angular 22 and TypeScript 6, using standalone components, signals, zoneless change detection and Signal Forms.

Translations use Transloco. Local data lives in IndexedDB through Dexie. Firebase and Firestore are planned for the account mode but are not integrated yet.

Tests use Vitest and formatting uses Prettier.

All data access goes through a `LibraryRepository` interface, so local mode and account mode can be swapped without changing the components.

## Running the project

You need Node.js 26 or newer (tested with 26.13) and npm.

```bash
npm install
ng serve
ng build
ng test
npm run design-check
```

If `ng` is not available in your terminal, add `npx` in front of those commands. `design-check` is not an Angular CLI command, so it always runs through npm.

Open the app and choose "Try without an account" on the welcome screen. You do not need an account or any credentials.