import type { Station } from '@sofra/shared';
import { formatNumber } from '../../lib/format';

export const STATION_LABELS: Record<Station, string> = {
  hot: 'Sıcak', cold: 'Soğuk', grill: 'Izgara', oven: 'Fırın', bar: 'Bar', dessert: 'Tatlı',
};
/** Baz puan → "%32,5". */
export const percent = (bp: number) => `%${formatNumber(Math.round(bp / 10) / 10)}`;
