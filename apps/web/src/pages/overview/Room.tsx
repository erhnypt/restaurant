import type { FloorResponse, Overview, TableStatus } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, CalendarDays, Plus } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { cn } from '../../lib/cn';
import { qk } from '../../lib/queryKeys';
import { Card, CardTitle, CircleLink, Donut, InnerPanel } from '../../ui';
import { waitlistQuery } from '../floor/Waitlist';
import { ArrivalRow } from '../reservations/ReservationCard';

const STATES: { status: TableStatus; label: string; dot: string }[] = [
  { status: 'seated', label: 'Oturdu', dot: 'bg-butter-strong' },
  { status: 'dining', label: 'Serviste', dot: 'bg-peach-strong' },
  { status: 'bill', label: 'Hesap', dot: 'bg-mint-strong' },
  { status: 'free', label: 'Boş', dot: 'border-2 border-line-strong' },
];

export function Room({ data }: { data: Overview }) {
  const { can } = useSession();
  const floor = useQuery({ queryKey: qk.floor(), queryFn: () => api.get<FloorResponse>('/floor'), enabled: can('floor.read') });
  const waiting = useQuery({ ...waitlistQuery, enabled: can('floor.read') });
  const o = data.occupancy;
  const pct = o.seats ? Math.round((o.seatedCovers / o.seats) * 100) : 0;
  const tables = floor.data?.tables ?? [];
  const bills = tables.filter((t) => t.status === 'bill').map((t) => t.label);
  const queue = waiting.data?.data.length ?? 0;
  return (
    <Card aria-label="Salon doluluğu" className="flex flex-col">
      <CardTitle action={can('floor.read') && <CircleLink to="/salon" label="Salon planını aç"><ArrowUpRight aria-hidden className="size-4.5" /></CircleLink>}>Salon</CardTitle>
      <div className="flex flex-1 flex-col items-center justify-center gap-5 py-2">
        <Donut value={pct} center={`%${pct}`} caption="koltuk dolu" label={`Koltukların yüzde ${pct} kadarı dolu`} />
        {can('floor.read') && (
          <dl className="grid w-full grid-cols-4 gap-1 text-center">
            {STATES.map((s) => (
              <div key={s.status}>
                <dt className="flex items-center justify-center gap-1.5 text-13 whitespace-nowrap text-muted"><span aria-hidden className={cn('size-2 shrink-0 rounded-full', s.dot)} />{s.label}</dt>
                <dd className="num mt-1 text-base font-bold">{tables.filter((t) => t.status === s.status).length}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      {can('floor.read') && (
        <InnerPanel className="text-center text-13 text-muted">
          {bills.length ? <>Hesap bekleyen: <b className="text-text">{bills.join(', ')}</b></> : 'Hesap bekleyen yok'} · <b className="text-text">{queue}</b> grup sırada
        </InnerPanel>
      )}
    </Card>
  );
}

export function StillToCome({ data }: { data: Overview }) {
  const { can, canWrite } = useSession();
  const navigate = useNavigate();
  if (!can('reservations.read')) return null;
  const all = data.upcomingReservations;
  return (
    <Card aria-label="Yaklaşan rezervasyonlar">
      <CardTitle
        meta={all.length ? `${all.length} rezervasyon · ${all.reduce((s, r) => s + r.partySize, 0)} kişi` : undefined}
        action={
          <>
            {canWrite('reservations.write') && <CircleLink to="/rezervasyonlar?yeni=1" label="Rezervasyon gir"><Plus aria-hidden className="size-4.5" /></CircleLink>}
            <CircleLink to="/rezervasyonlar" label="Rezervasyonları aç"><ArrowUpRight aria-hidden className="size-4.5" /></CircleLink>
          </>
        }
      >
        Sırada
      </CardTitle>
      {!all.length ? (
        <p className="flex items-center gap-2 text-muted"><CalendarDays aria-hidden className="size-4" />Yaklaşan rezervasyon yok.</p>
      ) : (
        <ul className="divide-y divide-line">
          {all.slice(0, 5).map((r) => <ArrivalRow key={r.id} r={r} onSeated={(id) => void navigate(`/salon?masa=${id}`)} />)}
        </ul>
      )}
    </Card>
  );
}
