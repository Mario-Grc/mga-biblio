import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { createSampleLibrary } from '../../data/sample/sample-library';
import { CoverImageService } from '../../core/covers/cover-image.service';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { FakeLibraryRepository } from '../../testing/fake-library.repository';
import en from '../../../assets/i18n/en.json';
import es from '../../../assets/i18n/es.json';
import { BookEdit } from './book-edit';

describe('BookEdit', () => {
  let repository: FakeLibraryRepository;

  const sample = createSampleLibrary(new Date('2026-01-01T00:00:00.000Z'));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        BookEdit,
        TranslocoTestingModule.forRoot({
          langs: { es, en },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'es' },
        }),
      ],
      providers: [
        provideRouter(
          [
            { path: 'library', children: [] },
            { path: 'book/:id', children: [] },
            { path: 'edit/:id', outlet: 'modal', children: [] },
          ],
          withComponentInputBinding(),
        ),
        { provide: LibraryRepository, useClass: FakeLibraryRepository },
        {
          provide: CoverImageService,
          useValue: { prepareCover: async () => new Blob(['cover'], { type: 'image/jpeg' }) },
        },
      ],
    }).compileComponents();

    repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  function create(id = sample.books[0].id): ComponentFixture<BookEdit> {
    const fixture = TestBed.createComponent(BookEdit);
    fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
    return fixture;
  }

  async function settle(fixture: ComponentFixture<BookEdit>): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('fills the form with the stored book', () => {
    const book = sample.books[0];
    repository.books.set([book]);
    const fixture = create(book.id);

    expect(fixture.componentInstance.model()).toMatchObject({
      title: book.title,
      authors: book.authors.join('\n'),
      price: book.price ?? null,
    });
    expect(fixture.nativeElement.querySelector('app-book-form input')!.value).toBe(book.title);
  });

  it('saves the edited bibliographic fields', async () => {
    const book = sample.books[0];
    repository.books.set([book]);
    const fixture = create(book.id);

    fixture.componentInstance.model.update((draft) => ({
      ...draft,
      title: '  Título corregido  ',
      price: 19.95,
    }));
    fixture.detectChanges();

    fixture.nativeElement.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle(fixture);

    expect(repository.books()[0]).toMatchObject({
      title: 'Título corregido',
      price: 19.95,
    });
  });

  it('clears the review flag when editing completes the book', async () => {
    const book = {
      ...sample.books[0],
      title: '',
      authors: [],
      review: 'incomplete' as const,
    };
    repository.books.set([book]);
    const fixture = create(book.id);

    fixture.componentInstance.model.update((draft) => ({
      ...draft,
      title: 'Título completado',
      authors: 'Autora completada',
    }));
    fixture.detectChanges();

    fixture.nativeElement.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle(fixture);

    expect(repository.books()[0]).toMatchObject({
      title: 'Título completado',
      authors: ['Autora completada'],
      review: undefined,
    });
  });

  it('deletes the book and its loans after confirming', async () => {
    const book = sample.books[0];
    const router = TestBed.inject(Router);
    repository.books.set([book]);
    repository.loans.set([
      {
        id: 'loan-1',
        bookId: book.id,
        direction: 'lent',
        person: 'Marta',
        since: '2026-01-10',
      },
    ]);
    await router.navigateByUrl(`/book/${book.id}(modal:edit/${book.id})`);
    const fixture = create(book.id);

    fixture.componentInstance.openDelete();
    fixture.detectChanges();

    const confirm = fixture.nativeElement.querySelector(
      'app-confirm-dialog .button--primary',
    ) as HTMLButtonElement;
    confirm.click();
    await settle(fixture);

    expect(repository.books()).toHaveLength(0);
    expect(repository.loans()).toHaveLength(0);
    expect(router.url).toBe('/library');
  });

  it('shows the not found state when the book does not exist', () => {
    const fixture = create('missing-book');

    expect(fixture.nativeElement.querySelector('app-empty-state')).not.toBeNull();
  });

  it('returns to the book detail when the dialog is closed', async () => {
    const book = sample.books[0];
    repository.books.set([book]);
    const router = TestBed.inject(Router);
    await router.navigateByUrl(`/book/${book.id}(modal:edit/${book.id})`);

    const fixture = create(book.id);
    fixture.componentInstance.onDialogClosed();
    await fixture.whenStable();

    expect(router.url).toBe(`/book/${book.id}`);
  });

  it('does not save the form while a cover change is in flight', async () => {
    const book = sample.books[0];
    repository.books.set([book]);
    const fixture = create(book.id);
    const root = fixture.nativeElement as HTMLElement;
    const patch = vi.spyOn(repository, 'patchBook');

    fixture.componentInstance.coverEditor()?.saving.set(true);
    fixture.componentInstance.model.update((draft) => ({ ...draft, title: 'Otro título' }));
    fixture.detectChanges();

    Array.from(root.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.includes('Guardar cambios'))!
      .click();
    await settle(fixture);

    expect(patch).not.toHaveBeenCalled();
    expect(repository.books()[0].title).toBe(book.title);
  });

  it('changes the cover from the edit dialog and clears the review flag', async () => {
    const book = {
      ...sample.books[0],
      cover: { kind: 'none' as const },
      review: 'incomplete' as const,
    };
    repository.books.set([book]);
    const fixture = create(book.id);
    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector<HTMLInputElement>('input[type="file"]')!;

    expect(input).not.toBeNull();
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [new File(['image'], 'cover.jpg', { type: 'image/jpeg' })],
    });

    input.dispatchEvent(new Event('change'));
    await settle(fixture);

    expect(repository.books()[0]).toMatchObject({
      cover: { kind: 'custom' },
      review: undefined,
    });
  });

  it('restores the original cover from the edit dialog', async () => {
    const book = {
      ...sample.books[0],
      cover: { kind: 'custom' as const },
      coverOriginal: { kind: 'remote' as const, url: 'https://example.com/cover.jpg' },
      review: 'incomplete' as const,
    };
    repository.books.set([book]);
    const fixture = create(book.id);
    const root = fixture.nativeElement as HTMLElement;

    const restore = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((button) =>
      button.textContent?.includes('Recuperar la portada original'),
    )!;
    expect(restore).not.toBeUndefined();

    restore.click();
    await settle(fixture);

    expect(repository.books()[0]).toMatchObject({
      cover: { kind: 'remote', url: 'https://example.com/cover.jpg' },
      coverOriginal: undefined,
      review: undefined,
    });
  });
});
