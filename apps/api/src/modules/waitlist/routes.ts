import { asc, eq } from 'drizzle-orm';
import {
  checkSchema, idParams, waitlistCreateBody, waitlistEntrySchema, waitlistQuery, waitlistResponse, waitlistSeatBody,
  waitlistUpdateBody, type WaitlistEntry,
} from '@sofra/shared';
import { waitlistEntries } from '../../db/schema';
import { AppError, found } from '../../lib/errors';
import { notify } from '../../lib/notify';
import { iso } from '../../lib/serialize';
import type { App } from '../../types';
import { idempotent, inTenant, phoneOrFail, type Ctx } from '../checks/context';
import { getCheck, openCheck } from '../checks/service';

const toEntry = (w: typeof waitlistEntries.$inferSelect): WaitlistEntry => ({
  id: w.id,
  guestName: w.guestName,
  phone: w.phone,
  partySize: w.partySize,
  quotedMin: w.quotedMin,
  note: w.note,
  status: w.status,
  checkId: w.checkId,
  createdAt: iso(w.createdAt),
});

async function lockEntry(ctx: Ctx, id: string) {
  const [row] = await ctx.tx.select().from(waitlistEntries).where(eq(waitlistEntries.id, id)).for('update');
  return found(row);
}

const changed = (ctx: Ctx, id: string) => notify(ctx.tx, ctx.tenant.id, 'waitlist', id);

export default async function routes(app: App): Promise<void> {
  const tags = ['waitlist'];

  app.get(
    '/waitlist',
    {
      config: { permission: 'floor.read' },
      schema: { operationId: 'listWaitlist', tags, querystring: waitlistQuery, response: { 200: waitlistResponse } },
    },
    (req) =>
      inTenant(req, async (ctx) => ({
        data: (
          await ctx.tx
            .select()
            .from(waitlistEntries)
            .where(eq(waitlistEntries.status, req.query.status ?? 'waiting'))
            .orderBy(asc(waitlistEntries.createdAt), asc(waitlistEntries.id))
        ).map(toEntry),
      })),
  );

  app.post(
    '/waitlist',
    {
      config: { permission: 'floor.operate', idempotent: true },
      schema: { operationId: 'createWaitlistEntry', tags, body: waitlistCreateBody, response: { 201: waitlistEntrySchema } },
    },
    (req, reply) =>
      idempotent(req, reply, 201, async (ctx) => {
        const [row] = await ctx.tx
          .insert(waitlistEntries)
          .values({ tenantId: ctx.tenant.id, ...req.body, phone: phoneOrFail(req.body.phone) })
          .returning();
        await changed(ctx, row!.id);
        return toEntry(row!);
      }),
  );

  app.patch(
    '/waitlist/:id',
    {
      config: { permission: 'floor.operate' },
      schema: {
        operationId: 'updateWaitlistEntry', tags, params: idParams, body: waitlistUpdateBody,
        response: { 200: waitlistEntrySchema },
      },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const current = await lockEntry(ctx, req.params.id);
        if (current.status === 'seated') throw new AppError('INVALID_TRANSITION');
        const set = { ...req.body, ...(req.body.phone !== undefined ? { phone: phoneOrFail(req.body.phone) } : {}) };
        if (!Object.keys(set).length) return toEntry(current);
        const [row] = await ctx.tx.update(waitlistEntries).set(set).where(eq(waitlistEntries.id, current.id)).returning();
        await changed(ctx, current.id);
        return toEntry(row!);
      }),
  );

  app.post(
    '/waitlist/:id/seat',
    {
      config: { permission: 'floor.operate' },
      schema: { operationId: 'seatWaitlistEntry', tags, params: idParams, body: waitlistSeatBody, response: { 201: checkSchema } },
    },
    async (req, reply) => {
      const check = await inTenant(req, async (ctx) => {
        const entry = await lockEntry(ctx, req.params.id);
        if (entry.status !== 'waiting') throw new AppError('INVALID_TRANSITION');
        const checkId = await openCheck(ctx, {
          channel: 'dine_in',
          tableId: req.body.tableId,
          force: req.body.force,
          partySize: entry.partySize,
          customerName: entry.guestName,
          customerPhone: entry.phone ?? undefined,
        });
        await ctx.tx.update(waitlistEntries).set({ status: 'seated', checkId }).where(eq(waitlistEntries.id, entry.id));
        await changed(ctx, entry.id);
        return getCheck(ctx, checkId);
      });
      reply.code(201);
      return check;
    },
  );
}
