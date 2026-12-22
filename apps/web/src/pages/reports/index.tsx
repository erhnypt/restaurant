import { addDays, businessDate, type channelsReportResponse, type SalesReport } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Bar, BarChart, CartesianGrid, ComposedChart, Line, Tooltip, XAxis, YAxis } from 'recharts';
import type { z } from 'zod';
import { UpgradeScreen } from '../../app/gates';
import { useSession } from '../../app/session';
import { api, download } from '../../lib/api';
import { formatDayMonth, formatMoney, formatNumber } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import {
  Button, Card, CHART_COLORS, CHART_CONTEXT, chartAxis, chartGrid, ChartFrame, ChartTooltip, ErrorState, PageSkeleton,
  SegmentedControl, StatTile,
} from '../../ui';
import { Advanced } from './Advanced';
import { CHANNEL_LABELS, dayLabel, money } from './format';

type Channels = z.infer<typeof channelsReportResponse>;
const RANGES = ['7', '30', '90'];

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
  const csv = useApiMutation({
    mutationFn: () => download('/exports/sales.csv', `satislar_${from}_${to}.csv`, { from, to }),
    successMessage: 'CSV indirildi.',
  });

  const s = sales.data;
  const change = s && s.previous.total ? Math.round(((s.total - s.previous.total) / s.previous.total) * 1000) / 10 : null;
  const days = s?.days.map((d, i) => ({ date: d.date, total: d.total, checks: d.checks, previous: previous.data?.days[i]?.total ?? 0 })) ?? [];
  const channelData = channels.data?.data.map((c) => ({ ...c, name: CHANNEL_LABELS[c.channel] })) ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl
          label="Rapor aralığı"
          value={range}
          onValueChange={(v) => setParams({ gun: v }, { replace: true })}
          options={RANGES.map((r) => ({ value: r, label: `${r} gün` }))}
        />
        <p className="num text-muted" data-testid="report-range">{dayLabel(from)} – {dayLabel(to)}</p>
        {can('exports.read') && (
          <Button className="ml-auto" icon={<Download className="size-4" />} loading={csv.isPending} onClick={() => csv.mutate()}>CSV indir</Button>
        )}
      </div>

      {sales.isPending ? (
        <PageSkeleton />
      ) : sales.isError ? (
        <Card><ErrorState error={sales.error} onRetry={() => void sales.refetch()} /></Card>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6 max-sm:[&>*:first-child]:col-span-2">
          <StatTile label="Ciro" value={money(s!.total)} hint={change === null ? 'Önceki dönemde ciro yok' : `Önceki döneme göre ${change > 0 ? '+' : ''}${formatNumber(change)}%`} />
          <StatTile label="Günlük ortalama" value={money(Math.round(s!.total / n))} hint={`${n} gün`} />
          <StatTile label="Adisyon" value={formatNumber(s!.checks)} hint={`Önceki: ${formatNumber(s!.previous.checks)}`} />
          <StatTile label="Kuver" value={formatNumber(s!.covers)} hint={`Önceki: ${formatNumber(s!.previous.covers)}`} />
          <StatTile label="Kişi başı" value={formatMoney(s!.avgPerCover)} hint="Salon adisyonları" />
          <StatTile label="En iyi gün" value={s!.bestDay ? dayLabel(s!.bestDay.date) : '—'} hint={s!.bestDay ? formatMoney(s!.bestDay.total) : 'Satış yok'} />
        </div>
      )}

      <ChartFrame
        title="Günlük ciro"
        unit="₺"
        loading={sales.isPending}
        error={sales.error}
        onRetry={() => void sales.refetch()}
        isEmpty={!s?.total && !s?.previous.total}
        emptyText="Bu aralıkta kapanmış adisyon yok."
        legend={[{ label: 'Bu dönem', color: CHART_COLORS[0] }, { label: 'Önceki dönem', color: CHART_CONTEXT }]}
        table={{ columns: ['Gün', 'Ciro', 'Önceki dönem', 'Adisyon'], rows: days.map((d) => [dayLabel(d.date), formatMoney(d.total), formatMoney(d.previous), d.checks]) }}
      >
        <ComposedChart data={days} margin={{ left: 0, right: 8 }}>
          <CartesianGrid {...chartGrid} />
          <XAxis dataKey="date" {...chartAxis} minTickGap={24} tickFormatter={(d: string) => formatDayMonth(`${d}T12:00:00Z`)} />
          <YAxis width={52} {...chartAxis} tickFormatter={(v: number) => compact(v)} />
          <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={<ChartTooltip format={formatMoney} labelFormat={(d) => dayLabel(String(d))} />} />
          <Bar isAnimationActive={false} dataKey="total" name="Bu dönem" fill={CHART_COLORS[0]} radius={[4, 4, 0, 0]} maxBarSize={28} />
          <Line isAnimationActive={false} dataKey="previous" name="Önceki dönem" stroke={CHART_CONTEXT} strokeWidth={2} dot={false} />
        </ComposedChart>
      </ChartFrame>

      <ChartFrame
        title="Kanal dağılımı"
        unit="₺"
        height={180}
        loading={channels.isPending}
        error={channels.error}
        onRetry={() => void channels.refetch()}
        isEmpty={!channelData.some((c) => c.total > 0)}
        table={{ columns: ['Kanal', 'Ciro', 'Adisyon'], rows: channelData.map((c) => [c.name, formatMoney(c.total), c.checks]) }}
      >
        <BarChart data={channelData} layout="vertical" margin={{ left: 8, right: 16 }}>
          <CartesianGrid {...chartGrid} vertical horizontal={false} />
          <XAxis type="number" {...chartAxis} tickFormatter={(v: number) => compact(v)} />
          <YAxis type="category" dataKey="name" width={96} {...chartAxis} />
          <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={<ChartTooltip format={formatMoney} />} />
          <Bar isAnimationActive={false} dataKey="total" name="Ciro" fill={CHART_COLORS[0]} radius={[0, 4, 4, 0]} maxBarSize={24} />
        </BarChart>
      </ChartFrame>

      {hasFeature('reports_advanced') ? <Advanced from={from} to={to} /> : <Card><UpgradeScreen feature="reports_advanced" /></Card>}
    </div>
  );
}

const compactFormat = new Intl.NumberFormat('tr-TR', { notation: 'compact', maximumFractionDigits: 1 });
const compact = (kurus: number) => compactFormat.format(kurus / 100);
