export const RESERVATION_STATUSES = ['pending', 'confirmed', 'seated', 'completed', 'no_show', 'cancelled'] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

const ALLOWED: Record<ReservationStatus, readonly ReservationStatus[]> = {
  pending: ['confirmed', 'seated', 'cancelled'],
  confirmed: ['seated', 'no_show', 'cancelled'],
  no_show: ['confirmed'],
  seated: ['completed'],
  completed: [],
  cancelled: [],
};

export function canTransitionReservation(from: ReservationStatus, to: ReservationStatus): boolean {
  return ALLOWED[from].includes(to);
}

/** Masayı bloke eden durumlar (DB'deki EXCLUDE kısıtıyla aynı). */
export const BLOCKING_RESERVATION_STATUSES: readonly ReservationStatus[] = ['pending', 'confirmed', 'seated'];

/** Tamamlanırken bitiş zamanı: ters aralığı önlemek için en az başlangıç + 1 dk. */
export function completedEndsAt(startsAt: Date, now: Date): Date {
  return new Date(Math.max(now.getTime(), startsAt.getTime() + 60_000));
}
