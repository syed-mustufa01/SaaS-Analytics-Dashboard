type Cell = string | number | null | undefined;

/**
 * Spreadsheets run a cell that starts with = + - or @ as a formula, so such text
 * gets a leading apostrophe. Plain numbers are left alone.
 */
function cell(value: Cell): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** The byte order mark makes Excel read the file as UTF-8. */
export const toCsv = (rows: Cell[][]) => `\uFEFF${rows.map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
