import { TestBed } from '@angular/core/testing';
import { ICON_NAMES, Icon } from './icon';
import { IconSprite } from './icon-sprite';

describe('Icon', () => {
  it('references the local symbol and stays out of the accessibility tree', () => {
    const fixture = TestBed.createComponent(Icon);
    fixture.componentRef.setInput('name', 'books');
    fixture.detectChanges();

    const svg = fixture.nativeElement.querySelector('svg') as SVGElement;
    const use = fixture.nativeElement.querySelector('use') as SVGUseElement;

    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(use.getAttribute('href')).toBe('#icon-books');
  });

  it('defines every icon in the sprite', () => {
    const fixture = TestBed.createComponent(IconSprite);
    fixture.detectChanges();

    for (const name of ICON_NAMES) {
      expect(fixture.nativeElement.querySelector(`#icon-${name}`)).not.toBeNull();
    }
  });
});
