import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { APP_NAME } from '../../core/app.config';
import { isLanguage } from '../../core/i18n/language';
import { LanguageService } from '../../core/i18n/language.service';
import { StoragePersistenceService } from '../../core/storage/storage-persistence.service';
import { type GuestStart, LibrarySetupService } from './library-setup.service';

type WelcomeStep = 'start' | 'choice';

@Component({
  imports: [TranslocoPipe],
  selector: 'app-welcome',
  styleUrl: './welcome.scss',
  templateUrl: './welcome.html',
})
export class Welcome {
  readonly appName = APP_NAME;
  readonly language = inject(LanguageService);

  private readonly persistence = inject(StoragePersistenceService);
  private readonly setup = inject(LibrarySetupService);
  private readonly router = inject(Router);

  readonly step = signal<WelcomeStep>('start');
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly persistenceDenied = computed(() => this.persistence.persisted() === false);

  setLanguage(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (isLanguage(value)) {
      void this.language.set(value);
    }
  }

  beginGuest(): void {
    this.step.set('choice');
    this.error.set(false);

    if (this.persistence.persisted() === null) {
      void this.persistence.request();
    }
  }

  async choose(choice: GuestStart): Promise<void> {
    if (this.loading()) {
      return;
    }

    this.loading.set(true);
    this.error.set(false);

    try {
      await this.setup.startGuest(choice);
      await this.router.navigateByUrl('/library', { replaceUrl: true });
    } catch {
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  back(): void {
    if (!this.loading()) {
      this.step.set('start');
      this.error.set(false);
    }
  }
}
