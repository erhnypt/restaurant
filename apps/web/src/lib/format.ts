import { formatTRY } from '@sofra/shared';

const TZ = 'Europe/Istanbul';
const fmt = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('tr-TR', { timeZone: TZ, ...options });
const date = fmt({ day: 'numeric', month: 'short', year: 'numeric' });
const dayMonth = fmt({ day: 'numeric', month: 'short' });
const time = fmt({ hour: '2-digit', minute: '2-digit' });
const dateTime = fmt({ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const number = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 3 });

type When = string | number | Date;
export const formatDate = (v: When) => date.format(new Date(v));
export const formatDayMonth = (v: When) => dayMonth.format(new Date(v));
export const formatTime = (v: When) => time.format(new Date(v));
export const formatDateTime = (v: When) => dateTime.format(new Date(v));
export const formatNumber = (n: number) => number.format(n);
export const formatMoney = (kurus: number) => formatTRY(kurus);
/** 125 → "2 sa 5 dk" */
export const formatDuration = (min: number) =>
  min < 60 ? `${min} dk` : `${Math.floor(min / 60)} sa${min % 60 ? ` ${min % 60} dk` : ''}`;
