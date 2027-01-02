import { TestBed } from '@angular/core/testing';
import type { BookMetadata, CoverCandidate, MetadataProvider } from './metadata';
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
  coverCalls: string[] = [];

  constructor(
    id: string,
    private readonly lookupResult: Promise<BookMetadata | null> = Promise.resolve(null),
    private readonly searchResult: Promise<BookMetadata[]> = Promise.resolve([]),
    private readonly coversResult: Promise<CoverCandidate[]> = Promise.resolve([]),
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

  lookupCoversByIsbn(isbn: string): Promise<CoverCandidate[]> {
    this.coverCalls.push(isbn);
    return this.coversResult;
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

  it('merges cover URLs from active providers in order without duplicates', async () => {
    const first = new FakeProvider(
      'first',
      Promise.resolve(null),
      Promise.resolve([]),
      Promise.resolve([
        { url: 'https://covers.example/a.jpg', edition: true },
        { url: 'https://covers.example/b.jpg' },
      ]),
    );
    const second = new FakeProvider(
      'second',
      Promise.resolve(null),
      Promise.resolve([]),
      Promise.resolve([{ url: 'https://covers.example/b.jpg' }, { url: 'https://covers.example/c.jpg' }]),
    );
    const disabled = new FakeProvider(
      'disabled',
      Promise.resolve(null),
      Promise.resolve([]),
      Promise.resolve([{ url: 'https://covers.example/d.jpg' }]),
    );
    const service = setup([first, second, disabled]);
    repository.settings.set(settings({ first: true, second: true, disabled: false }));

    const result = await service.lookupCoversByIsbn('84-9759-220-4');

    expect(result).toEqual({
      covers: [
        { url: 'https://covers.example/a.jpg', providerId: 'first', edition: true },
        { url: 'https://covers.example/b.jpg', providerId: 'first' },
        { url: 'https://covers.example/c.jpg', providerId: 'second' },
      ],
      failed: false,
      hasSources: true,
    });
    expect(first.coverCalls).toEqual(['9788497592208']);
    expect(second.coverCalls).toEqual(['9788497592208']);
    expect(disabled.coverCalls).toEqual([]);
  });

  it('does not query cover sources when there are no active sources', async () => {
    const provider = new FakeProvider(
      'provider',
      Promise.resolve(null),
      Promise.resolve([]),
      Promise.resolve([{ url: 'https://covers.example/a.jpg' }]),
    );
    const service = setup([provider]);
    repository.settings.set(settings({ provider: false }));

    await expect(service.lookupCoversByIsbn('9788497592208')).resolves.toEqual({
      covers: [],
      failed: false,
      hasSources: false,
    });
    expect(provider.coverCalls).toEqual([]);
  });

  it('keeps available covers when another source fails', async () => {
    const working = new FakeProvider(
      'working',
      Promise.resolve(null),
      Promise.resolve([]),
      Promise.resolve([{ url: 'https://covers.example/a.jpg' }]),
    );
    const failing = new FakeProvider(
      'failing',
      Promise.resolve(null),
      Promise.resolve([]),
      Promise.reject(new Error('offline')),
    );
    const service = setup([working, failing]);
    repository.settings.set(settings({ working: true, failing: true }));

    const result = await service.lookupCoversByIsbn('9788497592208');

    expect(result.covers).toEqual([{ url: 'https://covers.example/a.jpg', providerId: 'working' }]);
    expect(result.failed).toBe(true);
    expect(result.hasSources).toBe(true);
  });

  it('reports a cover lookup failure when every source rejects', async () => {
    const failing = new FakeProvider(
      'failing',
      Promise.resolve(null),
      Promise.resolve([]),
      Promise.reject(new Error('offline')),
    );
    const service = setup([failing]);
    repository.settings.set(settings({ failing: true }));

    await expect(service.lookupCoversByIsbn('9788497592208')).resolves.toEqual({
      covers: [],
      failed: true,
      hasSources: true,
    });
  });

  it('does not query sources for cover lookup with an invalid ISBN', async () => {
    const provider = new FakeProvider(
      'provider',
      Promise.resolve(null),
      Promise.resolve([]),
      Promise.resolve([{ url: 'https://covers.example/a.jpg' }]),
    );
    const service = setup([provider]);
    repository.settings.set(settings({ provider: true }));

    await expect(service.lookupCoversByIsbn('123')).resolves.toEqual({
      covers: [],
      failed: false,
      hasSources: true,
    });
    expect(provider.coverCalls).toEqual([]);
  });
});
