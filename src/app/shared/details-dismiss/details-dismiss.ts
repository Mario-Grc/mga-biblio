import { Directive, ElementRef, inject } from '@angular/core';

/** Closes a native <details> menu when clicking outside it or pressing Escape. */
@Directive({
  selector: 'details[appDetailsDismiss]',
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class DetailsDismiss {
  private readonly host = inject<ElementRef<HTMLDetailsElement>>(ElementRef);

  onDocumentClick(event: MouseEvent): void {
    const target = event.target;
    const details = this.host.nativeElement;

    if (details.open && target instanceof Node && !details.contains(target)) {
      details.open = false;
    }
  }

  onEscape(): void {
    const details = this.host.nativeElement;
    const hadFocusInside = details.contains(details.ownerDocument.activeElement);

    details.open = false;

    if (hadFocusInside) {
      details.querySelector('summary')?.focus();
    }
  }
}
