import { z } from 'zod';
import { pageOf, pageQuery, zDateTime, zDay, zId, zMoney, zName, zNote, zPhoneInput, zShortText } from './common';
import { channelSchema, checkStatusSchema, paymentMethodSchema } from './enums';
import { orderSchema } from './orders';

export const paymentSchema = z
  .object({
    id: zId,
    method: paymentMethodSchema,
    amount: zMoney,
    receivedBy: zId.nullable(),
    createdAt: zDateTime,
    voidedAt: zDateTime.nullable(),
  })
  .meta({ id: 'Payment' });

const checkFields = {
  id: zId,
  number: z.int(),
  businessDate: zDay,
  channel: channelSchema,
  status: checkStatusSchema,
  tableId: zId.nullable(),
  tableLabel: z.string().nullable(),
  guestId: zId.nullable(),
  reservationId: zId.nullable(),
  customerName: z.string().nullable(),
  customerPhone: z.string().nullable(),
  deliveryAddress: z.string().nullable(),
  serverStaffId: zId.nullable(),
  serverName: z.string().nullable(),
  partySize: z.int(),
  openedAt: zDateTime,
  billRequestedAt: zDateTime.nullable(),
  closedAt: zDateTime.nullable(),
  subtotal: zMoney,
  discount: zMoney,
  discountReason: z.string().nullable(),
  total: zMoney,
  taxTotal: zMoney,
  paidTotal: zMoney,
  pointsEarned: z.int(),
  pointsRedeemed: z.int(),
  /** `discount` içindeki puan karşılığı. */
  pointsDiscount: zMoney,
};
export const checkSummarySchema = z.object(checkFields).meta({ id: 'CheckSummary' });
export const checkSchema = z
  .object({ ...checkFields, orders: z.array(orderSchema), payments: z.array(paymentSchema) })
  .meta({ id: 'Check' });

export const checkListQuery = pageQuery.extend({
  status: checkStatusSchema.optional(),
  channel: channelSchema.optional(),
  from: zDay.optional(),
  to: zDay.optional(),
});
export const checkListResponse = pageOf(checkSummarySchema);

export const checkCreateBody = z
  .object({
    channel: channelSchema.default('dine_in'),
    tableId: zId.optional(),
    guestId: zId.optional(),
    reservationId: zId.optional(),
    customerName: zName.optional(),
    customerPhone: zPhoneInput.optional(),
    deliveryAddress: zShortText.optional(),
    serverStaffId: zId.optional(),
    partySize: z.int().min(1).max(100).default(1),
    /** Yakın rezervasyonlu masaya yine de oturt. */
    force: z.boolean().optional(),
  })
  .refine((v) => v.channel !== 'dine_in' || !!v.tableId, { path: ['tableId'], message: 'Masa seçilmeli.' })
  .refine((v) => v.channel === 'dine_in' || !!v.customerName || !!v.guestId, { path: ['customerName'], message: 'Müşteri adını yazın.' })
  .refine((v) => v.channel !== 'delivery' || !!v.deliveryAddress, { path: ['deliveryAddress'], message: 'Teslimat adresini yazın.' })
  .meta({ example: { channel: 'takeaway', customerName: 'Örnek Müşteri', partySize: 1 } });

export const checkUpdateBody = z
  .object({
    partySize: z.int().min(1).max(100),
    serverStaffId: zId.nullable(),
    guestId: zId.nullable(),
    customerName: zName.nullable(),
    customerPhone: zPhoneInput.nullable(),
    deliveryAddress: zShortText.nullable(),
  })
  .partial();

export const paymentCreateBody = z.object({ method: paymentMethodSchema, amount: z.int().min(1) });
export const paymentParams = z.object({ id: zId, paymentId: zId });
export const discountBody = z.object({ amount: zMoney, reason: zNote.min(1).optional() });
export const checkMoveBody = z.object({ tableId: zId, force: z.boolean().optional() });
/** Adisyonda kullanılacak puan; 0 kullanımı kaldırır. */
export const checkPointsBody = z.object({ points: z.int().min(0).max(10_000_000) });
export const checkVoidBody = z.object({ reason: zNote.min(1) });

export type Check = z.infer<typeof checkSchema>;
export type CheckSummary = z.infer<typeof checkSummarySchema>;
export type Payment = z.infer<typeof paymentSchema>;
export type CheckCreateBody = z.input<typeof checkCreateBody>;
