export interface FileToSave {
  name: string;
  type: string;
  content: string;
}

/**
 * Platform boundary for downloading and reading files. Components ask for a
 * file to be saved or read; they never touch object URLs or anchors.
 */
export abstract class FileService {
  abstract save(file: FileToSave): void;
  abstract readText(file: File): Promise<string>;
}
