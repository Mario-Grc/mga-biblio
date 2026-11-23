import { Component, computed, inject, input, output } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { FormatService } from '../../core/i18n/format.service';
import { GENRE_KEYS, type GenreKey } from '../../core/metadata/genres';
import { DetailsDismiss } from '../details-dismiss/details-dismiss';
import { Icon } from '../icon/icon';

@Component({
  selector: 'app-genre-picker',
  imports: [DetailsDismiss, Icon, TranslocoPipe],
  styleUrl: './genre-picker.scss',
  templateUrl: './genre-picker.html',
})
export class GenrePicker {
  readonly selected = input.required<readonly GenreKey[]>();
  readonly toggled = output<GenreKey>();

  private readonly transloco = inject(TranslocoService);
  private readonly format = inject(FormatService);

  readonly options = computed(() => {
    this.format.language();
    const selected = new Set(this.selected());

    return GENRE_KEYS.map((key) => ({
      key,
      label: this.transloco.translate(`genre.${key}`),
      checked: selected.has(key),
    })).sort((a, b) => this.format.compareText(a.label, b.label));
  });

  readonly summary = computed(() => {
    this.format.language();
    const selected = new Set(this.selected());
    const names = this.options()
      .filter((option) => selected.has(option.key))
      .map((option) => option.label);

    if (names.length === 0) {
      return this.transloco.translate('genre.none');
    }

    const countKey = names.length === 1 ? 'genre.countOne' : 'genre.countOther';
    const count = this.transloco.translate(countKey, { count: names.length });

    return `${names.join(', ')} (${count})`;
  });

  toggle(key: GenreKey): void {
    this.toggled.emit(key);
  }
}
