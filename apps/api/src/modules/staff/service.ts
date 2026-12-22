import { and, asc, eq, gt, gte, lt, lte } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import type { z } from 'zod';
import {
  addDays, businessDayRange, DEFAULT_DAY_START_HOUR, zonedParts, zonedToUtc, type shiftCreateBody,
  type shiftUpdateBody, type staffCreateBody, type staffUpdateBody,
} from '@sofra/shared';
import { checks, diningTables, shifts, staffMembers, tenantSettings } from '../../db/schema';
import { withTenant, type Tx } from '../../db/withTenant';
import { audit } from '../../lib/audit';
import { AppError, found } from '../../lib/errors';
import { notify } from '../../lib/notify';
import { iso } from '../../lib/serialize';
import type { AuthContext, TenantContext } from '../../types';

export interface Ctx {
  tenant: TenantContext;
  auth: AuthContext;
}

const run = <T>(c: Ctx, fn: (tx: Tx) => Promise<T>) => withTenant(c.tenant.id, c.auth.userId, fn);

/** Denetim data'sına ücret yazılmaz. */
const log = async (tx: Tx, c: Ctx, action: string, entityType: 'staff' | 'shift', entityId: string | null, data = {}) => {
  await audit(tx, {
    tenantId: c.tenant.id,
    actor: { type: 'user', id: c.auth.userId, name: c.auth.name },
    action,
    entityType,
    entityId,
    data,
  });
  await notify(tx, c.tenant.id, 'staff', entityId);
};

const toStaff = (r: typeof staffMembers.$inferSelect, onShift: boolean) => ({
  id: r.id,
  name: r.name,
  department: r.department,
  title: r.title,
  phone: r.phone,
  hourlyWage: r.hourlyWage,
  weeklyHours: r.weeklyHours,
  color: r.color,
  isActive: r.isActive,
  onShift,
});

async function onShiftIds(tx: Tx): Promise<Set<string>> {
  const now = new Date();
  const rows = await tx.select({ staffId: shifts.staffId }).from(shifts).where(and(lte(shifts.startsAt, now), gt(shifts.endsAt, now)));
  return new Set(rows.map((r) => r.staffId));
}

export const listStaff = (c: Ctx) =>
  run(c, async (tx) => {
    const rows = await tx.select().from(staffMembers).orderBy(asc(staffMembers.name), asc(staffMembers.id));
    const active = await onShiftIds(tx);
    return rows.map((r) => toStaff(r, active.has(r.id)));
  });

export const createStaff = (c: Ctx, body: z.output<typeof staffCreateBody>) =>
  run(c, async (tx) => {
    const [row] = await tx.insert(staffMembers).values({ ...body, id: uuidv7(), tenantId: c.tenant.id }).returning();
    await log(tx, c, 'staff.created', 'staff', row!.id, { name: row!.name });
    return toStaff(row!, false);
  });

export const updateStaff = (c: Ctx, id: string, body: z.output<typeof staffUpdateBody>) =>
  run(c, async (tx) => {
    const [current] = await tx.select().from(staffMembers).where(eq(staffMembers.id, id)).for('update');
    found(current);
    let row = current!;
    if (Object.keys(body).length) {
      row = (await tx.update(staffMembers).set(body).where(eq(staffMembers.id, id)).returning())[0]!;
      if (body.isActive === false) await unassign(tx, id);
      await log(tx, c, 'staff.updated', 'staff', id, { name: row.name, fields: Object.keys(body) });
    }
    return toStaff(row, (await onShiftIds(tx)).has(id));
  });

const unassign = (tx: Tx, staffId: string) =>
  tx.update(diningTables).set({ assignedStaffId: null }).where(eq(diningTables.assignedStaffId, staffId));

/** Geçmişi (vardiya, adisyon) olan personel pasifleştirilir, yoksa silinir. */
export const deleteStaff = (c: Ctx, id: string) =>
  run(c, async (tx) => {
    const [current] = await tx.select().from(staffMembers).where(eq(staffMembers.id, id)).for('update');
    found(current);
    const [shift] = await tx.select({ id: shifts.id }).from(shifts).where(eq(shifts.staffId, id)).limit(1);
    const [check] = await tx.select({ id: checks.id }).from(checks).where(eq(checks.serverStaffId, id)).limit(1);
    await unassign(tx, id);
    const keep = !!(shift || check);
    if (keep) await tx.update(staffMembers).set({ isActive: false }).where(eq(staffMembers.id, id));
    else await tx.delete(staffMembers).where(eq(staffMembers.id, id));
    await log(tx, c, keep ? 'staff.deactivated' : 'staff.deleted', 'staff', id, { name: current!.name });
  });

async function dayStartHour(tx: Tx): Promise<number> {
  const [row] = await tx.select({ h: tenantSettings.dayStartHour }).from(tenantSettings);
  return row?.h ?? DEFAULT_DAY_START_HOUR;
}

const shiftColumns = {
  id: shifts.id,
  staffId: shifts.staffId,
  staffName: staffMembers.name,
  startsAt: shifts.startsAt,
  endsAt: shifts.endsAt,
  breakMin: shifts.breakMin,
  note: shifts.note,
};

const selectShifts = (tx: Tx) =>
  tx.select(shiftColumns).from(shifts).innerJoin(staffMembers, eq(staffMembers.id, shifts.staffId));

const toShift = (r: Awaited<ReturnType<typeof selectShifts>>[number]) => ({
  ...r,
  startsAt: iso(r.startsAt),
  endsAt: iso(r.endsAt),
});

/** from/to iş günü (dahil); vardiya başlangıcına göre. */
export const listShifts = (c: Ctx, from: string, to: string) =>
  run(c, async (tx) => {
    const hour = await dayStartHour(tx);
    const rows = await selectShifts(tx)
      .where(
        and(
          gte(shifts.startsAt, businessDayRange(from, hour, c.tenant.timezone).from),
          lt(shifts.startsAt, businessDayRange(to, hour, c.tenant.timezone).to),
        ),
      )
      .orderBy(asc(shifts.startsAt), asc(staffMembers.name), asc(shifts.id));
    return rows.map(toShift);
  });

const invalid = (path: string, message: string) => new AppError('VALIDATION_ERROR', { details: [{ path, message }] });

function assertShiftShape(startsAt: Date, endsAt: Date, breakMin: number): void {
  const minutes = (endsAt.getTime() - startsAt.getTime()) / 60_000;
  if (minutes <= 0) throw invalid('endsAt', 'Bitiş, başlangıçtan sonra olmalı.');
  if (minutes > 24 * 60) throw invalid('endsAt', 'Vardiya 24 saati aşamaz.');
  if (breakMin >= minutes) throw invalid('breakMin', 'Mola vardiya süresinden kısa olmalı.');
}

async function assertAssignable(tx: Tx, staffId: string): Promise<void> {
  const [staff] = await tx.select({ isActive: staffMembers.isActive }).from(staffMembers).where(eq(staffMembers.id, staffId));
  if (!staff) throw new AppError('INVALID_REFERENCE');
  if (!staff.isActive) throw new AppError('CONFLICT', { message: 'Pasif personele vardiya verilemez.' });
}

const oneShift = async (tx: Tx, id: string) => toShift((await selectShifts(tx).where(eq(shifts.id, id)))[0]!);

export const createShift = (c: Ctx, body: z.output<typeof shiftCreateBody>) =>
  run(c, async (tx) => {
    const startsAt = new Date(body.startsAt);
    const endsAt = new Date(body.endsAt);
    assertShiftShape(startsAt, endsAt, body.breakMin);
    await assertAssignable(tx, body.staffId);
    const id = uuidv7();
    await tx.insert(shifts).values({ id, tenantId: c.tenant.id, staffId: body.staffId, startsAt, endsAt, breakMin: body.breakMin, note: body.note ?? null });
    await log(tx, c, 'shift.created', 'shift', id);
    return oneShift(tx, id);
  });

export const updateShift = (c: Ctx, id: string, body: z.output<typeof shiftUpdateBody>) =>
  run(c, async (tx) => {
    const [current] = await tx.select().from(shifts).where(eq(shifts.id, id)).for('update');
    found(current);
    if (!Object.keys(body).length) return oneShift(tx, id);
    const startsAt = body.startsAt ? new Date(body.startsAt) : current!.startsAt;
    const endsAt = body.endsAt ? new Date(body.endsAt) : current!.endsAt;
    assertShiftShape(startsAt, endsAt, body.breakMin ?? current!.breakMin);
    if (body.staffId && body.staffId !== current!.staffId) await assertAssignable(tx, body.staffId);
    await tx.update(shifts).set({ ...body, startsAt, endsAt }).where(eq(shifts.id, id));
    await log(tx, c, 'shift.updated', 'shift', id);
    return oneShift(tx, id);
  });

export const deleteShift = (c: Ctx, id: string) =>
  run(c, async (tx) => {
    const [row] = await tx.delete(shifts).where(eq(shifts.id, id)).returning({ id: shifts.id });
    found(row);
    await log(tx, c, 'shift.deleted', 'shift', id);
  });

/** Haftayı duvar saati korunarak kopyalar; çakışan ve pasif personelin vardiyaları atlanır. */
export const copyWeek = (c: Ctx, fromStart: string, toStart: string) =>
  run(c, async (tx) => {
    const hour = await dayStartHour(tx);
    const tz = c.tenant.timezone;
    const delta = Math.round((Date.parse(toStart) - Date.parse(fromStart)) / 86_400_000);
    const move = (d: Date) => {
      const p = zonedParts(d, tz);
      return zonedToUtc({ ...p, day: p.day + delta }, tz);
    };
    const source = await tx
      .select({ shift: shifts, isActive: staffMembers.isActive })
      .from(shifts)
      .innerJoin(staffMembers, eq(staffMembers.id, shifts.staffId))
      .where(
        and(
          gte(shifts.startsAt, businessDayRange(fromStart, hour, tz).from),
          lt(shifts.startsAt, businessDayRange(addDays(fromStart, 6), hour, tz).to),
        ),
      )
      .orderBy(asc(shifts.startsAt));
    let created = 0;
    for (const { shift, isActive } of source) {
      const startsAt = move(shift.startsAt);
      const endsAt = move(shift.endsAt);
      const [clash] = await tx
        .select({ id: shifts.id })
        .from(shifts)
        .where(and(eq(shifts.staffId, shift.staffId), lt(shifts.startsAt, endsAt), gt(shifts.endsAt, startsAt)))
        .limit(1);
      if (!isActive || clash) continue;
      await tx.insert(shifts).values({
        id: uuidv7(), tenantId: c.tenant.id, staffId: shift.staffId, startsAt, endsAt, breakMin: shift.breakMin, note: shift.note,
      });
      created++;
    }
    if (created) await log(tx, c, 'shift.week_copied', 'shift', null, { fromStart, toStart, created });
    return { created, skipped: source.length - created };
  });
