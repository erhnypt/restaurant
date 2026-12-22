import { addDays, businessDate, type DiningTable, type Reservation } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, ChevronLeft, ChevronRight, ContactRound, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { cn } from '../../lib/cn';
import { qk } from '../../lib/queryKeys';
import { Button, buttonStyles, Card, Drawer, EmptyState, ErrorState, IconButton, PageSkeleton, SegmentedControl } from '../../ui';
import { ReservationCard } from './ReservationCard';
import { ReservationForm } from './ReservationForm';
import { Timeline } from './Timeline';

const dayName = new Intl.DateTimeFormat('tr-TR', { weekday: 'short', timeZone: 'UTC' });
const longDay = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long', timeZone: 'UTC' });

export default function ReservationsPage() {
  const { can, canWrite, settings, tenant } = useSession();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const today = businessDate(new Date(), settings.dayStartHour, tenant.timezone);
  const [start, setStart] = useState(today);
  const [day, setDay] = useState(today);
  const [view, setView] = useState('list');
  const [editing, setEditing] = useState<Reservation | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const creating = params.get('yeni') === '1' && canWrite('reservations.write');

  const end = addDays(start, 13);
  const list = useQuery({
    queryKey: qk.reservations(start, end),
    queryFn: () => api.get<{ data: Reservation[] }>('/reservations', { from: start, to: end }),
    placeholderData: (prev) => prev,
  });
  const tables = useQuery({ queryKey: qk.tables(), queryFn: () => api.get<{ data: DiningTable[] }>('/tables') });

  const dayOf = (r: Reservation) => businessDate(new Date(r.startsAt), settings.dayStartHour, tenant.timezone);
  const rows = list.data?.data ?? [];
  const todays = rows.filter((r) => dayOf(r) === day);
  const live = todays.filter((r) => r.status !== 'cancelled' && r.status !== 'no_show');
  const unassigned = live.filter((r) => !r.tableId).length;
  const opened = rows.find((r) => r.id === openId);
  const create = () => setParams({ yeni: '1' });
  const shift = (n: number) => { setStart(addDays(start, n)); setDay(addDays(start, n)); };
  const seated = (tableId: string) => void navigate(can('floor.read') ? `/salon?masa=${tableId}` : '/rezervasyonlar');

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1">
        <IconButton label="Önceki iki hafta" onClick={() => shift(-14)}><ChevronLeft className="size-5" /></IconButton>
        <div role="group" aria-label="Gün" className="flex min-w-0 flex-1 gap-1 overflow-x-auto py-1">
          {Array.from({ length: 14 }, (_, i) => addDays(start, i)).map((d) => {
            const count = rows.filter((r) => dayOf(r) === d && r.status !== 'cancelled' && r.status !== 'no_show').length;
            const date = new Date(`${d}T12:00:00Z`);
            return (
              <button key={d} type="button" aria-pressed={d === day} aria-label={`${longDay.format(date)}, ${count} rezervasyon`} onClick={() => setDay(d)}
                className={cn('flex min-h-16 min-w-14 flex-1 flex-col items-center justify-center rounded-control border', d === day ? 'border-accent-text bg-primary-soft text-accent-text' : 'border-line bg-surface')}>
                <span className="text-xs font-semibold">{d === today ? 'Bugün' : dayName.format(date)}</span>
                <span className="num font-display text-base font-bold">{date.getUTCDate()}</span>
                <span className="num text-xs text-muted">{count || '·'}</span>
              </button>
            );
          })}
        </div>
        <IconButton label="Sonraki iki hafta" onClick={() => shift(14)}><ChevronRight className="size-5" /></IconButton>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold">{longDay.format(new Date(`${day}T12:00:00Z`))}</h2>
          <p className="text-muted">{live.length} rezervasyon · {live.reduce((s, r) => s + r.partySize, 0)} kişi{unassigned ? ` · ${unassigned} masasız` : ''}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="max-md:hidden"><SegmentedControl label="Görünüm" value={view} onValueChange={setView} options={[{ value: 'list', label: 'Liste' }, { value: 'timeline', label: 'Çizelge' }]} /></span>
          {can('guests.read') && <Link to="/misafirler" className={buttonStyles({ variant: 'secondary' })}><ContactRound className="size-4" />Misafir defteri</Link>}
          {canWrite('reservations.write') && <Button variant="primary" icon={<Plus className="size-4" />} onClick={create}>Rezervasyon ekle</Button>}
        </div>
      </div>

      {list.isPending ? <PageSkeleton /> : list.isError ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : !todays.length ? (
        <Card>
          <EmptyState
            icon={CalendarDays}
            title="Bu gün için rezervasyon yok"
            description={canWrite('reservations.write') ? 'Telefonla arayan misafiri “Rezervasyon ekle” ile kaydedin.' : undefined}
            action={canWrite('reservations.write') ? <Button onClick={create}>İlk rezervasyonu ekle</Button> : undefined}
          />
        </Card>
      ) : view === 'timeline' ? (
        <>
          <div className="max-md:hidden">
            <Timeline tables={tables.data?.data ?? []} rows={todays} timeZone={tenant.timezone} dayStartHour={settings.dayStartHour} onOpen={(r) => setOpenId(r.id)} />
          </div>
          <Card className="divide-y divide-line py-1 md:hidden">{todays.map((r) => <ReservationCard key={r.id} r={r} onEdit={() => setEditing(r)} onSeated={seated} />)}</Card>
        </>
      ) : (
        <Card className="divide-y divide-line py-1">{todays.map((r) => <ReservationCard key={r.id} r={r} onEdit={() => setEditing(r)} onSeated={seated} />)}</Card>
      )}

      {opened && !editing && (
        <Drawer open onOpenChange={(o) => !o && setOpenId(null)} title="Rezervasyon">
          <ReservationCard r={opened} onEdit={() => setEditing(opened)} onSeated={seated} />
        </Drawer>
      )}
      {(creating || editing) && (
        <ReservationForm
          day={day}
          reservation={editing ?? undefined}
          onClose={() => { setEditing(null); setOpenId(null); setParams({}, { replace: true }); }}
          onSaved={(d) => { if (d < start || d > end) setStart(d); setDay(d); }}
        />
      )}
    </div>
  );
}
