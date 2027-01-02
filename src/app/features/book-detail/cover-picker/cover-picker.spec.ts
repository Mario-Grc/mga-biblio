import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { vi } from 'vitest';
import en from '../../../../assets/i18n/en.json';
import es from '../../../../assets/i18n/es.json';
import { CoverService } from '../../../core/covers/cover.service';
import type {
  CoverOption,
  CoverOptionsResult,
  MetadataProviderInfo,
} from '../../../core/metadata/metadata';
import { MetadataService } from '../../../core/metadata/metadata.service';
import type { Book } from '../../../core/models';
import { CoverPicker } from './cover-picker';

const IS_ISBN = '9788497592208';
const OPEN_LIBRARY_EDITION = 'https://covers.openlibrary.org/b/id/10329465-L.jpg?default=false';
const OPEN_LIBRARY_WORK = 'https://covers.openlibrary.org/b/id/9274818-L.jpg?default=false';
const GOOGLE_COVER = 'https://books.google.com/cover.jpg';

function book(overrides: Partial<Book> = {}): Book {
  return {
    id: 'book-1',
    title: 'Cien años de soledad',
    authors: ['Gabriel García Márquez'],
    isbn13: IS_ISBN,
    cover: { kind: 'none' },
    genres: [],
    ownership: 'owned',
    readingStatus: 'pending',
    shelfIds: [],
    tags: [],
    source: 'manual',
    addedAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function result(overrides: Partial<CoverOptionsResult> = {}): CoverOptionsResult {
  return { covers: [], failed: false, hasSources: true, ...overrides };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const PROVIDERS: MetadataProviderInfo[] = [
  {
    id: 'openLibrary',
    labelKey: 'settings.sources.openLibrary',
    descriptionKey: 'settings.sources.openLibraryDescription',
    proprietary: false,
  },
  {
    id: 'googleBooks',
    labelKey: 'settings.sources.googleBooks',
    descriptionKey: 'settings.sources.googleBooksDescription',
    proprietary: true,
  },
];

describe('CoverPicker', () => {
  const metadata = {
    lookupCoversByIsbn: vi.fn(),
    providers: [] as MetadataProviderInfo[],
  };
  const covers = { chooseRemoteCover: vi.fn() };

  beforeEach(async () => {
    vi.clearAllMocks();
    metadata.providers = PROVIDERS.map((provider) => ({ ...provider }));
    metadata.lookupCoversByIsbn.mockResolvedValue(result());
    covers.chooseRemoteCover.mockResolvedValue(undefined);

    await TestBed.configureTestingModule({
      imports: [
        CoverPicker,
        TranslocoTestingModule.forRoot({
          langs: { es, en },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'es' },
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: MetadataService, useValue: metadata },
        { provide: CoverService, useValue: covers },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  function create(overrides: Partial<Book> = {}) {
    const fixture = TestBed.createComponent(CoverPicker);
    const currentBook = book(overrides);
    fixture.componentRef.setInput('book', currentBook);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const open = () => {
      fixture.componentInstance.open();
      fixture.detectChanges();
    };
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    return { fixture, currentBook, element, open, settle };
  }

  function mockCovers(...covers: CoverOption[]): void {
    metadata.lookupCoversByIsbn.mockResolvedValue(result({ covers }));
  }

  function buttons(element: HTMLElement): HTMLButtonElement[] {
    return Array.from(element.querySelectorAll<HTMLButtonElement>('button'));
  }

  function button(element: HTMLElement, text: string): HTMLButtonElement {
    return buttons(element).find((candidate) => candidate.textContent?.includes(text))!;
  }

  it('shows the loading state while looking up covers and queries the active sources on open', async () => {
    const pending = deferred<CoverOptionsResult>();
    metadata.lookupCoversByIsbn.mockReturnValue(pending.promise);
    const { fixture, element, open } = create();

    expect(metadata.lookupCoversByIsbn).not.toHaveBeenCalled();

    open();

    expect(metadata.lookupCoversByIsbn).toHaveBeenCalledWith(IS_ISBN);
    expect(element.querySelector('[role="status"]')?.textContent).toContain('Buscando portadas...');

    pending.resolve(result());
    await fixture.whenStable();
    fixture.detectChanges();

    expect(element.textContent).toContain('No hay más portadas que ofrecer.');
  });

  it('does not open the dialog or query when the book has no ISBN', () => {
    const { fixture, element, open } = create({ isbn13: undefined, isbn10: undefined });

    open();

    expect(metadata.lookupCoversByIsbn).not.toHaveBeenCalled();
    expect(element.querySelector('dialog')?.hasAttribute('open')).toBe(false);
  });

  it('points to settings when there are no active sources', async () => {
    metadata.lookupCoversByIsbn.mockResolvedValue(result({ hasSources: false }));
    const { element, open, settle } = create();

    open();
    await settle();

    expect(element.textContent).toContain('No hay fuentes de datos activas.');
    expect(element.querySelector('a')?.getAttribute('href')).toBe('/settings');
  });

  it('shows an error with retry when the lookup fails and retries on demand', async () => {
    metadata.lookupCoversByIsbn
      .mockResolvedValueOnce(result({ failed: true }))
      .mockResolvedValueOnce(result({ covers: [{ url: OPEN_LIBRARY_EDITION, providerId: 'openLibrary' }] }));
    const { element, open, settle } = create();

    open();
    await settle();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'No se han podido buscar portadas',
    );

    button(element, 'Reintentar').click();
    await settle();

    expect(metadata.lookupCoversByIsbn).toHaveBeenCalledTimes(2);
    expect(element.querySelectorAll('.cover-picker__option')).toHaveLength(1);
  });

  it('renders candidates with their source, descriptive alt text and lazy loading', async () => {
    mockCovers(
      { url: OPEN_LIBRARY_EDITION, providerId: 'openLibrary' },
      { url: GOOGLE_COVER, providerId: 'googleBooks' },
    );
    const { element, open, settle } = create();

    open();
    await settle();

    const images = element.querySelectorAll<HTMLImageElement>('.cover-picker__image');
    expect(images).toHaveLength(2);
    expect(images[0].getAttribute('src')).toBe(OPEN_LIBRARY_EDITION);
    expect(images[0].getAttribute('alt')).toBe(
      'Portada de Cien años de soledad en Open Library',
    );
    expect(images[0].getAttribute('loading')).toBe('lazy');
    expect(images[1].getAttribute('alt')).toBe(
      'Portada de Cien años de soledad en Google Books',
    );
    expect(element.querySelectorAll('.cover-picker__source')[0].textContent).toContain(
      'Open Library',
    );

    const radios = element.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    expect(radios[0].getAttribute('aria-label')).toBe('Portada 1 de 2 en Open Library');
    expect(radios[1].getAttribute('aria-label')).toBe('Portada 2 de 2 en Google Books');
  });

  it('gives each option from the same source its own accessible name and handles a missing title', async () => {
    mockCovers(
      { url: OPEN_LIBRARY_EDITION, providerId: 'openLibrary', edition: true },
      { url: OPEN_LIBRARY_WORK, providerId: 'openLibrary' },
    );
    const { element, open, settle } = create({ title: '', review: 'incomplete' });

    open();
    await settle();

    const images = element.querySelectorAll<HTMLImageElement>('.cover-picker__image');
    expect(images[0].getAttribute('alt')).toBe('Portada sin título en Open Library');
    expect(images[1].getAttribute('alt')).toBe('Portada sin título en Open Library');

    const radios = element.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    expect(radios[0].getAttribute('aria-label')).toBe('Portada 1 de 2 en Open Library');
    expect(radios[1].getAttribute('aria-label')).toBe('Portada 2 de 2 en Open Library');
  });

  it('marks the current remote cover, preselects it and enables confirm only for another choice', async () => {
    mockCovers(
      { url: OPEN_LIBRARY_EDITION, providerId: 'openLibrary' },
      { url: GOOGLE_COVER, providerId: 'googleBooks' },
    );
    const { fixture, currentBook, element, open, settle } = create({
      cover: { kind: 'remote', url: OPEN_LIBRARY_EDITION },
    });
    const updated = vi.fn();
    fixture.componentInstance.updated.subscribe(updated);

    open();
    await settle();

    expect(document.documentElement.classList.contains('dialog-open')).toBe(true);

    const radios = element.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    expect(element.querySelector('.cover-picker__current')?.textContent).toContain('Portada actual');
    expect(radios[0].checked).toBe(true);
    expect(button(element, 'Usar esta portada').disabled).toBe(true);

    radios[1].checked = true;
    radios[1].dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(button(element, 'Usar esta portada').disabled).toBe(false);

    button(element, 'Usar esta portada').click();
    await settle();

    expect(covers.chooseRemoteCover).toHaveBeenCalledWith(currentBook, GOOGLE_COVER);
    expect(updated).toHaveBeenCalledTimes(1);
    expect((element.querySelector('dialog') as HTMLDialogElement).open).toBe(false);
    expect(document.documentElement.classList.contains('dialog-open')).toBe(false);
  });

  it('treats the edition cover of an Open Library ISBN URL as the current cover', async () => {
    mockCovers(
      { url: OPEN_LIBRARY_EDITION, providerId: 'openLibrary', edition: true },
      { url: OPEN_LIBRARY_WORK, providerId: 'openLibrary' },
    );
    const { element, open, settle } = create({
      cover: {
        kind: 'remote',
        url: `https://covers.openlibrary.org/b/isbn/${IS_ISBN}-L.jpg?default=false`,
      },
    });

    open();
    await settle();

    const radios = element.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    expect(radios[0].checked).toBe(true);
    expect(element.querySelectorAll('.cover-picker__current')).toHaveLength(1);
    expect(button(element, 'Usar esta portada').disabled).toBe(true);
  });

  it('does not mark a work cover as current when the edition has no covers', async () => {
    mockCovers({ url: OPEN_LIBRARY_WORK, providerId: 'openLibrary' });
    const { fixture, element, open, settle } = create({
      cover: {
        kind: 'remote',
        url: `https://covers.openlibrary.org/b/isbn/${IS_ISBN}-L.jpg?default=false`,
      },
    });

    open();
    await settle();

    const radio = element.querySelector<HTMLInputElement>('input[type="radio"]')!;
    expect(radio.checked).toBe(false);
    expect(element.querySelector('.cover-picker__current')).toBeNull();
    expect(button(element, 'Usar esta portada').disabled).toBe(true);

    radio.checked = true;
    radio.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(button(element, 'Usar esta portada').disabled).toBe(false);
  });

  it('leaves the confirm button disabled until a candidate is chosen when the current cover is custom', async () => {
    mockCovers({ url: OPEN_LIBRARY_EDITION, providerId: 'openLibrary' });
    const { element, open, settle } = create({ cover: { kind: 'custom' } });

    open();
    await settle();

    expect(element.querySelector('.cover-picker__current')).toBeNull();
    expect(button(element, 'Usar esta portada').disabled).toBe(true);
  });

  it('hides images that fail to load and shows the empty state when none remain', async () => {
    mockCovers(
      { url: OPEN_LIBRARY_EDITION, providerId: 'openLibrary' },
      { url: GOOGLE_COVER, providerId: 'googleBooks' },
    );
    const { fixture, element, open, settle } = create();

    open();
    await settle();

    const first = element.querySelector<HTMLImageElement>('.cover-picker__image')!;
    first.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(element.querySelectorAll('.cover-picker__option')).toHaveLength(1);

    element.querySelector<HTMLImageElement>('.cover-picker__image')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(element.querySelectorAll('.cover-picker__option')).toHaveLength(0);
    expect(element.textContent).toContain('No hay más portadas que ofrecer.');
  });

  it('keeps the dialog open with an error when saving fails and allows retrying', async () => {
    mockCovers({ url: OPEN_LIBRARY_EDITION, providerId: 'openLibrary' });
    covers.chooseRemoteCover
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(undefined);
    const { fixture, element, open, settle } = create();

    open();
    await settle();

    const radio = element.querySelector<HTMLInputElement>('input[type="radio"]')!;
    radio.checked = true;
    radio.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    button(element, 'Usar esta portada').click();
    await settle();

    expect((element.querySelector('dialog') as HTMLDialogElement).open).toBe(true);
    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'No se pudo guardar el cambio',
    );

    button(element, 'Usar esta portada').click();
    await settle();

    expect(covers.chooseRemoteCover).toHaveBeenCalledTimes(2);
    expect((element.querySelector('dialog') as HTMLDialogElement).open).toBe(false);
  });

  it('disables the action and blocks closing the dialog while saving', async () => {
    mockCovers({ url: OPEN_LIBRARY_EDITION, providerId: 'openLibrary' });
    const pending = deferred<void>();
    covers.chooseRemoteCover.mockReturnValue(pending.promise);
    const { fixture, element, open, settle } = create();

    open();
    await settle();

    const radio = element.querySelector<HTMLInputElement>('input[type="radio"]')!;
    radio.checked = true;
    radio.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const save = button(element, 'Usar esta portada');
    save.click();
    fixture.detectChanges();

    expect(save.disabled).toBe(true);
    expect(save.textContent).toContain('Guardando...');

    const dialog = element.querySelector<HTMLDialogElement>('dialog')!;
    const closeButton = element.querySelector<HTMLButtonElement>('.dialog__close')!;
    expect(closeButton.disabled).toBe(true);

    closeButton.click();
    fixture.detectChanges();
    expect(dialog.open).toBe(true);

    const cancel = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(dialog.open).toBe(true);

    dialog.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
    expect(dialog.open).toBe(true);

    pending.resolve();
    await settle();

    expect(dialog.open).toBe(false);
  });

  it('closes the dialog and ignores pending results when the book changes', async () => {
    const pending = deferred<CoverOptionsResult>();
    metadata.lookupCoversByIsbn.mockReturnValue(pending.promise);
    const { fixture, element, open } = create();

    open();
    fixture.componentRef.setInput(
      'book',
      book({ id: 'book-2', isbn13: '9780306406157', cover: { kind: 'none' } }),
    );
    fixture.detectChanges();

    expect((element.querySelector('dialog') as HTMLDialogElement).open).toBe(false);

    pending.resolve(
      result({ covers: [{ url: OPEN_LIBRARY_EDITION, providerId: 'openLibrary' }] }),
    );
    await fixture.whenStable();
    fixture.detectChanges();

    expect(element.querySelectorAll('.cover-picker__option')).toHaveLength(0);
  });

  it('ignores a save that finishes after the book changed and the dialog reopened', async () => {
    mockCovers({ url: OPEN_LIBRARY_EDITION, providerId: 'openLibrary' });
    const pending = deferred<void>();
    covers.chooseRemoteCover.mockReturnValue(pending.promise);
    const { fixture, element, open, settle } = create();
    const updated = vi.fn();
    fixture.componentInstance.updated.subscribe(updated);

    open();
    await settle();

    const radio = element.querySelector<HTMLInputElement>('input[type="radio"]')!;
    radio.checked = true;
    radio.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    button(element, 'Usar esta portada').click();
    fixture.detectChanges();

    fixture.componentRef.setInput(
      'book',
      book({ id: 'book-2', isbn13: '9780306406157', cover: { kind: 'none' } }),
    );
    fixture.detectChanges();
    metadata.lookupCoversByIsbn.mockResolvedValue(result());
    fixture.componentInstance.open();
    fixture.detectChanges();

    const dialog = element.querySelector<HTMLDialogElement>('dialog')!;
    expect(dialog.open).toBe(true);

    pending.resolve();
    await settle();

    expect(updated).not.toHaveBeenCalled();
    expect(dialog.open).toBe(true);
  });
});
