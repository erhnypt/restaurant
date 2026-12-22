import { and, eq } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { idempotencyKeys } from '../db/schema';
import { withTenant, type Tx } from '../db/withTenant';
import { AppError } from '../lib/errors';
import { sha256 } from '../lib/tokens';
import { requireAuth, requireTenant, type App } from '../types';

export const IDEMPOTENCY_TTL_MS = 48 * 60 * 60 * 1000;

const keyOf = (req: FastifyRequest): string => {
  const parsed = z.uuid().safeParse(req.headers['idempotency-key']);
  if (!parsed.success) throw new AppError('IDEMPOTENCY_KEY_REQUIRED');
  return parsed.data.toLowerCase();
};

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

export function registerIdempotency(app: App): void {
  app.addHook('preValidation', async (req) => {
    if (req.routeOptions.config.idempotent) keyOf(req);
  });
}

/**
 * İş ile anahtarı AYNI transaction'da yazar. `work` içinde yalnızca verilen `tx` kullanın.
 * Eşzamanlı tekrar unique indekste bekler ve kayıtlı yanıtı alır; hata olursa anahtar da geri alınır.
 *
 *   handler: (req, reply) => runIdempotent(req, reply, 201, async (tx) => {...; return body})
 */
export async function runIdempotent<T>(
  req: FastifyRequest,
  reply: FastifyReply,
  status: number,
  work: (tx: Tx) => Promise<T>,
): Promise<T> {
  if (!req.routeOptions.config.idempotent) throw new Error('Rota config.idempotent bildirmeli.');
  const tenantId = requireTenant(req).id;
  const { userId } = requireAuth(req);
  const key = keyOf(req);
  const path = req.url.split('?')[0]!;
  const requestHash = sha256(stable([req.method, path, req.body]));
  const mine = and(
    eq(idempotencyKeys.tenantId, tenantId),
    eq(idempotencyKeys.userId, userId),
    eq(idempotencyKeys.key, key),
  );

  const result = await withTenant(tenantId, userId, async (tx) => {
    const claim = () =>
      tx
        .insert(idempotencyKeys)
        .values({ tenantId, userId, key, method: req.method, path, requestHash })
        .onConflictDoNothing()
        .returning({ key: idempotencyKeys.key });

    if ((await claim()).length === 0) {
      const [existing] = await tx.select().from(idempotencyKeys).where(mine).for('update');
      if (existing && Date.now() - existing.createdAt.getTime() < IDEMPOTENCY_TTL_MS) {
        if (existing.requestHash !== requestHash) throw new AppError('IDEMPOTENCY_KEY_REUSED');
        return { status: existing.statusCode ?? status, body: existing.response as T };
      }
      await tx.delete(idempotencyKeys).where(mine);
      if ((await claim()).length === 0) throw new AppError('CONFLICT');
    }

    const body = await work(tx);
    await tx
      .update(idempotencyKeys)
      .set({ statusCode: status, response: body ?? null })
      .where(mine);
    return { status, body };
  });

  reply.code(result.status);
  return result.body;
}
