import { addDays, businessDate, type SalesReport } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, ChevronLeft, ChevronRight, Copy, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { formatDayMonth, formatNumber } from '../../lib/format';
import { errorMessage } from '../../lib/queryClient';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import {
  Button, CHART_COLORS, chartAxis, chartGrid, ChartFrame, ChartTooltip, ConfirmDialog, Drawer, EmptyState, ErrorState, Field,
  FormError, IconButton, Input, PageSkeleton, Select, StatTile,
} from '../../ui';
import { money } from '../reports/format';
import { clock, COLORS, dayOfShift, DEPARTMENTS, hoursOf, mondayOf, shiftTimes } from './time';
import type { Shift, StaffMember } from './types';

const WEEKDAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
/** Yerel öğlen: gün etiketi saat diliminden etkilenmez. */
const dayLabel = (day: string) => formatDayMonth(`${day}T12:00:00Z`);
const hours = (h: number) => `${formatNumber(Math.round(h * 10) / 10)} sa`;

type Editing = { shift: Shift } | { day: string; staffId: string };

function ShiftDrawer({ editing, staff, onClose }: { editing: Editing; staff: StaffMember[]; onClose: () => void }) {
  const { settings, tenant } = useSession();
  const shift = 'shift' in editing ? editing.shift : null;
  const [staffId, setStaffId] = useState(shift?.staffId ?? ('staffId' in editing ? editing.staffId : ''));
  const [day, setDay] = useState('day' in editing ? editing.day : dayOfShift(editing.shift, settings.dayStartHour, tenant.timezone));
  const [start, setStart] = useState(shift ? clock(shift.startsAt, tenant.timezone) : '10:00');
  const [end, setEnd] = useState(shift ? clock(shift.endsAt, tenant.timezone) : '18:00');
  const [breakMin, setBreak] = useState(String(shift?.breakMin ?? 30));
  const [note, setNote] = useState(shift?.note ?? '');
  const invalidate = [qk.shifts(), qk.staff(), qk.reports()];
  const save = useApiMutation({
    silent: true,
    invalidate,
    successMessage: shift ? 'Vardiya güncellendi.' : 'Vardiya eklendi.',
    mutationFn: () => {
      const body = {
        staffId,
        ...shiftTimes(day, start, end, settings.dayStartHour, tenant.timezone),
        breakMin: Number(breakMin) || 0,
        note: note.trim() || null,
      };
      return shift ? api.patch(`/shifts/${shift.id}`, body) : api.post('/shifts', body);
    },
    onSuccess: onClose,
  });
  const remove = useApiMutation({
    mutationFn: () => api.delete(`/shifts/${shift!.id}`),
    invalidate,
    successMessage: 'Vardiya silindi.',
    onSuccess: onClose,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };
  const complete = staffId && day && start && end;
  return (
    <Drawer
      open
      onOpenChange={(v) => !v && onClose()}
      title={shift ? `Vardiya · ${shift.staffName}` : 'Yeni vardiya'}
      footer={
        <>
          {shift && <Button variant="dangerOutline" className="mr-auto" icon={<Trash2 className="size-4" />} loading={remove.isPending} onClick={() => remove.mutate()}>Sil</Button>}
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" form="shift-form" variant="primary" disabled={!complete} loading={save.isPending}>Kaydet</Button>
        </>
      }
    >
      <form id="shift-form" onSubmit={submit} className="space-y-4">
        <Field label="Personel">
          <Select
            value={staffId}
            onChange={(e) => setStaffId(e.target.value)}
            placeholder="Seçin"
            options={staff.filter((s) => s.isActive || s.id === staffId).map((s) => ({ value: s.id, label: s.name }))}
          />
        </Field>
        <Field label="Gün"><Input type="date" required value={day} onChange={(e) => setDay(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Başlangıç"><Input type="time" required value={start} onChange={(e) => setStart(e.target.value)} /></Field>
          <Field label="Bitiş" hint={end <= start ? 'Ertesi gün biter.' : undefined}><Input type="time" required value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
        </div>
        <Field label="Mola (dk)"><Input type="number" inputMode="numeric" min={0} max={600} value={breakMin} onChange={(e) => setBreak(e.target.value)} /></Field>
        <Field label="Not" optional><Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></Field>
        <FormError>{save.error ? errorMessage(save.error) : null}</FormError>
      </form>
    </Drawer>
  );
}

/** `staff` yalnızca staff.read izni olana verilir; yoksa satırlar vardiyalardan çıkar. */
export function Schedule({ staff }: { staff?: StaffMember[] }) {
  const { settings, tenant, canWrite, can } = useSession();
  const today = businessDate(new Date(), settings.dayStartHour, tenant.timezone);
  const [week, setWeek] = useState(() => mondayOf(today));
  const [department, setDepartment] = useState('');
  const [editing, setEditing] = useState<Editing | null>(null);
  const [copying, setCopying] = useState(false);
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const writable = canWrite('staff.write') && !!staff;

  const q = useQuery({
    queryKey: qk.shifts(week),
    queryFn: () => api.get<{ data: Shift[] }>('/shifts', { from: week, to: days[6]! }),
  });
  const sales = useQuery({
    queryKey: qk.reports('sales', week, days[6]),
    queryFn: () => api.get<SalesReport>('/reports/sales', { from: week, to: days[6]! }),
    enabled: can('reports.read'),
  });
  const copy = useApiMutation({
    mutationFn: () => api.post<{ created: number; skipped: number }>('/shifts/copy-week', { fromWeekStart: addDays(week, -7), toWeekStart: week }),
    invalidate: [qk.shifts(), qk.staff(), qk.reports()],
    onSuccess: (r) => {
      setCopying(false);
      toast.success(`${r.created} vardiya kopyalandı${r.skipped ? `, ${r.skipped} tanesi atlandı` : ''}.`);
    },
  });

  if (q.isPending) return <PageSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const shifts = q.data.data;
  const byId = new Map(staff?.map((s) => [s.id, s]));
  const rows: { id: string; name: string; member?: StaffMember }[] = staff
    ? staff.filter((s) => (s.isActive || shifts.some((x) => x.staffId === s.id)) && (!department || s.department === department)).map((s) => ({ id: s.id, name: s.name, member: s }))
    : [...new Map(shifts.map((s) => [s.staffId, { id: s.staffId, name: s.staffName }])).values()].sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  const visible = shifts.filter((s) => rows.some((r) => r.id === s.staffId));
  const dayOf = (s: Shift) => dayOfShift(s, settings.dayStartHour, tenant.timezone);
  const totalHours = visible.reduce((sum, s) => sum + hoursOf(s), 0);
  const laborCost = visible.reduce((sum, s) => sum + Math.round(hoursOf(s) * (byId.get(s.staffId)?.hourlyWage ?? 0)), 0);
  const onShift = staff?.filter((s) => s.onShift);
  // Ciro ancak bugüne kadar oluşur: oran için yalnızca bugüne kadarki vardiyalar.
  const laborToDate = shifts
    .filter((s) => dayOf(s) <= today)
    .reduce((sum, s) => sum + Math.round(hoursOf(s) * (byId.get(s.staffId)?.hourlyWage ?? 0)), 0);
  const perDay = days.map((day, i) => ({
    day: `${WEEKDAYS[i]} ${dayLabel(day)}`,
    short: WEEKDAYS[i]!,
    hours: Math.round(visible.filter((s) => dayOf(s) === day).reduce((sum, s) => sum + hoursOf(s), 0) * 10) / 10,
  }));

  const chip = (s: Shift) => {
    const member = byId.get(s.staffId);
    const label = `${clock(s.startsAt, tenant.timezone)}–${clock(s.endsAt, tenant.timezone)}`;
    const style = { borderLeftColor: member ? COLORS[member.color].var : 'var(--primary)' };
    const cls = 'num block w-full rounded-control border border-line border-l-4 bg-surface-2 px-2 py-1 text-left text-13 font-semibold';
    return writable ? (
      <button key={s.id} type="button" style={style} className={`${cls} min-h-11 hover:border-line-strong`} aria-label={`${s.staffName}, ${label} vardiyasını düzenle`} onClick={() => setEditing({ shift: s })}>
        {label}
      </button>
    ) : (
      <span key={s.id} style={style} className={cls}>{label}</span>
    );
  };
  const add = (staffId: string, day: string, name: string) =>
    writable && (byId.get(staffId)?.isActive ?? true) && (
      <IconButton className="w-full" label={`${name} için ${dayLabel(day)} vardiyası ekle`} onClick={() => setEditing({ staffId, day })}>
        <Plus className="size-4 text-muted" />
      </IconButton>
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <IconButton variant="secondary" label="Önceki hafta" onClick={() => setWeek(addDays(week, -7))}><ChevronLeft className="size-4" /></IconButton>
        <IconButton variant="secondary" label="Sonraki hafta" onClick={() => setWeek(addDays(week, 7))}><ChevronRight className="size-4" /></IconButton>
        <p className="num text-base font-bold" aria-live="polite">{dayLabel(week)} – {dayLabel(days[6]!)}</p>
        {week !== mondayOf(today) && <Button variant="ghost" onClick={() => setWeek(mondayOf(today))}>Bu hafta</Button>}
        <div className="ml-auto flex flex-wrap gap-2">
          {staff && <Select className="w-40" aria-label="Departman" value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="Tüm ekip" options={Object.entries(DEPARTMENTS).map(([value, label]) => ({ value, label }))} />}
          {writable && (
            <>
              <Button icon={<Copy className="size-4" />} onClick={() => setCopying(true)}>Geçen haftayı kopyala</Button>
              <Button variant="primary" icon={<Plus className="size-4" />} disabled={!staff?.some((s) => s.isActive)} onClick={() => setEditing({ staffId: '', day: days.includes(today) ? today : week })}>Vardiya ekle</Button>
            </>
          )}
        </div>
      </div>

      {staff && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label="Şu an vardiyada" value={onShift!.length} hint={onShift!.length ? onShift!.map((s) => s.name.split(' ')[0]).join(', ') : 'Kimse yok'} />
          <StatTile label="Planlanan saat" value={hours(totalHours)} hint={`${visible.length} vardiya`} />
          <StatTile label="Planlanan işçilik" value={money(laborCost)} hint="Saat ücreti × süre" />
          {sales.data && (
            <StatTile
              label="İşçilik / ciro"
              value={sales.data.total ? `%${formatNumber(Math.round((laborToDate / sales.data.total) * 1000) / 10)}` : '—'}
              hint={sales.data.total ? `Bugüne kadar · ciro ${money(sales.data.total)}` : 'Bu haftada ciro yok'}
            />
          )}
        </div>
      )}

      {!rows.length ? (
        <EmptyState
          icon={CalendarDays}
          title={staff ? 'Çizelgede kimse yok' : 'Bu hafta vardiya yok'}
          description={staff ? (department ? 'Bu departmanda personel yok.' : '“Personel” sekmesinden ekibinizi ekleyin.') : undefined}
        />
      ) : (
        <>
          {/* Geniş ekran: kişi × gün tablosu */}
          <div className="hidden overflow-x-auto rounded-card border border-line bg-surface xl:block">
            <table className="w-full table-fixed border-collapse">
              <caption className="sr-only">Haftalık vardiya çizelgesi</caption>
              <thead>
                <tr className="border-b border-line text-13 text-muted">
                  <th scope="col" className="w-44 px-3 py-2 text-left font-semibold">Personel</th>
                  {days.map((d, i) => (
                    <th key={d} scope="col" className={`px-1 py-2 font-semibold ${d === today ? 'text-accent-text' : ''}`}>
                      {WEEKDAYS[i]} <span className="num">{dayLabel(d)}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-line align-top last:border-0">
                    <th scope="row" className="px-3 py-2 text-left">
                      <span className="block font-semibold">{r.name}</span>
                      <span className="num text-13 font-normal text-muted">
                        {hours(shifts.filter((s) => s.staffId === r.id).reduce((sum, s) => sum + hoursOf(s), 0))}
                        {r.member ? ` / ${r.member.weeklyHours} sa` : ''}
                      </span>
                    </th>
                    {days.map((d) => {
                      const list = shifts.filter((s) => s.staffId === r.id && dayOf(s) === d);
                      return (
                        <td key={d} className="space-y-1 p-1" data-testid={`cell-${r.name}-${d}`}>
                          {list.map(chip)}
                          {!list.length && add(r.id, d, r.name)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Dar ekran: güne göre liste */}
          <div className="space-y-3 xl:hidden">
            {days.map((d, i) => {
              const list = visible.filter((s) => dayOf(s) === d);
              return (
                <section key={d} className="rounded-card border border-line bg-surface p-3">
                  <header className="flex items-center justify-between gap-2">
                    <h3 className={`text-base font-bold ${d === today ? 'text-accent-text' : ''}`}>{WEEKDAYS[i]} {dayLabel(d)}</h3>
                    {writable && (
                      <IconButton label={`${dayLabel(d)} için vardiya ekle`} onClick={() => setEditing({ staffId: '', day: d })}><Plus className="size-4" /></IconButton>
                    )}
                  </header>
                  {list.length ? (
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {list.map((s) => (
                        <li key={s.id} className="flex items-center gap-2">
                          <span className="min-w-0 flex-1 truncate font-semibold">{s.staffName}</span>
                          <span className="w-32 shrink-0">{chip(s)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-13 text-muted">Vardiya yok</p>
                  )}
                </section>
              );
            })}
          </div>
        </>
      )}

      {staff && (
        <ChartFrame
          title="Günlük planlanan saat"
          unit="saat"
          height={200}
          isEmpty={!totalHours}
          emptyText="Bu hafta için vardiya planlanmadı."
          table={{ columns: ['Gün', 'Saat'], rows: perDay.map((d) => [d.day, formatNumber(d.hours)]) }}
        >
          <BarChart data={perDay} margin={{ left: 0, right: 8 }}>
            <CartesianGrid {...chartGrid} />
            <XAxis dataKey="short" {...chartAxis} />
            <YAxis width={40} {...chartAxis} />
            <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={<ChartTooltip format={(v) => hours(v)} />} />
            <Bar isAnimationActive={false} dataKey="hours" name="Saat" fill={CHART_COLORS[0]} radius={[4, 4, 0, 0]} maxBarSize={40} />
          </BarChart>
        </ChartFrame>
      )}

      {editing && staff && <ShiftDrawer editing={editing} staff={staff} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={copying}
        onOpenChange={setCopying}
        title="Geçen hafta kopyalansın mı?"
        description={`${dayLabel(addDays(week, -7))} haftasındaki vardiyalar ${dayLabel(week)} haftasına eklenir. Çakışanlar atlanır.`}
        confirmLabel="Kopyala"
        loading={copy.isPending}
        onConfirm={() => copy.mutate()}
      />
    </div>
  );
}
