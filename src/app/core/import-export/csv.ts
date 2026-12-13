export type CsvDelimiter = ',' | ';';

export interface CsvRow {
  values: string[];
  /** Physical line of the file where the row starts (1-based). */
  line: number;
}

const BOM = '\uFEFF';
const FORMULA_START = /^[=+\-@']/;
const REVERSIBLE_FORMULA_START = /^[=+\-@]/;

/**
 * Prefixes cells that a spreadsheet would treat as a formula. The prefix is a
 * single apostrophe, the usual marker for literal text.
 */
export function escapeSpreadsheetCell(value: string): string {
  return FORMULA_START.test(value) ? `'${value}` : value;
}

/**
 * Removes the apostrophe added by `escapeSpreadsheetCell`, keeping one that
 * was part of the original text.
 */
export function unescapeSpreadsheetCell(value: string): string {
  if (!value.startsWith("'")) {
    return value;
  }

  const next = value[1];

  if (next === "'" || (next !== undefined && REVERSIBLE_FORMULA_START.test(next))) {
    return value.slice(1);
  }

  return value;
}

export function serializeCsv(rows: readonly (readonly string[])[]): string {
  const lines = rows.map((row) => row.map(formatCell).join(','));
  const body = lines.map((line) => `${line}\r\n`).join('');

  return `${BOM}sep=,\r\n${body}`;
}

export function parseCsv(text: string): { delimiter: CsvDelimiter; rows: CsvRow[] } {
  const content = text.startsWith(BOM) ? text.slice(1) : text;
  const firstBreak = findLineBreak(content);
  const firstLine = firstBreak.index === -1 ? content : content.slice(0, firstBreak.index);
  const separatorLine = /^sep=([,;])\s*$/.exec(firstLine);

  let delimiter: CsvDelimiter;
  let index = 0;
  let line = 1;

  if (separatorLine) {
    delimiter = separatorLine[1] as CsvDelimiter;
    index = firstBreak.index === -1 ? content.length : firstBreak.index + firstBreak.length;
    line = 2;
  } else {
    delimiter = detectDelimiter(firstLine);
  }

  const rows: CsvRow[] = [];
  let values: string[] = [];
  let field = '';
  let rowStart = line;
  let inQuotes = false;
  let rowHasContent = false;

  while (index < content.length) {
    const character = content[index];

    if (inQuotes) {
      if (character === '"') {
        if (content[index + 1] === '"') {
          field += '"';
          index += 2;
        } else {
          inQuotes = false;
          index += 1;
        }
      } else if (character === '\r' || character === '\n') {
        if (character === '\r' && content[index + 1] === '\n') {
          index += 1;
        }

        field += '\n';
        index += 1;
        line += 1;
      } else {
        field += character;
        index += 1;
      }

      continue;
    }

    if (character === '"') {
      if (field === '') {
        inQuotes = true;
        rowHasContent = true;
      } else {
        field += character;
        rowHasContent = true;
      }

      index += 1;
    } else if (character === delimiter) {
      values.push(unescapeSpreadsheetCell(field));
      field = '';
      rowHasContent = true;
      index += 1;
    } else if (character === '\r' || character === '\n') {
      values.push(unescapeSpreadsheetCell(field));

      if (rowHasContent || values.length > 1 || values[0] !== '') {
        rows.push({ values, line: rowStart });
      }

      if (character === '\r' && content[index + 1] === '\n') {
        index += 1;
      }

      index += 1;
      line += 1;
      values = [];
      field = '';
      rowHasContent = false;
      rowStart = line;
    } else {
      field += character;
      rowHasContent = true;
      index += 1;
    }
  }

  values.push(unescapeSpreadsheetCell(field));

  if (rowHasContent || values.length > 1 || values[0] !== '') {
    rows.push({ values, line: rowStart });
  }

  return { delimiter, rows };
}

function formatCell(value: string): string {
  const escaped = escapeSpreadsheetCell(value);

  if (!/[",\r\n]/.test(escaped)) {
    return escaped;
  }

  return `"${escaped.replace(/"/g, '""')}"`;
}

function findLineBreak(text: string): { index: number; length: number } {
  const index = text.search(/[\r\n]/);

  if (index === -1) {
    return { index: -1, length: 0 };
  }

  return {
    index,
    length: text[index] === '\r' && text[index + 1] === '\n' ? 2 : 1,
  };
}

function detectDelimiter(header: string): CsvDelimiter {
  let commas = 0;
  let semicolons = 0;
  let inQuotes = false;

  for (let index = 0; index < header.length; index += 1) {
    const character = header[index];

    if (character === '"') {
      if (inQuotes && header[index + 1] === '"') {
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes && character === ',') {
      commas += 1;
    } else if (!inQuotes && character === ';') {
      semicolons += 1;
    }
  }

  return semicolons > commas ? ';' : ',';
}
