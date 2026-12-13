import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import en from '../../../../assets/i18n/en.json';
import es from '../../../../assets/i18n/es.json';
import { FileService } from '../../../core/files/file.service';
import { LibraryRepository } from '../../../core/repositories/library.repository';
import { createFavoritesShelf, createDefaultUserSettings, type Book } from '../../../core/models';
import { FakeFileService } from '../../../testing/fake-file.service';
import { FakeLibraryRepository } from '../../../testing/fake-library.repository';
import { ImportDialog } from './import-dialog';

const NOW = '2026-06-01T10:00:00.000Z';

function book(overrides: Partial<Book> = {}): Book {
  return {
    id: 'book-1',
    title: 'Book',
    authors: ['Author'],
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

function backup(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    version: 1,
    exportedAt: NOW,
    books: [],
    shelves: [],
    loans: [],
    settings: createDefaultUserSettings(),
    covers: {},
    ...overrides,
  });
}

function textFile(name: string, content: string): File {
  return new File([content], name);
}

function fakeFile(name: string, size: number): File {
  return { name, size } as File;
}

describe('ImportDialog', () => {
  let repository: FakeLibraryRepository;
  let files: FakeFileService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ImportDialog,
        TranslocoTestingModule.forRoot({
          langs: { es, en },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        { provide: LibraryRepository, useClass: FakeLibraryRepository },
        { provide: FileService, useClass: FakeFileService },
      ],
    }).compileComponents();

    repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
    files = TestBed.inject(FileService) as FakeFileService;
    repository.shelves.set([createFavoritesShelf('2026-01-01T00:00:00.000Z')]);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  function create() {
    const fixture = TestBed.createComponent(ImportDialog);
    fixture.detectChanges();
    fixture.componentInstance.open();
    fixture.detectChanges();

    return fixture;
  }

  async function select(
    fixture: ReturnType<typeof create>,
    file: File,
    content?: string,
  ): Promise<void> {
    if (content !== undefined) {
      files.text = content;
    }

    fixture.componentInstance.onFileSelected({
      target: { files: [file] },
    } as unknown as Event);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('starts on the choose state and resets on close', async () => {
    const fixture = create();
    const input = fixture.nativeElement.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;

    expect(fixture.componentInstance.state()).toBe('choose');

    await select(fixture, textFile('backup.json', backup()), backup());
    expect(fixture.componentInstance.state()).toBe('preview');

    fixture.componentInstance.onClosed();
    fixture.detectChanges();

    expect(fixture.componentInstance.state()).toBe('choose');
    expect(input.value).toBe('');
  });

  it('reports an invalid JSON, a backup from a newer version and an unknown file', async () => {
    const fixture = create();

    await select(fixture, textFile('backup.json', '{oops'), '{oops');
    expect(fixture.componentInstance.errorReason()).toBe('json');

    await select(
      fixture,
      textFile('backup.json', backup({ version: 2 })),
      backup({ version: 2 }),
    );
    expect(fixture.componentInstance.errorReason()).toBe('version');

    await select(fixture, textFile('backup.json', '{}'), '{}');
    expect(fixture.componentInstance.errorReason()).toBe('fileKind');

    await select(fixture, textFile('notes.csv', 'nope'), 'nope');
    expect(fixture.componentInstance.errorReason()).toBe('csv');
  });

  it('rejects files larger than 50 MB before reading them', async () => {
    const fixture = create();
    const readText = vi.spyOn(files, 'readText');

    await select(fixture, fakeFile('backup.json', 51 * 1024 * 1024));

    expect(readText).not.toHaveBeenCalled();
    expect(fixture.componentInstance.errorReason()).toBe('tooLarge');
  });

  it('shows a preview with counts and matching options', async () => {
    repository.books.set([book({ id: 'local', title: 'Local' })]);
    const content = backup({
      books: [book({ id: 'local', title: 'Local copy' }), book({ id: 'new', title: 'New' })],
    });
    const fixture = create();

    await select(fixture, textFile('backup.json', content), content);

    expect(fixture.componentInstance.state()).toBe('preview');
    expect(fixture.componentInstance.preview()).toMatchObject({
      totalBooks: 2,
      newBooks: 1,
      conflicts: 1,
    });
    expect(fixture.componentInstance.mode()).toBe('combine');
    expect(fixture.nativeElement.querySelectorAll('.import-dialog__choice')).toHaveLength(3);
  });

  it('shows a focusable preview heading and the translated row error reasons', async () => {
    const content = 'title,authors\n,Author\nTitle,Author';
    const fixture = create();

    await select(fixture, textFile('books.csv', content), content);

    expect(fixture.componentInstance.state()).toBe('preview');

    const heading = fixture.nativeElement.querySelector(
      '.import-dialog__subtitle',
    ) as HTMLElement;
    expect(heading).not.toBeNull();
    expect(heading.tabIndex).toBe(-1);

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('missing title');
    expect(text).not.toContain('errorReason.missing-title');
  });

  it('hides the matching options when there are no conflicts', async () => {
    const content = backup({ books: [book({ id: 'new' })] });
    const fixture = create();

    await select(fixture, textFile('backup.json', content), content);

    expect(fixture.componentInstance.hasConflicts()).toBe(false);
    expect(fixture.nativeElement.querySelector('.import-dialog__conflicts')).toBeNull();
  });

  it('recalculates the preview when the mode changes without reading again', async () => {
    repository.books.set([book({ id: 'local', title: 'Local' })]);
    const content = backup({
      books: [book({ id: 'local', title: 'Local copy' })],
      loans: [
        {
          id: 'loan',
          bookId: 'local',
          direction: 'lent',
          person: 'Ana',
          since: '2026-01-01',
        },
      ],
    });
    const fixture = create();

    await select(fixture, textFile('backup.json', content), content);
    const readText = vi.spyOn(files, 'readText');

    expect(fixture.componentInstance.preview()?.loans).toBe(0);

    fixture.componentInstance.setMode('replace');
    fixture.detectChanges();

    expect(fixture.componentInstance.preview()?.loans).toBe(1);
    expect(fixture.componentInstance.preview()?.conflicts).toBe(1);
    expect(readText).not.toHaveBeenCalled();
  });

  it('imports the resolved backup and shows the summary', async () => {
    repository.books.set([book({ id: 'local', title: 'Local' })]);
    const content = backup({
      books: [book({ id: 'local', title: 'Local copy' }), book({ id: 'new', title: 'New' })],
    });
    const fixture = create();
    await select(fixture, textFile('backup.json', content), content);
    const importAll = vi.spyOn(repository, 'importAll');

    await fixture.componentInstance.runImport();
    fixture.detectChanges();

    expect(importAll).toHaveBeenCalledTimes(1);
    const [data, mode] = importAll.mock.calls[0];

    expect(mode).toBe('merge');
    expect(data.books.map((entry) => entry.id)).toEqual(['local', 'new']);
    expect(fixture.componentInstance.summary()).toEqual({ added: 1, updated: 1, skipped: 0 });
    expect(fixture.componentInstance.state()).toBe('result');
  });

  it('reports an import failure and retries with the same preparation', async () => {
    const content = backup({ books: [book({ id: 'new' })] });
    const fixture = create();
    await select(fixture, textFile('backup.json', content), content);
    const importAll = vi
      .spyOn(repository, 'importAll')
      .mockRejectedValueOnce(new Error('failed'))
      .mockResolvedValueOnce();

    await fixture.componentInstance.runImport();
    fixture.detectChanges();

    expect(fixture.componentInstance.state()).toBe('error');
    expect(fixture.componentInstance.errorReason()).toBe('import');
    expect(fixture.componentInstance.canRetry()).toBe(true);

    fixture.componentInstance.retry();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(importAll).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.state()).toBe('result');
  });

  it('reports a quota error as a recoverable failure', async () => {
    const content = backup({ books: [book({ id: 'new' })] });
    const fixture = create();
    await select(fixture, textFile('backup.json', content), content);
    vi.spyOn(repository, 'importAll').mockRejectedValue({ name: 'QuotaExceededError' });

    await fixture.componentInstance.runImport();
    fixture.detectChanges();

    expect(fixture.componentInstance.errorReason()).toBe('quota');
  });

  it('reports a read error and can read the same file again', async () => {
    const file = textFile('backup.json', backup());
    const fixture = create();
    files.readError = new Error('unreadable');

    await select(fixture, file);
    fixture.detectChanges();

    expect(fixture.componentInstance.errorReason()).toBe('read');

    files.readError = null;
    files.text = backup();
    fixture.componentInstance.retry();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.state()).toBe('preview');
  });

  it('lets the user choose another file after an error', async () => {
    const fixture = create();

    await select(fixture, textFile('backup.json', '{oops'), '{oops');
    fixture.componentInstance.changeFile();
    fixture.detectChanges();

    expect(fixture.componentInstance.state()).toBe('choose');
    expect(fixture.componentInstance.errorReason()).toBeNull();
  });
});
