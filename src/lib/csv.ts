/** RFC 4180 CSV, written the way Google Sheets exports it: every field quoted, rows joined by newlines. */

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const quote = (field: string) => `"${field.replaceAll('"', '""')}"`;

export const formatCsv = (rows: readonly (readonly string[])[]) => rows.map(row => row.map(quote).join(',')).join('\n');

/** Tab-separated rows, which spreadsheets split into cells when pasted. */
export const formatTsv = (rows: readonly (readonly string[])[]) => rows.map(row => row.join('\t')).join('\n');
