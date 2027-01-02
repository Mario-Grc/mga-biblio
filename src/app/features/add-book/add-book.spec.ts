import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router, RouterOutlet } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import type { BookMetadata, MetadataProvider } from '../../core/metadata/metadata';
import { METADATA_PROVIDERS } from '../../core/metadata/metadata.providers';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { ScannerService } from '../../core/scanner/scanner';
import { FakeLibraryRepository } from '../../testing/fake-library.repository';
import { FakeScannerService } from '../../testing/fake-scanner.service';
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

function provider(book: BookMetadata): MetadataProvider {
  return {
    id: 'openLibrary',
    labelKey: 'settings.sources.openLibrary',
    descriptionKey: 'settings.sources.openLibraryDescription',
    proprietary: false,
    lookupByIsbn: async () => book,
    search: async () => [],
    lookupCoversByIsbn: async () => [],
  };
}

describe('AddBook', () => {
  let repository: FakeLibraryRepository;
  let metadataProviders: MetadataProvider[];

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
        { provide: ScannerService, useClass: FakeScannerService },
        { provide: METADATA_PROVIDERS, useValue: (metadataProviders = []) },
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

  it('keeps the continuous scan session when switching tabs', async () => {
    const fixture = TestBed.createComponent(AddBook);
    fixture.detectChanges();

    fixture.componentInstance.selectTab('scan');
    fixture.detectChanges();
    await fixture.whenStable();

    const toggle = fixture.nativeElement.querySelector(
      'input[role="switch"]',
    ) as HTMLInputElement | null;
    toggle?.click();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    scanner.emit('9788497592208');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.scan-session__row')).toHaveLength(1);

    fixture.componentInstance.selectTab('search');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-scan-panel')).toBeNull();

    fixture.componentInstance.selectTab('scan');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const toggleAfter = fixture.nativeElement.querySelector(
      'input[role="switch"]',
    ) as HTMLInputElement | null;
    expect(scanner.started()).toBe(true);
    expect(toggleAfter?.checked).toBe(true);
    expect(fixture.nativeElement.querySelectorAll('.scan-session__row')).toHaveLength(1);
  });

  it('completes a scanned book from its session row and assigns a shelf', async () => {
    const fixture = TestBed.createComponent(AddBook);
    fixture.detectChanges();

    fixture.componentInstance.selectTab('scan');
    fixture.detectChanges();
    await fixture.whenStable();

    const toggle = fixture.nativeElement.querySelector(
      'input[role="switch"]',
    ) as HTMLInputElement | null;
    toggle?.click();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    scanner.emit('9788497592208');
    await fixture.whenStable();
    fixture.detectChanges();

    const buttons = fixture.nativeElement.querySelectorAll(
      '.scan-session__row button',
    ) as NodeListOf<HTMLButtonElement>;
    const complete = [...buttons].find((button) =>
      button.textContent?.includes('addBook.scanComplete'),
    );
    complete?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const add = fixture.componentInstance;
    expect(add.sessionBook()?.isbn13).toBe('9788497592208');
    expect(fixture.nativeElement.querySelector('app-scan-panel')).toBeNull();

    add.sessionModel.update((draft) => ({
      ...draft,
      title: 'Libro escaneado',
      authors: 'Autora Uno',
    }));
    add.sessionShelfIds.set(['shelf-1']);
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('section form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();

    const repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
    expect(repository.books()[0]).toMatchObject({
      title: 'Libro escaneado',
      authors: ['Autora Uno'],
      shelfIds: ['shelf-1'],
      review: 'pending-lookup',
    });
    expect(add.sessionBook()).toBeNull();
    expect(add.tab()).toBe('scan');
    expect(fixture.nativeElement.querySelector('.scan-session__row')?.textContent).toContain(
      'Libro escaneado',
    );
  });

  it('refreshes the session row when closing the edit after a cover change', async () => {
    const fixture = TestBed.createComponent(AddBook);
    fixture.detectChanges();

    fixture.componentInstance.selectTab('scan');
    fixture.detectChanges();
    await fixture.whenStable();

    const toggle = fixture.nativeElement.querySelector(
      'input[role="switch"]',
    ) as HTMLInputElement | null;
    toggle?.click();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    scanner.emit('9788497592208');
    await fixture.whenStable();
    fixture.detectChanges();

    const repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
    const book = repository.books()[0];
    expect(book.review).toBe('pending-lookup');

    const add = fixture.componentInstance;
    add.openSessionEdit(book);
    fixture.detectChanges();

    // What the cover editor does on a successful upload, without submitting
    // the session form afterwards.
    await repository.patchBook(book.id, {
      cover: { kind: 'remote', url: 'https://example.org/cover.jpg' },
      review: undefined,
    });

    add.closeSessionEdit();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const rowText = fixture.nativeElement.querySelector('.scan-session__row')?.textContent ?? '';
    expect(rowText).toContain('addBook.scanStatusAdded');
    expect(rowText).not.toContain('addBook.scanComplete');
  });

  it('creates nothing when the modal is destroyed with a lookup in flight', async () => {
    let resolveLookup: (book: BookMetadata) => void = () => undefined;
    const looking = new Promise<BookMetadata>((resolve) => {
      resolveLookup = resolve;
    });
    metadataProviders.push({
      ...provider(metadata()),
      search: async () => [],
      lookupCoversByIsbn: async () => [],
      lookupByIsbn: async () => looking,
    });

    const fixture = TestBed.createComponent(AddBook);
    fixture.detectChanges();

    fixture.componentInstance.selectTab('scan');
    fixture.detectChanges();
    await fixture.whenStable();

    const toggle = fixture.nativeElement.querySelector(
      'input[role="switch"]',
    ) as HTMLInputElement | null;
    toggle?.click();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    scanner.emit('9788497592208');
    await new Promise((resolve) => setTimeout(resolve, 0));

    fixture.destroy();
    resolveLookup(metadata());
    await new Promise((resolve) => setTimeout(resolve, 0));

    const repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
    expect(repository.books()).toHaveLength(0);
  });

  it('mounts the scan panel only on the scan tab and moves a scanned ISBN to manual without sources', async () => {
    const fixture = TestBed.createComponent(AddBook);
    fixture.detectChanges();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    expect(scanner.started()).toBe(false);
    expect(fixture.nativeElement.querySelector('app-scan-panel')).toBeNull();

    fixture.componentInstance.selectTab('scan');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(scanner.started()).toBe(true);
    expect(fixture.nativeElement.querySelector('.scan__viewport')).not.toBeNull();

    scanner.emit('9788497592208');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(scanner.started()).toBe(false);
    expect(fixture.componentInstance.tab()).toBe('manual');
    expect(fixture.componentInstance.manualModel().isbn).toBe('9788497592208');
    expect(fixture.componentInstance.manualNotice()).toBe('addBook.noSources');

    const heading = fixture.nativeElement.querySelector('.panel h2') as HTMLElement;
    expect(document.activeElement).toBe(heading);
  });

  it('moves to search from the scanner fallback and focuses the search field', async () => {
    const fixture = TestBed.createComponent(AddBook);
    fixture.detectChanges();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    fixture.componentInstance.selectTab('scan');
    fixture.detectChanges();
    await fixture.whenStable();

    scanner.fail('permission-denied');
    fixture.detectChanges();

    const buttons = fixture.nativeElement.querySelectorAll(
      '.notice__actions button',
    ) as NodeListOf<HTMLButtonElement>;

    buttons[1].click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.tab()).toBe('search');
    expect(document.activeElement).toBe(
      fixture.nativeElement.querySelector('input[type="search"]'),
    );
  });

  it('looks up a scanned ISBN and opens the full review form', async () => {
    metadataProviders.push(provider(metadata()));

    const fixture = TestBed.createComponent(AddBook);
    fixture.detectChanges();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    fixture.componentInstance.selectTab('scan');
    fixture.detectChanges();
    await fixture.whenStable();

    scanner.emit('9788497592208');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.reviewing()).toBe(true);
    expect(fixture.componentInstance.reviewSource()).toBe('scan');
    expect(fixture.componentInstance.reviewModel().title).toBe('Cien años de soledad');
    expect(fixture.componentInstance.reviewBackLabel()).toBe('addBook.backToScan');
    expect(scanner.started()).toBe(false);

    fixture.componentInstance.backToResults();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.reviewing()).toBe(false);
    expect(fixture.componentInstance.tab()).toBe('scan');
    expect(scanner.started()).toBe(true);
  });

  it('stops the camera while the added notice is visible and resumes afterwards', async () => {
    metadataProviders.push(provider(metadata()));

    const fixture = TestBed.createComponent(AddBook);
    fixture.detectChanges();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    fixture.componentInstance.selectTab('scan');
    fixture.detectChanges();
    await fixture.whenStable();

    scanner.emit('9788497592208');
    await fixture.whenStable();
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.added()).not.toBeNull();
    expect(scanner.started()).toBe(false);
    expect(fixture.nativeElement.querySelector('app-scan-panel')).toBeNull();

    fixture.componentInstance.continueAdding();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(scanner.started()).toBe(true);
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
        genres: [],
        source: 'manual',
        addedAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.form-notice')).not.toBeNull();

    const notice = fixture.nativeElement.querySelector('.form-notice')!;
    const cover = fixture.nativeElement.querySelector('.cover-field')!;
    expect(notice.compareDocumentPosition(cover) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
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
      genres: ['magical-realism'],
      source: 'search',
    });
    expect(fixture.componentInstance.reviewing()).toBe(false);
  });

  it('toggles the suggested genres in the review form', () => {
    const fixture = TestBed.createComponent(AddBook);
    fixture.detectChanges();
    fixture.componentInstance.openReview(metadata());

    expect(fixture.componentInstance.reviewModel().genres).toEqual(['magical-realism']);

    fixture.componentInstance.toggleReviewGenre('classic');
    fixture.componentInstance.toggleReviewGenre('magical-realism');

    expect(fixture.componentInstance.reviewModel().genres).toEqual(['classic']);
  });

  it('toggles genres in the manual form', () => {
    const fixture = TestBed.createComponent(AddBook);
    fixture.detectChanges();
    fixture.componentInstance.selectTab('manual');

    fixture.componentInstance.toggleManualGenre('poetry');
    expect(fixture.componentInstance.manualModel().genres).toEqual(['poetry']);

    fixture.componentInstance.toggleManualGenre('poetry');
    expect(fixture.componentInstance.manualModel().genres).toEqual([]);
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

describe('AddBook destination', () => {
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
        provideRouter([{ path: 'add', component: AddBook }]),
        { provide: LibraryRepository, useClass: FakeLibraryRepository },
        { provide: ScannerService, useClass: FakeScannerService },
        { provide: METADATA_PROVIDERS, useValue: [] },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  async function render(url: string): Promise<AddBook> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    harness.detectChanges();

    return harness.routeDebugElement!.componentInstance as AddBook;
  }

  it('preselects the wishlist when the modal opens from it', async () => {
    const add = await render('/add?destination=wishlist');

    expect(add.manualModel().ownership).toBe('wishlist');
  });

  it('keeps the library as destination by default', async () => {
    const add = await render('/add');

    expect(add.manualModel().ownership).toBe('owned');
  });

  it('keeps the destination when a found book goes to review', async () => {
    const add = await render('/add?destination=wishlist');

    add.openReview(metadata());

    expect(add.reviewModel().ownership).toBe('wishlist');
  });
});

@Component({
  imports: [RouterOutlet],
  selector: 'app-test-modal-host',
  template: '<router-outlet /><router-outlet name="modal" />',
})
class ModalHost {}

@Component({ selector: 'app-test-page', template: '' })
class TestPage {}

describe('AddBook added notice', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ModalHost,
        TranslocoTestingModule.forRoot({
          langs: { es: {}, en: {} },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([
          { path: 'wishlist', component: TestPage },
          { path: 'library', component: TestPage },
          { path: 'settings', component: TestPage },
          { path: 'add', outlet: 'modal', component: AddBook },
        ]),
        { provide: LibraryRepository, useClass: FakeLibraryRepository },
        { provide: ScannerService, useClass: FakeScannerService },
        { provide: METADATA_PROVIDERS, useValue: [] },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('closes the modal when going to the list of the added book', async () => {
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(ModalHost);
    await router.navigateByUrl('/wishlist(modal:add)?destination=wishlist');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const add = fixture.debugElement.query(By.directive(AddBook)).componentInstance as AddBook;
    add.added.set({
      id: 'new',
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
    });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const link = element.querySelector('.notice__actions a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/wishlist?q=Rayuela');

    link.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(router.url).toBe('/wishlist?q=Rayuela');
    expect(element.querySelector('dialog.add')).toBeNull();
  });

  it('closes the modal when opening settings from the no-sources notice', async () => {
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(ModalHost);
    await router.navigateByUrl('/library(modal:add)');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const link = element.querySelector('.panel .notice a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/settings');

    link.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(router.url).toBe('/settings');
    expect(element.querySelector('dialog.add')).toBeNull();
  });
});
