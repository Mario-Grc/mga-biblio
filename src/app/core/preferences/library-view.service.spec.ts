import { TestBed } from '@angular/core/testing';
import { COVER_ONLY_STORAGE_KEY, GRID_SIZE_STORAGE_KEY } from './library-view';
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
  });

  it('stores the chosen view', () => {
    const service = TestBed.inject(LibraryViewService);

    service.setGridSize('large');
    service.setCoverOnly(true);

    expect(service.gridSize()).toBe('large');
    expect(service.coverOnly()).toBe(true);
    expect(localStorage.getItem(GRID_SIZE_STORAGE_KEY)).toBe('large');
    expect(localStorage.getItem(COVER_ONLY_STORAGE_KEY)).toBe('true');
  });

  it('reads the stored view and falls back when it is invalid', () => {
    localStorage.setItem(GRID_SIZE_STORAGE_KEY, 'huge');
    localStorage.setItem(COVER_ONLY_STORAGE_KEY, 'true');

    const first = TestBed.inject(LibraryViewService);

    expect(first.gridSize()).toBe('medium');
    expect(first.coverOnly()).toBe(true);

    TestBed.resetTestingModule();
    localStorage.setItem(GRID_SIZE_STORAGE_KEY, 'small');
    TestBed.configureTestingModule({});

    expect(TestBed.inject(LibraryViewService).gridSize()).toBe('small');
  });
});
