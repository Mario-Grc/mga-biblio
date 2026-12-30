import { DestroyRef, DOCUMENT, inject, Service, signal } from '@angular/core';

/**
 * Mobile shell breakpoint. Keep in sync with `$breakpoint-md` (48rem) in
 * `src/styles/_mixins.scss`, whose `until` mixin compiles to the same
 * `max-width: 47.9375rem`. Both sides use rem so they always agree,
 * whatever the browser's initial font size is.
 */
export const MOBILE_MEDIA_QUERY = '(max-width: 47.9375rem)';

@Service()
export class LayoutService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly mediaQuery =
    this.document.defaultView?.matchMedia?.(MOBILE_MEDIA_QUERY) ?? null;
  private readonly mobileState = signal(this.mediaQuery?.matches ?? false);

  readonly isMobile = this.mobileState.asReadonly();

  private readonly handleChange = (event: MediaQueryListEvent): void => {
    this.mobileState.set(event.matches);
  };

  constructor() {
    if (this.mediaQuery) {
      this.mediaQuery.addEventListener('change', this.handleChange);
      this.destroyRef.onDestroy(() =>
        this.mediaQuery?.removeEventListener('change', this.handleChange),
      );
    }
  }
}
