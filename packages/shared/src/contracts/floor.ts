import { z } from 'zod';
import { listOf, zDateTime, zId, zMoney, zName } from './common';
import { tableShapeSchema, tableStatusSchema } from './enums';

export const sectionSchema = z.object({ id: zId, name: z.string(), sort: z.int() }).meta({ id: 'Section' });
export const sectionCreateBody = z.object({ name: zName, sort: z.int().min(0).max(1000).default(0) });
export const sectionUpdateBody = z.object({ name: zName, sort: z.int().min(0).max(1000) }).partial();
export const sectionListResponse = listOf(sectionSchema);

const geometry = {
  x: z.int().min(0).max(200),
  y: z.int().min(0).max(200),
  w: z.int().min(1).max(20),
  h: z.int().min(1).max(20),
};

export const tableSchema = z
  .object({
    id: zId,
    sectionId: zId,
    label: z.string(),
    seats: z.int(),
    shape: tableShapeSchema,
    ...geometry,
    needsCleaning: z.boolean(),
    assignedStaffId: zId.nullable(),
    isActive: z.boolean(),
  })
  .meta({ id: 'DiningTable' });

const tableFields = {
  sectionId: zId,
  label: z.string().trim().min(1).max(20),
  seats: z.int().min(1).max(50),
  shape: tableShapeSchema,
  ...geometry,
  assignedStaffId: zId.nullable(),
};
export const tableCreateBody = z.object({
  ...tableFields,
  shape: tableShapeSchema.default('square'),
  x: geometry.x.default(0),
  y: geometry.y.default(0),
  w: geometry.w.default(2),
  h: geometry.h.default(2),
  assignedStaffId: zId.nullable().optional(),
});
export const tableUpdateBody = z.object({ ...tableFields, isActive: z.boolean() }).partial();
export const tableListResponse = listOf(tableSchema);

export const floorTableSchema = tableSchema
  .omit({})
  .extend({
    status: tableStatusSchema,
    assignedStaffName: z.string().nullable(),
    check: z
      .object({
        id: zId,
        number: z.int(),
        partySize: z.int(),
        openedAt: zDateTime,
        billRequestedAt: zDateTime.nullable(),
        total: zMoney,
        paidTotal: zMoney,
        orderCount: z.int(),
        readyCount: z.int(),
        serverName: z.string().nullable(),
      })
      .nullable(),
    reservation: z.object({ id: zId, guestName: z.string(), startsAt: zDateTime, partySize: z.int() }).nullable(),
  })
  .meta({ id: 'FloorTable' });

export const floorResponse = z.object({ sections: z.array(sectionSchema), tables: z.array(floorTableSchema) });

export const floorLayoutBody = z.object({
  tables: z.array(z.object({ id: zId, sectionId: zId.optional(), ...geometry })).min(1).max(500),
});

export type Section = z.infer<typeof sectionSchema>;
export type DiningTable = z.infer<typeof tableSchema>;
export type FloorTable = z.infer<typeof floorTableSchema>;
export type FloorResponse = z.infer<typeof floorResponse>;
