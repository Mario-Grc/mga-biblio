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

  it('fills the start date when the status becomes reading', () => {
    const book = { ...sample.books[5], cover: { kind: 'none' as const } };
    setBook(book);
    const fixture = create(book.id);
    const select = element(fixture).querySelector('select') as HTMLSelectElement;

    select.value = 'reading';
    select.dispatchEvent(new Event('change'));

    const updated = currentBook(fixture);
    expect(updated.readingStatus).toBe('reading');
    expect(updated.startedAt).toBe(localToday());
  });

  it('fills the finish date when the status becomes read and keeps existing dates', () => {
    const book = { ...sample.books[5], cover: { kind: 'none' as const } };
    setBook(book);
    const fixture = create(book.id);
    const select = element(fixture).querySelector('select') as HTMLSelectElement;

    select.value = 'read';
    select.dispatchEvent(new Event('change'));
    expect(currentBook(fixture).finishedAt).toBe(localToday());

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

    const updated = currentBook(datedFixture);
    expect(updated.readingStatus).toBe('reading');
    expect(updated.startedAt).toBe('2024-01-01');
    expect(updated.finishedAt).toBe('2024-02-01');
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
