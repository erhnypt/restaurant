import { Coffee } from 'lucide-react';
import { useSession } from '../../app/session';
import { formatDuration } from '../../lib/format';
import { Avatar, Card, CardTitle, EmptyState, ProgressBar } from '../../ui';
import { money } from '../reports/format';
import { clock, DEPARTMENT_TONE } from './time';
import type { Shift, StaffMember } from './types';

export interface OnShiftRow { shift: Shift; member: StaffMember }

export function OnShift({ rows, now }: { rows: OnShiftRow[]; now: number }) {
  const { tenant } = useSession();
  const rate = rows.reduce((sum, r) => sum + r.member.hourlyWage, 0);
  return (
    <Card className="flex flex-col">
      <CardTitle meta={<span className="num">{rows.length} kişi · {money(rate)}/sa</span>} to="/personel?sekme=cizelge" toLabel="Vardiya çizelgesine git">
        Şu an vardiyada
      </CardTitle>
      {!rows.length ? (
        <EmptyState icon={Coffee} title="Şu an vardiyada kimse yok" className="flex-1 justify-center" />
      ) : (
        <ul className="grid content-start gap-x-6 sm:grid-cols-2" aria-label="Şu an vardiyada olanlar">
          {rows.map(({ shift, member }) => {
            const start = Date.parse(shift.startsAt);
            const end = Date.parse(shift.endsAt);
            const left = Math.max(1, Math.ceil((end - now) / 60_000));
            const tone = DEPARTMENT_TONE[member.department];
            return (
              <li key={shift.id} className="border-b border-line px-0.5 pt-2.5 pb-3 last:border-0 sm:[&:nth-last-child(2):nth-child(odd)]:border-0">
                <div className="flex items-center gap-3">
                  <Avatar name={member.name} color={member.color} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{member.name}</p>
                    <p className="flex items-center gap-1.5 text-13 text-muted">
                      <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: tone.dot }} />
                      <span className="truncate">{member.title ?? '—'}</span>
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="num text-13 font-semibold">{clock(shift.startsAt, tenant.timezone)} – {clock(shift.endsAt, tenant.timezone)}</p>
                    <p className="num text-13 text-muted">{formatDuration(left)} kaldı</p>
                  </div>
                </div>
                <ProgressBar className="mt-2" value={now - start} max={end - start} tone={tone.tile} label={`${member.name} vardiya ilerlemesi`} />
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
