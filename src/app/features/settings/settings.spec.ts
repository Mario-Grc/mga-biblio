import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import en from '../../../assets/i18n/en.json';
import es from '../../../assets/i18n/es.json';
import { FileService } from '../../core/files/file.service';
import { LanguageService } from '../../core/i18n/language.service';
import { createFavoritesShelf, type Book, type Shelf } from '../../core/models';
import { AppearanceService } from '../../core/preferences/appearance.service';
import { CURRENCY_STORAGE_KEY } from '../../core/preferences/currency';
import { CurrencyService } from '../../core/preferences/currency.service';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { FakeFileService } from '../../testing/fake-file.service';
import { FakeLibraryRepository } from '../../testing/fake-library.repository';
import { MetadataService } from '../../core/metadata/metadata.service';
import { METADATA_PROVIDERS } from '../../core/metadata/metadata.providers';
import type { BookMetadata, CoverCandidate, MetadataProvider } from '../../core/metadata/metadata';
import { Settings } from './settings';

const favorites = createFavoritesShelf('2026-01-01T00:00:00.000Z');
const customShelf: Shelf = {
  id: 'classics',
  kind: 'custom',
  name: 'Clásicos',
  color: 'brown',
  order: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
};

class Source implements MetadataProvider {
  readonly id = 'openLibrary';
  readonly labelKey = 'settings.sources.openLibrary';
  readonly descriptionKey = 'settings.sources.openLibraryDescription';
  readonly proprietary = false;

  lookupByIsbn(): Promise<BookMetadata | null> {
    return Promise.resolve(null);
  }

  search(): Promise<BookMetadata[]> {
    return Promise.resolve([]);
  }

  lookupCoversByIsbn(): Promise<CoverCandidate[]> {
    return Promise.resolve([]);
  }
}

describe('Settings', () => {
  let repository: FakeLibraryRepository;
  let files: FakeFileService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        Settings,
        TranslocoTestingModule.forRoot({
          langs: { es, en },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        { provide: LibraryRepository, useClass: FakeLibraryRepository },
        { provide: FileService, useClass: FakeFileService },
        { provide: METADATA_PROVIDERS, useValue: [new Source()] },
      ],
    }).compileComponents();

    repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
    files = TestBed.inject(FileService) as FakeFileService;
    localStorage.clear();
    document.documentElement.removeAttribute('data-text-size');
    document.documentElement.removeAttribute('data-theme');
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('keeps the page heading only for assistive tech', () => {
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const heading = fixture.nativeElement.querySelector('h1') as HTMLElement | null;

    expect(heading).not.toBeNull();
    expect(heading!.classList.contains('visually-hidden')).toBe(true);
  });

  it('shows the library load error with a retry action', () => {
    repository.ready.set(false);
    repository.initializationError.set(new Error('failed'));

    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('app-repository-state')).not.toBeNull();
    expect(element.querySelector('app-repository-state .button--primary')).not.toBeNull();
    expect(
      element.querySelector('[aria-labelledby="settings-shelves"]')?.textContent,
    ).toContain('Unavailable');
  });

  it('shows the registered sources with their saved switches', () => {
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const checkbox = fixture.nativeElement.querySelector('.source__row input') as HTMLInputElement;

    expect(checkbox.checked).toBe(true);
  });

  it('shows the current text size and language', () => {
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const normal = fixture.nativeElement.querySelector(
      'input[name="text-size"][value="normal"]',
    ) as HTMLInputElement;
    const spanish = fixture.nativeElement.querySelector(
      'input[name="language"][value="es"]',
    ) as HTMLInputElement;

    expect(normal.checked).toBe(true);
    expect(spanish.checked).toBe(false);
  });

  it('shows and applies the chosen currency', () => {
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const euros = fixture.nativeElement.querySelector(
      'input[name="currency"][value="EUR"]',
    ) as HTMLInputElement;
    const dollars = fixture.nativeElement.querySelector(
      'input[name="currency"][value="USD"]',
    ) as HTMLInputElement;

    expect(euros.checked).toBe(true);

    dollars.checked = true;
    dollars.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(TestBed.inject(CurrencyService).currency()).toBe('USD');
    expect(localStorage.getItem(CURRENCY_STORAGE_KEY)).toBe('USD');
    expect(
      fixture.nativeElement.querySelector('[aria-labelledby="settings-currency"] .preview__label')
        .textContent,
    ).toContain('$12.50');
  });

  it('saves and clears the annual reading goal, keeping other years', async () => {
    repository.settings.set({
      readingGoals: [{ year: new Date().getFullYear() - 1, target: 12 }],
      metadataProviders: { openLibrary: true },
    });
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('#reading-goal-input') as HTMLInputElement;
    const form = fixture.nativeElement.querySelector('.goal-form') as HTMLFormElement;

    expect(input.value).toBe('');

    input.value = '24';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    form.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(repository.settings().readingGoals).toEqual([
      {
        year: new Date().getFullYear(),
        target: 24,
      },
      { year: new Date().getFullYear() - 1, target: 12 },
    ]);
    expect(input.value).toBe('24');

    input.value = '';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    form.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    expect(repository.settings().readingGoals).toEqual([
      { year: new Date().getFullYear() - 1, target: 12 },
    ]);

    input.value = '0';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    form.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(repository.settings().readingGoals).toEqual([
      { year: new Date().getFullYear() - 1, target: 12 },
    ]);
    expect(fixture.nativeElement.querySelector('.goal-form')?.parentElement?.textContent).toContain(
      'between 1 and 1000',
    );
  });

  it('removes one saved goal year without touching the others', async () => {
    const year = new Date().getFullYear();
    repository.settings.set({
      readingGoals: [
        { year, target: 14 },
        { year: year - 1, target: 12 },
      ],
      metadataProviders: { openLibrary: true },
    });
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const removeButtons = fixture.nativeElement.querySelectorAll(
      '.goal-list__row button',
    ) as NodeListOf<HTMLButtonElement>;

    expect(removeButtons.length).toBe(2);

    removeButtons[0].click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(repository.settings().readingGoals).toEqual([{ year: year - 1, target: 12 }]);
  });

  it('shows and applies the current theme', () => {
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const system = fixture.nativeElement.querySelector(
      'input[name="theme"][value="system"]',
    ) as HTMLInputElement;
    expect(system.checked).toBe(true);

    const dark = fixture.nativeElement.querySelector(
      'input[name="theme"][value="dark"]',
    ) as HTMLInputElement;
    dark.checked = true;
    dark.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    TestBed.flushEffects();

    expect(TestBed.inject(AppearanceService).themePreference()).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('applies a text size chosen in settings', () => {
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const extraLarge = fixture.nativeElement.querySelector(
      'input[name="text-size"][value="x-large"]',
    ) as HTMLInputElement;
    extraLarge.checked = true;
    extraLarge.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    TestBed.flushEffects();

    expect(TestBed.inject(AppearanceService).textSize()).toBe('x-large');
    expect(document.documentElement.getAttribute('data-text-size')).toBe('x-large');
  });

  it('changes the language from settings', async () => {
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const spanish = fixture.nativeElement.querySelector(
      'input[name="language"][value="es"]',
    ) as HTMLInputElement;
    spanish.checked = true;
    spanish.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(TestBed.inject(LanguageService).language()).toBe('es');
    expect(document.documentElement.lang).toBe('es');
  });

  it('stores a disabled source in the user settings', async () => {
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const checkbox = fixture.nativeElement.querySelector('.source__row input') as HTMLInputElement;
    checkbox.checked = false;
    checkbox.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    await fixture.whenStable();

    expect(repository.settings().metadataProviders['openLibrary']).toBe(false);
    expect(fixture.nativeElement.querySelector('.settings__notice')).not.toBeNull();
  });

  it('disables source switches while settings are loading', () => {
    repository.ready.set(false);
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const checkbox = fixture.nativeElement.querySelector('.source__row input') as HTMLInputElement;

    expect(checkbox.disabled).toBe(true);
  });

  it('keeps the existing reading goal when saving sources', async () => {
    repository.settings.set({
      readingGoals: [{ year: 2026, target: 24 }],
      metadataProviders: { openLibrary: true },
    });
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const checkbox = fixture.nativeElement.querySelector('.source__row input') as HTMLInputElement;
    checkbox.checked = false;
    checkbox.dispatchEvent(new Event('change'));
    await fixture.whenStable();

    expect(repository.settings().readingGoals).toEqual([{ year: 2026, target: 24 }]);
  });

  it('shows the favorites shelf without actions', () => {
    repository.shelves.set([favorites]);
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const row = fixture.nativeElement.querySelector('.shelf-row') as HTMLElement;

    expect(row).not.toBeNull();
    expect(row.querySelector('.shelf-row__system')).not.toBeNull();
    expect(row.querySelectorAll('button')).toHaveLength(0);
  });

  it('shows edit and delete actions for a custom shelf', () => {
    repository.shelves.set([favorites, customShelf]);
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const rows = fixture.nativeElement.querySelectorAll('.shelf-row');
    const actions = rows[1].querySelectorAll('button');

    expect(actions).toHaveLength(2);
    expect(actions[0].classList.contains('link-button')).toBe(true);
    expect(actions[1].classList.contains('link-button--danger')).toBe(true);
  });

  it('opens the shelf dialog in creation mode', () => {
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();
    const open = vi.spyOn(fixture.componentInstance.shelfDialog(), 'open');

    (fixture.nativeElement.querySelector('.settings__new-shelf') as HTMLButtonElement).click();

    expect(open).toHaveBeenCalledWith();
  });

  it('opens the shelf dialog in edit mode with the chosen shelf', () => {
    repository.shelves.set([customShelf]);
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();
    const open = vi.spyOn(fixture.componentInstance.shelfDialog(), 'open');

    (fixture.nativeElement.querySelector('.link-button') as HTMLButtonElement).click();

    expect(open).toHaveBeenCalledWith(customShelf);
  });

  it('deletes a shelf after confirming', async () => {
    repository.shelves.set([favorites, customShelf]);
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.link-button--danger') as HTMLButtonElement).click();
    fixture.detectChanges();
    (
      fixture.nativeElement.querySelector(
        'app-confirm-dialog .button--primary',
      ) as HTMLButtonElement
    ).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(repository.shelves().some((shelf) => shelf.id === 'classics')).toBe(false);
    expect(repository.shelves().some((shelf) => shelf.id === favorites.id)).toBe(true);
  });

  it('shows the delete error when the repository fails', async () => {
    repository.shelves.set([customShelf]);
    vi.spyOn(repository, 'deleteShelf').mockRejectedValue(new Error('failed'));
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.link-button--danger') as HTMLButtonElement).click();
    fixture.detectChanges();
    (
      fixture.nativeElement.querySelector(
        'app-confirm-dialog .button--primary',
      ) as HTMLButtonElement
    ).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.deleteError()).toBe(true);
  });

  it('only shows the loading state while shelves are not ready', () => {
    repository.ready.set(false);
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const section = fixture.nativeElement.querySelector(
      'section[aria-labelledby="settings-shelves"]',
    ) as HTMLElement;

    expect(section.querySelector('.shelf-row')).toBeNull();
    expect(section.querySelector('.settings__new-shelf')).toBeNull();
    expect(section.querySelector('.settings__notice')).not.toBeNull();
  });

  describe('backup', () => {
    function testBook(overrides: Partial<Book> = {}): Book {
      return {
        id: 'book-1',
        title: 'Cien años de soledad',
        authors: ['Gabriel García Márquez'],
        cover: { kind: 'none' },
        genres: [],
        ownership: 'owned',
        readingStatus: 'pending',
        shelfIds: [],
        tags: [],
        source: 'import',
        addedAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        ...overrides,
      };
    }

    function backupSection(
      fixture: ReturnType<typeof TestBed.createComponent<Settings>>,
    ): HTMLElement {
      return fixture.nativeElement.querySelector(
        'section[aria-labelledby="settings-backup"]',
      ) as HTMLElement;
    }

    it('shows the backup section with both exports and import', () => {
      const fixture = TestBed.createComponent(Settings);
      fixture.detectChanges();

      const section = backupSection(fixture);

      expect(section).not.toBeNull();
      expect(section.querySelectorAll('button')).toHaveLength(3);
    });

    it('disables the import action while the repository is not ready', () => {
      repository.ready.set(false);
      const fixture = TestBed.createComponent(Settings);
      fixture.detectChanges();

      const buttons = backupSection(fixture).querySelectorAll('button');

      expect((buttons[buttons.length - 1] as HTMLButtonElement).disabled).toBe(true);
    });

    it('exports the full backup as JSON', async () => {
      const fixture = TestBed.createComponent(Settings);
      fixture.detectChanges();
      const exportAll = vi.spyOn(repository, 'exportAll');

      (backupSection(fixture).querySelector('.button--primary') as HTMLButtonElement).click();
      await fixture.whenStable();

      expect(exportAll).toHaveBeenCalledTimes(1);
      expect(files.saved).toHaveLength(1);
      expect(files.saved[0].name).toMatch(/^mga-biblio-\d{4}-\d{2}-\d{2}\.json$/);
      expect(files.saved[0].type).toBe('application/json;charset=utf-8');
      expect(JSON.parse(files.saved[0].content).version).toBe(1);
      expect(fixture.componentInstance.backupStatus()).toBe('success');
    });

    it('exports the books as CSV without books marked for review', async () => {
      repository.books.set([
        testBook({ id: 'keep', title: 'Visible' }),
        testBook({ id: 'review', title: 'Pendiente', review: 'incomplete' }),
      ]);
      const fixture = TestBed.createComponent(Settings);
      fixture.detectChanges();
      const buttons = backupSection(fixture).querySelectorAll('button');

      (buttons[1] as HTMLButtonElement).click();
      await fixture.whenStable();

      expect(files.saved).toHaveLength(1);
      expect(files.saved[0].name).toMatch(/^mga-biblio-\d{4}-\d{2}-\d{2}\.csv$/);
      expect(files.saved[0].type).toBe('text/csv;charset=utf-8');
      expect(files.saved[0].content.startsWith('\uFEFFsep=,\r\n')).toBe(true);
      expect(files.saved[0].content).toContain('Visible');
      expect(files.saved[0].content).not.toContain('Pendiente');
    });

    it('exports an empty library as CSV with headers only', async () => {
      const fixture = TestBed.createComponent(Settings);
      fixture.detectChanges();

      (backupSection(fixture).querySelectorAll('button')[1] as HTMLButtonElement).click();
      await fixture.whenStable();

      const lines = files.saved[0].content.split('\r\n');

      expect(lines[0]).toBe('\uFEFFsep=,');
      expect(lines[1]).toContain('title');
      expect(lines[2]).toBe('');
    });

    it('shows the exporting state while the backup is prepared', async () => {
      let finish: ((value: Awaited<ReturnType<typeof repository.exportAll>>) => void) | undefined;
      const pending = new Promise<Awaited<ReturnType<typeof repository.exportAll>>>((resolve) => {
        finish = resolve;
      });
      vi.spyOn(repository, 'exportAll').mockReturnValue(pending);
      const fixture = TestBed.createComponent(Settings);
      fixture.detectChanges();

      (backupSection(fixture).querySelector('.button--primary') as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(fixture.componentInstance.backupExporting()).toBe('json');
      expect(backupSection(fixture).querySelector('.settings__notice')).not.toBeNull();

      finish!({
        version: 1,
        exportedAt: '2026-01-01T00:00:00.000Z',
        books: [],
        shelves: [],
        loans: [],
        settings: repository.settings(),
        covers: {},
      });
      await fixture.whenStable();

      expect(fixture.componentInstance.backupExporting()).toBeNull();
    });

    it('shows an error when the backup cannot be created', async () => {
      vi.spyOn(repository, 'exportAll').mockRejectedValue(new Error('failed'));
      const fixture = TestBed.createComponent(Settings);
      fixture.detectChanges();

      (backupSection(fixture).querySelector('.button--primary') as HTMLButtonElement).click();
      await fixture.whenStable();

      expect(files.saved).toHaveLength(0);
      expect(fixture.componentInstance.backupStatus()).toBe('error');
      expect(backupSection(fixture).querySelector('.settings__error')).not.toBeNull();
    });

    it('opens the import dialog', () => {
      const fixture = TestBed.createComponent(Settings);
      fixture.detectChanges();
      const open = vi.spyOn(fixture.componentInstance.importDialog(), 'open');

      (backupSection(fixture).querySelectorAll('button')[2] as HTMLButtonElement).click();

      expect(open).toHaveBeenCalledWith();
    });
  });

  describe('data clear', () => {
    function clearSection(
      fixture: ReturnType<typeof TestBed.createComponent<Settings>>,
    ): HTMLElement {
      return fixture.nativeElement.querySelector(
        'section[aria-labelledby="settings-data-clear"]',
      ) as HTMLElement;
    }

    function trigger(
      fixture: ReturnType<typeof TestBed.createComponent<Settings>>,
    ): HTMLButtonElement {
      return clearSection(fixture).querySelector('.link-button--danger') as HTMLButtonElement;
    }

    function confirmClear(fixture: ReturnType<typeof TestBed.createComponent<Settings>>): void {
      trigger(fixture).click();
      fixture.detectChanges();

      const input = fixture.nativeElement.querySelector('#data-clear-word') as HTMLInputElement;
      input.value = 'delete';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      (
        fixture.nativeElement.querySelector(
          'app-data-clear-dialog .data-clear-dialog__actions .button--primary',
        ) as HTMLButtonElement
      ).click();
    }

    it('shows the data clear section with the action enabled even when empty', () => {
      const fixture = TestBed.createComponent(Settings);
      fixture.detectChanges();

      expect(clearSection(fixture)).not.toBeNull();
      expect(trigger(fixture).disabled).toBe(false);
      // Clearing every book is the one irreversible action: always red.
      expect(trigger(fixture).classList.contains('link-button--danger-strong')).toBe(true);
      expect(repository.books()).toHaveLength(0);
    });

    it('disables the action while the repository is not ready', () => {
      repository.ready.set(false);
      const fixture = TestBed.createComponent(Settings);
      fixture.detectChanges();

      expect(trigger(fixture).disabled).toBe(true);
    });

    it('does not delete anything when the dialog is cancelled', async () => {
      const fixture = TestBed.createComponent(Settings);
      fixture.detectChanges();
      const clearAll = vi.spyOn(repository, 'clearAll');

      trigger(fixture).click();
      fixture.detectChanges();
      (
        fixture.nativeElement.querySelector(
          'app-data-clear-dialog .data-clear-dialog__actions .button--secondary',
        ) as HTMLButtonElement
      ).click();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(clearAll).not.toHaveBeenCalled();
    });

    it('clears every book, loan and custom shelf after confirming with the word', async () => {
      repository.books.set([
        {
          id: 'book-1',
          title: 'Cien años de soledad',
          authors: ['Gabriel García Márquez'],
          cover: { kind: 'none' },
          genres: [],
          ownership: 'owned',
          readingStatus: 'pending',
          shelfIds: ['classics'],
          tags: [],
          source: 'manual',
          addedAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ]);
      repository.loans.set([
        {
          id: 'loan-1',
          bookId: 'book-1',
          direction: 'lent',
          person: 'Ana',
          since: '2026-01-02',
        },
      ]);
      repository.shelves.set([favorites, customShelf]);
      repository.settings.set({
        readingGoals: [{ year: 2026, target: 24 }],
        metadataProviders: { openLibrary: false },
      });
      const fixture = TestBed.createComponent(Settings);
      fixture.detectChanges();
      const clearAll = vi.spyOn(repository, 'clearAll');

      confirmClear(fixture);
      await fixture.whenStable();
      fixture.detectChanges();

      expect(clearAll).toHaveBeenCalledTimes(1);
      expect(repository.books()).toHaveLength(0);
      expect(repository.loans()).toHaveLength(0);
      expect(repository.shelves()).toHaveLength(1);
      expect(repository.shelves()[0].kind).toBe('favorites');
      expect(repository.settings().readingGoals).toEqual([]);
      expect(repository.settings().metadataProviders['openLibrary']).toBe(true);
      expect(clearSection(fixture).querySelector('[role="status"]')?.textContent).toContain(
        'Data deleted',
      );
      // The notice receives focus so it is scrolled into view (end of a long page).
      expect(document.activeElement).toBe(clearSection(fixture).querySelector('[role="status"]'));
      expect(trigger(fixture).disabled).toBe(false);
    });

    it('shows the clearing state while the data is being deleted', async () => {
      const fixture = TestBed.createComponent(Settings);
      fixture.detectChanges();

      let finish: (() => void) | undefined;
      vi.spyOn(repository, 'clearAll').mockReturnValue(
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
      );

      confirmClear(fixture);
      fixture.detectChanges();

      expect(fixture.componentInstance.clearingData()).toBe(true);
      expect(trigger(fixture).disabled).toBe(true);
      expect(clearSection(fixture).querySelector('[role="status"]')?.textContent).toContain(
        'Deleting data...',
      );

      finish!();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(fixture.componentInstance.clearingData()).toBe(false);
    });

    it('shows an error and keeps the data when the repository fails', async () => {
      repository.books.set([
        {
          id: 'book-1',
          title: 'Cien años de soledad',
          authors: ['Gabriel García Márquez'],
          cover: { kind: 'none' },
          genres: [],
          ownership: 'owned',
          readingStatus: 'pending',
          shelfIds: [],
          tags: [],
          source: 'manual',
          addedAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ]);
      vi.spyOn(repository, 'clearAll').mockRejectedValue(new Error('failed'));
      const fixture = TestBed.createComponent(Settings);
      fixture.detectChanges();

      confirmClear(fixture);
      await fixture.whenStable();
      fixture.detectChanges();

      expect(repository.books()).toHaveLength(1);
      expect(fixture.componentInstance.clearStatus()).toBe('error');
      expect(clearSection(fixture).querySelector('.settings__error')).not.toBeNull();
      expect(clearSection(fixture).querySelector('[role="status"]')).toBeNull();
    });
  });
});
