import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import en from '../../../assets/i18n/en.json';
import es from '../../../assets/i18n/es.json';
import type { GenreKey } from '../../core/metadata/genres';
import { GenrePicker } from './genre-picker';

describe('GenrePicker', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        GenrePicker,
        TranslocoTestingModule.forRoot({
          langs: { es, en },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'es' },
        }),
      ],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  function create(selected: readonly GenreKey[] = []): ComponentFixture<GenrePicker> {
    const fixture = TestBed.createComponent(GenrePicker);
    fixture.componentRef.setInput('selected', selected);
    fixture.detectChanges();
    return fixture;
  }

  it('starts closed and shows "Sin géneros" without a counter', () => {
    const fixture = create();
    const details = fixture.nativeElement.querySelector('details') as HTMLDetailsElement;
    const summary = fixture.nativeElement.querySelector('summary') as HTMLElement;

    expect(details.open).toBe(false);
    expect(summary.textContent).toContain('Sin géneros');
    expect(summary.textContent).not.toContain('0 género');
  });

  it('summarizes one and several genres with the right plural', () => {
    const one = create(['classic']);
    expect((one.nativeElement.querySelector('summary') as HTMLElement).textContent).toContain(
      'Clásico (1 género)',
    );

    const several = create(['mystery', 'fantasy']);
    expect((several.nativeElement.querySelector('summary') as HTMLElement).textContent).toContain(
      'Fantasía, Misterio (2 géneros)',
    );
  });

  it('sorts the options alphabetically by the active language', () => {
    const fixture = create();
    const labels = [...fixture.nativeElement.querySelectorAll('.genre-picker__option span')].map(
      (element) => (element as HTMLElement).textContent?.trim() ?? '',
    );
    const expected = [...labels].sort(
      new Intl.Collator('es', { sensitivity: 'base', numeric: true }).compare,
    );

    expect(labels).toEqual(expected);
    expect(labels[0]).toBe('Autoayuda');
  });

  it('checks the selected genres and emits the toggled key', () => {
    const fixture = create(['classic']);
    const inputs = fixture.nativeElement.querySelectorAll(
      '.genre-picker__option input',
    ) as NodeListOf<HTMLInputElement>;
    const classic = [...inputs].find((input) => input.value === 'classic');
    const fantasy = [...inputs].find((input) => input.value === 'fantasy');
    const emitted: GenreKey[] = [];

    fixture.componentInstance.toggled.subscribe((key) => emitted.push(key));

    expect(classic?.checked).toBe(true);
    expect(fantasy?.checked).toBe(false);

    classic?.click();
    fixture.detectChanges();

    expect(emitted).toEqual(['classic']);
  });

  it('translates the summary and labels when the language changes', async () => {
    const fixture = create(['classic', 'fantasy']);
    const transloco = TestBed.inject(TranslocoService);

    transloco.setActiveLang('en');
    fixture.detectChanges();
    await fixture.whenStable();

    const summary = fixture.nativeElement.querySelector('summary') as HTMLElement;
    expect(summary.textContent).toContain('Classic, Fantasy (2 genres)');
    expect(fixture.nativeElement.querySelector('.genre-picker__option span').textContent).toContain(
      'Adventure',
    );
  });

  it('closes with Escape', () => {
    const fixture = create();
    const details = fixture.nativeElement.querySelector('details') as HTMLDetailsElement;
    details.open = true;

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(details.open).toBe(false);
  });
});
