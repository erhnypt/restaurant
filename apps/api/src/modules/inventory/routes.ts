import { and, eq, sql } from 'drizzle-orm';
import {
  idParams, ingredientCreateBody, ingredientListQuery, ingredientListResponse, ingredientSchema, ingredientUpdateBody,
  movementCreateBody, movementListQuery, movementListResponse, noContent, purchaseOrderCreateBody,
  purchaseOrderListQuery, purchaseOrderListResponse, purchaseOrderReceiveBody, purchaseOrderSchema,
  purchaseOrderUpdateBody, stockMovementSchema, supplierCreateBody, supplierListResponse, supplierSchema,
  supplierUpdateBody,
} from '@sofra/shared';
import {
  ingredients, purchaseOrderItems, purchaseOrders, recipeItems, stockMovements, suppliers,
} from '../../db/schema';
import { nextCounter } from '../../lib/counters';
import { AppError, found } from '../../lib/errors';
import { notify } from '../../lib/notify';
import { paginate } from '../../lib/pagination';
import { assertPermission } from '../../plugins/permission';
import type { App } from '../../types';
import { idempotent, inTenant, keysetBefore, record, type Ctx } from '../checks/context';
import { loadIngredients, loadMovements, loadPurchaseOrders, toSupplier } from './service';
import { applyStockMovement, lockIngredient } from './stock';

type PoItem = { ingredientId: string; qty: number; unitCost: number };
type PoRow = typeof purchaseOrders.$inferSelect;

const changed = (ctx: Ctx, id: string) => notify(ctx.tx, ctx.tenant.id, 'inventory', id);
const totalOf = (items: PoItem[]) => items.reduce((sum, i) => sum + Math.round(i.qty * i.unitCost), 0);

async function lockSupplier(ctx: Ctx, id: string) {
  const [row] = await ctx.tx.select().from(suppliers).where(eq(suppliers.id, id)).for('update');
  return found(row);
}

async function lockPo(ctx: Ctx, id: string, allowed: PoRow['status'][]): Promise<PoRow> {
  const [row] = await ctx.tx.select().from(purchaseOrders).where(eq(purchaseOrders.id, id)).for('update');
  const po = found(row);
  if (!allowed.includes(po.status)) throw new AppError('INVALID_TRANSITION');
  return po;
}

async function replaceItems(ctx: Ctx, purchaseOrderId: string, items: PoItem[]): Promise<void> {
  await ctx.tx.delete(purchaseOrderItems).where(eq(purchaseOrderItems.purchaseOrderId, purchaseOrderId));
  await ctx.tx.insert(purchaseOrderItems).values(items.map((i) => ({ tenantId: ctx.tenant.id, purchaseOrderId, ...i })));
}

const onePo = async (ctx: Ctx, id: string) => (await loadPurchaseOrders(ctx, eq(purchaseOrders.id, id)))[0]!;

export default async function routes(app: App): Promise<void> {
  const tags = ['inventory'];
  const read = { permission: 'inventory.read' } as const;
  // Plan düşse de veri okunabilir kalır: özellik kapısı yalnızca yazmada.
  const write = { permission: 'inventory.write', feature: 'inventory' } as const;

  app.get(
    '/inventory/ingredients',
    {
      config: read,
      schema: { operationId: 'listIngredients', tags, querystring: ingredientListQuery, response: { 200: ingredientListResponse } },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const { belowPar, category, includeInactive } = req.query;
        return {
          data: await loadIngredients(
            ctx,
            and(
              includeInactive ? undefined : eq(ingredients.isActive, true),
              category ? eq(ingredients.category, category) : undefined,
              belowPar ? sql`${ingredients.onHand} < ${ingredients.parLevel}` : undefined,
            ),
          ),
        };
      }),
  );

  app.post(
    '/inventory/ingredients',
    {
      config: write,
      schema: { operationId: 'createIngredient', tags, body: ingredientCreateBody, response: { 201: ingredientSchema } },
    },
    async (req, reply) => {
      const ingredient = await inTenant(req, async (ctx) => {
        const { onHand, ...body } = req.body;
        const [row] = await ctx.tx.insert(ingredients).values({ tenantId: ctx.tenant.id, ...body }).returning();
        if (onHand > 0) {
          await applyStockMovement(ctx, { ingredientId: row!.id, type: 'count', delta: onHand, note: 'Açılış stoğu' });
        }
        await changed(ctx, row!.id);
        return (await loadIngredients(ctx, eq(ingredients.id, row!.id)))[0]!;
      });
      reply.code(201);
      return ingredient;
    },
  );

  app.patch(
    '/inventory/ingredients/:id',
    {
      config: write,
      schema: {
        operationId: 'updateIngredient', tags, params: idParams, body: ingredientUpdateBody,
        response: { 200: ingredientSchema },
      },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const current = await lockIngredient(ctx, req.params.id);
        if (req.body.unit && req.body.unit !== current.unit && (await hasHistory(ctx, current.id))) {
          throw new AppError('CONFLICT', { message: 'Hareketi veya reçetesi olan malzemenin birimi değiştirilemez.' });
        }
        if (Object.keys(req.body).length) {
          await ctx.tx.update(ingredients).set(req.body).where(eq(ingredients.id, current.id));
          await changed(ctx, current.id);
        }
        return (await loadIngredients(ctx, eq(ingredients.id, current.id)))[0]!;
      }),
  );

  async function hasHistory(ctx: Ctx, id: string): Promise<boolean> {
    for (const table of [stockMovements, recipeItems, purchaseOrderItems]) {
      const rows = await ctx.tx.select({ id: table.ingredientId }).from(table).where(eq(table.ingredientId, id)).limit(1);
      if (rows.length) return true;
    }
    return false;
  }

  app.delete(
    '/inventory/ingredients/:id',
    { config: write, schema: { operationId: 'deleteIngredient', tags, params: idParams, response: { 204: noContent } } },
    async (req, reply) => {
      await inTenant(req, async (ctx) => {
        const current = await lockIngredient(ctx, req.params.id);
        if (await hasHistory(ctx, current.id)) {
          await ctx.tx.update(ingredients).set({ isActive: false }).where(eq(ingredients.id, current.id));
        } else {
          await ctx.tx.delete(ingredients).where(eq(ingredients.id, current.id));
        }
        await record(ctx, 'inventory.ingredient_deleted', 'ingredient', current.id, { name: current.name });
        await changed(ctx, current.id);
      });
      return reply.code(204).send(null);
    },
  );

  app.get(
    '/inventory/suppliers',
    { config: read, schema: { operationId: 'listSuppliers', tags, response: { 200: supplierListResponse } } },
    (req) =>
      inTenant(req, async (ctx) => ({
        data: (await ctx.tx.select().from(suppliers).orderBy(suppliers.name, suppliers.id)).map(toSupplier),
      })),
  );

  app.post(
    '/inventory/suppliers',
    { config: write, schema: { operationId: 'createSupplier', tags, body: supplierCreateBody, response: { 201: supplierSchema } } },
    async (req, reply) => {
      const supplier = await inTenant(req, async (ctx) => {
        const [row] = await ctx.tx.insert(suppliers).values({ tenantId: ctx.tenant.id, ...req.body }).returning();
        await changed(ctx, row!.id);
        return toSupplier(row!);
      });
      reply.code(201);
      return supplier;
    },
  );

  app.patch(
    '/inventory/suppliers/:id',
    {
      config: write,
      schema: { operationId: 'updateSupplier', tags, params: idParams, body: supplierUpdateBody, response: { 200: supplierSchema } },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const current = await lockSupplier(ctx, req.params.id);
        if (!Object.keys(req.body).length) return toSupplier(current);
        const [row] = await ctx.tx.update(suppliers).set(req.body).where(eq(suppliers.id, current.id)).returning();
        await changed(ctx, current.id);
        return toSupplier(row!);
      }),
  );

  app.delete(
    '/inventory/suppliers/:id',
    { config: write, schema: { operationId: 'deleteSupplier', tags, params: idParams, response: { 204: noContent } } },
    async (req, reply) => {
      await inTenant(req, async (ctx) => {
        const current = await lockSupplier(ctx, req.params.id);
        const [used] = await ctx.tx
          .select({ id: purchaseOrders.id })
          .from(purchaseOrders)
          .where(eq(purchaseOrders.supplierId, current.id))
          .limit(1);
        if (used) throw new AppError('CONFLICT', { message: 'Satın alma geçmişi olan tedarikçi silinemez.' });
        await ctx.tx.delete(suppliers).where(eq(suppliers.id, current.id));
        await record(ctx, 'inventory.supplier_deleted', 'supplier', current.id, { name: current.name });
        await changed(ctx, current.id);
      });
      return reply.code(204).send(null);
    },
  );

  app.get(
    '/inventory/movements',
    {
      config: read,
      schema: { operationId: 'listStockMovements', tags, querystring: movementListQuery, response: { 200: movementListResponse } },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const { ingredientId, type, limit, cursor } = req.query;
        const rows = await loadMovements(
          ctx,
          and(
            ingredientId ? eq(stockMovements.ingredientId, ingredientId) : undefined,
            type ? eq(stockMovements.type, type) : undefined,
            keysetBefore(cursor, stockMovements.createdAt, stockMovements.id),
          ),
          limit + 1,
        );
        return paginate(rows, limit, (m) => [m.createdAt, m.id]);
      }),
  );

  app.post(
    '/inventory/movements',
    {
      config: { permission: 'inventory.count', feature: 'inventory', idempotent: true },
      schema: { operationId: 'createStockMovement', tags, body: movementCreateBody, response: { 201: stockMovementSchema } },
    },
    (req, reply) =>
      idempotent(req, reply, 201, async (ctx) => {
        const { ingredientId, type, qty, unitCost, note } = req.body;
        if (type === 'purchase' || unitCost !== undefined) assertPermission(req, 'inventory.write');
        const [known] = await ctx.tx.select({ id: ingredients.id }).from(ingredients).where(eq(ingredients.id, ingredientId));
        if (!known) throw new AppError('INVALID_REFERENCE', { details: { ingredientId } });
        const current = await lockIngredient(ctx, ingredientId);
        if (type === 'waste' && qty > current.onHand) {
          const message = 'Fire miktarı eldeki stoktan fazla olamaz. Stok yanlışsa önce sayım yapın.';
          throw new AppError('VALIDATION_ERROR', { details: [{ path: 'qty', message }] });
        }
        const delta = type === 'count' ? qty - current.onHand : type === 'waste' ? -qty : qty;
        const id = await applyStockMovement(ctx, { ingredientId, type, delta, unitCost, note });
        await record(ctx, `inventory.${type}`, 'ingredient', ingredientId, { name: current.name, qty });
        return (await loadMovements(ctx, eq(stockMovements.id, id), 1))[0]!;
      }),
  );

  app.get(
    '/purchase-orders',
    {
      config: read,
      schema: {
        operationId: 'listPurchaseOrders', tags, querystring: purchaseOrderListQuery,
        response: { 200: purchaseOrderListResponse },
      },
    },
    (req) =>
      inTenant(req, async (ctx) => ({
        data: await loadPurchaseOrders(ctx, req.query.status ? eq(purchaseOrders.status, req.query.status) : undefined),
      })),
  );

  app.post(
    '/purchase-orders',
    {
      config: { ...write, idempotent: true },
      schema: { operationId: 'createPurchaseOrder', tags, body: purchaseOrderCreateBody, response: { 201: purchaseOrderSchema } },
    },
    (req, reply) =>
      idempotent(req, reply, 201, async (ctx) => {
        const { supplierId, expectedAt, items } = req.body;
        const [row] = await ctx.tx
          .insert(purchaseOrders)
          .values({
            tenantId: ctx.tenant.id,
            number: await nextCounter(ctx.tx, ctx.tenant.id, 'purchase_order', '1970-01-01'),
            supplierId,
            expectedAt: expectedAt ? new Date(expectedAt) : null,
            total: totalOf(items),
          })
          .returning({ id: purchaseOrders.id });
        await replaceItems(ctx, row!.id, items);
        await changed(ctx, row!.id);
        return onePo(ctx, row!.id);
      }),
  );

  app.patch(
    '/purchase-orders/:id',
    {
      config: write,
      schema: {
        operationId: 'updatePurchaseOrder', tags, params: idParams, body: purchaseOrderUpdateBody,
        response: { 200: purchaseOrderSchema },
      },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const po = await lockPo(ctx, req.params.id, ['draft']);
        const { supplierId, expectedAt, items } = req.body;
        const set: Partial<PoRow> = {
          ...(supplierId ? { supplierId } : {}),
          ...(expectedAt !== undefined ? { expectedAt: expectedAt ? new Date(expectedAt) : null } : {}),
          ...(items ? { total: totalOf(items) } : {}),
        };
        if (items) await replaceItems(ctx, po.id, items);
        if (Object.keys(set).length) await ctx.tx.update(purchaseOrders).set(set).where(eq(purchaseOrders.id, po.id));
        await changed(ctx, po.id);
        return onePo(ctx, po.id);
      }),
  );

  for (const [action, from, to] of [
    ['order', ['draft'], 'ordered'],
    ['cancel', ['draft', 'ordered'], 'cancelled'],
  ] as const) {
    app.post(
      `/purchase-orders/:id/${action}`,
      {
        config: write,
        schema: {
          operationId: `${action}PurchaseOrder`, tags, params: idParams, response: { 200: purchaseOrderSchema },
        },
      },
      (req) =>
        inTenant(req, async (ctx) => {
          const po = await lockPo(ctx, req.params.id, [...from]);
          await ctx.tx.update(purchaseOrders).set({ status: to }).where(eq(purchaseOrders.id, po.id));
          await record(ctx, `purchase_order.${to}`, 'purchase_order', po.id, { number: po.number });
          await changed(ctx, po.id);
          return onePo(ctx, po.id);
        }),
    );
  }

  app.post(
    '/purchase-orders/:id/receive',
    {
      config: write,
      schema: {
        operationId: 'receivePurchaseOrder', tags, params: idParams, body: purchaseOrderReceiveBody,
        response: { 200: purchaseOrderSchema },
      },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const po = await lockPo(ctx, req.params.id, ['draft', 'ordered']);
        const actual = req.body?.items;
        if (actual) await replaceItems(ctx, po.id, actual);
        const items = actual ?? (await ctx.tx.select().from(purchaseOrderItems).where(eq(purchaseOrderItems.purchaseOrderId, po.id)));
        for (const item of [...items].sort((a, b) => (a.ingredientId < b.ingredientId ? -1 : 1))) {
          const [known] = await ctx.tx.select({ id: ingredients.id }).from(ingredients).where(eq(ingredients.id, item.ingredientId));
          if (!known) throw new AppError('INVALID_REFERENCE', { details: { ingredientId: item.ingredientId } });
          await applyStockMovement(ctx, {
            ingredientId: item.ingredientId,
            type: 'purchase',
            delta: item.qty,
            unitCost: item.unitCost,
            purchaseOrderId: po.id,
          });
        }
        await ctx.tx
          .update(purchaseOrders)
          .set({ status: 'received', receivedAt: new Date(), total: totalOf(items) })
          .where(eq(purchaseOrders.id, po.id));
        await record(ctx, 'purchase_order.received', 'purchase_order', po.id, { number: po.number });
        await changed(ctx, po.id);
        return onePo(ctx, po.id);
      }),
  );
}
