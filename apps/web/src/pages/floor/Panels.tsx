import type { CheckSummary, FloorTable, Reservation } from '@sofra/shared';
import { businessDate } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { useSession } from '../../app/session';
import { CHANNEL_META, TABLE_META } from '../../features/order-entry/labels';
import { api } from '../../lib/api';
import { cn } from '../../lib/cn';
import { formatMoney, formatTime } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { Avatar, buttonStyles, Card, CardTitle, Chip, ProgressBar, TILE_CLASS } from '../../ui';
import { useNow } from '../kitchen/Ticket';
import { ArrivalRow } from '../reservations/ReservationCard';

/** Masalara atanan garsonlar; karta basınca masaları vurgulanır. */
export function Servers({ tables, selected, onSelect }: { tables: FloorTable[]; selected: string | null; onSelect: (id: string | null) => void }) {
  const groups = new Map<string, { id: string; name: string; tables: FloorTable[]; guests: number }>();
  for (const t of tables) {
    if (!t.assignedStaffId || !t.assignedStaffName) continue;
    const g = groups.get(t.assignedStaffId) ?? { id: t.assignedStaffId, name: t.assignedStaffName, tables: [], guests: 0 };
    g.tables.push(t);
    g.guests += t.check?.partySize ?? 0;
    groups.set(g.id, g);
  }
  if (!groups.size) return null;
  const list = [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  const max = Math.max(1, ...list.map((g) => g.guests));
  const next = list.length > 1 ? [...list].sort((a, b) => a.guests - b.guests)[0]!.id : null;
  return (
    <Card aria-label="Servis elemanları">
      <CardTitle meta={<span className="max-sm:hidden">Bölümünü görmek için birini seçin</span>}>Servis elemanları</CardTitle>
      <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {list.map((g) => (
          <li key={g.id}>
            <button type="button" aria-pressed={selected === g.id} onClick={() => onSelect(selected === g.id ? null : g.id)}
              className="flex h-full w-full items-start gap-2.5 rounded-inner border border-transparent bg-surface-2 p-3 text-left aria-pressed:border-accent-text">
              <Avatar name={g.name} />
              <span className="min-w-0 flex-1 space-y-1.5">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-base font-semibold">{g.name.split(' ')[0]}</span>
                  {next === g.id && <Chip tone="ready" className="h-5 text-xs">Sıradaki</Chip>}
                </span>
                <span className="block text-13 text-muted">{g.tables.filter((t) => t.check).length} dolu masa · {g.guests} misafir</span>
                <ProgressBar value={g.guests} max={max} label={`${g.name}: ${g.guests} misafir`} />
                <span className="flex flex-wrap gap-1">
                  {g.tables.map((t) => (
                    <span key={t.id} title={TABLE_META[t.status].label} className={cn('grid h-6 min-w-8 place-items-center rounded-[7px] px-1 text-xs font-bold', TILE_CLASS[TABLE_META[t.status].tile])}>{t.label}</span>
                  ))}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Bugünün önümüzdeki 90 dakikadaki rezervasyonları. */
export function Arriving({ onSeated }: { onSeated: (tableId: string) => void }) {
  const { settings, tenant } = useSession();
  const now = useNow(60_000);
  const today = businessDate(new Date(now), settings.dayStartHour, tenant.timezone);
  const list = useQuery({
    queryKey: qk.reservations(today, today),
    queryFn: () => api.get<{ data: Reservation[] }>('/reservations', { from: today, to: today }),
  });
  const soon = (list.data?.data ?? []).filter((r) => {
    const at = Date.parse(r.startsAt);
    return (r.status === 'pending' || r.status === 'confirmed') && at >= now - 30 * 60_000 && at <= now + 90 * 60_000;
  });
  return (
    <Card aria-label="Birazdan gelecekler">
      <CardTitle
        meta={soon.length ? `${soon.reduce((s, r) => s + r.partySize, 0)} kişi` : undefined}
        action={<Link to="/rezervasyonlar" className={buttonStyles({ variant: 'secondary' })}>Rezervasyonlar</Link>}
      >
        Birazdan gelecekler
      </CardTitle>
      {!soon.length ? <p className="text-muted">Önümüzdeki 90 dakikada rezervasyon yok.</p> : (
        <ul className="divide-y divide-line">{soon.slice(0, 5).map((r) => <ArrivalRow key={r.id} r={r} onSeated={onSeated} />)}</ul>
      )}
      {soon.length > 5 && <p className="pt-2 text-13 text-muted">+{soon.length - 5} rezervasyon daha</p>}
    </Card>
  );
}

/** Masasız açık adisyonlar (paket, kurye). */
export function OtherChecks({ onOpen }: { onOpen: (id: string) => void }) {
  const list = useQuery({
    queryKey: qk.checks('open'),
    queryFn: () => api.get<{ data: CheckSummary[] }>('/checks', { status: 'open', limit: 200 }),
  });
  const rows = list.data?.data.filter((c) => c.channel !== 'dine_in') ?? [];
  if (!rows.length) return null;
  return (
    <Card aria-label="Paket ve kurye">
      <CardTitle meta={`${rows.length} açık`}>Paket ve kurye</CardTitle>
      <ul className="divide-y divide-line">
        {rows.map((c) => {
          const Icon = CHANNEL_META[c.channel].icon;
          return (
            <li key={c.id}>
              <button type="button" onClick={() => onOpen(c.id)} className="flex min-h-12 w-full items-center gap-3 py-2 text-left hover:bg-surface-2">
                <span className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-surface-2"><Icon aria-hidden className="size-4" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">#{c.number} · {c.customerName ?? CHANNEL_META[c.channel].label}</span>
                  <span className="text-13 text-muted">{CHANNEL_META[c.channel].label} · {formatTime(c.openedAt)}</span>
                </span>
                <span className="num font-bold">{formatMoney(c.total)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
