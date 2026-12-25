import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { createSampleLibrary } from '../../data/sample/sample-library';
import { LibraryRepository } from '../../core/repositories/library.repository';
import {
  COVER_ONLY_STORAGE_KEY,
  GRID_SIZE_STORAGE_KEY,
  LIBRARY_VIEW_STORAGE_KEY,
  MOSAIC_HIDE_UNKNOWN_STORAGE_KEY,
} from '../../core/preferences/library-view';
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

  it('shows the books being read first in the plain library', async () => {
    const sample = createSampleLibrary(new Date('2026-01-01T00:00:00.000Z'));
    const base = { ...sample.books[0], cover: { kind: 'none' as const } };
    repository.books.set([
      {
        ...base,
        id: 'older',
        title: 'Older reading',
        readingStatus: 'reading',
        progressPage: 10,
        pages: 100,
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        ...base,
        id: 'newer',
        title: 'Newer reading',
        readingStatus: 'reading',
        progressPage: 50,
        pages: 200,
        updatedAt: '2026-06-01T00:00:00.000Z',
      },
      {
        ...base,
        id: 'read',
        title: 'Already read',
        readingStatus: 'read',
        progressPage: undefined,
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
      {
        ...base,
        id: 'no-page',
        title: 'No page yet',
        readingStatus: 'reading',
        progressPage: undefined,
        pages: 150,
        updatedAt: '2025-01-01T00:00:00.000Z',
      },
    ]);

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/library');
    harness.detectChanges();

    const element = harness.routeNativeElement!;
    const cards = element.querySelectorAll('.reading-now-card');

    expect(element.querySelector('.library__reading-now-title')).not.toBeNull();
    expect(cards).toHaveLength(3);
    expect(cards[0].querySelector('.reading-now-card__title')!.textContent).toContain(
      'Newer reading',
    );
    expect(cards[0].querySelector('.reading-now-card__percent')).not.toBeNull();
    expect(cards[0].querySelector('[role="progressbar"]')).not.toBeNull();
    expect(cards[2].querySelector('.reading-now-card__meta')!.textContent).toContain(
      'library.progressNone',
    );
    expect(cards[2].querySelector('.reading-now-card__percent')).toBeNull();
    expect(cards[2].querySelector('[role="progressbar"]')).toBeNull();
  });

  it('hides reading now with a search, a status tab or inside a shelf', async () => {
    const sample = createSampleLibrary(new Date('2026-01-01T00:00:00.000Z'));
    const base = { ...sample.books[0], cover: { kind: 'none' as const } };
    repository.books.set([
      {
        ...base,
        id: 'reading',
        title: 'Reading book',
        readingStatus: 'reading',
        progressPage: 10,
        pages: 100,
        shelfIds: ['favorites'],
      },
    ]);
    repository.shelves.set(sample.shelves);

    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/library');
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('.library__reading-now')).not.toBeNull();

    await harness.navigateByUrl('/library?q=reading');
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('.library__reading-now')).toBeNull();

    await harness.navigateByUrl('/library?status=reading');
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('.library__reading-now')).toBeNull();

    await harness.navigateByUrl('/shelf/favorites');
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('.library__reading-now')).toBeNull();
  });

  it('updates the progress from a reading now card', async () => {
    const sample = createSampleLibrary(new Date('2026-01-01T00:00:00.000Z'));
    const book = {
      ...sample.books[0],
      cover: { kind: 'none' as const },
      readingStatus: 'reading' as const,
      progressPage: 50,
      pages: 200,
    };
    repository.books.set([book]);

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/library');
    harness.detectChanges();

    const element = harness.routeNativeElement!;
    element.querySelector<HTMLButtonElement>('.reading-now-card__actions .button')!.click();
    harness.detectChanges();

    const pageInput = element.querySelector<HTMLInputElement>(
      'app-progress-dialog input[type="number"]',
    )!;
    expect(pageInput).not.toBeNull();

    pageInput.value = '60';
    pageInput.dispatchEvent(new Event('input'));
    harness.detectChanges();

    element
      .querySelector<HTMLFormElement>('app-progress-dialog form')!
      .dispatchEvent(new Event('submit'));
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(repository.books()[0].progressPage).toBe(60);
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

  it('renders covers in the page-sized mosaic and remembers the view', async () => {
    const sample = createSampleLibrary(new Date('2026-01-01T00:00:00.000Z'));
    repository.books.set([
      { ...sample.books[0], cover: { kind: 'none' as const } },
      { ...sample.books[8], cover: { kind: 'none' as const } },
    ]);

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/library');
    harness.detectChanges();

    const element = harness.routeNativeElement!;
    element.querySelectorAll<HTMLDetailsElement>('details')[1].open = true;
    element.querySelector<HTMLInputElement>('input[name="library-view"][value="mosaic"]')!.click();
    harness.detectChanges();

    const grid = element.querySelector('.library__grid--mosaic');
    expect(grid).not.toBeNull();
    expect(grid!.getAttribute('aria-describedby')).toBe('library-mosaic-description');
    expect(element.querySelectorAll('.book').length).toBe(2);
    expect(element.querySelector('.book__details')).toBeNull();
    expect(element.querySelector('input[name="grid-size"]')).toBeNull();

    const spans = Array.from(element.querySelectorAll('.book')).map((item) =>
      item.getAttribute('data-span'),
    );
    expect(spans.sort()).toEqual(['3', '9']);

    const labels = Array.from(element.querySelectorAll('.book__link')).map((link) =>
      link.getAttribute('aria-label'),
    );
    expect(labels.some((label) => label?.includes(sample.books[0].title))).toBe(true);
    expect(labels.some((label) => label?.includes(sample.books[8].title))).toBe(true);
    expect(labels.every((label) => label?.includes('library.mosaicPageMany'))).toBe(true);
    expect(localStorage.getItem(LIBRARY_VIEW_STORAGE_KEY)).toBe('mosaic');

    element.querySelector<HTMLInputElement>('input[name="library-view"][value="grid"]')!.click();
    harness.detectChanges();

    expect(element.querySelector('.library__grid--mosaic')).toBeNull();
    expect(element.querySelector('input[name="grid-size"]')).not.toBeNull();
    expect(localStorage.getItem(LIBRARY_VIEW_STORAGE_KEY)).toBe('grid');
  });

  it('can hide books without a page count in the mosaic', async () => {
    const sample = createSampleLibrary(new Date('2026-01-01T00:00:00.000Z'));
    repository.books.set([
      { ...sample.books[0], cover: { kind: 'none' as const } },
      { ...sample.books[1], pages: undefined, cover: { kind: 'none' as const } },
    ]);

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/library');
    harness.detectChanges();

    const element = harness.routeNativeElement!;
    element.querySelectorAll<HTMLDetailsElement>('details')[1].open = true;
    element.querySelector<HTMLInputElement>('input[name="library-view"][value="mosaic"]')!.click();
    harness.detectChanges();

    element.querySelector<HTMLInputElement>('[role="switch"]')!.click();
    harness.detectChanges();

    expect(element.querySelectorAll('.book').length).toBe(1);
    expect(element.querySelector('.book__link')!.getAttribute('aria-label')).toContain(
      sample.books[0].title,
    );
    expect(element.querySelector('.library__mosaic-note p')!.textContent).toContain(
      'library.mosaicHiddenOne',
    );
    expect(localStorage.getItem(MOSAIC_HIDE_UNKNOWN_STORAGE_KEY)).toBe('true');

    element.querySelector<HTMLButtonElement>('.library__mosaic-note .link-button')!.click();
    harness.detectChanges();

    expect(element.querySelectorAll('.book').length).toBe(2);
    expect(element.querySelector('.library__mosaic-note')).toBeNull();
    expect(localStorage.getItem(MOSAIC_HIDE_UNKNOWN_STORAGE_KEY)).toBe('false');
  });

  it('shows a specific empty state when every visible book is hidden by the page filter', async () => {
    const sample = createSampleLibrary(new Date('2026-01-01T00:00:00.000Z'));
    repository.books.set([
      { ...sample.books[0], pages: undefined, cover: { kind: 'none' as const } },
    ]);

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/library');
    harness.detectChanges();

    const element = harness.routeNativeElement!;
    element.querySelectorAll<HTMLDetailsElement>('details')[1].open = true;
    element.querySelector<HTMLInputElement>('input[name="library-view"][value="mosaic"]')!.click();
    harness.detectChanges();

    element.querySelector<HTMLInputElement>('[role="switch"]')!.click();
    harness.detectChanges();

    expect(element.querySelector('.library__grid--mosaic')).toBeNull();
    expect(element.querySelector('app-empty-state')!.textContent).toContain(
      'library.mosaicEmptyTitle',
    );

    element.querySelector<HTMLButtonElement>('app-empty-state button')!.click();
    harness.detectChanges();

    expect(element.querySelector('.library__grid--mosaic')).not.toBeNull();
    expect(localStorage.getItem(MOSAIC_HIDE_UNKNOWN_STORAGE_KEY)).toBe('false');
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

  it('renders the library in batches and loads more on demand', async () => {
    const sample = createSampleLibrary(new Date('2026-01-01T00:00:00.000Z'));
    repository.books.set(
      Array.from({ length: 60 }, (_, index) => ({
        ...sample.books[0],
        id: `book-${index}`,
        cover: { kind: 'none' as const },
      })),
    );

    const harness = await RouterTestingHarness.create();
    const component = (await harness.navigateByUrl('/library')) as Library;
    harness.detectChanges();

    const element = harness.routeNativeElement!;
    expect(element.querySelectorAll('.book').length).toBe(48);
    expect(element.querySelector('.library__load-more')).not.toBeNull();

    component.loadMore();
    harness.detectChanges();

    expect(element.querySelectorAll('.book').length).toBe(60);
    expect(element.querySelector('.library__load-more')).toBeNull();
  });

  it('inverts the sort direction in the URL and back', async () => {
    const sample = createSampleLibrary(new Date('2026-01-01T00:00:00.000Z'));
    repository.books.set([
      { ...sample.books[0], id: 'short', pages: 100, cover: { kind: 'none' as const } },
      { ...sample.books[1], id: 'long', pages: 900, cover: { kind: 'none' as const } },
    ]);

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/library?sort=pages');
    harness.detectChanges();

    const element = harness.routeNativeElement!;
    const router = TestBed.inject(Router);
    const order = () =>
      Array.from(element.querySelectorAll<HTMLAnchorElement>('.book__link')).map((link) =>
        link.getAttribute('href'),
      );

    // Pages sort longest first by default, so `dir` stays out of the URL.
    expect(order()).toEqual(['/book/long', '/book/short']);
    expect(router.url).not.toContain('dir=');

    element.querySelector<HTMLButtonElement>('.library__sort-direction')!.click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(order()).toEqual(['/book/short', '/book/long']);
    expect(router.url).toContain('dir=asc');

    element.querySelector<HTMLButtonElement>('.library__sort-direction')!.click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(order()).toEqual(['/book/long', '/book/short']);
    expect(router.url).not.toContain('dir=');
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
