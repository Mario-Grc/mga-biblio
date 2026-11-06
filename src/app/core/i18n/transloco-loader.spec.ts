import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoHttpLoader } from './transloco-loader';

describe('TranslocoHttpLoader', () => {
  let loader: TranslocoHttpLoader;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    loader = TestBed.runInInjectionContext(() => new TranslocoHttpLoader());
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('loads translations from the assets folder', () => {
    loader.getTranslation('es').subscribe((translation) => {
      expect(translation).toEqual({ language: { label: 'Idioma' } });
    });

    const request = http.expectOne('assets/i18n/es.json');
    expect(request.request.method).toBe('GET');
    request.flush({ language: { label: 'Idioma' } });
  });
});
