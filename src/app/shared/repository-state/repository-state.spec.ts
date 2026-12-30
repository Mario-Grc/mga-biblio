import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { LibraryRepository } from '../../core/repositories/library.repository';
import { RepositoryState } from './repository-state';

describe('RepositoryState', () => {
  const init = vi.fn(async (): Promise<void> => undefined);

  beforeEach(async () => {
    init.mockClear();

    await TestBed.configureTestingModule({
      imports: [RepositoryState],
      providers: [{ provide: LibraryRepository, useValue: { init } }],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  function render(): HTMLElement {
    const fixture = TestBed.createComponent(RepositoryState);
    fixture.componentRef.setInput('errorTitle', 'No se pudo cargar');
    fixture.componentRef.setInput('errorDescription', 'Comprueba el almacenamiento');
    fixture.componentRef.setInput('retryLabel', 'Intentar de nuevo');
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the error title, description and retry action', () => {
    const element = render();

    expect(element.querySelector('app-empty-state')).not.toBeNull();
    expect(element.textContent).toContain('No se pudo cargar');
    expect(element.textContent).toContain('Comprueba el almacenamiento');
    expect(element.querySelector('button')?.textContent).toContain('Intentar de nuevo');
  });

  it('re-runs repository initialization when the retry action is clicked', () => {
    const element = render();

    element.querySelector('button')?.click();

    expect(init).toHaveBeenCalledTimes(1);
  });
});
