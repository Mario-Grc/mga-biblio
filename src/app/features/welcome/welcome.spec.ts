import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Welcome } from './welcome';

describe('Welcome', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        Welcome,
        TranslocoTestingModule.forRoot({
          langs: { es: {}, en: {} },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('shows the guest and account paths first', () => {
    const fixture = TestBed.createComponent(Welcome);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.welcome__action--primary')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.welcome__action--secondary')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.welcome__option')).toBeNull();
  });

  it('opens the library start options for guests', () => {
    const fixture = TestBed.createComponent(Welcome);
    fixture.detectChanges();

    const guestButton = fixture.nativeElement.querySelector(
      '.welcome__action--primary',
    ) as HTMLButtonElement;
    guestButton.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.welcome__option--primary')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.welcome__option--secondary')).not.toBeNull();
  });
});
