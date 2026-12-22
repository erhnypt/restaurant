import { addDays, businessDate, zonedParts, zonedToUtc } from '@sofra/shared';
import type { Department, Shift, StaffColor } from './types';

export const DEPARTMENTS: Record<Department, string> = { kitchen: 'Mutfak', service: 'Servis', bar: 'Bar', management: 'Yönetim' };
export const COLORS: Record<StaffColor, { label: string; var: string }> = {
  plum: { label: 'Mürdüm', var: 'var(--primary)' },
  blue: { label: 'Mavi', var: 'var(--status-new)' },
  green: { label: 'Yeşil', var: 'var(--status-ready)' },
  amber: { label: 'Kehribar', var: 'var(--status-preparing)' },
  red: { label: 'Kırmızı', var: 'var(--status-late)' },
  teal: { label: 'Turkuaz', var: 'var(--chart-3)' },
  slate: { label: 'Gri', var: 'var(--chart-context)' },
  rose: { label: 'Gül', var: 'var(--chart-1)' },
};

/** Haftanın pazartesisi. */
export const mondayOf = (day: string) => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));

export const hoursOf = (s: Pick<Shift, 'startsAt' | 'endsAt' | 'breakMin'>) =>
  Math.max(0, (Date.parse(s.endsAt) - Date.parse(s.startsAt)) / 3_600_000 - s.breakMin / 60);

const pad = (n: number) => String(n).padStart(2, '0');
export const clock = (iso: string, timeZone: string) => {
  const p = zonedParts(new Date(iso), timeZone);
  return `${pad(p.hour)}:${pad(p.minute)}`;
};

/**
 * İş günü + duvar saatleri → ISO. Gün başlangıcından önceki başlangıç gece yarısından sonrasıdır;
 * bitiş başlangıçtan küçük/eşitse ertesi güne geçer.
 */
export function shiftTimes(day: string, start: string, end: string, dayStartHour: number, timeZone: string) {
  const at = (date: string, time: string) => {
    const [year, month, d] = date.split('-').map(Number) as [number, number, number];
    const [hour, minute] = time.split(':').map(Number) as [number, number];
    return zonedToUtc({ year, month, day: d, hour, minute }, timeZone);
  };
  const startDay = Number(start.slice(0, 2)) < dayStartHour ? addDays(day, 1) : day;
  const startsAt = at(startDay, start);
  let endsAt = at(startDay, end);
  if (endsAt <= startsAt) endsAt = at(addDays(startDay, 1), end);
  return { startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() };
}

export const dayOfShift = (s: Shift, dayStartHour: number, timeZone: string) => businessDate(new Date(s.startsAt), dayStartHour, timeZone);
