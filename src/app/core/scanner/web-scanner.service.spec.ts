import { firstValueFrom } from 'rxjs';
import { WebScannerService } from './web-scanner.service';

const zxing = vi.hoisted(() => ({
  readBarcodes: vi.fn(),
  prepareZXingModule: vi.fn(),
}));

vi.mock('zxing-wasm/reader', () => zxing);

function fakeVideo(): HTMLVideoElement {
  return {
    srcObject: null,
    muted: false,
    playsInline: false,
    videoWidth: 1280,
    videoHeight: 720,
    play: () => Promise.resolve(),
    pause: () => undefined,
  } as unknown as HTMLVideoElement;
}

function setMediaDevices(value: unknown): void {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value,
  });
}

describe('WebScannerService', () => {
  const originalMediaDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');

  beforeEach(() => {
    vi.stubGlobal('isSecureContext', true);
    zxing.prepareZXingModule.mockReset();
    zxing.readBarcodes.mockReset();
  });

  afterEach(() => {
    if (originalMediaDevices) {
      Object.defineProperty(navigator, 'mediaDevices', originalMediaDevices);
    } else {
      delete (navigator as { mediaDevices?: unknown }).mediaDevices;
    }

    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('is unsupported when the browser has no camera API', () => {
    setMediaDevices(undefined);

    expect(new WebScannerService().isSupported()).toBe(false);
  });

  it('emits an ISBN from the native detector and releases the camera', async () => {
    const stop = vi.fn();
    const stream = { getTracks: () => [{ stop }] } as unknown as MediaStream;
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    setMediaDevices({ getUserMedia });

    class FakeBarcodeDetector {
      static getSupportedFormats = (): Promise<string[]> => Promise.resolve(['ean_13']);
      detect = (): Promise<Array<{ rawValue: string }>> =>
        Promise.resolve([{ rawValue: '9788497592208' }]);
    }

    vi.stubGlobal('BarcodeDetector', FakeBarcodeDetector);

    const video = fakeVideo();
    const isbn = await firstValueFrom(new WebScannerService().start(video));

    expect(isbn).toBe('9788497592208');
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: false,
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
    });
    expect(stop).toHaveBeenCalledOnce();
    expect(video.srcObject).toBeNull();
  });

  it.each([
    ['NotAllowedError', 'permission-denied'],
    ['NotFoundError', 'no-camera'],
    ['OverconstrainedError', 'no-camera'],
    ['NotReadableError', 'camera-busy'],
    ['UnknownError', 'failed'],
  ])('maps %s to %s', async (name, reason) => {
    setMediaDevices({
      getUserMedia: vi.fn().mockRejectedValue(new DOMException('camera error', name)),
    });

    await expect(firstValueFrom(new WebScannerService().start(fakeVideo()))).rejects.toMatchObject({
      reason,
    });
  });

  it('falls back to zxing-wasm when the native detector is missing', async () => {
    setMediaDevices({
      getUserMedia: vi.fn().mockRejectedValue(new DOMException('no camera', 'NotFoundError')),
    });

    await expect(firstValueFrom(new WebScannerService().start(fakeVideo()))).rejects.toMatchObject({
      reason: 'no-camera',
    });

    await vi.waitFor(() => {
      expect(zxing.prepareZXingModule).toHaveBeenCalledWith(
        expect.objectContaining({ fireImmediately: true }),
      );
    });
  });

  it('decodes with zxing-wasm from the local asset and reuses the decoder', async () => {
    zxing.prepareZXingModule.mockResolvedValue(undefined);
    zxing.readBarcodes.mockResolvedValue([{ text: '9788497592208' }]);

    const stop = vi.fn();
    setMediaDevices({
      getUserMedia: vi.fn(() =>
        Promise.resolve({ getTracks: () => [{ stop }] } as unknown as MediaStream),
      ),
    });

    const context = {
      drawImage: vi.fn(),
      getImageData: () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }),
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D,
    );

    const service = new WebScannerService();
    const video = fakeVideo();

    await expect(firstValueFrom(service.start(video))).resolves.toBe('9788497592208');
    await expect(firstValueFrom(service.start(video))).resolves.toBe('9788497592208');

    expect(zxing.prepareZXingModule).toHaveBeenCalledOnce();
    expect(zxing.prepareZXingModule).toHaveBeenCalledWith(
      expect.objectContaining({ fireImmediately: true }),
    );
    expect(zxing.readBarcodes).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ formats: ['EAN13'] }),
    );

    const options = zxing.prepareZXingModule.mock.calls[0][0] as {
      overrides: { locateFile: () => string };
    };
    expect(options.overrides.locateFile()).toBe(
      new URL('assets/zxing/zxing_reader.wasm', document.baseURI).href,
    );
  });

  it('reports a decoder that cannot load instead of leaving the camera running', async () => {
    zxing.prepareZXingModule.mockRejectedValue(new Error('missing wasm'));

    const stop = vi.fn();
    setMediaDevices({
      getUserMedia: vi.fn(() =>
        Promise.resolve({ getTracks: () => [{ stop }] } as unknown as MediaStream),
      ),
    });

    await expect(firstValueFrom(new WebScannerService().start(fakeVideo()))).rejects.toMatchObject({
      reason: 'failed',
    });

    expect(stop).toHaveBeenCalled();
  });

  it('rejects an insecure connection without asking for the camera', async () => {
    vi.stubGlobal('isSecureContext', false);
    const getUserMedia = vi.fn();
    setMediaDevices({ getUserMedia });

    await expect(firstValueFrom(new WebScannerService().start(fakeVideo()))).rejects.toMatchObject({
      reason: 'insecure-context',
    });
    expect(getUserMedia).not.toHaveBeenCalled();
  });
});
