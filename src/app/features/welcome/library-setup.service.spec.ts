import { TestBed } from '@angular/core/testing';
import { AppModeService } from '../../core/mode/app-mode.service';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { LibrarySetupService } from './library-setup.service';

function createRepository() {
  return {
    init: vi.fn().mockResolvedValue(undefined),
    importAll: vi.fn().mockResolvedValue(undefined),
    clearAll: vi.fn().mockResolvedValue(undefined),
  } as unknown as LibraryRepository;
}

function createService(repository: LibraryRepository): LibrarySetupService {
  TestBed.configureTestingModule({
    providers: [{ provide: LibraryRepository, useValue: repository }],
  });

  return TestBed.inject(LibrarySetupService);
}

describe('LibrarySetupService', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('starts in guest mode and imports the sample library', async () => {
    const repository = createRepository();
    const service = createService(repository);
    const appMode = TestBed.inject(AppModeService);

    await service.startGuest('sample');

    expect(appMode.mode()).toBe('guest');
    expect(repository.init).toHaveBeenCalledOnce();
    expect(repository.importAll).toHaveBeenCalledWith(
      expect.objectContaining({ version: 1 }),
      'replace',
    );
  });

  it('starts in guest mode with an empty library', async () => {
    const repository = createRepository();
    const service = createService(repository);

    await service.startGuest('empty');

    expect(repository.init).toHaveBeenCalledOnce();
    expect(repository.clearAll).toHaveBeenCalledOnce();
    expect(repository.importAll).not.toHaveBeenCalled();
  });

  it('clears the mode when setup fails', async () => {
    const repository = createRepository();
    repository.importAll = vi.fn().mockRejectedValue(new Error('failed'));
    const service = createService(repository);
    const appMode = TestBed.inject(AppModeService);

    await expect(service.startGuest('sample')).rejects.toThrow('failed');

    expect(appMode.mode()).toBeNull();
  });
});
