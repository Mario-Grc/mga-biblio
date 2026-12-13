import type { Provider } from '@angular/core';
import { BrowserFileService } from './browser-file.service';
import { FileService } from './file.service';

export function provideFileService(): Provider {
  return { provide: FileService, useClass: BrowserFileService };
}
