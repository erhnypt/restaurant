import {
  changePlanBody, extendTrialBody, idParams, invoicePayBody, invoiceVoidBody, noContent, okResponse, planCreateBody, planSchema,
  planUpdateBody, platformAdminSchema, platformAuditQuery, platformAuditResponse, platformInvoiceListQuery,
  platformInvoiceListResponse, platformInvoiceSchema, platformLoginBody, platformPlanListResponse, platformStatsResponse,
  platformTenantCreateBody, platformTenantCreateResponse, platformTenantDetailResponse, platformTenantListQuery, platformTenantListResponse, platformTenantUpdateBody,
  resetOwnerResponse, suspendBody,
} from '@sofra/shared';
import type { FastifyRequest } from 'fastify';
import { clearPlatformCookie, setPlatformCookie } from '../../lib/cookies';
import { createPlatformSession, destroyPlatformSession } from '../../plugins/auth';
import { loginIpLimit, loginRateLimit } from '../../plugins/rateLimit';
import type { App, PlatformAdminContext } from '../../types';
import * as billing from './billing';
import * as service from './service';
import * as tenantsService from './tenants';

const admin = (req: FastifyRequest): PlatformAdminContext => req.platformAdmin!;

export default async function routes(app: App): Promise<void> {
  const config = { platform: true } as const;
  const tags = ['platform'];

  app.post('/platform/auth/login', {
    config: { platform: true, public: true, rateLimit: loginRateLimit },
    preHandler: loginIpLimit(app),
    schema: { operationId: 'platformLogin', tags, body: platformLoginBody, response: { 200: platformAdminSchema } },
  }, async (req, reply) => {
    const who = await service.login(req.body.email, req.body.password);
    setPlatformCookie(reply, app.config, await createPlatformSession(who.id));
    return who;
  });

  app.post('/platform/auth/logout', {
    config: { platform: true, public: true },
    schema: { operationId: 'platformLogout', tags, response: { 200: okResponse } },
  }, async (req, reply) => {
    await destroyPlatformSession(req);
    clearPlatformCookie(reply, app.config);
    return { ok: true as const };
  });

  app.get('/platform/me', {
    config,
    schema: { operationId: 'platformMe', tags, response: { 200: platformAdminSchema } },
  }, async (req) => admin(req));

  app.get('/platform/stats', {
    config,
    schema: { operationId: 'platformStats', tags, response: { 200: platformStatsResponse } },
  }, () => tenantsService.stats());

  app.get('/platform/tenants', {
    config,
    schema: { operationId: 'listPlatformTenants', tags, querystring: platformTenantListQuery, response: { 200: platformTenantListResponse } },
  }, (req) => tenantsService.list(req.query));

  app.post('/platform/tenants', {
    config,
    schema: {
      operationId: 'createPlatformTenant', tags, body: platformTenantCreateBody,
      response: { 201: platformTenantCreateResponse },
    },
  }, async (req, reply) => {
    const result = await tenantsService.create(app.config, admin(req), req.body);
    reply.code(201);
    return result;
  });

  app.get('/platform/tenants/:id', {
    config,
    schema: { operationId: 'getPlatformTenant', tags, params: idParams, response: { 200: platformTenantDetailResponse } },
  }, (req) => tenantsService.detail(req.params.id));

  app.patch('/platform/tenants/:id', {
    config,
    schema: {
      operationId: 'updatePlatformTenant', tags, params: idParams, body: platformTenantUpdateBody,
      response: { 200: platformTenantDetailResponse },
    },
  }, (req) => tenantsService.update(app.config, admin(req), req.params.id, req.body));

  app.post('/platform/tenants/:id/suspend', {
    config,
    schema: { operationId: 'suspendTenant', tags, params: idParams, body: suspendBody, response: { 200: platformTenantDetailResponse } },
  }, (req) => tenantsService.suspend(admin(req), req.params.id, req.body.reason));

  app.post('/platform/tenants/:id/unsuspend', {
    config,
    schema: { operationId: 'unsuspendTenant', tags, params: idParams, response: { 200: platformTenantDetailResponse } },
  }, (req) => tenantsService.unsuspend(admin(req), req.params.id));

  app.post('/platform/tenants/:id/extend-trial', {
    config,
    schema: { operationId: 'extendTrial', tags, params: idParams, body: extendTrialBody, response: { 200: platformTenantDetailResponse } },
  }, (req) => tenantsService.extendTrial(app.config, admin(req), req.params.id, req.body.days));

  app.post('/platform/tenants/:id/change-plan', {
    config,
    schema: { operationId: 'changeTenantPlan', tags, params: idParams, body: changePlanBody, response: { 200: platformTenantDetailResponse } },
  }, (req) => tenantsService.changePlan(app.config, admin(req), req.params.id, req.body.planId));

  app.post('/platform/tenants/:id/reset-owner', {
    config,
    schema: { operationId: 'resetTenantOwner', tags, params: idParams, response: { 200: resetOwnerResponse } },
  }, (req) => tenantsService.resetOwner(app.config, admin(req), req.params.id));

  app.get('/platform/invoices', {
    config,
    schema: { operationId: 'listPlatformInvoices', tags, querystring: platformInvoiceListQuery, response: { 200: platformInvoiceListResponse } },
  }, (req) => billing.listInvoices(req.query));

  app.post('/platform/invoices/:id/pay', {
    config,
    schema: { operationId: 'payInvoice', tags, params: idParams, body: invoicePayBody, response: { 200: platformInvoiceSchema } },
  }, (req) => billing.pay(admin(req), req.params.id, req.body));

  app.post('/platform/invoices/:id/void', {
    config,
    schema: { operationId: 'voidInvoice', tags, params: idParams, body: invoiceVoidBody, response: { 200: platformInvoiceSchema } },
  }, (req) => billing.voidInvoice(admin(req), req.params.id, req.body.reason));

  app.get('/platform/plans', {
    config,
    schema: { operationId: 'listPlatformPlans', tags, response: { 200: platformPlanListResponse } },
  }, async () => ({ data: await service.listPlans() }));

  app.post('/platform/plans', {
    config,
    schema: { operationId: 'createPlan', tags, body: planCreateBody, response: { 201: planSchema } },
  }, async (req, reply) => {
    reply.code(201);
    return service.createPlan(admin(req), req.body);
  });

  app.patch('/platform/plans/:id', {
    config,
    schema: { operationId: 'updatePlan', tags, params: idParams, body: planUpdateBody, response: { 200: planSchema } },
  }, (req) => service.updatePlan(admin(req), req.params.id, req.body));

  app.delete('/platform/plans/:id', {
    config,
    schema: { operationId: 'deletePlan', tags, params: idParams, response: { 204: noContent } },
  }, async (req, reply) => {
    await service.deletePlan(admin(req), req.params.id);
    reply.code(204);
    return null;
  });

  app.get('/platform/audit', {
    config,
    schema: { operationId: 'listPlatformAudit', tags, querystring: platformAuditQuery, response: { 200: platformAuditResponse } },
  }, (req) => service.listAudit(req.query));
}
