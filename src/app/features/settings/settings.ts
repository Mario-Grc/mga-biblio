import { Component, computed, inject, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { isMetadataProviderEnabled } from '../../core/models';
import { MetadataService } from '../../core/metadata/metadata.service';
import { LibraryRepository } from '../../core/repositories/library.repository';

@Component({
  imports: [TranslocoPipe],
  selector: 'app-settings',
  styleUrl: './settings.scss',
  templateUrl: './settings.html',
})
export class Settings {
  private readonly repository = inject(LibraryRepository);
  private readonly metadata = inject(MetadataService);

  readonly providers = this.metadata.providers;
  readonly ready = this.repository.ready;
  readonly saving = signal<string | null>(null);
  readonly error = signal(false);
  readonly hasActiveSources = computed(() =>
    this.providers.some((provider) => this.isEnabled(provider.id)),
  );

  isEnabled(providerId: string): boolean {
    return isMetadataProviderEnabled(this.repository.settings(), providerId);
  }

  async toggle(providerId: string, event: Event): Promise<void> {
    const enabled = (event.target as HTMLInputElement).checked;
    const current = this.repository.settings();

    this.saving.set(providerId);
    this.error.set(false);

    try {
      await this.repository.saveSettings({
        ...current,
        metadataProviders: {
          ...current.metadataProviders,
          [providerId]: enabled,
        },
      });
    } catch {
      this.error.set(true);
    } finally {
      this.saving.set(null);
    }
  }
}
