import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import en from '../../../assets/i18n/en.json';
import es from '../../../assets/i18n/es.json';
import type { Shelf } from '../../core/models';
import { createFavoritesShelf } from '../../core/models';
import { ShelfPicker, type ShelfToggle } from './shelf-picker';

const shelves: Shelf[] = [
  createFavoritesShelf('2026-01-01T00:00:00.000Z'),
  {
    id: 'classics',
    kind: 'custom',
    name: 'Clásicos',
    color: 'brown',
    order: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

describe('ShelfPicker', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ShelfPicker,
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

  function create(selectedIds: readonly string[]): ComponentFixture<ShelfPicker> {
    const fixture = TestBed.createComponent(ShelfPicker);
    fixture.componentRef.setInput('shelves', shelves);
    fixture.componentRef.setInput('selectedIds', selectedIds);
    fixture.detectChanges();
    return fixture;
  }

  it('summarizes the selected shelves', () => {
    const fixture = create(['classics']);
    const summary = fixture.nativeElement.querySelector('summary') as HTMLElement;

    expect(summary.textContent).toContain('Clásicos');
    expect(summary.textContent).not.toContain('Favoritos');
  });

  it('shows an empty summary when nothing is selected', () => {
    const fixture = create([]);
    const summary = fixture.nativeElement.querySelector('summary') as HTMLElement;

    expect(summary.textContent).toContain('Sin estanterías');
  });

  it('shows a color dot for every shelf', () => {
    const fixture = create([]);
    const colors = fixture.nativeElement.querySelectorAll('.shelf-picker__color');

    expect(colors.length).toBe(2);
    expect((colors[0] as HTMLElement).getAttribute('style')).toContain('var(--shelf-rose)');
    expect((colors[1] as HTMLElement).getAttribute('style')).toContain('var(--shelf-brown)');
  });

  it('emits the toggled shelf', () => {
    const fixture = create([]);
    const emitted: ShelfToggle[] = [];
    fixture.componentInstance.toggled.subscribe((value) => emitted.push(value));

    fixture.nativeElement.querySelectorAll('input')[1].click();

    expect(emitted).toEqual([{ id: 'classics', checked: true }]);
  });

  it('closes with Escape', () => {
    const fixture = create([]);
    const details = fixture.nativeElement.querySelector('details') as HTMLDetailsElement;
    details.open = true;

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(details.open).toBe(false);
  });
});
