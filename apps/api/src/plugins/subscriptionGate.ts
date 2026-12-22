import { computeSubscription } from '@sofra/shared';
import { AppError } from '../lib/errors';
import type { App, TenantContext } from '../types';

/** Salt okunur ve askıda da açık kalan yollar. */
const EXEMPT = /^\/api\/v1\/(auth|me|subscription|exports)(\/|$)/;

export function registerSubscriptionGate(app: App): void {
  app.addHook('onRequest', async (req) => {
    const rules = req.routeOptions.config;
    const url = req.routeOptions.url;
    if (!url || !req.tenant || rules.public || rules.platform) return;
    if (!EXEMPT.test(url)) {
      const { access } = computeSubscription(req.tenant.subscription, new Date());
      if (access === 'none') throw new AppError('SUBSCRIPTION_SUSPENDED');
      if (access === 'read_only' && req.method !== 'GET' && req.method !== 'HEAD') {
        throw new AppError('SUBSCRIPTION_READ_ONLY');
      }
    }
    if (rules.feature && !req.tenant.features.includes(rules.feature)) throw new AppError('FEATURE_NOT_IN_PLAN');
  });
}

/** Yeni kayıttan önce: `current` mevcut kayıt sayısı. */
export function assertWithinPlanLimit(tenant: TenantContext, resource: 'users' | 'tables', current: number): void {
  const max = resource === 'users' ? tenant.maxUsers : tenant.maxTables;
  if (max !== null && current >= max) throw new AppError('PLAN_LIMIT_REACHED', { details: { resource, max } });
}
