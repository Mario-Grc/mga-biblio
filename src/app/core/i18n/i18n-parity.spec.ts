import english from '../../../assets/i18n/en.json';
import spanish from '../../../assets/i18n/es.json';

type TranslationTree = { [key: string]: string | TranslationTree };

function collectKeys(tree: TranslationTree, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === 'string' ? [path] : collectKeys(value, path);
  });
}

function collectEmptyKeys(tree: TranslationTree, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') {
      return value.trim() === '' ? [path] : [];
    }
    return collectEmptyKeys(value, path);
  });
}

describe('translation files', () => {
  it('have exactly the same keys in Spanish and English', () => {
    const spanishKeys = collectKeys(spanish).sort();
    const englishKeys = collectKeys(english).sort();

    expect(englishKeys).toEqual(spanishKeys);
  });

  it('have no empty values', () => {
    const emptyKeys = [...collectEmptyKeys(spanish), ...collectEmptyKeys(english)];

    expect(emptyKeys).toEqual([]);
  });
});
