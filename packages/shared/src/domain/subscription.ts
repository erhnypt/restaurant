import { DEFAULT_TIMEZONE, zonedParts, zonedToUtc } from './businessDate';

export const SUBSCRIPTION_STATUSES = [
  'trialing', 'active', 'past_due', 'read_only', 'suspended', 'cancelled',
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];
export const SUBSCRIPTION_ACCESS = ['full', 'read_only', 'none'] as const;
export type SubscriptionAccess = (typeof SUBSCRIPTION_ACCESS)[number];

export interface SubscriptionInput {
  paidThrough: Date;
  isTrial: boolean;
  cancelAtPeriodEnd: boolean;
  manualSuspendedAt: Date | null;
}

export interface SubscriptionState {
  status: SubscriptionStatus;
  access: SubscriptionAccess;
  /** Bir sonraki durum değişikliğine kalan gün (yukarı yuvarlanır); kapalıysa 0. */
  daysLeft: number;
}

export const PAST_DUE_DAYS = 7;
export const READ_ONLY_DAYS = 14;
export const CANCELLED_READ_ONLY_DAYS = 30;

const DAY = 86_400_000;

/** Abonelik durumunun tek doğruluk kaynağı. İstek anında hesaplanır. */
export function computeSubscription(sub: SubscriptionInput, now: Date): SubscriptionState {
  if (sub.manualSuspendedAt) return { status: 'suspended', access: 'none', daysLeft: 0 };

  const elapsed = now.getTime() - sub.paidThrough.getTime();
  const d = Math.floor(elapsed / DAY);
  const left = (limitDays: number) => Math.max(0, Math.ceil((limitDays * DAY - elapsed) / DAY));

  if (elapsed < 0) return { status: sub.isTrial ? 'trialing' : 'active', access: 'full', daysLeft: left(0) };

  if (sub.cancelAtPeriodEnd) {
    return d < CANCELLED_READ_ONLY_DAYS
      ? { status: 'cancelled', access: 'read_only', daysLeft: left(CANCELLED_READ_ONLY_DAYS) }
      : { status: 'cancelled', access: 'none', daysLeft: 0 };
  }

  if (sub.isTrial) {
    return d < READ_ONLY_DAYS
      ? { status: 'read_only', access: 'read_only', daysLeft: left(READ_ONLY_DAYS) }
      : { status: 'suspended', access: 'none', daysLeft: 0 };
  }

  if (d < PAST_DUE_DAYS) return { status: 'past_due', access: 'full', daysLeft: left(PAST_DUE_DAYS) };
  const end = PAST_DUE_DAYS + READ_ONLY_DAYS;
  return d < end
    ? { status: 'read_only', access: 'read_only', daysLeft: left(end) }
    : { status: 'suspended', access: 'none', daysLeft: 0 };
}

/** Aylık dönem sonu: `anchorDay` korunur, kısa ayda ayın son gününe kırpılır (31 Oca → 28 Şub → 31 Mar). */
export function addBillingMonth(from: Date, anchorDay: number, timeZone = DEFAULT_TIMEZONE): Date {
  const p = zonedParts(from, timeZone);
  const year = p.month === 12 ? p.year + 1 : p.year;
  const month = p.month === 12 ? 1 : p.month + 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return zonedToUtc(
    { year, month, day: Math.min(anchorDay, lastDay), hour: p.hour, minute: p.minute, second: p.second },
    timeZone,
  );
}

export function anchorDayOf(instant: Date, timeZone = DEFAULT_TIMEZONE): number {
  return zonedParts(instant, timeZone).day;
}

/**
 * Ödeme alınınca yeni dönem. trialing/active/past_due: eski `paidThrough`'tan devam;
 * read_only/suspended/cancelled: ödeme gününden. Deneme sonrası ve yeniden başlamada
 * çapa günü dönem başlangıcından alınır.
 */
export function computeRenewal(
  sub: SubscriptionInput & { anchorDay: number },
  paidAt: Date,
  timeZone = DEFAULT_TIMEZONE,
): { periodStart: Date; periodEnd: Date; anchorDay: number } {
  const { status } = computeSubscription(sub, paidAt);
  const continues = status === 'trialing' || status === 'active' || status === 'past_due';
  const periodStart = continues ? sub.paidThrough : paidAt;
  const anchorDay = continues && !sub.isTrial ? sub.anchorDay : anchorDayOf(periodStart, timeZone);
  return { periodStart, periodEnd: addBillingMonth(periodStart, anchorDay, timeZone), anchorDay };
}
