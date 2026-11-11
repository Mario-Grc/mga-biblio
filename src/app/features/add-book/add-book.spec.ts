import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import type { BookMetadata } from '../../core/metadata/metadata';
import { METADATA_PROVIDERS } from '../../core/metadata/metadata.providers';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { FakeLibraryRepository } from '../../testing/fake-library.repository';
import { AddBook } from './add-book';

function metadata(overrides: Partial<BookMetadata> = {}): BookMetadata {
  return {
    title: 'Cien años de soledad',
    authors: ['Gabriel García Márquez'],
    isbn13: '9788497592208',
    publisher: 'Sudamericana',
    publishedYear: 1967,
    pages: 471,
    language: 'es',
    coverUrl: 'https://example.com/cover.jpg',
    subjects: ['Magical realism'],
    ...overrides,
  };
}

describe('AddBook', () => {
  let repository: FakeLibraryRepository;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        AddBook,
        TranslocoTestingModule.forRoot({
          langs: { es: {}, en: {} },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: LibraryRepository, useClass: FakeLibraryRepository },
        { provide: METADATA_PROVIDERS, useValue: [] },
      ],
    }).compileComponents();

    repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('opens on the search tab and explains that there are no sources', () => {
    const fixture = TestBed.createComponent(AddBook);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.add')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.tabs')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.notice')).not.toBeNull();
  });

  it('saves a manual book with the typed data', async () => {
    const fixture = TestBed.createComponent(AddBook);
    fixture.detectChanges();

    fixture.componentInstance.selectTab('manual');
    fixture.detectChanges();

    const inputs = fixture.nativeElement.querySelectorAll(
      '.form-grid input',
    ) as NodeListOf<HTMLInputElement>;
    const title = inputs[0];
    const authors = fixture.nativeElement.querySelector(
      '.form-grid textarea',
    ) as HTMLTextAreaElement;
    title.value = 'Cien años de soledad';
    title.dispatchEvent(new Event('input'));
    authors.value = 'Gabriel García Márquez';
    authors.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    expect(repository.books()).toHaveLength(1);
    expect(repository.books()[0]).toMatchObject({
      title: 'Cien años de soledad',
      authors: ['Gabriel García Márquez'],
      source: 'manual',
      ownership: 'owned',
    });
  });

  it('warns about an existing book with the same ISBN without blocking it', () => {
    repository.books.set([]);

    const fixture = TestBed.createComponent(AddBook);
    fixture.detectChanges();
    fixture.componentInstance.selectTab('manual');
    fixture.componentInstance.manualModel.update((model) => ({
      ...model,
      title: 'Otra copia',
      authors: 'Gabriel García Márquez',
      isbn: '9788497592208',
    }));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.form-notice')).toBeNull();

    repository.books.set([
      {
        id: 'existing',
        title: 'Cien años de soledad',
        authors: ['Gabriel García Márquez'],
        isbn13: '9788497592208',
        cover: { kind: 'none' },
        ownership: 'owned',
        readingStatus: 'read',
        shelfIds: [],
        tags: [],
        source: 'manual',
        addedAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.form-notice')).not.toBeNull();
  });

  it('opens a prefilled review and saves the edited data', async () => {
    repository.books.set([]);

    const fixture = TestBed.createComponent(AddBook);
    fixture.detectChanges();
    fixture.componentInstance.openReview(metadata());
    fixture.detectChanges();

    expect(fixture.componentInstance.reviewing()).toBe(true);
    expect(fixture.nativeElement.querySelector('.tabs')).toBeNull();

    const title = fixture.nativeElement.querySelector('.form-grid input') as HTMLInputElement;
    expect(title.value).toBe('Cien años de soledad');

    title.value = 'Cien años de soledad (revisada)';
    title.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    expect(repository.books()).toHaveLength(1);
    expect(repository.books()[0]).toMatchObject({
      title: 'Cien años de soledad (revisada)',
      authors: ['Gabriel García Márquez'],
      isbn13: '9788497592208',
      cover: { kind: 'remote', url: 'https://example.com/cover.jpg' },
      genre: { kind: 'key', key: 'magical-realism' },
      source: 'search',
    });
    expect(fixture.componentInstance.reviewing()).toBe(false);
  });

  it('does not save a review without authors', async () => {
    repository.books.set([]);

    const fixture = TestBed.createComponent(AddBook);
    fixture.detectChanges();
    fixture.componentInstance.openReview(metadata({ authors: [] }));
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(repository.books()).toHaveLength(0);
    expect(fixture.nativeElement.querySelector('.field__error')).not.toBeNull();
  });

  it('returns to the results when going back from the review', () => {
    repository.books.set([]);

    const fixture = TestBed.createComponent(AddBook);
    fixture.detectChanges();
    fixture.componentInstance.openReview(metadata());
    fixture.detectChanges();

    fixture.componentInstance.backToResults();
    fixture.detectChanges();

    expect(fixture.componentInstance.reviewing()).toBe(false);
    expect(fixture.nativeElement.querySelector('.tabs')).not.toBeNull();
  });

  it('flags a reviewed book without a cover as incomplete', async () => {
    repository.books.set([]);

    const fixture = TestBed.createComponent(AddBook);
    fixture.detectChanges();
    fixture.componentInstance.openReview(metadata({ coverUrl: undefined }));
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    expect(repository.books()).toHaveLength(1);
    expect(repository.books()[0]).toMatchObject({
      cover: { kind: 'none' },
      review: 'incomplete',
    });
  });

  it('clears the shelves when a review is saved to the wishlist', async () => {
    repository.books.set([]);

    const fixture = TestBed.createComponent(AddBook);
    fixture.detectChanges();
    fixture.componentInstance.openReview(metadata());
    fixture.componentInstance.toggleReviewShelf({ id: 'favorites', checked: true });
    fixture.componentInstance.reviewModel.update((model) => ({
      ...model,
      ownership: 'wishlist',
      readingStatus: 'reading',
    }));
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    expect(repository.books()).toHaveLength(1);
    expect(repository.books()[0]).toMatchObject({
      ownership: 'wishlist',
      readingStatus: 'pending',
      shelfIds: [],
    });
  });

  it('removes the source cover and marks the book as incomplete', async () => {
    repository.books.set([]);

    const fixture = TestBed.createComponent(AddBook);
    fixture.detectChanges();
    fixture.componentInstance.openReview(metadata());
    fixture.detectChanges();
    fixture.componentInstance.clearReviewCover();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.cover-field__preview')).toBeNull();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    expect(repository.books()).toHaveLength(1);
    expect(repository.books()[0]).toMatchObject({
      cover: { kind: 'none' },
      review: 'incomplete',
    });
  });
});
