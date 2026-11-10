import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { LanguageService } from '../../core/i18n/language.service';
import { AppearanceService } from '../../core/preferences/appearance.service';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { FakeLibraryRepository } from '../../testing/fake-library.repository';
import { MetadataService } from '../../core/metadata/metadata.service';
import { METADATA_PROVIDERS } from '../../core/metadata/metadata.providers';
import type { BookMetadata, MetadataProvider } from '../../core/metadata/metadata';
import { Settings } from './settings';

class Source implements MetadataProvider {
  readonly id = 'openLibrary';
  readonly labelKey = 'settings.sources.openLibrary';
  readonly descriptionKey = 'settings.sources.openLibraryDescription';
  readonly proprietary = false;

  lookupByIsbn(): Promise<BookMetadata | null> {
    return Promise.resolve(null);
  }

  search(): Promise<BookMetadata[]> {
    return Promise.resolve([]);
  }
}

describe('Settings', () => {
  let repository: FakeLibraryRepository;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        Settings,
        TranslocoTestingModule.forRoot({
          langs: { es: {}, en: {} },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        { provide: LibraryRepository, useClass: FakeLibraryRepository },
        { provide: METADATA_PROVIDERS, useValue: [new Source()] },
      ],
    }).compileComponents();

    repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
    localStorage.clear();
    document.documentElement.removeAttribute('data-text-size');
    document.documentElement.removeAttribute('data-theme');
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('keeps the page heading only for assistive tech', () => {
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const heading = fixture.nativeElement.querySelector('h1') as HTMLElement | null;

    expect(heading).not.toBeNull();
    expect(heading!.classList.contains('visually-hidden')).toBe(true);
  });

  it('shows the registered sources with their saved switches', () => {
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const checkbox = fixture.nativeElement.querySelector('.source__row input') as HTMLInputElement;

    expect(checkbox.checked).toBe(true);
  });

  it('shows the current text size and language', () => {
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const normal = fixture.nativeElement.querySelector(
      'input[name="text-size"][value="normal"]',
    ) as HTMLInputElement;
    const spanish = fixture.nativeElement.querySelector(
      'input[name="language"][value="es"]',
    ) as HTMLInputElement;

    expect(normal.checked).toBe(true);
    expect(spanish.checked).toBe(false);
  });

  it('shows and applies the current theme', () => {
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const system = fixture.nativeElement.querySelector(
      'input[name="theme"][value="system"]',
    ) as HTMLInputElement;
    expect(system.checked).toBe(true);

    const dark = fixture.nativeElement.querySelector(
      'input[name="theme"][value="dark"]',
    ) as HTMLInputElement;
    dark.checked = true;
    dark.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    TestBed.flushEffects();

    expect(TestBed.inject(AppearanceService).themePreference()).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('applies a text size chosen in settings', () => {
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const extraLarge = fixture.nativeElement.querySelector(
      'input[name="text-size"][value="x-large"]',
    ) as HTMLInputElement;
    extraLarge.checked = true;
    extraLarge.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    TestBed.flushEffects();

    expect(TestBed.inject(AppearanceService).textSize()).toBe('x-large');
    expect(document.documentElement.getAttribute('data-text-size')).toBe('x-large');
  });

  it('changes the language from settings', async () => {
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const spanish = fixture.nativeElement.querySelector(
      'input[name="language"][value="es"]',
    ) as HTMLInputElement;
    spanish.checked = true;
    spanish.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(TestBed.inject(LanguageService).language()).toBe('es');
    expect(document.documentElement.lang).toBe('es');
  });

  it('stores a disabled source in the user settings', async () => {
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const checkbox = fixture.nativeElement.querySelector('.source__row input') as HTMLInputElement;
    checkbox.checked = false;
    checkbox.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    await fixture.whenStable();

    expect(repository.settings().metadataProviders['openLibrary']).toBe(false);
    expect(fixture.nativeElement.querySelector('.settings__notice')).not.toBeNull();
  });

  it('disables source switches while settings are loading', () => {
    repository.ready.set(false);
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const checkbox = fixture.nativeElement.querySelector('.source__row input') as HTMLInputElement;

    expect(checkbox.disabled).toBe(true);
  });

  it('keeps the existing reading goal when saving sources', async () => {
    repository.settings.set({
      readingGoal: { year: 2026, target: 24 },
      metadataProviders: { openLibrary: true },
    });
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const checkbox = fixture.nativeElement.querySelector('.source__row input') as HTMLInputElement;
    checkbox.checked = false;
    checkbox.dispatchEvent(new Event('change'));
    await fixture.whenStable();

    expect(repository.settings().readingGoal).toEqual({ year: 2026, target: 24 });
  });
});
