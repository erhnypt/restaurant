/** UTF-8 BOM, ';' ayraç, CRLF. Formül olarak yorumlanabilecek metinler `'` ile etkisizleştirilir. */
export type CsvCell = string | number | null | undefined;

const FORMULA = /^[=+\-@\t\r\n]/;

export function csvCell(value: CsvCell): string {
  if (value === null || value === undefined) return '';
  let s = String(value);
  if (typeof value === 'string' && FORMULA.test(s)) s = `'${s}`;
  return /[;"\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export const toCsv = (header: string[], rows: CsvCell[][]): string =>
  `\uFEFF${[header, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n')}\r\n`;

/** Kuruş → "1234,50" */
export const money = (kurus: number): string =>
  `${kurus < 0 ? '-' : ''}${Math.floor(Math.abs(kurus) / 100)},${String(Math.abs(kurus) % 100).padStart(2, '0')}`;
