const OPEN_LIBRARY_COVER_PATH = /^\/b\/(isbn|id)\/([^/]+?)(?:-(?:S|M|L))?\.jpg$/i;

/**
 * Stable identity of an Open Library cover, ignoring the size suffix and
 * query string (`?default=false`) so ISBN and id URLs stored by older flows
 * still match the candidates offered by the source.
 */
export function openLibraryCoverIdentity(url: string): string | null {
  let parsed: URL;

  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  if (parsed.hostname.toLowerCase() !== 'covers.openlibrary.org') {
    return null;
  }

  const match = OPEN_LIBRARY_COVER_PATH.exec(parsed.pathname);

  return match ? `openlibrary:${match[1].toLowerCase()}:${match[2]}` : null;
}

/**
 * Stable identity of a Google Books cover (same volume regardless of the
 * image size returned by `imageLinks`).
 */
export function googleBooksCoverIdentity(url: string): string | null {
  let parsed: URL;

  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();

  if (host !== 'books.google.com' && host !== 'books.googleusercontent.com') {
    return null;
  }

  if (!parsed.pathname.startsWith('/books/')) {
    return null;
  }

  const id = parsed.searchParams.get('id');

  return id ? `google:${id}` : null;
}

/**
 * Compares remote cover URLs by identity. Unknown hosts fall back to the
 * exact URL, so no unrelated cover is treated as the current one.
 */
export function coverIdentity(url: string): string {
  return openLibraryCoverIdentity(url) ?? googleBooksCoverIdentity(url) ?? url;
}
