import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { createBook } from '../../../core/library/book-factory';
import type { BookMetadata, MetadataProvider } from '../../../core/metadata/metadata';
import { METADATA_PROVIDERS } from '../../../core/metadata/metadata.providers';
import { LibraryRepository } from '../../../core/repositories/library.repository';
import { ScannerService } from '../../../core/scanner/scanner';
import { FakeLibraryRepository } from '../../../testing/fake-library.repository';
import { FakeScannerService } from '../../../testing/fake-scanner.service';
import { ScanPanel } from './scan-panel';
import { ScanSessionService } from '../scan-session.service';

function metadata(overrides: Partial<BookMetadata> = {}): BookMetadata {
  return {
    title: 'Cien años de soledad',
    authors: ['Gabriel García Márquez'],
    isbn13: '9788497592208',
    coverUrl: 'https://example.org/cover.jpg',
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

describe('ScanPanel', () => {
  let metadataProviders: MetadataProvider[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ScanPanel,
        TranslocoTestingModule.forRoot({
          langs: { es: {}, en: {} },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: LibraryRepository, useClass: FakeLibraryRepository },
        ScanSessionService,
        { provide: ScannerService, useClass: FakeScannerService },
        { provide: METADATA_PROVIDERS, useValue: (metadataProviders = []) },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('starts the camera when shown and releases it when the ISBN is looked up', async () => {
    const fixture = TestBed.createComponent(ScanPanel);
    fixture.detectChanges();
    await fixture.whenStable();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    expect(scanner.started()).toBe(true);
    expect(fixture.nativeElement.querySelector('.scan__viewport')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('input:not([role="switch"])')).toBeNull();

    scanner.emit('9788497592208');
    await fixture.whenStable();

    expect(scanner.started()).toBe(false);
  });

  it('shows the no-sources notice in a box and no barcode hint', async () => {
    const fixture = TestBed.createComponent(ScanPanel);
    fixture.detectChanges();
    await fixture.whenStable();

    const notice = fixture.nativeElement.querySelector('.scan-session + .notice') as HTMLElement | null;
    expect(fixture.nativeElement.querySelector('.scan__viewport')).not.toBeNull();
    expect(notice?.textContent).toContain('addBook.scanNoSources');
    expect(fixture.nativeElement.textContent).not.toContain('addBook.scanHint');
  });

  it('asks for the manual form with the ISBN when there are no sources', async () => {
    const fixture = TestBed.createComponent(ScanPanel);
    const manual = vi.fn();
    fixture.componentInstance.manual.subscribe(manual);
    fixture.detectChanges();
    await fixture.whenStable();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    scanner.emit('9788497592208');
    await fixture.whenStable();

    expect(manual).toHaveBeenCalledWith({ isbn: '9788497592208', outcome: 'no-sources' });
  });

  it('emits the metadata when a source returns the book', async () => {
    metadataProviders.push(provider(metadata()));

    const fixture = TestBed.createComponent(ScanPanel);
    const review = vi.fn();
    fixture.componentInstance.review.subscribe(review);
    fixture.detectChanges();
    await fixture.whenStable();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    scanner.emit('9788497592208');
    await fixture.whenStable();

    expect(review).toHaveBeenCalledWith(expect.objectContaining({ title: 'Cien años de soledad' }));
  });

  it('shows a clear message when camera access is denied', async () => {
    const fixture = TestBed.createComponent(ScanPanel);
    fixture.detectChanges();
    await fixture.whenStable();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    scanner.fail('permission-denied');
    fixture.detectChanges();

    expect(fixture.componentInstance.state()).toBe('error');
    expect(fixture.componentInstance.errorKey()).toBe('addBook.scanPermissionDenied');
    expect(fixture.nativeElement.querySelector('.notice')).not.toBeNull();
  });

  it('offers search and manual when the camera cannot start', async () => {
    const fixture = TestBed.createComponent(ScanPanel);
    const search = vi.fn();
    const manual = vi.fn();
    fixture.componentInstance.search.subscribe(search);
    fixture.componentInstance.manual.subscribe(manual);
    fixture.detectChanges();
    await fixture.whenStable();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    scanner.fail('permission-denied');
    fixture.detectChanges();

    const buttons = fixture.nativeElement.querySelectorAll(
      '.notice__actions button',
    ) as NodeListOf<HTMLButtonElement>;

    expect(buttons).toHaveLength(3);
    buttons[1].click();
    buttons[2].click();

    expect(search).toHaveBeenCalledOnce();
    expect(manual).toHaveBeenCalledWith({ isbn: '', outcome: null });
  });

  it('offers search and manual when the browser is unsupported', async () => {
    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    scanner.supported.set(false);

    const fixture = TestBed.createComponent(ScanPanel);
    const search = vi.fn();
    fixture.componentInstance.search.subscribe(search);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(scanner.started()).toBe(false);
    expect(fixture.nativeElement.querySelector('.scan__viewport')).toBeNull();
    expect(fixture.nativeElement.querySelector('.notice')).not.toBeNull();

    const buttons = fixture.nativeElement.querySelectorAll(
      '.notice__actions button',
    ) as NodeListOf<HTMLButtonElement>;

    expect(buttons).toHaveLength(2);
    buttons[0].click();
    expect(search).toHaveBeenCalledOnce();
  });

  it('in continuous mode creates the book and keeps the camera running', async () => {
    metadataProviders.push(provider(metadata()));
    const fixture = TestBed.createComponent(ScanPanel);
    fixture.detectChanges();
    await fixture.whenStable();

    const toggle = fixture.nativeElement.querySelector(
      'input[role="switch"]',
    ) as HTMLInputElement | null;
    toggle?.click();
    expect(fixture.componentInstance.session.continuous()).toBe(true);

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    scanner.emit('9788497592208');
    await fixture.whenStable();
    fixture.detectChanges();

    const repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
    expect(scanner.started()).toBe(true);
    expect(repository.books()).toHaveLength(1);
    expect(repository.books()[0]).toMatchObject({
      title: 'Cien años de soledad',
      ownership: 'owned',
      shelfIds: [],
      review: undefined,
      source: 'scan',
    });
    expect(fixture.componentInstance.session.rows().map((row) => row.status)).toEqual(['added']);
    expect(fixture.nativeElement.querySelectorAll('.scan-session__row')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('.scan-session__row')?.textContent).toContain(
      'addBook.scanStatusAdded',
    );
  });

  it('in continuous mode does not add a duplicate and does not look it up', async () => {
    const repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
    const existing = createBook({
      title: 'Ya está',
      authors: ['Alguien'],
      isbn13: '9788497592208',
      cover: { kind: 'none' },
      ownership: 'owned',
      readingStatus: 'pending',
      shelfIds: [],
      source: 'manual',
    });
    repository.books.set([existing]);

    const lookup = vi.fn(async () => metadata());
    metadataProviders.push({
      ...provider(metadata()),
      search: async () => [],
      lookupCoversByIsbn: async () => [],
      lookupByIsbn: lookup,
    });
    const fixture = TestBed.createComponent(ScanPanel);
    fixture.componentInstance.session.setContinuous(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    scanner.emit('9788497592208');
    await fixture.whenStable();

    expect(scanner.started()).toBe(true);
    expect(lookup).not.toHaveBeenCalled();
    expect(repository.books()).toEqual([existing]);
    expect(fixture.componentInstance.session.rows().map((row) => row.status)).toEqual(['duplicate']);
  });

  it('in continuous mode flags incomplete and not-found rows', async () => {
    metadataProviders.push({
      ...provider(metadata()),
      search: async () => [],
      lookupCoversByIsbn: async () => [],
      lookupByIsbn: async (isbn) =>
        isbn === '9788497592208'
          ? metadata({ coverUrl: undefined })
          : isbn === '9780306406157'
            ? null
            : metadata({ isbn13: isbn }),
    });
    const fixture = TestBed.createComponent(ScanPanel);
    fixture.componentInstance.session.setContinuous(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    scanner.emit('9788497592208');
    scanner.emit('9780306406157');
    await fixture.whenStable();

    const repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
    expect(fixture.componentInstance.session.rows().map((row) => row.status)).toEqual([
      'incomplete',
      'not-found',
    ]);
    expect(repository.books()[0].review).toBe('incomplete');
    expect(repository.books()[1]).toMatchObject({ title: '', isbn13: '9780306406157', review: 'not-found' });
    expect(fixture.componentInstance.session.counts()).toEqual({ created: 2, toComplete: 2 });
  });

  it('in continuous mode with no sources saves an ISBN-only pending book', async () => {
    const fixture = TestBed.createComponent(ScanPanel);
    fixture.componentInstance.session.setContinuous(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    scanner.emit('9788497592208');
    await fixture.whenStable();

    const repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
    expect(fixture.componentInstance.session.rows().map((row) => row.status)).toEqual(['pending-lookup']);
    expect(repository.books()[0]).toMatchObject({
      title: '',
      isbn13: '9788497592208',
      review: 'pending-lookup',
    });
  });

  it('in continuous mode processes detections sequentially', async () => {
    let resolveFirst: (book: BookMetadata) => void = () => undefined;
    const first = new Promise<BookMetadata>((resolve) => {
      resolveFirst = resolve;
    });
    let calls = 0;

    metadataProviders.push({
      ...provider(metadata()),
      search: async () => [],
      lookupCoversByIsbn: async () => [],
      lookupByIsbn: async (isbn) => {
        calls += 1;
        return isbn === '9788497592208' ? first : metadata({ isbn13: isbn, title: 'Segundo' });
      },
    });

    const fixture = TestBed.createComponent(ScanPanel);
    fixture.componentInstance.session.setContinuous(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    scanner.emit('9788497592208');
    scanner.emit('9780306406157');
    await Promise.resolve();

    expect(calls).toBe(1);

    resolveFirst(metadata());
    await fixture.whenStable();
    fixture.detectChanges();

    const repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
    expect(calls).toBe(2);
    expect(repository.books().map((book) => book.title)).toEqual([
      'Cien años de soledad',
      'Segundo',
    ]);
    expect(fixture.componentInstance.session.rows().map((row) => row.isbn)).toEqual([
      '9788497592208',
      '9780306406157',
    ]);
  });

  it('undo removes the last created book and its duplicate rows, keeping other duplicates', async () => {
    const repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
    const other = createBook({
      title: 'Otro libro',
      authors: ['Alguien'],
      isbn13: '9780306406157',
      cover: { kind: 'none' },
      ownership: 'owned',
      readingStatus: 'pending',
      shelfIds: [],
      source: 'manual',
    });
    repository.books.set([other]);

    metadataProviders.push(provider(metadata()));
    const fixture = TestBed.createComponent(ScanPanel);
    fixture.componentInstance.session.setContinuous(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    scanner.emit('9788497592208');
    await fixture.whenStable();
    scanner.emit('9788497592208');
    await fixture.whenStable();
    scanner.emit('9780306406157');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.session.rows().map((row) => row.status)).toEqual([
      'added',
      'duplicate',
      'duplicate',
    ]);
    expect(fixture.componentInstance.session.canUndo()).toBe(true);

    const undo = fixture.nativeElement.querySelector(
      '.scan-session__bar button',
    ) as HTMLButtonElement | null;
    undo?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(repository.books()).toEqual([other]);
    expect(fixture.componentInstance.session.rows().map((row) => row.isbn)).toEqual(['9780306406157']);
    expect(fixture.componentInstance.session.canUndo()).toBe(false);
    expect(
      (
        fixture.nativeElement.querySelector(
          '.scan-session__bar button',
        ) as HTMLButtonElement | null
      )?.disabled,
    ).toBe(true);
  });

  it('turning continuous off discards the queued and in-flight lookups', async () => {
    let resolveFirst: (book: BookMetadata) => void = () => undefined;
    const first = new Promise<BookMetadata>((resolve) => {
      resolveFirst = resolve;
    });

    metadataProviders.push({
      ...provider(metadata()),
      search: async () => [],
      lookupCoversByIsbn: async () => [],
      lookupByIsbn: async (isbn) =>
        isbn === '9788497592208' ? first : metadata({ isbn13: isbn, title: 'Segundo' }),
    });

    const fixture = TestBed.createComponent(ScanPanel);
    fixture.componentInstance.session.setContinuous(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    scanner.emit('9788497592208');
    scanner.emit('9780306406157');
    await Promise.resolve();

    fixture.componentInstance.onContinuousToggle({ target: { checked: false } } as unknown as Event);
    resolveFirst(metadata());
    await fixture.whenStable();

    const repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
    expect(fixture.componentInstance.session.rows()).toEqual([]);
    expect(repository.books()).toHaveLength(0);
  });

  it('shows an alert and no row when saving a scanned book fails', async () => {
    metadataProviders.push(provider(metadata()));
    const fixture = TestBed.createComponent(ScanPanel);
    fixture.componentInstance.session.setContinuous(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
    repository.createBook = async () => {
      throw new Error('disk full');
    };

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    scanner.emit('9788497592208');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.session.rows()).toEqual([]);
    expect(fixture.componentInstance.session.sessionErrorKey()).toBe('addBook.scanSaveFailed');
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain(
      'addBook.scanSaveFailed',
    );
  });

  it('keeps the row and shows an alert when undoing fails', async () => {
    metadataProviders.push(provider(metadata()));
    const fixture = TestBed.createComponent(ScanPanel);
    fixture.componentInstance.session.setContinuous(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    scanner.emit('9788497592208');
    await fixture.whenStable();

    const repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
    repository.deleteBook = async () => {
      throw new Error('disk full');
    };

    await fixture.componentInstance.session.undoLast();

    expect(repository.books()).toHaveLength(1);
    expect(fixture.componentInstance.session.rows().map((row) => row.status)).toEqual(['added']);
    expect(fixture.componentInstance.session.sessionErrorKey()).toBe('addBook.scanUndoFailed');
  });

  it('in continuous mode inherits the wishlist destination', async () => {
    metadataProviders.push(provider(metadata()));
    const fixture = TestBed.createComponent(ScanPanel);
    fixture.componentRef.setInput('ownership', 'wishlist');
    fixture.componentInstance.session.setContinuous(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    scanner.emit('9788497592208');
    await fixture.whenStable();

    const repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
    expect(repository.books()[0]).toMatchObject({ ownership: 'wishlist', shelfIds: [] });
  });

  it('emits editRow when an incomplete row is completed', async () => {
    metadataProviders.push(provider(metadata({ coverUrl: undefined })));
    const fixture = TestBed.createComponent(ScanPanel);
    const editRow = vi.fn();
    fixture.componentInstance.editRow.subscribe(editRow);
    fixture.componentInstance.session.setContinuous(true);
    fixture.detectChanges();
    await fixture.whenStable();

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

    expect(editRow).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Cien años de soledad', review: 'incomplete' }),
    );
  });

  it('adds another copy from a duplicate row', async () => {
    const repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
    const existing = createBook({
      title: 'Ya está',
      authors: ['Alguien'],
      isbn13: '9788497592208',
      cover: { kind: 'none' },
      ownership: 'owned',
      readingStatus: 'pending',
      shelfIds: [],
      source: 'manual',
    });
    repository.books.set([existing]);

    metadataProviders.push(provider(metadata()));
    const fixture = TestBed.createComponent(ScanPanel);
    fixture.componentInstance.session.setContinuous(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    scanner.emit('9788497592208');
    await fixture.whenStable();
    fixture.detectChanges();

    const buttons = fixture.nativeElement.querySelectorAll(
      '.scan-session__row button',
    ) as NodeListOf<HTMLButtonElement>;
    const addCopy = [...buttons].find((button) =>
      button.textContent?.includes('addBook.addAnotherCopy'),
    );
    addCopy?.click();
    await fixture.whenStable();

    expect(repository.books()).toHaveLength(2);
    expect(repository.books()[1]).toMatchObject({
      title: 'Cien años de soledad',
      review: undefined,
    });
    expect(fixture.componentInstance.session.rows().map((row) => row.status)).toEqual(['added']);
  });

  it('shows the session summary with a link to review when turned off', async () => {
    metadataProviders.push(provider(metadata({ coverUrl: undefined })));
    const fixture = TestBed.createComponent(ScanPanel);
    fixture.componentInstance.session.setContinuous(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    scanner.emit('9788497592208');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.scan-session__summary')).toBeNull();

    const toggle = fixture.nativeElement.querySelector(
      'input[role="switch"]',
    ) as HTMLInputElement | null;
    toggle?.click();
    fixture.detectChanges();

    const summary = fixture.nativeElement.querySelector('.scan-session__summary');
    expect(summary?.textContent).toContain('addBook.scanSummaryOne');
    const link = summary?.querySelector('a') as HTMLAnchorElement | null;
    expect(link?.getAttribute('href')).toBe('/library?review=1');
  });

  it('links the summary to the wishlist when the destination is wishlist', async () => {
    const fixture = TestBed.createComponent(ScanPanel);
    fixture.componentRef.setInput('ownership', 'wishlist');
    fixture.componentInstance.session.setContinuous(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    scanner.emit('9788497592208');
    await fixture.whenStable();

    fixture.componentInstance.session.setContinuous(false);
    fixture.detectChanges();

    const summary = fixture.nativeElement.querySelector('.scan-session__summary');
    const link = summary?.querySelector('a') as HTMLAnchorElement | null;
    expect(link?.getAttribute('href')).toBe('/wishlist');
    expect(link?.textContent).toContain('addBook.scanSummaryViewWishlist');
  });

  it('discards the book when continuous is turned off during creation', async () => {
    metadataProviders.push(provider(metadata()));
    const fixture = TestBed.createComponent(ScanPanel);
    fixture.componentInstance.session.setContinuous(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
    let resolveCreate: () => void = () => undefined;
    const creating = new Promise<void>((resolve) => {
      resolveCreate = resolve;
    });
    repository.createBook = async (book) => {
      await creating;
      repository.books.update((books) => [...books, book]);
    };

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    scanner.emit('9788497592208');
    await new Promise((resolve) => setTimeout(resolve, 0));

    fixture.componentInstance.session.setContinuous(false);
    resolveCreate();
    await fixture.whenStable();

    expect(repository.books()).toHaveLength(0);
    expect(fixture.componentInstance.session.rows()).toEqual([]);
  });

  it('creates a single copy when addAnotherCopy is called twice concurrently', async () => {
    const repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
    const existing = createBook({
      title: 'Ya está',
      authors: ['Alguien'],
      isbn13: '9788497592208',
      cover: { kind: 'none' },
      ownership: 'owned',
      readingStatus: 'pending',
      shelfIds: [],
      source: 'manual',
    });
    repository.books.set([existing]);

    let resolveLookup: (book: BookMetadata) => void = () => undefined;
    const looking = new Promise<BookMetadata>((resolve) => {
      resolveLookup = resolve;
    });
    let creates = 0;
    const originalCreate = repository.createBook.bind(repository);
    repository.createBook = async (book) => {
      creates += 1;
      await originalCreate(book);
    };

    metadataProviders.push({
      ...provider(metadata()),
      search: async () => [],
      lookupCoversByIsbn: async () => [],
      lookupByIsbn: async () => looking,
    });

    const fixture = TestBed.createComponent(ScanPanel);
    fixture.componentInstance.session.setContinuous(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const scanner = TestBed.inject(ScannerService) as FakeScannerService;
    scanner.emit('9788497592208');
    await fixture.whenStable();

    const row = fixture.componentInstance.session.rows()[0];
    const first = fixture.componentInstance.session.addAnotherCopy(row, 'owned');
    const second = fixture.componentInstance.session.addAnotherCopy(row, 'owned');
    resolveLookup(metadata());
    await Promise.all([first, second]);

    expect(creates).toBe(1);
    expect(repository.books()).toHaveLength(2);
  });
});
