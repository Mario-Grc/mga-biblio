import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { App } from './app';
import { AppModeService } from './core/mode/app-mode.service';
import { LibraryRepository } from './core/repositories/library.repository';
import { FakeLibraryRepository } from './testing/fake-library.repository';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        App,
        TranslocoTestingModule.forRoot({
          langs: { es: {}, en: {} },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: LibraryRepository, useClass: FakeLibraryRepository },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render the router outlet without a shell before selecting a mode', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-desktop-shell, app-mobile-shell')).toBeNull();
    expect(fixture.nativeElement.querySelector('router-outlet')).not.toBeNull();
  });

  it('should render the navigation shell with a router outlet in guest mode', () => {
    TestBed.inject(AppModeService).setMode('guest');

    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('app-desktop-shell, app-mobile-shell'),
    ).not.toBeNull();
    expect(fixture.nativeElement.querySelector('router-outlet')).not.toBeNull();
  });
});
