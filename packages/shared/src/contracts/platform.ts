import { z } from 'zod';
import { listOf, pageOf, pageQuery, zDateTime, zDateTimeInput, zEmail, zId, zMoney, zName, zNote, zShortText } from './common';
import { billingMethodSchema, invoiceStatusSchema, planFeatureSchema, subscriptionStatusSchema } from './enums';
import { activitySchema } from './overview';
import { signupBody } from './public';
import { billingPaymentSchema, invoiceSchema, planSchema, subscriptionSummarySchema } from './subscription';
import { resetLinkResponse } from './users';

export const platformLoginBody = z.object({ email: zEmail, password: z.string().min(1).max(200) });
export const platformAdminSchema = z.object({ id: zId, email: z.string(), name: z.string() }).meta({ id: 'PlatformAdmin' });

export const platformStatsResponse = z.object({
  total: z.int(),
  trialing: z.int(),
  active: z.int(),
  pastDue: z.int(),
  readOnly: z.int(),
  suspended: z.int(),
  cancelled: z.int(),
  /** Ödeyen (active + past_due) aboneliklerin aylık toplamı, KDV hariç. */
  mrr: zMoney,
  openInvoiceTotal: zMoney,
});

export const platformTenantSchema = z
  .object({
    id: zId,
    slug: z.string(),
    name: z.string(),
    createdAt: zDateTime,
    status: subscriptionStatusSchema,
    planCode: z.string(),
    planName: z.string(),
    paidThrough: zDateTime,
    isTrial: z.boolean(),
  })
  .meta({ id: 'PlatformTenant' });
export const platformTenantListQuery = pageQuery.extend({
  q: z.string().trim().max(100).optional(),
  status: subscriptionStatusSchema.optional(),
});
export const platformTenantListResponse = pageOf(platformTenantSchema);
export const platformTenantDetailResponse = z.object({
  tenant: platformTenantSchema,
  subscription: subscriptionSummarySchema,
  priceMonthly: zMoney,
  suspendReason: z.string().nullable(),
  /** tenant_settings.phone (kayıtta alınan iletişim telefonu). */
  phone: z.string().nullable(),
  owner: z.object({ id: zId, name: z.string(), email: z.string() }).nullable(),
  userCount: z.int(),
  invoices: z.array(invoiceSchema),
  payments: z.array(billingPaymentSchema),
});
/** Panelden işletme açma. Alan kuralları herkese açık kayıtla aynıdır; sahip şifresini sunucu üretir. */
export const platformTenantCreateBody = signupBody
  .pick({ businessName: true, slug: true, name: true, email: true, phone: true })
  .extend({
    planId: zId,
    /** 0: denemesiz; ilk fatura hemen açılır. */
    trialDays: z.int().min(0).max(90),
  });
export const platformTenantCreateResponse = z.object({
  id: zId,
  slug: z.string(),
  email: z.string(),
  loginUrl: z.string(),
  /** Yalnızca bu yanıtta döner; saklanmaz. */
  temporaryPassword: z.string(),
});
export const platformTenantUpdateBody = z.object({ name: zName, cancelAtPeriodEnd: z.boolean() }).partial();
export const suspendBody = z.object({ reason: zNote.min(1) });
export const extendTrialBody = z.object({ days: z.int().min(1).max(90) });
export const changePlanBody = z.object({ planId: zId });
export const resetOwnerResponse = resetLinkResponse;

export const platformInvoiceSchema = invoiceSchema
  .omit({})
  .extend({ tenantId: zId, tenantName: z.string(), tenantSlug: z.string() })
  .meta({ id: 'PlatformInvoice' });
export const platformInvoiceListQuery = pageQuery.extend({
  status: invoiceStatusSchema.optional(),
  tenantId: zId.optional(),
});
export const platformInvoiceListResponse = pageOf(platformInvoiceSchema);
/** Tutar fatura toplamıyla tam eşleşmeli. */
export const invoicePayBody = z.object({
  amount: z.int().min(1),
  method: billingMethodSchema,
  paidAt: zDateTimeInput,
  reference: zShortText.optional(),
  note: zNote.optional(),
  externalInvoiceNo: zShortText.optional(),
});
export const invoiceVoidBody = z.object({ reason: zNote.min(1) });

const planInput = {
  code: z.string().trim().regex(/^[a-z0-9_-]{2,30}$/).meta({ example: 'ozel' }),
  name: zName,
  priceMonthly: zMoney,
  maxUsers: z.int().min(1).nullable(),
  maxTables: z.int().min(1).nullable(),
  features: z.array(planFeatureSchema),
  isPublic: z.boolean(),
  sort: z.int().min(0).max(1000),
};
export const platformPlanListResponse = listOf(planSchema);
export const planCreateBody = z.object({ ...planInput, isPublic: z.boolean().default(true), sort: planInput.sort.default(0) });
export const planUpdateBody = z.object(planInput).partial();

export const platformAuditQuery = pageQuery.extend({ tenantId: zId.optional() });
export const platformAuditResponse = pageOf(
  activitySchema.omit({}).extend({ tenantId: zId.nullable(), tenantName: z.string().nullable() }).meta({ id: 'PlatformAuditEntry' }),
);

export type PlatformTenantCreateBody = z.input<typeof platformTenantCreateBody>;
export type PlatformTenantCreateResponse = z.infer<typeof platformTenantCreateResponse>;
export type PlatformAdmin = z.infer<typeof platformAdminSchema>;
export type PlatformStats = z.infer<typeof platformStatsResponse>;
export type PlatformTenant = z.infer<typeof platformTenantSchema>;
export type PlatformTenantDetail = z.infer<typeof platformTenantDetailResponse>;
export type PlatformInvoice = z.infer<typeof platformInvoiceSchema>;
