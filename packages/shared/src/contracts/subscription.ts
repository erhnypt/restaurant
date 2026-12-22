import { z } from 'zod';
import { pageOf, pageQuery, zDateTime, zId, zMoney } from './common';
import {
  billingMethodSchema, invoiceStatusSchema, planFeatureSchema, subscriptionAccessSchema, subscriptionStatusSchema,
} from './enums';

export const planSchema = z
  .object({
    id: zId,
    code: z.string(),
    name: z.string(),
    priceMonthly: zMoney,
    maxUsers: z.int().nullable(),
    maxTables: z.int().nullable(),
    features: z.array(planFeatureSchema),
    isPublic: z.boolean(),
    sort: z.int(),
  })
  .meta({ id: 'Plan' });

/** /me içindeki özet; bant ve askı ekranı bunu kullanır. */
export const subscriptionSummarySchema = z
  .object({
    status: subscriptionStatusSchema,
    access: subscriptionAccessSchema,
    daysLeft: z.int(),
    isTrial: z.boolean(),
    paidThrough: zDateTime,
    cancelAtPeriodEnd: z.boolean(),
    planCode: z.string(),
    planName: z.string(),
    features: z.array(planFeatureSchema),
    maxUsers: z.int().nullable(),
    maxTables: z.int().nullable(),
  })
  .meta({ id: 'SubscriptionSummary' });

export const invoiceSchema = z
  .object({
    id: zId,
    number: z.string(),
    status: invoiceStatusSchema,
    planName: z.string(),
    net: zMoney,
    vat: zMoney,
    total: zMoney,
    periodStart: zDateTime,
    periodEnd: zDateTime,
    dueAt: zDateTime,
    paidAt: zDateTime.nullable(),
    externalInvoiceNo: z.string().nullable(),
    createdAt: zDateTime,
  })
  .meta({ id: 'Invoice' });

export const billingPaymentSchema = z
  .object({
    id: zId,
    invoiceId: zId,
    provider: z.string(),
    providerRef: z.string().nullable(),
    method: billingMethodSchema,
    amount: zMoney,
    paidAt: zDateTime,
    reference: z.string().nullable(),
    note: z.string().nullable(),
    createdAt: zDateTime,
  })
  .meta({ id: 'BillingPayment' });

/** Havale/EFT bilgisi (BILLING_* ortam değişkenleri); ayarlanmadıysa null. */
export const paymentInfoSchema = z.object({ accountName: z.string(), bankName: z.string(), iban: z.string() });

export const subscriptionResponse = z.object({
  subscription: subscriptionSummarySchema,
  priceMonthly: zMoney,
  usage: z.object({ users: z.int(), tables: z.int() }),
  openInvoice: invoiceSchema.nullable(),
  paymentInfo: paymentInfoSchema.nullable(),
});

export const subscriptionInvoicesQuery = pageQuery;
export const subscriptionInvoicesResponse = pageOf(invoiceSchema);

export type Plan = z.infer<typeof planSchema>;
export type SubscriptionSummary = z.infer<typeof subscriptionSummarySchema>;
export type Invoice = z.infer<typeof invoiceSchema>;
export type BillingPayment = z.infer<typeof billingPaymentSchema>;
export type SubscriptionResponse = z.infer<typeof subscriptionResponse>;
