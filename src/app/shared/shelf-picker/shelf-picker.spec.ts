import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { vi } from 'vitest';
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
    vi.restoreAllMocks();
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

  function stubGeometry(
    fixture: ComponentFixture<ShelfPicker>,
    summaryTop: number,
    summaryBottom: number,
    panelHeight: number,
  ): void {
    const details = fixture.nativeElement.querySelector('details') as HTMLDetailsElement;
    const summary = details.querySelector('summary') as HTMLElement;
    const panel = details.querySelector('.shelf-picker__panel') as HTMLElement;

    summary.getBoundingClientRect = () =>
      ({ top: summaryTop, bottom: summaryBottom }) as unknown as DOMRect;
    panel.getBoundingClientRect = () =>
      ({ height: panelHeight }) as unknown as DOMRect;
  }

  function openPanel(fixture: ComponentFixture<ShelfPicker>): HTMLDetailsElement {
    const details = fixture.nativeElement.querySelector('details') as HTMLDetailsElement;
    details.open = true;
    details.dispatchEvent(new Event('toggle'));
    fixture.detectChanges();
    return details;
  }

  it('opens the panel downwards when there is room below', () => {
    const fixture = create([]);
    stubGeometry(fixture, 60, 100, 240);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(844);

    const details = openPanel(fixture);

    expect(details.classList.contains('shelf-picker--up')).toBe(false);
  });

  it('opens the panel upwards when the summary is close to the bottom', () => {
    const fixture = create([]);
    stubGeometry(fixture, 760, 800, 240);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(844);

    const details = openPanel(fixture);

    expect(details.classList.contains('shelf-picker--up')).toBe(true);
  });

  it('resets the direction when the panel closes', () => {
    const fixture = create([]);
    stubGeometry(fixture, 760, 800, 240);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(844);

    const details = openPanel(fixture);
    expect(details.classList.contains('shelf-picker--up')).toBe(true);

    details.open = false;
    details.dispatchEvent(new Event('toggle'));
    fixture.detectChanges();

    expect(details.classList.contains('shelf-picker--up')).toBe(false);
  });
});
