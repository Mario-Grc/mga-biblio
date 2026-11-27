import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import en from '../../../assets/i18n/en.json';
import es from '../../../assets/i18n/es.json';
import { Stars } from './stars';

describe('Stars', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        Stars,
        TranslocoTestingModule.forRoot({
          langs: { es, en },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'es' },
        }),
      ],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  function create(rating: number, interactive = false): ComponentFixture<Stars> {
    const fixture = TestBed.createComponent(Stars);
    fixture.componentRef.setInput('rating', rating);
    fixture.componentRef.setInput('interactive', interactive);
    fixture.detectChanges();
    return fixture;
  }

  it('shows the rating without controls in display mode', () => {
    const fixture = create(3);
    const stars = fixture.nativeElement.querySelectorAll('.stars__star');
    const filled = fixture.nativeElement.querySelectorAll('.stars__star--filled');

    expect(fixture.nativeElement.querySelectorAll('button').length).toBe(0);
    expect(stars.length).toBe(5);
    expect(filled.length).toBe(3);
    expect(fixture.nativeElement.querySelector('.visually-hidden').textContent).toContain(
      '3 de 5 estrellas',
    );
  });

  it('draws the stars with the local Phosphor symbols', () => {
    const fixture = create(2);
    const icons = fixture.nativeElement.querySelectorAll(
      '.stars__star use',
    ) as NodeListOf<SVGUseElement>;
    const hrefs = [...icons].map((icon) => icon.getAttribute('href'));

    expect(hrefs).toEqual([
      '#icon-star-fill',
      '#icon-star-fill',
      '#icon-star',
      '#icon-star',
      '#icon-star',
    ]);
    expect(fixture.nativeElement.textContent).not.toContain('★');
  });

  it('renders five interactive buttons with the current rating pressed', () => {
    const fixture = create(3, true);
    const buttons = fixture.nativeElement.querySelectorAll(
      '.stars__button',
    ) as NodeListOf<HTMLButtonElement>;

    expect(buttons.length).toBe(5);
    expect(buttons[2].getAttribute('aria-pressed')).toBe('true');
    expect(buttons[1].getAttribute('aria-pressed')).toBe('false');
    expect(fixture.nativeElement.querySelector('[role="group"]')!.getAttribute('aria-label')).toBe(
      'Valoración',
    );
  });

  it('emits the chosen rating', () => {
    const fixture = create(3, true);
    const emitted: Array<number | null> = [];
    fixture.componentInstance.rated.subscribe((value) => emitted.push(value));

    fixture.nativeElement.querySelectorAll('.stars__button')[4].click();

    expect(emitted).toEqual([5]);
  });

  it('emits null when the current rating is pressed again', () => {
    const fixture = create(3, true);
    const emitted: Array<number | null> = [];
    fixture.componentInstance.rated.subscribe((value) => emitted.push(value));

    fixture.nativeElement.querySelectorAll('.stars__button')[2].click();

    expect(emitted).toEqual([null]);
  });
});
