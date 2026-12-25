export interface LoanCalendarEvent {
  /** Stable identifier for the calendar entry; the loan id works well. */
  loanId: string;
  /** Day the book is expected back, as YYYY-MM-DD. */
  due: string;
  summary: string;
  description: string;
}

const DAY_MS = 86_400_000;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * All-day calendar event (`.ics`) for a loan due date, with an alarm the day
 * before. The device calendar shows the reminder; the app sends nothing.
 * Returns undefined when the due date is not a real calendar date.
 */
export function createLoanCalendarIcs(event: LoanCalendarEvent, now: Date): string | undefined {
  const start = eventInstant(event.due);

  if (start === undefined) {
    return undefined;
  }

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//mgaBiblio//Prestamos//ES',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${event.loanId}@mga-biblio`,
    `DTSTAMP:${formatInstant(now)}`,
    `DTSTART;VALUE=DATE:${formatDate(start)}`,
    `DTEND;VALUE=DATE:${formatDate(new Date(start.getTime() + DAY_MS))}`,
    `SUMMARY:${escapeText(event.summary)}`,
    `DESCRIPTION:${escapeText(event.description)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:-P1D',
    `DESCRIPTION:${escapeText(event.summary)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return lines.flatMap(foldLine).join('\r\n') + '\r\n';
}

/** Download name for the reminder file, e.g. `devolucion-la-sombra-del-viento.ics`. */
export function loanCalendarFileName(title: string, prefix: string): string {
  const slug = title
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');

  return `${prefix}-${slug || 'libro'}.ics`;
}

function eventInstant(due: string): Date | undefined {
  const match = DATE_PATTERN.exec(due);

  if (!match) {
    return undefined;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
    ? date
    : undefined;
}

function formatDate(date: Date): string {
  const year = String(date.getUTCFullYear()).padStart(4, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');

  return `${year}${month}${day}`;
}

function formatInstant(date: Date): string {
  return `${formatDate(date)}T${String(date.getUTCHours()).padStart(2, '0')}${String(
    date.getUTCMinutes(),
  ).padStart(2, '0')}${String(date.getUTCSeconds()).padStart(2, '0')}Z`;
}

function escapeText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/**
 * Folds a content line after 73 octets (RFC 5545 section 3.1): continuation
 * lines start with a space, which unfolding removes again. Splitting never
 * breaks a multi-byte character.
 */
function foldLine(line: string): string[] {
  const encoder = new TextEncoder();
  const lines: string[] = [];
  let current = '';
  let bytes = 0;
  let limit = 73;

  for (const character of line) {
    const size = encoder.encode(character).length;

    if (bytes + size > limit) {
      lines.push(current);
      current = ` ${character}`;
      bytes = 1 + size;
      limit = 74;
    } else {
      current += character;
      bytes += size;
    }
  }

  lines.push(current);
  return lines;
}
