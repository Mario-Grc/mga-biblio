import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { StoragePersistenceService } from '../../core/storage/storage-persistence.service';
import { LibrarySetupService } from './library-setup.service';
import { Welcome } from './welcome';

class FakePersistence {
  readonly persisted = signal<boolean | null>(null);
  readonly request = vi.fn().mockResolvedValue(true);
}

describe('Welcome', () => {
  let persistence: FakePersistence;
  let startGuest: ReturnType<typeof vi.fn>;
  let router: Router;

  beforeEach(async () => {
    persistence = new FakePersistence();
    startGuest = vi.fn().mockResolvedValue(undefined);

    await TestBed.configureTestingModule({
      imports: [
        Welcome,
        TranslocoTestingModule.forRoot({
          langs: { es: {}, en: {} },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: StoragePersistenceService, useValue: persistence },
        { provide: LibrarySetupService, useValue: { startGuest } },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('shows the guest and account paths before choosing', () => {
    const fixture = TestBed.createComponent(Welcome);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.welcome__action--primary')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.welcome__action--secondary')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.welcome__option')).toBeNull();
  });

  it('opens the guest options and asks for persistent storage', () => {
    const fixture = TestBed.createComponent(Welcome);
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.welcome__action--primary') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(fixture.componentInstance.step()).toBe('choice');
    expect(persistence.request).toHaveBeenCalledOnce();
    expect(fixture.nativeElement.querySelector('.welcome__option--primary')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.welcome__option--secondary')).not.toBeNull();
  });

  it.each([
    ['sample', '.welcome__option--primary'],
    ['empty', '.welcome__option--secondary'],
  ])('starts a guest library with the %s option', async (choice, selector) => {
    const fixture = TestBed.createComponent(Welcome);
    fixture.detectChanges();
    fixture.componentInstance.beginGuest();
    fixture.detectChanges();

    (fixture.nativeElement.querySelector(selector) as HTMLButtonElement).click();
    await fixture.whenStable();

    expect(startGuest).toHaveBeenCalledWith(choice);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/library', { replaceUrl: true });
  });

  it('shows an error and stays on the options when setup fails', async () => {
    startGuest.mockRejectedValue(new Error('failed'));

    const fixture = TestBed.createComponent(Welcome);
    fixture.detectChanges();
    fixture.componentInstance.beginGuest();
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.welcome__option--primary') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.error()).toBe(true);
    expect(fixture.nativeElement.querySelector('.welcome__error')).not.toBeNull();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('warns when the browser denies persistent storage', () => {
    persistence.persisted.set(false);

    const fixture = TestBed.createComponent(Welcome);
    fixture.detectChanges();
    fixture.componentInstance.beginGuest();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.welcome__warning')).not.toBeNull();
  });
});
