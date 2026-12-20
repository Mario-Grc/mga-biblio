<img src="public/favicon.svg" alt="mgaBiblio logo" width="100">

# mgaBiblio

[English](README.md) / [Español](README.es.md)

A PWA for cataloguing my own books, and one of the projects where I experiment with LLMs and programming agents. Scan an ISBN and the app looks the book up. It works without an account, in Spanish and English, and your books never leave the browser.

[Link to the website](https://mga-biblio.web.app)

## Screenshots

<img src="assets/biblioteca-pc.png" alt="Main screen of the app on a PC" width="800px">

<div style="display: flex; gap: 1rem; flex-wrap: wrap; width: 800px;">
  <img src="assets/biblioteca-movil.png" alt="Main screen of the app on a phone" style="flex: 1; min-width: 0;">
  <img src="assets/busqueda-movil.png" alt="Search view on a phone" style="flex: 1; min-width: 0;">
</div>

## What it does

- Scan the barcode, search by title or author, or enter a book by hand with your own cover. Open Library is on by default, Google Books is off, and either can be turned off in Settings.
- Library with search, filters, sorting, shelf views and a mosaic view sized by page count.
- Book pages with rating, notes, shelves, favourites, cover swapping and lending.
- Wishlist pages too, with prices and a total for whatever you have entered.
- Loans with active and finished ones kept apart, plus a mark in the menu when something is overdue.
- Export and import in JSON and CSV. Local data can be wiped from Settings, your preferences stay put.
- Installable and usable offline. Runs from IndexedDB, so a reload loses nothing.

## Still to come

Statistics are not built yet, the menu entry leads to a placeholder. Continuous scanning and loan reminders are planned after that. Account mode with Firestore sync is last on purpose, since the local app should not need a server for anything.

## Built with

Angular 22 and TypeScript 6. Signals, standalone components, Signal Forms, no zone.js. SCSS over CSS variables, Phosphor icons copied locally, fonts self-hosted, Transloco for translations, Dexie for IndexedDB, Vitest for tests. Screens talk to a `LibraryRepository` interface in `core/`, so nothing in the UI knows about Dexie or, later, Firebase.

## Run it

Node 26 or newer, tested with 26.13.

```bash
npm install
npm start
npm run build
npm test
npm run design-check
```

Open `http://localhost:4200` and choose "Try without an account". The scanner needs localhost or HTTPS, since browsers will not hand over the camera over plain HTTP on a LAN address.
