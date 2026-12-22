import { eq } from 'drizzle-orm';
import type { SettingsUpdate } from '@sofra/shared';
import { tenants, tenantSettings } from '../../db/schema';
import { withTenant, type Tx } from '../../db/withTenant';
import { audit } from '../../lib/audit';
import { found } from '../../lib/errors';
import { notify } from '../../lib/notify';
import type { AuthContext, TenantContext } from '../../types';

async function read(tx: Tx, tenantId: string) {
  const [row] = await tx
    .select({ name: tenants.name, timezone: tenants.timezone, settings: tenantSettings })
    .from(tenants)
    .innerJoin(tenantSettings, eq(tenantSettings.tenantId, tenants.id))
    .where(eq(tenants.id, tenantId));
  const { name, timezone, settings } = found(row);
  return { ...settings, name, timezone };
}

export const getSettings = (tenant: TenantContext, auth: AuthContext) =>
  withTenant(tenant.id, auth.userId, (tx) => read(tx, tenant.id));

const emptyToNull = (v: string | null | undefined) => (v === '' ? null : v);

export const updateSettings = (tenant: TenantContext, auth: AuthContext, body: SettingsUpdate) =>
  withTenant(tenant.id, auth.userId, async (tx) => {
    const { name, ...fields } = body;
    for (const key of ['address', 'phone', 'email', 'taxOffice', 'taxNo'] as const) {
      if (key in fields) fields[key] = emptyToNull(fields[key]);
    }
    if (name !== undefined) await tx.update(tenants).set({ name }).where(eq(tenants.id, tenant.id));
    if (Object.keys(fields).length) await tx.update(tenantSettings).set(fields).where(eq(tenantSettings.tenantId, tenant.id));
    if (Object.keys(body).length) {
      await audit(tx, {
        tenantId: tenant.id,
        actor: { type: 'user', id: auth.userId, name: auth.name },
        action: 'settings.updated',
        entityType: 'settings',
        data: { fields: Object.keys(body) },
      });
      await notify(tx, tenant.id, 'settings');
    }
    return read(tx, tenant.id);
  });
