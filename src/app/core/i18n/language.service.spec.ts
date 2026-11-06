import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { LANGUAGE_STORAGE_KEY } from './language';
import { LanguageService } from './language.service';

describe('LanguageService', () => {
  let service: LanguageService;
  let transloco: TranslocoService;
  let document: Document;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { es: {}, en: {} },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'en' },
        }),
      ],
    }).compileComponents();

    service = TestBed.inject(LanguageService);
    transloco = TestBed.inject(TranslocoService);
    document = TestBed.inject(DOCUMENT);

    document.defaultView?.localStorage.clear();
  });

  it('uses the stored language on startup', async () => {
    document.defaultView?.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'es');

    await service.init();

    expect(transloco.getActiveLang()).toBe('es');
    expect(service.language()).toBe('es');
    expect(document.documentElement.lang).toBe('es');
  });

  it('applies and stores language changes', async () => {
    await service.set('en');

    expect(transloco.getActiveLang()).toBe('en');
    expect(service.language()).toBe('en');
    expect(document.documentElement.lang).toBe('en');
    expect(document.defaultView?.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en');
  });
});
