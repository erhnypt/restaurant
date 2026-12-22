import { addDays, businessDate, zonedParts, zonedToUtc } from '@sofra/shared';
import { formatDayMonth, formatNumber } from '../../lib/format';
import type { Department, Shift, StaffColor } from './types';

export const DEPARTMENTS: Record<Department, string> = { kitchen: 'Mutfak', service: 'Servis', bar: 'Bar', management: 'Yönetim' };
export const DEPARTMENT_ORDER: Department[] = ['kitchen', 'service', 'bar', 'management'];
/** Departman rengi: nokta, dolu kart (tile) ve ilerleme çubuğu. */
export const DEPARTMENT_TONE: Record<Department, { tile: 'peach' | 'butter' | 'mint' | 'slate'; chip: 'preparing' | 'new' | 'ready' | 'slate'; dot: string }> = {
  kitchen: { tile: 'peach', chip: 'preparing', dot: 'var(--peach-b)' },
  service: { tile: 'butter', chip: 'new', dot: 'var(--butter-b)' },
  bar: { tile: 'mint', chip: 'ready', dot: 'var(--mint-b)' },
  management: { tile: 'slate', chip: 'slate', dot: 'var(--chart-4)' },
};
export const COLORS: Record<StaffColor, string> = {
  plum: 'Mürdüm', blue: 'Mavi', green: 'Yeşil', amber: 'Kehribar', red: 'Kırmızı', teal: 'Turkuaz', slate: 'Gri', rose: 'Gül',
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

export const WEEKDAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
export const WEEKDAYS_LONG = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
/** Yerel öğlen: gün etiketi saat diliminden etkilenmez. */
export const dayLabel = (day: string) => formatDayMonth(`${day}T12:00:00Z`);
const oneDecimal = (n: number) => formatNumber(Math.round(n * 10) / 10);
/** 7.5 → "7,5 sa" */
export const hours = (h: number) => `${oneDecimal(h)} sa`;
/** Vardiyaların ücret toplamı (kuruş). */
export const costOf = (shifts: Shift[], byId: Map<string, { hourlyWage: number }>) =>
  shifts.reduce((sum, s) => sum + Math.round(hoursOf(s) * (byId.get(s.staffId)?.hourlyWage ?? 0)), 0);
export const sumHours = (shifts: Shift[]) => shifts.reduce((sum, s) => sum + hoursOf(s), 0);
