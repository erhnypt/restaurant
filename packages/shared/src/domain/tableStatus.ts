export const TABLE_STATUSES = ['bill', 'dining', 'seated', 'cleaning', 'reserved', 'free'] as const;
export type TableStatus = (typeof TABLE_STATUSES)[number];

export const RESERVED_WINDOW_MIN = 90;

/** Masa durumu saklanmaz, türetilir. */
export function deriveTableStatus(input: {
  openCheck: { billRequestedAt: Date | string | null; orderCount: number } | null;
  needsCleaning: boolean;
  nextReservationAt: Date | string | null;
  now: Date;
}): TableStatus {
  const { openCheck, needsCleaning, nextReservationAt, now } = input;
  if (openCheck?.billRequestedAt) return 'bill';
  if (openCheck && openCheck.orderCount > 0) return 'dining';
  if (openCheck) return 'seated';
  if (needsCleaning) return 'cleaning';
  if (nextReservationAt && new Date(nextReservationAt).getTime() - now.getTime() <= RESERVED_WINDOW_MIN * 60_000) {
    return 'reserved';
  }
  return 'free';
}
