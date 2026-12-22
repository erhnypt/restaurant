import type { Key, ReactNode } from 'react';
import { cn } from '../lib/cn';

export interface Column<T> {
  header: ReactNode;
  cell: (row: T) => ReactNode;
  align?: 'right';
  /** Dar ekranda kart görünümünde başlık olarak kullanılır. */
  primary?: boolean;
  className?: string;
}

/** ≥768px tablo, altında etiket–değer kartları (390px'te yatay kaydırma yok). */
export function Table<T>({ columns, rows, rowKey, onRowClick, caption }: {
  columns: Column<T>[]; rows: T[]; rowKey: (row: T) => Key; onRowClick?: (row: T) => void; caption: string;
}) {
  const primary = columns.find((c) => c.primary) ?? columns[0]!;
  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-line text-13 text-muted">
              {columns.map((c, i) => (
                <th key={i} scope="col" className={cn('px-3 py-2 font-semibold', c.align === 'right' && 'text-right', c.className)}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className={cn('h-15 border-b border-line last:border-0 [&>td:first-child]:rounded-l-inner [&>td:last-child]:rounded-r-inner [&:hover>td]:bg-surface-2', onRowClick && 'cursor-pointer')} onClick={onRowClick && (() => onRowClick(row))}>
                {columns.map((c, i) => (
                  <td key={i} className={cn('px-3 py-2 align-middle', c.align === 'right' && 'num text-right', c.className)}>
                    {onRowClick && c === primary ? (
                      <button type="button" className="min-h-11 text-left font-semibold underline-offset-4 hover:underline">{c.cell(row)}</button>
                    ) : (
                      c.cell(row)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-line md:hidden" aria-label={caption}>
        {rows.map((row) => (
          <li key={rowKey(row)} className="py-3">
            {onRowClick ? (
              <button type="button" className="min-h-11 text-left font-bold underline underline-offset-4" onClick={() => onRowClick(row)}>{primary.cell(row)}</button>
            ) : (
              <div className="font-bold">{primary.cell(row)}</div>
            )}
            <dl className="mt-1 space-y-1">
              {columns.filter((c) => c !== primary).map((c, i) => (
                <div key={i} className="flex items-center justify-between gap-3">
                  <dt className="text-13 text-muted">{c.header}</dt>
                  <dd className="num min-w-0 text-right break-words">{c.cell(row)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}
