/** Platform: faturalar ve elle ödeme işaretleme. */
import { and, desc, eq, lt, or } from 'drizzle-orm';
import type { z } from 'zod';
import { computeRenewal, computeSubscription, type invoicePayBody, type platformInvoiceListQuery } from '@sofra/shared';
import { billingPayments, invoices, subscriptions, tenants } from '../../db/schema';
import { withPlatform, type Tx } from '../../db/withPlatform';
import { AppError, found } from '../../lib/errors';
import { notify } from '../../lib/notify';
import { decodeCursor, paginate } from '../../lib/pagination';
import { invalidateTenantCache } from '../../plugins/tenant';
import type { PlatformAdminContext } from '../../types';
import { toInvoice } from '../subscription/serialize';
import { platformAudit } from './service';

/** Ödeme yapan ile sunucu saati arasındaki makul sapma. */
const CLOCK_SKEW_MS = 5 * 60 * 1000;

const selectInvoices = (tx: Tx) =>
  tx
    .select({ invoice: invoices, tenantName: tenants.name, tenantSlug: tenants.slug })
    .from(invoices)
    .innerJoin(tenants, eq(tenants.id, invoices.tenantId));

type InvoiceRow = Awaited<ReturnType<typeof selectInvoices>>[number];

const toPlatformInvoice = (r: InvoiceRow) => ({
  ...toInvoice(r.invoice),
  tenantId: r.invoice.tenantId,
  tenantName: r.tenantName,
  tenantSlug: r.tenantSlug,
});

export async function listInvoices(query: z.output<typeof platformInvoiceListQuery>) {
  const after = decodeCursor(query.cursor, 2);
  const at = after ? new Date(String(after[0])) : null;
  const rows = await withPlatform((tx) =>
    selectInvoices(tx)
      .where(
        and(
          query.status ? eq(invoices.status, query.status) : undefined,
          query.tenantId ? eq(invoices.tenantId, query.tenantId) : undefined,
          at ? or(lt(invoices.createdAt, at), and(eq(invoices.createdAt, at), lt(invoices.id, String(after![1])))) : undefined,
        ),
      )
      .orderBy(desc(invoices.createdAt), desc(invoices.id))
      .limit(query.limit + 1),
  );
  const page = paginate(rows, query.limit, (r) => [r.invoice.createdAt.toISOString(), r.invoice.id]);
  return { ...page, data: page.data.map(toPlatformInvoice) };
}

/** Kilit sırası: abonelik, sonra fatura (iş ve plan değişikliği de bu sırayı izler). */
async function lockInvoice(tx: Tx, id: string) {
  const [ref] = await tx.select({ tenantId: invoices.tenantId }).from(invoices).where(eq(invoices.id, id));
  const { tenantId } = found(ref);
  const [sub] = await tx.select().from(subscriptions).where(eq(subscriptions.tenantId, tenantId)).for('update');
  const [invoice] = await tx.select().from(invoices).where(eq(invoices.id, id)).for('update');
  if (invoice!.status !== 'open') {
    throw new AppError('CONFLICT', { message: invoice!.status === 'paid' ? 'Fatura zaten ödenmiş.' : 'Fatura iptal edilmiş.' });
  }
  return { invoice: invoice!, sub: sub! };
}

const one = async (tx: Tx, id: string) => toPlatformInvoice((await selectInvoices(tx).where(eq(invoices.id, id)))[0]!);

const invalid = (path: string, message: string) => new AppError('VALIDATION_ERROR', { details: [{ path, message }] });

export async function pay(admin: PlatformAdminContext, id: string, body: z.output<typeof invoicePayBody>) {
  const paidAt = new Date(body.paidAt);
  const result = await withPlatform(async (tx) => {
    const { invoice, sub } = await lockInvoice(tx, id);
    if (paidAt.getTime() > Date.now() + CLOCK_SKEW_MS) throw invalid('paidAt', 'Ödeme tarihi gelecekte olamaz.');
    if (body.amount !== invoice.total) throw invalid('amount', 'Tutar fatura toplamıyla aynı olmalı.');

    // Elle askı ödemeyle kalkmaz ama ödenmiş günleri de yakmaz.
    const renewal = computeRenewal({ ...sub, manualSuspendedAt: null }, paidAt);
    const next = {
      paidThrough: renewal.periodEnd,
      anchorDay: renewal.anchorDay,
      isTrial: false,
      cancelAtPeriodEnd: false,
    };
    await tx.insert(billingPayments).values({
      tenantId: sub.tenantId,
      invoiceId: id,
      provider: 'manual',
      method: body.method,
      amount: body.amount,
      paidAt,
      reference: body.reference ?? null,
      note: body.note ?? null,
      recordedByAdminId: admin.id,
    });
    await tx
      .update(invoices)
      .set({
        status: 'paid',
        paidAt,
        periodStart: renewal.periodStart,
        periodEnd: renewal.periodEnd,
        externalInvoiceNo: body.externalInvoiceNo ?? null,
      })
      .where(eq(invoices.id, id));
    const { status } = computeSubscription({ ...sub, ...next }, new Date());
    await tx.update(subscriptions).set({ ...next, status }).where(eq(subscriptions.id, sub.id));
    await platformAudit(tx, admin, sub.tenantId, 'invoice.paid', 'invoice', id, {
      number: invoice.number,
      amount: body.amount,
      method: body.method,
    });
    await notify(tx, sub.tenantId, 'subscription');
    return { tenantId: sub.tenantId, invoice: await one(tx, id) };
  });
  invalidateTenantCache(result.tenantId);
  return result.invoice;
}

export const voidInvoice = (admin: PlatformAdminContext, id: string, reason: string) =>
  withPlatform(async (tx) => {
    const { invoice, sub } = await lockInvoice(tx, id);
    await tx.update(invoices).set({ status: 'void' }).where(eq(invoices.id, id));
    await platformAudit(tx, admin, sub.tenantId, 'invoice.voided', 'invoice', id, { number: invoice.number, reason });
    await notify(tx, sub.tenantId, 'subscription');
    return one(tx, id);
  });
