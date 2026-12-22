import { z } from 'zod';
import { listOf, pageOf, pageQuery, zDateTime, zDateTimeInput, zId, zMoney, zName, zNote, zQty, zShortText } from './common';
import { movementTypeSchema, purchaseStatusSchema, unitSchema } from './enums';

const zLevel = z.number().min(0).max(1_000_000).multipleOf(0.001);

export const ingredientSchema = z
  .object({
    id: zId,
    name: z.string(),
    category: z.string(),
    unit: unitSchema,
    /** Eksiye düşebilir. */
    onHand: z.number(),
    parLevel: z.number(),
    /** Maliyet alanları (`unitCost`, `value`, `total`) yalnızca inventory.write izni olana döner. */
    unitCost: zMoney.optional(),
    supplierId: zId.nullable(),
    supplierName: z.string().nullable(),
    isActive: z.boolean(),
    value: z.int().optional(),
    /** Son 14 günlük tüketime göre; tüketim yoksa null. */
    daysLeft: z.number().nullable(),
  })
  .meta({ id: 'Ingredient' });

export const ingredientListQuery = z.object({
  belowPar: z.stringbool().optional(),
  category: z.string().max(60).optional(),
  includeInactive: z.stringbool().optional(),
});
export const ingredientListResponse = listOf(ingredientSchema);
const ingredientInput = {
  name: zName,
  category: z.string().trim().min(1).max(60),
  unit: unitSchema,
  parLevel: zLevel,
  unitCost: zMoney,
  supplierId: zId.nullable(),
};
export const ingredientCreateBody = z.object({
  ...ingredientInput,
  parLevel: zLevel.default(0),
  unitCost: zMoney.default(0),
  supplierId: zId.nullable().optional(),
  onHand: zLevel.default(0),
});
export const ingredientUpdateBody = z.object({ ...ingredientInput, isActive: z.boolean() }).partial();

export const supplierSchema = z
  .object({
    id: zId,
    name: z.string(),
    contact: z.string().nullable(),
    phone: z.string().nullable(),
    email: z.string().nullable(),
    leadDays: z.int(),
  })
  .meta({ id: 'Supplier' });
export const supplierListResponse = listOf(supplierSchema);
const supplierInput = {
  name: zName,
  contact: zShortText.nullable(),
  phone: zShortText.nullable(),
  email: zShortText.nullable(),
  leadDays: z.int().min(0).max(365),
};
export const supplierCreateBody = z.object({
  ...supplierInput,
  contact: supplierInput.contact.optional(),
  phone: supplierInput.phone.optional(),
  email: supplierInput.email.optional(),
  leadDays: supplierInput.leadDays.default(2),
});
export const supplierUpdateBody = z.object(supplierInput).partial();

export const stockMovementSchema = z
  .object({
    id: zId,
    ingredientId: zId,
    ingredientName: z.string(),
    unit: unitSchema,
    type: movementTypeSchema,
    qtyDelta: z.number(),
    unitCost: zMoney.optional(),
    orderId: zId.nullable(),
    purchaseOrderId: zId.nullable(),
    note: z.string().nullable(),
    userId: zId.nullable(),
    createdAt: zDateTime,
  })
  .meta({ id: 'StockMovement' });
export const movementListQuery = pageQuery.extend({
  ingredientId: zId.optional(),
  type: movementTypeSchema.optional(),
});
export const movementListResponse = pageOf(stockMovementSchema);
/** count: qty = yeni mutlak miktar. waste/purchase: qty = pozitif miktar. */
export const movementCreateBody = z
  .object({
    ingredientId: zId,
    type: z.enum(['count', 'waste', 'purchase']),
    qty: z.number().min(0).max(1_000_000).multipleOf(0.001),
    unitCost: zMoney.optional(),
    note: zNote.optional(),
  })
  .refine((v) => v.type === 'count' || v.qty > 0, { path: ['qty'], message: 'Miktar sıfırdan büyük olmalı.' });

export const purchaseOrderItemSchema = z.object({
  ingredientId: zId,
  name: z.string(),
  unit: unitSchema,
  qty: z.number(),
  unitCost: zMoney.optional(),
});
export const purchaseOrderSchema = z
  .object({
    id: zId,
    number: z.int(),
    supplierId: zId,
    supplierName: z.string(),
    status: purchaseStatusSchema,
    expectedAt: zDateTime.nullable(),
    receivedAt: zDateTime.nullable(),
    total: zMoney.optional(),
    createdAt: zDateTime,
    items: z.array(purchaseOrderItemSchema),
  })
  .meta({ id: 'PurchaseOrder' });
export const purchaseOrderListQuery = z.object({ status: purchaseStatusSchema.optional() });
export const purchaseOrderListResponse = listOf(purchaseOrderSchema);
const poItems = z.array(z.object({ ingredientId: zId, qty: zQty, unitCost: zMoney })).min(1).max(200);
export const purchaseOrderCreateBody = z.object({
  supplierId: zId,
  expectedAt: zDateTimeInput.optional(),
  items: poItems,
});
export const purchaseOrderUpdateBody = z
  .object({ supplierId: zId, expectedAt: zDateTimeInput.nullable(), items: poItems })
  .partial();
/** items verilirse teslim alınan gerçek miktar/maliyet. */
export const purchaseOrderReceiveBody = z.object({ items: poItems.optional() }).nullish();

export type Ingredient = z.infer<typeof ingredientSchema>;
export type Supplier = z.infer<typeof supplierSchema>;
export type StockMovement = z.infer<typeof stockMovementSchema>;
export type PurchaseOrder = z.infer<typeof purchaseOrderSchema>;
