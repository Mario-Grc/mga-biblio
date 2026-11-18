import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import type { BookMetadata, MetadataProvider } from '../../../core/metadata/metadata';
import { METADATA_PROVIDERS } from '../../../core/metadata/metadata.providers';
import { LibraryRepository } from '../../../core/repositories/library.repository';
import { ScannerService } from '../../../core/scanner/scanner';
import { FakeLibraryRepository } from '../../../testing/fake-library.repository';
import { FakeScannerService } from '../../../testing/fake-scanner.service';
import { ScanPanel } from './scan-panel';

function metadata(overrides: Partial<BookMetadata> = {}): BookMetadata {
  return {
    title: 'Cien años de soledad',
    authors: ['Gabriel García Márquez'],
    isbn13: '9788497592208',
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
        { provide: LibraryRepository, useClass: FakeLibraryRepository },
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
    expect(fixture.nativeElement.querySelector('input')).toBeNull();

    scanner.emit('9788497592208');
    await fixture.whenStable();

    expect(scanner.started()).toBe(false);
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
});
