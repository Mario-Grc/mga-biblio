import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { vi } from 'vitest';
import { ShellNavigation } from './shell-navigation.service';

describe('ShellNavigation', () => {
  const isActive = vi.fn<(url: string) => boolean>();

  beforeEach(() => {
    isActive.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: Router, useValue: { isActive } }],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('marks the library section active for the library, shelf and book routes', () => {
    const navigation = TestBed.inject(ShellNavigation);

    for (const url of ['/library', '/shelf', '/book']) {
      isActive.mockImplementation((candidate) => candidate === url);
      expect(navigation.isLibraryActive()).toBe(true);
    }
  });

  it('does not mark the library section active for other routes', () => {
    const navigation = TestBed.inject(ShellNavigation);
    isActive.mockReturnValue(false);

    expect(navigation.isLibraryActive()).toBe(false);
    expect(isActive).toHaveBeenCalledWith(
      '/library',
      expect.objectContaining({ paths: 'subset', queryParams: 'ignored' }),
    );
  });
});
