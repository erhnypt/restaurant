export const DEFAULT_TIMEZONE = 'Europe/Istanbul';
export const DEFAULT_DAY_START_HOUR = 5;

export interface ZonedParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

export function zonedParts(instant: Date, timeZone = DEFAULT_TIMEZONE): ZonedParts {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, f);
  }
  const p: Record<string, number> = {};
  for (const part of f.formatToParts(instant)) if (part.type !== 'literal') p[part.type] = Number(part.value);
  return { year: p.year!, month: p.month!, day: p.day!, hour: p.hour!, minute: p.minute!, second: p.second! };
}

/** Verilen saat dilimindeki duvar saatini UTC anına çevirir. */
export function zonedToUtc(
  parts: { year: number; month: number; day: number; hour?: number; minute?: number; second?: number },
  timeZone = DEFAULT_TIMEZONE,
): Date {
  const wall = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour ?? 0, parts.minute ?? 0, parts.second ?? 0);
  const offsetAt = (t: number) => {
    const z = zonedParts(new Date(t), timeZone);
    return Date.UTC(z.year, z.month - 1, z.day, z.hour, z.minute, z.second) - t;
  };
  const first = wall - offsetAt(wall);
  return new Date(wall - offsetAt(first));
}

export function formatDay(year: number, month: number, day: number): string {
  return new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** İş günü: yerel saat `dayStartHour`'dan küçükse bir önceki güne yazılır. */
export function businessDate(
  instant: Date,
  dayStartHour = DEFAULT_DAY_START_HOUR,
  timeZone = DEFAULT_TIMEZONE,
): string {
  const p = zonedParts(instant, timeZone);
  const day = formatDay(p.year, p.month, p.day);
  return p.hour < dayStartHour ? addDays(day, -1) : day;
}

/** İş gününün UTC aralığı [from, to). */
export function businessDayRange(
  day: string,
  dayStartHour = DEFAULT_DAY_START_HOUR,
  timeZone = DEFAULT_TIMEZONE,
): { from: Date; to: Date } {
  const at = (d: string) => {
    const [year, month, dd] = d.split('-').map(Number) as [number, number, number];
    return zonedToUtc({ year, month, day: dd, hour: dayStartHour }, timeZone);
  };
  return { from: at(day), to: at(addDays(day, 1)) };
}
