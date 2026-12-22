import { addDays, businessDate, type DiningTable, type FloorResponse, type Reservation } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Ban, CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { PageStats } from '../../app/shell/PageHead';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { cn } from '../../lib/cn';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { qk } from '../../lib/queryKeys';
import {
  Button, buttonStyles, Card, CardTitle, CircleButton, Drawer, EmptyState, ErrorState, HeadStat, InnerPanel, PageSkeleton, SegmentedControl,
} from '../../ui';
import { GuestList } from '../guests/GuestList';
import { Outlook, statsQuery } from './Outlook';
import { ReservationCard } from './ReservationCard';
import { ReservationForm } from './ReservationForm';
import { Timeline } from './Timeline';

const dayName = new Intl.DateTimeFormat('tr-TR', { weekday: 'short', timeZone: 'UTC' });
const longDay = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long', timeZone: 'UTC' });
const utc = (day: string) => new Date(`${day}T12:00:00Z`);
const counted = (r: Reservation) => r.status !== 'cancelled' && r.status !== 'no_show';

export default function ReservationsPage() {
  const { can, canWrite, settings, tenant } = useSession();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const today = businessDate(new Date(), settings.dayStartHour, tenant.timezone);
  const [start, setStart] = useState(today);
  const [day, setDay] = useState(today);
  const wide = useMediaQuery('(min-width: 768px)');
  const [chosenView, setView] = useState('timeline');
  const view = wide ? chosenView : 'list';
  const [editing, setEditing] = useState<Reservation | null>(null);
  const [slot, setSlot] = useState<{ tableId?: string; time: string } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const write = canWrite('reservations.write');
  const creating = write && (params.get('yeni') === '1' || !!slot);

  const end = addDays(start, 13);
  const list = useQuery({
    queryKey: qk.reservations(start, end),
    queryFn: () => api.get<{ data: Reservation[] }>('/reservations', { from: start, to: end }),
    placeholderData: (prev) => prev,
  });
  const tables = useQuery({ queryKey: qk.tables(), queryFn: () => api.get<{ data: DiningTable[] }>('/tables') });
  const floor = useQuery({ queryKey: qk.floor(), queryFn: () => api.get<FloorResponse>('/floor'), enabled: can('floor.read') });

  const monday = addDays(today, -((utc(today).getUTCDay() + 6) % 7));
  const week = useQuery(statsQuery(monday, addDays(monday, 6)));
  const month = useQuery(statsQuery(addDays(today, -29), today));
  const tonight = week.data?.days.find((d) => d.date === today);
  const weekCount = week.data?.days.reduce((s, d) => s + d.count, 0) ?? 0;
  const weekCovers = week.data?.days.reduce((s, d) => s + d.covers, 0) ?? 0;
  const statuses = month.data?.statuses ?? [];
  const noShow = statuses.find((s) => s.status === 'no_show')?.count ?? 0;
  const booked = statuses.filter((s) => s.status !== 'cancelled').reduce((s, x) => s + x.count, 0);

  const dayOf = (r: Reservation) => businessDate(new Date(r.startsAt), settings.dayStartHour, tenant.timezone);
  const rows = list.data?.data ?? [];
  const todays = rows.filter((r) => dayOf(r) === day);
  const live = todays.filter(counted);
  const unassigned = live.filter((r) => !r.tableId).length;
  const opened = rows.find((r) => r.id === openId);
  const create = () => setParams({ yeni: '1' });
  const shift = (n: number) => { setStart(addDays(start, n)); setDay(addDays(start, n)); };
  const pick = (d: string) => { if (d < start || d > end) setStart(d); setDay(d); };
  const seated = (tableId: string) => void navigate(can('floor.read') ? `/salon?masa=${tableId}` : '/rezervasyonlar');
  const rooms = (tables.data?.data ?? []).filter((t) => t.isActive);

  const empty = (
    <EmptyState
      icon={CalendarDays}
      title="Bu gün için rezervasyon yok"
      description={write ? 'Telefonla arayan misafiri “Rezervasyon ekle” ile kaydedin.' : undefined}
      action={write ? <Button onClick={create}>İlk rezervasyonu ekle</Button> : undefined}
      className="py-6"
    />
  );

  return (
    <div className="space-y-4">
      <PageStats>
        <HeadStat icon={UsersRound} value={tonight?.covers ?? '—'} label="Bugünkü misafir" badge={tonight ? `${tonight.count} rezervasyon` : undefined} badgeTone="neutral" />
        <HeadStat icon={CalendarDays} value={week.data ? weekCount : '—'} label="Bu hafta" badge={week.data ? `${weekCovers} misafir` : undefined} badgeTone="neutral" />
        <HeadStat icon={Ban} value={month.data ? `%${booked ? Math.round((noShow / booked) * 100) : 0}` : '—'} label="Gelmeme oranı, 30 gün" badge={month.data ? `${noShow} kişi gelmedi` : undefined} />
      </PageStats>

      <Card aria-label="Rezervasyonlar">
        <CardTitle
          meta={<span className="max-lg:hidden">{`${longDay.format(utc(day))} · `}{live.length} rezervasyon · {live.reduce((s, r) => s + r.partySize, 0)} kişi{unassigned ? ` · ${unassigned} masasız` : ''}</span>}
          action={
            <>
              {wide && <SegmentedControl label="Görünüm" value={view} onValueChange={setView} options={[{ value: 'timeline', label: 'Çizelge' }, { value: 'list', label: 'Liste' }]} />}
              {write && <Button variant="primary" icon={<CalendarPlus className="size-4" />} onClick={create}>Rezervasyon ekle</Button>}
            </>
          }
        >
          {day === today ? 'Bugün' : longDay.format(utc(day))}
        </CardTitle>

        <InnerPanel className="mb-3 flex items-center gap-1 px-1.5 py-1.5">
          <CircleButton label="Önceki iki hafta" className="border-transparent max-sm:hidden" onClick={() => shift(-14)}><ChevronLeft aria-hidden className="size-4" /></CircleButton>
          <div role="group" aria-label="Gün" className="flex min-w-0 flex-1 gap-1 overflow-x-auto p-0.5">
            {Array.from({ length: 14 }, (_, i) => addDays(start, i)).map((d) => {
              const covers = rows.filter((r) => dayOf(r) === d && counted(r)).reduce((s, r) => s + r.partySize, 0);
              return (
                <button key={d} type="button" aria-pressed={d === day} aria-label={`${longDay.format(utc(d))}, ${covers} kişi`} onClick={() => setDay(d)}
                  className={cn('flex min-h-17 min-w-14 flex-1 flex-col items-center justify-center rounded-full', d === day ? 'bg-primary text-on-primary' : 'hover:bg-surface-2')}>
                  <span className={cn('text-13 font-semibold', d !== day && 'text-muted')}>{d === today ? 'Bugün' : dayName.format(utc(d))}</span>
                  <span className="num text-[1.25rem] leading-6 font-bold">{utc(d).getUTCDate()}</span>
                  <span className={cn('num text-xs whitespace-nowrap', d !== day && 'text-muted')}>{covers ? `${covers} kişi` : '·'}</span>
                </button>
              );
            })}
          </div>
          <CircleButton label="Sonraki iki hafta" className="border-transparent max-sm:hidden" onClick={() => shift(14)}><ChevronRight aria-hidden className="size-4" /></CircleButton>
        </InnerPanel>

        {list.isPending ? <PageSkeleton /> : list.isError ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : view === 'timeline' && rooms.length ? (
          <>
            {!todays.length && empty}
            <Timeline key={day} sections={floor.data?.sections ?? []} tables={rooms} rows={todays} today={day === today}
              timeZone={tenant.timezone} dayStartHour={settings.dayStartHour} onOpen={(r) => setOpenId(r.id)} onSlot={write ? setSlot : undefined} />
          </>
        ) : !todays.length ? empty : (
          <div className="divide-y divide-line">{todays.map((r) => <ReservationCard key={r.id} r={r} onEdit={() => setEditing(r)} onSeated={seated} />)}</div>
        )}
      </Card>

      <div className={cn('grid gap-4', can('guests.read') && 'xl:grid-cols-[minmax(0,856fr)_minmax(0,420fr)]')}>
        {can('guests.read') && (
          <Card aria-label="Misafir defteri">
            <CardTitle to="/misafirler" toLabel="Misafir defterini aç">Misafirler</CardTitle>
            <GuestList
              limit={8}
              onOpen={(id) => void navigate(`/misafirler?misafir=${id}`)}
              footer={<div className="pt-2 text-center"><Link to="/misafirler" className={buttonStyles({ variant: 'secondary' })}>Tümünü göster</Link></div>}
            />
          </Card>
        )}
        <Outlook today={today} onPick={pick} />
      </div>

      {opened && !editing && (
        <Drawer open onOpenChange={(o) => !o && setOpenId(null)} title="Rezervasyon">
          <ReservationCard r={opened} onEdit={() => setEditing(opened)} onSeated={seated} />
        </Drawer>
      )}
      {(creating || editing) && (
        <ReservationForm
          day={day}
          initial={slot ?? undefined}
          reservation={editing ?? undefined}
          onClose={() => { setEditing(null); setOpenId(null); setSlot(null); setParams({}, { replace: true }); }}
          onSaved={pick}
        />
      )}
    </div>
  );
}
