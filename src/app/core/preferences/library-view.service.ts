import { Service, signal } from '@angular/core';
import { readDeviceValue, writeDeviceValue } from '../storage/device-storage';
import {
  COVER_ONLY_STORAGE_KEY,
  DEFAULT_GRID_SIZE,
  DEFAULT_LIBRARY_VIEW,
  GRID_SIZE_STORAGE_KEY,
  GridSize,
  HIDE_BORROWED_STORAGE_KEY,
  LIBRARY_VIEW_STORAGE_KEY,
  LibraryViewMode,
  MOSAIC_HIDE_UNKNOWN_STORAGE_KEY,
  isGridSize,
  isLibraryViewMode,
  parseCoverOnly,
  parseHideBorrowed,
  parseMosaicHideUnknown,
} from './library-view';

@Service()
export class LibraryViewService {
  private readonly gridSizeState = signal<GridSize>(this.readGridSize());
  private readonly coverOnlyState = signal<boolean>(this.readCoverOnly());
  private readonly modeState = signal<LibraryViewMode>(this.readMode());
  private readonly hideUnknownPagesState = signal<boolean>(this.readHideUnknownPages());
  private readonly hideBorrowedState = signal<boolean>(this.readHideBorrowed());

  readonly gridSize = this.gridSizeState.asReadonly();
  readonly coverOnly = this.coverOnlyState.asReadonly();
  readonly mode = this.modeState.asReadonly();
  readonly hideUnknownPages = this.hideUnknownPagesState.asReadonly();
  readonly hideBorrowed = this.hideBorrowedState.asReadonly();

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

  setMode(mode: LibraryViewMode): void {
    if (!isLibraryViewMode(mode)) {
      return;
    }

    this.modeState.set(mode);
    writeDeviceValue(LIBRARY_VIEW_STORAGE_KEY, mode);
  }

  setHideUnknownPages(hideUnknownPages: boolean): void {
    this.hideUnknownPagesState.set(hideUnknownPages);
    writeDeviceValue(MOSAIC_HIDE_UNKNOWN_STORAGE_KEY, String(hideUnknownPages));
  }

  setHideBorrowed(hideBorrowed: boolean): void {
    this.hideBorrowedState.set(hideBorrowed);
    writeDeviceValue(HIDE_BORROWED_STORAGE_KEY, String(hideBorrowed));
  }

  private readGridSize(): GridSize {
    const stored = readDeviceValue(GRID_SIZE_STORAGE_KEY);
    return isGridSize(stored) ? stored : DEFAULT_GRID_SIZE;
  }

  private readCoverOnly(): boolean {
    return parseCoverOnly(readDeviceValue(COVER_ONLY_STORAGE_KEY));
  }

  private readMode(): LibraryViewMode {
    const stored = readDeviceValue(LIBRARY_VIEW_STORAGE_KEY);
    return isLibraryViewMode(stored) ? stored : DEFAULT_LIBRARY_VIEW;
  }

  private readHideUnknownPages(): boolean {
    return parseMosaicHideUnknown(readDeviceValue(MOSAIC_HIDE_UNKNOWN_STORAGE_KEY));
  }

  private readHideBorrowed(): boolean {
    return parseHideBorrowed(readDeviceValue(HIDE_BORROWED_STORAGE_KEY));
  }
}
