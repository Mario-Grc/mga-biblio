import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { vi } from 'vitest';
import en from '../../../assets/i18n/en.json';
import es from '../../../assets/i18n/es.json';
import { CoverService } from '../../core/covers/cover.service';
import type { Book } from '../../core/models';
import { CoverEditor } from './cover-editor';

function book(overrides: Partial<Book> = {}): Book {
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
    source: 'manual',
    addedAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('CoverEditor', () => {
  const covers = {
    replaceCustomCover: vi.fn(async () => undefined),
    restoreOriginalCover: vi.fn(async () => undefined),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    await TestBed.configureTestingModule({
      imports: [
        CoverEditor,
        TranslocoTestingModule.forRoot({
          langs: { es, en },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'es' },
        }),
      ],
      providers: [{ provide: CoverService, useValue: covers }],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  function render(overrides: Partial<Book> = {}) {
    const fixture = TestBed.createComponent(CoverEditor);
    const currentBook = book(overrides);
    fixture.componentRef.setInput('book', currentBook);
    fixture.detectChanges();
    return { fixture, currentBook, element: fixture.nativeElement as HTMLElement };
  }

  it('shows the change button and hides restore without a custom cover', () => {
    const { element } = render();

    expect(element.querySelector('button')?.textContent).toContain('Subir portada');
    expect(element.textContent).not.toContain('Recuperar la portada original');
    // The saved live region is always mounted (empty until a save succeeds).
    expect(element.querySelector('.visually-hidden')?.textContent?.trim()).toBe('');
  });

  it('uploads the selected file as the new cover', async () => {
    const { fixture, currentBook, element } = render();
    const input = element.querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = new File(['image'], 'cover.jpg', { type: 'image/jpeg' });
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });

    input.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(covers.replaceCustomCover).toHaveBeenCalledWith(currentBook, file);
    expect(element.querySelector('.visually-hidden')?.getAttribute('role')).toBe('status');
  });

  it('restores the original cover from its button', async () => {
    const { fixture, currentBook, element } = render({
      cover: { kind: 'custom' },
      coverOriginal: { kind: 'remote', url: 'https://example.com/cover.jpg' },
    });

    Array.from(element.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.includes('Recuperar la portada original'))!
      .click();
    await fixture.whenStable();

    expect(covers.restoreOriginalCover).toHaveBeenCalledWith(currentBook);
  });

  it('disables its buttons while the host is busy or a change is in flight', () => {
    const { fixture, element } = render();

    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    expect(element.querySelector<HTMLButtonElement>('button')?.disabled).toBe(true);

    fixture.componentRef.setInput('disabled', false);
    fixture.componentInstance.saving.set(true);
    fixture.detectChanges();
    expect(element.querySelector<HTMLButtonElement>('button')?.disabled).toBe(true);
  });

  it('hides the buttons when showButtons is false but keeps the file input', () => {
    const { fixture, element } = render();
    fixture.componentRef.setInput('showButtons', false);
    fixture.detectChanges();

    expect(element.querySelector('button')).toBeNull();
    expect(element.querySelector('input[type="file"]')).not.toBeNull();
  });

  it('emits coverUpdated and omits its own saved live region when announceSaved is false', async () => {
    const { fixture, element } = render();
    const updated = vi.fn();
    fixture.componentRef.setInput('announceSaved', false);
    fixture.componentInstance.coverUpdated.subscribe(updated);
    fixture.detectChanges();

    const input = element.querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = new File(['image'], 'cover.jpg', { type: 'image/jpeg' });
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });

    input.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(updated).toHaveBeenCalledTimes(1);
    expect(element.querySelector('[role="status"]')).toBeNull();
  });
});
