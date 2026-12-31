import { TestBed } from '@angular/core/testing';
import {
  COVER_ONLY_STORAGE_KEY,
  GRID_SIZE_STORAGE_KEY,
  HIDE_BORROWED_STORAGE_KEY,
  LIBRARY_VIEW_STORAGE_KEY,
  MOSAIC_HIDE_UNKNOWN_STORAGE_KEY,
} from './library-view';
import { LibraryViewService } from './library-view.service';

describe('LibraryViewService', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('uses the default view', () => {
    const service = TestBed.inject(LibraryViewService);

    expect(service.gridSize()).toBe('medium');
    expect(service.coverOnly()).toBe(false);
    expect(service.mode()).toBe('grid');
    expect(service.hideUnknownPages()).toBe(false);
    expect(service.hideBorrowed()).toBe(false);
  });

  it('stores the chosen view', () => {
    const service = TestBed.inject(LibraryViewService);

    service.setGridSize('large');
    service.setCoverOnly(true);
    service.setMode('mosaic');
    service.setHideUnknownPages(true);
    service.setHideBorrowed(true);

    expect(service.gridSize()).toBe('large');
    expect(service.coverOnly()).toBe(true);
    expect(service.mode()).toBe('mosaic');
    expect(service.hideUnknownPages()).toBe(true);
    expect(service.hideBorrowed()).toBe(true);
    expect(localStorage.getItem(GRID_SIZE_STORAGE_KEY)).toBe('large');
    expect(localStorage.getItem(COVER_ONLY_STORAGE_KEY)).toBe('true');
    expect(localStorage.getItem(LIBRARY_VIEW_STORAGE_KEY)).toBe('mosaic');
    expect(localStorage.getItem(MOSAIC_HIDE_UNKNOWN_STORAGE_KEY)).toBe('true');
    expect(localStorage.getItem(HIDE_BORROWED_STORAGE_KEY)).toBe('true');
  });

  it('reads the stored view and falls back when it is invalid', () => {
    localStorage.setItem(GRID_SIZE_STORAGE_KEY, 'huge');
    localStorage.setItem(COVER_ONLY_STORAGE_KEY, 'true');
    localStorage.setItem(LIBRARY_VIEW_STORAGE_KEY, 'list');
    localStorage.setItem(MOSAIC_HIDE_UNKNOWN_STORAGE_KEY, 'true');

    const first = TestBed.inject(LibraryViewService);

    expect(first.gridSize()).toBe('medium');
    expect(first.coverOnly()).toBe(true);
    expect(first.mode()).toBe('grid');
    expect(first.hideUnknownPages()).toBe(true);

    TestBed.resetTestingModule();
    localStorage.setItem(GRID_SIZE_STORAGE_KEY, 'small');
    localStorage.setItem(LIBRARY_VIEW_STORAGE_KEY, 'mosaic');
    TestBed.configureTestingModule({});

    const second = TestBed.inject(LibraryViewService);

    expect(second.gridSize()).toBe('small');
    expect(second.mode()).toBe('mosaic');
  });

  it('reads only "true" as the mosaic hide option', () => {
    localStorage.setItem(MOSAIC_HIDE_UNKNOWN_STORAGE_KEY, 'false');

    expect(TestBed.inject(LibraryViewService).hideUnknownPages()).toBe(false);

    TestBed.resetTestingModule();
    localStorage.setItem(MOSAIC_HIDE_UNKNOWN_STORAGE_KEY, 'yes');
    TestBed.configureTestingModule({});

    expect(TestBed.inject(LibraryViewService).hideUnknownPages()).toBe(false);
  });

  it('reads only "true" as the hide-borrowed option', () => {
    localStorage.setItem(HIDE_BORROWED_STORAGE_KEY, 'false');

    expect(TestBed.inject(LibraryViewService).hideBorrowed()).toBe(false);

    TestBed.resetTestingModule();
    localStorage.setItem(HIDE_BORROWED_STORAGE_KEY, 'yes');
    TestBed.configureTestingModule({});

    expect(TestBed.inject(LibraryViewService).hideBorrowed()).toBe(false);

    TestBed.resetTestingModule();
    localStorage.setItem(HIDE_BORROWED_STORAGE_KEY, 'true');
    TestBed.configureTestingModule({});

    expect(TestBed.inject(LibraryViewService).hideBorrowed()).toBe(true);
  });

  it('ignores an invalid mode when saving it', () => {
    const service = TestBed.inject(LibraryViewService);

    service.setMode('list' as never);

    expect(service.mode()).toBe('grid');
    expect(localStorage.getItem(LIBRARY_VIEW_STORAGE_KEY)).toBeNull();
  });
});
