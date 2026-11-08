import { TestBed } from '@angular/core/testing';
import { AppModeService } from '../core/mode/app-mode.service';
import { LibraryRepository } from '../core/repositories/library.repository';
import { provideLibraryRepository } from './library-repository.provider';
import { LocalRepository } from './local/local.repository';

describe('provideLibraryRepository', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideLibraryRepository()] });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('returns the local repository in guest mode', () => {
    TestBed.inject(AppModeService).setMode('guest');

    expect(TestBed.inject(LibraryRepository)).toBeInstanceOf(LocalRepository);
  });

  it('does not provide a repository without a mode', () => {
    expect(() => TestBed.inject(LibraryRepository)).toThrow();
  });

  it('does not provide a repository in account mode yet', () => {
    TestBed.inject(AppModeService).setMode('account');

    expect(() => TestBed.inject(LibraryRepository)).toThrow();
  });
});
