import { FileService, type FileToSave } from '../core/files/file.service';

export class FakeFileService extends FileService {
  readonly saved: FileToSave[] = [];
  text = '';
  readError: unknown = null;
  saveError: unknown = null;

  save(file: FileToSave): void {
    if (this.saveError) {
      throw this.saveError;
    }

    this.saved.push(file);
  }

  readText(_file: File): Promise<string> {
    if (this.readError) {
      return Promise.reject(this.readError);
    }

    return Promise.resolve(this.text);
  }
}
