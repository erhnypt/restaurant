import { addDays } from '@sofra/shared';
import { CalendarDays, ChevronLeft, ChevronRight, Copy, Plus } from 'lucide-react';
import { Fragment, useState } from 'react';
import { toast } from 'sonner';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { cn } from '../../lib/cn';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import {
  Avatar, Button, Card, CircleButton, ConfirmDialog, EmptyState, ErrorState, IconButton, Skeleton, TILE_CLASS,
} from '../../ui';
import { money } from '../reports/format';
import type { Editing } from './Drawers';
import { useShiftWeek } from './data';
import {
  clock, costOf, dayLabel, dayOfShift, DEPARTMENT_ORDER, DEPARTMENT_TONE, DEPARTMENTS, hours, hoursOf, mondayOf, sumHours, WEEKDAYS,
} from './time';
import type { Department, Shift, StaffMember } from './types';

interface Row { id: string; name: string; member?: StaffMember }
interface Group { key: string; department?: Department; rows: Row[] }

/** `staff` yalnızca staff.read izni olana verilir; yoksa satırlar vardiyalardan çıkar. */
export function Rota({ today, staff, department = 'all', onEdit }: {
  today: string; staff?: StaffMember[]; department?: string; onEdit: (e: Editing) => void;
}) {
  const { settings, tenant, canWrite } = useSession();
  const [week, setWeek] = useState(() => mondayOf(today));
  const [copying, setCopying] = useState(false);
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const writable = canWrite('staff.write') && !!staff;
  const q = useShiftWeek(week, days[6]!);
  const copy = useApiMutation({
    mutationFn: () => api.post<{ created: number; skipped: number }>('/shifts/copy-week', { fromWeekStart: addDays(week, -7), toWeekStart: week }),
    invalidate: [qk.shifts(), qk.staff(), qk.reports()],
    onSuccess: (r) => {
      setCopying(false);
      toast.success(`${r.created} vardiya kopyalandı${r.skipped ? `, ${r.skipped} tanesi atlandı` : ''}.`);
    },
  });

  const shifts = q.data?.data ?? [];
  const byId = new Map(staff?.map((s) => [s.id, s]));
  const groups: Group[] = staff
    ? DEPARTMENT_ORDER.filter((d) => department === 'all' || d === department)
        .map((d) => ({
          key: d,
          department: d,
          rows: staff
            .filter((s) => s.department === d && (s.isActive || shifts.some((x) => x.staffId === s.id)))
            .sort((a, b) => b.hourlyWage - a.hourlyWage || a.name.localeCompare(b.name, 'tr'))
            .map((s) => ({ id: s.id, name: s.name, member: s })),
        }))
        .filter((g) => g.rows.length)
    : [{
        key: 'all',
        rows: [...new Map(shifts.map((s) => [s.staffId, { id: s.staffId, name: s.staffName }])).values()].sort((a, b) => a.name.localeCompare(b.name, 'tr')),
      }].filter((g) => g.rows.length);
  const ids = new Set(groups.flatMap((g) => g.rows.map((r) => r.id)));
  const visible = shifts.filter((s) => ids.has(s.staffId));
  const dayOf = (s: Shift) => dayOfShift(s, settings.dayStartHour, tenant.timezone);
  const range = (s: Shift) => `${clock(s.startsAt, tenant.timezone)}–${clock(s.endsAt, tenant.timezone)}`;

  const block = (s: Shift, compact = false) => {
    const member = byId.get(s.staffId);
    const tone = member ? DEPARTMENT_TONE[member.department].tile : 'slate';
    const cls = cn('num block min-h-[46px] w-full rounded-[12px] px-2.5 py-1 text-left leading-tight shadow-tile', TILE_CLASS[tone]);
    const body = (
      <>
        <span className="block text-13 font-bold whitespace-nowrap">{range(s)}</span>
        {!compact && <span className="block text-xs text-muted">{hours(hoursOf(s))}</span>}
      </>
    );
    return writable ? (
      <button key={s.id} type="button" className={cn(cls, 'transition hover:brightness-105')} aria-label={`${s.staffName}, ${range(s)} vardiyasını düzenle`} onClick={() => onEdit({ shift: s })}>
        {body}
      </button>
    ) : (
      <span key={s.id} className={cls}>{body}</span>
    );
  };

  return (
    <Card>
      <header className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="text-base font-semibold">Vardiya çizelgesi</h2>
        <p className="num text-base text-muted" aria-live="polite">{week.slice(5, 7) === days[6]!.slice(5, 7) ? Number(week.slice(8)) : dayLabel(week)} – {dayLabel(days[6]!)}</p>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {staff && <span className="num mr-1 text-sm text-muted">{hours(sumHours(visible))} · {money(costOf(visible, byId))}</span>}
          <CircleButton label="Önceki hafta" onClick={() => setWeek(addDays(week, -7))}><ChevronLeft aria-hidden className="size-4" /></CircleButton>
          <Button disabled={week === mondayOf(today)} onClick={() => setWeek(mondayOf(today))}>Bu hafta</Button>
          <CircleButton label="Sonraki hafta" onClick={() => setWeek(addDays(week, 7))}><ChevronRight aria-hidden className="size-4" /></CircleButton>
          {writable && <Button icon={<Copy className="size-4" />} onClick={() => setCopying(true)}>Geçen haftayı kopyala</Button>}
        </div>
      </header>

      {q.isPending ? (
        <Skeleton className="h-80" />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : !groups.length ? (
        <EmptyState
          icon={CalendarDays}
          title={staff ? 'Çizelgede kimse yok' : 'Bu hafta vardiya yok'}
          description={staff ? (department !== 'all' ? 'Bu departmanda personel yok.' : 'Ekip kartından ekibinizi ekleyin.') : undefined}
        />
      ) : (
        <>
          {/* Geniş ekran: kişi × gün tablosu */}
          <table className="hidden w-full table-fixed border-collapse xl:table">
            <caption className="sr-only">Haftalık vardiya çizelgesi</caption>
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="w-[220px] px-2 pb-2 text-left align-bottom text-13 font-medium text-muted">{ids.size} kişi</th>
                {days.map((d, i) => (
                  <th key={d} scope="col" className={cn('rounded-t-inner px-1 py-1.5 leading-tight', d === today && 'bg-surface-2')}>
                    <span className={cn('block text-13 font-semibold', d === today ? 'text-accent-text' : 'text-muted')}>{WEEKDAYS[i]}</span>
                    <span className={cn('num block text-xl font-bold', d === today && 'text-accent-text')}>{Number(d.slice(8))}</span>
                    <span className="num block text-xs font-medium text-muted">{hours(sumHours(visible.filter((s) => dayOf(s) === d)))}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => {
                const groupShifts = visible.filter((s) => g.rows.some((r) => r.id === s.staffId));
                return (
                  <Fragment key={g.key}>
                    {g.department && (
                      <tr>
                        <th colSpan={8} scope="colgroup" className="px-2 pt-4 pb-1.5 text-left">
                          <span className="flex items-center gap-2 text-13">
                            <span aria-hidden className="size-2 rounded-full" style={{ background: DEPARTMENT_TONE[g.department].dot }} />
                            <span className="font-bold">{DEPARTMENTS[g.department]}</span>
                            <span className="num font-medium text-muted">{g.rows.length} kişi · {hours(sumHours(groupShifts))} · {money(costOf(groupShifts, byId))}</span>
                          </span>
                        </th>
                      </tr>
                    )}
                    {g.rows.map((r) => {
                      const own = shifts.filter((s) => s.staffId === r.id);
                      return (
                        <tr key={r.id} className="border-b border-line">
                          <th scope="row" className="px-2 py-1.5 text-left">
                            <span className="flex items-center gap-2.5">
                              <Avatar name={r.name} color={r.member?.color} className="size-7" />
                              <span className="min-w-0 flex-1 leading-tight">
                                <span className="block truncate font-semibold">{r.name}</span>
                                {r.member?.title && <span className="block truncate text-xs font-medium text-muted">{r.member.title}</span>}
                              </span>
                              <span className="num shrink-0 text-13 font-semibold text-muted">{hours(sumHours(own))}</span>
                            </span>
                          </th>
                          {days.map((d) => {
                            const list = own.filter((s) => dayOf(s) === d);
                            return (
                              <td key={d} className={cn('space-y-1 px-1 py-1.5 align-middle', d === today && 'bg-surface-2')} data-testid={`cell-${r.name}-${d}`}>
                                {list.map((s) => block(s))}
                                {!list.length && writable && (byId.get(r.id)?.isActive ?? true) && (
                                  <IconButton className="w-full text-muted" label={`${r.name} için ${dayLabel(d)} vardiyası ekle`} onClick={() => onEdit({ staffId: r.id, day: d })}>
                                    <Plus aria-hidden className="size-4" />
                                  </IconButton>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
          {/* Dar ekran: güne göre liste */}
          <div className="space-y-3 xl:hidden">
            {days.map((d, i) => {
              const list = visible.filter((s) => dayOf(s) === d);
              return (
                <section key={d} className="rounded-inner bg-surface-2 p-3">
                  <header className="mb-1 flex min-h-11 items-center justify-between gap-2">
                    <h3 className={cn('text-base font-bold', d === today && 'text-accent-text')}>{WEEKDAYS[i]} {dayLabel(d)}</h3>
                    {writable && (
                      <IconButton label={`${dayLabel(d)} için vardiya ekle`} onClick={() => onEdit({ staffId: '', day: d })}><Plus aria-hidden className="size-4" /></IconButton>
                    )}
                  </header>
                  {list.length ? (
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {list.map((s) => (
                        <li key={s.id} className="flex items-center gap-2">
                          <span className="min-w-0 flex-1 truncate font-semibold">{s.staffName}</span>
                          <span className="w-32 shrink-0">{block(s, true)}</span>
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

      <ConfirmDialog
        open={copying}
        onOpenChange={setCopying}
        title="Geçen hafta kopyalansın mı?"
        description={`${dayLabel(addDays(week, -7))} haftasındaki vardiyalar ${dayLabel(week)} haftasına eklenir. Çakışanlar atlanır.`}
        confirmLabel="Kopyala"
        loading={copy.isPending}
        onConfirm={() => copy.mutate()}
      />
    </Card>
  );
}
