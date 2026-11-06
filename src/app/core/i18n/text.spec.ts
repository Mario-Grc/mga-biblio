import { normalizeForSearch } from './text';

describe('normalizeForSearch', () => {
  it('removes accents and ignores case', () => {
    expect(normalizeForSearch('Canción')).toBe('cancion');
    expect(normalizeForSearch('ÁRBOL')).toBe('arbol');
    expect(normalizeForSearch('El Niño')).toBe('el nino');
  });

  it('trims surrounding whitespace', () => {
    expect(normalizeForSearch('  Rayuela  ')).toBe('rayuela');
  });
});
