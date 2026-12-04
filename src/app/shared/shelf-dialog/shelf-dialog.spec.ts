import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import en from '../../../assets/i18n/en.json';
import es from '../../../assets/i18n/es.json';
import type { Shelf } from '../../core/models';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { FakeLibraryRepository } from '../../testing/fake-library.repository';
import { ShelfDialog } from './shelf-dialog';

const classics: Shelf = {
  id: 'classics',
  kind: 'custom',
  name: 'Clásicos',
  color: 'brown',
  order: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
};

describe('ShelfDialog', () => {
  let repository: FakeLibraryRepository;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ShelfDialog,
        TranslocoTestingModule.forRoot({
          langs: { es, en },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'es' },
        }),
      ],
      providers: [{ provide: LibraryRepository, useClass: FakeLibraryRepository }],
    }).compileComponents();

    repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  function create(): ComponentFixture<ShelfDialog> {
    const fixture = TestBed.createComponent(ShelfDialog);
    fixture.detectChanges();
    return fixture;
  }

  async function submit(fixture: ComponentFixture<ShelfDialog>): Promise<void> {
    fixture.detectChanges();
    fixture.nativeElement.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function errorText(fixture: ComponentFixture<ShelfDialog>): string {
    return (
      (fixture.nativeElement.querySelector('.field__error') as HTMLElement | null)?.textContent ??
      ''
    );
  }

  it('creates a shelf with the normalized name and the chosen color', async () => {
    const fixture = create();
    fixture.componentInstance.open();
    fixture.componentInstance.model.set({ name: '  Club   de lectura ', color: 'teal' });

    await submit(fixture);

    expect(repository.shelves()).toHaveLength(1);
    expect(repository.shelves()[0]).toMatchObject({
      kind: 'custom',
      name: 'Club de lectura',
      color: 'teal',
      order: 1,
    });
  });

  it('picks the first free color when it opens for creation', () => {
    repository.shelves.set([{ ...classics, color: 'moss' }]);
    const fixture = create();

    fixture.componentInstance.open();

    expect(fixture.componentInstance.model().color).toBe('teal');
  });

  it('edits an existing shelf and keeps its id, order and date', async () => {
    repository.shelves.set([classics]);
    const fixture = create();
    fixture.componentInstance.open(classics);
    fixture.detectChanges();

    const nameInput = fixture.nativeElement.querySelector('input[type="text"]') as HTMLInputElement;
    const brown = fixture.nativeElement.querySelector(
      'input[type="radio"][value="brown"]',
    ) as HTMLInputElement;

    expect(nameInput.value).toBe('Clásicos');
    expect(brown.checked).toBe(true);

    fixture.componentInstance.model.set({ name: '  Otros   libros ', color: 'teal' });

    await submit(fixture);

    expect(repository.shelves()[0]).toMatchObject({
      id: 'classics',
      name: 'Otros libros',
      color: 'teal',
      order: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
  });

  it('does not count the shelf being edited as a duplicate', async () => {
    repository.shelves.set([classics]);
    const fixture = create();
    fixture.componentInstance.open(classics);
    fixture.componentInstance.model.set({ name: 'Clásicos', color: 'teal' });

    await submit(fixture);

    expect(repository.shelves()[0]).toMatchObject({ id: 'classics', color: 'teal' });
    expect(errorText(fixture)).toBe('');
  });

  it('rejects a duplicate name without saving', async () => {
    repository.shelves.set([classics]);
    const fixture = create();
    fixture.componentInstance.open();
    fixture.componentInstance.model.set({ name: 'clasicos', color: 'teal' });

    await submit(fixture);

    expect(repository.shelves()).toHaveLength(1);
    expect(errorText(fixture)).toContain('Ya tienes una estantería con ese nombre');
  });

  it('rejects an empty name without saving', async () => {
    const fixture = create();
    fixture.componentInstance.open();
    fixture.componentInstance.model.set({ name: '   ', color: 'teal' });

    await submit(fixture);

    expect(repository.shelves()).toHaveLength(0);
    expect(errorText(fixture)).toContain('Escribe un nombre para la estantería');
  });

  it('rejects a name longer than the limit without saving', async () => {
    const fixture = create();
    fixture.componentInstance.open();
    fixture.componentInstance.model.set({ name: 'a'.repeat(21), color: 'teal' });

    await submit(fixture);

    expect(repository.shelves()).toHaveLength(0);
    expect(errorText(fixture)).toContain('20');
  });

  it('shows an error and stays open when the repository fails', async () => {
    vi.spyOn(repository, 'saveShelf').mockRejectedValue(new Error('failed'));
    const fixture = create();
    fixture.componentInstance.open();
    fixture.componentInstance.model.set({ name: 'Nueva', color: 'teal' });

    await submit(fixture);

    expect(fixture.componentInstance.error()).toBe(true);
    expect(errorText(fixture)).toContain('No se pudo guardar la estantería');
    expect((fixture.nativeElement.querySelector('dialog') as HTMLDialogElement).open).toBe(true);
  });
});
