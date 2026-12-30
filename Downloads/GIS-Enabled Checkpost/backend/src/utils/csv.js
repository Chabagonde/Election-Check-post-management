/**
 * Neutralizes spreadsheet formula injection (CWE-1236) and formats RFC-4180 CSV.
 */
const escapeCell = (value) => {
  if (value === null || value === undefined) return '';
  let str = value instanceof Date ? value.toISOString() : String(value);

  // Prefix cells that start with formula trigger characters with a single quote
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }

  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

export const toCsv = (headers, rows) => {
  const headerLine = headers.map((h) => escapeCell(h.label)).join(',');
  const dataLines = rows.map((row) =>
    headers.map((h) => escapeCell(row[h.key])).join(',')
  );
  return [headerLine, ...dataLines].join('\r\n');
};
