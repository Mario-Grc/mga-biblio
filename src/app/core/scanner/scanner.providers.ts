import type { Provider } from '@angular/core';
import { ScannerService } from './scanner';
import { WebScannerService } from './web-scanner.service';

/** Registers the browser camera reader used by the scan tab. */
export function provideScanner(): Provider {
  return {
    provide: ScannerService,
    useClass: WebScannerService,
  };
}
