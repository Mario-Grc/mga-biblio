import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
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
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('shows the registered sources with their switches on by default', () => {
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const checkbox = fixture.nativeElement.querySelector(
      '.source__label input',
    ) as HTMLInputElement;

    expect(checkbox.checked).toBe(true);
  });

  it('stores a disabled source in the user settings', async () => {
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const checkbox = fixture.nativeElement.querySelector(
      '.source__label input',
    ) as HTMLInputElement;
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

    const checkbox = fixture.nativeElement.querySelector(
      '.source__label input',
    ) as HTMLInputElement;

    expect(checkbox.disabled).toBe(true);
  });

  it('keeps the existing reading goal when saving sources', async () => {
    repository.settings.set({
      readingGoal: { year: 2026, target: 24 },
      metadataProviders: { openLibrary: true },
    });
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const checkbox = fixture.nativeElement.querySelector(
      '.source__label input',
    ) as HTMLInputElement;
    checkbox.checked = false;
    checkbox.dispatchEvent(new Event('change'));
    await fixture.whenStable();

    expect(repository.settings().readingGoal).toEqual({ year: 2026, target: 24 });
  });
});
