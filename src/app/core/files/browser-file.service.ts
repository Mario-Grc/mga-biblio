import { DOCUMENT, inject, Service } from '@angular/core';
import { FileService, type FileToSave } from './file.service';

@Service()
export class BrowserFileService extends FileService {
  private readonly document = inject(DOCUMENT);

  save(file: FileToSave): void {
    const blob = new Blob([file.content], { type: file.type });
    const url = this.objectUrl(blob);
    const anchor = this.document.createElement('a');

    anchor.href = url;
    anchor.download = file.name;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    this.document.body.append(anchor);
    anchor.click();
    anchor.remove();
    // Deferring the revoke a tick lets the browser start the download first;
    // revoking in the same tick can cancel it in some browsers.
    this.document.defaultView?.setTimeout(() => this.revokeObjectUrl(url), 0);
  }

  readText(file: File): Promise<string> {
    return file.text();
  }

  private objectUrl(blob: Blob): string {
    const view = this.document.defaultView;

    if (!view) {
      throw new Error('File downloads are not available.');
    }

    return view.URL.createObjectURL(blob);
  }

  private revokeObjectUrl(url: string): void {
    this.document.defaultView?.URL.revokeObjectURL(url);
  }
}
