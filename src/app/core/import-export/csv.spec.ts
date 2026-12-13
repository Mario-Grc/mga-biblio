import {
  escapeSpreadsheetCell,
  parseCsv,
  serializeCsv,
  unescapeSpreadsheetCell,
} from './csv';

describe('csv', () => {
  it('writes a BOM, the separator line and CRLF row endings', () => {
    const text = serializeCsv([
      ['title', 'authors'],
      ['Cien años de soledad', 'Gabriel García Márquez'],
    ]);

    expect(text).toBe('\uFEFFsep=,\r\ntitle,authors\r\nCien años de soledad,Gabriel García Márquez\r\n');
  });

  it('quotes cells with commas, quotes and line breaks', () => {
    const text = serializeCsv([['a,b', 'say "hi"', 'two\nlines']]);

    expect(text).toContain('"a,b","say ""hi""","two\nlines"');
  });

  it('reads a file with sep=, and ignores it', () => {
    const { delimiter, rows } = parseCsv('\uFEFFsep=,\r\ntitle,authors\r\nBook,Author\r\n');

    expect(delimiter).toBe(',');
    expect(rows).toEqual([
      { values: ['title', 'authors'], line: 2 },
      { values: ['Book', 'Author'], line: 3 },
    ]);
  });

  it('reads a file with sep=;', () => {
    const { delimiter, rows } = parseCsv('sep=;\r\ntitle;authors\r\nBook;Author\r\n');

    expect(delimiter).toBe(';');
    expect(rows[1]).toEqual({ values: ['Book', 'Author'], line: 3 });
  });

  it('detects commas and semicolons outside quotes', () => {
    expect(parseCsv('title,author\nBook,Author').delimiter).toBe(',');
    expect(parseCsv('title;author\nBook;Author').delimiter).toBe(';');
    expect(parseCsv('"a;b",c\nx,y').delimiter).toBe(',');
  });

  it('reads escaped quotes and commas inside cells', () => {
    const { rows } = parseCsv('title,notes\r\n"Say ""hi""",a,b\r\n');

    expect(rows[1].values).toEqual(['Say "hi"', 'a', 'b']);
  });

  it('accepts LF line endings', () => {
    const { rows } = parseCsv('title,authors\nBook,Author\n');

    expect(rows).toEqual([
      { values: ['title', 'authors'], line: 1 },
      { values: ['Book', 'Author'], line: 2 },
    ]);
  });

  it('keeps line breaks inside quoted cells', () => {
    const { rows } = parseCsv('title,notes\r\nBook,"first\r\nsecond"\r\nOther,note\r\n');

    expect(rows[1]).toEqual({ values: ['Book', 'first\nsecond'], line: 2 });
    expect(rows[2]).toEqual({ values: ['Other', 'note'], line: 4 });
  });

  it('closes an unterminated quoted cell at the end of the file', () => {
    const { rows } = parseCsv('title,notes\r\nBook,"still open');

    expect(rows[1]).toEqual({ values: ['Book', 'still open'], line: 2 });
  });

  it('ignores fully empty rows', () => {
    const { rows } = parseCsv('title,authors\r\n\r\nBook,Author\r\n');

    expect(rows).toHaveLength(2);
    expect(rows[1].values).toEqual(['Book', 'Author']);
  });

  it('escapes cells that a spreadsheet would treat as a formula', () => {
    expect(escapeSpreadsheetCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(escapeSpreadsheetCell('+1')).toBe("'+1");
    expect(escapeSpreadsheetCell('-1')).toBe("'-1");
    expect(escapeSpreadsheetCell('@name')).toBe("'@name");
    expect(escapeSpreadsheetCell("'quoted")).toBe("''quoted");
    expect(escapeSpreadsheetCell('plain')).toBe('plain');
  });

  it('reverses the formula escape and keeps a literal apostrophe', () => {
    expect(unescapeSpreadsheetCell("'=SUM(A1:A2)")).toBe('=SUM(A1:A2)');
    expect(unescapeSpreadsheetCell("'+1")).toBe('+1');
    expect(unescapeSpreadsheetCell("''quoted")).toBe("'quoted");
    expect(unescapeSpreadsheetCell("'quoted")).toBe("'quoted");
    expect(unescapeSpreadsheetCell('plain')).toBe('plain');
  });

  it('applies the formula escape while serializing and reading', () => {
    const text = serializeCsv([['title', 'notes'], ['=HYPERLINK("x")', "'literal"]]);
    const { rows } = parseCsv(text);

    expect(rows[1].values).toEqual(['=HYPERLINK("x")', "'literal"]);
  });

  it('round-trips the rows it writes', () => {
    const rows = [
      ['id', 'title', 'notes'],
      ['1', 'Book, "quoted"', 'two\nlines'],
      ['2', '=SUM(A1)', 'plain'],
    ];

    expect(parseCsv(serializeCsv(rows)).rows.map((row) => row.values)).toEqual(rows);
  });

  it('returns no rows for empty content', () => {
    expect(parseCsv('').rows).toEqual([]);
    expect(parseCsv('\uFEFF').rows).toEqual([]);
  });
});
