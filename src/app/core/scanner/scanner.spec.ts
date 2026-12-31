import { Observable } from 'rxjs';
import { ScannerService } from './scanner';

class TestScannerService extends ScannerService {
  isSupported(): boolean {
    return true;
  }

  start(): Observable<string> {
    return new Observable<string>();
  }

  stop(): void {}
}

describe('ScannerService vibrate', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('vibrates briefly when the platform allows it', () => {
    const vibrate = vi.fn();
    vi.stubGlobal('navigator', { vibrate });

    new TestScannerService().vibrate();

    expect(vibrate).toHaveBeenCalledWith(30);
  });

  it('is a no-op when navigator has no vibrate', () => {
    vi.stubGlobal('navigator', {});

    expect(() => new TestScannerService().vibrate()).not.toThrow();
  });
});
