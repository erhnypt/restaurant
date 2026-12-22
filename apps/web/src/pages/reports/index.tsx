import { addDays, businessDate, type Channel, type channelsReportResponse, type SalesReport } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Banknote, Download, ReceiptText, ShoppingBag, Truck, Users, UtensilsCrossed } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Area, AreaChart, CartesianGrid, Line, Tooltip, XAxis, YAxis } from 'recharts';
import type { z } from 'zod';
import { UpgradeScreen } from '../../app/gates';
import { useSession } from '../../app/session';
import { PageActions, PageStats } from '../../app/shell/PageHead';
import { api, download } from '../../lib/api';
import { cn } from '../../lib/cn';
import { formatDayMonth, formatMoney, formatNumber } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import {
  Button, Card, CardTitle, CHART_COLORS, CHART_CONTEXT, chartAxis, chartGrid, ChartTooltip, Donut, EmptyState, ErrorState, HeadStat,
  InnerPanel, ProgressBar, SegmentedControl, Skeleton,
} from '../../ui';
import { Customers } from './Customers';
import { Advanced } from './Advanced';
import { ChartCard, Legend } from './ChartCard';
import { changeOf, CHANNEL_LABELS, compact, dayLabel, money } from './format';

type Channels = z.infer<typeof channelsReportResponse>;
const RANGES = ['7', '30', '90'];
const CHANNELS: Record<Channel, { icon: typeof Truck; tile: string; tone: 'peach' | 'butter' | 'mint' }> = {
  dine_in: { icon: UtensilsCrossed, tile: 'tile-peach', tone: 'peach' },
  takeaway: { icon: ShoppingBag, tile: 'tile-butter', tone: 'butter' },
  delivery: { icon: Truck, tile: 'tile-mint', tone: 'mint' },
};
const signed = (n: number) => `${n > 0 ? '▲' : n < 0 ? '▼' : ''} %${formatNumber(Math.abs(n))}`;

function ChannelCard({ channels, previous, range }: { channels: { data?: Channels; isPending: boolean; error: unknown; refetch: () => unknown }; previous?: Channels; range: string }) {
  const list = channels.data?.data ?? [];
  const total = list.reduce((s, c) => s + c.total, 0);
  const prevTotal = previous?.data.reduce((s, c) => s + c.total, 0) ?? 0;
  const order: Channel[] = ['dine_in', 'takeaway', 'delivery'];
  const rows = order.map((channel, i) => {
    const value = list.find((c) => c.channel === channel)?.total ?? 0;
    const share = total ? Math.round((value / total) * 1000) / 10 : 0;
    const before = prevTotal ? ((previous!.data.find((c) => c.channel === channel)?.total ?? 0) / prevTotal) * 100 : null;
    return { channel, value, share, color: CHART_COLORS[i]!, diff: before === null ? null : Math.round((share - before) * 10) / 10 };
  });
  return (
    <Card>
      <CardTitle meta={total ? <span className="num">{range} günde ₺{compact(total)}</span> : undefined}>Kanal dağılımı</CardTitle>
      {channels.isPending ? (
        <Skeleton className="h-60" />
      ) : channels.error ? (
        <ErrorState error={channels.error} onRetry={() => void channels.refetch()} />
      ) : !total ? (
        <EmptyState title="Bu aralıkta satış yok." />
      ) : (
        <>
          <Donut
            className="mx-auto mb-5"
            label={`Kanal dağılımı: ${rows.map((r) => `${CHANNEL_LABELS[r.channel]} %${formatNumber(r.share)}`).join(', ')}`}
            segments={rows.map((r) => ({ value: r.value, color: r.color, label: CHANNEL_LABELS[r.channel] }))}
            center={<span className="text-xl">₺{compact(total)}</span>}
            caption="ciro"
          />
          <ul className="space-y-3">
            {rows.map((r) => {
              const meta = CHANNELS[r.channel];
              return (
                <li key={r.channel} className="flex items-center gap-3">
                  <span aria-hidden className={cn('grid size-9 shrink-0 place-items-center rounded-[10px]', meta.tile)}><meta.icon className="size-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="flex justify-between gap-2"><span className="font-semibold">{CHANNEL_LABELS[r.channel]}</span><span className="num font-bold">{money(r.value)}</span></p>
                    <ProgressBar className="my-1" value={r.value} max={total} tone={meta.tone} label={`${CHANNEL_LABELS[r.channel]} payı`} />
                    <p className="num text-13 text-muted">
                      %{formatNumber(r.share)} pay{r.diff !== null && ` · ${r.diff > 0 ? '+' : r.diff < 0 ? '−' : ''}${formatNumber(Math.abs(r.diff))} puan`}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Card>
  );
}

export default function ReportsPage() {
  const { settings, tenant, can, hasFeature } = useSession();
  const [params, setParams] = useSearchParams();
  const range = RANGES.includes(params.get('gun') ?? '') ? params.get('gun')! : '30';
  const n = Number(range);
  const [today] = useState(() => businessDate(new Date(), settings.dayStartHour, tenant.timezone));
  const from = addDays(today, -(n - 1));
  const to = today;
  const prevFrom = addDays(from, -n);
  const prevTo = addDays(from, -1);

  const sales = useQuery({
    queryKey: qk.reports('sales', from, to),
    queryFn: () => api.get<SalesReport>('/reports/sales', { from, to }),
  });
  const previous = useQuery({
    queryKey: qk.reports('sales', prevFrom, prevTo),
    queryFn: () => api.get<SalesReport>('/reports/sales', { from: prevFrom, to: prevTo }),
  });
  const channels = useQuery({
    queryKey: qk.reports('channels', from, to),
    queryFn: () => api.get<Channels>('/reports/channels', { from, to }),
  });
  const prevChannels = useQuery({
    queryKey: qk.reports('channels', prevFrom, prevTo),
    queryFn: () => api.get<Channels>('/reports/channels', { from: prevFrom, to: prevTo }),
  });
  const csv = useApiMutation({
    mutationFn: () => download('/exports/sales.csv', `satislar_${from}_${to}.csv`, { from, to }),
    successMessage: 'CSV indirildi.',
  });

  const s = sales.data;
  const change = s ? changeOf(s.total, s.previous.total) : null;
  const days = s?.days.map((d, i) => ({ date: d.date, total: d.total, checks: d.checks, previous: previous.data?.days[i]?.total ?? 0 })) ?? [];
  const changeText = change === null ? 'Önceki dönemde ciro yok' : `${signed(change)} · önceki ${n} güne göre`;

  return (
    <div className="space-y-4">
      <PageStats>
        <HeadStat
          icon={Banknote}
          value={<span title={s ? formatMoney(s.total) : undefined}>{s ? money(s.total) : '—'}</span>}
          label={`Ciro, son ${n} gün`}
          badge={change === null ? undefined : signed(change)}
          badgeTone={change !== null && change < 0 ? 'preparing' : 'ready'}
        />
        <HeadStat icon={Users} value={s ? formatNumber(s.covers) : '—'} label="Misafir (kapanan adisyonlar)" />
        <HeadStat icon={ReceiptText} value={s ? <span title={formatMoney(s.avgPerCover)}>{money(s.avgPerCover)}</span> : '—'} label="Kişi başı (salon)" />
      </PageStats>
      <PageActions>
        <SegmentedControl
          label="Rapor aralığı"
          value={range}
          onValueChange={(v) => setParams({ gun: v }, { replace: true })}
          options={RANGES.map((r) => ({ value: r, label: `${r} gün` }))}
        />
      </PageActions>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,863fr)_minmax(0,423fr)]">
        <ChartCard
          title="Günlük ciro"
          unit="₺"
          label="Günlük ciro"
          loading={sales.isPending}
          error={sales.error}
          onRetry={() => void sales.refetch()}
          emptyText={!s?.total && !s?.previous.total && 'Bu aralıkta kapanmış adisyon yok.'}
          table={{ columns: ['Gün', 'Ciro', 'Önceki dönem', 'Adisyon'], rows: days.map((d) => [dayLabel(d.date), formatMoney(d.total), formatMoney(d.previous), d.checks]) }}
          header={
            <>
              <p className="num text-sm text-muted" data-testid="report-range">{dayLabel(from)} – {dayLabel(to)}</p>
              {can('exports.read') && (
                <Button icon={<Download className="size-4" />} loading={csv.isPending} onClick={() => csv.mutate()}>CSV indir</Button>
              )}
            </>
          }
          summary={s && (
            <>
              <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="num text-[2.125rem] leading-10 font-bold sm:text-4xl" title={formatMoney(s.total)}>{money(s.total)}</p>
                  <p className={cn('text-13 font-bold', change !== null && change < 0 ? 'text-status-preparing' : 'text-status-ready')}>{changeText}</p>
                </div>
                <div className="grid grid-cols-3 gap-2.5 max-sm:w-full max-sm:grid-cols-2 max-sm:[&>*:first-child]:col-span-2">
                  <InnerPanel>
                    <p className="text-13 text-muted">En iyi gün</p>
                    <p className="num font-bold [overflow-wrap:anywhere]">{s.bestDay ? formatMoney(s.bestDay.total) : '—'}</p>
                    <p className="text-13 text-muted">{s.bestDay ? dayLabel(s.bestDay.date) : 'Satış yok'}</p>
                  </InnerPanel>
                  <InnerPanel>
                    <p className="text-13 text-muted">Günlük ort.</p>
                    <p className="num font-bold">{money(Math.round(s.total / n))}</p>
                    <p className="text-13 text-muted">{n} gün</p>
                  </InnerPanel>
                  <InnerPanel>
                    <p className="text-13 text-muted">Adisyon</p>
                    <p className="num font-bold">{formatNumber(s.checks)}</p>
                    <p className="num text-13 text-muted">günde {formatNumber(Math.round(s.checks / n))}</p>
                  </InnerPanel>
                </div>
              </div>
              <Legend items={[{ label: 'Bu dönem', color: CHART_COLORS[0] }, { label: 'Önceki dönem', color: CHART_CONTEXT, dashed: true }]} />
            </>
          )}
        >
          <AreaChart data={days} margin={{ left: 0, right: 8, top: 4 }}>
            <defs>
              <linearGradient id="revenue-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={CHART_COLORS[0]} stopOpacity={0.28} />
                <stop offset="100%" stopColor={CHART_COLORS[0]} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid {...chartGrid} />
            <XAxis dataKey="date" {...chartAxis} minTickGap={24} tickFormatter={(d: string) => formatDayMonth(`${d}T12:00:00Z`)} />
            <YAxis width={52} {...chartAxis} tickFormatter={(v: number) => compact(v)} />
            <Tooltip content={<ChartTooltip format={formatMoney} labelFormat={(d) => dayLabel(String(d))} />} />
            <Area isAnimationActive={false} type="monotone" dataKey="total" name="Bu dönem" stroke={CHART_COLORS[0]} strokeWidth={2.5} fill="url(#revenue-fill)" />
            <Line isAnimationActive={false} type="monotone" dataKey="previous" name="Önceki dönem" stroke={CHART_CONTEXT} strokeWidth={2} strokeDasharray="5 5" dot={false} />
          </AreaChart>
        </ChartCard>
        <ChannelCard channels={channels} previous={prevChannels.data} range={range} />
      </div>

      <Customers from={from} to={to} />

      {hasFeature('reports_advanced') ? <Advanced from={from} to={to} /> : <Card><UpgradeScreen feature="reports_advanced" /></Card>}
    </div>
  );
}
