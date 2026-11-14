<img src="public/favicon.svg" alt="mgaBiblio logo" width="100">

# mgaBiblio

A personal library PWA and an experimentation project for exploring different LLMs, AI-powered development tools, and agent-based programming workflows. Scan a book's ISBN, fill in its details, and organize your shelves, reading progress, loans and stats. It works without an account, your data stays in the browser. The interface is available in Spanish and English.

The project is still in development.

## Screenshots
<img src="assets/biblioteca-pc.png" alt="Main screen of the app on a PC" width="800">

<div style="display: flex; gap: 1rem; flex-wrap: wrap;">
  <img src="assets/biblioteca-movil.png" alt="Main screen of the app on a phone" width="350">
  <img src="assets/busqueda-movil.png" alt="Search view on a phone" width="350">
</div>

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

- Barcode scanner for ISBNs.
- Book detail page and shelf management.
- Wishlist.
- Loans with return dates.
- Export and import of the library in JSON and CSV.
- Reading statistics.
- Optional account, cloud sync, and migration from local mode.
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