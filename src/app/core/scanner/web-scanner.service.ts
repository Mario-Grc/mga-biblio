import { Service } from '@angular/core';
import { Observable, type Subscriber } from 'rxjs';
import { isbnFromScannedValue, createScannedCodeFilter } from './scanned-code';
import { ScanError, ScannerService } from './scanner';

const FRAME_WIDTH = 640;
const SCAN_INTERVAL_MS = 200;

const CAMERA_CONSTRAINTS: MediaStreamConstraints = {
  audio: false,
  video: {
    facingMode: { ideal: 'environment' },
    width: { ideal: 1280 },
    height: { ideal: 720 },
  },
};

type FrameDecoder = (video: HTMLVideoElement, canvas: HTMLCanvasElement) => Promise<string | null>;

interface DetectedBarcode {
  rawValue: string;
}

interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<DetectedBarcode[]>;
}

interface BarcodeDetectorConstructor {
  new (options: { formats: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

@Service({ autoProvided: false })
export class WebScannerService extends ScannerService {
  private subscriber: Subscriber<string> | null = null;
  private videoElement: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private decoderPromise: Promise<FrameDecoder> | null = null;

  isSupported(): boolean {
    if (globalThis.isSecureContext === false) {
      // `start` reports the specific HTTPS/localhost message instead of hiding the camera.
      return true;
    }

    return (
      typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function'
    );
  }

  start(video: HTMLVideoElement): Observable<string> {
    this.stop();

    return new Observable<string>((subscriber) => {
      let closed = false;
      let timer: ReturnType<typeof setTimeout> | null = null;

      this.subscriber = subscriber;
      this.videoElement = video;

      const cleanup = (): void => {
        closed = true;

        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
        }

        if (this.subscriber === subscriber) {
          this.subscriber = null;
        }

        if (this.videoElement === video) {
          this.videoElement = null;
        }

        this.releaseCamera(video);
      };

      const schedule = (run: () => Promise<void>): void => {
        timer = setTimeout(() => {
          timer = null;
          void run().finally(() => {
            if (!closed) {
              schedule(run);
            }
          });
        }, SCAN_INTERVAL_MS);
      };

      void (async () => {
        try {
          this.assertCanStart();

          // Load the decoder (WASM on iOS/Firefox) while the permission prompt is open.
          const decoderPromise = this.createDecoder();
          void decoderPromise.catch(() => undefined);

          const stream = await navigator.mediaDevices.getUserMedia(CAMERA_CONSTRAINTS);

          if (closed) {
            stopTracks(stream);
            return;
          }

          this.stream = stream;
          video.srcObject = stream;
          video.muted = true;
          video.playsInline = true;
          await video.play();

          if (closed) {
            return;
          }

          const decode = await decoderPromise;

          if (closed) {
            return;
          }

          const accept = createScannedCodeFilter();
          const canvas = document.createElement('canvas');

          schedule(async () => {
            if (closed) {
              return;
            }

            try {
              const value = await decode(video, canvas);
              const isbn = value ? isbnFromScannedValue(value) : null;

              if (isbn && accept(isbn) && !closed) {
                subscriber.next(isbn);
              }
            } catch {
              // A single unreadable frame is not a failure; try the next one.
            }
          });
        } catch (error) {
          if (!closed) {
            subscriber.error(toScanError(error));
          }
        }
      })();

      return cleanup;
    });
  }

  stop(): void {
    const subscriber = this.subscriber;
    const video = this.videoElement;

    this.subscriber = null;
    this.videoElement = null;

    subscriber?.complete();
    this.releaseCamera(video);
  }

  private assertCanStart(): void {
    if (globalThis.isSecureContext === false) {
      throw new ScanError('insecure-context');
    }

    if (!this.isSupported()) {
      throw new ScanError('unsupported');
    }
  }

  private createDecoder(): Promise<FrameDecoder> {
    this.decoderPromise ??= this.loadDecoder().catch((error: unknown) => {
      this.decoderPromise = null;
      throw error;
    });

    return this.decoderPromise;
  }

  private async loadDecoder(): Promise<FrameDecoder> {
    const Detector = getBarcodeDetectorConstructor();

    if (Detector && (await supportsEan13(Detector))) {
      const detector = new Detector({ formats: ['ean_13'] });

      return async (video) => {
        const results = await detector.detect(video);
        return results[0]?.rawValue ?? null;
      };
    }

    const { readBarcodes, prepareZXingModule } = await import('zxing-wasm/reader');

    // The decoder is cached, so this runs once per scanner instance. Awaiting it
    // turns a missing or broken WASM file into a start error instead of a camera
    // that stays on without ever detecting anything.
    await prepareZXingModule({
      fireImmediately: true,
      overrides: {
        locateFile: () => new URL('assets/zxing/zxing_reader.wasm', document.baseURI).href,
      },
    });

    return async (video, canvas) => {
      if (video.videoWidth === 0 || video.videoHeight === 0) {
        return null;
      }

      const context = canvas.getContext('2d', { willReadFrequently: true });

      if (!context) {
        return null;
      }

      const width = Math.min(FRAME_WIDTH, video.videoWidth);
      const height = Math.max(1, Math.round((width / video.videoWidth) * video.videoHeight));

      canvas.width = width;
      canvas.height = height;
      context.drawImage(video, 0, 0, width, height);

      const results = await readBarcodes(context.getImageData(0, 0, width, height), {
        formats: ['EAN13'],
        tryHarder: true,
        maxNumberOfSymbols: 1,
      });

      return results[0]?.text ?? null;
    };
  }

  private releaseCamera(video: HTMLVideoElement | null): void {
    const stream = this.stream;
    this.stream = null;

    if (stream) {
      stopTracks(stream);
    }

    if (video) {
      video.pause();
      video.srcObject = null;
    }
  }
}

function getBarcodeDetectorConstructor(): BarcodeDetectorConstructor | null {
  const ctor = (globalThis as { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector;

  return typeof ctor === 'function' ? ctor : null;
}

async function supportsEan13(Detector: BarcodeDetectorConstructor): Promise<boolean> {
  if (!Detector.getSupportedFormats) {
    return false;
  }

  try {
    const formats = await Detector.getSupportedFormats();
    return formats.includes('ean_13');
  } catch {
    return false;
  }
}

function stopTracks(stream: MediaStream): void {
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

function toScanError(error: unknown): ScanError {
  if (error instanceof ScanError) {
    return error;
  }

  const name =
    error instanceof DOMException ? error.name : (error as { name?: unknown } | null)?.name;

  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return new ScanError('permission-denied', { cause: error });
    case 'NotFoundError':
    case 'OverconstrainedError':
      return new ScanError('no-camera', { cause: error });
    case 'NotReadableError':
    case 'AbortError':
      return new ScanError('camera-busy', { cause: error });
    default:
      return new ScanError('failed', { cause: error });
  }
}
