import { WEEKDAY_KEYS, type OpeningHours } from '@sofra/shared';
import { useEffect, useState } from 'react';
import { cn } from '../../lib/cn';
import { useSession } from '../session';

/** İşletme saat diliminde gün (0=Pzt) ve "SS:DD". */
function localNow(timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return { day: WEEKDAY_KEYS.indexOf(get('weekday').toLowerCase() as (typeof WEEKDAY_KEYS)[number]), time: `${get('hour')}:${get('minute')}` };
}

/** Gece yarısını geçen aralık (kapanış ≤ açılış) ertesi güne sarkar. */
function isOpen(hours: OpeningHours, day: number, time: string) {
  const today = hours[WEEKDAY_KEYS[day]!] ?? [];
  const yesterday = hours[WEEKDAY_KEYS[(day + 6) % 7]!] ?? [];
  return (
    today.some((s) => (s.close > s.open ? time >= s.open && time < s.close : time >= s.open)) ||
    yesterday.some((s) => s.close <= s.open && time < s.close)
  );
}

export function Clock() {
  const { tenant, settings } = useSession();
  const [now, setNow] = useState(() => localNow(tenant.timezone));
  useEffect(() => {
    const id = setInterval(() => setNow(localNow(tenant.timezone)), 15_000);
    return () => clearInterval(id);
  }, [tenant.timezone]);
  const open = isOpen(settings.openingHours, now.day, now.time);
  const state = open ? 'Açık' : 'Kapalı';
  return (
    <span title={state} className="tabs-surface hidden h-[42px] shrink-0 items-center gap-2 rounded-full px-4 font-bold md:inline-flex">
      <span aria-hidden className={cn('size-2.5 rounded-full', open ? 'bg-mint-strong' : 'bg-(--chart-context)')} />
      <time className="num">{now.time}</time>
      <span className="sr-only">{state}</span>
    </span>
  );
}
