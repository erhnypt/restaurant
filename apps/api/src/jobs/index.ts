import { and, eq, isNotNull, isNull, lt, or, sql } from 'drizzle-orm';
import { computeSubscription } from '@sofra/shared';
import type { Config } from '../config';
import {
  idempotencyKeys, passwordResetTokens, plans, platformSessions, refreshTokens, subscriptions, tenants,
} from '../db/schema';
import { withPlatform, type Tx } from '../db/withPlatform';
import { withTenant } from '../db/withTenant';
import { IDEMPOTENCY_TTL_MS } from '../plugins/idempotency';
import { invalidateTenantCache } from '../plugins/tenant';
import type { App } from '../types';
import { ensureBilling } from './billing';

const INTERVAL_MS = 60 * 60 * 1000;

export interface JobResult {
  /** Kilit başka süreçteyse true. */
  skipped: boolean;
  invoiced: number;
  rolled: number;
}

const tryLock = async (tx: Tx): Promise<boolean> =>
  (await tx.execute<{ ok: boolean }>(sql`select pg_try_advisory_xact_lock(hashtext('sofra_jobs')) as ok`)).rows[0]!.ok;

/** Faturaları açar, listeleme durumunu eşitler, süresi dolan kayıtları siler. Tekrar çalıştırmak güvenlidir. */
export async function runJobs(config: Pick<Config, 'SAAS_VAT_BP'>, now = new Date()): Promise<JobResult> {
  const rolledTenants: string[] = [];
  const result = await withPlatform(async (tx): Promise<JobResult> => {
    if (!(await tryLock(tx))) return { skipped: true, invoiced: 0, rolled: 0 };
    let invoiced = 0;
    const rows = await tx
      .select({ sub: subscriptions, planName: plans.name })
      .from(subscriptions)
      .innerJoin(plans, eq(plans.id, subscriptions.planId))
      .innerJoin(tenants, and(eq(tenants.id, subscriptions.tenantId), isNull(tenants.deletedAt)))
      .orderBy(subscriptions.id)
      .for('update', { of: subscriptions });
    for (const { sub, planName } of rows) {
      const step = await ensureBilling(tx, sub, { planName, vatBp: config.SAAS_VAT_BP, now });
      if (step === 'invoiced') invoiced++;
      if (step === 'rolled') rolledTenants.push(sub.tenantId);
      else {
        const { status } = computeSubscription(sub, now);
        if (status !== sub.status) await tx.update(subscriptions).set({ status }).where(eq(subscriptions.id, sub.id));
      }
    }

    await tx.delete(platformSessions).where(lt(platformSessions.expiresAt, now));
    await tx.delete(refreshTokens).where(lt(refreshTokens.expiresAt, now));
    await tx.delete(passwordResetTokens).where(or(lt(passwordResetTokens.expiresAt, now), isNotNull(passwordResetTokens.usedAt)));
    return { skipped: false, invoiced, rolled: rolledTenants.length };
  });
  for (const id of rolledTenants) invalidateTenantCache(id);
  if (!result.skipped) await purgeIdempotencyKeys(now);
  return result;
}

/** Platform rolünün bu tabloda yetkisi yok: kiracı başına `withTenant` (platform transaction'ı dışında). */
async function purgeIdempotencyKeys(now: Date): Promise<void> {
  const before = new Date(now.getTime() - IDEMPOTENCY_TTL_MS);
  const ids = await withPlatform((tx) => tx.select({ id: tenants.id }).from(tenants));
  for (const { id } of ids) {
    await withTenant(id, null, (tx) => tx.delete(idempotencyKeys).where(lt(idempotencyKeys.createdAt, before)));
  }
}

/** server.ts dinlemeden önce çağırır: açılışta bir kez, sonra saatlik. Testlerde otomatik başlamaz. */
export function startJobs(app: App): () => Promise<void> {
  let running: Promise<void> | null = null;
  const tick = () => {
    running ??= runJobs(app.config)
      .then((r) => {
        if (r.invoiced || r.rolled) app.log.info(r, 'abonelik işi');
      })
      .catch((err: Error) => app.log.error({ message: err.message }, 'zamanlanmış iş hatası'))
      .finally(() => {
        running = null;
      });
  };
  tick();
  const timer = setInterval(tick, INTERVAL_MS);
  timer.unref();
  return async () => {
    clearInterval(timer);
    await running;
  };
}
