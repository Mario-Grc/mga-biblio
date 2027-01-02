import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { createSampleLibrary } from '../../data/sample/sample-library';
import { CoverImageService } from '../../core/covers/cover-image.service';
import { localToday } from '../../core/library/book-actions';
import type { BookMetadata, MetadataProvider } from '../../core/metadata/metadata';
import { METADATA_PROVIDERS } from '../../core/metadata/metadata.providers';
import type { Book } from '../../core/models';
import { FAVORITES_SHELF_ID } from '../../core/models';
import type { Loan } from '../../core/models';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { FakeLibraryRepository } from '../../testing/fake-library.repository';
import en from '../../../assets/i18n/en.json';
import es from '../../../assets/i18n/es.json';
import { BookDetail } from './book-detail';

describe('BookDetail', () => {
  let repository: FakeLibraryRepository;
  let metadataProviders: MetadataProvider[];

  const sample = createSampleLibrary(new Date('2026-01-01T00:00:00.000Z'));

  function setLookup(handler: (isbn: string) => Promise<BookMetadata | null>): void {
    metadataProviders.length = 0;
    metadataProviders.push({
      id: 'openLibrary',
      labelKey: 'settings.sources.openLibrary',
      descriptionKey: 'settings.sources.openLibraryDescription',
      proprietary: false,
      lookupByIsbn: vi.fn(handler),
      search: async () => [],
      lookupCoversByIsbn: async () => [],
    });
  }

  function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((res) => {
      resolve = res;
    });
    return { promise, resolve };
  }

  function lookupMetadata(overrides: Partial<BookMetadata> = {}): BookMetadata {
    return {
      title: 'Cien años de soledad',
      authors: ['Gabriel García Márquez'],
      isbn13: '9788497592208',
      publisher: 'Sudamericana',
      publishedYear: 1967,
      pages: 471,
      language: 'es',
      format: 'paperback',
      synopsis: 'La historia de la familia Buendía.',
      coverUrl: 'https://covers.example/cien.jpg',
      subjects: ['Magical realism'],
      ...overrides,
    };
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        BookDetail,
        TranslocoTestingModule.forRoot({
          langs: { es, en },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'es' },
        }),
      ],
      providers: [
        provideRouter(
          [
            { path: 'book/:id', component: BookDetail },
            { path: 'edit/:id', outlet: 'modal', children: [] },
          ],
          withComponentInputBinding(),
        ),
        { provide: LibraryRepository, useClass: FakeLibraryRepository },
        { provide: METADATA_PROVIDERS, useValue: (metadataProviders = []) },
        {
          provide: CoverImageService,
          useValue: { prepareCover: async () => new Blob(['cover'], { type: 'image/jpeg' }) },
        },
      ],
    }).compileComponents();

    repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  function setBook(book: Book, shelves = sample.shelves): void {
    repository.books.set([book]);
    repository.shelves.set(shelves);
  }

  function create(id = sample.books[0].id): ComponentFixture<BookDetail> {
    const fixture = TestBed.createComponent(BookDetail);
    fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
    return fixture;
  }

  function element(fixture: ComponentFixture<BookDetail>): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function currentBook(fixture: ComponentFixture<BookDetail>): Book {
    fixture.detectChanges();
    return repository.books()[0];
  }

  async function settle(fixture: ComponentFixture<BookDetail>): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('renders the title, authors and shelf links with their color dot', () => {
    const book = { ...sample.books[0], cover: { kind: 'none' as const } };
    setBook(book);
    const fixture = create(book.id);

    const root = element(fixture);
    expect(root.querySelector('.book-detail__title')!.textContent).toContain(book.title);
    expect(root.querySelector('.book-detail__authors')!.textContent).toContain(
      book.authors.join(', '),
    );

    const shelves = root.querySelectorAll<HTMLAnchorElement>('.book-detail__shelf');
    expect(shelves.length).toBe(book.shelfIds.length);
    expect(shelves[0].getAttribute('href')).toContain('/shelf/');
    expect(root.querySelectorAll('.book-detail__shelf-color').length).toBe(book.shelfIds.length);
  });

  it('shows the details with a year without thousands separator and hides empty fields', () => {
    const book = { ...sample.books[0], cover: { kind: 'none' as const } };
    setBook(book);
    const fixture = create(book.id);

    const facts = element(fixture).querySelectorAll('.book-detail__fact');
    const labels = [...facts].map((fact) => fact.querySelector('dt')!.textContent);
    const values = [...facts].map((fact) => fact.querySelector('dd')!.textContent);

    expect(labels).toContain('Año');
    expect(values).toContain('1605');
    expect(labels).toContain('Precio');
    expect(values.some((value) => value?.includes('€'))).toBe(true);

    const bare: Book = {
      ...book,
      publisher: undefined,
      publishedYear: undefined,
      pages: undefined,
      language: undefined,
      format: undefined,
      isbn13: undefined,
      isbn10: undefined,
      genres: [],
      price: undefined,
      synopsis: undefined,
      location: undefined,
      notes: undefined,
      shelfIds: [],
    };
    setBook(bare);
    const bareFixture = create(bare.id);

    expect(element(bareFixture).querySelector('.book-detail__facts')).toBeNull();
    expect(element(bareFixture).querySelector('.book-detail__synopsis')).toBeNull();
    expect(element(bareFixture).querySelector('.book-detail__location')).toBeNull();
    expect(element(bareFixture).querySelector('.book-detail__note-empty')).not.toBeNull();
  });

  it('updates the reading status and fills the dates only when they are missing', () => {
    const book = { ...sample.books[5], cover: { kind: 'none' as const } };
    setBook(book);
    const fixture = create(book.id);
    const select = element(fixture).querySelector('select') as HTMLSelectElement;

    select.value = 'reading';
    select.dispatchEvent(new Event('change'));

    const reading = currentBook(fixture);
    expect(reading.readingStatus).toBe('reading');
    expect(reading.startedAt).toBe(localToday());

    select.value = 'read';
    select.dispatchEvent(new Event('change'));

    const read = currentBook(fixture);
    expect(read.readingStatus).toBe('read');
    expect(read.finishedAt).toBe(localToday());

    const dated = {
      ...book,
      readingStatus: 'read' as const,
      startedAt: '2024-01-01',
      finishedAt: '2024-02-01',
    };
    setBook(dated);
    const datedFixture = create(book.id);
    const datedSelect = element(datedFixture).querySelector('select') as HTMLSelectElement;

    datedSelect.value = 'reading';
    datedSelect.dispatchEvent(new Event('change'));
    datedFixture.detectChanges();

    // Starting again asks first (BOOK-21): nothing changes until confirmed.
    expect(currentBook(datedFixture).readingStatus).toBe('read');

    datedFixture.componentInstance.confirmAction();
    const updated = currentBook(datedFixture);
    expect(updated.readingStatus).toBe('reading');
    expect(updated.startedAt).toBe(localToday());
    expect(updated.finishedAt).toBeUndefined();
    expect(updated.finishedReadings).toEqual([
      { startedAt: '2024-01-01', finishedAt: '2024-02-01' },
    ]);
  });

  it('edits and clears reading dates', () => {
    const book = { ...sample.books[0], cover: { kind: 'none' as const } };
    setBook(book);
    const fixture = create(book.id);
    const date = () => element(fixture).querySelectorAll<HTMLInputElement>('input[type="date"]')[1];

    date().value = '2024-12-31';
    date().dispatchEvent(new Event('change'));
    expect(currentBook(fixture).finishedAt).toBe('2024-12-31');

    date().value = '';
    date().dispatchEvent(new Event('change'));
    expect(currentBook(fixture).finishedAt).toBeUndefined();
  });

  it('sets a rating and clears it when the same star is pressed again', () => {
    const book = { ...sample.books[0], cover: { kind: 'none' as const } };
    setBook(book);
    const fixture = create(book.id);
    const stars = () => element(fixture).querySelectorAll<HTMLButtonElement>('.stars__button');

    stars()[2].click();
    expect(currentBook(fixture).rating).toBe(3);

    stars()[2].click();
    expect(currentBook(fixture).rating).toBeUndefined();
  });

  it('toggles the favorite shelf with the heart button', () => {
    const book = {
      ...sample.books[0],
      shelfIds: [],
      cover: { kind: 'none' as const },
    };
    setBook(book);
    const fixture = create(book.id);
    const heart = () =>
      element(fixture).querySelector<HTMLButtonElement>('.book-detail__favorite')!;

    expect(heart().getAttribute('aria-pressed')).toBe('false');

    heart().click();
    expect(currentBook(fixture).shelfIds).toContain(FAVORITES_SHELF_ID);
    expect(heart().getAttribute('aria-pressed')).toBe('true');

    heart().click();
    expect(currentBook(fixture).shelfIds).not.toContain(FAVORITES_SHELF_ID);
    expect(heart().getAttribute('aria-pressed')).toBe('false');
  });

  it('adds and removes a shelf from the picker', () => {
    const book = {
      ...sample.books[0],
      shelfIds: [],
      cover: { kind: 'none' as const },
    };
    setBook(book);
    const fixture = create(book.id);
    const input = () =>
      element(fixture).querySelectorAll<HTMLInputElement>('app-shelf-picker input')[1];

    input().click();
    expect(currentBook(fixture).shelfIds).toEqual([sample.shelves[1].id]);

    input().click();
    expect(currentBook(fixture).shelfIds).toEqual([]);
  });

  it('saves a trimmed note and announces it', async () => {
    const book = { ...sample.books[0], notes: undefined, cover: { kind: 'none' as const } };
    setBook(book);
    const fixture = create(book.id);

    element(fixture).querySelector<HTMLButtonElement>('.book-detail__note-empty')!.click();
    fixture.detectChanges();

    const textarea = element(fixture).querySelector('textarea')!;
    textarea.value = '  Primera impresión  ';
    textarea.dispatchEvent(new Event('input'));

    element(fixture)
      .querySelector<HTMLButtonElement>('.book-detail__note-actions .button')!
      .click();
    await settle(fixture);

    expect(currentBook(fixture).notes).toBe('Primera impresión');
    expect(element(fixture).querySelector('.book-detail__note-text')!.textContent).toContain(
      'Primera impresión',
    );
    const announcement = Array.from(element(fixture).querySelectorAll('[role="status"]')).find(
      (region) => region.textContent?.includes('Nota guardada'),
    );
    expect(announcement).not.toBeUndefined();
  });

  it('does not save a note when cancelling', () => {
    const book = { ...sample.books[0], notes: 'Original', cover: { kind: 'none' as const } };
    setBook(book);
    const fixture = create(book.id);

    element(fixture).querySelector<HTMLButtonElement>('.book-detail__notes-head button')!.click();
    fixture.detectChanges();

    const textarea = element(fixture).querySelector('textarea')!;
    textarea.value = 'Borrador';
    textarea.dispatchEvent(new Event('input'));

    element(fixture)
      .querySelectorAll<HTMLButtonElement>('.book-detail__note-actions .button')[1]
      .click();
    fixture.detectChanges();

    expect(repository.books()[0].notes).toBe('Original');
    expect(element(fixture).querySelector('.book-detail__note-text')!.textContent).toContain(
      'Original',
    );
  });

  it('removes the note when saving an empty draft', async () => {
    const book = { ...sample.books[0], notes: 'Original', cover: { kind: 'none' as const } };
    setBook(book);
    const fixture = create(book.id);

    element(fixture).querySelector<HTMLButtonElement>('.book-detail__notes-head button')!.click();
    fixture.detectChanges();

    const textarea = element(fixture).querySelector('textarea')!;
    textarea.value = '   ';
    textarea.dispatchEvent(new Event('input'));

    element(fixture)
      .querySelector<HTMLButtonElement>('.book-detail__note-actions .button')!
      .click();
    await settle(fixture);

    expect(currentBook(fixture).notes).toBeUndefined();
    expect(element(fixture).querySelector('.book-detail__note-empty')).not.toBeNull();
  });

  it('shows the edit, lookup, cover and loan actions for an owned book and opens the loan form', () => {
    const book = { ...sample.books[0], cover: { kind: 'none' as const } };
    setBook(book);
    const fixture = create(book.id);

    const root = element(fixture);
    expect(root.querySelector('.button-row a')!.getAttribute('href')).toContain('edit');

    const panel = root.querySelector('.book-detail__actions-panel')!;
    const summary = root.querySelector('.book-detail__actions-summary')!;
    expect(summary.textContent).toContain('Más');
    expect(summary.getAttribute('aria-label')).toBe('Más acciones');
    expect(panel.textContent).toContain('Buscar datos');
    expect(panel.textContent).toContain('Subir portada');
    expect(panel.textContent).toContain('Elegir otra portada');
    expect(panel.textContent).not.toContain('Prestar');

    fixture.componentInstance.openLoan();
    fixture.detectChanges();

    expect(root.querySelector('app-loan-dialog input[type="text"]')).not.toBeNull();
    expect(root.querySelector('app-loan-dialog form')).not.toBeNull();

    // The lend button keeps its full accessible name despite the short label.
    const lend = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => button.textContent?.trim() === 'Prestar',
    )!;
    expect(lend.getAttribute('aria-label')).toContain('Prestar este libro');

    // Choosing a menu item closes the menu and returns focus to the summary.
    const menu = root.querySelector<HTMLDetailsElement>('.book-detail__actions-menu')!;
    menu.open = true;
    const item = Array.from(panel.querySelectorAll<HTMLButtonElement>('button')).find((button) =>
      button.textContent?.includes('Subir portada'),
    )!;
    item.focus();
    item.click();
    fixture.detectChanges();

    expect(menu.open).toBe(false);
    expect(document.activeElement).toBe(root.querySelector('.book-detail__actions-summary'));
  });

  it('keeps the book page behind the edit dialog', async () => {
    const book = { ...sample.books[0], cover: { kind: 'none' as const } };
    setBook(book);

    const harness = await RouterTestingHarness.create(`/book/${book.id}`);
    const router = TestBed.inject(Router);
    harness.routeNativeElement!.querySelector<HTMLAnchorElement>('.button-row a')!.click();
    await harness.fixture.whenStable();

    expect(router.url).toBe(`/book/${book.id}(modal:edit/${book.id})`);
  });

  it('lends a book from the detail page', async () => {
    const book = { ...sample.books[0], cover: { kind: 'none' as const } };
    setBook(book);
    const fixture = create(book.id);

    fixture.componentInstance.openLoan();
    fixture.detectChanges();

    const input = element(fixture).querySelector<HTMLInputElement>(
      'app-loan-dialog input[type="text"]',
    )!;
    input.value = '  Marta  ';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    element(fixture)
      .querySelector<HTMLFormElement>('app-loan-dialog form')!
      .dispatchEvent(new Event('submit'));
    await settle(fixture);

    expect(repository.loans()).toHaveLength(1);
    expect(repository.loans()[0]).toMatchObject({
      bookId: book.id,
      direction: 'lent',
      person: 'Marta',
      since: localToday(),
    });
    expect(element(fixture).querySelector('.notice--row')).not.toBeNull();
  });

  it('hides the loan action for wishlist books and for books that are already lent', () => {
    const wishlist = {
      ...sample.books[0],
      ownership: 'wishlist' as const,
      cover: { kind: 'none' as const },
    };
    setBook(wishlist);
    const wishlistFixture = create(wishlist.id);

    expect(element(wishlistFixture).querySelector('.button-row .button--primary')).toBeNull();

    const owned = { ...sample.books[0], cover: { kind: 'none' as const } };
    setBook(owned);
    repository.loans.set([
      {
        id: 'loan-1',
        bookId: owned.id,
        direction: 'lent',
        person: 'Marta',
        since: '2026-01-10',
      },
    ]);
    const lentFixture = create(owned.id);

    expect(element(lentFixture).querySelector('.button-row .button--primary')).toBeNull();
    expect(element(lentFixture).querySelector('.notice--row')).not.toBeNull();
  });

  it('shows who has the book and marks the loan as returned', async () => {
    const book = { ...sample.books[0], cover: { kind: 'none' as const } };
    const loan: Loan = {
      id: 'loan-1',
      bookId: book.id,
      direction: 'lent',
      person: 'Marta',
      since: '2026-01-10',
      due: '2026-02-10',
    };
    setBook(book);
    repository.loans.set([loan]);
    const fixture = create(book.id);

    expect(element(fixture).querySelector('#book-loan-title')!.textContent).toContain('Marta');
    expect(element(fixture).querySelector('.notice__text')!.textContent).toContain('2026');

    await fixture.componentInstance.returnLoan(loan);
    await settle(fixture);

    expect(repository.loans()[0].returnedAt).toBe(localToday());
    expect(element(fixture).querySelector('.notice--row')).toBeNull();
  });

  it('shows who lent the book to us and marks it as returned', async () => {
    const book = {
      ...sample.books[0],
      ownership: 'borrowed' as const,
      cover: { kind: 'none' as const },
    };
    const loan: Loan = {
      id: 'loan-2',
      bookId: book.id,
      direction: 'borrowed',
      person: 'Diego',
      since: '2026-01-10',
      due: '2026-02-10',
    };
    setBook(book);
    repository.loans.set([loan]);
    const fixture = create(book.id);
    const root = element(fixture);

    expect(root.querySelector('#book-borrowed-title')!.textContent).toContain('Diego');
    // A borrowed book has no shelves, no favourite and cannot be lent.
    expect(root.querySelector('.book-detail__shelves-controls')).toBeNull();
    expect(root.querySelector('.button-row .button--primary')).toBeNull();

    await fixture.componentInstance.returnLoan(loan);
    await settle(fixture);

    expect(repository.loans()[0].returnedAt).toBe(localToday());
    expect(root.querySelector('#book-borrowed-title')).toBeNull();
  });

  it('restores the original cover of a book with a custom one', async () => {
    const original = { kind: 'remote' as const, url: 'https://example.com/original.jpg' };
    const book = {
      ...sample.books[0],
      cover: { kind: 'custom' as const },
      coverOriginal: original,
    };
    setBook(book);
    const fixture = create(book.id);
    const restore = Array.from(
      element(fixture).querySelectorAll<HTMLButtonElement>('.button-row button'),
    ).find((button) => button.textContent?.trim() === 'Recuperar la portada original')!;

    restore.click();
    await settle(fixture);

    expect(repository.books()[0].cover).toEqual(original);
    expect(repository.books()[0].coverOriginal).toBeUndefined();

    const labels = [
      ...element(fixture).querySelectorAll<HTMLButtonElement>('.button-row button'),
    ].map((button) => button.textContent);

    expect(labels).not.toContain('Recuperar la portada original');
  });

  it('shows the progress card only while reading', () => {
    const reading = {
      ...sample.books[0],
      readingStatus: 'reading' as const,
      progressPage: 120,
      pages: 320,
      startedAt: '2026-01-01',
      cover: { kind: 'none' as const },
    };
    setBook(reading);
    const fixture = create(reading.id);

    const root = element(fixture);
    const card = root.querySelector('.book-detail__progress');

    expect(card).not.toBeNull();
    expect(card!.textContent).toContain('Vas por la página 120 de 320');
    expect(card!.textContent).toContain('38');
    expect(card!.textContent).toContain('Empezaste el');
    expect(root.querySelector('[role="progressbar"]')).not.toBeNull();

    const pending = { ...reading, readingStatus: 'pending' as const };
    setBook(pending);
    fixture.detectChanges();

    expect(element(fixture).querySelector('.book-detail__progress')).toBeNull();
  });

  it('updates the progress from the dialog and can mark the book as read', async () => {
    const reading = {
      ...sample.books[0],
      readingStatus: 'reading' as const,
      progressPage: 120,
      pages: 320,
      startedAt: '2026-01-01',
      finishedAt: undefined,
      cover: { kind: 'none' as const },
    };
    setBook(reading);
    const fixture = create(reading.id);
    const root = element(fixture);

    fixture.componentInstance.openProgress();
    fixture.detectChanges();

    const pageInput = root.querySelector<HTMLInputElement>(
      'app-progress-dialog input[type="number"]',
    )!;
    expect(pageInput).not.toBeNull();
    expect(pageInput.value).toBe('120');

    const finished = root.querySelector<HTMLInputElement>(
      'app-progress-dialog input[type="checkbox"]',
    )!;
    expect(finished).not.toBeNull();
    expect(finished.checked).toBe(false);

    pageInput.value = '200';
    pageInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    finished.click();
    fixture.detectChanges();

    root
      .querySelector<HTMLFormElement>('app-progress-dialog form')!
      .dispatchEvent(new Event('submit'));
    await settle(fixture);

    expect(currentBook(fixture)).toMatchObject({
      progressPage: 320,
      readingStatus: 'read',
      finishedAt: localToday(),
    });
    expect(root.querySelector('.book-detail__progress')).toBeNull();
  });

  it('clamps a progress update beyond the page count without changing the status', async () => {
    const reading = {
      ...sample.books[0],
      readingStatus: 'reading' as const,
      progressPage: 120,
      pages: 320,
      startedAt: '2026-01-01',
      cover: { kind: 'none' as const },
    };
    setBook(reading);
    const fixture = create(reading.id);
    const root = element(fixture);

    fixture.componentInstance.openProgress();
    fixture.detectChanges();

    const pageInput = root.querySelector<HTMLInputElement>(
      'app-progress-dialog input[type="number"]',
    )!;
    pageInput.value = '999';
    pageInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    root
      .querySelector<HTMLFormElement>('app-progress-dialog form')!
      .dispatchEvent(new Event('submit'));
    await settle(fixture);

    expect(currentBook(fixture)).toMatchObject({ progressPage: 320, readingStatus: 'reading' });
  });

  it('requires a page in the progress dialog', async () => {
    const reading = {
      ...sample.books[0],
      readingStatus: 'reading' as const,
      progressPage: 120,
      pages: 320,
      startedAt: '2026-01-01',
      cover: { kind: 'none' as const },
    };
    setBook(reading);
    const fixture = create(reading.id);
    const root = element(fixture);

    fixture.componentInstance.openProgress();
    fixture.detectChanges();

    const pageInput = root.querySelector<HTMLInputElement>(
      'app-progress-dialog input[type="number"]',
    )!;
    pageInput.value = '';
    pageInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    root
      .querySelector<HTMLFormElement>('app-progress-dialog form')!
      .dispatchEvent(new Event('submit'));
    await settle(fixture);

    expect(root.querySelector('app-progress-dialog .field__error')!.textContent).toContain(
      'Escribe en qué página vas.',
    );
    expect(currentBook(fixture).progressPage).toBe(120);
  });

  it('saves progress for a book without a page count', async () => {
    const reading = {
      ...sample.books[0],
      readingStatus: 'reading' as const,
      progressPage: 40,
      pages: undefined,
      startedAt: '2026-01-01',
      cover: { kind: 'none' as const },
    };
    setBook(reading);
    const fixture = create(reading.id);
    const root = element(fixture);

    expect(root.querySelector('.book-detail__progress-bar')).toBeNull();

    fixture.componentInstance.openProgress();
    fixture.detectChanges();

    expect(root.querySelector('app-progress-dialog .field__hint')).toBeNull();

    const pageInput = root.querySelector<HTMLInputElement>(
      'app-progress-dialog input[type="number"]',
    )!;
    expect(pageInput.value).toBe('40');

    pageInput.value = '55';
    pageInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(root.querySelector('app-progress-dialog input[type="checkbox"]')).not.toBeNull();

    root
      .querySelector<HTMLFormElement>('app-progress-dialog form')!
      .dispatchEvent(new Event('submit'));
    await settle(fixture);

    expect(currentBook(fixture)).toMatchObject({ progressPage: 55, readingStatus: 'reading' });
  });

  it('shows the no-page-yet state and a real page 0', () => {
    const reading = {
      ...sample.books[0],
      readingStatus: 'reading' as const,
      progressPage: undefined,
      pages: 320,
      startedAt: '2026-01-01',
      cover: { kind: 'none' as const },
    };
    setBook(reading);
    const fixture = create(reading.id);

    let card = element(fixture).querySelector('.book-detail__progress');
    expect(card!.textContent).toContain('Todavía no has marcado ninguna página.');
    expect(element(fixture).querySelector('[role="progressbar"]')).toBeNull();

    setBook({ ...reading, progressPage: 0 });
    fixture.detectChanges();

    card = element(fixture).querySelector('.book-detail__progress');
    expect(card!.textContent).toContain('Vas por la página 0 de 320');
    expect(card!.textContent).toMatch(/0\s%/);
    expect(element(fixture).querySelector('[role="progressbar"]')).not.toBeNull();
  });

  it('shows Tu lectura with the archived readings while re-reading', () => {
    const book = {
      ...sample.books[0],
      readingStatus: 'reading' as const,
      startedAt: '2026-01-01',
      finishedAt: undefined,
      pages: 310,
      finishedReadings: [{ startedAt: '2024-01-01', finishedAt: '2024-01-31' }],
      cover: { kind: 'none' as const },
    };
    setBook(book);
    const fixture = create(book.id);

    const section = element(fixture).querySelector<HTMLDetailsElement>('.book-detail__readings');
    expect(section).not.toBeNull();
    expect(section!.open).toBe(false);
    expect(section!.querySelector('summary')!.textContent).toContain('Tu lectura');
    expect(section!.querySelector('summary')!.textContent).toContain('1');
    expect(section!.textContent).toContain('Tu lectura');
    expect(section!.textContent).toContain('Empezado el 1 de enero de 2024');
    expect(section!.textContent).toContain('Terminado el 31 de enero de 2024');
    expect(section!.textContent).toContain('Lo leíste en 31 días, unas 10 páginas al día');
  });

  it('rejects a finish date before the start date in the header dates', () => {
    const book = {
      ...sample.books[0],
      readingStatus: 'read' as const,
      startedAt: '2024-02-01',
      finishedAt: '2024-03-01',
      cover: { kind: 'none' as const },
    };
    setBook(book);
    const fixture = create(book.id);
    const finished = element(fixture).querySelectorAll<HTMLInputElement>('input[type="date"]')[1];

    finished.value = '2024-01-01';
    finished.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(currentBook(fixture).finishedAt).toBe('2024-03-01');
    expect(finished.value).toBe('2024-03-01');
    expect(element(fixture).textContent).toContain(
      'La fecha de inicio no puede ser posterior a la de fin.',
    );
  });

  it('edits and deletes an archived reading from Tu lectura', async () => {
    const book = {
      ...sample.books[0],
      readingStatus: 'reading' as const,
      startedAt: '2026-01-01',
      finishedAt: undefined,
      finishedReadings: [{ startedAt: '2024-01-10', finishedAt: '2024-02-10' }],
      cover: { kind: 'none' as const },
    };
    setBook(book);
    const fixture = create(book.id);
    const root = element(fixture);

    const editButton = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => button.textContent?.trim() === 'Corregir fechas',
    )!;
    editButton.click();
    fixture.detectChanges();

    const dates = root.querySelectorAll<HTMLInputElement>('.book-detail__reading-dates input');
    dates[1].value = '2024-01-01';
    dates[1].dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const saveButton = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => button.textContent?.trim() === 'Guardar',
    )!;
    saveButton.click();
    await settle(fixture);

    expect(currentBook(fixture).finishedReadings).toEqual([
      { startedAt: '2024-01-10', finishedAt: '2024-02-10' },
    ]);
    expect(root.querySelector('.book-detail__reading-edit .field__error')).not.toBeNull();

    dates[1].value = '2024-02-20';
    dates[1].dispatchEvent(new Event('change'));
    fixture.detectChanges();
    saveButton.click();
    await settle(fixture);

    expect(currentBook(fixture).finishedReadings).toEqual([
      { startedAt: '2024-01-10', finishedAt: '2024-02-20' },
    ]);

    const deleteButton = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => button.textContent?.trim() === 'Borrar',
    )!;
    deleteButton.click();
    fixture.detectChanges();
    expect(currentBook(fixture).finishedReadings).toHaveLength(1);

    fixture.componentInstance.confirmAction();
    await settle(fixture);
    expect(currentBook(fixture).finishedReadings).toBeUndefined();
  });

  it('keeps the reading edit form open when saving fails', async () => {
    const book = {
      ...sample.books[0],
      readingStatus: 'reading' as const,
      startedAt: '2026-01-01',
      finishedAt: undefined,
      finishedReadings: [{ startedAt: '2024-01-10', finishedAt: '2024-02-10' }],
      cover: { kind: 'none' as const },
    };
    setBook(book);
    const fixture = create(book.id);
    const root = element(fixture);
    vi.spyOn(repository, 'patchBook').mockRejectedValue(new Error('failed'));

    Array.from(root.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.trim() === 'Corregir fechas')!
      .click();
    fixture.detectChanges();

    const dates = root.querySelectorAll<HTMLInputElement>('.book-detail__reading-dates input');
    dates[1].value = '2024-02-20';
    dates[1].dispatchEvent(new Event('change'));
    fixture.detectChanges();

    Array.from(root.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.trim() === 'Guardar')!
      .click();
    await settle(fixture);

    expect(fixture.componentInstance.editingReadingIndex()).toBe(0);
    expect(currentBook(fixture).finishedReadings).toEqual([
      { startedAt: '2024-01-10', finishedAt: '2024-02-10' },
    ]);
  });

  it('shows the review banner and completes an incomplete book from the sources', async () => {
    const book = {
      ...sample.books[0],
      title: '',
      authors: [],
      cover: { kind: 'none' as const },
      publisher: 'Editorial propia',
      pages: undefined,
      genres: ['classic' as const],
      review: 'incomplete' as const,
    };
    setBook(book);
    setLookup(async () => lookupMetadata());
    const fixture = create(book.id);
    const root = element(fixture);

    const banner = root.querySelector('.book-detail__review')!;
    expect(banner).not.toBeNull();
    expect(banner.textContent).toContain('Este libro está por completar');
    expect(banner.textContent).toContain('título, autores, portada');
    expect(
      Array.from(root.querySelectorAll<HTMLButtonElement>('.button-row button')).some(
        (button) => button.textContent?.trim() === 'Buscar datos',
      ),
    ).toBe(false);

    banner.querySelector<HTMLButtonElement>('button')!.click();
    await settle(fixture);

    expect(currentBook(fixture)).toMatchObject({
      title: 'Cien años de soledad',
      authors: ['Gabriel García Márquez'],
      publisher: 'Editorial propia',
      pages: 471,
      genres: ['classic'],
      cover: { kind: 'remote', url: 'https://covers.example/cien.jpg' },
      review: undefined,
    });
    expect(metadataProviders[0].lookupByIsbn).toHaveBeenCalledWith(book.isbn13);
    expect(element(fixture).querySelector('.book-detail__review')).toBeNull();
    expect(element(fixture).querySelector('.book-detail__lookup-message')!.textContent).toContain(
      'Datos actualizados',
    );
  });

  it('re-searches the data of any book and only fills empty fields', async () => {
    const book = {
      ...sample.books[0],
      publisher: undefined,
      pages: undefined,
      synopsis: undefined,
      genres: ['classic' as const],
      cover: { kind: 'none' as const },
    };
    setBook(book);
    setLookup(async () => lookupMetadata());
    const fixture = create(book.id);
    const root = element(fixture);

    const lookup = Array.from(root.querySelectorAll<HTMLButtonElement>('.button-row button')).find(
      (button) => button.textContent?.trim() === 'Buscar datos',
    )!;
    lookup.click();
    await settle(fixture);

    const updated = currentBook(fixture);
    expect(updated.title).toBe(book.title);
    expect(updated.publisher).toBe('Sudamericana');
    expect(updated.pages).toBe(471);
    expect(updated.genres).toEqual(['classic']);
    expect(updated.cover).toEqual({ kind: 'remote', url: 'https://covers.example/cien.jpg' });
    expect(updated.review).toBeUndefined();
    expect(root.querySelector('.book-detail__review')).toBeNull();
  });

  it('says when the sources have nothing new and leaves the book untouched', async () => {
    const book = {
      ...sample.books[0],
      cover: { kind: 'remote' as const, url: 'https://covers.example/cien.jpg' },
      publisher: 'Sudamericana',
      publishedYear: 1967,
      pages: 471,
      language: 'es',
      format: 'paperback' as const,
      synopsis: 'La historia de la familia Buendía.',
      genres: ['magical-realism' as const],
    };
    setBook(book);
    setLookup(async () => lookupMetadata());
    const patch = vi.spyOn(repository, 'patchBook');
    const fixture = create(book.id);
    const root = element(fixture);

    Array.from(root.querySelectorAll<HTMLButtonElement>('.button-row button'))
      .find((button) => button.textContent?.trim() === 'Buscar datos')!
      .click();
    await settle(fixture);

    expect(patch).not.toHaveBeenCalled();
    expect(root.querySelector('.book-detail__lookup-message')!.textContent).toContain(
      'No hay datos nuevos',
    );
  });

  it('reports not found, failed lookups and missing sources without changing the review flag', async () => {
    const book = {
      ...sample.books[0],
      title: '',
      authors: [],
      cover: { kind: 'none' as const },
      review: 'not-found' as const,
    };
    setBook(book);
    const fixture = create(book.id);
    const root = element(fixture);
    const button = () => root.querySelector<HTMLButtonElement>('.book-detail__review button')!;

    setLookup(async () => null);
    button().click();
    await settle(fixture);
    expect(root.querySelector('.book-detail__lookup-message')!.textContent).toContain(
      'No se han encontrado datos',
    );
    expect(currentBook(fixture).review).toBe('not-found');

    setLookup(async () => {
      throw new Error('network');
    });
    button().click();
    await settle(fixture);
    expect(root.querySelector('.book-detail__lookup-message')!.getAttribute('role')).toBe('alert');
    expect(root.querySelector('.book-detail__lookup-message')!.textContent).toContain(
      'No se han podido consultar las fuentes',
    );
    expect(currentBook(fixture).review).toBe('not-found');

    metadataProviders.length = 0;
    button().click();
    await settle(fixture);
    expect(root.querySelector('.book-detail__lookup-message')!.textContent).toContain(
      'No hay fuentes de datos activas',
    );
    expect(root.querySelector('.book-detail__lookup-message a')!.getAttribute('href')).toBe(
      '/settings',
    );
    expect(currentBook(fixture).review).toBe('not-found');
  });

  it('offers no lookup action when the book has no ISBN', () => {
    const incomplete = {
      ...sample.books[0],
      title: '',
      authors: [],
      cover: { kind: 'none' as const },
      isbn13: undefined,
      isbn10: undefined,
      review: 'not-found' as const,
    };
    setBook(incomplete);
    const fixture = create(incomplete.id);
    const root = element(fixture);

    expect(root.querySelector('.book-detail__review')!.textContent).toContain(
      'Añade un ISBN con «Editar»',
    );
    expect(root.querySelector('.book-detail__review button')).toBeNull();
    expect(
      Array.from(root.querySelectorAll<HTMLButtonElement>('.button-row button')).some(
        (button) => button.textContent?.trim() === 'Buscar datos',
      ),
    ).toBe(false);

    setBook({ ...incomplete, title: 'Título', authors: ['Autora'], review: undefined });
    fixture.detectChanges();
    expect(
      Array.from(root.querySelectorAll<HTMLButtonElement>('.button-row button')).some(
        (button) => button.textContent?.trim() === 'Buscar datos',
      ),
    ).toBe(false);
  });

  it('clears the review flag when restoring a cover completes the book', async () => {
    const book = {
      ...sample.books[0],
      cover: { kind: 'custom' as const },
      coverOriginal: { kind: 'remote' as const, url: 'https://covers.example/original.jpg' },
      review: 'incomplete' as const,
    };
    setBook(book);
    const fixture = create(book.id);

    Array.from(element(fixture).querySelectorAll<HTMLButtonElement>('.button-row button'))
      .find((button) => button.textContent?.trim() === 'Recuperar la portada original')!
      .click();
    await settle(fixture);

    expect(currentBook(fixture)).toMatchObject({
      cover: { kind: 'remote', url: 'https://covers.example/original.jpg' },
      review: undefined,
    });
  });

  it('searches with the isbn10 when only the isbn10 is present and fills the isbn13', async () => {
    const book = {
      ...sample.books[0],
      isbn13: undefined,
      isbn10: '8497592204',
      cover: { kind: 'none' as const },
      publisher: undefined,
    };
    setBook(book);
    setLookup(async () => lookupMetadata());
    const fixture = create(book.id);
    const root = element(fixture);

    Array.from(root.querySelectorAll<HTMLButtonElement>('.button-row button'))
      .find((button) => button.textContent?.trim() === 'Buscar datos')!
      .click();
    await settle(fixture);

    expect(metadataProviders[0].lookupByIsbn).toHaveBeenCalledWith('9788497592208');
    expect(currentBook(fixture)).toMatchObject({
      isbn10: '8497592204',
      isbn13: '9788497592208',
      publisher: 'Sudamericana',
    });
  });

  it('ignores a blank isbn13 and falls back to the isbn10', () => {
    const book = {
      ...sample.books[0],
      isbn13: '  ',
      isbn10: '8497592204',
      cover: { kind: 'none' as const },
    };
    setBook(book);
    const fixture = create(book.id);

    expect(
      Array.from(element(fixture).querySelectorAll<HTMLButtonElement>('.button-row button')).some(
        (button) => button.textContent?.trim() === 'Buscar datos',
      ),
    ).toBe(true);
  });

  it('disables the lookup button while searching and ignores a second click', async () => {
    const book = {
      ...sample.books[0],
      cover: { kind: 'none' as const },
      publisher: undefined,
    };
    setBook(book);
    const pending = deferred<BookMetadata | null>();
    setLookup(() => pending.promise);
    const fixture = create(book.id);
    const root = element(fixture);
    const lookupButton = () =>
      Array.from(root.querySelectorAll<HTMLButtonElement>('.button-row button')).find((button) =>
        button.textContent?.includes('Buscar datos'),
      )!;

    lookupButton().click();
    fixture.detectChanges();
    const busy = Array.from(root.querySelectorAll<HTMLButtonElement>('.button-row button')).find(
      (button) => button.textContent?.includes('Buscando datos'),
    )!;
    expect(busy.disabled).toBe(true);
    expect(busy.textContent).toContain('Buscando datos');

    fixture.componentInstance.searchMetadata();
    fixture.componentInstance.searchMetadata();
    await Promise.resolve();
    expect(metadataProviders[0].lookupByIsbn).toHaveBeenCalledTimes(1);

    pending.resolve(lookupMetadata());
    await new Promise((resolve) => setTimeout(resolve, 0));
    await settle(fixture);
    expect(currentBook(fixture).publisher).toBe('Sudamericana');
    expect(currentBook(fixture).cover).toEqual({
      kind: 'remote',
      url: 'https://covers.example/cien.jpg',
    });
  });

  it('reports a save error and keeps the review flag when saving the lookup fails', async () => {
    const book = {
      ...sample.books[0],
      title: '',
      authors: [],
      cover: { kind: 'none' as const },
      review: 'not-found' as const,
    };
    setBook(book);
    setLookup(async () => lookupMetadata());
    vi.spyOn(repository, 'patchBook').mockRejectedValueOnce(new Error('save'));
    const fixture = create(book.id);
    const root = element(fixture);

    root.querySelector<HTMLButtonElement>('.book-detail__review button')!.click();
    await settle(fixture);

    const message = root.querySelector('.book-detail__lookup-message')!;
    expect(message.getAttribute('role')).toBe('alert');
    expect(message.textContent).toContain('No se pudo guardar el cambio');
    expect(currentBook(fixture).review).toBe('not-found');
  });

  it('does not patch the book when it is deleted while the lookup is in flight', async () => {
    const book = {
      ...sample.books[0],
      cover: { kind: 'none' as const },
      publisher: undefined,
    };
    setBook(book);
    const pending = deferred<BookMetadata | null>();
    setLookup(() => pending.promise);
    const patch = vi.spyOn(repository, 'patchBook');
    const fixture = create(book.id);
    const root = element(fixture);

    Array.from(root.querySelectorAll<HTMLButtonElement>('.button-row button'))
      .find((button) => button.textContent?.trim() === 'Buscar datos')!
      .click();
    await Promise.resolve();
    repository.books.set([]);
    pending.resolve(lookupMetadata());
    await settle(fixture);

    expect(patch).not.toHaveBeenCalled();
    expect(fixture.componentInstance.lookupMessage()).toBeNull();
  });

  it('clears the review flag when uploading a cover completes the book', async () => {
    const book = {
      ...sample.books[0],
      cover: { kind: 'none' as const },
      review: 'incomplete' as const,
    };
    setBook(book);
    const fixture = create(book.id);
    const root = element(fixture);
    const input = root.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [new File(['image'], 'cover.jpg', { type: 'image/jpeg' })],
    });

    input.dispatchEvent(new Event('change'));
    await settle(fixture);

    expect(currentBook(fixture)).toMatchObject({
      cover: { kind: 'custom' },
      review: undefined,
    });
    expect(root.querySelector('.book-detail__review')).toBeNull();
  });

  it('hides the choose other cover action when the book has no ISBN', () => {
    const book = {
      ...sample.books[0],
      isbn13: undefined,
      isbn10: undefined,
      cover: { kind: 'none' as const },
    };
    setBook(book);
    const fixture = create(book.id);

    expect(element(fixture).querySelector('.book-detail__actions-panel')!.textContent).not.toContain(
      'Elegir otra portada',
    );
  });

  it('chooses another cover from the menu and announces the result', async () => {
    const book = {
      ...sample.books[0],
      isbn13: '9788497592208',
      isbn10: undefined,
      cover: { kind: 'none' as const },
    };
    setBook(book);
    metadataProviders.length = 0;
    metadataProviders.push({
      id: 'openLibrary',
      labelKey: 'settings.sources.openLibrary',
      descriptionKey: 'settings.sources.openLibraryDescription',
      proprietary: false,
      lookupByIsbn: vi.fn(async () => null),
      search: async () => [],
      lookupCoversByIsbn: vi.fn(async () => [
        {
          url: 'https://covers.openlibrary.org/b/id/10329465-L.jpg?default=false',
          edition: true,
        },
      ]),
    });
    const fixture = create(book.id);
    const root = element(fixture);

    Array.from(root.querySelectorAll<HTMLButtonElement>('.book-detail__actions-panel button'))
      .find((button) => button.textContent?.includes('Elegir otra portada'))!
      .click();
    await settle(fixture);

    expect(metadataProviders[0].lookupCoversByIsbn).toHaveBeenCalledWith('9788497592208');
    expect(root.querySelector('app-cover-picker dialog')?.hasAttribute('open')).toBe(true);

    const radio = root.querySelector<HTMLInputElement>('app-cover-picker input[type="radio"]')!;
    radio.checked = true;
    radio.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    Array.from(root.querySelectorAll<HTMLButtonElement>('app-cover-picker button'))
      .find((button) => button.textContent?.includes('Usar esta portada'))!
      .click();
    await settle(fixture);

    expect(currentBook(fixture).cover).toEqual({
      kind: 'remote',
      url: 'https://covers.openlibrary.org/b/id/10329465-L.jpg?default=false',
    });
    expect(root.querySelector('app-cover-picker dialog')?.hasAttribute('open')).toBe(false);
    expect(root.textContent).toContain('Portada actualizada');
  });

  it('shows the loading state while the repository initializes', () => {
    repository.ready.set(false);
    const fixture = create();

    const root = element(fixture);
    expect(root.querySelector('[role="status"]')!.textContent).toContain('Cargando libro');
    expect(root.querySelector('h1')!.classList.contains('visually-hidden')).toBe(true);
  });

  it('shows the initialization error with a retry button', () => {
    repository.initializationError.set(new Error('failed'));
    const fixture = create();

    const root = element(fixture);
    expect(root.querySelector('app-empty-state')).not.toBeNull();
    expect(root.querySelector('h1')!.textContent).toContain('No se pudo cargar el libro');
    expect(root.querySelector('.button--primary')).not.toBeNull();
  });

  it('shows the not found state', () => {
    const fixture = create('missing-book');

    const root = element(fixture);
    expect(root.querySelector('app-empty-state')).not.toBeNull();
    expect(root.querySelector('h1')!.textContent).toContain('Libro no encontrado');
    expect(root.querySelector('a')!.getAttribute('href')).toBe('/library');
  });
});
