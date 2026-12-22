import { Pencil, Plus, Users } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '../../app/session';
import { cn } from '../../lib/cn';
import { Avatar, Button, Card, Checkbox, Chip, CircleButton, EmptyState, InnerPanel, SearchInput } from '../../ui';
import { money } from '../reports/format';
import { costOf, DEPARTMENT_ORDER, DEPARTMENT_TONE, DEPARTMENTS, hours, sumHours } from './time';
import type { Shift, StaffMember } from './types';

/** Ekip kartı; "Bu hafta" ve "Hakediş" içinde bulunulan haftanın planlanan vardiyalarıdır. */
export function Team({ staff, shifts, department, onEdit }: {
  staff: StaffMember[]; shifts: Shift[]; department: string; onEdit: (member: StaffMember | 'new') => void;
}) {
  const { canWrite } = useSession();
  const [search, setSearch] = useState('');
  const [inactive, setInactive] = useState(false);
  const term = search.trim().toLocaleLowerCase('tr-TR');
  const byId = new Map(staff.map((s) => [s.id, s]));
  const rows = staff
    .filter((s) => (inactive || s.isActive) && (department === 'all' || s.department === department) && (!term || s.name.toLocaleLowerCase('tr-TR').includes(term)))
    .sort((a, b) => DEPARTMENT_ORDER.indexOf(a.department) - DEPARTMENT_ORDER.indexOf(b.department) || b.hourlyWage - a.hourlyWage);
  return (
    <Card>
      <header className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="text-base font-semibold">Ekip</h2>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2.5">
          {staff.some((s) => !s.isActive) && <Checkbox checked={inactive} onCheckedChange={setInactive}>Pasifler</Checkbox>}
          <SearchInput className="w-full sm:w-64" aria-label="Ekipte ara" placeholder="Ekipte ara" value={search} onChange={(e) => setSearch(e.target.value)} />
          {canWrite('staff.write') && <Button icon={<Plus className="size-4" />} onClick={() => onEdit('new')}>Personel ekle</Button>}
        </div>
      </header>
      {!rows.length ? (
        <EmptyState icon={Users} title={staff.length ? 'Bu filtrede kimse yok' : 'Henüz personel yok'} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-label="Personel">
          {rows.map((s) => {
            const week = shifts.filter((x) => x.staffId === s.id);
            const tone = DEPARTMENT_TONE[s.department];
            return (
              <li key={s.id}>
                <InnerPanel className="h-full rounded-tile border border-line p-3.5">
                  <div className="flex items-start gap-3">
                    <Avatar name={s.name} color={s.color} online={s.onShift} className={cn('size-[50px] rounded-[14px] text-base', !s.isActive && 'opacity-60')} />
                    <div className="min-w-0 flex-1 pt-1">
                      <p className="truncate font-semibold">{s.name}{s.onShift && <span className="sr-only"> (vardiyada)</span>}</p>
                      <p className="truncate text-13 text-muted">{s.title ?? s.phone ?? '—'}</p>
                    </div>
                    {canWrite('staff.write') && (
                      <CircleButton label={`${s.name} düzenle`} onClick={() => onEdit(s)}>
                        <Pencil aria-hidden className="size-4" />
                      </CircleButton>
                    )}
                  </div>
                  <div className="mt-2.5 flex gap-2">
                    <Chip tone={tone.chip}>{DEPARTMENTS[s.department]}</Chip>
                    {!s.isActive && <Chip>Pasif</Chip>}
                  </div>
                  <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-2.5">
                    <div><dt className="text-xs text-muted">Ücret</dt><dd className="num font-bold whitespace-nowrap">{money(s.hourlyWage)}/sa</dd></div>
                    <div><dt className="text-xs text-muted">Bu hafta</dt><dd className="num font-bold">{hours(sumHours(week))}</dd></div>
                    <div><dt className="text-xs text-muted">Hakediş</dt><dd className="num font-bold">{money(costOf(week, byId))}</dd></div>
                  </dl>
                </InnerPanel>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
