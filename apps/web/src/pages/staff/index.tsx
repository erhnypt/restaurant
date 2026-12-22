import { addDays, businessDate } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Banknote, CalendarPlus, Clock, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { FeatureGate } from '../../app/gates';
import { useSession } from '../../app/session';
import { PageStats } from '../../app/shell/PageHead';
import { api } from '../../lib/api';
import { formatNumber } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { Button, ErrorState, FilterChips, HeadStat, PageSkeleton } from '../../ui';
import { money } from '../reports/format';
import { useNow, useSales, useShiftWeek } from './data';
import { ShiftDrawer, StaffDrawer, type Editing } from './Drawers';
import { HoursCovers } from './HoursCovers';
import { OnShift, type OnShiftRow } from './OnShift';
import { Rota } from './Rota';
import { Team } from './Team';
import { DEPARTMENT_ORDER, DEPARTMENT_TONE, DEPARTMENTS, dayOfShift, hoursOf, mondayOf, sumHours } from './time';
import type { Shift, StaffMember } from './types';

/** "%17'si", "%40'ı": iyelik eki sayının okunuşuna göre. */
const percentOfIt = (n: number) => {
  const ones = ['', 'i', 'si', 'ü', 'ü', 'i', 'sı', 'si', 'i', 'u'];
  const tens = ['ı', 'u', 'si', 'u', 'ı', 'si', 'ı', 'i', 'i', 'ı'];
  return `%${formatNumber(n)}'${n % 10 ? ones[n % 10] : n && n % 100 === 0 ? 'ü' : tens[(n / 10) % 10]}`;
};

function useToday() {
  const { settings, tenant } = useSession();
  return businessDate(new Date(), settings.dayStartHour, tenant.timezone);
}

function Manager({ staff }: { staff: StaffMember[] }) {
  const { settings, tenant, canWrite } = useSession();
  const [params] = useSearchParams();
  const today = useToday();
  const now = useNow();
  const week = mondayOf(today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const q = useShiftWeek(week, days[6]!);
  const todaySales = useSales(today, today);
  const [department, setDepartment] = useState('all');
  const [shift, setShift] = useState<Editing | null>(null);
  const [member, setMember] = useState<StaffMember | 'new' | null>(null);
  const rota = useRef<HTMLDivElement>(null);
  const team = useRef<HTMLDivElement>(null);

  // `?sekme=personel` ekip kartına, `?sekme=cizelge` çizelgeye kaydırır.
  const section = params.get('sekme');
  const loaded = !q.isPending;
  useEffect(() => {
    const target = section === 'personel' ? team.current : section === 'cizelge' ? rota.current : null;
    if (loaded) target?.scrollIntoView({ block: 'start' });
  }, [section, loaded]);

  if (q.isPending) return <PageSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const shifts = q.data.data;
  const byId = new Map(staff.map((s) => [s.id, s]));
  const active = staff.filter((s) => s.isActive);

  const onShift: OnShiftRow[] = shifts
    .filter((s) => Date.parse(s.startsAt) <= now && Date.parse(s.endsAt) > now)
    .flatMap((s: Shift) => {
      const m = byId.get(s.staffId);
      return m ? [{ shift: s, member: m }] : [];
    })
    .sort((a, b) => DEPARTMENT_ORDER.indexOf(a.member.department) - DEPARTMENT_ORDER.indexOf(b.member.department) || a.member.name.localeCompare(b.member.name, 'tr'));

  // Bugünkü vardiyaların geçen kısmı (mola orantılı düşülür).
  const labor = shifts
    .filter((s) => dayOfShift(s, settings.dayStartHour, tenant.timezone) === today)
    .reduce((sum, s) => {
      const length = Date.parse(s.endsAt) - Date.parse(s.startsAt);
      const share = length > 0 ? Math.min(1, Math.max(0, (now - Date.parse(s.startsAt)) / length)) : 0;
      return sum + Math.round(share * hoursOf(s) * (byId.get(s.staffId)?.hourlyWage ?? 0));
    }, 0);
  const revenue = todaySales.data?.total;

  return (
    <div className="space-y-4">
      <PageStats>
        <HeadStat icon={Users} value={onShift.length} label="Şu an vardiyada" />
        <HeadStat
          icon={Banknote}
          value={money(labor)}
          label="Bugünkü işçilik, şu ana dek"
          badge={revenue ? `cironun ${percentOfIt(Math.round((labor / revenue) * 100))}` : undefined}
          badgeTone="preparing"
        />
        <HeadStat icon={Clock} value={formatNumber(Math.round(sumHours(shifts)))} label="Bu haftaki saat" />
      </PageStats>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <FilterChips
          label="Departman"
          value={department}
          onValueChange={setDepartment}
          options={[
            { value: 'all', label: 'Herkes', count: active.length },
            ...DEPARTMENT_ORDER.map((d) => ({ value: d, label: DEPARTMENTS[d], dot: DEPARTMENT_TONE[d].dot, count: active.filter((s) => s.department === d).length })),
          ]}
        />
        {canWrite('staff.write') && (
          <Button variant="primary" className="ml-auto" icon={<CalendarPlus aria-hidden className="size-4" />} disabled={!active.length} onClick={() => setShift({ staffId: '', day: today })}>
            Vardiya ekle
          </Button>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,743fr)_minmax(0,526fr)]">
        <OnShift rows={onShift.filter((r) => department === 'all' || r.member.department === department)} now={now} />
        <HoursCovers days={days} today={today} shifts={shifts} byId={byId} />
      </div>
      <div ref={rota} className="scroll-mt-16">
        <Rota today={today} staff={staff} department={department} onEdit={setShift} />
      </div>
      <div ref={team} className="scroll-mt-16">
        <Team staff={staff} shifts={shifts} department={department} onEdit={setMember} />
      </div>

      {shift && <ShiftDrawer editing={shift} staff={staff} onClose={() => setShift(null)} />}
      {member && <StaffDrawer member={member === 'new' ? null : member} onClose={() => setMember(null)} />}
    </div>
  );
}

function Staff() {
  const { can } = useSession();
  const manager = can('staff.read');
  const today = useToday();
  const staff = useQuery({
    queryKey: qk.staff('list'),
    queryFn: () => api.get<{ data: StaffMember[] }>('/staff'),
    enabled: manager,
  });
  if (!manager) return <Rota today={today} onEdit={() => undefined} />;
  if (staff.isPending) return <PageSkeleton />;
  if (staff.isError) return <ErrorState error={staff.error} onRetry={() => void staff.refetch()} />;
  return <Manager staff={staff.data.data} />;
}

export default function StaffPage() {
  return (
    <FeatureGate feature="staff">
      <Staff />
    </FeatureGate>
  );
}
