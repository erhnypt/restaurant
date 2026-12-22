import { z } from 'zod';
import { listOf, zDateTime, zId, zName, zNote, zPhoneInput } from './common';
import { waitlistStatusSchema } from './enums';

export const waitlistEntrySchema = z
  .object({
    id: zId,
    guestName: z.string(),
    phone: z.string().nullable(),
    partySize: z.int(),
    quotedMin: z.int().nullable(),
    note: z.string().nullable(),
    status: waitlistStatusSchema,
    checkId: zId.nullable(),
    createdAt: zDateTime,
  })
  .meta({ id: 'WaitlistEntry' });

export const waitlistQuery = z.object({ status: waitlistStatusSchema.optional() });
export const waitlistResponse = listOf(waitlistEntrySchema);
export const waitlistCreateBody = z.object({
  guestName: zName,
  phone: zPhoneInput.optional(),
  partySize: z.int().min(1).max(100),
  quotedMin: z.int().min(0).max(600).optional(),
  note: zNote.optional(),
});
export const waitlistUpdateBody = z
  .object({
    guestName: zName,
    phone: zPhoneInput.nullable(),
    partySize: z.int().min(1).max(100),
    quotedMin: z.int().min(0).max(600).nullable(),
    note: zNote.nullable(),
    status: z.enum(['waiting', 'left']),
  })
  .partial();
/** Yanıt: açılan adisyon (checkSchema). */
export const waitlistSeatBody = z.object({ tableId: zId, force: z.boolean().optional() });

export type WaitlistEntry = z.infer<typeof waitlistEntrySchema>;
