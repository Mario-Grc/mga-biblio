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

    expect(firstItem().textContent).toContain('1');

    const select = fixture.nativeElement.querySelector('#stats-year') as HTMLSelectElement;
    select.value = String(year - 1);
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(firstItem().textContent).toContain('2');
  });
});
