import { settingsResponse, settingsUpdateBody } from '@sofra/shared';
import { invalidateTenantCache } from '../../plugins/tenant';
import { requireAuth, requireTenant, type App } from '../../types';
import * as service from './service';

export default async function routes(app: App): Promise<void> {
  app.get('/settings', {
    config: { permission: 'settings.write' },
    schema: { operationId: 'getSettings', tags: ['settings'], response: { 200: settingsResponse } },
  }, (req) => service.getSettings(requireTenant(req), requireAuth(req)));

  app.patch('/settings', {
    config: { permission: 'settings.write' },
    schema: { operationId: 'updateSettings', tags: ['settings'], body: settingsUpdateBody, response: { 200: settingsResponse } },
  }, async (req) => {
    const tenant = requireTenant(req);
    const result = await service.updateSettings(tenant, requireAuth(req), req.body);
    invalidateTenantCache(tenant.id);
    return result;
  });
}
