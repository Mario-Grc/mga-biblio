import type { Shelf } from '../../core/models';

/** Resolves the shelf of a `/shelf/:id` URL, ignoring query and hash. */
export function currentShelfFor(url: string, shelves: readonly Shelf[]): Shelf | null {
  const path = url.split(/[?#]/)[0];
  const [, section, id] = path.split('/');

  if (section !== 'shelf' || !id) {
    return null;
  }

  return shelves.find((shelf) => shelf.id === decodeURIComponent(id)) ?? null;
}
