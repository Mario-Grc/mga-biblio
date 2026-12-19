export type OpenLibraryCoverSize = 'S' | 'M' | 'L';

/**
 * Rewrites the size suffix of an Open Library cover URL (`-S.jpg`, `-M.jpg`,
 * `-L.jpg`). Stored remote covers keep the large URL; the size is chosen at
 * render time so existing books benefit without a data migration. URLs from
 * other hosts (or without a size suffix) are returned unchanged.
 */
export function sizedOpenLibraryCoverUrl(url: string, size: OpenLibraryCoverSize): string {
  if (!url.startsWith('https://covers.openlibrary.org/b/')) {
    return url;
  }

  return url.replace(/-(?:S|M|L)(\.jpg(?:\?.*)?)$/, `-${size}$1`);
}
