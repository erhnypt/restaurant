import type { Channel } from '@sofra/shared';
import { formatDayMonth } from '../../lib/format';

export const CHANNEL_LABELS: Record<Channel, string> = { dine_in: 'Salon', takeaway: 'Gel-al', delivery: 'Paket servis' };
export const dayLabel = (day: string) => formatDayMonth(`${day}T12:00:00Z`);
const whole = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0, minimumFractionDigits: 0 });
/** Kuruşsuz tutar: dar kutucuklara sığar. */
export const money = (kurus: number) => whole.format(kurus / 100);
