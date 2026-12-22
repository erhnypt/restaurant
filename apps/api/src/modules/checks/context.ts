/** P2 modüllerinin ortak yardımcıları. */
import type { FastifyReply, FastifyRequest } from 'fastify';
import { sql, type AnyColumn, type SQL } from 'drizzle-orm';
import { businessDate, DEFAULT_DAY_START_HOUR, normalizePhone } from '@sofra/shared';
import { tenantSettings } from '../../db/schema';
import { withTenant, type Tx } from '../../db/withTenant';
import { audit } from '../../lib/audit';
import { AppError } from '../../lib/errors';
import { decodeCursor } from '../../lib/pagination';
import { runIdempotent } from '../../plugins/idempotency';
import { requireAuth, requireTenant, type AuthContext, type TenantContext } from '../../types';

export interface Ctx {
  tx: Tx;
  tenant: TenantContext;
  auth: AuthContext;
}

export function inTenant<T>(req: FastifyRequest, fn: (ctx: Ctx) => Promise<T>): Promise<T> {
  const tenant = requireTenant(req);
  const auth = requireAuth(req);
  return withTenant(tenant.id, auth.userId, (tx) => fn({ tx, tenant, auth }));
}

export function idempotent<T>(
  req: FastifyRequest,
  reply: FastifyReply,
  status: number,
  fn: (ctx: Ctx) => Promise<T>,
): Promise<T> {
  return runIdempotent(req, reply, status, (tx) => fn({ tx, tenant: requireTenant(req), auth: requireAuth(req) }));
}

export function record(
  { tx, tenant, auth }: Ctx,
  action: string,
  entityType: string,
  entityId: string,
  data?: Record<string, unknown>,
): Promise<void> {
  return audit(tx, {
    tenantId: tenant.id,
    actor: { type: 'user', id: auth.userId, name: auth.name },
    action,
    entityType,
    entityId,
    data,
  });
}

export async function settingsOf(tx: Tx) {
  const [row] = await tx.select().from(tenantSettings);
  return {
    dayStartHour: row?.dayStartHour ?? DEFAULT_DAY_START_HOUR,
    ticketTargetMin: row?.ticketTargetMin ?? 15,
    defaultReservationMin: row?.defaultReservationMin ?? 120,
    defaultVatBp: row?.defaultVatBp ?? 1000,
  };
}

export async function today({ tx, tenant }: Ctx, now = new Date()): Promise<string> {
  return businessDate(now, (await settingsOf(tx)).dayStartHour, tenant.timezone);
}

export function invalid(path: string, message: string): AppError {
  return new AppError('VALIDATION_ERROR', { details: [{ path, message }] });
}

export function phoneOrFail(input: string | null | undefined, path = 'phone'): string | null {
  if (!input) return null;
  const phone = normalizePhone(input);
  if (!phone) throw invalid(path, 'Geçerli bir telefon numarası girin.');
  return phone;
}

/** (created_at, id) azalan keyset: imlecin gerisindeki satırlar. */
export function keysetBefore(cursor: string | undefined, createdAt: AnyColumn, id: AnyColumn): SQL | undefined {
  const values = decodeCursor(cursor, 2);
  if (!values) return undefined;
  const [at, key] = values.map(String) as [string, string];
  if (Number.isNaN(Date.parse(at)) || !/^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(key)) {
    throw invalid('cursor', 'Geçersiz imleç.');
  }
  return sql`(${createdAt}, ${id}) < (${new Date(at).toISOString()}::timestamptz, ${key}::uuid)`;
}

export const round3 = (n: number): number => Math.round(n * 1000) / 1000;
