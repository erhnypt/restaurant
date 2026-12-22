import { z } from 'zod';
import { listOf, pageOf, pageQuery, zDateTime, zDay, zId, zMoney } from './common';
import { actorTypeSchema, unitSchema } from './enums';
import { reservationSchema } from './reservations';

export const overviewResponse = z
  .object({
    businessDate: zDay,
    /** Kapanmış adisyon cirosu. */
    revenue: zMoney,
    revenueLastWeek: zMoney,
    /** Açık adisyon tutarı (ciroya dahil değil). */
    openTotal: zMoney,
    covers: z.int(),
    coversGoal: z.int(),
    avgPerCover: zMoney,
    hourly: z.array(
      z.object({
        hour: z.int().min(0).max(23),
        revenue: zMoney,
        tickets: z.int(),
        lastWeekRevenue: zMoney,
        lastWeekTickets: z.int(),
      }),
    ),
    kitchen: z.object({
      new: z.int(),
      preparing: z.int(),
      ready: z.int(),
      late: z.int(),
      avgTicketMin: z.number().nullable(),
    }),
    occupancy: z.object({ tables: z.int(), occupied: z.int(), seats: z.int(), seatedCovers: z.int() }),
    upcomingReservations: z.array(reservationSchema),
    topProducts: z.array(z.object({ productId: zId, name: z.string(), qty: z.int(), revenue: zMoney })),
    lowStock: z.array(
      z.object({ ingredientId: zId, name: z.string(), onHand: z.number(), parLevel: z.number(), unit: unitSchema }),
    ),
  })
  .meta({ id: 'Overview' });

export const activitySchema = z
  .object({
    id: zId,
    createdAt: zDateTime,
    actorType: actorTypeSchema,
    actorId: zId.nullable(),
    actorName: z.string().nullable(),
    action: z.string(),
    entityType: z.string().nullable(),
    entityId: zId.nullable(),
    data: z.record(z.string(), z.unknown()),
  })
  .meta({ id: 'Activity' });
export const activityQuery = pageQuery;
export const activityResponse = pageOf(activitySchema);

export const alertsResponse = listOf(
  z.object({
    type: z.enum(['low_stock', 'late_ticket', 'sold_out', 'unassigned_reservation', 'subscription']),
    severity: z.enum(['info', 'warning', 'danger']),
    title: z.string(),
    entityId: zId.nullable(),
    at: zDateTime,
  }),
);

export const searchQuery = z.object({ q: z.string().trim().min(1).max(100) });
export const searchResponse = listOf(
  z.object({
    type: z.enum(['product', 'guest', 'table', 'check']),
    id: zId,
    title: z.string(),
    subtitle: z.string().nullable(),
  }),
);

export type Overview = z.infer<typeof overviewResponse>;
export type Activity = z.infer<typeof activitySchema>;
