import { sql } from 'drizzle-orm';
import { healthResponse, metaResponse } from '@sofra/shared';
import { getPools } from '../db/pools';
import type { App } from '../types';

export const API_VERSION = '1.0.0';

export async function systemRoutes(app: App): Promise<void> {
  const config = { public: true, tenant: false };
  app.get(
    '/health',
    { config, schema: { operationId: 'getHealth', tags: ['public'], response: { 200: healthResponse } } },
    async () => {
      await getPools().app.db.execute(sql`select 1`);
      return { status: 'ok' as const, time: new Date().toISOString() };
    },
  );
  app.get(
    '/meta',
    { config, schema: { operationId: 'getMeta', tags: ['public'], response: { 200: metaResponse } } },
    async () => ({
      apiVersion: API_VERSION,
      minAndroidVersion: app.config.MIN_ANDROID_VERSION,
      baseDomain: app.config.BASE_DOMAIN,
      trialDays: app.config.TRIAL_DAYS,
      publicSignup: app.config.PUBLIC_SIGNUP,
    }),
  );
}
