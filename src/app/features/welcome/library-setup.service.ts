import { Injector, Service, inject } from '@angular/core';
import { AppModeService } from '../../core/mode/app-mode.service';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { createSampleLibrary } from '../../data/sample/sample-library';

export type GuestStart = 'sample' | 'empty';

@Service()
export class LibrarySetupService {
  private readonly appMode = inject(AppModeService);
  private readonly injector = inject(Injector);

  async startGuest(choice: GuestStart): Promise<void> {
    this.appMode.setMode('guest');

    try {
      const repository = this.injector.get(LibraryRepository);
      await repository.init();

      if (choice === 'sample') {
        await repository.importAll(createSampleLibrary(), 'replace');
      } else {
        await repository.clearAll();
      }
    } catch (error) {
      this.appMode.clearMode();
      throw error;
    }
  }
}
