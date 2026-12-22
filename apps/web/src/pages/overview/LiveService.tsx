import type { Overview } from '@sofra/shared';
import { ArrowUpRight, ChartColumn, Table2 } from 'lucide-react';
import { useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useSession } from '../../app/session';
import { formatMoney, formatNumber } from '../../lib/format';
import {
  Card, CardTitle, CHART_COLORS, CHART_CONTEXT, chartAxis, chartGrid, ChartTooltip, CircleButton, CircleLink, EmptyState, SegmentedControl,
} from '../../ui';

export const money = (v: number) => formatMoney(v).replace(/,00$/, '');
/** Eksen etiketi: "₺5,5 bin". */
const axisMoney = (kurus: number) => (kurus >= 100_000 ? `₺${formatNumber(Math.round(kurus / 10_000) / 10)} bin` : `₺${formatNumber(Math.round(kurus / 100))}`);

export function delta(now: number, before: number): { text: string; up: boolean } | null {
  if (!before) return null;
  const pct = Math.round(((now - before) / before) * 100);
  return { text: `${pct >= 0 ? '▲' : '▼'} %${Math.abs(pct)}`, up: pct >= 0 };
}

/** Günün saatlik cirosu / fiş sayısı, geçen haftanın aynı günüyle. */
export function LiveService({ data }: { data: Overview }) {
  const { can } = useSession();
  const [metric, setMetric] = useState<'revenue' | 'tickets'>('revenue');
  const [asTable, setAsTable] = useState(false);
  const isMoney = metric === 'revenue';
  const format = isMoney ? money : formatNumber;
  const rows = data.hourly.map((h) => ({
    hour: `${String(h.hour).padStart(2, '0')}:00`,
    today: isMoney ? h.revenue : h.tickets,
    before: isMoney ? h.lastWeekRevenue : h.lastWeekTickets,
  }));
  const tickets = data.hourly.reduce((s, h) => s + h.tickets, 0);
  const change = isMoney ? delta(data.revenue, data.revenueLastWeek) : null;
  return (
    <Card aria-label="Canlı servis" className="flex flex-col xl:h-[408px]">
      <CardTitle
        action={
          <>
            <SegmentedControl label="Ölçü" value={metric} onValueChange={(v) => setMetric(v as typeof metric)} options={[{ value: 'revenue', label: 'Ciro' }, { value: 'tickets', label: 'Fiş' }]} />
            <CircleButton label="Tablo görünümü" aria-pressed={asTable} onClick={() => setAsTable(!asTable)} className="aria-pressed:bg-surface-3">
              {asTable ? <ChartColumn aria-hidden className="size-4.5" /> : <Table2 aria-hidden className="size-4.5" />}
            </CircleButton>
            {can('reports.read') && <CircleLink to="/raporlar" label="Raporları aç"><ArrowUpRight aria-hidden className="size-4.5" /></CircleLink>}
          </>
        }
      >
        Canlı servis
      </CardTitle>
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className="num text-[2.125rem] leading-[3rem] font-bold sm:text-4xl" title={isMoney ? formatMoney(data.revenue) : undefined}>{isMoney ? money(data.revenue) : formatNumber(tickets)}</span>
        <span className="text-sm text-muted">
          {isMoney ? 'bugün' : 'fiş, bugün'}
          {change && <> · <span className={change.up ? 'font-bold text-status-ready' : 'font-bold text-status-preparing'}>{change.text}</span></>}
          {isMoney && data.openTotal > 0 && <> · {money(data.openTotal)} açık</>}
        </span>
      </p>
      <ul className="mt-1.5 mb-2 flex gap-4 text-13 text-muted">
        <li className="flex items-center gap-2"><span aria-hidden className="size-2 rounded-full" style={{ background: CHART_COLORS[0] }} />Bugün</li>
        <li className="flex items-center gap-2"><span aria-hidden className="w-4 border-t-2 border-dashed" style={{ borderColor: CHART_CONTEXT }} />Geçen hafta</li>
      </ul>
      {!rows.length ? <EmptyState icon={ChartColumn} title="Bugün henüz hareket yok." className="py-4" /> : asTable ? (
        <div className="h-52 overflow-auto xl:h-auto xl:min-h-0 xl:flex-1">
          <table className="w-full text-left">
            <caption className="sr-only">Saatlik servis</caption>
            <thead><tr className="border-b border-line text-13 text-muted">{['Saat', 'Bugün', 'Geçen hafta'].map((c) => <th key={c} scope="col" className="py-2 font-semibold">{c}</th>)}</tr></thead>
            <tbody>{rows.map((r) => <tr key={r.hour} className="border-b border-line"><td className="num py-1.5">{r.hour}</td><td className="num">{format(r.today)}</td><td className="num">{format(r.before)}</td></tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div className="h-52 xl:h-auto xl:min-h-0 xl:flex-1" role="img" aria-label="Saatlik servis grafiği">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={rows} margin={{ top: 6, right: 10, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="live-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="var(--chart-1)" stopOpacity={0.28} />
                  <stop offset="1" stopColor="var(--chart-1)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid {...chartGrid} />
              <XAxis dataKey="hour" {...chartAxis} minTickGap={24} />
              <YAxis {...chartAxis} width={60} domain={[0, (max: number) => Math.max(max, isMoney ? 10_000 : 4)]} tickCount={3} allowDecimals={false} tickFormatter={(v: number) => (isMoney ? axisMoney(v) : String(v))} />
              <Tooltip content={<ChartTooltip format={format} />} />
              <Area isAnimationActive={false} type="monotone" dataKey="before" name="Geçen hafta" stroke={CHART_CONTEXT} strokeWidth={2} strokeDasharray="5 5" fill="none" />
              <Area isAnimationActive={false} type="monotone" dataKey="today" name="Bugün" stroke="var(--chart-1)" strokeWidth={2.5} fill="url(#live-fill)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}
