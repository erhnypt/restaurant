/** Abonelik faturalama adımları; saatlik iş ve platform uçları ortak kullanır. */
import { and, eq, sql } from 'drizzle-orm';
import { addVat, computeRenewal, DEFAULT_TIMEZONE, zonedParts } from '@sofra/shared';
import { invoices, subscriptions } from '../db/schema';
import type { Tx } from '../db/withPlatform';

export const INVOICE_LEAD_DAYS = 7;
const DAY = 86_400_000;

export type SubscriptionRow = typeof subscriptions.$inferSelect;
export type BillingResult = 'none' | 'invoiced' | 'rolled';

export async function voidOpenInvoice(tx: Tx, sub: SubscriptionRow): Promise<string | null> {
  const [row] = await tx
    .update(invoices)
    .set({ status: 'void' })
    .where(and(eq(invoices.tenantId, sub.tenantId), eq(invoices.subscriptionId, sub.id), eq(invoices.status, 'open')))
    .returning({ number: invoices.number });
  return row?.number ?? null;
}

/**
 * Gerekiyorsa açık faturayı oluşturur; çağıran abonelik satırını `FOR UPDATE` kilitlemiş olmalı.
 * 0 TL planda fatura açılmaz, dönem kendiliğinden ilerler. `force`: 7 günlük pencereyi bekleme.
 */
export async function ensureBilling(
  tx: Tx,
  sub: SubscriptionRow,
  opts: { planName: string; vatBp: number; now: Date; force?: boolean },
): Promise<BillingResult> {
  const { now } = opts;
  if (sub.cancelAtPeriodEnd || sub.manualSuspendedAt) return 'none';
  const remaining = sub.paidThrough.getTime() - now.getTime();
  const next = computeRenewal(sub, now);

  if (sub.priceMonthly === 0) {
    if (remaining > DAY) return 'none';
    await tx
      .update(subscriptions)
      .set({ paidThrough: next.periodEnd, anchorDay: next.anchorDay, isTrial: false, status: 'active' })
      .where(eq(subscriptions.id, sub.id));
    return 'rolled';
  }

  if (!opts.force && remaining > INVOICE_LEAD_DAYS * DAY) return 'none';
  const [open] = await tx
    .select({ id: invoices.id })
    .from(invoices)
    .where(and(eq(invoices.tenantId, sub.tenantId), eq(invoices.subscriptionId, sub.id), eq(invoices.status, 'open')));
  if (open) return 'none';

  const { rows } = await tx.execute<{ n: string }>(sql`select nextval('invoice_number_seq') as n`);
  await tx.insert(invoices).values({
    tenantId: sub.tenantId,
    subscriptionId: sub.id,
    number: `SFR-${zonedParts(now, DEFAULT_TIMEZONE).year}-${String(rows[0]!.n).padStart(6, '0')}`,
    planName: opts.planName,
    ...addVat(sub.priceMonthly, opts.vatBp),
    periodStart: next.periodStart,
    periodEnd: next.periodEnd,
    dueAt: sub.paidThrough,
  });
  return 'invoiced';
}
