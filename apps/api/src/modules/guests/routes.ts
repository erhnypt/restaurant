import type { z } from 'zod';
import { and, count, desc, eq, ilike, inArray, isNull, max, ne, or, sql, sum } from 'drizzle-orm';
import {
  guestCreateBody, guestDetailSchema, guestListQuery, guestListResponse, guestSchema, guestUpdateBody, idParams,
  type Guest,
} from '@sofra/shared';
import { checks, guests, orderItems, orders, reservations, waitlistEntries } from '../../db/schema';
import { AppError, found } from '../../lib/errors';
import { notify } from '../../lib/notify';
import { paginate } from '../../lib/pagination';
import { iso } from '../../lib/serialize';
import type { App } from '../../types';
import { pointBalances } from '../checks/points';
import { inTenant, keysetBefore, phoneOrFail, record, type Ctx } from '../checks/context';

const ANONYMOUS = 'Anonim misafir';
type Row = typeof guests.$inferSelect;

/** Liste süzgeci. Sayfalama keyset olduğundan süzme veritabanında yapılır. */
function inSegment(segment: NonNullable<z.infer<typeof guestListQuery>['segment']>) {
  // Alt sorgu checks üstünde de RLS altında çalışır: yalnızca bu işletmenin adisyonları.
  const closed = sql`(select count(*) from ${checks} where ${checks.guestId} = ${guests.id} and ${checks.status} = 'closed')`;
  switch (segment) {
    case 'vip': return eq(guests.isVip, true);
    case 'allergy': return sql`cardinality(${guests.allergies}) > 0`;
    case 'new': return sql`${closed} = 0`;
    case 'regular': return sql`${closed} >= 5`;
  }
}

/** Ziyaret ve harcama kapanmış adisyonlardan hesaplanır. */
async function withStats(ctx: Ctx, rows: Row[]): Promise<Guest[]> {
  const stats = rows.length
    ? await ctx.tx
        .select({ guestId: checks.guestId, visits: count(), spent: sum(checks.total), last: max(checks.closedAt) })
        .from(checks)
        .where(and(eq(checks.status, 'closed'), inArray(checks.guestId, rows.map((r) => r.id))))
        .groupBy(checks.guestId)
    : [];
  const points = await pointBalances(ctx.tx, rows.map((r) => r.id));
  return rows.map((g) => {
    const s = stats.find((x) => x.guestId === g.id);
    return {
      id: g.id,
      name: g.name,
      phone: g.phone,
      email: g.email,
      allergies: g.allergies,
      tags: g.tags,
      notes: g.notes,
      isVip: g.isVip,
      anonymizedAt: iso(g.anonymizedAt),
      createdAt: iso(g.createdAt),
      visits: s?.visits ?? 0,
      totalSpent: Number(s?.spent ?? 0),
      points: points.get(g.id) ?? 0,
      lastVisitAt: iso(s?.last),
    };
  });
}

async function lockGuest(ctx: Ctx, id: string): Promise<Row> {
  const [row] = await ctx.tx.select().from(guests).where(eq(guests.id, id)).for('update');
  return found(row);
}

/** Misafiri ve rezervasyon/adisyon/bekleme listesi kopyalarını temizler; tutarlar kalır. */
async function anonymize(ctx: Ctx, guest: Row): Promise<void> {
  const { tx } = ctx;
  const booked = await tx
    .update(reservations)
    .set({ guestName: ANONYMOUS, phone: null, note: null, allergies: [] })
    .where(or(eq(reservations.guestId, guest.id), guest.phone ? eq(reservations.phone, guest.phone) : undefined))
    .returning({ id: reservations.id });
  const billed = await tx
    .update(checks)
    .set({ customerName: ANONYMOUS, customerPhone: null, deliveryAddress: null })
    .where(
      or(
        eq(checks.guestId, guest.id),
        guest.phone ? eq(checks.customerPhone, guest.phone) : undefined,
        booked.length ? inArray(checks.reservationId, booked.map((r) => r.id)) : undefined,
      ),
    )
    .returning({ id: checks.id });
  const waiting = or(
    guest.phone ? eq(waitlistEntries.phone, guest.phone) : undefined,
    billed.length ? inArray(waitlistEntries.checkId, billed.map((c) => c.id)) : undefined,
  );
  if (waiting) {
    await tx.update(waitlistEntries).set({ guestName: ANONYMOUS, phone: null, note: null }).where(waiting);
  }
  await tx
    .update(guests)
    .set({
      name: ANONYMOUS, phone: null, email: null, allergies: [], tags: [], notes: null, isVip: false,
      anonymizedAt: new Date(),
    })
    .where(eq(guests.id, guest.id));
  await record(ctx, 'guest.anonymized', 'guest', guest.id);
  for (const topic of ['reservations', 'checks', 'waitlist'] as const) await notify(tx, ctx.tenant.id, topic, null);
}

export default async function routes(app: App): Promise<void> {
  const tags = ['guests'];

  app.get(
    '/guests',
    {
      config: { permission: 'guests.read' },
      schema: { operationId: 'listGuests', tags, querystring: guestListQuery, response: { 200: guestListResponse } },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const { q, segment, limit, cursor } = req.query;
        const like = q ? `%${q.replace(/[\\%_]/g, '\\$&')}%` : null;
        const digits = q?.replace(/\D/g, '').replace(/^0+/, '') ?? '';
        const rows = await ctx.tx
          .select()
          .from(guests)
          .where(
            and(
              isNull(guests.anonymizedAt),
              segment && inSegment(segment),
              like
                ? or(
                    ilike(guests.name, like),
                    ilike(guests.email, like),
                    digits.length >= 3 ? sql`${guests.phone} like ${`%${digits}%`}` : undefined,
                  )
                : undefined,
              keysetBefore(cursor, guests.createdAt, guests.id),
            ),
          )
          .orderBy(desc(guests.createdAt), desc(guests.id))
          .limit(limit + 1);
        const page = paginate(rows, limit, (g) => [g.createdAt.toISOString(), g.id]);
        return { ...page, data: await withStats(ctx, page.data) };
      }),
  );

  app.post(
    '/guests',
    {
      config: { permission: 'guests.write' },
      schema: { operationId: 'createGuest', tags, body: guestCreateBody, response: { 201: guestSchema } },
    },
    async (req, reply) => {
      const guest = await inTenant(req, async (ctx) => {
        const [row] = await ctx.tx
          .insert(guests)
          .values({ tenantId: ctx.tenant.id, ...req.body, phone: phoneOrFail(req.body.phone) })
          .returning();
        return (await withStats(ctx, [row!]))[0]!;
      });
      reply.code(201);
      return guest;
    },
  );

  app.get(
    '/guests/:id',
    {
      config: { permission: 'guests.read' },
      schema: { operationId: 'getGuest', tags, params: idParams, response: { 200: guestDetailSchema } },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const [row] = await ctx.tx.select().from(guests).where(eq(guests.id, req.params.id));
        const [guest] = await withStats(ctx, [found(row)]);
        const booked = await ctx.tx
          .select()
          .from(reservations)
          .where(eq(reservations.guestId, req.params.id))
          .orderBy(desc(reservations.startsAt))
          .limit(50);
        const billed = await ctx.tx
          .select()
          .from(checks)
          .where(eq(checks.guestId, req.params.id))
          .orderBy(desc(checks.createdAt))
          .limit(50);
        const lines = billed.length
          ? await ctx.tx
              .select({
                checkId: orders.checkId, productId: orderItems.productId, name: orderItems.name,
                qty: sql<number>`sum(${orderItems.qty})::int`,
              })
              .from(orderItems)
              .innerJoin(orders, eq(orders.id, orderItems.orderId))
              .where(and(inArray(orders.checkId, billed.map((c) => c.id)), ne(orders.status, 'cancelled'), isNull(orderItems.voidedAt)))
              .groupBy(orders.checkId, orderItems.productId, orderItems.name)
              .orderBy(orderItems.name)
          : [];
        return {
          ...guest!,
          reservations: booked.map((r) => ({ id: r.id, startsAt: iso(r.startsAt), partySize: r.partySize, status: r.status })),
          checks: billed.map((c) => ({
            id: c.id, number: c.number, businessDate: c.businessDate, channel: c.channel, status: c.status, total: c.total,
            pointsEarned: c.pointsEarned, pointsRedeemed: c.pointsRedeemed,
            items: lines.filter((l) => l.checkId === c.id).map(({ productId, name, qty }) => ({ productId, name, qty })),
          })),
        };
      }),
  );

  app.patch(
    '/guests/:id',
    {
      config: { permission: 'guests.write' },
      schema: { operationId: 'updateGuest', tags, params: idParams, body: guestUpdateBody, response: { 200: guestSchema } },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const current = await lockGuest(ctx, req.params.id);
        if (current.anonymizedAt) throw new AppError('CONFLICT', { message: 'Anonimleştirilmiş kayıt değiştirilemez.' });
        const set = { ...req.body, ...(req.body.phone !== undefined ? { phone: phoneOrFail(req.body.phone) } : {}) };
        if (Object.keys(set).length) await ctx.tx.update(guests).set(set).where(eq(guests.id, current.id));
        const [row] = await ctx.tx.select().from(guests).where(eq(guests.id, current.id));
        return (await withStats(ctx, [row!]))[0]!;
      }),
  );

  app.post(
    '/guests/:id/anonymize',
    {
      config: { permission: 'guests.erase' },
      schema: { operationId: 'anonymizeGuest', tags, params: idParams, response: { 200: guestSchema } },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const current = await lockGuest(ctx, req.params.id);
        if (!current.anonymizedAt) await anonymize(ctx, current);
        const [row] = await ctx.tx.select().from(guests).where(eq(guests.id, current.id));
        return (await withStats(ctx, [row!]))[0]!;
      }),
  );
}
