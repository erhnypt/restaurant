import {
  idParams, noContent, resetLinkResponse, userCreateBody, userCreateResponse, userListResponse, userSchema, userUpdateBody,
} from '@sofra/shared';
import { publicUrl } from '../../config';
import { requireAuth, requireTenant, type App } from '../../types';
import * as service from './service';

export default async function routes(app: App): Promise<void> {
  const config = { permission: 'users.manage' } as const;

  app.get('/users', {
    config,
    schema: { operationId: 'listUsers', tags: ['settings'], response: { 200: userListResponse } },
  }, async (req) => ({ data: await service.listUsers(requireTenant(req), requireAuth(req)) }));

  // Geçici şifre döndüğü için idempotency yok (yanıt saklanmamalı).
  app.post('/users', {
    config,
    schema: { operationId: 'createUser', tags: ['settings'], body: userCreateBody, response: { 201: userCreateResponse } },
  }, async (req, reply) => {
    reply.code(201);
    return service.createUser(requireTenant(req), requireAuth(req), req.body);
  });

  app.patch('/users/:id', {
    config,
    schema: { operationId: 'updateUser', tags: ['settings'], params: idParams, body: userUpdateBody, response: { 200: userSchema } },
  }, (req) => service.updateUser(requireTenant(req), requireAuth(req), req.params.id, req.body));

  app.delete('/users/:id', {
    config,
    schema: { operationId: 'deleteUser', tags: ['settings'], params: idParams, response: { 204: noContent } },
  }, async (req, reply) => {
    await service.deleteUser(requireTenant(req), requireAuth(req), req.params.id);
    reply.code(204);
    return null;
  });

  app.post('/users/:id/reset-password', {
    config,
    schema: { operationId: 'resetUserPassword', tags: ['settings'], params: idParams, response: { 200: resetLinkResponse } },
  }, async (req) => {
    const tenant = requireTenant(req);
    const { token, expiresAt } = await service.resetPassword(tenant, requireAuth(req), req.params.id);
    return {
      resetUrl: publicUrl(app.config, tenant.slug, `/sifre-belirle?token=${token}`),
      expiresAt: expiresAt.toISOString(),
    };
  });
}
