import type { BookMetadata } from './metadata';
import { classifyLookup, mergeMetadata, mergeSearchResults } from './metadata';
import { genreFromSubjects } from './genres';

function metadata(overrides: Partial<BookMetadata> = {}): BookMetadata {
  return {
    title: 'Cien años de soledad',
    authors: ['Gabriel García Márquez'],
    isbn13: '9788497592208',
    coverUrl: 'https://example.com/cover.jpg',
    ...overrides,
  };
}

describe('metadata', () => {
  it('classifies a complete result', () => {
    expect(classifyLookup(metadata())).toBe('complete');
  });

  it('classifies missing title, authors or cover as incomplete', () => {
    expect(classifyLookup(metadata({ title: '' }))).toBe('incomplete');
    expect(classifyLookup(metadata({ authors: [] }))).toBe('incomplete');
    expect(classifyLookup(metadata({ coverUrl: undefined }))).toBe('incomplete');
  });

  it('classifies empty and failed lookups', () => {
    expect(classifyLookup(null)).toBe('not-found');
    expect(classifyLookup(null, true)).toBe('lookup-failed');
  });

  it('merges provider results in priority order', () => {
    const merged = mergeMetadata([
      metadata({ publisher: 'Sudamericana', pages: 471, subjects: ['Classics'] }),
      metadata({
        title: 'Cien años de soledad (edición conmemorativa)',
        publisher: 'Debolsillo',
        publishedYear: 1967,
        pages: 500,
        synopsis: 'Una saga familiar.',
        subjects: ['Magical realism'],
      }),
    ]);

    expect(merged).not.toBeNull();
    expect(merged!.title).toBe('Cien años de soledad');
    expect(merged!.publisher).toBe('Sudamericana');
    expect(merged!.publishedYear).toBe(1967);
    expect(merged!.pages).toBe(471);
    expect(merged!.synopsis).toBe('Una saga familiar.');
    expect(merged!.subjects).toEqual(['Classics', 'Magical realism']);
  });

  it('keeps the format of the first provider that knows it', () => {
    const merged = mergeMetadata([
      metadata({ format: 'hardcover' }),
      metadata({ format: 'paperback' }),
    ]);

    expect(merged!.format).toBe('hardcover');
    expect(mergeMetadata([metadata(), metadata({ format: 'paperback' })])!.format).toBe(
      'paperback',
    );
  });

  it('does not merge search results with different ISBNs', () => {
    const first = metadata({ isbn13: '9788497592208' });
    const second = metadata({ isbn13: '9780306406157' });
    const results = mergeSearchResults([[first], [second]]);

    expect(results).toHaveLength(2);
  });

  it('merges search results with the same ISBN across providers', () => {
    const results = mergeSearchResults([
      [metadata({ isbn13: '9788497592208' })],
      [metadata({ isbn13: '9788497592208', pages: 471, publisher: 'Sudamericana' })],
    ]);

    expect(results).toHaveLength(1);
    expect(results[0].pages).toBe(471);
    expect(results[0].publisher).toBe('Sudamericana');
  });

  it('keeps results without an ISBN as separate entries', () => {
    const results = mergeSearchResults([
      [metadata({ isbn13: undefined })],
      [metadata({ isbn13: undefined })],
    ]);

    expect(results).toHaveLength(2);
  });

  it('maps source subjects to the translated genre list', () => {
    expect(genreFromSubjects(['Fiction', 'Magical realism'])).toBe('magical-realism');
    expect(genreFromSubjects(['Ciencia ficción'])).toBe('science-fiction');
    expect(genreFromSubjects(['Poesía'])).toBe('poetry');
    expect(genreFromSubjects(['Un tema que no existe'])).toBeUndefined();
  });
});
