import { and, asc, eq, inArray, type SQL } from 'drizzle-orm';
import type { z } from 'zod';
import {
  canEditOrderItems, canTransitionOrder, orderStockEffect, type Order, type OrderStatus, type orderItemInput,
} from '@sofra/shared';
import { checks, diningTables, orderItems, orders, products, recipeItems, ingredients, staffMembers, users } from '../../db/schema';
import { nextCounter } from '../../lib/counters';
import { AppError, found } from '../../lib/errors';
import { notify } from '../../lib/notify';
import { iso } from '../../lib/serialize';
import { assertPermission } from '../../plugins/permission';
import { lockCheck, maybeCloseCheck, recomputeTotals } from '../checks/totals';
import { record, today, type Ctx } from '../checks/context';
import { deductOrderStock, reverseItemStock, reverseOrderStock } from '../inventory/stock';

type ItemInput = z.infer<typeof orderItemInput>;
type OrderRow = typeof orders.$inferSelect;

export async function loadOrders(
  { tx }: Ctx,
  opts: { where?: SQL; orderBy?: SQL[]; limit?: number },
): Promise<(Order & { createdAtDate: Date })[]> {
  const q = tx
    .select({
      order: orders,
      channel: checks.channel,
      customerName: checks.customerName,
      tableLabel: diningTables.label,
      serverName: staffMembers.name,
      createdByName: users.name,
    })
    .from(orders)
    .innerJoin(checks, eq(checks.id, orders.checkId))
    .leftJoin(diningTables, eq(diningTables.id, checks.tableId))
    .leftJoin(staffMembers, eq(staffMembers.id, checks.serverStaffId))
    .leftJoin(users, eq(users.id, orders.createdBy))
    .where(opts.where)
    .orderBy(...(opts.orderBy ?? [asc(orders.createdAt), asc(orders.id)]))
    .$dynamic();
  const rows = await (opts.limit ? q.limit(opts.limit) : q);
  if (!rows.length) return [];
  const items = await tx
    .select()
    .from(orderItems)
    .where(inArray(orderItems.orderId, rows.map((r) => r.order.id)))
    .orderBy(asc(orderItems.createdAt), asc(orderItems.id));

  return rows.map(({ order: o, ...r }) => ({
    id: o.id,
    checkId: o.checkId,
    number: o.number,
    businessDate: o.businessDate,
    status: o.status,
    isRush: o.isRush,
    note: o.note,
    channel: r.channel,
    tableLabel: r.tableLabel,
    customerName: r.customerName,
    serverName: r.serverName,
    createdByName: r.createdByName,
    createdAt: iso(o.createdAt),
    createdAtDate: o.createdAt,
    startedAt: iso(o.startedAt),
    readyAt: iso(o.readyAt),
    servedAt: iso(o.servedAt),
    cancelledAt: iso(o.cancelledAt),
    cancelReason: o.cancelReason,
    items: items
      .filter((i) => i.orderId === o.id)
      .map((i) => ({
        id: i.id,
        productId: i.productId,
        name: i.name,
        station: i.station,
        qty: i.qty,
        unitPrice: i.unitPrice,
        vatRateBp: i.vatRateBp,
        note: i.note,
        voidedAt: iso(i.voidedAt),
        voidReason: i.voidReason,
      })),
  }));
}

export async function getOrder(ctx: Ctx, id: string): Promise<Order> {
  return found((await loadOrders(ctx, { where: eq(orders.id, id) }))[0]);
}

/** Fiyat, KDV, istasyon ve maliyet sunucudan kopyalanır. */
async function insertItems(ctx: Ctx, orderId: string, input: ItemInput[]): Promise<void> {
  const { tx, tenant } = ctx;
  const ids = [...new Set(input.map((i) => i.productId))];
  const rows = await tx.select().from(products).where(inArray(products.id, ids));
  const byId = new Map(rows.map((p) => [p.id, p]));
  const costs = await tx
    .select({ productId: recipeItems.productId, qty: recipeItems.qty, unitCost: ingredients.unitCost })
    .from(recipeItems)
    .innerJoin(ingredients, eq(ingredients.id, recipeItems.ingredientId))
    .where(inArray(recipeItems.productId, ids));
  const day = await today(ctx);

  await tx.insert(orderItems).values(
    input.map((line) => {
      const p = byId.get(line.productId);
      if (!p || !p.isActive) throw new AppError('INVALID_REFERENCE', { details: { productId: line.productId } });
      if (p.soldOutOn === day) {
        throw new AppError('PRODUCT_SOLD_OUT', { details: { productId: p.id, name: p.name } });
      }
      const unitCost = costs.filter((c) => c.productId === p.id).reduce((sum, c) => sum + c.qty * c.unitCost, 0);
      return {
        tenantId: tenant.id,
        orderId,
        productId: p.id,
        name: p.name,
        station: p.station,
        qty: line.qty,
        unitPrice: p.price,
        unitCost: Math.round(unitCost),
        vatRateBp: p.vatRateBp,
        note: line.note ?? null,
      };
    }),
  );
}

export async function createOrder(
  ctx: Ctx,
  checkId: string,
  body: { items: ItemInput[]; note?: string; isRush: boolean },
): Promise<void> {
  const { tx, tenant, auth } = ctx;
  const check = await lockCheck(ctx, checkId);
  if (check.status !== 'open') throw new AppError('CHECK_CLOSED');
  const day = await today(ctx);
  const [order] = await tx
    .insert(orders)
    .values({
      tenantId: tenant.id,
      checkId,
      number: await nextCounter(tx, tenant.id, 'order', day),
      businessDate: day,
      note: body.note ?? null,
      isRush: body.isRush,
      createdBy: auth.userId,
    })
    .returning({ id: orders.id });
  await insertItems(ctx, order!.id, body.items);
  // Yeni sipariş, istenmiş hesabı geçersiz kılar.
  await tx.update(checks).set({ billRequestedAt: null }).where(eq(checks.id, checkId));
  await recomputeTotals(ctx, checkId);
  await changed(ctx, order!.id, checkId);
}

async function changed({ tx, tenant }: Ctx, orderId: string, checkId: string): Promise<void> {
  await notify(tx, tenant.id, 'orders', orderId);
  await notify(tx, tenant.id, 'checks', checkId);
  await notify(tx, tenant.id, 'floor', checkId);
}

/** 404 → adisyon kilidi → fiş kilidi. */
async function lockOrder(ctx: Ctx, id: string): Promise<{ order: OrderRow; checkOpen: boolean }> {
  const [row] = await ctx.tx.select({ checkId: orders.checkId }).from(orders).where(eq(orders.id, id));
  const check = await lockCheck(ctx, found(row).checkId);
  const [order] = await ctx.tx.select().from(orders).where(eq(orders.id, id)).for('update');
  return { order: found(order), checkOpen: check.status === 'open' };
}

export async function updateOrder(ctx: Ctx, id: string, patch: { isRush?: boolean; note?: string | null }): Promise<Order> {
  const { order, checkOpen } = await lockOrder(ctx, id);
  if (!checkOpen) throw new AppError('CHECK_CLOSED');
  if (order.status === 'served') throw new AppError('CONFLICT', { message: 'Servis edilmiş fiş değiştirilemez.' });
  if (Object.keys(patch).length) await ctx.tx.update(orders).set(patch).where(eq(orders.id, id));
  await changed(ctx, id, order.checkId);
  return getOrder(ctx, id);
}

export async function setOrderStatus(
  ctx: Ctx,
  id: string,
  body: { to: OrderStatus; restock?: boolean; reason?: string },
): Promise<Order> {
  const { order, checkOpen } = await lockOrder(ctx, id);
  const { to } = body;
  const from = order.status;
  if (!canTransitionOrder(from, to, { checkOpen })) throw new AppError('INVALID_TRANSITION');

  const effect = orderStockEffect(from, to, { stockDeducted: !!order.stockDeductedAt, restock: body.restock });
  const now = new Date();
  const set: Partial<OrderRow> = { status: to };
  if (to === 'new') set.startedAt = null;
  if (to === 'preparing') Object.assign(set, { startedAt: order.startedAt ?? now, readyAt: null });
  if (to === 'ready') Object.assign(set, { readyAt: order.readyAt ?? now, servedAt: null });
  if (to === 'served') set.servedAt = now;
  if (to === 'cancelled') Object.assign(set, { cancelledAt: now, cancelReason: body.reason ?? null });
  if (effect === 'deduct') {
    await deductOrderStock(ctx, id);
    set.stockDeductedAt = now;
  } else if (effect === 'reverse') {
    await reverseOrderStock(ctx, id);
    set.stockDeductedAt = null;
  }
  await ctx.tx.update(orders).set(set).where(eq(orders.id, id));

  if (to === 'cancelled') {
    await recomputeTotals(ctx, order.checkId);
    await record(ctx, 'order.cancelled', 'order', id, { number: order.number, restock: !!body.restock });
  }
  if (to === 'served' || to === 'cancelled') await maybeCloseCheck(ctx, order.checkId);
  await changed(ctx, id, order.checkId);
  return getOrder(ctx, id);
}

export async function addItems(ctx: Ctx, id: string, items: ItemInput[]): Promise<Order> {
  const { order, checkOpen } = await lockOrder(ctx, id);
  if (!checkOpen) throw new AppError('CHECK_CLOSED');
  if (!canEditOrderItems(order.status)) throw new AppError('ORDER_NOT_EDITABLE');
  await insertItems(ctx, id, items);
  await ctx.tx.update(checks).set({ billRequestedAt: null }).where(eq(checks.id, order.checkId));
  await recomputeTotals(ctx, order.checkId);
  await changed(ctx, id, order.checkId);
  return getOrder(ctx, id);
}

/** Kalemi kalmayan fiş iptal edilir: mutfakta boş beklemesin, adisyon iptalini engellemesin. */
async function cancelIfEmpty({ tx }: Ctx, orderId: string, reason?: string): Promise<void> {
  const rest = await tx.select({ voidedAt: orderItems.voidedAt }).from(orderItems).where(eq(orderItems.orderId, orderId));
  if (rest.some((i) => !i.voidedAt)) return;
  await tx
    .update(orders)
    .set({ status: 'cancelled', cancelledAt: new Date(), cancelReason: reason ?? 'Tüm kalemler silindi' })
    .where(eq(orders.id, orderId));
}

export async function removeItem(
  ctx: Ctx,
  req: Parameters<typeof assertPermission>[0],
  id: string,
  itemId: string,
  opts: { reason?: string; restock?: boolean },
): Promise<Order> {
  const { tx } = ctx;
  const { order, checkOpen } = await lockOrder(ctx, id);
  const [item] = await tx
    .select()
    .from(orderItems)
    .where(and(eq(orderItems.id, itemId), eq(orderItems.orderId, id)));
  found(item);
  if (!canEditOrderItems(order.status)) assertPermission(req, 'orders.void');
  if (!checkOpen) throw new AppError('CHECK_CLOSED');
  if (order.status === 'cancelled') throw new AppError('ORDER_NOT_EDITABLE');
  if (item!.voidedAt) throw new AppError('CONFLICT', { message: 'Kalem zaten iptal edilmiş.' });

  if (canEditOrderItems(order.status)) {
    await tx.delete(orderItems).where(eq(orderItems.id, itemId));
    await cancelIfEmpty(ctx, id, opts.reason);
  } else {
    if (opts.restock && order.status === 'served') {
      throw new AppError('CONFLICT', { message: 'Servis edilmiş kalemin malzemesi stoğa geri verilemez.' });
    }
    if (opts.restock && order.stockDeductedAt) await reverseItemStock(ctx, id, item!);
    await tx
      .update(orderItems)
      .set({ voidedAt: new Date(), voidReason: opts.reason ?? null })
      .where(eq(orderItems.id, itemId));
    await record(ctx, 'order.item_voided', 'order', id, {
      number: order.number, item: item!.name, qty: item!.qty, restock: !!opts.restock,
    });
    await cancelIfEmpty(ctx, id, opts.reason);
  }
  await recomputeTotals(ctx, order.checkId);
  await maybeCloseCheck(ctx, order.checkId);
  await changed(ctx, id, order.checkId);
  return getOrder(ctx, id);
}
