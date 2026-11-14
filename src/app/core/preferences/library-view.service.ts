import { Service, signal } from '@angular/core';
import { readDeviceValue, writeDeviceValue } from '../storage/device-storage';
import {
  COVER_ONLY_STORAGE_KEY,
  DEFAULT_GRID_SIZE,
  GRID_SIZE_STORAGE_KEY,
  GridSize,
  isGridSize,
  parseCoverOnly,
} from './library-view';

@Service()
export class LibraryViewService {
  private readonly gridSizeState = signal<GridSize>(this.readGridSize());
  private readonly coverOnlyState = signal<boolean>(this.readCoverOnly());

  readonly gridSize = this.gridSizeState.asReadonly();
  readonly coverOnly = this.coverOnlyState.asReadonly();

  setGridSize(size: GridSize): void {
    if (!isGridSize(size)) {
      return;
    }

    this.gridSizeState.set(size);
    writeDeviceValue(GRID_SIZE_STORAGE_KEY, size);
  }

  setCoverOnly(coverOnly: boolean): void {
    this.coverOnlyState.set(coverOnly);
    writeDeviceValue(COVER_ONLY_STORAGE_KEY, String(coverOnly));
  }

  private readGridSize(): GridSize {
    const stored = readDeviceValue(GRID_SIZE_STORAGE_KEY);
    return isGridSize(stored) ? stored : DEFAULT_GRID_SIZE;
  }

  private readCoverOnly(): boolean {
    return parseCoverOnly(readDeviceValue(COVER_ONLY_STORAGE_KEY));
  }
}
