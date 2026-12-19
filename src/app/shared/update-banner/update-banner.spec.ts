import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { SwUpdate, VersionEvent } from '@angular/service-worker';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Subject } from 'rxjs';
import { vi } from 'vitest';
import { UpdateBanner } from './update-banner';

class FakeSwUpdate {
  readonly isEnabled = true;
  readonly versionUpdates = new Subject<VersionEvent>();
  readonly activateUpdate = vi.fn(async (): Promise<boolean> => true);
}

describe('UpdateBanner', () => {
  let swUpdate: FakeSwUpdate;

  beforeEach(async () => {
    swUpdate = new FakeSwUpdate();
    // Real document for the rest of the framework; only location.reload is stubbed.
    const fakeDocument = new Proxy(document, {
      get(target, property) {
        if (property === 'location') {
          return { reload: vi.fn() };
        }
        const value = Reflect.get(target, property, target);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });

    await TestBed.configureTestingModule({
      imports: [
        UpdateBanner,
        TranslocoTestingModule.forRoot({
          langs: { es: {}, en: {} },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        { provide: DOCUMENT, useValue: fakeDocument },
        { provide: SwUpdate, useValue: swUpdate },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('renders nothing until a new version is ready', () => {
    const fixture = TestBed.createComponent(UpdateBanner);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('button')).toBeNull();
  });

  it('shows the update action once a new version is ready', () => {
    const fixture = TestBed.createComponent(UpdateBanner);
    fixture.detectChanges();

    swUpdate.versionUpdates.next({
      type: 'VERSION_READY',
      currentVersion: { hash: 'current', appData: {} },
      latestVersion: { hash: 'latest', appData: {} },
    });
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement | null;
    expect(button).not.toBeNull();
    button?.click();
    expect(swUpdate.activateUpdate).toHaveBeenCalledTimes(1);
  });
});
