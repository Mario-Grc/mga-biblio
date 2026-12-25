import { createLoanCalendarIcs, loanCalendarFileName } from './loan-calendar';

describe('createLoanCalendarIcs', () => {
  const now = new Date('2026-01-15T10:30:00.000Z');

  it('builds an all-day event on the due date with a day-before alarm', () => {
    const ics = createLoanCalendarIcs(
      {
        loanId: 'loan-1',
        due: '2026-02-01',
        summary: 'Devolver La sombra del viento',
        description: 'Lo tiene Marta desde el 1 de enero',
      },
      now,
    );

    expect(ics).toBeDefined();
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('UID:loan-1@mga-biblio');
    expect(ics).toContain('DTSTAMP:20260115T103000Z');
    expect(ics).toContain('DTSTART;VALUE=DATE:20260201');
    expect(ics).toContain('DTEND;VALUE=DATE:20260202');
    expect(ics).toContain('SUMMARY:Devolver La sombra del viento');
    expect(ics).toContain('BEGIN:VALARM');
    expect(ics).toContain('TRIGGER:-P1D');
    expect(ics).toContain('END:VCALENDAR');
    expect(ics?.endsWith('\r\n')).toBe(true);
  });

  it('rolls the end date over month and year boundaries', () => {
    const ics = createLoanCalendarIcs(
      { loanId: 'loan-1', due: '2026-12-31', summary: 'S', description: 'D' },
      now,
    );

    expect(ics).toContain('DTSTART;VALUE=DATE:20261231');
    expect(ics).toContain('DTEND;VALUE=DATE:20270101');
  });

  it('returns undefined for dates that do not exist', () => {
    const event = { loanId: 'loan-1', summary: 'S', description: 'D' };

    expect(createLoanCalendarIcs({ ...event, due: '2026-02-30' }, now)).toBeUndefined();
    expect(createLoanCalendarIcs({ ...event, due: '01/02/2026' }, now)).toBeUndefined();
    expect(createLoanCalendarIcs({ ...event, due: '' }, now)).toBeUndefined();
  });

  it('escapes commas, semicolons, backslashes and line breaks', () => {
    const ics = createLoanCalendarIcs(
      {
        loanId: 'loan-1',
        due: '2026-02-01',
        summary: 'Devolver: uno, dos; tres\\cuatro',
        description: 'Primera línea\nSegunda línea',
      },
      now,
    );

    expect(ics).toContain('SUMMARY:Devolver: uno\\, dos\\; tres\\\\cuatro');
    expect(ics).toContain('DESCRIPTION:Primera línea\\nSegunda línea');
  });

  it('folds long lines so no line exceeds 75 octets', () => {
    const longTitle = 'La sombra del viento '.repeat(8).trim();
    const ics = createLoanCalendarIcs(
      { loanId: 'loan-1', due: '2026-02-01', summary: `Devolver ${longTitle}`, description: 'D' },
      now,
    );

    const encoder = new TextEncoder();
    for (const line of ics!.split('\r\n')) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    }
    expect(ics).toContain('\r\n ');
  });

  it('folds lines with multi-byte characters without splitting them', () => {
    const longTitle = 'El corazón de las tinieblas en versión comentada 📚 '.repeat(3).trim();
    const ics = createLoanCalendarIcs(
      { loanId: 'loan-1', due: '2026-02-01', summary: `Devolver ${longTitle}`, description: 'D' },
      now,
    );

    const encoder = new TextEncoder();
    for (const line of ics!.split('\r\n')) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    }

    const unfolded = ics!.replace(/\r\n /g, '');
    expect(unfolded).toContain(`SUMMARY:Devolver ${longTitle}`);
  });
});

describe('loanCalendarFileName', () => {
  it('slugs the title without accents', () => {
    expect(loanCalendarFileName('La sombra del viento', 'devolucion')).toBe(
      'devolucion-la-sombra-del-viento.ics',
    );
    expect(loanCalendarFileName('«El infinito en un junco»', 'return')).toBe(
      'return-el-infinito-en-un-junco.ics',
    );
  });

  it('drops accents and truncates long titles at 40 characters', () => {
    expect(loanCalendarFileName('Crónica de una muerte anunciada', 'devolucion')).toBe(
      'devolucion-cronica-de-una-muerte-anunciada.ics',
    );
    expect(
      loanCalendarFileName('Un título larguísimo que supera los cuarenta caracteres', 'return'),
    ).toBe('return-un-titulo-larguisimo-que-supera-los-cuar.ics');
  });

  it('falls back when the title has no usable characters', () => {
    expect(loanCalendarFileName('«»', 'devolucion')).toBe('devolucion-libro.ics');
  });
});
