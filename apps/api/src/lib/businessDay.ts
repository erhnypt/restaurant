import { businessDate, DEFAULT_DAY_START_HOUR } from '@sofra/shared';
import { tenantSettings } from '../db/schema';
import type { Tx } from '../db/withTenant';
import type { TenantContext } from '../types';

/** Kiracının şu anki iş günü (RLS: tx bu kiracının bağlamında olmalı). */
export async function currentBusinessDate(tx: Tx, tenant: TenantContext, now = new Date()): Promise<string> {
  const [row] = await tx.select({ hour: tenantSettings.dayStartHour }).from(tenantSettings);
  return businessDate(now, row?.hour ?? DEFAULT_DAY_START_HOUR, tenant.timezone);
}
