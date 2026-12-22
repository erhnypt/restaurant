import { z } from 'zod';
import { dayRangeQuery, listOf, withDayRange, zDateTime, zDateTimeInput, zDay, zId, zName, zNote, zPhoneInput } from './common';
import { reservationSourceSchema, reservationStatusSchema } from './enums';

const zAllergies = z.array(z.string().trim().min(1).max(60)).max(20);

export const reservationSchema = z
  .object({
    id: zId,
    guestId: zId.nullable(),
    guestName: z.string(),
    phone: z.string().nullable(),
    partySize: z.int(),
    tableId: zId.nullable(),
    tableLabel: z.string().nullable(),
    startsAt: zDateTime,
    endsAt: zDateTime,
    status: reservationStatusSchema,
    source: reservationSourceSchema,
    note: z.string().nullable(),
    allergies: z.array(z.string()),
    createdAt: zDateTime,
  })
  .meta({ id: 'Reservation' });

/** from/to: iş günü (dahil). */
export const reservationListQuery = withDayRange(
  z.object({ from: zDay, to: zDay, status: reservationStatusSchema.optional() }),
);
export const reservationListResponse = listOf(reservationSchema);

export const reservationStatsQuery = dayRangeQuery;
export const reservationStatsResponse = z.object({
  days: z.array(z.object({ date: zDay, count: z.int(), covers: z.int() })),
  sources: z.array(z.object({ source: reservationSourceSchema, count: z.int() })),
  statuses: z.array(z.object({ status: reservationStatusSchema, count: z.int() })),
});

const fields = {
  guestId: zId.nullable(),
  guestName: zName,
  phone: zPhoneInput.nullable(),
  partySize: z.int().min(1).max(100),
  tableId: zId.nullable(),
  startsAt: zDateTimeInput,
  durationMin: z.int().min(15).max(600),
  source: reservationSourceSchema,
  note: zNote.nullable(),
  allergies: zAllergies,
};
export const reservationCreateBody = z.object({
  ...fields,
  guestId: fields.guestId.optional(),
  phone: fields.phone.optional(),
  tableId: fields.tableId.optional(),
  durationMin: fields.durationMin.optional(),
  source: fields.source.default('phone'),
  note: fields.note.optional(),
  allergies: zAllergies.default([]),
  status: z.enum(['pending', 'confirmed']).default('confirmed'),
});
export const reservationUpdateBody = z.object(fields).partial();
export const reservationStatusBody = z.object({ to: reservationStatusSchema });
/** Yanıt: açılan adisyon (checkSchema). tableId yoksa rezervasyonun masası. */
export const reservationSeatBody = z.object({ tableId: zId.optional(), force: z.boolean().optional() });

export type Reservation = z.infer<typeof reservationSchema>;
export type ReservationCreateBody = z.input<typeof reservationCreateBody>;
export type ReservationStats = z.infer<typeof reservationStatsResponse>;
