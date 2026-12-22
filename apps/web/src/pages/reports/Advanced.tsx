import type { heatmapReportResponse, PrimeCostReport, productsReportResponse } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { CircleCheck, TriangleAlert } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Tooltip as ChartHover, XAxis, YAxis } from 'recharts';
import type { z } from 'zod';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { formatDayMonth, formatMoney, formatNumber } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import {
  Card, CardTitle, CHART_COLORS, chartAxis, chartGrid, ChartFrame, ChartTooltip, Chip, EmptyState, ErrorState, Skeleton,
  Table, Tooltip,
} from '../../ui';
import { dayLabel } from './format';

type Heatmap = z.infer<typeof heatmapReportResponse>;
type Products = z.infer<typeof productsReportResponse>;
const WEEKDAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
/** Prime cost için sektörde yaygın üst sınır (%65). */
const PRIME_TARGET_BP = 6500;
const pct = (bp: number) => `%${formatNumber(Math.round(bp / 10) / 10)}`;
const compactFormat = new Intl.NumberFormat('tr-TR', { notation: 'compact', maximumFractionDigits: 1 });
const hourLabel = (h: number) => `${String(h).padStart(2, '0')}:00`;

function HeatmapCard({ from, to }: { from: string; to: string }) {
  const { settings } = useSession();
  const q = useQuery({
    queryKey: qk.reports('heatmap', from, to),
    queryFn: () => api.get<Heatmap>('/reports/heatmap', { from, to }),
  });
  const cells = q.data?.cells ?? [];
  // İş günü sırası: gece yarısından sonraki saatler en altta.
  const order = (h: number) => (h - settings.dayStartHour + 24) % 24;
  const present = cells.map((c) => order(c.hour));
  const hours = present.length
    ? Array.from({ length: Math.max(...present) - Math.min(...present) + 1 }, (_, i) => (Math.min(...present) + i + settings.dayStartHour) % 24)
    : [];
  const max = Math.max(1, ...cells.map((c) => c.total));
  const at = new Map(cells.map((c) => [`${c.weekday}-${c.hour}`, c]));
  const shade = (share: number) => `color-mix(in srgb, var(--chart-1) ${Math.round(share * 100)}%, var(--surface))`;

  return (
    <Card>
      <CardTitle>Yoğun saatler <span className="font-sans text-13 font-medium text-muted">(₺, adisyon kapanış saati)</span></CardTitle>
      {q.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : !cells.length ? (
        <EmptyState title="Bu aralıkta veri yok." />
      ) : (
        <>
          <table className="w-full table-fixed border-separate border-spacing-0.5" data-testid="heatmap">
            <caption className="sr-only">Gün ve saate göre ciro</caption>
            <thead>
              <tr className="text-13 text-muted">
                <th scope="col" className="w-12 text-left font-semibold">Saat</th>
                {WEEKDAYS.map((d) => <th key={d} scope="col" className="font-semibold">{d}</th>)}
              </tr>
            </thead>
            <tbody>
              {hours.map((h) => (
                <tr key={h}>
                  <th scope="row" className="num text-left text-xs font-medium text-muted">{hourLabel(h)}</th>
                  {WEEKDAYS.map((d, weekday) => {
                    const c = at.get(`${weekday}-${h}`);
                    const text = `${d} ${hourLabel(h)}: ${c ? `${formatMoney(c.total)}, ${c.checks} adisyon` : 'satış yok'}`;
                    return (
                      <td key={d} className="p-0">
                        <Tooltip content={text}>
                          <span
                            tabIndex={c ? 0 : -1}
                            className="block h-6 rounded-sm border border-line"
                            style={{ background: c ? shade(0.12 + 0.88 * (c.total / max)) : undefined }}
                          >
                            <span className="sr-only">{text}</span>
                          </span>
                        </Tooltip>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-2 flex items-center gap-2 text-13 text-muted">
            <span>Az</span>
            {[0.12, 0.34, 0.56, 0.78, 1].map((s) => <span key={s} aria-hidden className="h-3 w-6 rounded-sm" style={{ background: shade(s) }} />)}
            <span className="num">Çok (en yüksek {formatMoney(max)})</span>
          </div>
        </>
      )}
    </Card>
  );
}

function PrimeCost({ from, to }: { from: string; to: string }) {
  const q = useQuery({
    queryKey: qk.reports('prime-cost', from, to),
    queryFn: () => api.get<PrimeCostReport>('/reports/prime-cost', { from, to }),
  });
  const r = q.data;
  const ok = !!r && r.primeCostBp <= PRIME_TARGET_BP;
  return (
    <div className="space-y-4">
      {r && r.netRevenue > 0 && (
        <Card>
          <CardTitle action={<Chip tone={ok ? 'ready' : 'late'} icon={ok ? CircleCheck : TriangleAlert}>{ok ? 'Hedefte' : 'Hedefin üstünde'}</Chip>}>Prime cost (gıda + işçilik)</CardTitle>
          <p className="num font-display text-3xl font-bold" data-testid="prime-cost">{pct(r.primeCostBp)}</p>
          <p className="text-13 text-muted">KDV hariç cironun payı · hedef en çok {pct(PRIME_TARGET_BP)}</p>
          <div className="relative mt-3 h-3 rounded-full bg-surface-2" role="meter" aria-label="Prime cost oranı" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, r.primeCostBp / 100)}>
            <div className="h-full rounded-full" style={{ width: `${Math.min(100, r.primeCostBp / 100)}%`, background: ok ? 'var(--status-ready)' : 'var(--status-late)' }} />
            <span aria-hidden className="absolute -top-1 h-5 w-0.5 bg-text" style={{ left: `${PRIME_TARGET_BP / 100}%` }} />
          </div>
          <dl className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div><dt className="text-13 text-muted">Net ciro</dt><dd className="num font-bold">{formatMoney(r.netRevenue)}</dd></div>
            <div><dt className="text-13 text-muted">Gıda maliyeti</dt><dd className="num font-bold">{formatMoney(r.foodCost)} · {pct(r.foodCostBp)}</dd></div>
            <div><dt className="text-13 text-muted">İşçilik</dt><dd className="num font-bold">{formatMoney(r.laborCost)} · {pct(r.laborCostBp)}</dd></div>
          </dl>
        </Card>
      )}
      <ChartFrame
        title="Günlük gıda ve işçilik maliyeti"
        unit="₺"
        loading={q.isPending}
        error={q.error}
        onRetry={() => void q.refetch()}
        isEmpty={!r || (!r.foodCost && !r.laborCost)}
        emptyText="Bu aralıkta maliyet verisi yok."
        legend={[{ label: 'Gıda', color: CHART_COLORS[0] }, { label: 'İşçilik', color: CHART_COLORS[1] }]}
        table={{ columns: ['Gün', 'Net ciro', 'Gıda', 'İşçilik'], rows: (r?.days ?? []).map((d) => [dayLabel(d.date), formatMoney(d.netRevenue), formatMoney(d.foodCost), formatMoney(d.laborCost)]) }}
      >
        <BarChart data={r?.days ?? []} margin={{ left: 0, right: 8 }}>
          <CartesianGrid {...chartGrid} />
          <XAxis dataKey="date" {...chartAxis} minTickGap={24} tickFormatter={(d: string) => formatDayMonth(`${d}T12:00:00Z`)} />
          <YAxis width={52} {...chartAxis} tickFormatter={(v: number) => compactFormat.format(v / 100)} />
          <ChartHover cursor={{ fill: 'var(--surface-2)' }} content={<ChartTooltip format={formatMoney} labelFormat={(d) => dayLabel(String(d))} />} />
          <Bar isAnimationActive={false} dataKey="foodCost" name="Gıda" stackId="cost" fill={CHART_COLORS[0]} stroke="var(--surface)" maxBarSize={28} />
          <Bar isAnimationActive={false} dataKey="laborCost" name="İşçilik" stackId="cost" fill={CHART_COLORS[1]} stroke="var(--surface)" radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ChartFrame>
    </div>
  );
}

function ProductLists({ from, to }: { from: string; to: string }) {
  const q = useQuery({
    queryKey: qk.reports('products', from, to),
    queryFn: () => api.get<Products>('/reports/products', { from, to }),
  });
  if (q.isPending) return <Skeleton className="h-64 w-full" />;
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={() => void q.refetch()} /></Card>;
  const rows = [...q.data.data].sort((a, b) => b.qty - a.qty);
  const least = [...rows].reverse().slice(0, Math.min(5, Math.max(0, rows.length - 5)));
  const table = (caption: string, list: typeof rows) => (
    <Card>
      <CardTitle>{caption}</CardTitle>
      {list.length ? (
        <Table
          caption={caption}
          rows={list}
          rowKey={(p) => p.productId}
          columns={[
            { header: 'Ürün', primary: true, cell: (p) => p.name },
            { header: 'Adet', align: 'right', cell: (p) => formatNumber(p.qty) },
            { header: 'Ciro', align: 'right', cell: (p) => formatMoney(p.revenue) },
            { header: 'Brüt kâr', align: 'right', cell: (p) => formatMoney(p.margin) },
          ]}
        />
      ) : (
        <EmptyState title={rows.length ? 'Karşılaştırma için yeterli ürün yok.' : 'Bu aralıkta satış yok.'} />
      )}
    </Card>
  );
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {table('En çok satanlar', rows.slice(0, 10))}
      {table('En az satanlar', least)}
    </div>
  );
}

export function Advanced({ from, to }: { from: string; to: string }) {
  return (
    <>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <HeatmapCard from={from} to={to} />
        <PrimeCost from={from} to={to} />
      </div>
      <ProductLists from={from} to={to} />
    </>
  );
}
