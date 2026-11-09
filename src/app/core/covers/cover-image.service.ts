import { DOCUMENT, inject, Service } from '@angular/core';

const MAX_COVER_WIDTH = 300;
const JPEG_QUALITY = 0.8;

/**
 * Prepares an uploaded image before it is stored: it is scaled down to a
 * small JPEG so it fits comfortably in IndexedDB or a Firestore document.
 */
@Service()
export class CoverImageService {
  private readonly document = inject(DOCUMENT);

  async prepareCover(file: File): Promise<Blob> {
    if (!file.type.startsWith('image/')) {
      throw new Error('The selected file is not an image.');
    }

    const image = await this.loadImage(file);
    const scale = Math.min(1, MAX_COVER_WIDTH / image.width);
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const canvas = this.document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext('2d');

    if (!context) {
      throw new Error('The image could not be processed.');
    }

    context.drawImage(image.source, 0, 0, width, height);
    image.close();

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY);
    });

    if (!blob) {
      throw new Error('The image could not be processed.');
    }

    return blob;
  }

  private async loadImage(
    file: File,
  ): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });

      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close(),
      };
    }

    const url = URL.createObjectURL(file);

    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error('The image could not be read.'));
        element.src = url;
      });

      return {
        source: image,
        width: image.naturalWidth,
        height: image.naturalHeight,
        close: () => URL.revokeObjectURL(url),
      };
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  }
}
