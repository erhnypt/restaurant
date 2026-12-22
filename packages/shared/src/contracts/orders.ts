import { z } from 'zod';
import { pageOf, pageQuery, zDateTime, zDay, zId, zMoney, zNote, zRateBp } from './common';
import { channelSchema, orderStatusSchema, stationSchema } from './enums';

export const orderItemSchema = z
  .object({
    id: zId,
    productId: zId,
    name: z.string(),
    station: stationSchema,
    qty: z.int(),
    unitPrice: zMoney,
    /** Fişte KDV dökümü için: computeCheckTotals. */
    vatRateBp: zRateBp,
    note: z.string().nullable(),
    voidedAt: zDateTime.nullable(),
    voidReason: z.string().nullable(),
  })
  .meta({ id: 'OrderItem' });

export const orderSchema = z
  .object({
    id: zId,
    checkId: zId,
    number: z.int(),
    businessDate: zDay,
    status: orderStatusSchema,
    isRush: z.boolean(),
    note: z.string().nullable(),
    channel: channelSchema,
    tableLabel: z.string().nullable(),
    customerName: z.string().nullable(),
    serverName: z.string().nullable(),
    createdByName: z.string().nullable(),
    createdAt: zDateTime,
    startedAt: zDateTime.nullable(),
    readyAt: zDateTime.nullable(),
    servedAt: zDateTime.nullable(),
    cancelledAt: zDateTime.nullable(),
    cancelReason: z.string().nullable(),
    items: z.array(orderItemSchema),
  })
  .meta({ id: 'Order' });

/** Fiyat istemciden alınmaz; sunucu belirler. */
export const orderItemInput = z.object({
  productId: zId,
  qty: z.int().min(1).max(100),
  note: zNote.optional(),
});
export const orderCreateBody = z.object({
  items: z.array(orderItemInput).min(1).max(100),
  note: zNote.optional(),
  isRush: z.boolean().default(false),
});

export const orderBoardQuery = z.object({ station: stationSchema.optional(), channel: channelSchema.optional() });
export const orderBoardResponse = z.object({ data: z.array(orderSchema), targetMin: z.int() });

export const orderListQuery = pageQuery.extend({
  status: orderStatusSchema.optional(),
  from: zDay.optional(),
  to: zDay.optional(),
});
export const orderListResponse = pageOf(orderSchema);

export const orderUpdateBody = z.object({ isRush: z.boolean(), note: zNote.nullable() }).partial();
export const orderStatusBody = z.object({
  to: orderStatusSchema,
  /** İptalde reçete stoğunu geri ver. */
  restock: z.boolean().optional(),
  reason: zNote.optional(),
});
export const orderItemsAddBody = z.object({ items: z.array(orderItemInput).min(1).max(100) });
export const orderItemParams = z.object({ id: zId, itemId: zId });
/** `new` fişte kalem silinir; sonrasında void edilir (orders.void). */
export const orderItemDeleteQuery = z.object({ reason: zNote.optional(), restock: z.stringbool().optional() });

export type Order = z.infer<typeof orderSchema>;
export type OrderItem = z.infer<typeof orderItemSchema>;
export type OrderCreateBody = z.input<typeof orderCreateBody>;
export type OrderBoardResponse = z.infer<typeof orderBoardResponse>;
