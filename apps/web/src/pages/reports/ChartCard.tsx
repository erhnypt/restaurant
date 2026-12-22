import { ChartColumn, Table2 } from 'lucide-react';
import { useState, type ReactElement, type ReactNode } from 'react';
import { ResponsiveContainer } from 'recharts';
import { Card, CircleButton, EmptyState, ErrorState, Skeleton, type ChartTable } from '../../ui';

/** ChartFrame'in, başlık ile grafik arasında özet (dev sayı, paneller) ve lejant taşıyan hâli. */
export function ChartCard({ title, unit, label, height = 240, header, summary, table, loading, error, onRetry, emptyText, children }: {
  title: string; unit?: string; label: string; height?: number; header?: ReactNode; summary?: ReactNode; table: ChartTable;
  loading: boolean; error: unknown; onRetry: () => void;
  /** Doluysa grafik yerine boş durum. */
  emptyText?: string | false;
  children: ReactElement;
}) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Card className="flex flex-col">
      <header className="mb-3 flex min-h-10 flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">
          {title}
          {unit && <span className="ml-1 text-13 font-medium text-muted">({unit})</span>}
        </h2>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2.5">
          {header}
          {!emptyText && (
            <CircleButton label="Tablo görünümü" aria-pressed={asTable} onClick={() => setAsTable((v) => !v)} className="aria-pressed:bg-surface-3">
              {asTable ? <ChartColumn aria-hidden className="size-4.5" /> : <Table2 aria-hidden className="size-4.5" />}
            </CircleButton>
          )}
        </div>
      </header>
      {summary}
      {loading ? (
        <Skeleton className="h-60 w-full" />
      ) : error ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : emptyText ? (
        <EmptyState icon={ChartColumn} title={emptyText} />
      ) : asTable ? (
        <div className="overflow-auto" style={{ maxHeight: height }}>
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-line text-13 text-muted">{table.columns.map((c) => <th key={c} className="py-2 pr-3 font-semibold">{c}</th>)}</tr>
            </thead>
            <tbody>
              {table.rows.map((r, i) => (
                <tr key={i} className="border-b border-line">{r.map((v, j) => <td key={j} className="num py-2 pr-3">{v}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-auto" style={{ height }} role="img" aria-label={label}>
          <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

export const Legend = ({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) => (
  <ul className="mb-2 flex flex-wrap gap-4 text-13 text-muted">
    {items.map((l) => (
      <li key={l.label} className="flex items-center gap-2">
        {l.dashed ? (
          <span aria-hidden className="w-4 border-t-2 border-dashed" style={{ borderColor: l.color }} />
        ) : (
          <span aria-hidden className="size-2 rounded-full" style={{ background: l.color }} />
        )}
        {l.label}
      </li>
    ))}
  </ul>
);
