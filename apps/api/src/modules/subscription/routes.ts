import { and, desc, eq, lt, or, sql } from 'drizzle-orm';
import { subscriptionInvoicesQuery, subscriptionInvoicesResponse, subscriptionResponse } from '@sofra/shared';
import { paymentInfo } from '../../config';
import { diningTables, invoices, users } from '../../db/schema';
import { withTenant } from '../../db/withTenant';
import { decodeCursor, paginate } from '../../lib/pagination';
import { subscriptionSummary } from '../../lib/subscriptionSummary';
import { requireAuth, requireTenant, type App } from '../../types';
import { toInvoice } from './serialize';

export default async function routes(app: App): Promise<void> {
  const config = { permission: 'billing.read' } as const;

  app.get('/subscription', {
    config,
    schema: { operationId: 'getSubscription', tags: ['subscription'], response: { 200: subscriptionResponse } },
  }, async (req) => {
    const tenant = requireTenant(req);
    return withTenant(tenant.id, requireAuth(req).userId, async (tx) => {
      const count = sql<number>`count(*)::int`;
      const [u] = await tx.select({ n: count }).from(users).where(eq(users.isActive, true));
      const [t] = await tx.select({ n: count }).from(diningTables).where(eq(diningTables.isActive, true));
      const [open] = await tx.select().from(invoices).where(eq(invoices.status, 'open'));
      return {
        subscription: subscriptionSummary(tenant),
        priceMonthly: tenant.priceMonthly,
        usage: { users: u!.n, tables: t!.n },
        openInvoice: open ? toInvoice(open) : null,
        paymentInfo: paymentInfo(app.config),
      };
    });
  });

  app.get('/subscription/invoices', {
    config,
    schema: {
      operationId: 'listSubscriptionInvoices', tags: ['subscription'],
      querystring: subscriptionInvoicesQuery, response: { 200: subscriptionInvoicesResponse },
    },
  }, async (req) => {
    const tenant = requireTenant(req);
    const { limit, cursor } = req.query;
    const after = decodeCursor(cursor, 2);
    const at = after ? new Date(String(after[0])) : null;
    const rows = await withTenant(tenant.id, requireAuth(req).userId, (tx) =>
      tx
        .select()
        .from(invoices)
        .where(at ? or(lt(invoices.createdAt, at), and(eq(invoices.createdAt, at), lt(invoices.id, String(after![1])))) : undefined)
        .orderBy(desc(invoices.createdAt), desc(invoices.id))
        .limit(limit + 1),
    );
    const page = paginate(rows, limit, (r) => [r.createdAt.toISOString(), r.id]);
    return { ...page, data: page.data.map(toInvoice) };
  });
}
