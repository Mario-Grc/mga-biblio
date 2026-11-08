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
  });

  it('shows the empty state when there are no books', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/library');
    harness.detectChanges();

    const element = harness.routeNativeElement;
    expect(element).not.toBeNull();
    expect(element!.querySelector('app-empty-state')).not.toBeNull();
    expect(element!.querySelector('.library__action')).not.toBeNull();
  });
});
