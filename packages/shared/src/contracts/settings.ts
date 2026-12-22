import { z } from 'zod';
import { zMoney, zName, zRateBp, zShortText } from './common';

const zTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).meta({ example: '12:00' });
export const openingSlotSchema = z.object({ open: zTime, close: zTime });
export const WEEKDAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
const slots = z.array(openingSlotSchema).max(4);
/** Gün yoksa veya boş diziyse kapalı. */
export const openingHoursSchema = z
  .object({ mon: slots, tue: slots, wed: slots, thu: slots, fri: slots, sat: slots, sun: slots })
  .partial();

export const notificationPrefsSchema = z
  .object({ lowStock: z.boolean(), lateTicket: z.boolean(), newReservation: z.boolean(), soldOut: z.boolean() })
  .partial();

const fields = {
  address: zShortText.nullable(),
  phone: zShortText.nullable(),
  email: zShortText.nullable(),
  taxOffice: zShortText.nullable(),
  taxNo: zShortText.nullable(),
  dayStartHour: z.int().min(0).max(12),
  ticketTargetMin: z.int().min(1).max(240),
  tableTurnMin: z.int().min(10).max(600),
  coversGoal: zMoney.max(100_000),
  defaultReservationMin: z.int().min(15).max(600),
  defaultVatBp: zRateBp,
  /** Her 100 TL ödemeye kazanılan puan; 0 puan kazandırmaz. */
  loyaltyPointsPer100: z.int().min(0).max(1000),
  /** Bir puanın indirim değeri (kuruş). */
  loyaltyPointValue: zMoney.min(1).max(100_000),
  openingHours: openingHoursSchema,
  notificationPrefs: notificationPrefsSchema,
};

export const tenantSettingsSchema = z.object(fields).meta({ id: 'TenantSettings' });
export const settingsResponse = z.object({ name: z.string(), timezone: z.string(), ...fields }).meta({ id: 'Settings' });
export const settingsUpdateBody = z.object({ name: zName, ...fields }).partial();

export type TenantSettings = z.infer<typeof tenantSettingsSchema>;
export type Settings = z.infer<typeof settingsResponse>;
export type SettingsUpdate = z.infer<typeof settingsUpdateBody>;
export type OpeningHours = z.infer<typeof openingHoursSchema>;
export type NotificationPrefs = z.infer<typeof notificationPrefsSchema>;
