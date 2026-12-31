import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import en from '../../../assets/i18n/en.json';
import es from '../../../assets/i18n/es.json';
import type { Book } from '../../core/models';
import { CurrencyService } from '../../core/preferences/currency.service';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { FakeLibraryRepository } from '../../testing/fake-library.repository';
import { Wishlist } from './wishlist';

function wishlistBook(overrides: Partial<Book> = {}): Book {
  return {
    id: 'wanted',
    title: 'Rayuela',
    authors: ['Julio Cortázar'],
    cover: { kind: 'none' },
    ownership: 'wishlist',
    readingStatus: 'pending',
    shelfIds: [],
    tags: [],
    genres: [],
    source: 'manual',
    addedAt: '2026-03-02T10:00:00.000Z',
    updatedAt: '2026-03-02T10:00:00.000Z',
    ...overrides,
  };
}

describe('Wishlist', () => {
  let repository: FakeLibraryRepository;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [
        Wishlist,
        TranslocoTestingModule.forRoot({
          langs: { es, en },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'es' },
        }),
      ],
      providers: [
        provideRouter([
          { path: 'wishlist', component: Wishlist },
          { path: 'add', outlet: 'modal', children: [] },
        ]),
        { provide: LibraryRepository, useClass: FakeLibraryRepository },
      ],
    }).compileComponents();

    repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  async function render(): Promise<RouterTestingHarness> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/wishlist');
    harness.detectChanges();
    return harness;
  }

  function component(harness: RouterTestingHarness): Wishlist {
    return harness.routeDebugElement!.componentInstance as Wishlist;
  }

  it('invites to add a book when the wishlist is empty', async () => {
    const harness = await render();
    const element = harness.routeNativeElement!;

    expect(element.querySelector('app-empty-state')).not.toBeNull();

    const add = element.querySelector<HTMLAnchorElement>('app-empty-state .button--primary')!;
    expect(add.getAttribute('href')).toBe('/wishlist(modal:add)?destination=wishlist');
    expect(add.querySelector('app-icon')).not.toBeNull();
    expect(add.textContent).toContain('Añadir deseo');
  });

  it('summarises how many books are wanted and their known prices', async () => {
    repository.books.set([
      wishlistBook({ id: 'one', price: 21.9 }),
      wishlistBook({ id: 'two', title: 'Ficciones', price: 18.5 }),
      wishlistBook({ id: 'three', title: 'Tokio blues' }),
      wishlistBook({ id: 'owned', ownership: 'owned', price: 99 }),
    ]);

    const harness = await render();
    const element = harness.routeNativeElement!;
    const summary = element.querySelector('.wishlist__summary')!.textContent!;

    expect(summary).toContain('3 libros');
    expect(summary).toContain('40,40');
    expect(summary).toContain('en total');
    expect(element.querySelector('.wishlist__add app-icon')).not.toBeNull();
    // The visible label stays short; the accessible name says what the button adds.
    expect(element.querySelector('.wishlist__add span')!.textContent).toBe('Deseos');
    expect(element.querySelector('.wishlist__add')!.getAttribute('aria-label')).toBe(
      'Añadir un libro a la lista de deseos',
    );
    // The modal outlet stays at the root so the wishlist remains behind the dialog.
    expect(element.querySelector<HTMLAnchorElement>('.wishlist__add')!.getAttribute('href')).toBe(
      '/wishlist(modal:add)?destination=wishlist',
    );
  });

  it('omits the total when no wished book has a price', async () => {
    repository.books.set([
      wishlistBook({ id: 'one' }),
      wishlistBook({ id: 'two', title: 'Ficciones' }),
    ]);

    const harness = await render();
    const summary = harness.routeNativeElement!.querySelector('.wishlist__summary')!.textContent!;

    expect(summary).toContain('2 libros');
    expect(summary).not.toContain('en total');
    expect(summary).not.toContain('€');
  });

  it('shows a to-complete ISBN-only book by its ISBN with the review notice', async () => {
    repository.books.set([
      wishlistBook({
        title: '',
        authors: [],
        isbn13: '9788497592208',
        review: 'pending-lookup',
      }),
    ]);

    const harness = await render();
    const element = harness.routeNativeElement!;

    expect(element.querySelector('.wishlist__title')!.textContent).toContain('9788497592208');
    expect(element.querySelector('.wishlist__review')!.textContent).toContain(
      'Este libro está por completar',
    );
  });

  it('uses the chosen currency for prices and the summary', async () => {
    TestBed.inject(CurrencyService).setCurrency('USD');
    repository.books.set([wishlistBook({ price: 21.9 })]);

    const harness = await render();
    const element = harness.routeNativeElement!;

    expect(element.querySelector('.wishlist__price')!.textContent).toContain('21,90');
    expect(element.querySelector('.wishlist__price')!.textContent).toContain('$');
    expect(element.querySelector('.wishlist__summary')!.textContent).toContain('$');
  });

  it('shows only wished books with their price and date', async () => {
    repository.books.set([
      wishlistBook({ price: 21.9 }),
      wishlistBook({ id: 'owned', ownership: 'owned', title: '1984' }),
    ]);

    const harness = await render();
    const element = harness.routeNativeElement!;

    expect(element.querySelectorAll('.wishlist__item').length).toBe(1);
    expect(element.querySelector('.wishlist__title')!.textContent).toContain('Rayuela');
    expect(element.querySelector('.wishlist__authors')!.textContent).toContain('Julio Cortázar');
    expect(element.querySelector('.wishlist__price')!.textContent).toContain('21,90');
    expect(element.querySelector('.wishlist__date')!.textContent).toContain('2026');
    expect(element.querySelector('.wishlist__item a')).toBeNull();
    expect(
      element.querySelector('.wishlist__actions .button')!.getAttribute('aria-label'),
    ).toContain('Rayuela');
    expect(element.querySelector('.link-button--danger')!.getAttribute('aria-label')).toContain(
      'Rayuela',
    );
  });

  it('shows a muted placeholder when a wished book has no synopsis', async () => {
    repository.books.set([wishlistBook()]);

    const harness = await render();
    const element = harness.routeNativeElement!;
    const placeholder = element.querySelector('.wishlist__synopsis--empty');

    expect(placeholder).not.toBeNull();
    expect(placeholder!.textContent).toContain('Sin sinopsis');
  });

  it('moves a wished book to the library without losing its data', async () => {
    repository.books.set([
      wishlistBook({
        price: 21.9,
        isbn13: '9788432221552',
        synopsis: 'Una novela que se puede leer en varios órdenes.',
        genres: ['classic'],
      }),
    ]);

    const harness = await render();
    const element = harness.routeNativeElement!;

    (element.querySelector('.wishlist__actions .button') as HTMLButtonElement).click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    const moved = repository.books()[0];
    expect(moved).toMatchObject({
      ownership: 'owned',
      readingStatus: 'pending',
      title: 'Rayuela',
      authors: ['Julio Cortázar'],
      price: 21.9,
      isbn13: '9788432221552',
      synopsis: 'Una novela que se puede leer en varios órdenes.',
      genres: ['classic'],
    });
    expect(element.querySelector('.wishlist__item')).toBeNull();
    expect(element.querySelector('.notice')!.textContent).toContain('Rayuela');
  });

  it('edits the price inline', async () => {
    repository.books.set([wishlistBook({ price: 21.9 })]);
    const harness = await render();
    const element = harness.routeNativeElement!;

    (element.querySelector('.wishlist__meta .link-button') as HTMLButtonElement).click();
    harness.detectChanges();

    const input = element.querySelector<HTMLInputElement>('.wishlist__price-form input')!;
    expect(input).not.toBeNull();

    input.value = '25.5';
    input.dispatchEvent(new Event('input'));
    harness.detectChanges();

    const form = element.querySelector<HTMLFormElement>('.wishlist__price-form')!;
    form.dispatchEvent(new Event('submit'));
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(repository.books()[0].price).toBe(25.5);
    expect(element.querySelector('.wishlist__price-form')).toBeNull();
    expect(document.activeElement).toBe(element.querySelector('.wishlist__meta .link-button'));
  });

  it('clears the price when the field is left empty', async () => {
    repository.books.set([wishlistBook({ price: 21.9 })]);
    const harness = await render();
    const element = harness.routeNativeElement!;

    (element.querySelector('.wishlist__meta .link-button') as HTMLButtonElement).click();
    harness.detectChanges();

    const input = element.querySelector<HTMLInputElement>('.wishlist__price-form input')!;
    input.value = '';
    input.dispatchEvent(new Event('input'));
    harness.detectChanges();

    const form = element.querySelector<HTMLFormElement>('.wishlist__price-form')!;
    form.dispatchEvent(new Event('submit'));
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(repository.books()[0].price).toBeUndefined();
    expect(element.querySelector('.wishlist__price')!.textContent).toContain('Sin precio');
  });

  it('keeps editing when the price cannot be saved', async () => {
    repository.books.set([wishlistBook({ price: 21.9 })]);
    vi.spyOn(repository, 'patchBook').mockRejectedValue(new Error('failed'));

    const harness = await render();
    const element = harness.routeNativeElement!;

    (element.querySelector('.wishlist__meta .link-button') as HTMLButtonElement).click();
    harness.detectChanges();

    const input = element.querySelector<HTMLInputElement>('.wishlist__price-form input')!;
    input.value = '25.5';
    input.dispatchEvent(new Event('input'));
    harness.detectChanges();

    const form = element.querySelector<HTMLFormElement>('.wishlist__price-form')!;
    form.dispatchEvent(new Event('submit'));
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(component(harness).priceError()).toBe(true);
    expect(element.querySelector('.wishlist__price-form')).not.toBeNull();
    expect(element.querySelector('.field__error')).not.toBeNull();
  });

  it('removes a book after confirming', async () => {
    repository.books.set([wishlistBook()]);
    const harness = await render();
    const element = harness.routeNativeElement!;

    (element.querySelector('.link-button--danger') as HTMLButtonElement).click();
    harness.detectChanges();

    (element.querySelector('app-confirm-dialog .button--primary') as HTMLButtonElement).click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(repository.books()).toHaveLength(0);
    expect(element.querySelector('.wishlist__item')).toBeNull();
  });

  it('shows an error when a book cannot be removed', async () => {
    repository.books.set([wishlistBook()]);
    vi.spyOn(repository, 'deleteBook').mockRejectedValue(new Error('failed'));

    const harness = await render();
    const element = harness.routeNativeElement!;

    (element.querySelector('.link-button--danger') as HTMLButtonElement).click();
    harness.detectChanges();

    (element.querySelector('app-confirm-dialog .button--primary') as HTMLButtonElement).click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(component(harness).actionError()).toBe(true);
    expect(element.querySelector('.field__error')).not.toBeNull();
    expect(repository.books()).toHaveLength(1);
  });

  it('shows the initialization error with a retry action', async () => {
    repository.initializationError.set(new Error('failed'));

    const harness = await render();
    const element = harness.routeNativeElement!;

    expect(element.querySelector('app-empty-state')).not.toBeNull();
    expect(element.querySelector('app-empty-state .button--primary')).not.toBeNull();
  });
});
