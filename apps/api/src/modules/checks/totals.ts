/** Adisyon kilidi, toplamlar ve otomatik kapanış. */
import { and, eq, isNull, ne } from 'drizzle-orm';
import { completedEndsAt, computeCheckTotals } from '@sofra/shared';
import { checks, diningTables, orderItems, orders, payments, reservations, tenantSettings } from '../../db/schema';
import { AppError, found } from '../../lib/errors';
import { notify } from '../../lib/notify';
import type { Ctx } from './context';

export async function lockCheck({ tx }: Ctx, id: string) {
  const [row] = await tx.select().from(checks).where(eq(checks.id, id)).for('update');
  return found(row);
}

/** Adisyon kilitliyken çağırın. `discount` verilmezse kayıtlı indirim korunur. */
export async function recomputeTotals(ctx: Ctx, checkId: string, discount?: number): Promise<void> {
  const { tx } = ctx;
  const check = await lockCheck(ctx, checkId);
  const lines = await tx
    .select({ qty: orderItems.qty, unitPrice: orderItems.unitPrice, vatRateBp: orderItems.vatRateBp })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(and(eq(orders.checkId, checkId), ne(orders.status, 'cancelled'), isNull(orderItems.voidedAt)));
  const requested = discount ?? check.discountRequested;
  const before = computeCheckTotals(lines, requested);
  // Puan, indirimden sonra kalan tutarı aşamaz; aşan kısım müşteriye geri döner.
  const unit = check.pointValue;
  const points = unit ? Math.min(check.pointsRedeemed, Math.floor((before.subtotal - before.discount) / unit)) : 0;
  const totals = points ? computeCheckTotals(lines, before.discount + points * unit) : before;
  if (totals.total < check.paidTotal) {
    throw new AppError('CONFLICT', { message: 'Toplam, alınan ödemenin altına düşüyor. Önce ödemeyi iptal edin.' });
  }
  await tx
    .update(checks)
    .set({
      subtotal: totals.subtotal,
      discount: totals.discount,
      discountRequested: requested,
      pointsRedeemed: points,
      total: totals.total,
      taxTotal: totals.taxTotal,
    })
    .where(eq(checks.id, checkId));
}

export async function recomputePaid(ctx: Ctx, checkId: string): Promise<void> {
  const rows = await ctx.tx
    .select({ amount: payments.amount })
    .from(payments)
    .where(and(eq(payments.checkId, checkId), isNull(payments.voidedAt)));
  await ctx.tx
    .update(checks)
    .set({ paidTotal: rows.reduce((sum, p) => sum + p.amount, 0) })
    .where(eq(checks.id, checkId));
}

/** Bağlı oturan rezervasyonu tamamlar. */
export async function completeReservation(ctx: Ctx, reservationId: string | null): Promise<void> {
  if (!reservationId) return;
  const [r] = await ctx.tx.select().from(reservations).where(eq(reservations.id, reservationId)).for('update');
  if (r?.status !== 'seated') return;
  await ctx.tx
    .update(reservations)
    .set({ status: 'completed', endsAt: completedEndsAt(r.startsAt, new Date()) })
    .where(eq(reservations.id, r.id));
  await notify(ctx.tx, ctx.tenant.id, 'reservations', r.id);
}

/** Adisyonu iptal edilen oturmuş rezervasyon gerçekleşmemiş sayılır. */
export async function cancelReservation(ctx: Ctx, reservationId: string | null): Promise<void> {
  if (!reservationId) return;
  const [r] = await ctx.tx.select().from(reservations).where(eq(reservations.id, reservationId)).for('update');
  if (r?.status !== 'seated') return;
  await ctx.tx.update(reservations).set({ status: 'cancelled' }).where(eq(reservations.id, r.id));
  await notify(ctx.tx, ctx.tenant.id, 'reservations', r.id);
}

/** Tamamı ödenmiş ve en az bir fişi servis edilip hepsi servis/iptal olan adisyon kapanır. */
export async function maybeCloseCheck(ctx: Ctx, checkId: string): Promise<void> {
  const { tx, tenant } = ctx;
  const check = await lockCheck(ctx, checkId);
  if (check.status !== 'open' || check.paidTotal !== check.total) return;
  const rows = await tx.select({ status: orders.status }).from(orders).where(eq(orders.checkId, checkId));
  if (!rows.some((o) => o.status === 'served')) return;
  if (rows.some((o) => o.status !== 'served' && o.status !== 'cancelled')) return;

  let pointsEarned = 0;
  if (check.guestId) {
    const [settings] = await tx.select({ per100: tenantSettings.loyaltyPointsPer100 }).from(tenantSettings);
    // 100 TL = 10.000 kuruş; kullanılan puanla ödenen kısım puan kazandırmaz (toplamdan düşülmüştür).
    pointsEarned = Math.floor((check.total * (settings?.per100 ?? 0)) / 10_000);
  }
  await tx.update(checks).set({ status: 'closed', closedAt: new Date(), pointsEarned }).where(eq(checks.id, checkId));
  if (check.tableId) {
    await tx.update(diningTables).set({ needsCleaning: true }).where(eq(diningTables.id, check.tableId));
  }
  await completeReservation(ctx, check.reservationId);
  await notify(tx, tenant.id, 'checks', checkId);
  await notify(tx, tenant.id, 'floor', check.tableId);
}
