import { DestroyRef, DOCUMENT, inject, Service, signal } from '@angular/core';

@Service()
export class LayoutService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly mediaQuery =
    this.document.defaultView?.matchMedia?.('(max-width: 767px)') ?? null;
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
