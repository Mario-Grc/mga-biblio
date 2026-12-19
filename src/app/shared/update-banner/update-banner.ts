import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { PwaUpdateService } from '../../core/pwa/pwa-update.service';

@Component({
  imports: [TranslocoPipe],
  selector: 'app-update-banner',
  styleUrl: './update-banner.scss',
  templateUrl: './update-banner.html',
})
export class UpdateBanner {
  readonly pwaUpdate = inject(PwaUpdateService);
}
