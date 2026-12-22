import { addDays, type reservationStatsResponse } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight } from 'lucide-react';
import { useState } from 'react';
import type { z } from 'zod';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { formatNumber } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { BarTrack, Card, CardTitle, CircleLink, InnerPanel } from '../../ui';
import { money } from '../reports/format';
import { useSales } from './data';
import { costOf, dayLabel, dayOfShift, hours, sumHours, WEEKDAYS, WEEKDAYS_LONG } from './time';
import type { Shift, StaffMember } from './types';

type Stats = z.infer<typeof reservationStatsResponse>;
/** Sütunların en yüksek değerde kapladığı oran (üstte nefes payı). */
const FILL = 0.89;

/** Haftalık vardiya saati (sütun) + misafir (çizgi). Geçmiş kapanan adisyondan, gelecek rezervasyondan. */
export function HoursCovers({ days, today, shifts, byId }: { days: string[]; today: string; shifts: Shift[]; byId: Map<string, StaffMember> }) {
  const { settings, tenant, can } = useSession();
  const [selected, setSelected] = useState(today);
  const sales = useSales(days[0]!, days[6]!);
  const stats = useQuery({
    queryKey: qk.reservations('stats', days[0], days[6]),
    queryFn: () => api.get<Stats>('/reservations/stats', { from: days[0]!, to: days[6]! }),
    enabled: can('reservations.read'),
  });

  const rows = days.map((day, i) => {
    const list = shifts.filter((s) => dayOfShift(s, settings.dayStartHour, tenant.timezone) === day);
    const covers = day <= today
      ? sales.data && (sales.data.days.find((d) => d.date === day)?.covers ?? 0)
      : stats.data && (stats.data.days.find((d) => d.date === day)?.covers ?? 0);
    return { day, index: i, hours: sumHours(list), cost: costOf(list, byId), covers: covers ?? null };
  });
  const maxHours = Math.max(1, ...rows.map((r) => r.hours));
  const maxCovers = Math.max(1, ...rows.map((r) => r.covers ?? 0));
  const x = (i: number) => `${((i + 0.5) / 7) * 100}%`;
  const y = (covers: number) => `${(1 - (covers / maxCovers) * FILL) * 100}%`;
  const current = rows.find((r) => r.day === selected) ?? rows[0]!;
  const name = current.day === today ? 'Bugün' : current.day === addDays(today, -1) ? 'Dün' : current.day === addDays(today, 1) ? 'Yarın' : WEEKDAYS_LONG[current.index]!;

  return (
    <Card className="flex flex-col">
      <CardTitle
        meta={
          <span className="flex items-center gap-3 text-13">
            <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-[3px] bg-peach-strong" />Çizelge saati</span>
            <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-full bg-status-ready" />Misafir</span>
          </span>
        }
        action={can('reports.read') && (
          <CircleLink to="/raporlar" label="Raporlara git">
            <ArrowUpRight aria-hidden className="size-4.5" />
          </CircleLink>
        )}
      >
        Saat ve misafir
      </CardTitle>

      <div className="relative mt-1 min-h-72 flex-1">
        <div className="absolute inset-0 grid grid-cols-7">
          {rows.map((r) => (
            <div key={r.day} className="h-full px-1">
              <BarTrack value={r.hours} max={maxHours / FILL} highlight={r.day === today} className={r.day === selected ? 'h-full ring-1 ring-line-strong ring-inset' : 'h-full'} />
            </div>
          ))}
        </div>
        <svg className="absolute inset-0 size-full overflow-visible text-status-ready" aria-hidden>
          {rows.slice(1).map((r, i) => {
            const prev = rows[i]!;
            if (prev.covers === null || r.covers === null) return null;
            return (
              <line key={r.day} x1={x(i)} y1={y(prev.covers)} x2={x(i + 1)} y2={y(r.covers)} stroke="currentColor" strokeWidth="2" strokeDasharray={r.day > today ? '5 5' : undefined} />
            );
          })}
          {rows.map((r, i) => r.covers !== null && (
            <circle key={r.day} cx={x(i)} cy={y(r.covers)} r="6.5" stroke="var(--ink-navy)" strokeWidth="6" paintOrder="stroke" fill="currentColor" />
          ))}
          {rows.map((r, i) => r.covers !== null && r.day > today && (
            <circle key={r.day} cx={x(i)} cy={y(r.covers)} r="3.5" fill="var(--ink-navy)" />
          ))}
        </svg>
        <div className="absolute inset-0 grid grid-cols-7">
          {rows.map((r) => (
            <button
              key={r.day}
              type="button"
              className="rounded-inner"
              aria-pressed={r.day === selected}
              aria-label={`${WEEKDAYS_LONG[r.index]} ${dayLabel(r.day)}: ${hours(r.hours)} çizelgede${r.covers === null ? '' : `, ${r.covers} misafir`}`}
              onClick={() => setSelected(r.day)}
            />
          ))}
        </div>
      </div>

      <ul aria-hidden className="mt-2 grid grid-cols-7 text-center">
        {rows.map((r) => (
          <li key={r.day} className="leading-tight">
            <p className={r.day === today ? 'text-13 font-bold text-accent-text' : 'text-13 font-bold'}>{WEEKDAYS[r.index]}</p>
            <p className="num mt-0.5 text-13 font-semibold whitespace-nowrap">{hours(r.hours)}</p>
            <p className="num text-xs text-muted">{r.covers === null ? '—' : `${formatNumber(r.covers)} kişi`}</p>
          </li>
        ))}
      </ul>

      <InnerPanel className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-13 text-muted" aria-live="polite">
        <span className="font-bold text-text">{name}</span>
        <span className="num"><b className="text-text">{hours(current.hours)}</b> çizelgede · {money(current.cost)}</span>
        {current.covers !== null && (
          <>
            <span className="num">
              <b className="text-text">{formatNumber(current.covers)}</b> {current.day > today ? 'rezerve misafir' : 'misafir'}
              {current.day === today && <span className="text-status-new"> şu ana dek</span>}
            </span>
            {current.hours > 0 && <span className="num"><b className="text-text">{formatNumber(Math.round((current.covers / current.hours) * 10) / 10)}</b> misafir/işçilik saati</span>}
          </>
        )}
      </InnerPanel>
    </Card>
  );
}
