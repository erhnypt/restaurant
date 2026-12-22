import { and, asc, desc, eq, gte, inArray, sql, type SQL } from 'drizzle-orm';
import type { Ingredient, PurchaseOrder, StockMovement, Supplier } from '@sofra/shared';
import {
  ingredients, purchaseOrderItems, purchaseOrders, stockMovements, suppliers,
} from '../../db/schema';
import { iso } from '../../lib/serialize';
import { round3, type Ctx } from '../checks/context';

/** Kalan gün tahmini için bakılan tüketim penceresi. */
const USAGE_DAYS = 14;

export const toSupplier = (s: typeof suppliers.$inferSelect): Supplier => ({
  id: s.id,
  name: s.name,
  contact: s.contact,
  phone: s.phone,
  email: s.email,
  leadDays: s.leadDays,
});

export async function loadIngredients({ tx }: Ctx, where?: SQL): Promise<Ingredient[]> {
  const rows = await tx
    .select({ i: ingredients, supplierName: suppliers.name })
    .from(ingredients)
    .leftJoin(suppliers, eq(suppliers.id, ingredients.supplierId))
    .where(where)
    .orderBy(asc(ingredients.name), asc(ingredients.id));
  const usage = rows.length
    ? await tx
        .select({ id: stockMovements.ingredientId, sum: sql<string>`sum(${stockMovements.qtyDelta})` })
        .from(stockMovements)
        .where(
          and(
            inArray(stockMovements.ingredientId, rows.map((r) => r.i.id)),
            inArray(stockMovements.type, ['sale', 'sale_reversal', 'waste']),
            gte(stockMovements.createdAt, new Date(Date.now() - USAGE_DAYS * 86_400_000)),
          ),
        )
        .groupBy(stockMovements.ingredientId)
    : [];
  return rows.map(({ i, supplierName }) => {
    const daily = -Number(usage.find((u) => u.id === i.id)?.sum ?? 0) / USAGE_DAYS;
    return {
      id: i.id,
      name: i.name,
      category: i.category,
      unit: i.unit,
      onHand: i.onHand,
      parLevel: i.parLevel,
      unitCost: i.unitCost,
      supplierId: i.supplierId,
      supplierName,
      isActive: i.isActive,
      value: Math.round(i.onHand * i.unitCost),
      daysLeft: daily > 0 ? Math.max(0, Math.round((i.onHand / daily) * 10) / 10) : null,
    };
  });
}

export async function loadMovements({ tx }: Ctx, where: SQL | undefined, limit: number) {
  const rows = await tx
    .select({ m: stockMovements, name: ingredients.name, unit: ingredients.unit })
    .from(stockMovements)
    .innerJoin(ingredients, eq(ingredients.id, stockMovements.ingredientId))
    .where(where)
    .orderBy(desc(stockMovements.createdAt), desc(stockMovements.id))
    .limit(limit);
  return rows.map(({ m, name, unit }): StockMovement => ({
    id: m.id,
    ingredientId: m.ingredientId,
    ingredientName: name,
    unit,
    type: m.type,
    qtyDelta: round3(m.qtyDelta),
    unitCost: m.unitCost,
    orderId: m.orderId,
    purchaseOrderId: m.purchaseOrderId,
    // Kalem iadesi izi iç kullanım içindir.
    note: m.note?.startsWith('item:') ? null : m.note,
    userId: m.userId,
    createdAt: iso(m.createdAt),
  }));
}

export async function loadPurchaseOrders({ tx }: Ctx, where?: SQL): Promise<PurchaseOrder[]> {
  const rows = await tx
    .select({ po: purchaseOrders, supplierName: suppliers.name })
    .from(purchaseOrders)
    .innerJoin(suppliers, eq(suppliers.id, purchaseOrders.supplierId))
    .where(where)
    .orderBy(desc(purchaseOrders.number));
  const items = rows.length
    ? await tx
        .select({ item: purchaseOrderItems, name: ingredients.name, unit: ingredients.unit })
        .from(purchaseOrderItems)
        .innerJoin(ingredients, eq(ingredients.id, purchaseOrderItems.ingredientId))
        .where(inArray(purchaseOrderItems.purchaseOrderId, rows.map((r) => r.po.id)))
        .orderBy(asc(purchaseOrderItems.createdAt), asc(purchaseOrderItems.id))
    : [];
  return rows.map(({ po, supplierName }) => ({
    id: po.id,
    number: po.number,
    supplierId: po.supplierId,
    supplierName,
    status: po.status,
    expectedAt: iso(po.expectedAt),
    receivedAt: iso(po.receivedAt),
    total: po.total,
    createdAt: iso(po.createdAt),
    items: items
      .filter((x) => x.item.purchaseOrderId === po.id)
      .map((x) => ({
        ingredientId: x.item.ingredientId,
        name: x.name,
        unit: x.unit,
        qty: x.item.qty,
        unitCost: x.item.unitCost,
      })),
  }));
}
