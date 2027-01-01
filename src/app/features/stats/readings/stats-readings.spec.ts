import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import en from '../../../../assets/i18n/en.json';
import es from '../../../../assets/i18n/es.json';
import type { Book } from '../../../core/models';
import { createDefaultUserSettings } from '../../../core/models';
import { LibraryRepository } from '../../../core/repositories/library.repository';
import { FakeLibraryRepository } from '../../../testing/fake-library.repository';
import { StatsReadings } from './stats-readings';

function createBook(overrides: Partial<Book> = {}): Book {
  return {
    id: 'book-1',
    title: 'Cien años de soledad',
    authors: ['Gabriel García Márquez'],
    cover: { kind: 'none' },
    ownership: 'owned',
    readingStatus: 'read',
    shelfIds: [],
    tags: [],
    genres: [],
    source: 'manual',
    addedAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('StatsReadings', () => {
  let repository: FakeLibraryRepository;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        StatsReadings,
        TranslocoTestingModule.forRoot({
          langs: { es, en },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        { provide: LibraryRepository, useClass: FakeLibraryRepository },
        provideRouter([{ path: 'stats/readings', component: StatsReadings }]),
      ],
    }).compileComponents();

    repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
    repository.settings.set(createDefaultUserSettings());
    repository.books.set([
      createBook({ id: 'mar', title: 'March Book', finishedAt: '2026-03-10' }),
      createBook({ id: 'jan-b', title: 'January Second', finishedAt: '2026-01-20' }),
      createBook({ id: 'jan-a', title: 'January First', finishedAt: '2026-01-05' }),
      createBook({ id: 'old', title: 'Old Book', finishedAt: '2025-06-01' }),
    ]);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('shows a year as a timeline of months in chronological order', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/stats/readings?year=2026');
    harness.detectChanges();

    const element = harness.routeNativeElement!;
    const text = element.textContent ?? '';

    expect(element.querySelector('h1')!.textContent).toContain('Books read in 2026');
    expect(text).toContain('3 finished readings');
    expect(text.indexOf('January')).toBeLessThan(text.indexOf('March'));

    const covers = element.querySelectorAll<HTMLAnchorElement>('.readings__cover');
    expect([...covers].map((link) => link.getAttribute('href'))).toEqual([
      '/book/jan-a',
      '/book/jan-b',
      '/book/mar',
    ]);
    expect(covers[0].getAttribute('aria-label')).toContain('January First');
    expect(covers[0].textContent).toContain('Jan 5');
  });

  it('shows a single month without a repeated month heading', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/stats/readings?year=2026&month=3');
    harness.detectChanges();

    const element = harness.routeNativeElement!;

    expect(element.querySelector('h1')!.textContent).toContain('March 2026');
    expect(element.querySelector('h2')).toBeNull();
    expect(element.querySelector('.readings__dot')).toBeNull();
    expect(element.querySelectorAll('.readings__cover').length).toBe(1);
    expect(element.querySelector<HTMLAnchorElement>('.readings__cover')!.getAttribute('href')).toBe(
      '/book/mar',
    );
  });

  it('groups all years by year, most recent first', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/stats/readings?year=all');
    harness.detectChanges();

    const element = harness.routeNativeElement!;
    const text = element.textContent ?? '';
    const headings = [...element.querySelectorAll('.readings__group h2')].map(
      (h2) => h2.textContent,
    );

    expect(element.querySelector('h1')!.textContent).toContain('Books read by year');
    expect(headings).toEqual(['2026', '2025']);
    expect(text.indexOf('2026')).toBeLessThan(text.indexOf('2025'));
    expect(element.querySelectorAll('.readings__cover').length).toBe(4);
  });

  it('shows the empty state for an invalid or empty period', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/stats/readings?year=2026&month=13');
    harness.detectChanges();

    const element = harness.routeNativeElement!;

    expect(element.textContent).toContain('No readings in this period');
    expect(element.querySelectorAll('.readings__cover').length).toBe(0);
    expect(element.querySelector('h1')!.textContent).toContain('Readings');
    expect(element.querySelector<HTMLAnchorElement>('a')!.getAttribute('href')).toBe('/stats');

    await harness.navigateByUrl('/stats/readings?year=2030');
    harness.detectChanges();
    expect(harness.routeNativeElement!.textContent).toContain('No readings in this period');

    await harness.navigateByUrl('/stats/readings?year=all&month=3');
    harness.detectChanges();
    expect(harness.routeNativeElement!.textContent).toContain('No readings in this period');

    await harness.navigateByUrl('/stats/readings');
    harness.detectChanges();
    expect(harness.routeNativeElement!.textContent).toContain('No readings in this period');
  });

  it('retranslates the all-years title when the language changes', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/stats/readings?year=all');
    harness.detectChanges();

    expect(harness.routeNativeElement!.querySelector('h1')!.textContent).toContain(
      'Books read by year',
    );

    TestBed.inject(TranslocoService).setActiveLang('es');
    harness.detectChanges();

    expect(harness.routeNativeElement!.querySelector('h1')!.textContent).toContain(
      'Libros leídos por año',
    );
  });
});
