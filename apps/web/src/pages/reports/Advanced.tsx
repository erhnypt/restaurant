import { addDays, type heatmapReportResponse, type MenuCategory, type PrimeCostReport, type Product, type productsReportResponse } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { CircleCheck, TriangleAlert } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ReferenceLine, Tooltip as ChartHover, XAxis, YAxis } from 'recharts';
import { Link } from 'react-router';
import type { z } from 'zod';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { cn } from '../../lib/cn';
import { formatDayMonth, formatMoney, formatNumber } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import {
  buttonStyles, Card, CardTitle, CHART_COLORS, chartAxis, chartGrid, ChartTooltip, Chip, EmptyState, ErrorState, RankRow, Skeleton, Tooltip,
} from '../../ui';
import { ChartCard, Legend } from './ChartCard';
import { dayLabel, money } from './format';

type Heatmap = z.infer<typeof heatmapReportResponse>;
type Products = z.infer<typeof productsReportResponse>;
const WEEKDAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
/** Prime cost için sektörde yaygın üst sınır (%65). */
const PRIME_TARGET_BP = 6500;
const pct = (bp: number) => `%${formatNumber(Math.round(bp / 10) / 10)}`;
const hourLabel = (h: number) => `${String(h).padStart(2, '0')}:00`;
/** En yüksek hücreye oranla dört yoğunluk kademesi. */
const TIERS = [
  { max: 0.15, label: 'Sakin', cls: 'bg-surface-2' },
  { max: 0.45, label: 'Normal', cls: 'tile-slate' },
  { max: 0.75, label: 'Yoğun', cls: 'tile-butter' },
  { max: Infinity, label: 'Dolu', cls: 'tile-peach' },
];

function HeatmapCard({ from, to }: { from: string; to: string }) {
  const { settings } = useSession();
  const q = useQuery({
    queryKey: qk.reports('heatmap', from, to),
    queryFn: () => api.get<Heatmap>('/reports/heatmap', { from, to }),
  });
  const cells = q.data?.cells ?? [];
  // İş günü sırası: gece yarısından sonraki saatler en sağda.
  const order = (h: number) => (h - settings.dayStartHour + 24) % 24;
  const present = cells.map((c) => order(c.hour));
  const hours = present.length
    ? Array.from({ length: Math.max(...present) - Math.min(...present) + 1 }, (_, i) => (Math.min(...present) + i + settings.dayStartHour) % 24)
    : [];
  const max = Math.max(1, ...cells.map((c) => c.total));
  const at = new Map(cells.map((c) => [`${c.weekday}-${c.hour}`, c]));
  const dayCount = WEEKDAYS.map(() => 0);
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const i = (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7;
    dayCount[i] = dayCount[i]! + 1;
  }
  const average = WEEKDAYS.map((_, i) => (dayCount[i] ? Math.round(cells.filter((c) => c.weekday === i).reduce((s, c) => s + c.total, 0) / dayCount[i]!) : 0));
  const peak = cells.reduce<Heatmap['cells'][number] | null>((best, c) => (!best || c.total > best.total ? c : best), null);
  const quiet = average.reduce((low, v, i) => (dayCount[i] && v < average[low]! ? i : low), 0);

  return (
    <Card>
      <CardTitle meta="ciro, adisyon kapanış saati">Yoğun saatler</CardTitle>
      {q.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : !cells.length ? (
        <EmptyState title="Bu aralıkta veri yok." />
      ) : (
        <>
          <div className="relative overflow-x-auto">
            <table className="w-full table-fixed border-separate border-spacing-1" style={{ minWidth: hours.length * 32 + 120 }} data-testid="heatmap">
              <caption className="sr-only">Gün ve saate göre ciro</caption>
              <thead>
                <tr className="text-xs text-muted">
                  <th scope="col" className="w-10"><span className="sr-only">Gün</span></th>
                  {hours.map((h) => <th key={h} scope="col" className="num font-semibold">{String(h).padStart(2, '0')}</th>)}
                  <th scope="col" className="w-20 text-right font-semibold">Günlük ort.</th>
                </tr>
              </thead>
              <tbody>
                {WEEKDAYS.map((d, weekday) => (
                  <tr key={d}>
                    <th scope="row" className="text-left text-13 font-semibold text-muted">{d}</th>
                    {hours.map((h) => {
                      const c = at.get(`${weekday}-${h}`);
                      const tier = TIERS.find((t) => (c?.total ?? 0) / max <= t.max)!;
                      const text = `${d} ${hourLabel(h)}: ${c ? `${formatMoney(c.total)}, ${c.checks} adisyon, ${tier.label.toLocaleLowerCase('tr-TR')}` : 'satış yok'}`;
                      return (
                        <td key={h} className="p-0">
                          <Tooltip content={text}>
                            <span tabIndex={c ? 0 : -1} className={cn('block h-[34px] rounded-[9px]', tier.cls)}>
                              <span className="sr-only">{text}</span>
                            </span>
                          </Tooltip>
                        </td>
                      );
                    })}
                    <td className="num text-right text-13 font-bold">{money(average[weekday]!)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-13 text-muted">
            {peak && (
              <p>En yoğun: <b className="num text-text">{WEEKDAYS[peak.weekday]} {hourLabel(peak.hour)}</b> · En sakin gün: <b className="text-text">{WEEKDAYS[quiet]}</b></p>
            )}
            <ul className="flex flex-wrap gap-3">
              {TIERS.map((t) => (
                <li key={t.label} className="flex items-center gap-1.5"><span aria-hidden className={cn('size-3.5 rounded-[4px] border border-line', t.cls)} />{t.label}</li>
              ))}
            </ul>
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
  const share = (cost: number, net: number) => (net > 0 ? Math.round((cost / net) * 1000) / 10 : null);
  const days = (r?.days ?? []).map((d) => ({
    date: d.date,
    prime: share(d.foodCost + d.laborCost, d.netRevenue),
    food: share(d.foodCost, d.netRevenue),
    labor: share(d.laborCost, d.netRevenue),
  }));
  const value = (v: number | null) => (v === null ? '—' : `%${formatNumber(v)}`);
  return (
    <ChartCard
      title="Prime cost"
      label="Günlük prime cost oranı"
      height={190}
      loading={q.isPending}
      error={q.error}
      onRetry={() => void q.refetch()}
      emptyText={(!r || r.netRevenue <= 0) && 'Bu aralıkta maliyet verisi yok.'}
      table={{ columns: ['Gün', 'Prime cost', 'Gıda', 'İşçilik'], rows: days.map((d) => [dayLabel(d.date), value(d.prime), value(d.food), value(d.labor)]) }}
      header={r && r.netRevenue > 0 && <Chip tone={ok ? 'ready' : 'late'} icon={ok ? CircleCheck : TriangleAlert}>{ok ? 'Hedefte' : 'Hedefin üstünde'}</Chip>}
      summary={r && r.netRevenue > 0 && (
        <>
          <p className="num text-3xl font-bold" data-testid="prime-cost">{pct(r.primeCostBp)}</p>
          <p className="num mb-2 text-13 text-muted">Gıda <b className="text-text">{pct(r.foodCostBp)}</b> + işçilik <b className="text-text">{pct(r.laborCostBp)}</b> · KDV hariç cironun payı</p>
          <Legend items={[
            { label: 'Prime cost', color: CHART_COLORS[0] }, { label: 'Gıda', color: CHART_COLORS[1] }, { label: 'İşçilik', color: CHART_COLORS[2] },
            { label: `Hedef en çok ${pct(PRIME_TARGET_BP)}`, color: 'var(--text)', dashed: true },
          ]} />
        </>
      )}
    >
      <LineChart data={days} margin={{ left: 0, right: 8, top: 4 }}>
        <CartesianGrid {...chartGrid} />
        <XAxis dataKey="date" {...chartAxis} minTickGap={24} tickFormatter={(d: string) => formatDayMonth(`${d}T12:00:00Z`)} />
        <YAxis width={44} {...chartAxis} tickFormatter={(v: number) => `%${formatNumber(v)}`} />
        <ChartHover content={<ChartTooltip format={(v) => `%${formatNumber(v)}`} labelFormat={(d) => dayLabel(String(d))} />} />
        <ReferenceLine y={PRIME_TARGET_BP / 100} stroke="var(--text)" strokeOpacity={0.6} strokeDasharray="5 5" ifOverflow="extendDomain" />
        <Line isAnimationActive={false} type="monotone" dataKey="prime" name="Prime cost" stroke={CHART_COLORS[0]} strokeWidth={2.5} dot={false} />
        <Line isAnimationActive={false} type="monotone" dataKey="food" name="Gıda" stroke={CHART_COLORS[1]} strokeWidth={2} dot={false} />
        <Line isAnimationActive={false} type="monotone" dataKey="labor" name="İşçilik" stroke={CHART_COLORS[2]} strokeWidth={2} dot={false} />
      </LineChart>
    </ChartCard>
  );
}

function ProductLists({ from, to }: { from: string; to: string }) {
  const { can } = useSession();
  const q = useQuery({
    queryKey: qk.reports('products', from, to),
    queryFn: () => api.get<Products>('/reports/products', { from, to }),
  });
  const menu = useQuery({ queryKey: qk.menu('products', { costly: false }), queryFn: () => api.get<{ data: Product[] }>('/menu/products'), enabled: can('menu.read') });
  const categories = useQuery({ queryKey: qk.menu('categories'), queryFn: () => api.get<{ data: MenuCategory[] }>('/menu/categories'), enabled: can('menu.read') });
  if (q.isPending) return <Skeleton className="h-64 w-full" />;
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={() => void q.refetch()} /></Card>;
  const rows = [...q.data.data].sort((a, b) => b.revenue - a.revenue);
  const least = [...rows].reverse().slice(0, Math.min(5, Math.max(0, rows.length - 5)));
  const gross = rows.reduce((sum, p) => sum + p.revenue, 0);
  const categoryName = new Map(categories.data?.data.map((c) => [c.id, c.name]));
  const categoryOf = new Map(menu.data?.data.map((p) => [p.id, categoryName.get(p.categoryId)]));
  const card = (title: string, list: typeof rows, tone: 'peach' | 'butter') => (
    <Card>
      <CardTitle action={can('menu.read') && <Link to="/menu" className={buttonStyles()}>Menü</Link>}>{title}</CardTitle>
      {list.length ? (
        <ol className="space-y-1">
          {list.map((p, i) => {
            const gross = p.margin + p.foodCost;
            const category = categoryOf.get(p.productId);
            return (
              <li key={p.productId}>
                <RankRow
                  rank={i + 1}
                  title={p.name}
                  value={money(p.revenue)}
                  amount={p.revenue}
                  max={rows[0]!.revenue}
                  tone={tone}
                  sub={`${formatNumber(p.qty)} adet${category ? ` · ${category}` : ''}${gross > 0 && p.foodCost ? ` · %${Math.round((p.margin / gross) * 100)} marj` : ''}`}
                />
              </li>
            );
          })}
        </ol>
      ) : (
        <EmptyState title={rows.length ? 'Karşılaştırma için yeterli ürün yok.' : 'Bu aralıkta satış yok.'} />
      )}
    </Card>
  );
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {card('En çok satanlar', rows.slice(0, 5), 'peach')}
      {card('En az satanlar', least, 'butter')}
      {q.data.discount > 0 && (
        <p className="text-13 text-muted lg:col-span-2">
          Ürün cirosu {money(gross)} · İndirim −{money(q.data.discount)} · <span className="font-semibold text-text">Net {money(gross - q.data.discount)}</span>
        </p>
      )}
    </div>
  );
}

export function Advanced({ from, to }: { from: string; to: string }) {
  return (
    <>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,753fr)_minmax(0,533fr)]">
        <HeatmapCard from={from} to={to} />
        <PrimeCost from={from} to={to} />
      </div>
      <ProductLists from={from} to={to} />
    </>
  );
}
