import { TestBed } from '@angular/core/testing';
import type { BookMetadata, MetadataProvider } from './metadata';
import { METADATA_PROVIDERS } from './metadata.providers';
import { MetadataService } from './metadata.service';
import { LibraryRepository } from '../repositories/library.repository';
import { FakeLibraryRepository } from '../../testing/fake-library.repository';
import { createDefaultUserSettings, type UserSettings } from '../models';

class FakeProvider implements MetadataProvider {
  readonly id: string;
  readonly labelKey: string;
  readonly descriptionKey: string;
  readonly proprietary = false;
  lookupCalls = 0;
  searchCalls = 0;

  constructor(
    id: string,
    private readonly lookupResult: Promise<BookMetadata | null> = Promise.resolve(null),
    private readonly searchResult: Promise<BookMetadata[]> = Promise.resolve([]),
  ) {
    this.id = id;
    this.labelKey = `settings.sources.${id}`;
    this.descriptionKey = `settings.sources.${id}Description`;
  }

  lookupByIsbn(): Promise<BookMetadata | null> {
    this.lookupCalls += 1;
    return this.lookupResult;
  }

  search(): Promise<BookMetadata[]> {
    this.searchCalls += 1;
    return this.searchResult;
  }
}

function metadata(overrides: Partial<BookMetadata> = {}): BookMetadata {
  return {
    title: 'Cien años de soledad',
    authors: ['Gabriel García Márquez'],
    isbn13: '9788497592208',
    coverUrl: 'https://example.com/cover.jpg',
    ...overrides,
  };
}

function settings(providers: Record<string, boolean>): UserSettings {
  return { ...createDefaultUserSettings(), metadataProviders: providers };
}

describe('MetadataService', () => {
  let repository: FakeLibraryRepository;

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  function setup(providers: readonly MetadataProvider[]): MetadataService {
    TestBed.configureTestingModule({
      providers: [
        { provide: LibraryRepository, useClass: FakeLibraryRepository },
        { provide: METADATA_PROVIDERS, useValue: providers },
      ],
    });

    repository = TestBed.inject(LibraryRepository) as FakeLibraryRepository;
    return TestBed.inject(MetadataService);
  }

  it('merges ISBN lookups from the active providers', async () => {
    const first = new FakeProvider(
      'first',
      Promise.resolve(metadata({ publisher: 'Sudamericana' })),
    );
    const second = new FakeProvider('second', Promise.resolve(metadata({ pages: 471 })));
    const service = setup([first, second]);
    repository.settings.set(settings({ first: true, second: true }));

    const result = await service.lookupByIsbn('84-9759-220-4');

    expect(result.outcome).toBe('complete');
    expect(result.metadata).toMatchObject({
      isbn13: '9788497592208',
      publisher: 'Sudamericana',
      pages: 471,
    });
  });

  it('ignores disabled sources', async () => {
    const disabled = new FakeProvider('disabled', Promise.resolve(null));
    const enabled = new FakeProvider('enabled', Promise.resolve(metadata()));
    const service = setup([disabled, enabled]);
    repository.settings.set(settings({ disabled: false, enabled: true }));

    const result = await service.lookupByIsbn('9788497592208');

    expect(result.outcome).toBe('complete');
    expect(disabled.lookupCalls).toBe(0);
    expect(enabled.lookupCalls).toBe(1);
  });

  it('reports when there are no active sources', async () => {
    const provider = new FakeProvider('provider');
    const service = setup([provider]);
    repository.settings.set(settings({ provider: false }));

    const lookup = await service.lookupByIsbn('9788497592208');
    const search = await service.search('cien años');

    expect(lookup.outcome).toBe('no-sources');
    expect(search.hasSources).toBe(false);
    expect(provider.lookupCalls).toBe(0);
    expect(provider.searchCalls).toBe(0);
  });

  it('reports a failed lookup when every source rejects', async () => {
    const service = setup([new FakeProvider('provider', Promise.reject(new Error('offline')))]);
    repository.settings.set(settings({ provider: true }));

    const result = await service.lookupByIsbn('9788497592208');

    expect(result.outcome).toBe('lookup-failed');
    expect(result.metadata).toBeNull();
  });

  it('reports not found when sources respond without a result', async () => {
    const service = setup([new FakeProvider('provider', Promise.resolve(null))]);
    repository.settings.set(settings({ provider: true }));

    expect((await service.lookupByIsbn('9788497592208')).outcome).toBe('not-found');
  });

  it('marks a lookup with missing required data as incomplete', async () => {
    const service = setup([
      new FakeProvider('provider', Promise.resolve(metadata({ coverUrl: undefined }))),
    ]);
    repository.settings.set(settings({ provider: true }));

    expect((await service.lookupByIsbn('9788497592208')).outcome).toBe('incomplete');
  });

  it('merges search results and reports partial failures', async () => {
    const first = new FakeProvider('first', Promise.resolve(null), Promise.resolve([metadata()]));
    const second = new FakeProvider(
      'second',
      Promise.resolve(null),
      Promise.resolve([metadata({ pages: 471 }), metadata({ isbn13: '9780306406157' })]),
    );
    const failed = new FakeProvider(
      'failed',
      Promise.resolve(null),
      Promise.reject(new Error('x')),
    );
    const service = setup([first, second, failed]);
    repository.settings.set(settings({ first: true, second: true, failed: true }));

    const result = await service.search('cien años');

    expect(result.failed).toBe(true);
    expect(result.results).toHaveLength(2);
    expect(result.results[0].pages).toBe(471);
  });

  it('does not query sources for a one-character search', async () => {
    const provider = new FakeProvider('provider');
    const service = setup([provider]);
    repository.settings.set(settings({ provider: true }));

    const result = await service.search('a');

    expect(result.results).toEqual([]);
    expect(provider.searchCalls).toBe(0);
  });

  it('waits for repository initialization before reading enabled sources', async () => {
    const provider = new FakeProvider('provider', Promise.resolve(null), Promise.resolve([]));
    const service = setup([provider]);
    repository.ready.set(false);
    repository.settings.set(settings({ provider: false }));
    repository.init = async () => {
      repository.settings.set(settings({ provider: true }));
      repository.ready.set(true);
    };

    await service.search('cien años');

    expect(provider.searchCalls).toBe(1);
  });
});
