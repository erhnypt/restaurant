import type { billingPayments, invoices } from '../../db/schema';
import { iso } from '../../lib/serialize';

export const toInvoice = (r: typeof invoices.$inferSelect) => ({
  id: r.id,
  number: r.number,
  status: r.status,
  planName: r.planName,
  net: r.net,
  vat: r.vat,
  total: r.total,
  periodStart: iso(r.periodStart),
  periodEnd: iso(r.periodEnd),
  dueAt: iso(r.dueAt),
  paidAt: iso(r.paidAt),
  externalInvoiceNo: r.externalInvoiceNo,
  createdAt: iso(r.createdAt),
});

export const toPayment = (r: typeof billingPayments.$inferSelect) => ({
  id: r.id,
  invoiceId: r.invoiceId,
  provider: r.provider,
  providerRef: r.providerRef,
  method: r.method,
  amount: r.amount,
  paidAt: iso(r.paidAt),
  reference: r.reference,
  note: r.note,
  createdAt: iso(r.createdAt),
});
