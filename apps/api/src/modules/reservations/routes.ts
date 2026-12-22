import { and, asc, eq, gte, lt } from 'drizzle-orm';
import {
  addDays, businessDate, businessDayRange, canTransitionReservation, checkSchema, completedEndsAt, idParams,
  reservationCreateBody, reservationListQuery, reservationListResponse, reservationSchema, reservationSeatBody,
  reservationStatsQuery, reservationStatsResponse, reservationStatusBody, reservationUpdateBody, type Reservation,
} from '@sofra/shared';
import { diningTables, guests, reservations } from '../../db/schema';
import { AppError, found } from '../../lib/errors';
import { notify } from '../../lib/notify';
import { iso } from '../../lib/serialize';
import type { App } from '../../types';
import { idempotent, inTenant, invalid, phoneOrFail, record, settingsOf, type Ctx } from '../checks/context';
import { getCheck, openCheck } from '../checks/service';

type Row = typeof reservations.$inferSelect;

const toReservation = (r: Row, tableLabel: string | null): Reservation => ({
  id: r.id,
  guestId: r.guestId,
  guestName: r.guestName,
  phone: r.phone,
  partySize: r.partySize,
  tableId: r.tableId,
  tableLabel,
  startsAt: iso(r.startsAt),
  endsAt: iso(r.endsAt),
  status: r.status,
  source: r.source,
  note: r.note,
  allergies: r.allergies,
  createdAt: iso(r.createdAt),
});

async function getReservation(ctx: Ctx, id: string): Promise<Reservation> {
  const [row] = await ctx.tx
    .select({ r: reservations, label: diningTables.label })
    .from(reservations)
    .leftJoin(diningTables, eq(diningTables.id, reservations.tableId))
    .where(eq(reservations.id, id));
  return toReservation(found(row).r, row!.label);
}

async function lockReservation(ctx: Ctx, id: string): Promise<Row> {
  const [row] = await ctx.tx.select().from(reservations).where(eq(reservations.id, id)).for('update');
  return found(row);
}

/** İş günü aralığı [from 05:00, to+1 05:00). */
async function range(ctx: Ctx, from: string, to: string) {
  const { dayStartHour } = await settingsOf(ctx.tx);
  return {
    dayStartHour,
    where: and(
      gte(reservations.startsAt, businessDayRange(from, dayStartHour, ctx.tenant.timezone).from),
      lt(reservations.startsAt, businessDayRange(to, dayStartHour, ctx.tenant.timezone).to),
    ),
  };
}

async function assertActiveTable(ctx: Ctx, tableId: string | null | undefined): Promise<void> {
  if (!tableId) return;
  const [table] = await ctx.tx.select().from(diningTables).where(eq(diningTables.id, tableId));
  if (!table?.isActive) throw new AppError('INVALID_REFERENCE', { details: { tableId } });
}

const changed = async (ctx: Ctx, id: string) => {
  await notify(ctx.tx, ctx.tenant.id, 'reservations', id);
  await notify(ctx.tx, ctx.tenant.id, 'floor', null);
};

const countBy = <T extends string>(values: T[]) => {
  const map = new Map<T, number>();
  for (const v of values) map.set(v, (map.get(v) ?? 0) + 1);
  return [...map];
};

/** Telefon kapanırken geçen birkaç dakika için pay. */
const PAST_GRACE_MS = 15 * 60_000;
function assertNotPast(start: Date): void {
  if (start.getTime() < Date.now() - PAST_GRACE_MS) throw invalid('startsAt', 'Geçmiş bir saate rezervasyon yapılamaz.');
}

export default async function routes(app: App): Promise<void> {
  const tags = ['reservations'];

  app.get(
    '/reservations',
    {
      config: { permission: 'reservations.read' },
      schema: { operationId: 'listReservations', tags, querystring: reservationListQuery, response: { 200: reservationListResponse } },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const { from, to, status } = req.query;
        const rows = await ctx.tx
          .select({ r: reservations, label: diningTables.label })
          .from(reservations)
          .leftJoin(diningTables, eq(diningTables.id, reservations.tableId))
          .where(and((await range(ctx, from, to)).where, status ? eq(reservations.status, status) : undefined))
          .orderBy(asc(reservations.startsAt), asc(reservations.id));
        return { data: rows.map((x) => toReservation(x.r, x.label)) };
      }),
  );

  app.get(
    '/reservations/stats',
    {
      config: { permission: 'reservations.read' },
      schema: {
        operationId: 'getReservationStats', tags, querystring: reservationStatsQuery,
        response: { 200: reservationStatsResponse },
      },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const { from, to } = req.query;
        const { where, dayStartHour } = await range(ctx, from, to);
        const rows = await ctx.tx.select().from(reservations).where(where);
        // Gün ve kaynak dağılımı gerçekleşen/beklenenleri sayar; iptal ve gelmeyen yalnızca durum dağılımında.
        const live = rows.filter((r) => r.status !== 'cancelled' && r.status !== 'no_show');
        const dated = live.map((r) => ({ ...r, date: businessDate(r.startsAt, dayStartHour, ctx.tenant.timezone) }));
        const days = [];
        for (let date = from; date <= to; date = addDays(date, 1)) {
          const mine = dated.filter((r) => r.date === date);
          days.push({ date, count: mine.length, covers: mine.reduce((sum, r) => sum + r.partySize, 0) });
        }
        return {
          days,
          sources: countBy(live.map((r) => r.source)).map(([source, count]) => ({ source, count })),
          statuses: countBy(rows.map((r) => r.status)).map(([status, count]) => ({ status, count })),
        };
      }),
  );

  app.post(
    '/reservations',
    {
      config: { permission: 'reservations.write', idempotent: true },
      schema: { operationId: 'createReservation', tags, body: reservationCreateBody, response: { 201: reservationSchema } },
    },
    (req, reply) =>
      idempotent(req, reply, 201, async (ctx) => {
        const { durationMin, startsAt, ...body } = req.body;
        const phone = phoneOrFail(body.phone);
        await assertActiveTable(ctx, body.tableId);
        let guestId = body.guestId ?? null;
        if (!guestId && phone) {
          const [known] = await ctx.tx.select({ id: guests.id }).from(guests).where(eq(guests.phone, phone));
          guestId = known?.id ?? null;
        }
        const start = new Date(startsAt);
        assertNotPast(start);
        const minutes = durationMin ?? (await settingsOf(ctx.tx)).defaultReservationMin;
        const [row] = await ctx.tx
          .insert(reservations)
          .values({
            tenantId: ctx.tenant.id,
            ...body,
            guestId,
            phone,
            startsAt: start,
            endsAt: new Date(start.getTime() + minutes * 60_000),
          })
          .returning({ id: reservations.id });
        await changed(ctx, row!.id);
        return getReservation(ctx, row!.id);
      }),
  );

  app.patch(
    '/reservations/:id',
    {
      config: { permission: 'reservations.write' },
      schema: {
        operationId: 'updateReservation', tags, params: idParams, body: reservationUpdateBody,
        response: { 200: reservationSchema },
      },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const current = await lockReservation(ctx, req.params.id);
        if (current.status === 'completed' || current.status === 'cancelled') throw new AppError('INVALID_TRANSITION');
        const { durationMin, startsAt, ...body } = req.body;
        if (body.tableId !== undefined && body.tableId !== current.tableId) {
          if (current.status === 'seated') {
            throw new AppError('CONFLICT', { message: 'Oturan misafirin masası adisyondan taşınır.' });
          }
          await assertActiveTable(ctx, body.tableId);
        }
        const set: Partial<Row> = {
          ...body,
          ...(body.phone !== undefined ? { phone: phoneOrFail(body.phone) } : {}),
        };
        if (startsAt !== undefined || durationMin !== undefined) {
          const start = startsAt ? new Date(startsAt) : current.startsAt;
          // Aynı saatle kaydetmek (süre, not düzeltmesi) geçmiş rezervasyonda da serbest.
          if (Math.floor(start.getTime() / 60_000) !== Math.floor(current.startsAt.getTime() / 60_000)) assertNotPast(start);
          const length = durationMin ? durationMin * 60_000 : current.endsAt.getTime() - current.startsAt.getTime();
          Object.assign(set, { startsAt: start, endsAt: new Date(start.getTime() + length) });
        }
        if (Object.keys(set).length) {
          await ctx.tx.update(reservations).set(set).where(eq(reservations.id, current.id));
          await changed(ctx, current.id);
        }
        return getReservation(ctx, current.id);
      }),
  );

  app.post(
    '/reservations/:id/status',
    {
      config: { permission: 'reservations.write' },
      schema: {
        operationId: 'setReservationStatus', tags, params: idParams, body: reservationStatusBody,
        response: { 200: reservationSchema },
      },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const current = await lockReservation(ctx, req.params.id);
        const { to } = req.body;
        if (!canTransitionReservation(current.status, to)) throw new AppError('INVALID_TRANSITION');
        // Oturtma adisyon açar: POST /reservations/:id/seat.
        if (to === 'seated') throw new AppError('INVALID_TRANSITION', { message: 'Misafiri masaya oturtma işlemiyle alın.' });
        await ctx.tx
          .update(reservations)
          .set({ status: to, ...(to === 'completed' ? { endsAt: completedEndsAt(current.startsAt, new Date()) } : {}) })
          .where(eq(reservations.id, current.id));
        if (to === 'cancelled' || to === 'no_show') await record(ctx, `reservation.${to}`, 'reservation', current.id);
        await changed(ctx, current.id);
        return getReservation(ctx, current.id);
      }),
  );

  app.post(
    '/reservations/:id/seat',
    {
      config: { permission: 'reservations.write' },
      schema: { operationId: 'seatReservation', tags, params: idParams, body: reservationSeatBody, response: { 201: checkSchema } },
    },
    async (req, reply) => {
      const check = await inTenant(req, async (ctx) => {
        const current = await lockReservation(ctx, req.params.id);
        if (!canTransitionReservation(current.status, 'seated')) throw new AppError('INVALID_TRANSITION');
        const tableId = req.body.tableId ?? current.tableId;
        if (!tableId) throw invalid('tableId', 'Masa seçilmeli.');
        const id = await openCheck(ctx, {
          channel: 'dine_in',
          tableId,
          reservationId: current.id,
          partySize: current.partySize,
          force: req.body.force,
        });
        return getCheck(ctx, id);
      });
      reply.code(201);
      return check;
    },
  );
}
