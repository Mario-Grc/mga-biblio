import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { createSampleLibrary } from '../../data/sample/sample-library';
import { localToday } from '../../core/library/book-actions';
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

  const sample = createSampleLibrary(new Date('2026-01-01T00:00:00.000Z'));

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
    expect(element(fixture).querySelector('[role="status"]')!.textContent).toContain(
      'Nota guardada',
    );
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

  it('shows the edit, cover and loan actions for an owned book and opens the loan form', () => {
    const book = { ...sample.books[0], cover: { kind: 'none' as const } };
    setBook(book);
    const fixture = create(book.id);

    const root = element(fixture);
    expect(root.querySelector('.button-row a')!.getAttribute('href')).toContain('edit');
    expect(root.querySelectorAll('.button-row button')).toHaveLength(2);

    fixture.componentInstance.openLoan();
    fixture.detectChanges();

    expect(root.querySelector('app-loan-dialog input[type="text"]')).not.toBeNull();
    expect(root.querySelector('app-loan-dialog form')).not.toBeNull();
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

    await fixture.componentInstance.returnLoan();
    await settle(fixture);

    expect(repository.loans()[0].returnedAt).toBe(localToday());
    expect(element(fixture).querySelector('.notice--row')).toBeNull();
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
    const buttons = element(fixture).querySelectorAll<HTMLButtonElement>('.button-row button');

    buttons[1].click();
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
