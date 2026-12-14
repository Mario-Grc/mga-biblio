import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import en from '../../../../assets/i18n/en.json';
import es from '../../../../assets/i18n/es.json';
import { DataClearDialog, matchesConfirmationWord } from './data-clear-dialog';

describe('matchesConfirmationWord', () => {
  it('accepts the word regardless of case and surrounding spaces', () => {
    expect(matchesConfirmationWord('BORRAR', 'BORRAR')).toBe(true);
    expect(matchesConfirmationWord('borrar', 'BORRAR')).toBe(true);
    expect(matchesConfirmationWord('  Borrar  ', 'BORRAR')).toBe(true);
  });

  it('rejects other words', () => {
    expect(matchesConfirmationWord('borra', 'BORRAR')).toBe(false);
    expect(matchesConfirmationWord('', 'BORRAR')).toBe(false);
  });
});

describe('DataClearDialog', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        DataClearDialog,
        TranslocoTestingModule.forRoot({
          langs: { es, en },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['es', 'en'], defaultLang: 'en' },
        }),
      ],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  function setup() {
    const fixture = TestBed.createComponent(DataClearDialog);
    fixture.componentRef.setInput('expectedWord', 'DELETE');
    fixture.detectChanges();
    return fixture;
  }

  function wordInput(fixture: ReturnType<typeof setup>): HTMLInputElement {
    return fixture.nativeElement.querySelector('#data-clear-word') as HTMLInputElement;
  }

  function confirmButton(fixture: ReturnType<typeof setup>): HTMLButtonElement {
    return fixture.nativeElement.querySelector(
      '.data-clear-dialog__actions .button--primary',
    ) as HTMLButtonElement;
  }

  function type(fixture: ReturnType<typeof setup>, value: string): void {
    const input = wordInput(fixture);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  it('starts with the confirm button disabled', () => {
    const fixture = setup();

    expect(confirmButton(fixture).disabled).toBe(true);
  });

  it('enables confirm only with the expected word, in any case', () => {
    const fixture = setup();

    type(fixture, 'delet');
    expect(confirmButton(fixture).disabled).toBe(true);

    type(fixture, '  delete  ');
    expect(confirmButton(fixture).disabled).toBe(false);
  });

  it('emits confirmed once when confirming with the word', () => {
    const fixture = setup();
    const confirmed = vi.fn();
    fixture.componentInstance.confirmed.subscribe(confirmed);

    type(fixture, 'DELETE');
    confirmButton(fixture).click();
    fixture.detectChanges();

    expect(confirmed).toHaveBeenCalledTimes(1);
  });

  it('does not emit when cancelled', () => {
    const fixture = setup();
    const confirmed = vi.fn();
    fixture.componentInstance.confirmed.subscribe(confirmed);

    (
      fixture.nativeElement.querySelector(
        '.data-clear-dialog__actions .button--secondary',
      ) as HTMLButtonElement
    ).click();

    expect(confirmed).not.toHaveBeenCalled();
  });

  it('clears the typed word when reopened', () => {
    const fixture = setup();

    type(fixture, 'DELETE');
    expect(confirmButton(fixture).disabled).toBe(false);

    fixture.componentInstance.open();
    fixture.detectChanges();

    expect(wordInput(fixture).value).toBe('');
    expect(confirmButton(fixture).disabled).toBe(true);
  });
});
