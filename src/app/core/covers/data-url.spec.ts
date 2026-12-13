import { dataUrlToBlob } from './data-url';

describe('dataUrlToBlob', () => {
  it('decodes a base64 image data URL with its MIME type', async () => {
    const blob = dataUrlToBlob('data:image/png;base64,aGVsbG8=');

    expect(blob.type).toBe('image/png');
    expect(blob.size).toBe(5);
    await expect(blob.text()).resolves.toBe('hello');
  });

  it('ignores extra parameters before the base64 marker', async () => {
    const blob = dataUrlToBlob('data:image/png;charset=utf-8;base64,aGVsbG8=');

    expect(blob.type).toBe('image/png');
    await expect(blob.text()).resolves.toBe('hello');
  });

  it('rejects anything that is not a base64 data URL', () => {
    expect(() => dataUrlToBlob('https://example.com/cover.jpg')).toThrow();
    expect(() => dataUrlToBlob('data:image/png,not-base64')).toThrow();
  });
});
