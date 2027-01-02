import type { CoverRef } from '../models';
import {
  customCoverPatch,
  originalCoverFor,
  remoteCoverPatch,
  restoredCoverPatch,
} from './cover-actions';

const remote: CoverRef = { kind: 'remote', url: 'https://example.com/cover.jpg' };
const none: CoverRef = { kind: 'none' };

describe('cover-actions', () => {
  it('keeps a remote cover as the original when adding a custom one', () => {
    expect(customCoverPatch({ cover: remote })).toEqual({
      cover: { kind: 'custom' },
      coverOriginal: remote,
    });
  });

  it('keeps the previous original when replacing a custom cover', () => {
    expect(
      customCoverPatch({
        cover: { kind: 'custom' },
        coverOriginal: remote,
      }),
    ).toEqual({
      cover: { kind: 'custom' },
      coverOriginal: remote,
    });
  });

  it('falls back to the generated cover when there is no original', () => {
    expect(originalCoverFor({ cover: { kind: 'custom' } })).toEqual(none);
    expect(
      customCoverPatch({
        cover: { kind: 'custom' },
        coverOriginal: none,
      }).coverOriginal,
    ).toEqual(none);
  });

  it('restores the original cover and clears the saved reference', () => {
    expect(
      restoredCoverPatch({
        cover: { kind: 'custom' },
        coverOriginal: remote,
      }),
    ).toEqual({
      cover: remote,
      coverOriginal: undefined,
    });
  });

  it('restores a remote cover when it was never custom', () => {
    expect(originalCoverFor({ cover: remote })).toEqual(remote);
    expect(restoredCoverPatch({ cover: remote })).toEqual({
      cover: remote,
      coverOriginal: undefined,
    });
  });

  it('chooses a remote cover and clears the saved original', () => {
    const chosen = { kind: 'remote' as const, url: 'https://covers.example/chosen.jpg' };

    expect(remoteCoverPatch(chosen.url)).toEqual({
      cover: chosen,
      coverOriginal: undefined,
    });
  });
});
