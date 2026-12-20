/**
 * Safely escapes a CSV cell value and neutralizes spreadsheet formula injection
 * (=, +, -, @, tab, CR) so exported CSVs open safely in Excel / Google Sheets.
 */
export function escapeCsvCell(value: unknown): string {
  let str = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildCsvDocument(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(",");
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(","));
  // UTF-8 BOM ensures Excel properly renders Urdu and Arabic text
  return "\uFEFF" + [headerLine, ...bodyLines].join("\r\n");
}
