import { computeSubscription, type SubscriptionSummary } from '@sofra/shared';
import type { TenantContext } from '../types';

export function subscriptionSummary(t: TenantContext, now = new Date()): SubscriptionSummary {
  const state = computeSubscription(t.subscription, now);
  return {
    ...state,
    isTrial: t.subscription.isTrial,
    paidThrough: t.subscription.paidThrough.toISOString(),
    cancelAtPeriodEnd: t.subscription.cancelAtPeriodEnd,
    planCode: t.planCode,
    planName: t.planName,
    features: t.features,
    maxUsers: t.maxUsers,
    maxTables: t.maxTables,
  };
}
