import { ChartColumn, Table2 } from 'lucide-react';
import { useState, type ReactElement, type ReactNode } from 'react';
import { ResponsiveContainer } from 'recharts';
import { Card, CircleButton, EmptyState, ErrorState, Skeleton } from './display';

/** Seri renkleri SABİT sırada kullanılır (renk-körlüğü için doğrulandı). 5. seri → "Diğer". */
export const CHART_COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)'] as const;
/** Karşılaştırma/önceki dönem: gri, bağlam rengi. */
export const CHART_CONTEXT = 'var(--chart-context)';

export const chartAxis = {
  stroke: 'var(--line)',
  tick: { fill: 'var(--muted)', fontSize: 13 },
  tickLine: false,
  axisLine: false,
} as const;
export const chartGrid = { stroke: 'var(--line)', strokeDasharray: '3 4', vertical: false } as const;

interface TooltipPayload { name?: string; value?: number | string; color?: string; dataKey?: string | number }
/** `<Tooltip content={<ChartTooltip format={formatMoney} />} />` */
export function ChartTooltip({ active, payload, label, format = String, labelFormat = String }: {
  active?: boolean; payload?: TooltipPayload[]; label?: unknown; format?: (v: number) => string; labelFormat?: (l: unknown) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-inner border border-line bg-surface px-3 py-2 text-13 text-text shadow-pop">
      <div className="font-bold">{labelFormat(label)}</div>
      {payload.map((p) => (
        <div key={String(p.dataKey)} className="flex items-center gap-2">
          <span aria-hidden className="size-2 rounded-full" style={{ background: p.color }} />
          <span className="text-muted">{p.name}</span>
          <span className="num ml-auto pl-3 font-semibold">{format(Number(p.value))}</span>
        </div>
      ))}
    </div>
  );
}

export interface ChartTable { columns: string[]; rows: ReactNode[][] }

interface ChartFrameProps {
  title: string;
  /** Birim, ör. "₺" veya "fiş"; başlığın yanında yazılır. */
  unit?: string;
  height?: number;
  /** İki ve daha çok seride zorunlu. */
  legend?: { label: string; color: string; dashed?: boolean }[];
  /** Verilirse "Tablo" görünümü düğmesi çıkar (erişilebilirlik). */
  table?: ChartTable;
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  isEmpty?: boolean;
  emptyText?: string;
  action?: ReactNode;
  /** Tek bir Recharts grafiği (<LineChart>, <BarChart> ...). */
  children: ReactElement;
}

export function ChartFrame({ title, unit, height = 260, legend, table, loading, error, onRetry, isEmpty, emptyText = 'Bu aralıkta veri yok.', action, children }: ChartFrameProps) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Card>
      <header className="mb-3 flex min-h-10 flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">
          {title}
          {unit && <span className="ml-1 text-13 font-medium text-muted">({unit})</span>}
        </h2>
        <div className="flex items-center gap-2">
          {action}
          {table && !isEmpty && (
            <CircleButton label="Tablo görünümü" aria-pressed={asTable} onClick={() => setAsTable((v) => !v)} className="aria-pressed:bg-surface-3">
              {asTable ? <ChartColumn aria-hidden className="size-4.5" /> : <Table2 aria-hidden className="size-4.5" />}
            </CircleButton>
          )}
        </div>
      </header>
      {legend && !isEmpty && !asTable && (
        <ul className="mb-2 flex flex-wrap gap-4 text-13 text-muted">
          {legend.map((l) => (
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
      )}
      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : error ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : isEmpty ? (
        <EmptyState icon={ChartColumn} title={emptyText} />
      ) : asTable && table ? (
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
        <div style={{ height }} role="img" aria-label={title}>
          <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}
