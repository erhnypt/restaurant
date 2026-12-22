import {
  publicPlansResponse, publicTenantResponse, signupBody, signupResponse, slugAvailableQuery, slugAvailableResponse, slugParams,
} from '@sofra/shared';
import { signupRateLimit } from '../../plugins/rateLimit';
import { resolveTenant } from '../../plugins/tenant';
import { AppError } from '../../lib/errors';
import type { App } from '../../types';
import * as service from './service';

export default async function routes(app: App): Promise<void> {
  const config = { public: true, tenant: false } as const;

  app.get('/public/plans', {
    config,
    schema: { operationId: 'listPublicPlans', tags: ['public'], response: { 200: publicPlansResponse } },
  }, async () => ({ data: await service.publicPlans() }));

  app.get('/public/tenants/:slug', {
    config,
    schema: { operationId: 'getPublicTenant', tags: ['public'], params: slugParams, response: { 200: publicTenantResponse } },
  }, async (req) => {
    const tenant = await resolveTenant(req.params.slug);
    if (!tenant) throw new AppError('TENANT_NOT_FOUND');
    return { slug: tenant.slug, name: tenant.name };
  });

  app.get('/public/slug-available', {
    config,
    schema: { operationId: 'checkSlugAvailable', tags: ['public'], querystring: slugAvailableQuery, response: { 200: slugAvailableResponse } },
  }, (req) => service.slugAvailable(req.query.slug));

  app.post('/public/signup', {
    config: { ...config, rateLimit: signupRateLimit },
    // Gövde doğrulamasından önce: kapalıyken her istek 403 alır.
    onRequest: async () => {
      if (!app.config.PUBLIC_SIGNUP) throw new AppError('SIGNUP_DISABLED');
    },
    schema: { operationId: 'signup', tags: ['public'], body: signupBody, response: { 201: signupResponse } },
  }, async (req, reply) => {
    const result = await service.signup(app.config, req.body);
    reply.code(201);
    return result;
  });
}
