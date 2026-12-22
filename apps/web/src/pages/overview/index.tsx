import type { Activity, FloorResponse, OrderBoardResponse, Overview } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Banknote, CalendarDays, CircleCheck, Receipt, UserRound, UsersRound } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';
import { useSession } from '../../app/session';
import { ORDER_META, StatusChip } from '../../features/order-entry/labels';
import { actionLabel } from '../../lib/actions';
import { api } from '../../lib/api';
import { formatDateTime, formatDuration, formatMoney, formatNumber } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import {
  Button, buttonStyles, Card, CardTitle, CHART_COLORS, CHART_CONTEXT, chartAxis, chartGrid, ChartFrame, ChartTooltip,
  ErrorState, PageSkeleton, SegmentedControl, StatTile, Timer,
} from '../../ui';
import { NEXT, ticketPlace } from '../kitchen/Ticket';
import { boardKey, useStatus } from '../kitchen/useStatus';
import { ReservationCard } from '../reservations/ReservationCard';

const More = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link to={to} className="inline-flex min-h-11 items-center gap-1 text-13 font-semibold text-muted hover:text-text">
    {children}<ArrowRight aria-hidden className="size-4" />
  </Link>
);

function change(now: number, before: number): string {
  if (!before) return 'Geçen hafta aynı gün: veri yok';
  const pct = Math.round(((now - before) / before) * 100);
  return `Geçen haftaya göre ${pct >= 0 ? '▲ %' : '▼ %'}${Math.abs(pct)}`;
}

/** Dar ekranda tutar kesilmesin. */

export default function OverviewPage() {
  const overview = useQuery({ queryKey: qk.overview(), queryFn: () => api.get<Overview>('/overview') });
  const floor = useQuery({ queryKey: qk.floor(), queryFn: () => api.get<FloorResponse>('/floor') });
  if (overview.isPending) return <PageSkeleton />;
  if (overview.isError) return <ErrorState error={overview.error} onRetry={() => void overview.refetch()} />;
  const data = overview.data;
  return (
    <div className="space-y-4">
      {floor.data && !floor.data.tables.length && <Onboarding />}
      <div className="grid grid-cols-2 gap-2 md:gap-4 xl:grid-cols-4">
        <StatTile label="Günlük ciro" icon={Banknote} value={formatMoney(data.revenue)} hint={change(data.revenue, data.revenueLastWeek)} />
        <StatTile label="Misafir / hedef" icon={UsersRound} value={`${data.covers} / ${data.coversGoal}`}
          hint={data.coversGoal ? `Hedefin %${Math.round((data.covers / data.coversGoal) * 100)}’i` : undefined} />
        <StatTile label="Kişi başı" icon={UserRound} value={formatMoney(data.avgPerCover)} hint="Kapanan adisyonlar" />
        <StatTile label="Açık adisyon" icon={Receipt} value={formatMoney(data.openTotal)} hint="Ciroya dahil değil" />
      </div>
      <div className="grid items-start gap-4 xl:grid-cols-3">
        <div className="min-w-0 space-y-4 xl:col-span-2">
          <Hourly data={data} />
          <Kitchen data={data} />
          <Upcoming data={data} />
        </div>
        <div className="min-w-0 space-y-4">
          <Occupancy data={data} />
          <TopProducts data={data} />
          <LowStock data={data} />
          <ActivityFeed />
        </div>
      </div>
    </div>
  );
}

function Onboarding() {
  const { can } = useSession();
  const steps = [
    can('floor.edit') && { to: '/salon', label: 'Masalarınızı ekleyin' },
    can('menu.write') && { to: '/menu?yeni=1', label: 'Menünüzü oluşturun' },
    can('users.manage') && { to: '/ayarlar/kullanicilar', label: 'Ekibinizi davet edin' },
  ].filter((s): s is { to: string; label: string } => !!s);
  return (
    <Card aria-label="Başlangıç">
      <h2 className="text-xl font-bold">İşletmenizi birkaç adımda hazırlayın</h2>
      <p className="text-muted">{steps.length ? 'Masalar ve menü hazır olunca ilk siparişi alabilirsiniz.' : 'Yöneticiniz salonu kurduğunda canlı servis burada görünür.'}</p>
      {!!steps.length && (
        <ol className="mt-3 flex flex-wrap gap-2">
          {steps.map((s, i) => <li key={s.to}><Link to={s.to} className={buttonStyles({ variant: i ? 'secondary' : 'primary' })}>{i + 1}. {s.label}</Link></li>)}
        </ol>
      )}
    </Card>
  );
}

function Hourly({ data }: { data: Overview }) {
  const [metric, setMetric] = useState<'revenue' | 'tickets'>('revenue');
  const money = metric === 'revenue';
  const format = money ? formatMoney : formatNumber;
  const rows = data.hourly.map((h) => ({
    hour: `${String(h.hour).padStart(2, '0')}:00`,
    today: money ? h.revenue : h.tickets,
    before: money ? h.lastWeekRevenue : h.lastWeekTickets,
  }));
  return (
    <ChartFrame
      title="Saatlik servis"
      unit={money ? '₺' : 'fiş'}
      height={220}
      action={<SegmentedControl label="Ölçü" value={metric} onValueChange={(v) => setMetric(v as typeof metric)} options={[{ value: 'revenue', label: 'Ciro' }, { value: 'tickets', label: 'Fiş' }]} />}
      isEmpty={!rows.length}
      emptyText="Bugün henüz hareket yok."
      legend={[{ label: 'Bugün', color: CHART_COLORS[0] }, { label: 'Geçen hafta', color: CHART_CONTEXT }]}
      table={{ columns: ['Saat', 'Bugün', 'Geçen hafta'], rows: rows.map((r) => [r.hour, format(r.today), format(r.before)]) }}
    >
      <BarChart data={rows}>
        <CartesianGrid {...chartGrid} />
        <XAxis dataKey="hour" {...chartAxis} />
        <YAxis {...chartAxis} width={48} allowDecimals={false} tickFormatter={(v: number) => (money ? formatNumber(v / 100) : String(v))} />
        <Tooltip cursor={false} content={<ChartTooltip format={format} />} />
        <Bar isAnimationActive={false} dataKey="before" name="Geçen hafta" fill={CHART_CONTEXT} radius={[4, 4, 0, 0]} />
        <Bar isAnimationActive={false} dataKey="today" name="Bugün" fill={CHART_COLORS[0]} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ChartFrame>
  );
}

function Kitchen({ data }: { data: Overview }) {
  const { canWrite } = useSession();
  const status = useStatus();
  const board = useQuery({ queryKey: boardKey, queryFn: () => api.get<OrderBoardResponse>('/orders/board') });
  const k = data.kitchen;
  const order = { ready: 0, preparing: 1, new: 2 } as Record<string, number>;
  const open = (board.data?.data ?? [])
    .filter((o) => o.status in order)
    .sort((a, b) => order[a.status]! - order[b.status]! || a.createdAt.localeCompare(b.createdAt))
    .slice(0, 5);
  return (
    <Card aria-label="Mutfak">
      <CardTitle action={<More to="/mutfak">Panoyu aç</More>}>Mutfak</CardTitle>
      <p className="mb-2 text-13 text-muted">
        {k.ready} hazır · {k.preparing} hazırlanıyor · {k.new} yeni{k.late ? ` · ${k.late} gecikmiş` : ''}
        {k.avgTicketMin != null && ` · ortalama ${formatDuration(Math.round(k.avgTicketMin))}`}
      </p>
      {!open.length ? <p className="text-muted">Bekleyen fiş yok.</p> : (
        <ul className="divide-y divide-line">
          {open.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
              <span className="min-w-32 flex-1 font-semibold">#{o.number} · {ticketPlace(o)}</span>
              <Timer since={o.createdAt} targetMin={o.status === 'ready' ? undefined : board.data!.targetMin} />
              <StatusChip meta={ORDER_META[o.status]} />
              {canWrite('orders.advance') && <Button onClick={() => status.mutate({ id: o.id, to: NEXT[o.status]!.to })}>{NEXT[o.status]!.label}</Button>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Upcoming({ data }: { data: Overview }) {
  const { can } = useSession();
  const navigate = useNavigate();
  if (!can('reservations.read')) return null;
  return (
    <Card aria-label="Yaklaşan rezervasyonlar">
      <CardTitle action={<More to="/rezervasyonlar">Tümü</More>}>Yaklaşan rezervasyonlar</CardTitle>
      {!data.upcomingReservations.length ? (
        <p className="flex items-center gap-2 text-muted"><CalendarDays aria-hidden className="size-4" />Yaklaşan rezervasyon yok.</p>
      ) : (
        <div className="divide-y divide-line">
          {data.upcomingReservations.slice(0, 5).map((r) => <ReservationCard compact key={r.id} r={r} onSeated={(id) => void navigate(`/salon?masa=${id}`)} />)}
        </div>
      )}
    </Card>
  );
}

function Occupancy({ data }: { data: Overview }) {
  const o = data.occupancy;
  const ratio = o.tables ? o.occupied / o.tables : 0;
  const C = 2 * Math.PI * 42;
  return (
    <Card aria-label="Salon doluluğu">
      <CardTitle action={<More to="/salon">Salon</More>}>Salon doluluğu</CardTitle>
      <div className="flex items-center gap-4">
        <svg viewBox="0 0 100 100" className="size-24 shrink-0" role="img" aria-label={`Masaların yüzde ${Math.round(ratio * 100)} kadarı dolu`}>
          <circle cx="50" cy="50" r="42" fill="none" stroke="var(--surface-2)" strokeWidth="12" />
          <circle cx="50" cy="50" r="42" fill="none" stroke="var(--primary)" strokeWidth="12" strokeDasharray={`${ratio * C} ${C}`} transform="rotate(-90 50 50)" />
          <text x="50" y="56" textAnchor="middle" fontSize="18" fontWeight="700" fill="var(--text)">%{Math.round(ratio * 100)}</text>
        </svg>
        <dl className="space-y-1">
          <div className="flex gap-2"><dt className="text-muted">Dolu masa</dt><dd className="num font-bold">{o.occupied}/{o.tables}</dd></div>
          <div className="flex gap-2"><dt className="text-muted">Oturan</dt><dd className="num font-bold">{o.seatedCovers}/{o.seats} kişi</dd></div>
        </dl>
      </div>
    </Card>
  );
}

function TopProducts({ data }: { data: Overview }) {
  return (
    <Card aria-label="En çok satanlar">
      <CardTitle>En çok satanlar</CardTitle>
      {!data.topProducts.length ? <p className="text-muted">Bugün henüz satış yok.</p> : (
        <ol className="space-y-2">
          {data.topProducts.map((p, i) => (
            <li key={p.productId} className="flex gap-2">
              <span className="num w-5 text-muted">{i + 1}.</span>
              <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
              <span className="num text-muted">{p.qty} adet</span>
              <span className="num">{formatMoney(p.revenue)}</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

function LowStock({ data }: { data: Overview }) {
  const { can, hasFeature } = useSession();
  if (!can('inventory.read') || !hasFeature('inventory')) return null;
  return (
    <Card aria-label="Azalan stok">
      <CardTitle action={<More to="/stok">Stok</More>}>Azalan stok</CardTitle>
      {!data.lowStock.length ? (
        <p className="flex items-center gap-2 text-muted"><CircleCheck aria-hidden className="size-4 text-status-ready" />Par altında malzeme yok.</p>
      ) : (
        <ul className="space-y-2">
          {data.lowStock.slice(0, 6).map((s) => (
            <li key={s.ingredientId} className="flex justify-between gap-2">
              <span className="min-w-0 truncate font-semibold">{s.name}</span>
              <span className="num text-status-late">{formatNumber(s.onHand)} / {formatNumber(s.parLevel)} {s.unit}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function ActivityFeed() {
  const feed = useQuery({ queryKey: qk.activity(), queryFn: () => api.get<{ data: Activity[] }>('/activity', { limit: 8 }) });
  return (
    <Card aria-label="Son etkinlik">
      <CardTitle>Son etkinlik</CardTitle>
      {!feed.data?.data.length ? <p className="text-muted">{feed.isError ? 'Etkinlik alınamadı.' : 'Henüz kayıt yok.'}</p> : (
        <ul className="space-y-2">
          {feed.data.data.map((a) => (
            <li key={a.id}>
              <p className="font-semibold">{actionLabel(a.action)}</p>
              <p className="text-13 text-muted">{a.actorName ?? 'Sistem'} · {formatDateTime(a.createdAt)}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
