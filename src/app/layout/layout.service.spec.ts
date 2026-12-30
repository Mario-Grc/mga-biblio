import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { LayoutService, MOBILE_MEDIA_QUERY } from './layout.service';

describe('LayoutService', () => {
  let listener: ((event: MediaQueryListEvent) => void) | null = null;
  let matches = true;

  function stubMatchMedia(): void {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => {
        expect(query).toBe(MOBILE_MEDIA_QUERY);

        return {
          get matches() {
            return matches;
          },
          media: query,
          addEventListener: (_type: string, callback: typeof listener) => {
            listener = callback;
          },
          removeEventListener: vi.fn(),
        } as unknown as MediaQueryList;
      }),
    );
  }

  beforeEach(() => {
    listener = null;
    matches = true;
    stubMatchMedia();
    TestBed.configureTestingModule({});
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
  });

  it('reports mobile from the initial media query state', () => {
    // Same unit and value as the SCSS `until($breakpoint-md)` mixin.
    expect(MOBILE_MEDIA_QUERY).toBe('(max-width: 47.9375rem)');
    expect(TestBed.inject(LayoutService).isMobile()).toBe(true);
  });

  it('starts on desktop when the media query does not match', () => {
    matches = false;

    expect(TestBed.inject(LayoutService).isMobile()).toBe(false);
  });

  it('follows media query changes', () => {
    const service = TestBed.inject(LayoutService);

    listener?.({ matches: false } as MediaQueryListEvent);
    expect(service.isMobile()).toBe(false);

    listener?.({ matches: true } as MediaQueryListEvent);
    expect(service.isMobile()).toBe(true);
  });
});
