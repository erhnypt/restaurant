import { z } from 'zod';
import { listOf, zDateTime, zDateTimeInput, zDay, zId, zMoney, zName, zNote, zShortText } from './common';
import { departmentSchema, staffColorSchema } from './enums';

export const staffSchema = z
  .object({
    id: zId,
    name: z.string(),
    department: departmentSchema,
    title: z.string().nullable(),
    phone: z.string().nullable(),
    hourlyWage: zMoney,
    weeklyHours: z.int(),
    color: staffColorSchema,
    isActive: z.boolean(),
    onShift: z.boolean(),
  })
  .meta({ id: 'StaffMember' });
export const staffListResponse = listOf(staffSchema);
const staffInput = {
  name: zName,
  department: departmentSchema,
  title: zShortText.nullable(),
  phone: zShortText.nullable(),
  hourlyWage: zMoney,
  weeklyHours: z.int().min(0).max(100),
  color: staffColorSchema,
};
export const staffCreateBody = z.object({
  ...staffInput,
  title: staffInput.title.optional(),
  phone: staffInput.phone.optional(),
  hourlyWage: zMoney.default(0),
  weeklyHours: staffInput.weeklyHours.default(45),
  color: staffColorSchema.default('plum'),
});
export const staffUpdateBody = z.object({ ...staffInput, isActive: z.boolean() }).partial();

export const shiftSchema = z
  .object({
    id: zId,
    staffId: zId,
    staffName: z.string(),
    startsAt: zDateTime,
    endsAt: zDateTime,
    breakMin: z.int(),
    note: z.string().nullable(),
  })
  .meta({ id: 'Shift' });
export const shiftListQuery = z.object({ from: zDay, to: zDay });
export const shiftListResponse = listOf(shiftSchema);
const shiftInput = {
  staffId: zId,
  startsAt: zDateTimeInput,
  endsAt: zDateTimeInput,
  breakMin: z.int().min(0).max(600),
  note: zNote.nullable(),
};
export const shiftCreateBody = z
  .object({ ...shiftInput, breakMin: shiftInput.breakMin.default(0), note: shiftInput.note.optional() })
  .refine((v) => new Date(v.endsAt) > new Date(v.startsAt), { path: ['endsAt'], message: 'Bitiş, başlangıçtan sonra olmalı.' })
  .meta({ example: { staffId: '0190a000-0000-7000-8000-000000000000', startsAt: '2026-01-05T09:00:00Z', endsAt: '2026-01-05T17:00:00Z' } });
export const shiftUpdateBody = z.object(shiftInput).partial();
export const copyWeekBody = z.object({ fromWeekStart: zDay, toWeekStart: zDay });
export const copyWeekResponse = z.object({ created: z.int(), skipped: z.int() });

export type StaffMember = z.infer<typeof staffSchema>;
export type Shift = z.infer<typeof shiftSchema>;
