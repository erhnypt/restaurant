import { and, asc, eq, gte, inArray, isNull, ne, sql } from 'drizzle-orm';
import { addDays, can, vatFromGross, type Product, type ProductDetail } from '@sofra/shared';
import { ingredients, orderItems, orders, products, recipeItems } from '../../db/schema';
import { found } from '../../lib/errors';
import { today, type Ctx } from '../checks/context';

type Row = typeof products.$inferSelect;

/** Son `days` iş gününde satılan adet ve ciro (iptal/void hariç). */
export async function salesByProduct(ctx: Ctx, days: number): Promise<Map<string, { qty: number; revenue: number }>> {
  const since = addDays(await today(ctx), -(days - 1));
  const rows = await ctx.tx
    .select({
      productId: orderItems.productId,
      qty: sql<string>`sum(${orderItems.qty})`,
      revenue: sql<string>`sum(${orderItems.qty} * ${orderItems.unitPrice})`,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(and(gte(orders.businessDate, since), ne(orders.status, 'cancelled'), isNull(orderItems.voidedAt)))
    .groupBy(orderItems.productId);
  return new Map(rows.map((r) => [r.productId, { qty: Number(r.qty), revenue: Number(r.revenue) }]));
}

export async function recipeLines(ctx: Ctx, productIds: string[]) {
  if (!productIds.length) return [];
  return ctx.tx
    .select({
      productId: recipeItems.productId,
      ingredientId: recipeItems.ingredientId,
      name: ingredients.name,
      unit: ingredients.unit,
      qty: recipeItems.qty,
      unitCost: ingredients.unitCost,
    })
    .from(recipeItems)
    .innerJoin(ingredients, eq(ingredients.id, recipeItems.ingredientId))
    .where(inArray(recipeItems.productId, productIds))
    .orderBy(asc(ingredients.name), asc(ingredients.id));
}

export const foodCostOf = (lines: { qty: number; unitCost: number }[]): number =>
  Math.round(lines.reduce((sum, l) => sum + l.qty * l.unitCost, 0));

export const netPrice = (p: { price: number; vatRateBp: number }): number => p.price - vatFromGross(p.price, p.vatRateBp);

export async function toProducts(ctx: Ctx, rows: Row[]): Promise<Product[]> {
  const day = await today(ctx);
  const sales = await salesByProduct(ctx, 30);
  const costly = can(ctx.auth.role, 'menu.write');
  const lines = costly ? await recipeLines(ctx, rows.map((r) => r.id)) : [];
  return rows.map((p) => {
    const foodCost = foodCostOf(lines.filter((l) => l.productId === p.id));
    const net = netPrice(p);
    return {
      id: p.id,
      categoryId: p.categoryId,
      name: p.name,
      description: p.description,
      price: p.price,
      vatRateBp: p.vatRateBp,
      station: p.station,
      prepMin: p.prepMin,
      tags: p.tags,
      soldOut: p.soldOutOn === day,
      soldOutOn: p.soldOutOn,
      isActive: p.isActive,
      sold30d: sales.get(p.id)?.qty ?? 0,
      ...(costly ? { foodCost, marginBp: net > 0 ? Math.round(((net - foodCost) / net) * 10_000) : 0 } : {}),
    };
  });
}

export async function findProduct(ctx: Ctx, id: string, lock = false): Promise<Row> {
  const q = ctx.tx.select().from(products).where(eq(products.id, id)).$dynamic();
  const [row] = await (lock ? q.for('update') : q);
  return found(row);
}

export async function productDetail(ctx: Ctx, id: string): Promise<ProductDetail> {
  const [product] = await toProducts(ctx, [await findProduct(ctx, id)]);
  const costly = can(ctx.auth.role, 'menu.write');
  return {
    ...product!,
    recipe: (await recipeLines(ctx, [id])).map(({ ingredientId, name, unit, qty, unitCost }) => ({
      ingredientId, name, unit, qty, ...(costly ? { unitCost } : {}),
    })),
  };
}
