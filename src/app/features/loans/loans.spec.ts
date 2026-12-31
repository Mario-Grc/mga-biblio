import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import en from '../../../assets/i18n/en.json';
import es from '../../../assets/i18n/es.json';
import { FileService } from '../../core/files/file.service';
import { localToday } from '../../core/library/book-actions';
import type { Book, Loan } from '../../core/models';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { FakeFileService } from '../../testing/fake-file.service';
import { FakeLibraryRepository } from '../../testing/fake-library.repository';
import { Loans } from './loans';

function book(overrides: Partial<Book> = {}): Book {
  return {
    id: 'book-1',
    title: 'La sombra del viento',
    authors: ['Carlos Ruiz Zafón'],
    cover: { kind: 'none' },
    ownership: 'owned',
    readingStatus: 'read',
    shelfIds: [],
    tags: [],
    genres: [],
    source: 'manual',
    addedAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    ...overrides,
  };
}

function loan(overrides: Partial<Loan> = {}): Loan {
  return {
    id: 'loan-1',
    bookId: 'book-1',
    direction: 'lent',
    person: 'Marta',
    since: '2000-01-01',
    ...overrides,
  };
}

describe('Loans', () => {
  let repository: FakeLibraryRepository;
  let files: FakeFileService;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [
        Loans,
        TranslocoTestingModule.forRoot({
          langs: { es, en },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'es' },
        }),
      ],
      providers: [
        provideRouter([
          { path: 'loans', component: Loans },
          { path: 'library', children: [] },
          { path: 'book/:id', children: [] },
        ]),
        { provide: LibraryRepository, useClass: FakeLibraryRepository },
        { provide: FileService, useClass: FakeFileService },
      ],
    }).compileComponents();

    repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
    files = TestBed.inject(FileService) as FakeFileService;
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  async function render(): Promise<RouterTestingHarness> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/loans');
    harness.detectChanges();
    return harness;
  }

  function component(harness: RouterTestingHarness): Loans {
    return harness.routeDebugElement!.componentInstance as Loans;
  }

  function buttonWithText(element: Element, text: string): HTMLButtonElement {
    return Array.from(element.querySelectorAll<HTMLButtonElement>('.loans__actions .button')).find(
      (button) => button.textContent?.includes(text),
    )!;
  }

  function showBorrowedTab(harness: RouterTestingHarness): void {
    const radio =
      harness.routeNativeElement!.querySelector<HTMLInputElement>('input[value="borrowed"]')!;
    radio.checked = true;
    radio.dispatchEvent(new Event('change'));
    harness.detectChanges();
  }

  it('invites to lend a book when there are no loans', async () => {
    const harness = await render();
    const element = harness.routeNativeElement!;

    expect(element.querySelector('app-empty-state')).not.toBeNull();

    const link = element.querySelector<HTMLAnchorElement>('app-empty-state .button--primary')!;
    expect(link.getAttribute('href')).toBe('/library');
    expect(link.textContent).toContain('Ir a la biblioteca');
  });

  it('shows active lent loans with the person, days and overdue date', async () => {
    repository.books.set([book()]);
    repository.loans.set([loan({ due: '2000-02-01' })]);

    const harness = await render();
    const element = harness.routeNativeElement!;
    const item = element.querySelector('.loans__item')!;

    expect(item.querySelector('.loans__title')!.textContent).toContain('La sombra del viento');
    expect(item.querySelector('.loans__authors')!.textContent).toContain('Carlos Ruiz Zafón');
    expect(item.querySelector('.loans__held')!.textContent).toContain('Marta');
    expect(item.querySelector('.loans__held')!.textContent).toContain('días');
    expect(item.querySelector('.loans__due--overdue')).not.toBeNull();
    expect(item.querySelector('.loans__due')!.textContent).toContain('Venció');
    expect(buttonWithText(item, 'Marcar como devuelto').textContent).toContain(
      'Marcar como devuelto',
    );
    expect(buttonWithText(item, 'Marcar como devuelto').getAttribute('aria-label')).toContain(
      'La sombra del viento',
    );
    expect(item.querySelector<HTMLAnchorElement>('.loans__title a')!.getAttribute('href')).toBe(
      '/book/book-1',
    );
  });

  it('summarizes the active loans and marks the overdue card', async () => {
    repository.books.set([book(), book({ id: 'book-2', title: 'El nombre del viento' })]);
    repository.loans.set([
      loan({ id: 'overdue', due: '2000-02-01' }),
      loan({ id: 'later', bookId: 'book-2', due: '2999-01-01' }),
    ]);

    const harness = await render();
    const element = harness.routeNativeElement!;

    expect(element.querySelector('.loans__summary')!.textContent).toContain('2 libros');
    expect(element.querySelector('.loans__summary')!.textContent).toContain('1 vencido');
    expect(element.querySelectorAll('.loans__item').length).toBe(2);
  });

  it('shows the due date only when there is one and does not mark future dates', async () => {
    repository.books.set([book(), book({ id: 'book-2', title: 'El nombre del viento' })]);
    repository.loans.set([
      loan({ id: 'future', due: '2999-01-01' }),
      loan({ id: 'no-due', bookId: 'book-2' }),
    ]);

    const harness = await render();
    const element = harness.routeNativeElement!;
    const items = Array.from(element.querySelectorAll<HTMLElement>('.loans__item'));

    const future = items.find((item) => item.textContent?.includes('La sombra del viento'))!;
    expect(future.querySelector('.loans__due')!.textContent).toContain('Vence el');
    expect(future.querySelector('.loans__due--overdue')).toBeNull();

    const noDue = items.find((item) => item.textContent?.includes('El nombre del viento'))!;
    expect(noDue.querySelector('.loans__due')).toBeNull();
  });

  it('keeps borrowed loans out of the Lent tab until Borrowed is selected', async () => {
    repository.books.set([book(), book({ id: 'book-2', title: 'El nombre del viento' })]);
    repository.loans.set([
      loan(),
      loan({
        id: 'borrowed',
        bookId: 'book-2',
        direction: 'borrowed',
        person: 'Lucía',
        since: '2000-01-01',
      }),
    ]);

    const harness = await render();
    const element = harness.routeNativeElement!;

    expect(element.querySelectorAll('.loans__item').length).toBe(1);
    expect(element.textContent).toContain('La sombra del viento');
    expect(element.textContent).not.toContain('El nombre del viento');

    showBorrowedTab(harness);

    const item = element.querySelector('.loans__item')!;
    expect(item.querySelector('.loans__title')!.textContent).toContain('El nombre del viento');
    expect(item.querySelector('.loans__held')!.textContent).toContain('Te lo dejó Lucía');
    expect(item.querySelector('.loans__held')!.textContent).toContain('días');
    expect(element.querySelector('.loans__summary')!.textContent).toContain('1 libro');
  });

  it('adds a borrowed book with its loan from the dialog', async () => {
    const harness = await render();
    showBorrowedTab(harness);
    const element = harness.routeNativeElement!;

    const addButton = Array.from(element.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => button.textContent?.trim() === 'Apuntar un libro recibido',
    )!;
    addButton.click();
    harness.detectChanges();

    const dialog = element.querySelector('app-borrowed-loan-dialog')!;
    const textInputs = dialog.querySelectorAll<HTMLInputElement>('input[type="text"]');
    const textarea = dialog.querySelector('textarea')!;

    textInputs[0].value = 'El nombre del viento';
    textInputs[0].dispatchEvent(new Event('input'));
    textarea.value = 'Patrick Rothfuss\nSergio Simon';
    textarea.dispatchEvent(new Event('input'));
    textInputs[1].value = 'Lucía';
    textInputs[1].dispatchEvent(new Event('input'));

    dialog.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await harness.fixture.whenStable();
    harness.detectChanges();

    const created = repository.books().find((item) => item.title === 'El nombre del viento');
    expect(created).toMatchObject({
      ownership: 'borrowed',
      readingStatus: 'pending',
      authors: ['Patrick Rothfuss', 'Sergio Simon'],
      shelfIds: [],
      source: 'manual',
      cover: { kind: 'none' },
    });

    expect(repository.loans()).toHaveLength(1);
    expect(repository.loans()[0]).toMatchObject({
      bookId: created!.id,
      direction: 'borrowed',
      person: 'Lucía',
      since: localToday(),
    });

    expect(element.querySelector('.notice')!.textContent).toContain('apuntado como recibido');
    expect(document.activeElement).toBe(element.querySelector('.notice'));
  });

  it('shows the Borrowed empty text when only lent loans exist', async () => {
    repository.books.set([book()]);
    repository.loans.set([loan()]);

    const harness = await render();
    showBorrowedTab(harness);
    const element = harness.routeNativeElement!;

    expect(element.querySelector('app-empty-state')).toBeNull();
    expect(element.querySelector('.loans__item')).toBeNull();
    expect(element.querySelector('.loans__empty')!.textContent).toContain(
      'no te han dejado ningún libro',
    );

    const emptyButton = Array.from(
      element.querySelectorAll<HTMLButtonElement>('button.loans__empty-action'),
    ).find((button) => button.textContent?.includes('Apuntar un libro recibido'))!;
    expect(emptyButton).toBeDefined();
  });

  it('marks a loan as returned and moves it to the history', async () => {
    repository.books.set([book()]);
    repository.loans.set([loan({ since: '2026-01-10', due: '2026-02-10' })]);

    const harness = await render();
    const element = harness.routeNativeElement!;

    buttonWithText(element, 'Marcar como devuelto').click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(repository.loans()[0].returnedAt).toBeDefined();
    expect(element.querySelector('.loans__item')).toBeNull();
    expect(element.querySelector('.loans__history-item')!.textContent).toContain(
      'La sombra del viento',
    );
    expect(element.querySelector('.loans__history-item')!.textContent).toContain('Marta');
    expect(element.querySelector('.notice')!.textContent).toContain('ya está de vuelta');
    expect(document.activeElement).toBe(element.querySelector('.notice'));
  });

  it('moves a returned borrowed loan to the Borrowed history', async () => {
    repository.books.set([book()]);
    repository.loans.set([
      loan({ direction: 'borrowed', person: 'Lucía', since: '2026-01-10', due: '2026-02-10' }),
    ]);

    const harness = await render();
    showBorrowedTab(harness);
    const element = harness.routeNativeElement!;

    buttonWithText(element, 'Marcar como devuelto').click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(repository.loans()[0].returnedAt).toBeDefined();
    expect(element.querySelector('.loans__item')).toBeNull();

    const history = element.querySelector('.loans__history-item')!;
    expect(history.textContent).toContain('La sombra del viento');
    expect(history.textContent).toContain('Devuelto a Lucía');
  });

  it('shows the history with the person and the dates', async () => {
    repository.books.set([book()]);
    repository.loans.set([
      loan({ person: 'Lucía', since: '2026-01-10', returnedAt: '2026-02-10' }),
    ]);

    const harness = await render();
    const element = harness.routeNativeElement!;
    const history = element.querySelector('.loans__history-item')!;

    expect(history.textContent).toContain('La sombra del viento');
    expect(history.textContent).toContain('Prestado a Lucía');
    expect(history.textContent).toContain('Del');
    expect(element.querySelector('.loans__empty')).not.toBeNull();
  });

  it('shows an error and keeps the loan when it cannot be returned', async () => {
    repository.books.set([book()]);
    repository.loans.set([loan()]);
    vi.spyOn(repository, 'saveLoan').mockRejectedValue(new Error('failed'));

    const harness = await render();
    const element = harness.routeNativeElement!;

    buttonWithText(element, 'Marcar como devuelto').click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(component(harness).returnError()).toBe(true);
    expect(component(harness).returningId()).toBeNull();
    expect(element.querySelector('.field__error')).not.toBeNull();
    expect(element.querySelector('.loans__item')).not.toBeNull();
    expect(buttonWithText(element, 'Marcar como devuelto').disabled).toBe(false);
  });

  it('downloads a calendar reminder for loans with a due date', async () => {
    repository.books.set([book()]);
    repository.loans.set([loan({ due: '2026-02-10' })]);

    const harness = await render();
    const element = harness.routeNativeElement!;

    buttonWithText(element, 'Recordármelo').click();
    harness.detectChanges();

    expect(files.saved).toHaveLength(1);
    expect(files.saved[0].name).toBe('devolucion-la-sombra-del-viento.ics');
    expect(files.saved[0].type).toContain('text/calendar');
    expect(files.saved[0].content).toContain('DTSTART;VALUE=DATE:20260210');
    expect(files.saved[0].content).toContain('SUMMARY:Devolver «La sombra del viento»');
    expect(element.querySelector('.notice')!.textContent).toContain('Recordatorio creado');
  });

  it('uses the received description in the calendar reminder of a borrowed loan', async () => {
    repository.books.set([book()]);
    repository.loans.set([
      loan({ direction: 'borrowed', person: 'Lucía', since: '2000-01-01', due: '2026-02-10' }),
    ]);

    const harness = await render();
    showBorrowedTab(harness);
    const element = harness.routeNativeElement!;

    buttonWithText(element, 'Recordármelo').click();
    harness.detectChanges();

    expect(files.saved).toHaveLength(1);
    expect(files.saved[0].name).toBe('devolucion-la-sombra-del-viento.ics');

    // Undo the RFC 5545 folding before searching for the description.
    const content = files.saved[0].content.replace(/\r\n /g, '');
    expect(content).toContain('DESCRIPTION:«La sombra del viento» te lo dejó Lucía');
    expect(content).not.toContain('está en casa de');
    expect(element.querySelector('.notice')!.textContent).toContain('Recordatorio creado');
  });

  it('hides the reminder button when the loan has no due date', async () => {
    repository.books.set([book()]);
    repository.loans.set([loan()]);

    const harness = await render();
    const element = harness.routeNativeElement!;

    expect(element.textContent).not.toContain('Recordármelo');
  });

  it('shows an error when the calendar file cannot be downloaded', async () => {
    repository.books.set([book()]);
    repository.loans.set([loan({ due: '2026-02-10' })]);
    files.saveError = new Error('failed');

    const harness = await render();
    const element = harness.routeNativeElement!;

    buttonWithText(element, 'Recordármelo').click();
    harness.detectChanges();

    expect(files.saved).toHaveLength(0);
    expect(element.querySelector('.field__error')!.textContent).toContain(
      'No se pudo crear el recordatorio',
    );
  });

  it('shows the initialization error with a retry action', async () => {
    repository.initializationError.set(new Error('failed'));

    const harness = await render();
    const element = harness.routeNativeElement!;

    expect(element.querySelector('app-empty-state')).not.toBeNull();
    expect(element.querySelector('app-empty-state .button--primary')).not.toBeNull();
  });
});
