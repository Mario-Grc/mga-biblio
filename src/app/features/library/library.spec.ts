import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { createSampleLibrary } from '../../data/sample/sample-library';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { FakeLibraryRepository } from '../../testing/fake-library.repository';
import { Library } from './library';

describe('Library', () => {
  let repository: FakeLibraryRepository;

  beforeEach(async () => {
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
  });

  it('keeps the page heading for assistive tech without repeating the count', async () => {
    const sample = createSampleLibrary(new Date('2026-01-01T00:00:00.000Z'));
    repository.books.set(
      sample.books.slice(0, 2).map((book) => ({ ...book, cover: { kind: 'none' as const } })),
    );

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/library');
    harness.detectChanges();

    const element = harness.routeNativeElement!;
    const heading = element.querySelector('h1');

    expect(heading).not.toBeNull();
    expect(heading!.classList.contains('visually-hidden')).toBe(true);
    expect(element.querySelector('.library__shelf-actions')).toBeNull();
    expect(element.querySelector('.library__count')).toBeNull();
  });

  it('opens a shelf and links back to the whole library', async () => {
    const sample = createSampleLibrary(new Date('2026-01-01T00:00:00.000Z'));
    repository.books.set(
      sample.books.map((book) => ({ ...book, cover: { kind: 'none' as const } })),
    );
    repository.shelves.set(sample.shelves);

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/shelf/favorites');
    harness.detectChanges();

    const element = harness.routeNativeElement;
    expect(element).not.toBeNull();
    expect(element!.querySelector('.library__view-all')).not.toBeNull();
    expect(element!.querySelectorAll('.book').length).toBeGreaterThan(0);
    expect(element!.querySelector('h1')!.classList.contains('visually-hidden')).toBe(true);
    expect(element!.querySelector('.library__count')).toBeNull();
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

  it('shows the empty state when there are no books', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/library');
    harness.detectChanges();

    const element = harness.routeNativeElement;
    expect(element).not.toBeNull();
    expect(element!.querySelector('app-empty-state')).not.toBeNull();
    expect(element!.querySelector('.button--primary')).not.toBeNull();
  });
});
