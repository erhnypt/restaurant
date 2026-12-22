import { and, asc, eq, gt, inArray, isNull, lt, lte, ne } from 'drizzle-orm';
import type { z } from 'zod';
import {
  BLOCKING_RESERVATION_STATUSES, canTransitionReservation, RESERVED_WINDOW_MIN, type Check, type CheckSummary, type checkCreateBody,
  type checkUpdateBody, type PaymentMethod,
} from '@sofra/shared';
import {
  checks, diningTables, guests, orders, payments, reservations, staffMembers,
} from '../../db/schema';
import { nextCounter } from '../../lib/counters';
import { AppError, found } from '../../lib/errors';
import { notify } from '../../lib/notify';
import { iso } from '../../lib/serialize';
import { loadOrders } from '../orders/service';
import { invalid, phoneOrFail, record, settingsOf, today, type Ctx } from './context';
import { pointBalances } from './points';
import { cancelReservation, lockCheck, maybeCloseCheck, recomputePaid, recomputeTotals } from './totals';

type CheckRow = typeof checks.$inferSelect;

export function toSummary(c: CheckRow, tableLabel: string | null, serverName: string | null): CheckSummary {
  return {
    id: c.id,
    number: c.number,
    businessDate: c.businessDate,
    channel: c.channel,
    status: c.status,
    tableId: c.tableId,
    tableLabel,
    guestId: c.guestId,
    reservationId: c.reservationId,
    customerName: c.customerName,
    customerPhone: c.customerPhone,
    deliveryAddress: c.deliveryAddress,
    serverStaffId: c.serverStaffId,
    serverName,
    partySize: c.partySize,
    openedAt: iso(c.openedAt),
    billRequestedAt: iso(c.billRequestedAt),
    closedAt: iso(c.closedAt),
    subtotal: c.subtotal,
    discount: c.discount,
    discountReason: c.discountReason,
    total: c.total,
    taxTotal: c.taxTotal,
    paidTotal: c.paidTotal,
    pointsEarned: c.pointsEarned,
    pointsRedeemed: c.pointsRedeemed,
    pointsDiscount: c.pointsRedeemed * c.pointValue,
  };
}

export function selectChecks({ tx }: Ctx) {
  return tx
    .select({ check: checks, tableLabel: diningTables.label, serverName: staffMembers.name })
    .from(checks)
    .leftJoin(diningTables, eq(diningTables.id, checks.tableId))
    .leftJoin(staffMembers, eq(staffMembers.id, checks.serverStaffId))
    .$dynamic();
}

export async function getCheck(ctx: Ctx, id: string): Promise<Check> {
  const [row] = await selectChecks(ctx).where(eq(checks.id, id));
  const { check, tableLabel, serverName } = found(row);
  const paid = await ctx.tx
    .select()
    .from(payments)
    .where(eq(payments.checkId, id))
    .orderBy(asc(payments.createdAt), asc(payments.id));
  return {
    ...toSummary(check, tableLabel, serverName),
    orders: await loadOrders(ctx, { where: eq(orders.checkId, id) }),
    payments: paid.map((p) => ({
      id: p.id,
      method: p.method,
      amount: p.amount,
      receivedBy: p.receivedBy,
      createdAt: iso(p.createdAt),
      voidedAt: iso(p.voidedAt),
    })),
  };
}

/**
 * Masayı kilitler (eşzamanlı oturtmalar sıraya girer), dolu ve yakın rezervasyon denetimi yapar.
 */
async function claimTable(ctx: Ctx, tableId: string, opts: { force?: boolean; reservationId?: string | null }) {
  const [table] = await ctx.tx.select().from(diningTables).where(eq(diningTables.id, tableId)).for('update');
  if (!table || !table.isActive) throw new AppError('INVALID_REFERENCE', { details: { tableId } });
  const [open] = await ctx.tx
    .select({ id: checks.id })
    .from(checks)
    .where(and(eq(checks.tableId, tableId), eq(checks.status, 'open')));
  if (open) throw new AppError('TABLE_OCCUPIED');
  if (!opts.force) {
    const now = new Date();
    const [soon] = await ctx.tx
      .select({ id: reservations.id, startsAt: reservations.startsAt })
      .from(reservations)
      .where(
        and(
          eq(reservations.tableId, tableId),
          inArray(reservations.status, ['pending', 'confirmed']),
          lte(reservations.startsAt, new Date(now.getTime() + RESERVED_WINDOW_MIN * 60_000)),
          gt(reservations.endsAt, now),
          opts.reservationId ? ne(reservations.id, opts.reservationId) : undefined,
        ),
      )
      .orderBy(asc(reservations.startsAt))
      .limit(1);
    if (soon) {
      throw new AppError('TABLE_RESERVED_SOON', { details: { reservationId: soon.id, startsAt: iso(soon.startsAt) } });
    }
  }
  return table;
}

/** Rezervasyonun saat aralığıyla aynı masada çakışan başka rezervasyon (DB'deki EXCLUDE kısıtının karşılığı). */
async function tableClash({ tx }: Ctx, tableId: string, r: { id: string; startsAt: Date; endsAt: Date }) {
  const [other] = await tx
    .select({ id: reservations.id, startsAt: reservations.startsAt })
    .from(reservations)
    .where(
      and(
        eq(reservations.tableId, tableId),
        inArray(reservations.status, [...BLOCKING_RESERVATION_STATUSES]),
        ne(reservations.id, r.id),
        lt(reservations.startsAt, r.endsAt),
        gt(reservations.endsAt, r.startsAt),
      ),
    )
    .orderBy(asc(reservations.startsAt))
    .limit(1);
  return other;
}

export type OpenCheckInput = z.infer<typeof checkCreateBody>;

async function activeGuest({ tx }: Ctx, id: string) {
  const [row] = await tx.select().from(guests).where(eq(guests.id, id));
  if (!row || row.anonymizedAt) throw new AppError('INVALID_REFERENCE', { details: { guestId: id } });
  return row;
}

/** Adisyon açar (masaya oturtma, paket, rezervasyon ve bekleme listesi). */
export async function openCheck(ctx: Ctx, input: OpenCheckInput): Promise<string> {
  const { tx, tenant, auth } = ctx;
  const tableId = input.channel === 'dine_in' ? input.tableId! : null;

  let reservation: typeof reservations.$inferSelect | undefined;
  if (input.reservationId) {
    [reservation] = await tx.select().from(reservations).where(eq(reservations.id, input.reservationId)).for('update');
    if (!reservation) throw new AppError('INVALID_REFERENCE', { details: { reservationId: input.reservationId } });
    if (!tableId) throw invalid('reservationId', 'Rezervasyon yalnızca masaya oturtulabilir.');
    if (!canTransitionReservation(reservation.status, 'seated')) throw new AppError('INVALID_TRANSITION');
  }
  if (tableId) await claimTable(ctx, tableId, { force: input.force, reservationId: input.reservationId });

  const phone = phoneOrFail(input.customerPhone, 'customerPhone');
  let guestId = input.guestId ?? reservation?.guestId ?? null;
  // Kayıtlı telefon yazıldıysa satış o misafire işlenir.
  if (!guestId && phone) {
    const [known] = await tx.select({ id: guests.id }).from(guests).where(and(eq(guests.phone, phone), isNull(guests.anonymizedAt)));
    guestId = known?.id ?? null;
  }
  const guest = guestId ? await activeGuest(ctx, guestId) : undefined;

  const day = await today(ctx);
  const [row] = await tx
    .insert(checks)
    .values({
      tenantId: tenant.id,
      number: await nextCounter(tx, tenant.id, 'check', day),
      businessDate: day,
      channel: input.channel,
      tableId,
      guestId,
      reservationId: reservation?.id ?? null,
      customerName: input.customerName ?? reservation?.guestName ?? guest?.name ?? null,
      customerPhone: phone ?? reservation?.phone ?? guest?.phone ?? null,
      deliveryAddress: input.deliveryAddress ?? null,
      serverStaffId: input.serverStaffId ?? auth.staffId,
      partySize: input.partySize,
    })
    .returning({ id: checks.id });

  if (tableId) await tx.update(diningTables).set({ needsCleaning: false }).where(eq(diningTables.id, tableId));
  if (reservation) {
    const clash = await tableClash(ctx, tableId!, reservation);
    if (clash && !input.force) {
      throw new AppError('TABLE_RESERVED_SOON', { details: { reservationId: clash.id, startsAt: iso(clash.startsAt) } });
    }
    // Zorla oturtmada çakışan rezervasyon masasını korur; adisyon masadadır (moveCheck ile aynı kural).
    await tx.update(reservations).set({ status: 'seated', tableId: clash ? null : tableId }).where(eq(reservations.id, reservation.id));
    await notify(tx, tenant.id, 'reservations', reservation.id);
  }
  await notify(tx, tenant.id, 'checks', row!.id);
  await notify(tx, tenant.id, 'floor', tableId);
  return row!.id;
}

async function lockOpen(ctx: Ctx, id: string): Promise<CheckRow> {
  const check = await lockCheck(ctx, id);
  if (check.status !== 'open') throw new AppError('CHECK_CLOSED');
  return check;
}

async function changed({ tx, tenant }: Ctx, check: { id: string; tableId: string | null }): Promise<void> {
  await notify(tx, tenant.id, 'checks', check.id);
  await notify(tx, tenant.id, 'floor', check.tableId);
}

export async function updateCheck(ctx: Ctx, id: string, patch: z.infer<typeof checkUpdateBody>): Promise<Check> {
  const check = await lockOpen(ctx, id);
  if (check.channel !== 'dine_in' && patch.customerName === null) {
    throw new AppError('VALIDATION_ERROR', { details: [{ path: 'customerName', message: 'Müşteri adını yazın.' }] });
  }
  if (check.channel === 'delivery' && (patch.deliveryAddress === null || patch.deliveryAddress === '')) {
    throw new AppError('VALIDATION_ERROR', { details: [{ path: 'deliveryAddress', message: 'Teslimat adresini yazın.' }] });
  }
  let fromGuest: { customerName?: string; customerPhone?: string | null } = {};
  if (patch.guestId !== undefined && patch.guestId !== check.guestId) {
    if (check.pointsRedeemed) throw new AppError('CONFLICT', { message: 'Önce kullanılan puanı kaldırın.' });
    if (patch.guestId) {
      const guest = await activeGuest(ctx, patch.guestId);
      fromGuest = { customerName: guest.name, customerPhone: guest.phone };
    }
  }
  const set = {
    ...fromGuest,
    ...patch,
    ...(patch.customerPhone !== undefined ? { customerPhone: phoneOrFail(patch.customerPhone, 'customerPhone') } : {}),
  };
  if (Object.keys(set).length) await ctx.tx.update(checks).set(set).where(eq(checks.id, id));
  await changed(ctx, check);
  return getCheck(ctx, id);
}

export async function redeemPoints(ctx: Ctx, id: string, points: number): Promise<Check> {
  const check = await lockOpen(ctx, id);
  if (!check.guestId) throw new AppError('CONFLICT', { message: 'Puan için önce adisyona müşteri seçin.' });
  // Aynı misafirin iki adisyonunda puan iki kez harcanmasın.
  await ctx.tx.select({ id: guests.id }).from(guests).where(eq(guests.id, check.guestId)).for('update');
  const settings = await settingsOf(ctx.tx);
  if (points) {
    const available = ((await pointBalances(ctx.tx, [check.guestId])).get(check.guestId) ?? 0) + check.pointsRedeemed;
    if (points > available) throw invalid('points', `Müşterinin ${available} puanı var.`);
    const room = check.total + check.pointsRedeemed * check.pointValue - check.paidTotal;
    if (points * settings.loyaltyPointValue > room) throw invalid('points', 'Puan karşılığı kalan tutarı aşamaz.');
  }
  await ctx.tx
    .update(checks)
    .set({ pointsRedeemed: points, pointValue: points ? settings.loyaltyPointValue : 0 })
    .where(eq(checks.id, id));
  await recomputeTotals(ctx, id);
  await record(ctx, 'check.points', 'check', id, { points, guestId: check.guestId });
  await changed(ctx, check);
  await maybeCloseCheck(ctx, id);
  return getCheck(ctx, id);
}

export async function addPayment(ctx: Ctx, id: string, body: { method: PaymentMethod; amount: number }): Promise<Check> {
  const check = await lockOpen(ctx, id);
  if (body.amount > check.total - check.paidTotal) {
    throw new AppError('OVERPAYMENT', { details: { remaining: check.total - check.paidTotal } });
  }
  await ctx.tx
    .insert(payments)
    .values({ tenantId: ctx.tenant.id, checkId: id, method: body.method, amount: body.amount, receivedBy: ctx.auth.userId });
  await recomputePaid(ctx, id);
  await maybeCloseCheck(ctx, id);
  await changed(ctx, check);
  return getCheck(ctx, id);
}

export async function voidPayment(ctx: Ctx, id: string, paymentId: string): Promise<Check> {
  const check = await lockCheck(ctx, id);
  const [payment] = await ctx.tx
    .select()
    .from(payments)
    .where(and(eq(payments.id, paymentId), eq(payments.checkId, id)));
  found(payment);
  if (check.status !== 'open') throw new AppError('CHECK_CLOSED');
  if (payment!.voidedAt) throw new AppError('CONFLICT', { message: 'Ödeme zaten iptal edilmiş.' });
  await ctx.tx.update(payments).set({ voidedAt: new Date() }).where(eq(payments.id, paymentId));
  await recomputePaid(ctx, id);
  await record(ctx, 'payment.voided', 'check', id, { amount: payment!.amount, method: payment!.method });
  await changed(ctx, check);
  return getCheck(ctx, id);
}

export async function setDiscount(ctx: Ctx, id: string, body: { amount: number; reason?: string }): Promise<Check> {
  const check = await lockOpen(ctx, id);
  if (body.amount > check.subtotal) throw invalid('amount', 'İndirim ara toplamı aşamaz.');
  await recomputeTotals(ctx, id, body.amount);
  await ctx.tx
    .update(checks)
    .set({ discountReason: body.amount ? (body.reason ?? null) : null })
    .where(eq(checks.id, id));
  await record(ctx, 'check.discounted', 'check', id, { amount: body.amount });
  await maybeCloseCheck(ctx, id);
  await changed(ctx, check);
  return getCheck(ctx, id);
}

export async function requestBill(ctx: Ctx, id: string): Promise<Check> {
  const check = await lockOpen(ctx, id);
  if (!check.billRequestedAt) {
    await ctx.tx.update(checks).set({ billRequestedAt: new Date() }).where(eq(checks.id, id));
    await changed(ctx, check);
  }
  return getCheck(ctx, id);
}

export async function moveCheck(ctx: Ctx, id: string, body: { tableId: string; force?: boolean }): Promise<Check> {
  const { tx, tenant } = ctx;
  const check = await lockOpen(ctx, id);
  if (check.channel !== 'dine_in') throw new AppError('CONFLICT', { message: 'Yalnızca masa adisyonu taşınabilir.' });
  if (check.tableId === body.tableId) return getCheck(ctx, id);
  await claimTable(ctx, body.tableId, { force: body.force, reservationId: check.reservationId });

  await tx.update(checks).set({ tableId: body.tableId }).where(eq(checks.id, id));
  await tx.update(diningTables).set({ needsCleaning: false }).where(eq(diningTables.id, body.tableId));
  const [served] = await tx
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.checkId, id), eq(orders.status, 'served')))
    .limit(1);
  if (served && check.tableId) {
    await tx.update(diningTables).set({ needsCleaning: true }).where(eq(diningTables.id, check.tableId));
  }
  if (check.reservationId) {
    const [r] = await tx.select().from(reservations).where(eq(reservations.id, check.reservationId)).for('update');
    if (r?.status === 'seated') {
      const clash = await tableClash(ctx, body.tableId, r);
      // Çakışıyorsa rezervasyon masasız kalır; adisyon yeni masadadır.
      await tx.update(reservations).set({ tableId: clash ? null : body.tableId }).where(eq(reservations.id, r.id));
      await notify(tx, tenant.id, 'reservations', r.id);
    }
  }
  await record(ctx, 'check.moved', 'check', id, { from: check.tableId, to: body.tableId });
  await changed(ctx, { id, tableId: body.tableId });
  await notify(tx, tenant.id, 'orders', null);
  return getCheck(ctx, id);
}

export async function voidCheck(ctx: Ctx, id: string, reason: string): Promise<Check> {
  const check = await lockOpen(ctx, id);
  const rows = await ctx.tx.select({ status: orders.status }).from(orders).where(eq(orders.checkId, id));
  if (rows.some((o) => o.status !== 'cancelled')) throw new AppError('CHECK_HAS_ORDERS');
  if (check.paidTotal > 0) throw new AppError('CONFLICT', { message: 'Ödemesi olan adisyon iptal edilemez.' });
  await ctx.tx.update(checks).set({ status: 'void', closedAt: new Date() }).where(eq(checks.id, id));
  await cancelReservation(ctx, check.reservationId);
  await record(ctx, 'check.voided', 'check', id, { number: check.number, reason });
  await changed(ctx, check);
  return getCheck(ctx, id);
}
