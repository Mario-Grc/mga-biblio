import { TestBed } from '@angular/core/testing';
import { BrowserFileService } from './browser-file.service';
import { provideFileService } from './file.providers';
import { FileService } from './file.service';

describe('BrowserFileService', () => {
  let service: FileService;
  let createObjectURL: ReturnType<typeof vi.fn>;
  let revokeObjectURL: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    createObjectURL = vi.fn(() => 'blob:mga-biblio');
    revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: createObjectURL,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: revokeObjectURL,
    });

    TestBed.configureTestingModule({ providers: [provideFileService()] });
    service = TestBed.inject(FileService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('provides the browser implementation', () => {
    expect(service).toBeInstanceOf(BrowserFileService);
  });

  it('downloads the file through an anchor and revokes the object URL', () => {
    vi.useFakeTimers();
    let clicked: HTMLAnchorElement | null = null;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked = this;
    });

    service.save({
      name: 'mga-biblio-2026-06-01.json',
      type: 'application/json;charset=utf-8',
      content: '{"version":1}',
    });

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(createObjectURL.mock.calls[0][0]).toBeInstanceOf(Blob);
    expect((createObjectURL.mock.calls[0][0] as Blob).type).toBe('application/json;charset=utf-8');
    expect(clicked).not.toBeNull();
    expect(clicked!.download).toBe('mga-biblio-2026-06-01.json');
    expect(clicked!.href).toContain('blob:mga-biblio');
    expect(document.querySelector('a[download]')).toBeNull();
    // Revoking is deferred a tick so the download can start first.
    expect(revokeObjectURL).not.toHaveBeenCalled();

    vi.runAllTimers();

    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mga-biblio');
    vi.useRealTimers();
  });

  it('reads the text of a file', async () => {
    const file = new File(['title,authors'], 'books.csv', { type: 'text/csv' });

    await expect(service.readText(file)).resolves.toBe('title,authors');
  });

  it('propagates a read error', async () => {
    const file = new File([''], 'books.csv');
    const error = new Error('unreadable');
    vi.spyOn(file, 'text').mockRejectedValue(error);

    await expect(service.readText(file)).rejects.toBe(error);
  });
});
