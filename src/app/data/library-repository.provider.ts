import { inject, type Provider } from '@angular/core';
import { AppModeService } from '../core/mode/app-mode.service';
import { LibraryRepository } from '../core/repositories/library.repository';
import { LocalRepository } from './local/local.repository';

export function provideLibraryRepository(): Provider {
  return {
    provide: LibraryRepository,
    useFactory: () => {
      if (inject(AppModeService).mode() === 'guest') {
        return new LocalRepository();
      }

      throw new Error('LibraryRepository is only available in guest mode.');
    },
  };
}
