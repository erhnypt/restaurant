import { z } from 'zod';
import { pageOf, pageQuery, zDateTime, zDay, zEmail, zId, zMoney, zName, zNote, zPhoneInput } from './common';
import { channelSchema, checkStatusSchema, reservationStatusSchema } from './enums';

const zTags = z.array(z.string().trim().min(1).max(60)).max(20);

const guestFields = {
  id: zId,
  name: z.string(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  allergies: z.array(z.string()),
  tags: z.array(z.string()),
  notes: z.string().nullable(),
  isVip: z.boolean(),
  anonymizedAt: zDateTime.nullable(),
  createdAt: zDateTime,
  visits: z.int(),
  totalSpent: zMoney,
  points: z.int(),
  lastVisitAt: zDateTime.nullable(),
};
export const guestSchema = z.object(guestFields).meta({ id: 'Guest' });
export const guestDetailSchema = z
  .object({
    ...guestFields,
    reservations: z.array(
      z.object({ id: zId, startsAt: zDateTime, partySize: z.int(), status: reservationStatusSchema }),
    ),
    checks: z.array(
      z.object({
        id: zId,
        number: z.int(),
        businessDate: zDay,
        channel: channelSchema,
        status: checkStatusSchema,
        total: zMoney,
        pointsEarned: z.int(),
        pointsRedeemed: z.int(),
        items: z.array(z.object({ productId: zId, name: z.string(), qty: z.int() })),
      }),
    ),
  })
  .meta({ id: 'GuestDetail' });

export const guestListQuery = pageQuery.extend({
  q: z.string().trim().max(100).optional(),
  /** regular: en az 5 kapalı adisyon; new: kapalı adisyonu yok. */
  segment: z.enum(['vip', 'regular', 'new', 'allergy']).optional(),
});
export const guestListResponse = pageOf(guestSchema);

const input = {
  name: zName,
  phone: zPhoneInput.nullable(),
  email: zEmail.nullable(),
  /** Sağlık verisi sayılabilir: isteğe bağlı, loglara yazılmaz. */
  allergies: zTags,
  tags: zTags,
  notes: zNote.nullable(),
  isVip: z.boolean(),
};
export const guestCreateBody = z.object({
  ...input,
  phone: input.phone.optional(),
  email: input.email.optional(),
  allergies: zTags.default([]),
  tags: zTags.default([]),
  notes: input.notes.optional(),
  isVip: z.boolean().default(false),
});
export const guestUpdateBody = z.object(input).partial();

export type Guest = z.infer<typeof guestSchema>;
export type GuestDetail = z.infer<typeof guestDetailSchema>;
export type GuestCreateBody = z.input<typeof guestCreateBody>;
