import { Component, inject, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { isBookSort, type BookSort, type SortDirection } from '../../../core/library/book-query';
import type { GenreKey } from '../../../core/metadata/genres';
import type { BookFormat } from '../../../core/models';
import {
  GRID_SIZES,
  type GridSize,
  type LibraryViewMode,
} from '../../../core/preferences/library-view';
import { LibraryViewService } from '../../../core/preferences/library-view.service';
import { DetailsDismiss } from '../../../shared/details-dismiss/details-dismiss';
import { Icon } from '../../../shared/icon/icon';

export interface FilterToggle {
  readonly checked: boolean;
}

export interface GenreToggle extends FilterToggle {
  readonly value: GenreKey;
}

export interface FormatToggle extends FilterToggle {
  readonly value: BookFormat;
}

export interface LanguageToggle extends FilterToggle {
  readonly value: string;
}

const GRID_SIZE_LABEL_KEYS: Record<GridSize, string> = {
  small: 'library.coverSizeSmall',
  medium: 'library.coverSizeMedium',
  large: 'library.coverSizeLarge',
};

@Component({
  imports: [DetailsDismiss, Icon, TranslocoPipe],
  selector: 'app-library-toolbar',
  styleUrl: './library-toolbar.scss',
  templateUrl: './library-toolbar.html',
})
export class LibraryToolbar {
  readonly query = input.required<string>();
  readonly sort = input.required<BookSort>();
  readonly sortDirection = input.required<SortDirection>();
  readonly activeFilterCount = input.required<number>();
  readonly genreOptions = input.required<readonly { value: GenreKey; label: string }[]>();
  readonly genres = input.required<readonly GenreKey[]>();
  readonly formatOptions = input.required<readonly BookFormat[]>();
  readonly formats = input.required<readonly BookFormat[]>();
  readonly languageOptions = input.required<readonly { value: string; label: string }[]>();
  readonly languages = input.required<readonly string[]>();

  readonly queryChanged = output<string>();
  readonly sortChanged = output<BookSort>();
  readonly sortDirectionToggled = output<void>();
  readonly genreToggled = output<GenreToggle>();
  readonly formatToggled = output<FormatToggle>();
  readonly languageToggled = output<LanguageToggle>();
  readonly filtersCleared = output<void>();

  readonly view = inject(LibraryViewService);

  readonly sortOptions = [
    { value: 'recent', labelKey: 'library.sortRecent' },
    { value: 'title', labelKey: 'library.sortTitle' },
    { value: 'author', labelKey: 'library.sortAuthor' },
    { value: 'rating', labelKey: 'library.sortRating' },
    { value: 'publishedYear', labelKey: 'library.sortPublishedYear' },
    { value: 'pages', labelKey: 'library.sortPages' },
  ] as const;
  readonly gridSizeOptions = GRID_SIZES.map((value) => ({
    value,
    labelKey: GRID_SIZE_LABEL_KEYS[value],
  }));
  readonly viewModeOptions = [
    { value: 'grid', labelKey: 'library.viewGrid' },
    { value: 'mosaic', labelKey: 'library.viewMosaic' },
  ] as const;

  setQuery(event: Event): void {
    this.queryChanged.emit((event.target as HTMLInputElement).value);
  }

  setSort(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (isBookSort(value)) {
      this.sortChanged.emit(value);
    }
  }

  toggleSortDirection(): void {
    this.sortDirectionToggled.emit();
  }

  toggleGenre(value: GenreKey, event: Event): void {
    this.genreToggled.emit({ value, checked: (event.target as HTMLInputElement).checked });
  }

  toggleFormat(value: BookFormat, event: Event): void {
    this.formatToggled.emit({ value, checked: (event.target as HTMLInputElement).checked });
  }

  toggleLanguage(value: string, event: Event): void {
    this.languageToggled.emit({ value, checked: (event.target as HTMLInputElement).checked });
  }

  clearFilters(): void {
    this.filtersCleared.emit();
  }

  setGridSize(size: GridSize): void {
    this.view.setGridSize(size);
  }

  setCoverOnly(event: Event): void {
    this.view.setCoverOnly((event.target as HTMLInputElement).checked);
  }

  setViewMode(mode: LibraryViewMode): void {
    this.view.setMode(mode);
  }

  setHideUnknownPages(event: Event): void {
    this.view.setHideUnknownPages((event.target as HTMLInputElement).checked);
  }

  setHideBorrowed(event: Event): void {
    this.view.setHideBorrowed((event.target as HTMLInputElement).checked);
  }

  closePanel(details: HTMLDetailsElement): void {
    details.open = false;
  }
}
