/** Stok miktarı yalnızca buradan, hareketle aynı transaction'da değişir. Kilit sırası: ingredient_id. */
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { MovementType } from '@sofra/shared';
import { ingredients, orderItems, recipeItems, stockMovements } from '../../db/schema';
import { notify } from '../../lib/notify';
import { found } from '../../lib/errors';
import { round3, type Ctx } from '../checks/context';

export interface Movement {
  ingredientId: string;
  type: MovementType;
  delta: number;
  unitCost?: number;
  orderId?: string;
  purchaseOrderId?: string;
  note?: string | null;
}

export async function lockIngredient({ tx }: Ctx, id: string) {
  const [row] = await tx.select().from(ingredients).where(eq(ingredients.id, id)).for('update');
  return found(row);
}

/** `purchase` + unitCost: ağırlıklı ortalama maliyet; eldeki ≤0 ise yeni maliyet. */
export async function applyStockMovement(ctx: Ctx, m: Movement): Promise<string> {
  const { tx, tenant, auth } = ctx;
  const ing = await lockIngredient(ctx, m.ingredientId);
  const delta = round3(m.delta);
  const cost = m.unitCost ?? ing.unitCost;
  let unitCost = ing.unitCost;
  if (m.type === 'purchase') {
    unitCost = ing.onHand > 0 ? Math.round((ing.onHand * ing.unitCost + delta * cost) / (ing.onHand + delta)) : cost;
  }
  await tx
    .update(ingredients)
    .set({ onHand: sql`${ingredients.onHand} + ${delta}`, unitCost })
    .where(eq(ingredients.id, ing.id));
  const [row] = await tx
    .insert(stockMovements)
    .values({
      tenantId: tenant.id,
      ingredientId: ing.id,
      type: m.type,
      qtyDelta: delta,
      unitCost: cost,
      orderId: m.orderId,
      purchaseOrderId: m.purchaseOrderId,
      note: m.note ?? null,
      userId: auth.userId,
    })
    .returning({ id: stockMovements.id });
  await notify(tx, tenant.id, 'inventory', ing.id);
  return row!.id;
}

const itemNote = (itemId: string) => `item:${itemId}`;

/** Reçete × adet toplamı: ingredientId → miktar. */
async function recipeUsage({ tx }: Ctx, lines: { productId: string; qty: number }[]): Promise<Map<string, number>> {
  const usage = new Map<string, number>();
  if (!lines.length) return usage;
  const rows = await tx
    .select()
    .from(recipeItems)
    .where(inArray(recipeItems.productId, lines.map((l) => l.productId)));
  for (const line of lines) {
    for (const r of rows.filter((x) => x.productId === line.productId)) {
      usage.set(r.ingredientId, round3((usage.get(r.ingredientId) ?? 0) + r.qty * line.qty));
    }
  }
  return usage;
}

/** Fiş için şu an net düşülmüş miktarlar. */
async function deducted({ tx }: Ctx, orderId: string): Promise<Map<string, number>> {
  const rows = await tx
    .select({ ingredientId: stockMovements.ingredientId, sum: sql<string>`sum(${stockMovements.qtyDelta})` })
    .from(stockMovements)
    .where(and(eq(stockMovements.orderId, orderId), inArray(stockMovements.type, ['sale', 'sale_reversal'])))
    .groupBy(stockMovements.ingredientId);
  return new Map(rows.map((r) => [r.ingredientId, round3(-Number(r.sum))]));
}

const sorted = (m: Map<string, number>) => [...m].sort(([a], [b]) => (a < b ? -1 : 1));

export async function deductOrderStock(ctx: Ctx, orderId: string): Promise<void> {
  const items = await ctx.tx.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  const usage = await recipeUsage(ctx, items.filter((i) => !i.voidedAt));
  for (const [ingredientId, qty] of sorted(usage)) {
    await applyStockMovement(ctx, { ingredientId, type: 'sale', delta: -qty, orderId });
  }
}

/** Fişin düşülen stoğunu geri verir; stok verilmeden void edilmiş kalemlerin payı tüketilmiş sayılır. */
export async function reverseOrderStock(ctx: Ctx, orderId: string): Promise<void> {
  const items = await ctx.tx.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  const restocked = await ctx.tx
    .select({ note: stockMovements.note })
    .from(stockMovements)
    .where(and(eq(stockMovements.orderId, orderId), eq(stockMovements.type, 'sale_reversal')));
  const notes = new Set(restocked.map((r) => r.note));
  const consumed = await recipeUsage(ctx, items.filter((i) => i.voidedAt && !notes.has(itemNote(i.id))));
  for (const [ingredientId, net] of sorted(await deducted(ctx, orderId))) {
    const delta = round3(net - (consumed.get(ingredientId) ?? 0));
    if (delta > 0) await applyStockMovement(ctx, { ingredientId, type: 'sale_reversal', delta, orderId });
  }
}

export async function reverseItemStock(
  ctx: Ctx,
  orderId: string,
  item: { id: string; productId: string; qty: number },
): Promise<void> {
  const net = await deducted(ctx, orderId);
  for (const [ingredientId, qty] of sorted(await recipeUsage(ctx, [item]))) {
    const delta = Math.min(qty, net.get(ingredientId) ?? 0);
    if (delta > 0) {
      await applyStockMovement(ctx, { ingredientId, type: 'sale_reversal', delta, orderId, note: itemNote(item.id) });
    }
  }
}
