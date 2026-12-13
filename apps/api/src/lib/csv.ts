/**
 * Minimal CSV serialization helpers shared by the admin export endpoints.
 *
 * Values are escaped per RFC 4180 and any cell that could be interpreted as a
 * spreadsheet formula is prefixed with an apostrophe. This matters because
 * names, addresses, and other user-controlled values end up in exports.
 */

export const CSV_BOM = "\uFEFF";

const FORMULA_PREFIX = /^\s*[=+\-@]/;
const CONTROL_PREFIX = /^[\t\r\n]/;

const stringifyField = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? "" : value.toISOString();
  }
  return String(value);
};

/**
 * Escape a single CSV field.
 *
 * Spreadsheet applications may evaluate a cell beginning with `=`, `+`, `-`,
 * or `@` as a formula, even when the value came from a database field. Prefix
 * such values with an apostrophe so they are treated as literal text. Leading
 * whitespace is ignored when checking for the dangerous prefix.
 */
export const escapeCsvField = (value: unknown): string => {
  let text = stringifyField(value);

  if (FORMULA_PREFIX.test(text) || CONTROL_PREFIX.test(text)) {
    text = `'${text}`;
  }

  if (/[",\r\n]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }

  return text;
};

export const toCsvRow = (values: readonly unknown[]): string =>
  values.map(escapeCsvField).join(",");

export const toCsv = (
  headers: readonly unknown[],
  rows: readonly (readonly unknown[])[]
): string => {
  const lines = [toCsvRow(headers), ...rows.map(toCsvRow)];
  return `${lines.join("\r\n")}\r\n`;
};

/**
 * Build a stable, meaningful downloadable filename such as
 * `parcels-2026-12-13.csv`.
 */
export const csvFilename = (prefix: string, at: Date = new Date()): string =>
  `${prefix}-${at.toISOString().slice(0, 10)}.csv`;

export interface CsvExportPlan {
  headers: readonly string[];
  batches: AsyncIterable<readonly (readonly unknown[])[]>;
}
