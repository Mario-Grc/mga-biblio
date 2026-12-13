/**
 * Decodes a base64 image data URL synchronously. Synchronous decoding is a
 * requirement for `LocalRepository.importAll`: a Dexie transaction cannot
 * await foreign APIs such as `fetch`.
 */
export function dataUrlToBlob(dataUrl: string): Blob {
  const match = /^data:([^;,]+)(?:;[^;,]*)*;base64,(.*)$/s.exec(dataUrl);

  if (!match) {
    throw new Error('The cover is not a valid base64 data URL.');
  }

  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return new Blob([bytes], { type: match[1] });
}
