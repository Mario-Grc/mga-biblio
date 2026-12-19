import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { SwUpdate, VersionEvent } from '@angular/service-worker';
import { Subject } from 'rxjs';
import { vi } from 'vitest';
import { PwaUpdateService } from './pwa-update.service';

class FakeSwUpdate {
  readonly isEnabled = true;
  readonly versionUpdates = new Subject<VersionEvent>();
  readonly activateUpdate = vi.fn(async (): Promise<boolean> => true);
}

function versionReady(): VersionEvent {
  return {
    type: 'VERSION_READY',
    currentVersion: { hash: 'current', appData: {} },
    latestVersion: { hash: 'latest', appData: {} },
  };
}

describe('PwaUpdateService', () => {
  const reload = vi.fn();
  const fakeDocument = { location: { reload } } as unknown as Document;

  beforeEach(() => {
    reload.mockClear();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('stays idle when the service worker is not enabled', async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: DOCUMENT, useValue: fakeDocument }],
    });

    const service = TestBed.inject(PwaUpdateService);

    expect(service.updateAvailable()).toBe(false);
    await expect(service.applyUpdate()).resolves.toBeUndefined();
    expect(reload).not.toHaveBeenCalled();
  });

  it('flags an update only when a new version is ready', () => {
    const swUpdate = new FakeSwUpdate();
    TestBed.configureTestingModule({
      providers: [
        { provide: DOCUMENT, useValue: fakeDocument },
        { provide: SwUpdate, useValue: swUpdate },
      ],
    });

    const service = TestBed.inject(PwaUpdateService);
    swUpdate.versionUpdates.next({
      type: 'VERSION_DETECTED',
      version: { hash: 'detected', appData: {} },
    });
    expect(service.updateAvailable()).toBe(false);

    swUpdate.versionUpdates.next(versionReady());
    expect(service.updateAvailable()).toBe(true);
  });

  it('activates the new version and reloads when applying', async () => {
    const swUpdate = new FakeSwUpdate();
    TestBed.configureTestingModule({
      providers: [
        { provide: DOCUMENT, useValue: fakeDocument },
        { provide: SwUpdate, useValue: swUpdate },
      ],
    });

    const service = TestBed.inject(PwaUpdateService);
    await service.applyUpdate();

    expect(swUpdate.activateUpdate).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does not reload when there is nothing new to activate', async () => {
    const swUpdate = new FakeSwUpdate();
    swUpdate.activateUpdate.mockResolvedValue(false);
    TestBed.configureTestingModule({
      providers: [
        { provide: DOCUMENT, useValue: fakeDocument },
        { provide: SwUpdate, useValue: swUpdate },
      ],
    });

    const service = TestBed.inject(PwaUpdateService);
    await service.applyUpdate();

    expect(reload).not.toHaveBeenCalled();
  });
});
