import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import en from '../../../assets/i18n/en.json';
import es from '../../../assets/i18n/es.json';
import type { Book } from '../../core/models';
import { createDefaultUserSettings } from '../../core/models';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { FakeLibraryRepository } from '../../testing/fake-library.repository';
import { Stats } from './stats';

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

describe('Stats', () => {
  let repository: FakeLibraryRepository;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        Stats,
        TranslocoTestingModule.forRoot({
          langs: { es, en },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        { provide: LibraryRepository, useClass: FakeLibraryRepository },
        provideRouter([]),
      ],
    }).compileComponents();

    repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('shows the challenge for the current year when a goal is set', () => {
    const year = new Date().getFullYear();
    repository.books.set([createBook({ finishedAt: `${year}-01-15` })]);
    repository.settings.set({
      ...createDefaultUserSettings(),
      readingGoals: [{ year, target: 10 }],
    });

    const fixture = TestBed.createComponent(Stats);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Annual challenge');
    expect(fixture.nativeElement.textContent).toContain('1 of 10 books read');
  });

  it('shows the challenge even before the first book is read', () => {
    const year = new Date().getFullYear();
    repository.books.set([createBook({ readingStatus: 'pending' })]);
    repository.settings.set({
      ...createDefaultUserSettings(),
      readingGoals: [{ year, target: 10 }],
    });

    const fixture = TestBed.createComponent(Stats);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Annual challenge');
    expect(fixture.nativeElement.textContent).toContain('0 of 10 books read');
  });

  it('lists a past year goal in the all-years list', () => {
    const year = new Date().getFullYear();
    repository.books.set([createBook({ finishedAt: `${year - 1}-01-15` })]);
    repository.settings.set({
      ...createDefaultUserSettings(),
      readingGoals: [{ year: year - 1, target: 10 }],
    });

    const fixture = TestBed.createComponent(Stats);
    fixture.detectChanges();

    const select = fixture.nativeElement.querySelector('#stats-year') as HTMLSelectElement;
    select.value = 'all';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Challenges by year');
    expect(fixture.nativeElement.textContent).toContain('1 of 10 books read');
  });

  it('hides the challenge without a goal and for all years', () => {
    const year = new Date().getFullYear();
    repository.books.set([createBook({ finishedAt: `${year}-01-15` })]);

    const fixture = TestBed.createComponent(Stats);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('Annual challenge');

    repository.settings.set({
      ...createDefaultUserSettings(),
      readingGoals: [{ year, target: 0 }],
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('Annual challenge');

    // A goal saved for another year does not apply to the year being viewed.
    repository.settings.set({
      ...createDefaultUserSettings(),
      readingGoals: [{ year: year - 1, target: 4 }],
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('Annual challenge');

    repository.settings.set({
      ...createDefaultUserSettings(),
      readingGoals: [{ year, target: 10 }],
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Annual challenge');

    const select = fixture.nativeElement.querySelector('#stats-year') as HTMLSelectElement;
    select.value = 'all';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    // For all years: one row per saved challenge, and the monthly chart adds up.
    expect(fixture.nativeElement.textContent).not.toContain('Annual challenge');
    expect(fixture.nativeElement.textContent).toContain('Challenges by year');
    expect(fixture.nativeElement.textContent).toContain('1 of 10 books read');
    expect(fixture.nativeElement.textContent).toContain('Reading by month');
  });

  it('shows genre and rating distributions of the period read books', () => {
    const year = new Date().getFullYear();
    repository.books.set([
      createBook({
        id: 'a',
        finishedAt: `${year}-01-15`,
        genres: ['mystery', 'historical'],
        rating: 5,
      }),
      createBook({ id: 'b', finishedAt: `${year}-02-15`, genres: ['classic'], rating: 3 }),
      createBook({
        id: 'unread',
        readingStatus: 'pending',
        genres: ['fantasy'],
        rating: 1,
      }),
    ]);

    const fixture = TestBed.createComponent(Stats);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;

    expect(text).toContain('Top genres');
    expect(text).toContain('Each book counts only in its first genre.');
    expect(text).toContain('Mystery');
    expect(text).not.toContain('Fantasy');
    // Historical is only the second genre of book a, so it is not counted.
    expect(text).not.toContain('Historical fiction');
    expect(text).toContain('How you rate');
    expect(text).toContain('5 stars');
  });

  it('shows curiosities and repeated authors of the period', () => {
    const year = new Date().getFullYear();
    repository.books.set([
      createBook({
        id: 'long',
        title: 'Long Book',
        finishedAt: `${year}-01-15`,
        pages: 800,
        publishedYear: 1990,
        price: 10,
        authors: ['Gabriel García Márquez'],
      }),
      createBook({
        id: 'old',
        title: 'Old Book',
        finishedAt: `${year}-02-15`,
        pages: 100,
        publishedYear: 1970,
        price: 5,
        authors: ['Gabriel García Márquez'],
      }),
    ]);

    const fixture = TestBed.createComponent(Stats);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;

    expect(text).toContain('Curiosities');
    expect(text).toContain('The longest');
    expect(text).toContain('Long Book');
    expect(text).toContain('The oldest');
    expect(text).toContain('Old Book');
    expect(text).toContain('About 4.5 cm');
    expect(text).toContain('800 pages');
    expect(text).toContain('Repeated authors');

    const bookLinks = fixture.nativeElement.querySelectorAll(
      '.stats__curiosity-book',
    ) as NodeListOf<HTMLAnchorElement>;

    expect(bookLinks.length).toBe(2);
    expect(bookLinks[0].getAttribute('href')).toBe('/book/long');
    expect(bookLinks[1].getAttribute('href')).toBe('/book/old');
    expect(text).toContain('Gabriel García Márquez');
  });

  it('omits the curiosities and repeated-authors panels when there is nothing to show', () => {
    const year = new Date().getFullYear();
    repository.books.set([createBook({ finishedAt: `${year}-01-15` })]);

    const fixture = TestBed.createComponent(Stats);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('Curiosities');
    expect(fixture.nativeElement.textContent).not.toContain('Repeated authors');
  });

  it('clamps the challenge bar when more books are read than the target', () => {
    const year = new Date().getFullYear();
    repository.books.set([
      createBook({ id: 'a', finishedAt: `${year}-01-15` }),
      createBook({ id: 'b', finishedAt: `${year}-02-15` }),
    ]);
    repository.settings.set({
      ...createDefaultUserSettings(),
      readingGoals: [{ year, target: 1 }],
    });

    const fixture = TestBed.createComponent(Stats);
    fixture.detectChanges();

    const bar = fixture.nativeElement.querySelector('[role="progressbar"]') as HTMLElement;

    expect(bar.getAttribute('aria-valuemax')).toBe('1');
    expect(bar.getAttribute('aria-valuenow')).toBe('1');
  });

  it('shows twelve months with their counts, zero only for assistive tech', () => {
    const year = new Date().getFullYear();
    repository.books.set([createBook({ finishedAt: `${year}-01-15` })]);

    const fixture = TestBed.createComponent(Stats);
    fixture.detectChanges();

    const months = fixture.nativeElement.querySelectorAll('.stats__month');

    expect(months.length).toBe(12);
    expect(months[0].textContent).toContain('1');
    expect(months[1].textContent).toContain('0');
    expect(months[1].querySelector('.stats__month-value')?.textContent?.trim()).toBe('');
  });

  it('switches the summary to a specific chosen year', () => {
    const year = new Date().getFullYear();
    repository.books.set([
      createBook({ id: 'now', finishedAt: `${year}-01-15` }),
      createBook({ id: 'old-a', finishedAt: `${year - 1}-01-15` }),
      createBook({ id: 'old-b', finishedAt: `${year - 1}-02-15` }),
    ]);

    const fixture = TestBed.createComponent(Stats);
    fixture.detectChanges();

    const firstItem = () => fixture.nativeElement.querySelector('.stats__item') as HTMLElement;
    const select = fixture.nativeElement.querySelector('#stats-year') as HTMLSelectElement;

    // The visible selection matches the year actually shown.
    expect(select.value).toBe(String(year));
    expect(firstItem().textContent).toContain('1');

    select.value = String(year - 1);
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(select.value).toBe(String(year - 1));
    expect(firstItem().textContent).toContain('2');
  });

  it('links the first summary card to the year and each month bar to its month (STAT-09)', () => {
    const year = new Date().getFullYear();
    repository.books.set([
      createBook({ id: 'a', finishedAt: `${year}-01-15` }),
      createBook({ id: 'b', finishedAt: `${year}-03-15` }),
    ]);

    const fixture = TestBed.createComponent(Stats);
    fixture.detectChanges();

    const summaryLink = fixture.nativeElement.querySelector(
      '.stats__summary-link',
    ) as HTMLAnchorElement;
    const monthLinks = fixture.nativeElement.querySelectorAll(
      '.stats__month-link',
    ) as NodeListOf<HTMLAnchorElement>;

    expect(summaryLink.getAttribute('href')).toBe(`/stats/readings?year=${year}`);
    expect([...monthLinks].map((link) => link.getAttribute('href'))).toEqual([
      `/stats/readings?year=${year}&month=1`,
      `/stats/readings?year=${year}&month=3`,
    ]);

    // In "all years" the card groups by year and the months are not links.
    const select = fixture.nativeElement.querySelector('#stats-year') as HTMLSelectElement;
    select.value = 'all';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(
      (
        fixture.nativeElement.querySelector('.stats__summary-link') as HTMLAnchorElement
      ).getAttribute('href'),
    ).toBe('/stats/readings?year=all');
    expect(fixture.nativeElement.querySelectorAll('.stats__month-link').length).toBe(0);

    // A year with no finished readings is listed (it has a goal) but its card is not a link.
    repository.settings.set({
      ...createDefaultUserSettings(),
      readingGoals: [{ year: year - 1, target: 3 }],
    });
    fixture.detectChanges();
    select.value = String(year - 1);
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.stats__summary-link')).toBeNull();
  });
});
