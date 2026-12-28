import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { CoverImageService } from './cover-image.service';

describe('CoverImageService', () => {
  let service: CoverImageService;
  let drawImage: ReturnType<typeof vi.fn>;
  let bitmapClose: ReturnType<typeof vi.fn>;
  let createImageBitmap: ReturnType<typeof vi.fn>;

  function stubBitmap(width: number, height: number): void {
    bitmapClose = vi.fn();
    createImageBitmap = vi.fn(async () => ({
      width,
      height,
      close: bitmapClose,
    }));
    vi.stubGlobal('createImageBitmap', createImageBitmap);
  }

  function stubContext(context: unknown): void {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
  }

  function stubBlob(blob: Blob | null): void {
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => {
      callback(blob);
    });
  }

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(CoverImageService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('rejects files that are not images before decoding them', async () => {
    stubBitmap(100, 100);

    await expect(
      service.prepareCover(new File(['x'], 'notes.txt', { type: 'text/plain' })),
    ).rejects.toThrow('not an image');
    expect(createImageBitmap).not.toHaveBeenCalled();
  });

  it('scales a large image down to a 300px wide JPEG and closes the bitmap', async () => {
    stubBitmap(1200, 600);
    drawImage = vi.fn();
    stubContext({ drawImage });
    stubBlob(new Blob(['jpeg'], { type: 'image/jpeg' }));

    const blob = await service.prepareCover(
      new File(['x'], 'cover.png', { type: 'image/png' }),
    );

    expect(blob.type).toBe('image/jpeg');
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 300, 150);
    expect(bitmapClose).toHaveBeenCalledTimes(1);
  });

  it('does not upscale a small image', async () => {
    stubBitmap(100, 50);
    drawImage = vi.fn();
    stubContext({ drawImage });
    stubBlob(new Blob(['jpeg'], { type: 'image/jpeg' }));

    await service.prepareCover(new File(['x'], 'cover.png', { type: 'image/png' }));

    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 100, 50);
  });

  it('fails when the canvas context is unavailable', async () => {
    stubBitmap(100, 100);
    stubContext(null);

    await expect(
      service.prepareCover(new File(['x'], 'cover.png', { type: 'image/png' })),
    ).rejects.toThrow('could not be processed');
  });

  it('fails when the canvas produces no blob', async () => {
    stubBitmap(100, 100);
    drawImage = vi.fn();
    stubContext({ drawImage });
    stubBlob(null);

    await expect(
      service.prepareCover(new File(['x'], 'cover.png', { type: 'image/png' })),
    ).rejects.toThrow('could not be processed');
    expect(bitmapClose).toHaveBeenCalledTimes(1);
  });
});
