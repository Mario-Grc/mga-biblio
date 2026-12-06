import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { createSampleLibrary } from '../../data/sample/sample-library';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { COVER_ONLY_STORAGE_KEY, GRID_SIZE_STORAGE_KEY } from '../../core/preferences/library-view';
import { FakeLibraryRepository } from '../../testing/fake-library.repository';
import { Library } from './library';

describe('Library', () => {
  let repository: FakeLibraryRepository;

  beforeEach(async () => {
    localStorage.clear();

    await TestBed.configureTestingModule({
      imports: [
        Library,
        TranslocoTestingModule.forRoot({
          langs: { es: {}, en: {} },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter(
          [
            { path: 'library', component: Library },
            { path: 'shelf/:id', component: Library },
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

  it('renders the books of the local library', async () => {
    const sample = createSampleLibrary(new Date('2026-01-01T00:00:00.000Z'));
    repository.books.set(
      sample.books.slice(0, 2).map((book) => ({ ...book, cover: { kind: 'none' as const } })),
    );

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/library');
    harness.detectChanges();

    const element = harness.routeNativeElement;
    expect(element).not.toBeNull();
    expect(element!.querySelectorAll('.book').length).toBe(2);
    expect(element!.querySelector<HTMLAnchorElement>('.book__link')!.getAttribute('href')).toBe(
      `/book/${sample.books[0].id}`,
    );
  });

  it('keeps the page heading for assistive tech on the library and its shelves', async () => {
    const sample = createSampleLibrary(new Date('2026-01-01T00:00:00.000Z'));
    repository.books.set(
      sample.books.map((book) => ({ ...book, cover: { kind: 'none' as const } })),
    );
    repository.shelves.set(sample.shelves);

    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/library');
    harness.detectChanges();

    const library = harness.routeNativeElement!;
    expect(library.querySelector('h1')!.classList.contains('visually-hidden')).toBe(true);

    await harness.navigateByUrl('/shelf/favorites');
    harness.detectChanges();

    const shelf = harness.routeNativeElement!;
    expect(shelf.querySelector('h1')!.classList.contains('visually-hidden')).toBe(true);
  });

  it('shows only the books that need details in the review view', async () => {
    const sample = createSampleLibrary(new Date('2026-01-01T00:00:00.000Z'));
    repository.books.set([
      { ...sample.books[0], review: 'incomplete', cover: { kind: 'none' } },
      { ...sample.books[1], review: undefined, cover: { kind: 'none' } },
    ]);

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/library');
    harness.detectChanges();

    expect(harness.routeNativeElement!.querySelector('.library__review')).not.toBeNull();

    await harness.navigateByUrl('/library?review=1');
    harness.detectChanges();

    expect(harness.routeNativeElement!.querySelectorAll('.book').length).toBe(1);
  });

  it('shows only covers with the chosen grid size', async () => {
    const sample = createSampleLibrary(new Date('2026-01-01T00:00:00.000Z'));
    repository.books.set(
      sample.books.slice(0, 2).map((book) => ({ ...book, cover: { kind: 'none' as const } })),
    );
    repository.loans.set([
      {
        id: 'loan-1',
        bookId: sample.books[0].id,
        direction: 'lent',
        person: 'Ana',
        since: '2026-01-01',
      },
    ]);

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/library');
    harness.detectChanges();

    const element = harness.routeNativeElement!;
    element.querySelectorAll<HTMLDetailsElement>('details')[1].open = true;

    element.querySelector<HTMLInputElement>('input[name="grid-size"][value="large"]')!.click();
    harness.detectChanges();

    const grid = element.querySelector('.library__grid');
    expect(grid!.getAttribute('data-grid-size')).toBe('large');
    expect(localStorage.getItem(GRID_SIZE_STORAGE_KEY)).toBe('large');

    element.querySelector<HTMLInputElement>('[role="switch"]')!.click();
    harness.detectChanges();

    expect(element.querySelector('.book__details')!.classList.contains('visually-hidden')).toBe(
      true,
    );
    expect(sample.books.slice(0, 2).map((book) => book.title)).toContain(
      element.querySelector('.book__title')!.textContent,
    );
    expect(element.querySelector('.cover__badge')).not.toBeNull();
    expect(localStorage.getItem(COVER_ONLY_STORAGE_KEY)).toBe('true');
  });

  it('filters by any of the selected genres', async () => {
    const sample = createSampleLibrary(new Date('2026-01-01T00:00:00.000Z'));
    repository.books.set([
      { ...sample.books[0], genres: ['classic'], cover: { kind: 'none' } },
      { ...sample.books[1], genres: ['mystery', 'historical'], cover: { kind: 'none' } },
      { ...sample.books[2], genres: ['poetry'], cover: { kind: 'none' } },
    ]);

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/library?genre=historical&genre=classic');
    harness.detectChanges();

    expect(harness.routeNativeElement!.querySelectorAll('.book').length).toBe(2);
  });

  it('ignores unknown genres in the URL', async () => {
    const sample = createSampleLibrary(new Date('2026-01-01T00:00:00.000Z'));
    repository.books.set([
      { ...sample.books[0], genres: ['classic'], cover: { kind: 'none' } },
      { ...sample.books[1], genres: ['mystery', 'historical'], cover: { kind: 'none' } },
    ]);

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/library?genre=unknown&genre=classic');
    harness.detectChanges();

    expect(harness.routeNativeElement!.querySelectorAll('.book').length).toBe(1);
  });

  it('offers every genre present in the library', async () => {
    const sample = createSampleLibrary(new Date('2026-01-01T00:00:00.000Z'));
    repository.books.set([
      { ...sample.books[0], genres: ['classic'], cover: { kind: 'none' } },
      { ...sample.books[1], genres: ['mystery', 'historical'], cover: { kind: 'none' } },
    ]);

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/library');
    harness.detectChanges();

    const element = harness.routeNativeElement!;
    element.querySelectorAll<HTMLDetailsElement>('details')[1].open = true;
    harness.detectChanges();

    const genreGroup = element.querySelectorAll('.filters__group')[0];
    const genreInputs = genreGroup.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    expect(genreInputs.length).toBe(3);
  });

  it('shows the empty state when there are no books', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/library');
    harness.detectChanges();

    const element = harness.routeNativeElement;
    expect(element).not.toBeNull();
    expect(element!.querySelector('app-empty-state')).not.toBeNull();
    // The modal outlet stays at the root so the library remains behind the dialog.
    expect(
      element!.querySelector<HTMLAnchorElement>('.button--primary')!.getAttribute('href'),
    ).toBe('/library(modal:add)');
  });
});
